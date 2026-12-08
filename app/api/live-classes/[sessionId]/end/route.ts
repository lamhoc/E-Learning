import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-cache';
import {
  endLiveClassSession,
  ensureLiveClassTables,
  isValidUuid,
  normalizeUuid,
} from '@/lib/live-classes/server';
import { getRepo } from '@/lib/db/data-source';
import { LiveClassSchema } from '@/lib/db/entities';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ sessionId: string }>;
};

/**
 * POST /api/live-classes/[sessionId]/end
 * CHỈ Giảng viên chủ phòng (`session.teacher_id === user.id`) được phép kết thúc lớp học.
 */
export async function POST(_request: Request, context: RouteContext) {
  const { user, role, error } = await getCurrentUser();
  if (error === 'Tài khoản đã bị khóa.') {
    return NextResponse.json({ error: 'Tài khoản của bạn hiện đang bị khóa.' }, { status: 403 });
  }
  if (!user || !role) {
    return NextResponse.json({ error: 'Vui lòng đăng nhập.' }, { status: 401 });
  }
  if (role !== 'teacher') {
    return NextResponse.json(
      { error: 'Chỉ giảng viên chủ phòng mới có quyền kết thúc lớp học trực tuyến.' },
      { status: 403 },
    );
  }

  const { sessionId } = await context.params;
  if (!isValidUuid(sessionId)) {
    return NextResponse.json({ error: 'Mã phòng học không hợp lệ.' }, { status: 400 });
  }

  try {
    await ensureLiveClassTables();
    const sid = normalizeUuid(sessionId);
    const liveRepo = await getRepo(LiveClassSchema);
    const existing = await liveRepo.findOne({ where: { id: sid } });

    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy phòng học trực tuyến.' }, { status: 404 });
    }
    if (normalizeUuid(existing.teacher_id) !== normalizeUuid(user.id)) {
      return NextResponse.json(
        { error: 'Chỉ giảng viên đã mở phòng mới được quyền kết thúc buổi học này.' },
        { status: 403 },
      );
    }

    const detail = await endLiveClassSession(sid, user.id);
    return NextResponse.json({
      ok: true,
      session: detail,
    });
  } catch (err) {
    console.error('[POST /api/live-classes/[sessionId]/end] Error:', err);
    return NextResponse.json(
      { error: 'Không thể kết thúc lớp học trực tuyến.' },
      { status: 500 },
    );
  }
}
