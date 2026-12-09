import { NextResponse } from 'next/server';
import { getDataSource, getRepo } from '@/lib/db/data-source';
import {
  LiveClassParticipantSchema,
  type LiveClassSignalType,
} from '@/lib/db/entities';
import {
  canUserAccessLiveSessionCached,
  ensureLiveClassTables,
  getCachedLiveSession,
  getCachedOnlineParticipants,
  getFastLiveSessionUser,
  isValidUuid,
  mapParticipantRecord,
  markPendingSignalForUser,
  normalizeUuid,
  setCachedOnlineParticipants,
  shouldQuerySignalsForUser,
  shouldWriteParticipantHeartbeat,
  sweepStaleParticipants,
  upsertMediaStateSignal,
} from '@/lib/live-classes/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ sessionId: string }>;
};

const VALID_SIGNAL_TYPES = new Set<LiveClassSignalType>(['offer', 'answer', 'ice', 'media-state']);
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, no-cache, must-revalidate' };

type ConsumedSignalRow = {
  seq_id: number | string;
  id: string;
  from_user_id: string;
  to_user_id: string;
  signal_type: LiveClassSignalType;
  payload: string;
  created_at: Date | string;
};

/**
 * GET /api/live-classes/[sessionId]/signal
 * - Cập nhật heartbeat + cộng dồn thời lượng tham gia thực tế.
 * - Đồng bộ trạng thái phòng (`live` / `ended`), danh sách người đang online kèm cam/mic/screenSharing.
 * - Lấy & tiêu thụ (consume-on-fetch) các tín hiệu WebRTC (`offer`, `answer`, `ice`) gửi tới user hiện tại.
 */
export async function GET(request: Request, context: RouteContext) {
  const { user, role, error } = await getFastLiveSessionUser();
  if (error === 'Tài khoản đã bị khóa.') {
    return NextResponse.json({ error: 'Tài khoản của bạn hiện đang bị khóa.' }, { status: 403 });
  }
  if (!user || !role) {
    return NextResponse.json({ error: 'Vui lòng đăng nhập.' }, { status: 401 });
  }

  const { sessionId } = await context.params;
  if (!isValidUuid(sessionId)) {
    return NextResponse.json({ error: 'Mã phòng học không hợp lệ.' }, { status: 400 });
  }

  try {
    await ensureLiveClassTables();
    const sid = normalizeUuid(sessionId);
    const uid = normalizeUuid(user.id);

    const session = await getCachedLiveSession(sid);
    if (!session) {
      return NextResponse.json({ error: 'Không tìm thấy phòng học.' }, { status: 404, headers: NO_STORE_HEADERS });
    }

    const allowed = await canUserAccessLiveSessionCached(session, uid, role);
    if (!allowed) {
      return NextResponse.json({ error: 'Không có quyền truy cập phòng học này.' }, { status: 403, headers: NO_STORE_HEADERS });
    }

    const nowDate = new Date();
    const nowIso = nowDate.toISOString();

    // Nếu buổi học đã kết thúc -> trả tín hiệu `status: 'ended'` ngay để phía Sinh viên tự dừng cam/mic & thoát
    if (session.status === 'ended') {
      return NextResponse.json(
        {
          status: 'ended',
          startedAt: session.started_at,
          endedAt: session.ended_at,
          participants: [],
          signals: [],
          serverNow: nowIso,
        },
        { headers: NO_STORE_HEADERS },
      );
    }

    // 1. Cập nhật heartbeat & thời lượng tích lũy theo chu kỳ 4s trực tiếp trên khóa duy nhất `(session_id, user_id)` (không JOIN bảng live_classes để tránh khóa chéo)
    if (shouldWriteParticipantHeartbeat(sid, uid, 4_000)) {
      const ds = await getDataSource();
      await ds.query(
        `UPDATE dbo.live_class_participants
         SET
           duration_seconds = duration_seconds + CASE
             WHEN DATEDIFF(SECOND, last_heartbeat_at, @0) BETWEEN 0 AND 30 THEN DATEDIFF(SECOND, last_heartbeat_at, @0)
             ELSE 0
           END,
           last_heartbeat_at = @0
         WHERE session_id = @1 AND user_id = @2 AND is_online = 1`,
        [nowDate, sid, uid],
      );
    }

    // 2. Dọn người mất kết nối quá ngưỡng HEARTBEAT_STALE_MS (đã throttle 5s/phòng)
    await sweepStaleParticipants(sid);

    // 3. Tiêu thụ NGUYÊN TỬ tín hiệu WebRTC theo đúng thứ tự `seq_id` tăng dần từ SQL Server
    //    (chỉ chạy câu lệnh DELETE khi có tín hiệu chờ gửi tới `uid` hoặc theo chu kỳ quét định kỳ 3.5s)
    let consumedRows: ConsumedSignalRow[] = [];
    if (shouldQuerySignalsForUser(sid, uid)) {
      const ds = await getDataSource();
      const consumedResult = (await ds.query(
        `;WITH cte AS (
           SELECT TOP (100)
             seq_id,
             id,
             from_user_id,
             to_user_id,
             signal_type,
             payload,
             created_at
           FROM dbo.live_class_signals WITH (ROWLOCK, READPAST)
           WHERE session_id = @0
             AND to_user_id = @1
             AND signal_type IN (N'offer', N'answer', N'ice')
           ORDER BY seq_id ASC
         )
         DELETE FROM cte
         OUTPUT
           DELETED.seq_id,
           DELETED.id,
           DELETED.from_user_id,
           DELETED.to_user_id,
           DELETED.signal_type,
           DELETED.payload,
           DELETED.created_at;`,
        [sid, uid],
      )) as unknown;

      // TypeORM MSSQL driver trả về tuple [rows[], affectedCount] cho câu lệnh DELETE ... OUTPUT
      consumedRows = Array.isArray(consumedResult)
        ? Array.isArray(consumedResult[0])
          ? (consumedResult[0] as ConsumedSignalRow[])
          : (consumedResult as ConsumedSignalRow[]).filter(
              (r): r is ConsumedSignalRow => Boolean(r && typeof r === 'object' && 'id' in r),
            )
        : [];
    }

    // 4. Danh sách online (cache 2s, tự động vô hiệu hóa ngay khi có join/leave/media-state/end)
    let participantsList = getCachedOnlineParticipants(sid);
    if (!participantsList) {
      const participantRepo = await getRepo(LiveClassParticipantSchema);
      const onlineRows = await participantRepo.find({
        where: { session_id: sid, is_online: true },
        order: { joined_at: 'ASC' },
      });
      const sortedOnline = [...onlineRows].sort((a, b) => {
        if (a.role !== b.role) return a.role === 'teacher' ? -1 : 1;
        return Date.parse(a.joined_at) - Date.parse(b.joined_at);
      });
      participantsList = sortedOnline.map((p) => mapParticipantRecord(p));
      setCachedOnlineParticipants(sid, participantsList);
    }

    // Sắp xếp nghiêm ngặt theo `seq_id` tăng dần từ SQL Server
    const signalOrderWeight = (t: LiveClassSignalType) => (t === 'offer' ? 0 : t === 'answer' ? 1 : 2);
    const orderedSignals = [...consumedRows].sort((a, b) => {
      const sa = Number(a.seq_id);
      const sb = Number(b.seq_id);
      if (Number.isFinite(sa) && Number.isFinite(sb) && sa !== sb) {
        return sa - sb;
      }
      return signalOrderWeight(a.signal_type) - signalOrderWeight(b.signal_type);
    });

    const mappedSignals = orderedSignals.map((s) => {
      let parsedPayload: Record<string, unknown> = {};
      try {
        parsedPayload = JSON.parse(s.payload) as Record<string, unknown>;
      } catch {
        parsedPayload = {};
      }
      const createdAtIso =
        s.created_at instanceof Date ? s.created_at.toISOString() : String(s.created_at);
      const seqNum = Number(s.seq_id);
      return {
        ...(Number.isFinite(seqNum) ? { seqId: seqNum } : {}),
        id: String(s.id),
        fromUserId: normalizeUuid(s.from_user_id),
        toUserId: normalizeUuid(s.to_user_id),
        signalType: s.signal_type,
        payload: parsedPayload,
        createdAt: createdAtIso,
      };
    });

    return NextResponse.json(
      {
        status: 'live',
        startedAt: session.started_at,
        endedAt: null,
        participants: participantsList,
        signals: mappedSignals,
        serverNow: nowIso,
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    console.error('[GET /api/live-classes/[sessionId]/signal] Error:', err);
    return NextResponse.json({ error: 'Lỗi đồng bộ tín hiệu phòng học.' }, { status: 500 });
  }
}

/**
 * POST /api/live-classes/[sessionId]/signal
 * Gửi gói WebRTC Offer / Answer / ICE Candidate hoặc cập nhật trạng thái bật-tắt cam/mic/trình chiếu (`media-state`).
 */
export async function POST(request: Request, context: RouteContext) {
  const { user, role, error } = await getFastLiveSessionUser();
  if (error === 'Tài khoản đã bị khóa.') {
    return NextResponse.json({ error: 'Tài khoản của bạn hiện đang bị khóa.' }, { status: 403 });
  }
  if (!user || !role) {
    return NextResponse.json({ error: 'Vui lòng đăng nhập.' }, { status: 401 });
  }

  const { sessionId } = await context.params;
  if (!isValidUuid(sessionId)) {
    return NextResponse.json({ error: 'Mã phòng học không hợp lệ.' }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== 'object') {
      return NextResponse.json({ error: 'Payload tín hiệu không hợp lệ.' }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'JSON không hợp lệ.' }, { status: 400 });
  }

  const signalType = body.signalType as LiveClassSignalType;
  const toUserId = typeof body.toUserId === 'string' ? body.toUserId.trim().toLowerCase() : '*';
  const payload = body.payload;

  if (!VALID_SIGNAL_TYPES.has(signalType) || !payload || typeof payload !== 'object') {
    return NextResponse.json({ error: 'Loại tín hiệu hoặc dữ liệu không hợp lệ.' }, { status: 400 });
  }

  try {
    await ensureLiveClassTables();
    const sid = normalizeUuid(sessionId);
    const uid = normalizeUuid(user.id);

    const session = await getCachedLiveSession(sid);
    if (!session) {
      return NextResponse.json({ error: 'Không tìm thấy phòng học.' }, { status: 404 });
    }
    if (session.status !== 'live') {
      return NextResponse.json({ ok: false, status: 'ended' });
    }

    const allowed = await canUserAccessLiveSessionCached(session, uid, role);
    if (!allowed) {
      return NextResponse.json({ error: 'Không có quyền gửi tín hiệu trong phòng này.' }, { status: 403 });
    }

    if (signalType === 'media-state') {
      const rec = payload as Record<string, unknown>;
      const instanceId =
        typeof rec.instanceId === 'string' && rec.instanceId.trim()
          ? rec.instanceId.trim().slice(0, 64)
          : undefined;
      await upsertMediaStateSignal(sid, uid, {
        camOn: Boolean(rec.camOn),
        micOn: Boolean(rec.micOn),
        screenSharing: Boolean(rec.screenSharing),
        ...(instanceId ? { instanceId } : {}),
      });
      return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
    }

    if (!toUserId || toUserId === '*' || toUserId.length > 64) {
      return NextResponse.json({ error: 'Thiếu người nhận tín hiệu WebRTC.' }, { status: 400, headers: NO_STORE_HEADERS });
    }

    if (toUserId === uid) {
      return NextResponse.json({ error: 'Không thể tự gửi tín hiệu WebRTC cho chính mình.' }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const serialized = JSON.stringify(payload);
    if (serialized.length > 64_000) {
      return NextResponse.json({ error: 'Gói tín hiệu vượt quá kích thước cho phép.' }, { status: 413, headers: NO_STORE_HEADERS });
    }

    const ds = await getDataSource();
    await ds.query(
      `INSERT INTO dbo.live_class_signals (
         session_id,
         from_user_id,
         to_user_id,
         signal_type,
         payload,
         created_at
       ) VALUES (@0, @1, @2, @3, @4, SYSUTCDATETIME())`,
      [sid, uid, toUserId, signalType, serialized],
    );
    markPendingSignalForUser(sid, toUserId);

    return NextResponse.json({ ok: true }, { status: 201, headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[POST /api/live-classes/[sessionId]/signal] Error:', err);
    return NextResponse.json({ error: 'Không thể gửi tín hiệu WebRTC.' }, { status: 500 });
  }
}
