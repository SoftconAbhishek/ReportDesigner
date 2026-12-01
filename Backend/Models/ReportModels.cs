using System;
using System.Collections.Generic;

namespace ReportDesignerAPI.Models
{
    public class LoginRequest
    {
        public string Username { get; set; }
        public string Password { get; set; }
    }

    public class UserSession
    {
        public string Token { get; set; }
        public string Username { get; set; }
        public string FullName { get; set; }
        public string Role { get; set; } // Admin, Designer, Viewer
        public bool CanEdit => Role == "Admin" || Role == "Designer";
        public bool CanPublish => Role == "Admin" || Role == "Designer";
    }

    public class ReportSummary
    {
        public string ReportCode { get; set; }
        public string ReportName { get; set; }
        public string ReportFormat { get; set; } // RDL or RPT
        public string ModuleName { get; set; }
        public string FileName { get; set; }
        public string FullPath { get; set; }
        public string TtxName { get; set; }
        public long RctNo { get; set; }
        public long RepNo { get; set; }
        public int RctReportType { get; set; }
        public bool IsMissingFile { get; set; }
        public bool IsBlankFileName { get; set; }
        public bool IsFeaturedDemo { get; set; }
        public int CurrentVersion { get; set; }
        public bool HasDraft { get; set; }
        public string LastModifiedBy { get; set; }
        public string LastModifiedOn { get; set; }
    }

    public class HubWarnings
    {
        public int MissingRptCount { get; set; }
        public int BlankFileCount { get; set; }
        public int OrphanFileCount { get; set; }
        public string StorageMode { get; set; }
        public string SaveTargetPath { get; set; }
    }

    public class ReportCatalogResponse
    {
        public List<ReportSummary> Reports { get; set; } = new List<ReportSummary>();
        public HubWarnings Warnings { get; set; } = new HubWarnings();
    }

    public class TtxFieldModel
    {
        public string Name { get; set; }
        public string DataType { get; set; }
        public string Length { get; set; }
        public bool IsUsedInReport { get; set; }
    }

    public class RdlTextboxModel
    {
        public string Name { get; set; }
        public string ObjectType { get; set; } = "Text"; // Text | Field | Formula
        public string SectionName { get; set; } = "Body";
        public double LeftIn { get; set; }
        public double TopIn { get; set; }
        public double WidthIn { get; set; } = 1.5;
        public double HeightIn { get; set; } = 0.25;
        public string Value { get; set; }
        public string FontFamily { get; set; }
        public string FontSize { get; set; }
        public string FontWeight { get; set; } // Normal | Bold
        public string FontStyle { get; set; }  // Normal | Italic
        public bool Underline { get; set; }
        public string Color { get; set; }
        public string BackgroundColor { get; set; }
        public string BorderStyle { get; set; } = "None"; // None | Solid
        public string TextAlign { get; set; }  // Left | Center | Right
        public bool Hidden { get; set; }
        public string VisibilityExpression { get; set; }

        // Crystal Reports Format Editor properties
        public bool CanGrow { get; set; }
        public int MaxLines { get; set; }
        public bool SuppressIfDuplicated { get; set; }
        public bool SuppressIfZero { get; set; }
        public bool LockPosition { get; set; }
        public bool CloseBorderOnPageBreak { get; set; }
        public string FormatType { get; set; } = "General"; // General | Number | Currency | Date | Time
        public int DecimalPlaces { get; set; } = 2;
        public bool UseThousandSep { get; set; } = true;
        public string CurrencySymbol { get; set; } = "";
        public string DateFormat { get; set; } = "dd-MM-yyyy";
        public Dictionary<string, string> Formulas { get; set; } = new Dictionary<string, string>();
    }

    public class RdlSectionModel
    {
        public string Name { get; set; }
        public string Kind { get; set; } // ReportHeader | PageHeader | GroupHeader | Details | GroupFooter | ReportFooter | PageFooter
        public double HeightIn { get; set; } = 0.4;
        public bool Suppressed { get; set; }

        // Crystal Reports Section Expert properties
        public bool FreeFormPlacement { get; set; } = true;
        public bool HideDrillDown { get; set; }
        public bool PrintAtBottom { get; set; }
        public bool NewPageBefore { get; set; }
        public bool NewPageAfter { get; set; }
        public bool ResetPageNumberAfter { get; set; }
        public bool KeepTogether { get; set; }
        public bool SuppressBlankSection { get; set; }
        public bool UnderlayFollowing { get; set; }
        public string BackgroundColor { get; set; } = "Transparent";
        public Dictionary<string, string> Formulas { get; set; } = new Dictionary<string, string>();

        public List<RdlTextboxModel> Items { get; set; } = new List<RdlTextboxModel>();
    }

    public class ReportGroupModel
    {
        public int GroupNumber { get; set; }
        public string FieldName { get; set; }
        public string SortDirection { get; set; } = "Ascending"; // Ascending | Descending
        public bool RepeatGroupHeader { get; set; }
        public bool KeepTogether { get; set; } = true;
    }

    public class ReportSortModel
    {
        public string FieldName { get; set; }
        public string Direction { get; set; } = "Ascending"; // Ascending | Descending
    }

    public class ReportParameterModel
    {
        public string Name { get; set; }
        public string DataType { get; set; } = "String"; // String | Number | Date | Boolean
        public string PromptText { get; set; }
        public string DefaultValue { get; set; }
    }

    public class RunningTotalModel
    {
        public string Name { get; set; }
        public string FieldName { get; set; }
        public string SummaryType { get; set; } = "Sum"; // Sum | Count | Average | Max | Min
        public string ResetOn { get; set; } = "Never"; // Never | Group | Record
        public string ResetGroup { get; set; }
    }

    public class RdlColumnModel
    {
        public int Index { get; set; }
        public string HeaderName { get; set; }
        public string HeaderText { get; set; }
        public string FieldExpression { get; set; }
        public string Width { get; set; }
        public string HeaderBgColor { get; set; }
        public string HeaderTextColor { get; set; }
        public string TextAlign { get; set; }
        public bool Hidden { get; set; }
    }

    public class RdlPageSetup
    {
        public string PageWidth { get; set; }
        public string PageHeight { get; set; }
        public string LeftMargin { get; set; }
        public string RightMargin { get; set; }
        public string TopMargin { get; set; }
        public string BottomMargin { get; set; }
        public string BodyWidth { get; set; }
        public string Orientation { get; set; } // Portrait | Landscape
    }

    public class RdlDocumentModel
    {
        public string ReportCode { get; set; }
        public string ReportName { get; set; }
        public string ReportFormat { get; set; } = "RDL";
        public int CurrentVersion { get; set; }
        public bool IsDraft { get; set; }
        public RdlPageSetup PageSetup { get; set; } = new RdlPageSetup();
        public List<RdlSectionModel> Sections { get; set; } = new List<RdlSectionModel>();
        public List<RdlTextboxModel> Textboxes { get; set; } = new List<RdlTextboxModel>();
        public List<RdlColumnModel> Columns { get; set; } = new List<RdlColumnModel>();
        public List<string> AvailableFields { get; set; } = new List<string>();
        public List<TtxFieldModel> TtxFields { get; set; } = new List<TtxFieldModel>();
        public List<ReportGroupModel> Groups { get; set; } = new List<ReportGroupModel>();
        public List<ReportSortModel> Sorts { get; set; } = new List<ReportSortModel>();
        public string SelectionFormula { get; set; } = "";
        public List<ReportParameterModel> Parameters { get; set; } = new List<ReportParameterModel>();
        public List<RunningTotalModel> RunningTotals { get; set; } = new List<RunningTotalModel>();
    }

    public class SaveReportRequest
    {
        public string ReportCode { get; set; }
        public RdlDocumentModel Model { get; set; }
        public string ChangeNote { get; set; }
        public string PerformedBy { get; set; }
    }

    public class RollbackRequest
    {
        public string ReportCode { get; set; }
        public int TargetVersion { get; set; }
        public string PerformedBy { get; set; }
    }

    public class VersionEntry
    {
        public int VersionNo { get; set; }
        public string ContentHash { get; set; }
        public string ChangeNote { get; set; }
        public string CreatedBy { get; set; }
        public string CreatedOn { get; set; }
        public long CompressedBytes { get; set; }
        public long OriginalBytes { get; set; }
    }

    public class AuditEntry
    {
        public string ReportCode { get; set; }
        public string ActionType { get; set; }
        public string Details { get; set; }
        public string PerformedBy { get; set; }
        public string PerformedOn { get; set; }
    }

    public class HealthIssue
    {
        public string Severity { get; set; } // Error | Warning | Info
        public string Message { get; set; }
    }

    public class HealthCheckResult
    {
        public bool IsHealthy { get; set; }
        public List<HealthIssue> Issues { get; set; } = new List<HealthIssue>();
    }

    public class AiChatRequest
    {
        public string ReportCode { get; set; }
        public string Prompt { get; set; }
        public RdlDocumentModel CurrentModel { get; set; }
    }

    public class AiChatResponse
    {
        public string Reply { get; set; }
        public string EngineUsed { get; set; } // "Gemini" or "Built-In Smart Parser"
        public RdlDocumentModel UpdatedModel { get; set; }
        public List<string> AppliedChanges { get; set; } = new List<string>();
    }
}
