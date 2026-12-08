-- ==============================================================================
-- AutoBank E-Learning (LHU) - Migration 003: Bổ sung cột phone cho dbo.profiles
-- Idempotent T-SQL: tuyệt đối không xóa hoặc sửa dữ liệu cũ
-- ==============================================================================

IF OBJECT_ID('dbo.profiles', 'U') IS NOT NULL
   AND COL_LENGTH('dbo.profiles', 'phone') IS NULL
BEGIN
  ALTER TABLE dbo.profiles ADD phone NVARCHAR(20) NULL;
END;
GO
