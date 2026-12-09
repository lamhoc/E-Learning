-- ==============================================================================
-- Migration: Lớp học trực tuyến (Live Classes - Zoom/WebRTC + Điểm danh)
-- Hệ quản trị: SQL Server 2019+ (Database: AutoBankELearning)
-- Idempotent 100% (IF OBJECT_ID IS NULL) — không ảnh hưởng 29 bảng hiện có.
-- ==============================================================================

-- 30. live_classes (Phiên lớp học trực tuyến)
IF OBJECT_ID('dbo.live_classes', 'U') IS NULL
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
END;
GO

-- 31. live_class_participants (Danh sách người tham gia & lịch sử điểm danh)
IF OBJECT_ID('dbo.live_class_participants', 'U') IS NULL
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
END;
GO

-- 32. live_class_messages (Tin nhắn khung chat trong phòng học trực tuyến)
IF OBJECT_ID('dbo.live_class_messages', 'U') IS NULL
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
END;
GO

-- 33. live_class_signals (Tín hiệu kết nối WebRTC Offer / Answer / ICE / Media-State)
IF OBJECT_ID('dbo.live_class_signals', 'U') IS NULL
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
END;
GO

-- Performance Indexes cho 4 bảng Lớp học trực tuyến
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'idx_live_classes_teacher_status_started' AND object_id = OBJECT_ID('dbo.live_classes'))
  CREATE INDEX idx_live_classes_teacher_status_started ON dbo.live_classes(teacher_id, status, started_at DESC);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'idx_live_classes_status_class_started' AND object_id = OBJECT_ID('dbo.live_classes'))
  CREATE INDEX idx_live_classes_status_class_started ON dbo.live_classes(status, class_id, started_at DESC);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'idx_lcp_session_online' AND object_id = OBJECT_ID('dbo.live_class_participants'))
  CREATE INDEX idx_lcp_session_online ON dbo.live_class_participants(session_id, is_online, joined_at ASC);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'idx_lcm_session_created' AND object_id = OBJECT_ID('dbo.live_class_messages'))
  CREATE INDEX idx_lcm_session_created ON dbo.live_class_messages(session_id, created_at ASC);
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'idx_lcs_session_target_created' AND object_id = OBJECT_ID('dbo.live_class_signals'))
  CREATE INDEX idx_lcs_session_target_created ON dbo.live_class_signals(session_id, to_user_id, created_at ASC);
GO

-- Phase 106 Idempotent Schema Upgrades (media-state persistence, F5 client_instance_id & monotonic seq_id)
IF COL_LENGTH('dbo.live_class_participants', 'cam_on') IS NULL
  ALTER TABLE dbo.live_class_participants ADD cam_on BIT NOT NULL CONSTRAINT DF_lcp_cam_on DEFAULT 0;
IF COL_LENGTH('dbo.live_class_participants', 'mic_on') IS NULL
  ALTER TABLE dbo.live_class_participants ADD mic_on BIT NOT NULL CONSTRAINT DF_lcp_mic_on DEFAULT 0;
IF COL_LENGTH('dbo.live_class_participants', 'screen_sharing') IS NULL
  ALTER TABLE dbo.live_class_participants ADD screen_sharing BIT NOT NULL CONSTRAINT DF_lcp_screen_sharing DEFAULT 0;
IF COL_LENGTH('dbo.live_class_participants', 'client_instance_id') IS NULL
  ALTER TABLE dbo.live_class_participants ADD client_instance_id NVARCHAR(64) NULL;
IF COL_LENGTH('dbo.live_class_signals', 'seq_id') IS NULL
  ALTER TABLE dbo.live_class_signals ADD seq_id BIGINT IDENTITY(1,1) NOT NULL;
IF NOT EXISTS (SELECT * FROM sys.indexes WHERE name = 'idx_lcs_session_target_seq' AND object_id = OBJECT_ID('dbo.live_class_signals'))
  CREATE INDEX idx_lcs_session_target_seq ON dbo.live_class_signals(session_id, to_user_id, seq_id ASC);
GO

-- Phase 107 Idempotent Schema Upgrade (hỗ trợ tin nhắn hệ thống 'system' trong khung chat lớp học)
IF OBJECT_ID('dbo.live_class_messages', 'U') IS NOT NULL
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
END;
GO
