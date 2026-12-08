import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-cache';
import { getRepo } from '@/lib/db/data-source';
import { LiveClassParticipantSchema, LiveClassSignalSchema } from '@/lib/db/entities';
import {
  clearUserTransientSignals,
  ensureLiveClassTables,
  getLatestMediaStateMap,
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
 * Cập nhật is_online = 0, left_at = NOW(), cộng dồn duration_seconds (tương thích cả navigator.sendBeacon).
 * Hỗ trợ kiểm tra `instanceId` để tránh gói `sendBeacon` từ tab cũ ghi đè lên phiên vừa F5 reload.
 */
export async function POST(request: Request, context: RouteContext) {
  const { user, error } = await getCurrentUser();
  if (error || !user) {
    return NextResponse.json({ error: 'Vui lòng đăng nhập.' }, { status: 401 });
  }

  const { sessionId } = await context.params;
  if (!isValidUuid(sessionId)) {
    return NextResponse.json({ error: 'Mã phòng học không hợp lệ.' }, { status: 400 });
  }

  let leavingInstanceId: string | undefined;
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

    // Chống race condition khi F5: nếu tab mới đã join với instanceId khác thì bỏ qua gói leave từ tab cũ
    if (leavingInstanceId) {
      const mediaMap = await getLatestMediaStateMap(sid);
      const latestInstanceId = mediaMap.get(uid)?.instanceId;
      if (latestInstanceId && latestInstanceId !== leavingInstanceId) {
        return NextResponse.json({ ok: true, ignoredStale: true });
      }
    }

    const [participantRepo, signalRepo] = await Promise.all([
      getRepo(LiveClassParticipantSchema),
      getRepo(LiveClassSignalSchema),
    ]);

    const row = await participantRepo.findOne({ where: { session_id: sid, user_id: uid } });
    if (row && row.is_online) {
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const nowMs = nowDate.getTime();
      const hbMs = Date.parse(row.last_heartbeat_at || row.joined_at);
      const extraSec = !Number.isNaN(hbMs)
        ? Math.max(0, Math.min(60, Math.round((nowMs - hbMs) / 1000)))
        : 0;

      row.duration_seconds = Math.max(0, (Number(row.duration_seconds) || 0) + extraSec);
      if (row.duration_seconds <= 0) {
        const joinedMs = Date.parse(row.joined_at);
        if (!Number.isNaN(joinedMs)) {
          row.duration_seconds = Math.max(1, Math.round((nowMs - joinedMs) / 1000));
        }
      }
      row.is_online = false;
      row.left_at = nowIso;
      row.last_heartbeat_at = nowIso;
      await participantRepo.save(row);
    }

    // Dọn trạng thái media và tín hiệu WebRTC tạm của user rời phòng
    await Promise.all([
      signalRepo.delete({
        session_id: sid,
        from_user_id: uid,
        signal_type: 'media-state',
      }),
      clearUserTransientSignals(sid, uid),
    ]);

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('[POST /api/live-classes/[sessionId]/leave] Error:', err);
    return NextResponse.json({ error: 'Không thể cập nhật trạng thái rời phòng.' }, { status: 500 });
  }
}
