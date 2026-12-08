import 'server-only';

import crypto from 'node:crypto';
import { In, IsNull } from 'typeorm';
import { getDataSource, getRepo } from '@/lib/db/data-source';
import {
  ClassMembershipSchema,
  ClassSchema,
  LiveClassMessageSchema,
  LiveClassParticipantSchema,
  LiveClassSchema,
  LiveClassSignalSchema,
  ProfileSchema,
  SubjectSchema,
  type AppRole,
  type LiveClassEntity,
  type LiveClassParticipantEntity,
} from '@/lib/db/entities';
import { sanitizeVietnameseText } from '@/lib/utils';
import type {
  LiveClassHistoryDetail,
  LiveClassOptionItem,
  LiveClassParticipantRecord,
  LiveClassSummary,
  LiveParticipantMediaState,
} from './types';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const HEARTBEAT_STALE_MS = 45_000;

declare global {
  var __liveClassSchemaReadyPromise: Promise<void> | undefined;
}

const LIVE_CLASS_DDL_STATEMENTS: string[] = [
  `IF OBJECT_ID('dbo.live_classes', 'U') IS NULL
   BEGIN
     CREATE TABLE dbo.live_classes (
       id UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_live_classes PRIMARY KEY DEFAULT NEWID(),
       title NVARCHAR(255) NOT NULL,
       class_id UNIQUEIDENTIFIER NULL,
       teacher_id UNIQUEIDENTIFIER NOT NULL,
       room_code NVARCHAR(32) NOT NULL CONSTRAINT UQ_live_classes_room_code UNIQUE,
       status NVARCHAR(20) NOT NULL CONSTRAINT DF_live_classes_status DEFAULT N'live'
         CONSTRAINT CK_live_classes_status CHECK (status IN (N'live', N'ended')),
       started_at DATETIME2 NOT NULL CONSTRAINT DF_live_classes_started_at DEFAULT SYSUTCDATETIME(),
       ended_at DATETIME2 NULL,
       duration_seconds INT NOT NULL CONSTRAINT DF_live_classes_duration DEFAULT 0,
       participant_count INT NOT NULL CONSTRAINT DF_live_classes_pcount DEFAULT 0,
       CONSTRAINT FK_live_classes_class FOREIGN KEY (class_id) REFERENCES dbo.classes(id) ON DELETE SET NULL,
       CONSTRAINT FK_live_classes_teacher FOREIGN KEY (teacher_id) REFERENCES dbo.profiles(id) ON DELETE NO ACTION
     );
   END;`,
  `IF OBJECT_ID('dbo.live_class_participants', 'U') IS NULL
   BEGIN
     CREATE TABLE dbo.live_class_participants (
       id UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_live_class_participants PRIMARY KEY DEFAULT NEWID(),
       session_id UNIQUEIDENTIFIER NOT NULL,
       user_id UNIQUEIDENTIFIER NOT NULL,
       full_name NVARCHAR(255) NOT NULL,
       email NVARCHAR(255) NOT NULL,
       student_code NVARCHAR(50) NULL,
       role NVARCHAR(20) NOT NULL CONSTRAINT CK_lcp_role CHECK (role IN (N'teacher', N'student')),
       joined_at DATETIME2 NOT NULL CONSTRAINT DF_lcp_joined_at DEFAULT SYSUTCDATETIME(),
       left_at DATETIME2 NULL,
       last_heartbeat_at DATETIME2 NOT NULL CONSTRAINT DF_lcp_heartbeat DEFAULT SYSUTCDATETIME(),
       duration_seconds INT NOT NULL CONSTRAINT DF_lcp_duration DEFAULT 0,
       is_online BIT NOT NULL CONSTRAINT DF_lcp_online DEFAULT 1,
       CONSTRAINT UQ_lcp_session_user UNIQUE (session_id, user_id),
       CONSTRAINT FK_lcp_session FOREIGN KEY (session_id) REFERENCES dbo.live_classes(id) ON DELETE CASCADE,
       CONSTRAINT FK_lcp_user FOREIGN KEY (user_id) REFERENCES dbo.users(id) ON DELETE NO ACTION
     );
   END;`,
  `IF OBJECT_ID('dbo.live_class_messages', 'U') IS NULL
   BEGIN
     CREATE TABLE dbo.live_class_messages (
       id UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_live_class_messages PRIMARY KEY DEFAULT NEWID(),
       session_id UNIQUEIDENTIFIER NOT NULL,
       sender_id UNIQUEIDENTIFIER NOT NULL,
       sender_name NVARCHAR(255) NOT NULL,
       sender_role NVARCHAR(20) NOT NULL CONSTRAINT CK_lcm_sender_role CHECK (sender_role IN (N'teacher', N'student')),
       content NVARCHAR(MAX) NOT NULL,
       created_at DATETIME2 NOT NULL CONSTRAINT DF_lcm_created_at DEFAULT SYSUTCDATETIME(),
       CONSTRAINT FK_lcm_session FOREIGN KEY (session_id) REFERENCES dbo.live_classes(id) ON DELETE CASCADE,
       CONSTRAINT FK_lcm_sender FOREIGN KEY (sender_id) REFERENCES dbo.users(id) ON DELETE NO ACTION
     );
   END;`,
  `IF OBJECT_ID('dbo.live_class_signals', 'U') IS NULL
   BEGIN
     CREATE TABLE dbo.live_class_signals (
       id UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_live_class_signals PRIMARY KEY DEFAULT NEWID(),
       session_id UNIQUEIDENTIFIER NOT NULL,
       from_user_id NVARCHAR(64) NOT NULL,
       to_user_id NVARCHAR(64) NOT NULL,
       signal_type NVARCHAR(24) NOT NULL
         CONSTRAINT CK_lcs_signal_type CHECK (signal_type IN (N'offer', N'answer', N'ice', N'media-state')),
       payload NVARCHAR(MAX) NOT NULL,
       created_at DATETIME2 NOT NULL CONSTRAINT DF_lcs_created_at DEFAULT SYSUTCDATETIME(),
       CONSTRAINT FK_lcs_session FOREIGN KEY (session_id) REFERENCES dbo.live_classes(id) ON DELETE CASCADE
     );
   END;`,
  `IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'idx_live_classes_teacher_status_started' AND object_id = OBJECT_ID('dbo.live_classes'))
     CREATE INDEX idx_live_classes_teacher_status_started ON dbo.live_classes(teacher_id, status, started_at DESC);`,
  `IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'idx_live_classes_status_class_started' AND object_id = OBJECT_ID('dbo.live_classes'))
     CREATE INDEX idx_live_classes_status_class_started ON dbo.live_classes(status, class_id, started_at DESC);`,
  `IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'idx_lcp_session_online' AND object_id = OBJECT_ID('dbo.live_class_participants'))
     CREATE INDEX idx_lcp_session_online ON dbo.live_class_participants(session_id, is_online, joined_at ASC);`,
  `IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'idx_lcm_session_created' AND object_id = OBJECT_ID('dbo.live_class_messages'))
     CREATE INDEX idx_lcm_session_created ON dbo.live_class_messages(session_id, created_at ASC);`,
  `IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'idx_lcs_session_target_created' AND object_id = OBJECT_ID('dbo.live_class_signals'))
     CREATE INDEX idx_lcs_session_target_created ON dbo.live_class_signals(session_id, to_user_id, created_at ASC);`,
];

/**
 * Đảm bảo 4 bảng Lớp học trực tuyến luôn tồn tại trong SQL Server (idempotent 100%, chạy 1 lần / process).
 */
export async function ensureLiveClassTables(): Promise<void> {
  if (!globalThis.__liveClassSchemaReadyPromise) {
    globalThis.__liveClassSchemaReadyPromise = (async () => {
      const ds = await getDataSource();
      for (const stmt of LIVE_CLASS_DDL_STATEMENTS) {
        await ds.query(stmt);
      }
    })().catch((err) => {
      globalThis.__liveClassSchemaReadyPromise = undefined;
      throw err;
    });
  }
  return globalThis.__liveClassSchemaReadyPromise;
}

export function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `LHU-${code}`;
}

export function normalizeUuid(id: string | null | undefined): string {
  return String(id ?? '').trim().toLowerCase();
}

export function isValidUuid(id: string | null | undefined): boolean {
  return typeof id === 'string' && UUID_RE.test(id.trim());
}

/**
 * Kiểm tra người dùng hiện tại có được phép truy cập phòng học `session` hay không.
 * - Giảng viên: chỉ được truy cập lớp do chính mình tạo (`session.teacher_id === userId`).
 * - Sinh viên: chỉ được truy cập nếu buổi học mở công khai (`class_id === null`) HOẶC sinh viên thuộc lớp học phần đó.
 */
export async function canUserAccessLiveSession(
  session: LiveClassEntity,
  userId: string,
  role: AppRole | null,
): Promise<boolean> {
  const uid = normalizeUuid(userId);
  if (role === 'teacher') {
    return normalizeUuid(session.teacher_id) === uid;
  }
  if (role === 'student') {
    if (!session.class_id) return true;
    const membershipRepo = await getRepo(ClassMembershipSchema);
    const membership = await membershipRepo.findOne({
      where: {
        class_id: normalizeUuid(session.class_id),
        student_id: uid,
      },
    });
    return Boolean(membership);
  }
  return false;
}

const lastSweepAtBySession = new Map<string, number>();
const SWEEP_THROTTLE_MS = 5_000;

/**
 * Dọn các thành viên bị mất kết nối quá `HEARTBEAT_STALE_MS` (chỉ cập nhật is_online = 0 & left_at).
 * Có throttle 5s/phòng để tránh quét lặp lại ở mọi chu kỳ polling signaling.
 */
export async function sweepStaleParticipants(sessionId: string, force = false): Promise<void> {
  const sid = normalizeUuid(sessionId);
  const nowMs = Date.now();
  if (!force) {
    const last = lastSweepAtBySession.get(sid) ?? 0;
    if (nowMs - last < SWEEP_THROTTLE_MS) return;
  }
  lastSweepAtBySession.set(sid, nowMs);

  const participantRepo = await getRepo(LiveClassParticipantSchema);
  const onlineRows = await participantRepo.find({
    where: { session_id: sid, is_online: true },
  });

  const staleToUpdate: LiveClassParticipantEntity[] = [];

  for (const p of onlineRows) {
    const hbMs = Date.parse(p.last_heartbeat_at || p.joined_at);
    if (!Number.isNaN(hbMs) && nowMs - hbMs > HEARTBEAT_STALE_MS) {
      p.is_online = false;
      p.left_at = new Date(hbMs).toISOString();
      if (p.duration_seconds <= 0) {
        const joinedMs = Date.parse(p.joined_at);
        if (!Number.isNaN(joinedMs)) {
          p.duration_seconds = Math.max(1, Math.round((hbMs - joinedMs) / 1000));
        }
      }
      staleToUpdate.push(p);
    }
  }

  if (staleToUpdate.length > 0) {
    await participantRepo.save(staleToUpdate);
  }
}

export function mapParticipantRecord(
  p: LiveClassParticipantEntity,
  mediaMap?: Map<string, LiveParticipantMediaState>,
): LiveClassParticipantRecord {
  const uid = normalizeUuid(p.user_id);
  const nowMs = Date.now();
  const hbMs = Date.parse(p.last_heartbeat_at || p.joined_at);
  const liveExtraSec =
    p.is_online && !Number.isNaN(hbMs)
      ? Math.max(0, Math.min(30, Math.round((nowMs - hbMs) / 1000)))
      : 0;

  return {
    id: p.id,
    userId: uid,
    fullName: sanitizeVietnameseText(p.full_name) || p.email,
    email: p.email,
    studentCode: p.student_code ?? null,
    role: p.role,
    joinedAt: p.joined_at,
    leftAt: p.left_at,
    lastHeartbeatAt: p.last_heartbeat_at,
    durationSeconds: Math.max(0, (Number(p.duration_seconds) || 0) + liveExtraSec),
    isOnline: Boolean(p.is_online),
    ...(mediaMap ? { mediaState: mediaMap.get(uid) ?? { camOn: false, micOn: false, screenSharing: false } } : {}),
  };
}

/**
 * Làm giàu danh sách phiên lớp học trực tuyến (kèm tên lớp, tên môn, tên giảng viên, số người online/tổng).
 */
export async function enrichLiveClassSummaries(
  sessions: LiveClassEntity[],
): Promise<LiveClassSummary[]> {
  if (sessions.length === 0) return [];

  const sessionIds = sessions.map((s) => normalizeUuid(s.id));
  const classIds = Array.from(
    new Set(sessions.map((s) => s.class_id).filter((id): id is string => Boolean(id)).map(normalizeUuid)),
  );
  const teacherIds = Array.from(new Set(sessions.map((s) => normalizeUuid(s.teacher_id))));

  const [classRepo, subjectRepo, profileRepo, participantRepo] = await Promise.all([
    getRepo(ClassSchema),
    getRepo(SubjectSchema),
    getRepo(ProfileSchema),
    getRepo(LiveClassParticipantSchema),
  ]);

  const [classes, teachers, participants] = await Promise.all([
    classIds.length > 0 ? classRepo.find({ where: { id: In(classIds) } }) : Promise.resolve([]),
    teacherIds.length > 0 ? profileRepo.find({ where: { id: In(teacherIds) } }) : Promise.resolve([]),
    participantRepo.find({ where: { session_id: In(sessionIds) } }),
  ]);

  const subjectIds = Array.from(new Set(classes.map((c) => normalizeUuid(c.subject_id))));
  const subjects =
    subjectIds.length > 0 ? await subjectRepo.find({ where: { id: In(subjectIds) } }) : [];

  const classMap = new Map(classes.map((c) => [normalizeUuid(c.id), c]));
  const subjectMap = new Map(subjects.map((s) => [normalizeUuid(s.id), s]));
  const teacherMap = new Map(teachers.map((t) => [normalizeUuid(t.id), t]));

  const participantsBySession = new Map<string, LiveClassParticipantEntity[]>();
  const nowMs = Date.now();
  for (const p of participants) {
    const sid = normalizeUuid(p.session_id);
    const list = participantsBySession.get(sid) ?? [];
    list.push(p);
    participantsBySession.set(sid, list);
  }

  return sessions.map((s) => {
    const sid = normalizeUuid(s.id);
    const cls = s.class_id ? classMap.get(normalizeUuid(s.class_id)) : undefined;
    const subj = cls ? subjectMap.get(normalizeUuid(cls.subject_id)) : undefined;
    const teacher = teacherMap.get(normalizeUuid(s.teacher_id));
    const pList = participantsBySession.get(sid) ?? [];

    const onlineCount = pList.filter((p) => {
      if (!p.is_online) return false;
      const hb = Date.parse(p.last_heartbeat_at || p.joined_at);
      return Number.isNaN(hb) || nowMs - hb <= HEARTBEAT_STALE_MS;
    }).length;

    const studentCount = pList.filter((p) => p.role === 'student').length;
    const totalCount =
      s.status === 'ended'
        ? Math.max(Number(s.participant_count) || 0, pList.length)
        : Math.max(pList.length, onlineCount);

    let durationSeconds = Number(s.duration_seconds) || 0;
    if (s.status === 'live') {
      const startMs = Date.parse(s.started_at);
      if (!Number.isNaN(startMs)) {
        durationSeconds = Math.max(0, Math.floor((nowMs - startMs) / 1000));
      }
    }

    return {
      id: sid,
      title: sanitizeVietnameseText(s.title) || s.title,
      classId: cls ? normalizeUuid(cls.id) : null,
      className: cls ? `${sanitizeVietnameseText(cls.name)} (${cls.class_code})` : null,
      subjectName: subj ? sanitizeVietnameseText(subj.name) : null,
      teacherId: normalizeUuid(s.teacher_id),
      teacherName: sanitizeVietnameseText(teacher?.full_name) || 'Giảng viên',
      roomCode: s.room_code,
      status: s.status,
      startedAt: s.started_at,
      endedAt: s.ended_at,
      durationSeconds,
      participantCount: totalCount,
      studentCount,
      onlineCount,
    };
  });
}

/**
 * Tải danh sách lớp học phần mà Giảng viên phụ trách (dùng cho dropdown mở lớp trực tuyến).
 */
export async function getTeacherLiveClassOptions(teacherId: string): Promise<LiveClassOptionItem[]> {
  const [classRepo, subjectRepo] = await Promise.all([
    getRepo(ClassSchema),
    getRepo(SubjectSchema),
  ]);

  const classes = await classRepo.find({
    where: { teacher_id: normalizeUuid(teacherId), archived_at: IsNull() },
    order: { created_at: 'DESC' },
  });

  if (classes.length === 0) return [];
  const subjectIds = Array.from(new Set(classes.map((c) => normalizeUuid(c.subject_id))));
  const subjects = await subjectRepo.find({ where: { id: In(subjectIds) } });
  const subjectMap = new Map(subjects.map((s) => [normalizeUuid(s.id), s]));

  return classes.map((c) => ({
    id: normalizeUuid(c.id),
    name: sanitizeVietnameseText(c.name) || c.name,
    classCode: c.class_code,
    subjectName: sanitizeVietnameseText(subjectMap.get(normalizeUuid(c.subject_id))?.name) || 'Môn học',
  }));
}

/**
 * Lấy đầy đủ dữ liệu trang Giảng viên: phòng đang mở, lịch sử đã kết thúc & danh sách lớp phụ trách.
 */
export async function getTeacherLiveClassesDashboardData(teacherId: string) {
  await ensureLiveClassTables();
  const liveRepo = await getRepo(LiveClassSchema);

  const [allSessions, teacherClasses] = await Promise.all([
    liveRepo.find({
      where: { teacher_id: normalizeUuid(teacherId) },
      order: { started_at: 'DESC' },
      take: 100,
    }),
    getTeacherLiveClassOptions(teacherId),
  ]);

  const enriched = await enrichLiveClassSummaries(allSessions);
  const activeSessions = enriched.filter((s) => s.status === 'live');
  const historySessions = enriched.filter((s) => s.status === 'ended');

  return {
    activeSessions,
    historySessions,
    teacherClasses,
  };
}

/**
 * Lấy danh sách các buổi học ĐANG MỞ (`status = 'live'`) mà Sinh viên được phép tham gia.
 * Tuyệt đối KHÔNG trả về buổi học đã kết thúc.
 */
export async function getStudentActiveLiveClasses(studentId: string): Promise<LiveClassSummary[]> {
  await ensureLiveClassTables();
  const [membershipRepo, liveRepo] = await Promise.all([
    getRepo(ClassMembershipSchema),
    getRepo(LiveClassSchema),
  ]);

  const memberships = await membershipRepo.find({
    where: { student_id: normalizeUuid(studentId) },
  });
  const enrolledClassIds = new Set(memberships.map((m) => normalizeUuid(m.class_id)));

  const liveSessions = await liveRepo.find({
    where: { status: 'live' },
    order: { started_at: 'DESC' },
    take: 50,
  });

  const eligible = liveSessions.filter(
    (s) => !s.class_id || enrolledClassIds.has(normalizeUuid(s.class_id)),
  );

  return enrichLiveClassSummaries(eligible);
}

/**
 * Lấy chi tiết lịch sử buổi học & danh sách điểm danh đầy đủ (chỉ dùng cho Giảng viên chủ phòng).
 */
export async function getLiveClassHistoryDetail(
  sessionId: string,
  teacherId: string,
): Promise<LiveClassHistoryDetail | null> {
  await ensureLiveClassTables();
  const [liveRepo, participantRepo] = await Promise.all([
    getRepo(LiveClassSchema),
    getRepo(LiveClassParticipantSchema),
  ]);

  const session = await liveRepo.findOne({ where: { id: normalizeUuid(sessionId) } });
  if (!session || normalizeUuid(session.teacher_id) !== normalizeUuid(teacherId)) {
    return null;
  }

  const [enrichedList, participants] = await Promise.all([
    enrichLiveClassSummaries([session]),
    participantRepo.find({
      where: { session_id: normalizeUuid(sessionId) },
      order: { joined_at: 'ASC' },
    }),
  ]);

  const summary = enrichedList[0];
  if (!summary) return null;

  // Sắp xếp: Giảng viên đầu tiên hoặc theo giờ vào tăng dần (giữ thứ tự giờ vào rõ ràng, đưa GV lên đầu nếu cùng thời điểm)
  const ordered = [...participants].sort((a, b) => {
    if (a.role !== b.role) return a.role === 'teacher' ? -1 : 1;
    return Date.parse(a.joined_at) - Date.parse(b.joined_at);
  });

  return {
    ...summary,
    participants: ordered.map((p) => mapParticipantRecord(p)),
  };
}

/**
 * Kết thúc buổi học trực tuyến (CHỈ Giảng viên chủ phòng):
 * - Chốt status = 'ended', ended_at = NOW(), tính duration_seconds chính xác.
 * - Chốt left_at, is_online = 0 và thời lượng cho toàn bộ thành viên.
 * - Lưu chốt participant_count và dọn sạch tín hiệu WebRTC tạm trong live_class_signals.
 */
export async function endLiveClassSession(
  sessionId: string,
  teacherId: string,
): Promise<LiveClassHistoryDetail | null> {
  await ensureLiveClassTables();
  const sid = normalizeUuid(sessionId);
  const tid = normalizeUuid(teacherId);

  const [liveRepo, participantRepo, signalRepo] = await Promise.all([
    getRepo(LiveClassSchema),
    getRepo(LiveClassParticipantSchema),
    getRepo(LiveClassSignalSchema),
  ]);

  const session = await liveRepo.findOne({ where: { id: sid } });
  if (!session || normalizeUuid(session.teacher_id) !== tid) {
    return null;
  }

  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const nowMs = nowDate.getTime();

  if (session.status !== 'ended') {
    const participants = await participantRepo.find({ where: { session_id: sid } });

    const startMs = Date.parse(session.started_at);
    const totalDuration = !Number.isNaN(startMs)
      ? Math.max(1, Math.round((nowMs - startMs) / 1000))
      : 1;

    // 1. Chốt trạng thái buổi học sang 'ended' TRƯỚC để mọi heartbeat đang bay dở bị chặn ngay lập tức
    session.status = 'ended';
    session.ended_at = nowIso;
    session.duration_seconds = totalDuration;
    session.participant_count = participants.length;
    await liveRepo.save(session);

    // 2. Chốt điểm danh nguyên tử cho toàn bộ người tham gia (is_online = 0, left_at != NULL, duration_seconds chuẩn)
    const ds = await getDataSource();
    await ds.query(
      `UPDATE dbo.live_class_participants
       SET
         duration_seconds = CASE
           WHEN is_online = 1 THEN
             CASE
               WHEN duration_seconds + CASE
                 WHEN DATEDIFF(SECOND, last_heartbeat_at, @0) BETWEEN 0 AND 60 THEN DATEDIFF(SECOND, last_heartbeat_at, @0)
                 ELSE 0
               END > 0
               THEN duration_seconds + CASE
                 WHEN DATEDIFF(SECOND, last_heartbeat_at, @0) BETWEEN 0 AND 60 THEN DATEDIFF(SECOND, last_heartbeat_at, @0)
                 ELSE 0
               END
               ELSE CASE WHEN DATEDIFF(SECOND, joined_at, @0) > 0 THEN DATEDIFF(SECOND, joined_at, @0) ELSE 1 END
             END
           WHEN duration_seconds <= 0 THEN
             CASE WHEN DATEDIFF(SECOND, joined_at, COALESCE(left_at, @0)) > 0 THEN DATEDIFF(SECOND, joined_at, COALESCE(left_at, @0)) ELSE 1 END
           ELSE duration_seconds
         END,
         left_at = CASE WHEN is_online = 1 OR left_at IS NULL THEN @0 ELSE left_at END,
         is_online = 0,
         last_heartbeat_at = CASE WHEN is_online = 1 THEN @0 ELSE last_heartbeat_at END
       WHERE session_id = @1`,
      [nowDate, sid],
    );

    // 3. Dọn sạch dữ liệu tín hiệu WebRTC tạm của phiên này
    await signalRepo.delete({ session_id: sid });
  }

  return getLiveClassHistoryDetail(sid, tid);
}

/**
 * Helper tải bản đồ trạng thái media (cam/mic/screenSharing/instanceId) mới nhất của từng user trong phòng.
 */
export async function getLatestMediaStateMap(
  sessionId: string,
): Promise<Map<string, LiveParticipantMediaState>> {
  const signalRepo = await getRepo(LiveClassSignalSchema);
  const rows = await signalRepo.find({
    where: { session_id: normalizeUuid(sessionId), signal_type: 'media-state' },
    order: { created_at: 'ASC' },
  });

  const map = new Map<string, LiveParticipantMediaState>();
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.payload) as Partial<LiveParticipantMediaState>;
      const instanceId =
        typeof parsed.instanceId === 'string' && parsed.instanceId.trim()
          ? parsed.instanceId.trim().slice(0, 64)
          : undefined;
      map.set(normalizeUuid(row.from_user_id), {
        camOn: Boolean(parsed.camOn),
        micOn: Boolean(parsed.micOn),
        screenSharing: Boolean(parsed.screenSharing),
        ...(instanceId ? { instanceId } : {}),
      });
    } catch {
      // Ignore malformed payload
    }
  }
  return map;
}

/**
 * Helper cập nhật trạng thái media của người dùng (xóa bản cũ + ghi bản mới để bảng tín hiệu luôn gọn nhẹ).
 */
export async function upsertMediaStateSignal(
  sessionId: string,
  fromUserId: string,
  state: LiveParticipantMediaState,
): Promise<void> {
  const signalRepo = await getRepo(LiveClassSignalSchema);
  const sid = normalizeUuid(sessionId);
  const uid = normalizeUuid(fromUserId);

  const instanceId =
    typeof state.instanceId === 'string' && state.instanceId.trim()
      ? state.instanceId.trim().slice(0, 64)
      : undefined;

  await signalRepo.delete({
    session_id: sid,
    from_user_id: uid,
    signal_type: 'media-state',
  });

  await signalRepo.insert({
    session_id: sid,
    from_user_id: uid,
    to_user_id: '*',
    signal_type: 'media-state',
    payload: JSON.stringify({
      camOn: Boolean(state.camOn),
      micOn: Boolean(state.micOn),
      screenSharing: Boolean(state.screenSharing),
      ...(instanceId ? { instanceId } : {}),
    }),
    created_at: new Date().toISOString(),
  });
}

/**
 * Xóa sạch các gói offer/answer/ice cũ liên quan tới `userId` khi người đó vừa vào phòng hoặc F5 reload,
 * tránh tiêu thụ nhầm SDP/ICE đã chết từ tab cũ.
 */
export async function clearUserTransientSignals(
  sessionId: string,
  userId: string,
): Promise<void> {
  const ds = await getDataSource();
  const sid = normalizeUuid(sessionId);
  const uid = normalizeUuid(userId);
  await ds.query(
    `DELETE FROM dbo.live_class_signals
     WHERE session_id = @0
       AND signal_type IN (N'offer', N'answer', N'ice')
       AND (from_user_id = @1 OR to_user_id = @1)`,
    [sid, uid],
  );
}

/**
 * Lấy tin nhắn gần nhất trong phòng học.
 */
export async function getLiveClassMessages(sessionId: string) {
  const msgRepo = await getRepo(LiveClassMessageSchema);
  const rows = await msgRepo.find({
    where: { session_id: normalizeUuid(sessionId) },
    order: { created_at: 'ASC' },
    take: 250,
  });

  return rows.map((m) => ({
    id: m.id,
    sessionId: normalizeUuid(m.session_id),
    senderId: normalizeUuid(m.sender_id),
    senderName: sanitizeVietnameseText(m.sender_name) || m.sender_name,
    senderRole: m.sender_role,
    content: m.content,
    createdAt: m.created_at,
  }));
}
