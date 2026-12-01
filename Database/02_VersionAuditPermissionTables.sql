-- ============================================================
-- Hackathon Phase 1: New Tables ONLY (No existing tables altered)
-- Version History, Audit Log & Edit Permissions
-- ============================================================

IF OBJECT_ID('dbo.ReportDesigner_Permissions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ReportDesigner_Permissions (
        PermissionId INT IDENTITY(1,1) PRIMARY KEY,
        Username     NVARCHAR(50)  NOT NULL,
        RoleName     NVARCHAR(30)  NOT NULL, -- 'Admin', 'Designer', 'Viewer'
        ClientScope  NVARCHAR(100) NULL,     -- Optional client filter
        CanEditRdl   BIT NOT NULL DEFAULT 1,
        CanEditRpt   BIT NOT NULL DEFAULT 1,
        CanPublish   BIT NOT NULL DEFAULT 0,
        CreatedOn    DATETIME NOT NULL DEFAULT GETDATE()
    );

    INSERT INTO dbo.ReportDesigner_Permissions (Username, RoleName, ClientScope, CanEditRdl, CanEditRpt, CanPublish)
    VALUES
        ('admin',    'Admin',    'ALL', 1, 1, 1),
        ('designer', 'Designer', 'ALL', 1, 1, 1),
        ('viewer',   'Viewer',   'ALL', 0, 0, 0);
END
GO

IF OBJECT_ID('dbo.ReportDesigner_Versions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ReportDesigner_Versions (
        VersionId       INT IDENTITY(1,1) PRIMARY KEY,
        ReportKey       NVARCHAR(120)  NOT NULL, -- e.g. 'RPT_11111060' or 'RDL_AccountsLedgerReport'
        ReportFormat    NVARCHAR(10)   NOT NULL, -- 'RDL' or 'RPT'
        VersionNo       INT            NOT NULL,
        FileContent     VARBINARY(MAX) NOT NULL, -- GZip-compressed XML or RPT binary
        ContentHash     NVARCHAR(64)   NOT NULL,
        TargetSavePath  NVARCHAR(400)  NULL,
        ChangeNote      NVARCHAR(500)  NULL,
        CreatedBy       NVARCHAR(100)  NOT NULL,
        CreatedOn       DATETIME       NOT NULL DEFAULT GETDATE()
    );
END
GO

IF OBJECT_ID('dbo.ReportDesigner_AuditLog', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ReportDesigner_AuditLog (
        AuditId     INT IDENTITY(1,1) PRIMARY KEY,
        ReportKey   NVARCHAR(120) NOT NULL,
        ActionType  NVARCHAR(50)  NOT NULL, -- 'SAVE_TEST', 'PUBLISH', 'ROLLBACK', 'AI_EDIT'
        Details     NVARCHAR(500) NULL,
        PerformedBy NVARCHAR(100) NOT NULL,
        PerformedOn DATETIME      NOT NULL DEFAULT GETDATE()
    );
END
GO
