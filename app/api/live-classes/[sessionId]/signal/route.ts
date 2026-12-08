import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-cache';
import { getDataSource, getRepo } from '@/lib/db/data-source';
import {
  LiveClassParticipantSchema,
  LiveClassSchema,
  LiveClassSignalSchema,
  type LiveClassSignalType,
} from '@/lib/db/entities';
import {
  canUserAccessLiveSession,
  ensureLiveClassTables,
  getLatestMediaStateMap,
  isValidUuid,
  mapParticipantRecord,
  normalizeUuid,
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
  const { user, role, error } = await getCurrentUser();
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

    const [liveRepo, participantRepo] = await Promise.all([
      getRepo(LiveClassSchema),
      getRepo(LiveClassParticipantSchema),
    ]);

    const session = await liveRepo.findOne({ where: { id: sid } });
    if (!session) {
      return NextResponse.json({ error: 'Không tìm thấy phòng học.' }, { status: 404, headers: NO_STORE_HEADERS });
    }

    const allowed = await canUserAccessLiveSession(session, uid, role);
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

    // 1. Cập nhật heartbeat & thời lượng tích lũy có điều kiện nguyên tử (CHỈ cập nhật nếu phòng vẫn đang 'live' để không bao giờ ghi đè sau khi end!)
    const ds = await getDataSource();
    await ds.query(
      `UPDATE p
       SET
         p.duration_seconds = CASE
           WHEN p.is_online = 1 THEN
             p.duration_seconds + CASE
               WHEN DATEDIFF(SECOND, p.last_heartbeat_at, @0) BETWEEN 0 AND 30 THEN DATEDIFF(SECOND, p.last_heartbeat_at, @0)
               ELSE 0
             END
           ELSE p.duration_seconds
         END,
         p.is_online = 1,
         p.left_at = NULL,
         p.last_heartbeat_at = @0
       FROM dbo.live_class_participants p
       INNER JOIN dbo.live_classes c ON c.id = p.session_id
       WHERE p.session_id = @1 AND p.user_id = @2 AND c.status = N'live'`,
      [nowDate, sid, uid],
    );

    // 2. Dọn người mất kết nối quá ngưỡng HEARTBEAT_STALE_MS
    await sweepStaleParticipants(sid);

    // 3. Đọc danh sách người đang online + tiêu thụ NGUYÊN TỬ tín hiệu WebRTC (tuần tự để tránh tranh chấp lock trên live_class_signals)
    const consumedResult = (await ds.query(
      `DELETE TOP (100)
       FROM dbo.live_class_signals
       OUTPUT
         DELETED.id,
         DELETED.from_user_id,
         DELETED.to_user_id,
         DELETED.signal_type,
         DELETED.payload,
         DELETED.created_at
       WHERE session_id = @0
         AND to_user_id = @1
         AND signal_type IN (N'offer', N'answer', N'ice')`,
      [sid, uid],
    )) as unknown;

    // TypeORM MSSQL driver trả về tuple [rows[], affectedCount] cho câu lệnh DELETE ... OUTPUT
    const consumedRows: ConsumedSignalRow[] = Array.isArray(consumedResult)
      ? Array.isArray(consumedResult[0])
        ? (consumedResult[0] as ConsumedSignalRow[])
        : (consumedResult as ConsumedSignalRow[]).filter(
            (r): r is ConsumedSignalRow => Boolean(r && typeof r === 'object' && 'id' in r),
          )
      : [];

    // Chạy tuần tự để mỗi HTTP request chỉ giữ tối đa 1 kết nối pool tại một thời điểm
    const onlineRows = await participantRepo.find({
      where: { session_id: sid, is_online: true },
      order: { joined_at: 'ASC' },
    });
    const mediaMap = await getLatestMediaStateMap(sid);

    // Sắp xếp tín hiệu theo thứ tự thời gian tăng dần (offer/answer trước ice nếu trùng mốc mili-giây)
    const signalOrderWeight = (t: LiveClassSignalType) => (t === 'offer' ? 0 : t === 'answer' ? 1 : 2);
    const orderedSignals = [...consumedRows].sort((a, b) => {
      const ta = a.created_at instanceof Date ? a.created_at.getTime() : Date.parse(String(a.created_at));
      const tb = b.created_at instanceof Date ? b.created_at.getTime() : Date.parse(String(b.created_at));
      if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) return ta - tb;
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
      return {
        id: String(s.id),
        fromUserId: normalizeUuid(s.from_user_id),
        toUserId: normalizeUuid(s.to_user_id),
        signalType: s.signal_type,
        payload: parsedPayload,
        createdAt: createdAtIso,
      };
    });

    // Sắp xếp Giảng viên lên đầu danh sách online
    const sortedOnline = [...onlineRows].sort((a, b) => {
      if (a.role !== b.role) return a.role === 'teacher' ? -1 : 1;
      return Date.parse(a.joined_at) - Date.parse(b.joined_at);
    });

    return NextResponse.json(
      {
        status: 'live',
        startedAt: session.started_at,
        endedAt: null,
        participants: sortedOnline.map((p) => mapParticipantRecord(p, mediaMap)),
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
  const { user, role, error } = await getCurrentUser();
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

    const [liveRepo, signalRepo] = await Promise.all([
      getRepo(LiveClassSchema),
      getRepo(LiveClassSignalSchema),
    ]);

    const session = await liveRepo.findOne({ where: { id: sid } });
    if (!session) {
      return NextResponse.json({ error: 'Không tìm thấy phòng học.' }, { status: 404 });
    }
    if (session.status !== 'live') {
      return NextResponse.json({ ok: false, status: 'ended' });
    }

    const allowed = await canUserAccessLiveSession(session, uid, role);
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

    await signalRepo.insert({
      session_id: sid,
      from_user_id: uid,
      to_user_id: toUserId,
      signal_type: signalType,
      payload: serialized,
      created_at: new Date().toISOString(),
    });

    return NextResponse.json({ ok: true }, { status: 201, headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[POST /api/live-classes/[sessionId]/signal] Error:', err);
    return NextResponse.json({ error: 'Không thể gửi tín hiệu WebRTC.' }, { status: 500 });
  }
}
