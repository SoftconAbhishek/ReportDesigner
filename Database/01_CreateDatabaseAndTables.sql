-- ============================================================
-- Hackathon POC: Centralized Report Designer (eSBNX / eSRNX)
-- Phase 1: Database, Tables & Seed Data
-- ============================================================

IF DB_ID('ReportDesignerPOC') IS NULL
BEGIN
    CREATE DATABASE ReportDesignerPOC;
END
GO

USE ReportDesignerPOC;
GO

-- 1. Users & Roles (Simulates ERP JWT Login & Permissions)
IF OBJECT_ID('dbo.Users', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users (
        UserId       INT IDENTITY(1,1) PRIMARY KEY,
        Username     NVARCHAR(50)  NOT NULL UNIQUE,
        PasswordHash NVARCHAR(200) NOT NULL,
        FullName     NVARCHAR(100) NOT NULL,
        Role         NVARCHAR(30)  NOT NULL -- 'Admin', 'Designer', 'Viewer'
    );

    INSERT INTO dbo.Users (Username, PasswordHash, FullName, Role) VALUES
    ('admin',    'admin123',    'Yadnyesh More (Admin)',       'Admin'),
    ('designer', 'designer123', 'Abhishek Singh (Designer)',   'Designer'),
    ('viewer',   'viewer123',   'ERP Standard User (Viewer)',  'Viewer');
END
GO

-- 2. Central Report Master (Tracks active report metadata)
IF OBJECT_ID('dbo.ReportMaster', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ReportMaster (
        ReportId        INT IDENTITY(1,1) PRIMARY KEY,
        ReportCode      NVARCHAR(50)  NOT NULL UNIQUE,
        ReportName      NVARCHAR(150) NOT NULL,
        ReportFormat    NVARCHAR(10)  NOT NULL, -- 'RDL' or 'RPT'
        ModuleName      NVARCHAR(50)  NOT NULL, -- 'Sales', 'Accounts', etc.
        RelativePath    NVARCHAR(300) NOT NULL, -- Path in ServerReports / FTP
        CurrentVersion  INT           NOT NULL DEFAULT 1,
        HasDraft        BIT           NOT NULL DEFAULT 0,
        DraftContent    VARBINARY(MAX) NULL,    -- GZip-compressed draft XML
        LastModifiedBy  NVARCHAR(100) NOT NULL,
        LastModifiedOn  DATETIME      NOT NULL DEFAULT GETDATE()
    );
END
GO

-- 3. Report Versions (GZip-compressed snapshots for 1-Click Rollback)
IF OBJECT_ID('dbo.ReportVersions', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ReportVersions (
        VersionId    INT IDENTITY(1,1) PRIMARY KEY,
        ReportId     INT            NOT NULL FOREIGN KEY REFERENCES dbo.ReportMaster(ReportId),
        VersionNo    INT            NOT NULL,
        FileContent  VARBINARY(MAX) NOT NULL, -- GZip-compressed RDL XML or RPT binary
        ContentHash  NVARCHAR(64)   NOT NULL, -- SHA-256 to prevent duplicate empty saves
        ChangeNote   NVARCHAR(500)  NULL,
        CreatedBy    NVARCHAR(100)  NOT NULL,
        CreatedOn    DATETIME       NOT NULL DEFAULT GETDATE()
    );
END
GO

-- 4. Audit Log (Who edited, published, or rolled back)
IF OBJECT_ID('dbo.ReportAuditLog', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.ReportAuditLog (
        AuditId     INT IDENTITY(1,1) PRIMARY KEY,
        ReportId    INT           NOT NULL FOREIGN KEY REFERENCES dbo.ReportMaster(ReportId),
        ActionType  NVARCHAR(50)  NOT NULL, -- 'EDIT_DRAFT', 'PUBLISH', 'ROLLBACK', 'AI_EDIT'
        Details     NVARCHAR(500) NULL,
        PerformedBy NVARCHAR(100) NOT NULL,
        PerformedOn DATETIME      NOT NULL DEFAULT GETDATE()
    );
END
GO
