import { NextResponse } from 'next/server';
import {
  canUserAccessLiveSessionCached,
  clearSessionScreenFrame,
  ensureLiveClassTables,
  getCachedLiveSession,
  getFastLiveSessionUser,
  getSessionScreenFrame,
  isValidUuid,
  normalizeUuid,
  setSessionScreenFrame,
} from '@/lib/live-classes/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, no-cache, must-revalidate' };

type RouteContext = {
  params: Promise<{ sessionId: string }>;
};

/**
 * GET /api/live-classes/[sessionId]/screen-frame
 * Trả về khung hình JPEG trình chiếu mới nhất (dùng làm tầng dự phòng siêu bền khi WebRTC chưa kịp nối xong qua tường lửa cực đoan).
 */
export async function GET(_request: Request, context: RouteContext) {
  const { user, role, error } = await getFastLiveSessionUser();
  if (error || !user || !role) {
    return NextResponse.json({ error: 'Vui lòng đăng nhập.' }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const { sessionId } = await context.params;
  if (!isValidUuid(sessionId)) {
    return NextResponse.json({ error: 'Mã phòng học không hợp lệ.' }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const sid = normalizeUuid(sessionId);
  const uid = normalizeUuid(user.id);

  await ensureLiveClassTables();
  const session = await getCachedLiveSession(sid);
  if (!session || session.status !== 'live') {
    return NextResponse.json({ active: false }, { headers: NO_STORE_HEADERS });
  }

  const allowed = await canUserAccessLiveSessionCached(session, uid, role);
  if (!allowed) {
    return NextResponse.json({ error: 'Không có quyền xem nội dung phòng này.' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const frame = getSessionScreenFrame(sid);
  if (!frame) {
    return NextResponse.json({ active: false }, { headers: NO_STORE_HEADERS });
  }

  return NextResponse.json(
    {
      active: true,
      sharerUserId: frame.sharerUserId,
      frameDataUrl: frame.frameDataUrl,
      updatedAt: frame.updatedAt,
    },
    { headers: NO_STORE_HEADERS },
  );
}

/**
 * POST /api/live-classes/[sessionId]/screen-frame
 * Người đang trình chiếu gửi khung hình JPEG nén nhẹ (~1 fps) hoặc xóa khi dừng chiếu.
 */
export async function POST(request: Request, context: RouteContext) {
  const { user, role, error } = await getFastLiveSessionUser();
  if (error || !user || !role) {
    return NextResponse.json({ error: 'Vui lòng đăng nhập.' }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const { sessionId } = await context.params;
  if (!isValidUuid(sessionId)) {
    return NextResponse.json({ error: 'Mã phòng học không hợp lệ.' }, { status: 400, headers: NO_STORE_HEADERS });
  }

  let body: { frameDataUrl?: unknown; clear?: unknown } = {};
  try {
    const parsed = await request.json();
    if (parsed && typeof parsed === 'object') body = parsed as typeof body;
  } catch {
    return NextResponse.json({ error: 'JSON không hợp lệ.' }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const sid = normalizeUuid(sessionId);
  const uid = normalizeUuid(user.id);

  if (body.clear === true) {
    clearSessionScreenFrame(sid, uid);
    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
  }

  const frameDataUrl = typeof body.frameDataUrl === 'string' ? body.frameDataUrl : '';
  if (
    !frameDataUrl.startsWith('data:image/jpeg;base64,') &&
    !frameDataUrl.startsWith('data:image/webp;base64,')
  ) {
    return NextResponse.json({ error: 'Định dạng ảnh khung hình không hợp lệ.' }, { status: 400, headers: NO_STORE_HEADERS });
  }
  if (frameDataUrl.length > 260_000) {
    return NextResponse.json({ error: 'Khung hình vượt quá giới hạn dung lượng.' }, { status: 413, headers: NO_STORE_HEADERS });
  }

  await ensureLiveClassTables();
  const session = await getCachedLiveSession(sid);
  if (!session || session.status !== 'live') {
    return NextResponse.json({ ok: false, status: 'ended' }, { headers: NO_STORE_HEADERS });
  }

  const allowed = await canUserAccessLiveSessionCached(session, uid, role);
  if (!allowed) {
    return NextResponse.json({ error: 'Không có quyền trình chiếu trong phòng này.' }, { status: 403, headers: NO_STORE_HEADERS });
  }

  setSessionScreenFrame(sid, uid, frameDataUrl);
  return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
}
