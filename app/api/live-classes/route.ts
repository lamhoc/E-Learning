import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-cache';
import { getRepo } from '@/lib/db/data-source';
import {
  ClassSchema,
  LiveClassParticipantSchema,
  LiveClassSchema,
  ProfileSchema,
} from '@/lib/db/entities';
import {
  enrichLiveClassSummaries,
  ensureLiveClassTables,
  generateRoomCode,
  getStudentActiveLiveClasses,
  getTeacherLiveClassesDashboardData,
  isValidUuid,
  normalizeUuid,
} from '@/lib/live-classes/server';
import { sanitizeVietnameseText } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/live-classes
 * - Giảng viên: trả về lớp đang mở + lịch sử lớp đã kết thúc + danh sách lớp học phần phụ trách.
 * - Sinh viên: CHỈ trả về các lớp ĐANG MỞ (status = 'live') thuộc lớp sinh viên ghi danh hoặc mở công khai.
 */
export async function GET() {
  const { user, role, error } = await getCurrentUser();
  if (error === 'Tài khoản đã bị khóa.') {
    return NextResponse.json({ error: 'Tài khoản của bạn hiện đang bị khóa.' }, { status: 403 });
  }
  if (!user || !role) {
    return NextResponse.json({ error: 'Vui lòng đăng nhập để tiếp tục.' }, { status: 401 });
  }

  try {
    if (role === 'teacher') {
      const data = await getTeacherLiveClassesDashboardData(user.id);
      return NextResponse.json({
        role: 'teacher',
        ...data,
      });
    }

    if (role === 'student') {
      const activeSessions = await getStudentActiveLiveClasses(user.id);
      return NextResponse.json({
        role: 'student',
        activeSessions,
      });
    }

    return NextResponse.json(
      { error: 'Vai trò này không hỗ trợ truy cập danh sách lớp học trực tuyến.' },
      { status: 403 },
    );
  } catch (err) {
    console.error('[GET /api/live-classes] Error:', err);
    return NextResponse.json(
      { error: 'Không thể tải danh sách lớp học trực tuyến.' },
      { status: 500 },
    );
  }
}

/**
 * POST /api/live-classes
 * CHỈ cho phép role === 'teacher' tạo và mở lớp học trực tuyến mới.
 */
export async function POST(request: Request) {
  const { user, role, error } = await getCurrentUser();
  if (error === 'Tài khoản đã bị khóa.') {
    return NextResponse.json({ error: 'Tài khoản của bạn hiện đang bị khóa.' }, { status: 403 });
  }
  if (!user || !role) {
    return NextResponse.json({ error: 'Vui lòng đăng nhập để mở lớp học trực tuyến.' }, { status: 401 });
  }
  if (role !== 'teacher') {
    return NextResponse.json(
      { error: 'Chỉ giảng viên mới có quyền mở lớp học trực tuyến.' },
      { status: 403 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, { status: 400 });
  }

  const rec = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const title = typeof rec.title === 'string' ? rec.title.trim() : '';
  const rawClassId = typeof rec.classId === 'string' ? rec.classId.trim() : '';

  if (title.length < 2 || title.length > 250) {
    return NextResponse.json(
      { error: 'Tên buổi học trực tuyến không được để trống (tối thiểu 2 ký tự, tối đa 250 ký tự).' },
      { status: 400 },
    );
  }

  try {
    await ensureLiveClassTables();
    const [classRepo, liveRepo, participantRepo, profileRepo] = await Promise.all([
      getRepo(ClassSchema),
      getRepo(LiveClassSchema),
      getRepo(LiveClassParticipantSchema),
      getRepo(ProfileSchema),
    ]);

    let resolvedClassId: string | null = null;
    if (rawClassId) {
      if (!isValidUuid(rawClassId)) {
        return NextResponse.json({ error: 'Mã lớp học phần không hợp lệ.' }, { status: 400 });
      }
      const cls = await classRepo.findOne({
        where: { id: normalizeUuid(rawClassId), teacher_id: normalizeUuid(user.id) },
      });
      if (!cls) {
        return NextResponse.json(
          { error: 'Bạn không phụ trách lớp học phần này.' },
          { status: 403 },
        );
      }
      resolvedClassId = normalizeUuid(cls.id);
    }

    // Sinh mã phòng ngắn duy nhất
    let roomCode = generateRoomCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const exists = await liveRepo.findOne({ where: { room_code: roomCode } });
      if (!exists) break;
      roomCode = generateRoomCode();
    }

    const nowIso = new Date().toISOString();
    const savedSession = await liveRepo.save({
      title,
      class_id: resolvedClassId,
      teacher_id: normalizeUuid(user.id),
      room_code: roomCode,
      status: 'live',
      started_at: nowIso,
      ended_at: null,
      duration_seconds: 0,
      participant_count: 1,
    });

    const profile = await profileRepo.findOne({ where: { id: normalizeUuid(user.id) } });
    const fullName =
      sanitizeVietnameseText(profile?.full_name) ||
      sanitizeVietnameseText(user.user_metadata?.full_name) ||
      user.email;

    await participantRepo.save({
      session_id: normalizeUuid(savedSession.id),
      user_id: normalizeUuid(user.id),
      full_name: fullName,
      email: user.email,
      student_code: null,
      role: 'teacher',
      joined_at: nowIso,
      left_at: null,
      last_heartbeat_at: nowIso,
      duration_seconds: 0,
      is_online: true,
    });

    const [summary] = await enrichLiveClassSummaries([savedSession]);

    return NextResponse.json({ session: summary }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/live-classes] Error:', err);
    return NextResponse.json(
      { error: 'Không thể khởi tạo phòng học trực tuyến. Vui lòng thử lại.' },
      { status: 500 },
    );
  }
}
