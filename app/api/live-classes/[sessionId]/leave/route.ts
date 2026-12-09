import { NextResponse } from 'next/server';
import { getDataSource } from '@/lib/db/data-source';
import {
  appendLiveClassSystemMessage,
  clearSessionScreenFrame,
  clearUserTransientSignals,
  ensureLiveClassTables,
  getFastLiveSessionUser,
  invalidateOnlineParticipantsCache,
  isValidUuid,
  normalizeUuid,
} from '@/lib/live-classes/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ sessionId: string }>;
};

/**
 * POST /api/live-classes/[sessionId]/leave
 * Cập nhật NGUYÊN TỬ (atomic conditional UPDATE) is_online = 0, left_at = NOW(), cộng dồn duration_seconds
 * (tương thích cả navigator.sendBeacon).
 * Khóa điều kiện `client_instance_id = @3` ngay trong câu UPDATE giúp gói `sendBeacon` đến trễ từ tab cũ
 * TUYỆT ĐỐI KHÔNG BAO GIỜ ghi đè `is_online = 0` hoặc xóa nhầm tín hiệu WebRTC của tab mới vừa F5 reload!
 */
export async function POST(request: Request, context: RouteContext) {
  const { user, error } = await getFastLiveSessionUser();
  if (error || !user) {
    return NextResponse.json({ error: 'Vui lòng đăng nhập.' }, { status: 401 });
  }

  const { sessionId } = await context.params;
  if (!isValidUuid(sessionId)) {
    return NextResponse.json({ error: 'Mã phòng học không hợp lệ.' }, { status: 400 });
  }

  let leavingInstanceId: string | null = null;
  try {
    const text = await request.text();
    if (text && text.trim()) {
      const parsed = JSON.parse(text) as { instanceId?: unknown };
      if (typeof parsed?.instanceId === 'string' && parsed.instanceId.trim()) {
        leavingInstanceId = parsed.instanceId.trim().slice(0, 64);
      }
    }
  } catch {
    // Cho phép body trống (sendBeacon mặc định không body)
  }

  try {
    await ensureLiveClassTables();
    const sid = normalizeUuid(sessionId);
    const uid = normalizeUuid(user.id);
    const nowDate = new Date();
    const ds = await getDataSource();

    const updateResult = (await ds.query(
      `UPDATE dbo.live_class_participants
       SET
         duration_seconds = CASE
           WHEN duration_seconds + CASE
             WHEN DATEDIFF(SECOND, COALESCE(last_heartbeat_at, joined_at), @0) BETWEEN 0 AND 60
               THEN DATEDIFF(SECOND, COALESCE(last_heartbeat_at, joined_at), @0)
             ELSE 0
           END > 0
           THEN duration_seconds + CASE
             WHEN DATEDIFF(SECOND, COALESCE(last_heartbeat_at, joined_at), @0) BETWEEN 0 AND 60
               THEN DATEDIFF(SECOND, COALESCE(last_heartbeat_at, joined_at), @0)
             ELSE 0
           END
           ELSE CASE
             WHEN DATEDIFF(SECOND, joined_at, @0) > 0 THEN DATEDIFF(SECOND, joined_at, @0)
             ELSE 1
           END
         END,
         is_online = 0,
         cam_on = 0,
         mic_on = 0,
         screen_sharing = 0,
         left_at = @0,
         last_heartbeat_at = @0
       OUTPUT INSERTED.id, INSERTED.full_name, INSERTED.role
       WHERE session_id = @1
         AND user_id = @2
         AND is_online = 1
         AND (@3 IS NULL OR client_instance_id IS NULL OR client_instance_id = @3);`,
      [nowDate, sid, uid, leavingInstanceId],
    )) as unknown;

    type LeftParticipantRow = {
      id: string;
      full_name?: string;
      role?: 'teacher' | 'student';
    };

    const updatedRows: LeftParticipantRow[] = Array.isArray(updateResult)
      ? Array.isArray(updateResult[0])
        ? (updateResult[0] as LeftParticipantRow[])
        : (updateResult as LeftParticipantRow[]).filter(
            (r): r is LeftParticipantRow => Boolean(r && typeof r === 'object' && 'id' in r),
          )
      : [];

    if (updatedRows.length === 0) {
      // Tab mới đã ghi đè client_instance_id khác hoặc user đã rời trước đó -> bỏ qua hoàn toàn để không xóa nhầm tín hiệu mới
      return NextResponse.json({ ok: true, ignoredStale: true });
    }

    clearSessionScreenFrame(sid, uid);
    invalidateOnlineParticipantsCache(sid);

    // Phát sinh đúng 1 thông báo "đã rời phòng học" vào khung chat khi chuyển nguyên tử từ is_online = 1 -> 0
    const leftRow = updatedRows[0];
    const leftRole: 'teacher' | 'student' = leftRow.role === 'teacher' ? 'teacher' : 'student';
    const leftName = leftRow.full_name || user.user_metadata?.full_name || user.email;
    await appendLiveClassSystemMessage(sid, uid, leftName, leftRole, 'left');

    // Chỉ dọn tín hiệu WebRTC tạm khi thực sự là phiên hiện hành rời phòng
    await clearUserTransientSignals(sid, uid);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[POST /api/live-classes/[sessionId]/leave] Error:', err);
    return NextResponse.json({ error: 'Không thể cập nhật trạng thái rời phòng.' }, { status: 500 });
  }
}
