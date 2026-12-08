import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-cache';
import { getRepo } from '@/lib/db/data-source';
import {
  LiveClassParticipantSchema,
  LiveClassSchema,
  ProfileSchema,
} from '@/lib/db/entities';
import {
  canUserAccessLiveSession,
  clearUserTransientSignals,
  enrichLiveClassSummaries,
  ensureLiveClassTables,
  getLatestMediaStateMap,
  isValidUuid,
  mapParticipantRecord,
  normalizeUuid,
  sweepStaleParticipants,
  upsertMediaStateSignal,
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
  const { user, role, error } = await getCurrentUser();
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

    const [liveRepo, participantRepo, profileRepo] = await Promise.all([
      getRepo(LiveClassSchema),
      getRepo(LiveClassParticipantSchema),
      getRepo(ProfileSchema),
    ]);

    const session = await liveRepo.findOne({ where: { id: sid } });
    if (!session) {
      return NextResponse.json({ error: 'Không tìm thấy buổi học trực tuyến này.' }, { status: 404 });
    }

    const allowed = await canUserAccessLiveSession(session, uid, role);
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

    const existingParticipant = await participantRepo.findOne({ where: { session_id: sid, user_id: uid } });
    const profile = await profileRepo.findOne({ where: { id: uid } });

    const fullName =
      sanitizeVietnameseText(profile?.full_name) ||
      sanitizeVietnameseText(user.user_metadata?.full_name) ||
      user.email;
    const studentCode = role === 'student' ? (profile?.student_code ?? null) : null;
    const nowIso = new Date().toISOString();

    let participantRow = existingParticipant;
    if (participantRow) {
      participantRow.full_name = fullName;
      participantRow.email = user.email;
      participantRow.student_code = studentCode;
      participantRow.is_online = true;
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
        });
      } catch {
        // Trường hợp 2 tab join song song cùng lúc (unique constraint) -> đọc lại & cập nhật
        const refetched = await participantRepo.findOne({ where: { session_id: sid, user_id: uid } });
        if (!refetched) throw new Error('Không thể ghi nhận trạng thái tham gia phòng học.');
        refetched.is_online = true;
        refetched.left_at = null;
        refetched.last_heartbeat_at = nowIso;
        participantRow = await participantRepo.save(refetched);
      }
    }

    // Dọn toàn bộ tín hiệu offer/answer/ice cũ của user này trước khi vào lại phòng (chống kẹt SDP cũ sau F5)
    await clearUserTransientSignals(sid, uid);

    const instanceId =
      typeof body.instanceId === 'string' && body.instanceId.trim()
        ? body.instanceId.trim().slice(0, 64)
        : undefined;

    // Lưu trạng thái camera/mic ban đầu + instanceId của người vừa vào phòng
    await upsertMediaStateSignal(sid, uid, {
      camOn: Boolean(body.camOn),
      micOn: Boolean(body.micOn),
      screenSharing: Boolean(body.screenSharing),
      ...(instanceId ? { instanceId } : {}),
    });

    await sweepStaleParticipants(sid);

    const allParticipants = await participantRepo.find({
      where: { session_id: sid },
      order: { joined_at: 'ASC' },
    });

    // Cập nhật số lượng người tham gia duy nhất
    if (session.participant_count !== allParticipants.length) {
      session.participant_count = allParticipants.length;
      await liveRepo.save(session);
    }

    const enrichedList = await enrichLiveClassSummaries([session]);
    const mediaMap = await getLatestMediaStateMap(sid);

    const onlineParticipants = allParticipants
      .filter((p) => p.is_online)
      .map((p) => mapParticipantRecord(p, mediaMap));

    return NextResponse.json(
      {
        session: enrichedList[0],
        participant: mapParticipantRecord(participantRow, mediaMap),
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
