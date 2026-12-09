import { NextResponse } from 'next/server';
import { getDataSource, getRepo } from '@/lib/db/data-source';
import {
  LiveClassParticipantSchema,
  ProfileSchema,
} from '@/lib/db/entities';
import {
  appendLiveClassSystemMessage,
  canUserAccessLiveSessionCached,
  clearUserTransientSignals,
  ensureLiveClassTables,
  getCachedLiveSession,
  getFastLiveSessionUser,
  invalidateOnlineParticipantsCache,
  isValidUuid,
  mapParticipantRecord,
  markParticipantHeartbeatWritten,
  normalizeUuid,
  setCachedOnlineParticipants,
} from '@/lib/live-classes/server';
import { sanitizeVietnameseText } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ sessionId: string }>;
};

/**
 * POST /api/live-classes/[sessionId]/join
 * Kiểm tra phòng đang 'live' + phân quyền lớp học phần, sau đó ghi nhận/cập nhật người tham gia.
 */
export async function POST(request: Request, context: RouteContext) {
  const { user, role, error } = await getFastLiveSessionUser();
  if (error === 'Tài khoản đã bị khóa.') {
    return NextResponse.json({ error: 'Tài khoản của bạn hiện đang bị khóa.' }, { status: 403 });
  }
  if (!user || !role || (role !== 'teacher' && role !== 'student')) {
    return NextResponse.json({ error: 'Vui lòng đăng nhập bằng tài khoản Giảng viên hoặc Sinh viên.' }, { status: 401 });
  }

  const { sessionId } = await context.params;
  if (!isValidUuid(sessionId)) {
    return NextResponse.json({ error: 'Mã phòng học không hợp lệ.' }, { status: 400 });
  }

  let body: Record<string, unknown> = {};
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === 'object') body = parsed as Record<string, unknown>;
  } catch {
    // Cho phép body trống
  }

  try {
    await ensureLiveClassTables();
    const sid = normalizeUuid(sessionId);
    const uid = normalizeUuid(user.id);

    const session = await getCachedLiveSession(sid);
    if (!session) {
      return NextResponse.json({ error: 'Không tìm thấy buổi học trực tuyến này.' }, { status: 404 });
    }

    const allowed = await canUserAccessLiveSessionCached(session, uid, role);
    if (!allowed) {
      return NextResponse.json(
        { error: 'Bạn không thuộc lớp học phần được phép tham gia buổi học này.' },
        { status: 403 },
      );
    }

    if (session.status !== 'live') {
      return NextResponse.json(
        { error: 'Buổi học trực tuyến đã kết thúc.', status: 'ended' },
        { status: 410 },
      );
    }

    const participantRepo = await getRepo(LiveClassParticipantSchema);
    const existingParticipant = await participantRepo.findOne({ where: { session_id: sid, user_id: uid } });
    const wasOnline = Boolean(existingParticipant?.is_online);

    let studentCode: string | null = existingParticipant?.student_code ?? null;
    let profileFullName: string | null = existingParticipant?.full_name ?? null;
    if (role === 'student' && (!studentCode || !profileFullName)) {
      const profileRepo = await getRepo(ProfileSchema);
      const profile = await profileRepo.findOne({ where: { id: uid } });
      studentCode = profile?.student_code ?? null;
      profileFullName = profile?.full_name ?? null;
    }

    const fullName =
      sanitizeVietnameseText(profileFullName) ||
      sanitizeVietnameseText(user.user_metadata?.full_name) ||
      user.email;
    const nowIso = new Date().toISOString();

    const instanceId =
      typeof body.instanceId === 'string' && body.instanceId.trim()
        ? body.instanceId.trim().slice(0, 64)
        : undefined;
    const initialCamOn = Boolean(body.camOn);
    const initialMicOn = Boolean(body.micOn);
    const initialScreenSharing = Boolean(body.screenSharing);

    // Dọn toàn bộ tín hiệu offer/answer/ice cũ khi user quay lại / F5 reload (TRƯỚC KHI bật is_online = true)
    if (existingParticipant) {
      await clearUserTransientSignals(sid, uid);
    }

    let participantRow = existingParticipant;
    if (participantRow) {
      participantRow.full_name = fullName;
      participantRow.email = user.email;
      participantRow.student_code = studentCode;
      participantRow.is_online = true;
      participantRow.cam_on = initialCamOn;
      participantRow.mic_on = initialMicOn;
      participantRow.screen_sharing = initialScreenSharing;
      participantRow.client_instance_id = instanceId ?? participantRow.client_instance_id ?? null;
      participantRow.left_at = null;
      participantRow.last_heartbeat_at = nowIso;
      participantRow = await participantRepo.save(participantRow);
    } else {
      try {
        participantRow = await participantRepo.save({
          session_id: sid,
          user_id: uid,
          full_name: fullName,
          email: user.email,
          student_code: studentCode,
          role,
          joined_at: nowIso,
          left_at: null,
          last_heartbeat_at: nowIso,
          duration_seconds: 0,
          is_online: true,
          cam_on: initialCamOn,
          mic_on: initialMicOn,
          screen_sharing: initialScreenSharing,
          client_instance_id: instanceId ?? null,
        });
      } catch {
        // Trường hợp 2 tab join song song cùng lúc (unique constraint) -> đọc lại & cập nhật
        const refetched = await participantRepo.findOne({ where: { session_id: sid, user_id: uid } });
        if (!refetched) throw new Error('Không thể ghi nhận trạng thái tham gia phòng học.');
        refetched.is_online = true;
        refetched.cam_on = initialCamOn;
        refetched.mic_on = initialMicOn;
        refetched.screen_sharing = initialScreenSharing;
        refetched.client_instance_id = instanceId ?? refetched.client_instance_id ?? null;
        refetched.left_at = null;
        refetched.last_heartbeat_at = nowIso;
        participantRow = await participantRepo.save(refetched);
      }
    }

    markParticipantHeartbeatWritten(sid, uid);
    invalidateOnlineParticipantsCache(sid);

    // Chỉ phát sinh 1 thông báo hệ thống vào khung chat khi thực sự chuyển trạng thái từ chưa online -> online
    if (!wasOnline) {
      await appendLiveClassSystemMessage(sid, uid, fullName, role, 'joined');
    }

    const allParticipants = await participantRepo.find({
      where: { session_id: sid },
      order: { joined_at: 'ASC' },
    });

    // Cập nhật số lượng người tham gia duy nhất bằng 1 câu UPDATE nhẹ
    if (session.participant_count !== allParticipants.length) {
      session.participant_count = allParticipants.length;
      const ds = await getDataSource();
      await ds.query(
        `UPDATE dbo.live_classes SET participant_count = @0 WHERE id = @1`,
        [allParticipants.length, sid],
      );
    }

    const onlineParticipants = allParticipants
      .filter((p) => p.is_online)
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === 'teacher' ? -1 : 1;
        return Date.parse(a.joined_at) - Date.parse(b.joined_at);
      })
      .map((p) => mapParticipantRecord(p));

    setCachedOnlineParticipants(sid, onlineParticipants);

    return NextResponse.json(
      {
        session: {
          id: sid,
          status: session.status,
          participantCount: allParticipants.length,
        },
        participant: mapParticipantRecord(participantRow),
        participants: onlineParticipants,
      },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } },
    );
  } catch (err) {
    console.error('[POST /api/live-classes/[sessionId]/join] Error:', err);
    return NextResponse.json(
      { error: 'Không thể tham gia lớp học trực tuyến. Vui lòng thử lại.' },
      { status: 500 },
    );
  }
}
