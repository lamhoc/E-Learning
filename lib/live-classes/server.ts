import 'server-only';

import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { In, IsNull } from 'typeorm';
import { SESSION_COOKIE_NAME, verifySessionToken } from '@/lib/auth/session';
import type { AuthenticatedUser } from '@/lib/auth-cache';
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

type LiveClassRuntimeCaches = {
  lastSweepAtBySession: Map<string, number>;
  sessionAccessCache: Map<string, { allowed: boolean; exp: number }>;
  lastHeartbeatWriteMap: Map<string, number>;
  fastUserCache: Map<
    string,
    { user: AuthenticatedUser | null; role: AppRole | null; error: string | null; exp: number }
  >;
  fastUserInFlight: Map<
    string,
    Promise<{ user: AuthenticatedUser | null; role: AppRole | null; error: string | null }>
  >;
  liveSessionMetaCache: Map<string, { session: LiveClassEntity; exp: number }>;
  onlineParticipantsCache: Map<string, { participants: LiveClassParticipantRecord[]; exp: number }>;
  liveMessagesCache: Map<
    string,
    {
      messages: Array<{
        id: string;
        sessionId: string;
        senderId: string;
        senderName: string;
        senderRole: 'teacher' | 'student' | 'system';
        content: string;
        createdAt: string;
      }>;
      exp: number;
    }
  >;
  recentSystemEventMap: Map<string, number>;
  pendingSignalHintSet: Set<string>;
  lastSignalDbSweepMap: Map<string, number>;
};

declare global {
  var __liveClassSchemaReadyPromise: Promise<void> | undefined;
  var __liveScreenFrameCache:
    | Map<string, { sharerUserId: string; frameDataUrl: string; updatedAt: number }>
    | undefined;
  var __liveClassRuntimeCaches: LiveClassRuntimeCaches | undefined;
}

function getRuntimeCaches(): LiveClassRuntimeCaches {
  if (!globalThis.__liveClassRuntimeCaches) {
    globalThis.__liveClassRuntimeCaches = {
      lastSweepAtBySession: new Map(),
      sessionAccessCache: new Map(),
      lastHeartbeatWriteMap: new Map(),
      fastUserCache: new Map(),
      fastUserInFlight: new Map(),
      liveSessionMetaCache: new Map(),
      onlineParticipantsCache: new Map(),
      liveMessagesCache: new Map(),
      recentSystemEventMap: new Map(),
      pendingSignalHintSet: new Set(),
      lastSignalDbSweepMap: new Map(),
    };
  }
  return globalThis.__liveClassRuntimeCaches;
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
       cam_on BIT NOT NULL CONSTRAINT DF_lcp_cam_on DEFAULT 0,
       mic_on BIT NOT NULL CONSTRAINT DF_lcp_mic_on DEFAULT 0,
       screen_sharing BIT NOT NULL CONSTRAINT DF_lcp_screen_sharing DEFAULT 0,
       client_instance_id NVARCHAR(64) NULL,
       CONSTRAINT UQ_lcp_session_user UNIQUE (session_id, user_id),
       CONSTRAINT FK_lcp_session FOREIGN KEY (session_id) REFERENCES dbo.live_classes(id) ON DELETE CASCADE,
       CONSTRAINT FK_lcp_user FOREIGN KEY (user_id) REFERENCES dbo.users(id) ON DELETE NO ACTION
     );
   END;`,
  `IF OBJECT_ID('dbo.live_class_participants', 'U') IS NOT NULL AND COL_LENGTH('dbo.live_class_participants', 'cam_on') IS NULL
     ALTER TABLE dbo.live_class_participants ADD cam_on BIT NOT NULL CONSTRAINT DF_lcp_cam_on_mig DEFAULT 0;`,
  `IF OBJECT_ID('dbo.live_class_participants', 'U') IS NOT NULL AND COL_LENGTH('dbo.live_class_participants', 'mic_on') IS NULL
     ALTER TABLE dbo.live_class_participants ADD mic_on BIT NOT NULL CONSTRAINT DF_lcp_mic_on_mig DEFAULT 0;`,
  `IF OBJECT_ID('dbo.live_class_participants', 'U') IS NOT NULL AND COL_LENGTH('dbo.live_class_participants', 'screen_sharing') IS NULL
     ALTER TABLE dbo.live_class_participants ADD screen_sharing BIT NOT NULL CONSTRAINT DF_lcp_screen_mig DEFAULT 0;`,
  `IF OBJECT_ID('dbo.live_class_participants', 'U') IS NOT NULL AND COL_LENGTH('dbo.live_class_participants', 'client_instance_id') IS NULL
     ALTER TABLE dbo.live_class_participants ADD client_instance_id NVARCHAR(64) NULL;`,
  `IF OBJECT_ID('dbo.live_class_messages', 'U') IS NULL
   BEGIN
     CREATE TABLE dbo.live_class_messages (
       id UNIQUEIDENTIFIER NOT NULL CONSTRAINT PK_live_class_messages PRIMARY KEY DEFAULT NEWID(),
       session_id UNIQUEIDENTIFIER NOT NULL,
       sender_id UNIQUEIDENTIFIER NOT NULL,
       sender_name NVARCHAR(255) NOT NULL,
       sender_role NVARCHAR(20) NOT NULL CONSTRAINT CK_lcm_sender_role CHECK (sender_role IN (N'teacher', N'student', N'system')),
       content NVARCHAR(MAX) NOT NULL,
       created_at DATETIME2 NOT NULL CONSTRAINT DF_lcm_created_at DEFAULT SYSUTCDATETIME(),
       CONSTRAINT FK_lcm_session FOREIGN KEY (session_id) REFERENCES dbo.live_classes(id) ON DELETE CASCADE,
       CONSTRAINT FK_lcm_sender FOREIGN KEY (sender_id) REFERENCES dbo.users(id) ON DELETE NO ACTION
     );
   END;`,
  `IF OBJECT_ID('dbo.live_class_messages', 'U') IS NOT NULL
   BEGIN
     IF EXISTS (
       SELECT 1
       FROM sys.check_constraints
       WHERE parent_object_id = OBJECT_ID('dbo.live_class_messages')
         AND name = 'CK_lcm_sender_role'
         AND definition NOT LIKE '%system%'
     )
     BEGIN
       ALTER TABLE dbo.live_class_messages DROP CONSTRAINT CK_lcm_sender_role;
       ALTER TABLE dbo.live_class_messages
         ADD CONSTRAINT CK_lcm_sender_role CHECK (sender_role IN (N'teacher', N'student', N'system'));
     END
   END;`,
  `IF OBJECT_ID('dbo.live_class_signals', 'U') IS NULL
   BEGIN
     CREATE TABLE dbo.live_class_signals (
       seq_id BIGINT IDENTITY(1,1) NOT NULL,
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
  `IF OBJECT_ID('dbo.live_class_signals', 'U') IS NOT NULL AND COL_LENGTH('dbo.live_class_signals', 'seq_id') IS NULL
     ALTER TABLE dbo.live_class_signals ADD seq_id BIGINT IDENTITY(1,1) NOT NULL;`,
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
  `IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'idx_lcs_session_target_seq' AND object_id = OBJECT_ID('dbo.live_class_signals'))
     CREATE INDEX idx_lcs_session_target_seq ON dbo.live_class_signals(session_id, to_user_id, seq_id ASC);`,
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

const SWEEP_THROTTLE_MS = 15_000;

/**
 * Dọn các thành viên bị mất kết nối quá `HEARTBEAT_STALE_MS` (chỉ cập nhật is_online = 0 & left_at).
 * Có throttle 5s/phòng để tránh quét lặp lại ở mọi chu kỳ polling signaling.
 */
export async function sweepStaleParticipants(sessionId: string, force = false): Promise<void> {
  const { lastSweepAtBySession } = getRuntimeCaches();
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
      p.cam_on = false;
      p.mic_on = false;
      p.screen_sharing = false;
      p.left_at = new Date(hbMs).toISOString();
      clearSessionScreenFrame(sid, p.user_id);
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
    for (const p of staleToUpdate) {
      await appendLiveClassSystemMessage(sid, p.user_id, p.full_name, p.role, 'left');
    }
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

  const fallbackMedia = mediaMap?.get(uid);
  const instanceId =
    (typeof p.client_instance_id === 'string' && p.client_instance_id.trim()
      ? p.client_instance_id.trim()
      : undefined) || fallbackMedia?.instanceId;

  const resolvedMediaState: LiveParticipantMediaState = {
    camOn: p.cam_on !== undefined ? Boolean(p.cam_on) : Boolean(fallbackMedia?.camOn),
    micOn: p.mic_on !== undefined ? Boolean(p.mic_on) : Boolean(fallbackMedia?.micOn),
    screenSharing:
      p.screen_sharing !== undefined
        ? Boolean(p.screen_sharing)
        : Boolean(fallbackMedia?.screenSharing),
    ...(instanceId ? { instanceId } : {}),
  };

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
    mediaState: resolvedMediaState,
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
         cam_on = 0,
         mic_on = 0,
         screen_sharing = 0,
         last_heartbeat_at = CASE WHEN is_online = 1 THEN @0 ELSE last_heartbeat_at END
       WHERE session_id = @1`,
      [nowDate, sid],
    );

    // 3. Dọn sạch dữ liệu tín hiệu WebRTC tạm & cache khung hình trình chiếu của phiên này
    await signalRepo.delete({ session_id: sid });
    clearSessionScreenFrame(sid);
    invalidateSessionAccessCache(sid);
  }

  return getLiveClassHistoryDetail(sid, tid);
}

/**
 * Xác thực nhanh cho các endpoint real-time tần suất cao (`/signal`, `/messages`, `/ice-servers`, `/screen-frame`):
 * - Luôn xác minh chữ ký mật mã JWT trên mọi request (không bỏ qua kiểm tra token).
 * - Cache kết quả kiểm tra trạng thái khóa/role từ SQL Server trong 15 giây (dùng chung toàn process qua `globalThis`).
 */
export async function getFastLiveSessionUser(): Promise<{
  user: AuthenticatedUser | null;
  role: AppRole | null;
  error: string | null;
}> {
  const { fastUserCache, fastUserInFlight } = getRuntimeCaches();
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const payload = await verifySessionToken(token);
  if (!payload) {
    return { user: null, role: null, error: null };
  }

  const cacheKey = `${payload.sub}:${payload.role}`;
  const now = Date.now();
  const hit = fastUserCache.get(cacheKey);
  if (hit && hit.exp > now) {
    return { user: hit.user, role: hit.role, error: hit.error };
  }

  const inFlight = fastUserInFlight.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const loader = (async () => {
    try {
      const ds = await getDataSource();
      const rows = (await ds.query(
        `SELECT TOP 1
           u.id,
           u.email,
           u.is_blocked,
           u.banned_until,
           r.role AS user_role,
           p.full_name
         FROM dbo.users u
         LEFT JOIN dbo.user_roles r ON r.user_id = u.id
         LEFT JOIN dbo.profiles p ON p.id = u.id
         WHERE u.id = @0`,
        [payload.sub],
      )) as Array<{
        id: string;
        email: string;
        is_blocked: boolean | number | null;
        banned_until: Date | string | null;
        user_role: AppRole | null;
        full_name: string | null;
      }>;

      const row = rows?.[0];
      if (!row) {
        return { user: null, role: null, error: null };
      }

      const bannedUntilMs = row.banned_until ? new Date(row.banned_until).getTime() : NaN;
      const isBanned = Boolean(
        row.is_blocked || (!Number.isNaN(bannedUntilMs) && bannedUntilMs > Date.now()),
      );
      if (isBanned) {
        const blocked = { user: null, role: null, error: 'Tài khoản đã bị khóa.' };
        fastUserCache.set(cacheKey, { ...blocked, exp: Date.now() + 5_000 });
        return blocked;
      }

      const normalizedId = String(row.id).trim().toLowerCase();
      const resolvedRole: AppRole = row.user_role ?? payload.role;
      const user: AuthenticatedUser = {
        id: normalizedId,
        email: row.email,
        app_metadata: { role: resolvedRole, is_blocked: false },
        user_metadata: {
          full_name: row.full_name ?? row.email.split('@')[0],
          role: resolvedRole,
        },
      };
      const result = { user, role: resolvedRole, error: null };
      fastUserCache.set(cacheKey, { ...result, exp: Date.now() + 45_000 });
      return result;
    } catch (err) {
      console.error('[getFastLiveSessionUser] DB error:', err);
      return { user: null, role: null, error: 'Không thể kết nối CSDL.' };
    } finally {
      fastUserInFlight.delete(cacheKey);
    }
  })();

  fastUserInFlight.set(cacheKey, loader);
  return loader;
}

export async function getCachedLiveSession(sessionId: string): Promise<LiveClassEntity | null> {
  const { liveSessionMetaCache } = getRuntimeCaches();
  const sid = normalizeUuid(sessionId);
  const now = Date.now();
  const hit = liveSessionMetaCache.get(sid);
  if (hit && hit.exp > now) {
    return hit.session;
  }
  const liveRepo = await getRepo(LiveClassSchema);
  const session = await liveRepo.findOne({ where: { id: sid } });
  if (session) {
    liveSessionMetaCache.set(sid, { session, exp: now + 5_000 });
  }
  return session;
}

export function getCachedOnlineParticipants(
  sessionId: string,
): LiveClassParticipantRecord[] | null {
  const { onlineParticipantsCache } = getRuntimeCaches();
  const hit = onlineParticipantsCache.get(normalizeUuid(sessionId));
  if (hit && hit.exp > Date.now()) {
    return hit.participants;
  }
  return null;
}

export function setCachedOnlineParticipants(
  sessionId: string,
  participants: LiveClassParticipantRecord[],
): void {
  const { onlineParticipantsCache } = getRuntimeCaches();
  onlineParticipantsCache.set(normalizeUuid(sessionId), {
    participants,
    exp: Date.now() + 2_000,
  });
}

export function invalidateOnlineParticipantsCache(sessionId: string): void {
  getRuntimeCaches().onlineParticipantsCache.delete(normalizeUuid(sessionId));
}

export function markPendingSignalForUser(sessionId: string, toUserId: string): void {
  getRuntimeCaches().pendingSignalHintSet.add(`${normalizeUuid(sessionId)}:${normalizeUuid(toUserId)}`);
}

export function shouldQuerySignalsForUser(sessionId: string, userId: string): boolean {
  const { pendingSignalHintSet, lastSignalDbSweepMap } = getRuntimeCaches();
  const key = `${normalizeUuid(sessionId)}:${normalizeUuid(userId)}`;
  if (pendingSignalHintSet.has(key)) {
    pendingSignalHintSet.delete(key);
    lastSignalDbSweepMap.set(key, Date.now());
    return true;
  }
  const now = Date.now();
  const last = lastSignalDbSweepMap.get(key) ?? 0;
  if (now - last >= 3_500) {
    lastSignalDbSweepMap.set(key, now);
    return true;
  }
  return false;
}

export function invalidateLiveMessagesCache(sessionId: string): void {
  getRuntimeCaches().liveMessagesCache.delete(normalizeUuid(sessionId));
}

/**
 * Ghi nhận tin nhắn hệ thống tự động vào khung chat lớp học (`[Họ tên] đã tham gia phòng học` / `đã rời phòng học`).
 * Có bộ chống trùng lặp (5 giây cho cùng user + sự kiện) để tránh spam khi StrictMode double-mount hoặc F5 nhanh.
 */
export async function appendLiveClassSystemMessage(
  sessionId: string,
  actorUserId: string,
  fullName: string,
  actorRole: 'teacher' | 'student',
  event: 'joined' | 'left',
): Promise<void> {
  try {
    const sid = normalizeUuid(sessionId);
    const uid = normalizeUuid(actorUserId);
    const { recentSystemEventMap } = getRuntimeCaches();
    const dedupKey = `${sid}:${uid}:${event}`;
    const nowMs = Date.now();
    const prevMs = recentSystemEventMap.get(dedupKey) ?? 0;
    if (nowMs - prevMs < 5_000) {
      return;
    }
    recentSystemEventMap.set(dedupKey, nowMs);
    if (recentSystemEventMap.size > 500) {
      for (const [k, ts] of recentSystemEventMap.entries()) {
        if (nowMs - ts > 60_000) recentSystemEventMap.delete(k);
      }
    }

    const cleanName = sanitizeVietnameseText(fullName) || 'Thành viên';
    const actorLabel = actorRole === 'teacher' ? `Giảng viên ${cleanName}` : cleanName;
    const content =
      event === 'joined'
        ? `${actorLabel} đã tham gia phòng học`
        : `${actorLabel} đã rời phòng học`;

    const msgRepo = await getRepo(LiveClassMessageSchema);
    await msgRepo.save({
      session_id: sid,
      sender_id: uid,
      sender_name: 'Hệ thống',
      sender_role: 'system',
      content,
      created_at: new Date(nowMs).toISOString(),
    });
    invalidateLiveMessagesCache(sid);
  } catch (err) {
    console.error('[appendLiveClassSystemMessage] Non-fatal error:', err);
  }
}

export async function getCachedLiveClassMessages(sessionId: string) {
  const { liveMessagesCache } = getRuntimeCaches();
  const sid = normalizeUuid(sessionId);
  const hit = liveMessagesCache.get(sid);
  if (hit && hit.exp > Date.now()) {
    return hit.messages;
  }
  const messages = await getLiveClassMessages(sid);
  liveMessagesCache.set(sid, { messages, exp: Date.now() + 4_000 });
  return messages;
}

export function invalidateSessionAccessCache(sessionId: string): void {
  const {
    liveSessionMetaCache,
    onlineParticipantsCache,
    liveMessagesCache,
    sessionAccessCache,
    lastHeartbeatWriteMap,
    pendingSignalHintSet,
  } = getRuntimeCaches();
  const sid = normalizeUuid(sessionId);
  const prefix = `${sid}:`;
  liveSessionMetaCache.delete(sid);
  onlineParticipantsCache.delete(sid);
  liveMessagesCache.delete(sid);
  for (const key of Array.from(sessionAccessCache.keys())) {
    if (key.startsWith(prefix)) {
      sessionAccessCache.delete(key);
    }
  }
  for (const key of Array.from(lastHeartbeatWriteMap.keys())) {
    if (key.startsWith(prefix)) {
      lastHeartbeatWriteMap.delete(key);
    }
  }
  for (const key of Array.from(pendingSignalHintSet.values())) {
    if (key.startsWith(prefix)) {
      pendingSignalHintSet.delete(key);
    }
  }
}

export async function canUserAccessLiveSessionCached(
  session: LiveClassEntity,
  userId: string,
  role: AppRole | null,
): Promise<boolean> {
  const { sessionAccessCache } = getRuntimeCaches();
  const key = `${normalizeUuid(session.id)}:${normalizeUuid(userId)}:${role ?? ''}`;
  const now = Date.now();
  const cached = sessionAccessCache.get(key);
  if (cached && cached.exp > now) {
    return cached.allowed;
  }
  const allowed = await canUserAccessLiveSession(session, userId, role);
  sessionAccessCache.set(key, { allowed, exp: now + 20_000 });
  return allowed;
}

export function shouldWriteParticipantHeartbeat(
  sessionId: string,
  userId: string,
  minIntervalMs = 4_000,
): boolean {
  const { lastHeartbeatWriteMap } = getRuntimeCaches();
  const key = `${normalizeUuid(sessionId)}:${normalizeUuid(userId)}`;
  const now = Date.now();
  const prev = lastHeartbeatWriteMap.get(key) ?? 0;
  if (now - prev < minIntervalMs) {
    return false;
  }
  lastHeartbeatWriteMap.set(key, now);
  return true;
}

export function markParticipantHeartbeatWritten(sessionId: string, userId: string): void {
  const { lastHeartbeatWriteMap } = getRuntimeCaches();
  const key = `${normalizeUuid(sessionId)}:${normalizeUuid(userId)}`;
  lastHeartbeatWriteMap.set(key, Date.now());
}

/**
 * Helper tải bản đồ trạng thái media (cam/mic/screenSharing/instanceId) trực tiếp từ `dbo.live_class_participants`.
 */
export async function getLatestMediaStateMap(
  sessionId: string,
): Promise<Map<string, LiveParticipantMediaState>> {
  const participantRepo = await getRepo(LiveClassParticipantSchema);
  const rows = await participantRepo.find({
    where: { session_id: normalizeUuid(sessionId) },
  });

  const map = new Map<string, LiveParticipantMediaState>();
  for (const row of rows) {
    const instanceId =
      typeof row.client_instance_id === 'string' && row.client_instance_id.trim()
        ? row.client_instance_id.trim().slice(0, 64)
        : undefined;
    map.set(normalizeUuid(row.user_id), {
      camOn: Boolean(row.cam_on),
      micOn: Boolean(row.mic_on),
      screenSharing: Boolean(row.screen_sharing),
      ...(instanceId ? { instanceId } : {}),
    });
  }
  return map;
}

/**
 * Helper cập nhật trạng thái media của người dùng:
 * - Đồng bộ TRỰC TIẾP lên bảng `dbo.live_class_participants` (cam_on, mic_on, screen_sharing, client_instance_id)
 *   theo khóa duy nhất `(session_id, user_id)` — không ghi/xóa trên `dbo.live_class_signals` để loại bỏ 100% tranh chấp lock với hàng đợi Offer/Answer/ICE!
 */
export async function upsertMediaStateSignal(
  sessionId: string,
  fromUserId: string,
  state: LiveParticipantMediaState,
): Promise<void> {
  const ds = await getDataSource();
  const sid = normalizeUuid(sessionId);
  const uid = normalizeUuid(fromUserId);

  const instanceId =
    typeof state.instanceId === 'string' && state.instanceId.trim()
      ? state.instanceId.trim().slice(0, 64)
      : null;

  await ds.query(
    `UPDATE dbo.live_class_participants
     SET
       cam_on = @0,
       mic_on = @1,
       screen_sharing = @2,
       client_instance_id = COALESCE(@3, client_instance_id)
     WHERE session_id = @4 AND user_id = @5`,
    [state.camOn ? 1 : 0, state.micOn ? 1 : 0, state.screenSharing ? 1 : 0, instanceId, sid, uid],
  );

  if (!state.screenSharing) {
    clearSessionScreenFrame(sid, uid);
  }
  invalidateOnlineParticipantsCache(sid);
}

function getScreenFrameMap() {
  if (!globalThis.__liveScreenFrameCache) {
    globalThis.__liveScreenFrameCache = new Map();
  }
  return globalThis.__liveScreenFrameCache;
}

export function setSessionScreenFrame(
  sessionId: string,
  sharerUserId: string,
  frameDataUrl: string,
): void {
  const map = getScreenFrameMap();
  map.set(normalizeUuid(sessionId), {
    sharerUserId: normalizeUuid(sharerUserId),
    frameDataUrl,
    updatedAt: Date.now(),
  });
}

export function getSessionScreenFrame(sessionId: string) {
  const map = getScreenFrameMap();
  const sid = normalizeUuid(sessionId);
  const item = map.get(sid);
  if (!item) return null;
  if (Date.now() - item.updatedAt > 12_000) {
    map.delete(sid);
    return null;
  }
  return item;
}

export function clearSessionScreenFrame(sessionId: string, onlyIfSharerId?: string): void {
  const map = getScreenFrameMap();
  const sid = normalizeUuid(sessionId);
  if (!onlyIfSharerId) {
    map.delete(sid);
    return;
  }
  const cur = map.get(sid);
  if (cur && cur.sharerUserId === normalizeUuid(onlyIfSharerId)) {
    map.delete(sid);
  }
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
