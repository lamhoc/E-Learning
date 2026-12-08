import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-cache';
import {
  ensureLiveClassTables,
  getLiveClassHistoryDetail,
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
 * GET /api/live-classes/[sessionId]/history
 * CHỈ Giảng viên chủ phòng được xem chi tiết lịch sử buổi học & danh sách điểm danh.
 */
export async function GET(_request: Request, context: RouteContext) {
  const { user, role, error } = await getCurrentUser();
  if (error === 'Tài khoản đã bị khóa.') {
    return NextResponse.json({ error: 'Tài khoản của bạn hiện đang bị khóa.' }, { status: 403 });
  }
  if (!user || !role) {
    return NextResponse.json({ error: 'Vui lòng đăng nhập.' }, { status: 401 });
  }
  if (role !== 'teacher') {
    return NextResponse.json(
      { error: 'Chỉ giảng viên chủ phòng mới có quyền xem lịch sử điểm danh lớp học trực tuyến.' },
      { status: 403 },
    );
  }

  const { sessionId } = await context.params;
  if (!isValidUuid(sessionId)) {
    return NextResponse.json({ error: 'Mã buổi học không hợp lệ.' }, { status: 400 });
  }

  try {
    await ensureLiveClassTables();
    const sid = normalizeUuid(sessionId);
    const liveRepo = await getRepo(LiveClassSchema);
    const existing = await liveRepo.findOne({ where: { id: sid } });

    if (!existing) {
      return NextResponse.json({ error: 'Không tìm thấy buổi học này.' }, { status: 404 });
    }
    if (normalizeUuid(existing.teacher_id) !== normalizeUuid(user.id)) {
      return NextResponse.json(
        { error: 'Bạn không có quyền xem lịch sử buổi học của giảng viên khác.' },
        { status: 403 },
      );
    }

    const history = await getLiveClassHistoryDetail(sid, user.id);
    if (!history) {
      return NextResponse.json({ error: 'Không thể tải dữ liệu lịch sử buổi học.' }, { status: 404 });
    }

    return NextResponse.json({ history });
  } catch (err) {
    console.error('[GET /api/live-classes/[sessionId]/history] Error:', err);
    return NextResponse.json(
      { error: 'Không thể tải chi tiết lịch sử buổi học.' },
      { status: 500 },
    );
  }
}
