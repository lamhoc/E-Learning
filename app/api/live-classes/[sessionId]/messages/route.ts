import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-cache';
import { getRepo } from '@/lib/db/data-source';
import {
  LiveClassMessageSchema,
  LiveClassSchema,
  ProfileSchema,
} from '@/lib/db/entities';
import {
  canUserAccessLiveSession,
  ensureLiveClassTables,
  getLiveClassMessages,
  isValidUuid,
  normalizeUuid,
} from '@/lib/live-classes/server';
import { sanitizeVietnameseText } from '@/lib/utils';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ sessionId: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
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
    const liveRepo = await getRepo(LiveClassSchema);
    const session = await liveRepo.findOne({ where: { id: sid } });

    if (!session) {
      return NextResponse.json({ error: 'Không tìm thấy phòng học.' }, { status: 404 });
    }

    const allowed = await canUserAccessLiveSession(session, user.id, role);
    if (!allowed) {
      return NextResponse.json({ error: 'Không có quyền xem tin nhắn phòng học này.' }, { status: 403 });
    }

    const messages = await getLiveClassMessages(sid);
    return NextResponse.json({
      status: session.status,
      messages,
    });
  } catch (err) {
    console.error('[GET /api/live-classes/[sessionId]/messages] Error:', err);
    return NextResponse.json({ error: 'Không thể tải tin nhắn lớp học.' }, { status: 500 });
  }
}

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

  let body: Record<string, unknown>;
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== 'object') {
      return NextResponse.json({ error: 'Dữ liệu tin nhắn không hợp lệ.' }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'JSON không hợp lệ.' }, { status: 400 });
  }

  const content = typeof body.content === 'string' ? body.content.trim() : '';
  if (!content || content.length > 2000) {
    return NextResponse.json(
      { error: 'Tin nhắn phải có nội dung từ 1 đến 2.000 ký tự.' },
      { status: 400 },
    );
  }

  try {
    await ensureLiveClassTables();
    const sid = normalizeUuid(sessionId);
    const uid = normalizeUuid(user.id);

    const [liveRepo, msgRepo, profileRepo] = await Promise.all([
      getRepo(LiveClassSchema),
      getRepo(LiveClassMessageSchema),
      getRepo(ProfileSchema),
    ]);

    const session = await liveRepo.findOne({ where: { id: sid } });
    if (!session) {
      return NextResponse.json({ error: 'Không tìm thấy phòng học.' }, { status: 404 });
    }

    const allowed = await canUserAccessLiveSession(session, uid, role);
    if (!allowed) {
      return NextResponse.json({ error: 'Bạn không có quyền nhắn tin trong phòng học này.' }, { status: 403 });
    }

    if (session.status !== 'live') {
      return NextResponse.json(
        { error: 'Buổi học trực tuyến đã kết thúc, không thể gửi thêm tin nhắn.' },
        { status: 409 },
      );
    }

    const profile = await profileRepo.findOne({ where: { id: uid } });
    const senderName =
      sanitizeVietnameseText(profile?.full_name) ||
      sanitizeVietnameseText(user.user_metadata?.full_name) ||
      user.email;

    const saved = await msgRepo.save({
      session_id: sid,
      sender_id: uid,
      sender_name: senderName,
      sender_role: role,
      content,
      created_at: new Date().toISOString(),
    });

    return NextResponse.json(
      {
        message: {
          id: saved.id,
          sessionId: sid,
          senderId: uid,
          senderName: saved.sender_name,
          senderRole: saved.sender_role,
          content: saved.content,
          createdAt: saved.created_at,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    console.error('[POST /api/live-classes/[sessionId]/messages] Error:', err);
    return NextResponse.json({ error: 'Không thể gửi tin nhắn. Vui lòng thử lại.' }, { status: 500 });
  }
}
