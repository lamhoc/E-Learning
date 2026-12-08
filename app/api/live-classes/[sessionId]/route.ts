import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth-cache';
import { getRepo } from '@/lib/db/data-source';
import { LiveClassParticipantSchema, LiveClassSchema } from '@/lib/db/entities';
import {
  canUserAccessLiveSession,
  enrichLiveClassSummaries,
  ensureLiveClassTables,
  getLatestMediaStateMap,
  isValidUuid,
  mapParticipantRecord,
  normalizeUuid,
  sweepStaleParticipants,
} from '@/lib/live-classes/server';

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
    return NextResponse.json({ error: 'Vui lòng đăng nhập để xem phòng học.' }, { status: 401 });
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
      return NextResponse.json({ error: 'Không tìm thấy lớp học trực tuyến này.' }, { status: 404 });
    }

    const allowed = await canUserAccessLiveSession(session, user.id, role);
    if (!allowed) {
      return NextResponse.json(
        { error: 'Bạn không có quyền truy cập phòng học trực tuyến này.' },
        { status: 403 },
      );
    }

    if (session.status === 'live') {
      await sweepStaleParticipants(sid);
    }

    const [enrichedList, participantRepo, mediaMap] = await Promise.all([
      enrichLiveClassSummaries([session]),
      getRepo(LiveClassParticipantSchema),
      getLatestMediaStateMap(sid),
    ]);

    const rows = await participantRepo.find({
      where: { session_id: sid },
      order: { joined_at: 'ASC' },
    });

    const visibleParticipants =
      role === 'teacher'
        ? rows.map((p) => mapParticipantRecord(p, mediaMap))
        : rows.filter((p) => p.is_online).map((p) => mapParticipantRecord(p, mediaMap));

    return NextResponse.json({
      session: enrichedList[0],
      participants: visibleParticipants,
    });
  } catch (err) {
    console.error('[GET /api/live-classes/[sessionId]] Error:', err);
    return NextResponse.json({ error: 'Không thể tải thông tin phòng học.' }, { status: 500 });
  }
}
