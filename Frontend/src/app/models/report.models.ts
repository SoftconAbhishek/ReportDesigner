export interface UserSession {
  Token: string;
  Username: string;
  FullName: string;
  Role: 'Admin' | 'Designer' | 'Viewer';
  CanEdit: boolean;
  CanPublish: boolean;
}

export interface ReportSummary {
  ReportCode: string;
  ReportName: string;
  ReportFormat: 'RDL' | 'RPT';
  ModuleName: string;
  FileName: string;
  FullPath?: string;
  TtxName?: string;
  RctNo?: number;
  RepNo?: number;
  RctReportType?: number;
  IsMissingFile?: boolean;
  IsBlankFileName?: boolean;
  IsFeaturedDemo?: boolean;
  CurrentVersion: number;
  HasDraft: boolean;
  LastModifiedBy: string;
  LastModifiedOn: string;
}

export interface HubWarnings {
  MissingRptCount: number;
  BlankFileCount: number;
  OrphanFileCount: number;
  StorageMode: string;
  SaveTargetPath: string;
}

export interface ReportCatalogResponse {
  Reports: ReportSummary[];
  Warnings: HubWarnings;
}

export interface TtxFieldModel {
  Name: string;
  DataType: string;
  Length: string;
  IsUsedInReport: boolean;
}

export interface RdlTextboxModel {
  Name: string;
  ObjectType?: 'Text' | 'Field' | 'Formula' | 'Line' | 'Picture' | 'Chart' | 'CrossTab' | 'Subreport';
  SectionName?: string;
  LeftIn: number;
  TopIn: number;
  WidthIn: number;
  HeightIn: number;
  Value: string;
  FontFamily: string;
  FontSize: string;
  FontWeight: string;
  FontStyle: string;
  Underline?: boolean;
  Color: string;
  BackgroundColor: string;
  BorderStyle?: string;
  TextAlign: string;
  Hidden: boolean;
  VisibilityExpression?: string;
  CanGrow?: boolean;
  MaxLines?: number;
  SuppressIfDuplicated?: boolean;
  SuppressIfZero?: boolean;
  LockPosition?: boolean;
  CloseBorderOnPageBreak?: boolean;
  LineWidthPt?: number;
  MoveToBottom?: boolean;
  FormatType?: 'General' | 'Number' | 'Currency' | 'Date' | 'Time';
  DecimalPlaces?: number;
  UseThousandSep?: boolean;
  CurrencySymbol?: string;
  DateFormat?: string;
  Formulas?: Record<string, string>;
  ImageDataUrl?: string;
  ChartType?: 'Bar' | 'Pie' | 'Line';
  ChartCategoryField?: string;
  ChartValueField?: string;
  CrossTabRowField?: string;
  CrossTabColField?: string;
  CrossTabSummaryField?: string;
  SubreportCode?: string;
  SubreportLinkField?: string;
}

export interface RdlSectionModel {
  Name: string;
  Kind: string;
  HeightIn: number;
  Suppressed: boolean;
  FreeFormPlacement?: boolean;
  HideDrillDown?: boolean;
  PrintAtBottom?: boolean;
  NewPageBefore?: boolean;
  NewPageAfter?: boolean;
  ResetPageNumberAfter?: boolean;
  KeepTogether?: boolean;
  SuppressBlankSection?: boolean;
  UnderlayFollowing?: boolean;
  BackgroundColor?: string;
  Formulas?: Record<string, string>;
  Items: RdlTextboxModel[];
}

export interface ReportGroupModel {
  GroupNumber: number;
  FieldName: string;
  SortDirection: 'Ascending' | 'Descending';
  RepeatGroupHeader: boolean;
  KeepTogether: boolean;
}

export interface ReportSortModel {
  FieldName: string;
  Direction: 'Ascending' | 'Descending';
}

export interface ReportParameterModel {
  Name: string;
  DataType: 'String' | 'Number' | 'Date' | 'Boolean';
  PromptText: string;
  DefaultValue: string;
}

export interface RunningTotalModel {
  Name: string;
  FieldName: string;
  SummaryType: 'Sum' | 'Count' | 'DistinctCount' | 'Average' | 'Max' | 'Min';
  ResetOn: 'Never' | 'Group' | 'Record';
  ResetGroup?: string;
  EvaluateMode?: 'record' | 'field' | 'group' | 'formula';
  EvaluateField?: string;
  EvaluateGroup?: string;
  EvaluateFormula?: string;
  ResetMode?: 'never' | 'field' | 'group' | 'formula';
  ResetField?: string;
  ResetFormula?: string;
}

export interface RdlColumnModel {
  Index: number;
  HeaderName: string;
  HeaderText: string;
  FieldExpression: string;
  Width: string;
  HeaderBgColor: string;
  HeaderTextColor: string;
  TextAlign: string;
  Hidden: boolean;
  VisibilityExpression?: string;
}

export interface RdlPageSetup {
  PageWidth: string;
  PageHeight: string;
  LeftMargin: string;
  RightMargin: string;
  TopMargin: string;
  BottomMargin: string;
  BodyWidth: string;
  Orientation: 'Portrait' | 'Landscape';
}

export interface FormulaFieldModel {
  Name: string;
  Text: string;
}

export interface RdlDocumentModel {
  ReportCode: string;
  ReportName: string;
  ReportFormat?: 'RDL' | 'RPT';
  RptVersion?: string;
  CurrentVersion: number;
  IsDraft: boolean;
  PageSetup: RdlPageSetup;
  Sections: RdlSectionModel[];
  Textboxes: RdlTextboxModel[];
  Columns: RdlColumnModel[];
  AvailableFields: string[];
  DataSetName?: string;
  UploadedTtxName?: string;
  UploadedTtxContent?: string;
  TtxFields?: TtxFieldModel[];
  Groups?: ReportGroupModel[];
  Sorts?: ReportSortModel[];
  SelectionFormula?: string;
  GroupSelectionFormula?: string;
  Parameters?: ReportParameterModel[];
  RunningTotals?: RunningTotalModel[];
  FormulaFields?: FormulaFieldModel[];
}

export interface VersionEntry {
  VersionNo: number;
  ContentHash: string;
  ChangeNote: string;
  CreatedBy: string;
  CreatedOn: string;
  CompressedBytes: number;
  OriginalBytes: number;
}

export interface AuditEntry {
  ReportCode: string;
  ActionType: string;
  Details: string;
  PerformedBy: string;
  PerformedOn: string;
}

export interface HealthIssue {
  Severity: 'Error' | 'Warning' | 'Info';
  Message: string;
}

export interface HealthCheckResult {
  IsHealthy: boolean;
  Issues: HealthIssue[];
}

export interface AiChatResponse {
  Reply: string;
  EngineUsed: string;
  UpdatedModel: RdlDocumentModel;
  AppliedChanges: string[];
}
