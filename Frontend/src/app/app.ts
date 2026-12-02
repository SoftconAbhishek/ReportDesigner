import { Component, HostListener, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml, SafeResourceUrl } from '@angular/platform-browser';
import { ReportApiService } from './services/report-api.service';
import {
  AuditEntry,
  HealthCheckResult,
  HubWarnings,
  RdlColumnModel,
  RdlDocumentModel,
  RdlSectionModel,
  RdlTextboxModel,
  ReportGroupModel,
  ReportParameterModel,
  ReportSortModel,
  ReportSummary,
  RunningTotalModel,
  UserSession,
  VersionEntry
} from './models/report.models';

interface ChatMessage {
  sender: 'user' | 'ai';
  text: string;
  engine?: string;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  session = signal<UserSession | null>(null);
  activeTab = signal<'hub' | 'designer' | 'history'>('hub');
  toast = signal<string>('');

  // Login
  loginUsername = 'admin';
  loginPassword = '';
  loginError = '';

  // Report Hub
  reports = signal<ReportSummary[]>([]);
  hubWarnings = signal<HubWarnings | null>(null);
  hubSearch = signal<string>('');
  hubFilter = signal<'all' | 'demo' | 'rpt' | 'rdl' | 'missing'>('all');
  rptModalReport = signal<ReportSummary | null>(null);

  // Designer: Unified Ribbon, WYSIWYG Canvas, Friendly Names & Collapsible Right Panel
  doc = signal<RdlDocumentModel | null>(null);
  showLeftExplorer = signal<boolean>(false);
  ribbonTab = signal<'home' | 'insert' | 'layout' | 'data' | 'review'>('home');
  showSampleData = signal<boolean>(false);
  editingInlineName = signal<string | null>(null);
  openGroups: Record<'text' | 'position' | 'appearance' | 'visibility' | 'advanced', boolean> = {
    text: true,
    position: false,
    appearance: true,
    visibility: false,
    advanced: false
  };
  visMode: 'show' | 'hide' | 'cond' = 'show';
  visField = '';
  visOp = '==';
  visVal = '0';
  // Phase 2: Multi-select, Column-Aware Linking, Snap & Alignment Guides, Copy/Paste
  selectedItems = signal<RdlTextboxModel[]>([]);
  linkedColumnItems = signal<RdlTextboxModel[]>([]);
  columnLinkUngrouped = signal<boolean>(false);
  snapToGrid = signal<boolean>(true);
  guideXIn = signal<number | null>(null);
  guideYIn = signal<number | null>(null);
  private clipboardItems: RdlTextboxModel[] = [];
  private linkedOrigPositions: Map<string, { left: number; width: number }> = new Map();
  private multiOrigPositions: Map<string, { left: number; top: number }> = new Map();

  selectedSection = signal<RdlSectionModel | null>(null);
  selectedTextbox = signal<RdlTextboxModel | null>(null);
  selectedColumn = signal<RdlColumnModel | null>(null);
  rightTab = signal<'props' | 'fields' | 'ai'>('props');
  healthResult = signal<HealthCheckResult | null>(null);
  showPublishModal = false;
  publishNote = '';
  zoom = 1.15;
  readonly pxPerInch = 96;
  readonly rulerTicks = [0, 1, 2, 3, 4, 5, 6, 7, 8];

  // Drag & Resize state
  private draggingItem: RdlTextboxModel | null = null;
  private draggingSection: RdlSectionModel | null = null;
  private resizingItem: RdlTextboxModel | null = null;
  private resizingSection: RdlSectionModel | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private origLeftIn = 0;
  private origTopIn = 0;
  private origWidthIn = 0;
  private origHeightIn = 0;
  private origSecHeightIn = 0;

  // Formula Builder Modal
  showFormulaModal = false;
  formulaFn = 'Sum';
  formulaField = '';
  formulaCustom = '';

  // Crystal Reports Experts & Dialogs
  showSectionExpert = false;
  sectionExpertTab: 'common' | 'color' = 'common';
  expertSection = signal<RdlSectionModel | null>(null);

  showFormatEditor = false;
  formatEditorTab: 'common' | 'number' | 'date' | 'font' = 'common';

  showGroupExpert = false;
  newGroupField = '';
  newGroupDir: 'Ascending' | 'Descending' = 'Ascending';

  showSortExpert = false;
  newSortField = '';
  newSortDir: 'Ascending' | 'Descending' = 'Ascending';

  showSelectExpert = false;
  selectMode: 'record' | 'group' = 'record';
  selectField = '';
  selectOp = '=';
  selectVal = '';

  showPageSetupModal = false;
  marginTopIn = 0.5;
  marginBottomIn = 0.5;
  marginLeftIn = 0.5;
  marginRightIn = 0.5;

  showParamModal = false;
  newParamName = '';
  newParamType: 'String' | 'Number' | 'Date' | 'Boolean' = 'String';
  newParamPrompt = '';
  newParamDefault = '';

  showRunningTotalModal = false;
  showVerifyDbModal = false;
  verifyDbResult: {
    IsUpToDate: boolean;
    Message: string;
    TtxName: string;
    ParsedFields: { Name: string; DataType: string; Length: string; IsUsedInReport: boolean }[];
    AddedFields: { Name: string; DataType: string; Length: string }[];
    ChangedFields: string[];
    RemovedUsedFields: string[];
  } | null = null;
  verifyDbTtxContent = '';
  verifyDbRemap: Record<string, string> = {};
  verifyDbBusy = false;
  verifyDbError = '';

  // Format Editor -> Format Line modal & Pencil Line Drawing
  drawLineMode = false;
  drawingLine: { sec: RdlSectionModel; rect: DOMRect; startXIn: number; startYIn: number; endXIn: number; endYIn: number } | null = null;
  showFormatLineModal = false;
  lineEditTarget: RdlTextboxModel | null = null;
  lineEditStyle = 'Solid';
  lineEditWidthPt = 0.5;
  lineEditColor = '#000000';
  lineEditMoveToBottom = false;
  lineEditSuppress = false;
  readonly lineWidthOptions = [
    { pt: 0.5, label: 'Hairline', px: 1 },
    { pt: 0.75, label: '0.75 pt', px: 1 },
    { pt: 1, label: '1 pt', px: 2 },
    { pt: 1.5, label: '1.5 pt', px: 2 },
    { pt: 2.25, label: '2.25 pt', px: 3 },
    { pt: 3, label: '3 pt', px: 4 },
    { pt: 4.5, label: '4.5 pt', px: 5 },
    { pt: 6, label: '6 pt', px: 7 }
  ];
  newRtName = '';

  // Interactive Crystal Object Experts (Picture, Chart, Cross-Tab, Subreport)
  showChartExpert = false;
  chartType: 'Bar' | 'Pie' | 'Line' = 'Bar';
  chartCategoryField = '';
  chartValueField = '';
  chartTitle = 'Summary Chart';

  showCrossTabExpert = false;
  crossTabRowField = '';
  crossTabColField = '';
  crossTabSummaryField = '';

  showSubreportExpert = false;
  subreportCode = '';
  subreportLinkField = '';
  newRtField = '';
  newRtSummary: 'Sum' | 'Count' | 'DistinctCount' | 'Average' | 'Max' | 'Min' = 'Sum';
  newRtReset: 'Never' | 'Group' | 'Record' = 'Never';
  rtPickedField = '';
  rtFieldFilter = '';
  newRtEvalMode: 'record' | 'field' | 'group' | 'formula' = 'record';
  newRtEvalField = '';
  newRtEvalGroup = '';
  newRtResetMode: 'never' | 'field' | 'group' | 'formula' = 'never';
  newRtResetField = '';
  newRtResetGroup = '';
  rtFormulaHolder: { Formulas: Record<string, string> } = { Formulas: {} };

  showX2Modal = false;
  x2Title = '';
  x2FormulaText = '';
  private x2Target: { target: any; key: string } | null = null;

  // Crystal Reports Formula Fields & 3-Pane Formula Workshop
  showFormulaNameModal = false;
  newFormulaNameInput = '';
  showFormulaWorkshop = false;
  editingFormulaName = '';
  editingFormulaText = '';
  formulaSyntaxMode: 'Crystal' | 'Basic' = 'Crystal';
  showFormulaTrees = true;
  openFormulaCat = 'Math';
  openOperatorCat = 'Arithmetic';
  formulaSyntaxResult: { ok: boolean; message: string } | null = null;
  formulaSaveErrorPrompt = false;
  formulaUndoStack: string[] = [];
  formulaRedoStack: string[] = [];
  readonly formulaFunctions = [
    { cat: 'Math', items: ['Abs ({Field})', 'Round ({Field}, 2)', 'Truncate ({Field}, 0)', 'Remainder (x, y)', 'Int ({Field})', 'Ceiling ({Field})', 'Floor ({Field})', 'Sqr ({Field})'] },
    { cat: 'Summary', items: ['Sum ({Field})', 'Count ({Field})', 'DistinctCount ({Field})', 'Average ({Field})', 'Maximum ({Field})', 'Minimum ({Field})'] },
    { cat: 'Financial', items: ['PV (rate, nper, pmt)', 'FV (rate, nper, pmt)', 'PMT (rate, nper, pv)'] },
    { cat: 'Strings', items: ['Trim ({Field})', 'LTrim ({Field})', 'RTrim ({Field})', 'UpperCase ({Field})', 'LowerCase ({Field})', 'ProperCase ({Field})', 'Left ({Field}, 10)', 'Right ({Field}, 10)', 'Mid ({Field}, 1, 5)', 'Len ({Field})', 'InStr ({Field}, "x")', 'Replace ({Field}, "a", "b")'] },
    { cat: 'Date/Time', items: ['CurrentDate', 'CurrentTime', 'Year ({Field})', 'Month ({Field})', 'Day ({Field})', 'MonthName (Month({Field}))', 'DateAdd ("d", 1, {Field})', 'DateDiff ("d", {D1}, {D2})'] },
    { cat: 'Date Ranges', items: ['YearToDate', 'MonthToDate', 'LastFullMonth', 'LastFullWeek'] },
    { cat: 'Arrays', items: ['MakeArray ("A", "B")', 'UBound (arr)'] },
    { cat: 'Type Conversion', items: ['ToText ({Field}, 2)', 'ToNumber ({Field})', 'ToWords ({Field})', 'CDate ({Field})', 'CStr ({Field})', 'Val ({Field})'] },
    { cat: 'Programming Shortcuts', items: ['IIF ({Field} > 0, "Yes", "No")', 'Switch (cond1, val1, cond2, val2)', 'Choose (idx, "A", "B")'] },
    { cat: 'Evaluation Time', items: ['BeforeReadingRecords;', 'WhileReadingRecords;', 'WhilePrintingRecords;', 'EvaluateAfter ({@Formula});'] },
    { cat: 'Print State', items: ['PageNumber', 'TotalPageCount', 'RecordNumber', 'GroupNumber', 'OnFirstRecord', 'OnLastRecord', 'Previous ({Field})', 'Next ({Field})', 'IsNull ({Field})'] },
    { cat: 'Document Properties', items: ['ReportTitle', 'FileName', 'PrintDate', 'PrintTime'] }
  ];
  readonly formulaOperatorGroups = [
    { cat: 'Arithmetic', items: ['+', '-', '*', '/', '\\', 'Mod', '^'] },
    { cat: 'Comparisons', items: ['=', '<>', '<', '<=', '>', '>='] },
    { cat: 'Strings', items: ['+', '&', 'in', 'like', '[1 to 5]'] },
    { cat: 'Ranges', items: ['to', '_to_', 'upTo'] },
    { cat: 'Boolean', items: ['and', 'or', 'xor', 'not'] },
    { cat: 'Control Structures', items: ['if {Field} = 0 then "" else ToText({Field})', 'select {Field} case 1: "One" default: "Other"'] },
    { cat: 'Variable Declarations', items: ['Local StringVar s := "";', 'Local NumberVar n := 0;', 'Shared NumberVar g := 0;', 'Global NumberVar tot := 0;'] }
  ];

  explorerGroupOpen = {
    db: true,
    formula: true,
    param: false,
    running: false,
    groupName: false,
    special: false
  };
  explorerFilter = '';
  explorerActiveCat: 'db' | 'formula' | 'param' | 'running' | 'group' | 'special' = 'formula';
  explorerSelected: { kind: 'db' | 'formula' | 'param' | 'running' | 'group' | 'special'; name: string; text?: string } | null = null;

  readonly specialFields = [
    { name: 'Print Date', expr: 'PrintDate' },
    { name: 'Print Time', expr: 'PrintTime' },
    { name: 'Page N of M', expr: 'Page N of M' },
    { name: 'Record Number', expr: 'RecordNumber' },
    { name: 'Group Number', expr: 'GroupNumber' },
    { name: 'Report Title', expr: 'ReportTitle' },
    { name: 'File Path', expr: 'FilePath' }
  ];

  // Smart Design & Auto-Align state
  autoPairHeader = signal<boolean>(true);
  smartGapIn = 0.08;
  showLayoutWizard = false;
  wizardFieldFilter = '';
  wizardHeaderStyle: 'centered' | 'left' | 'compact' = 'centered';
  wizardAutoFitWidth = true;
  wizardAddHeaderLabels = true;
  wizardAddDividers = true;
  wizardIncludePageNumbers = true;
  wizardIncludeSignature = true;
  wizardHeaderFields: string[] = [];
  wizardGroupField = '';
  wizardGroupDir: 'Ascending' | 'Descending' = 'Ascending';
  wizardGroupSubtotals = true;
  wizardDetailCols: { field: string; label: string; weight: 'narrow' | 'normal' | 'wide' }[] = [];
  wizardTotalFields: string[] = [];
  wizardActiveZone: 'section' | 'import' = 'section';
  wizardSections: {
    secRef?: RdlSectionModel;
    name: string;
    kind: string;
    suppressed: boolean;
    items: {
      origName?: string;
      objectType: string;
      value: string;
      label: string;
      weight: 'narrow' | 'normal' | 'wide';
      fontWeight?: string;
      textAlign?: string;
    }[];
  }[] = [];
  wizardSelectedSecIdx = 0;
  private wizardDragSource: { kind: 'new'; field: string } | { kind: 'reorder'; secIdx: number; index: number } | null = null;
  private draggingSecIdx: number | null = null;
  private draggingWizSecIdx: number | null = null;
  wizardImportReportCode = '';
  wizardImportSameSchemaOnly = true;
  wizardImportDoc = signal<RdlDocumentModel | null>(null);
  wizardImportLoading = false;

  // Global Undo / Redo stacks
  private historyPast: RdlDocumentModel[] = [];
  private historyFuture: RdlDocumentModel[] = [];

  // AI Chat
  chatInput = '';
  chatLoading = false;
  chatHistory = signal<ChatMessage[]>([
    {
      sender: 'ai',
      text: 'Hi! Tell me how to modify this report. Examples: "Change title to GST TAX INVOICE and make it 20pt bold red", "Hide Discount column", "Rename Qty to Quantity", or "Switch to Landscape".'
    }
  ]);
  private undoStack: RdlDocumentModel[] = [];

  // PDF Preview Modal
  pdfUrl = signal<SafeResourceUrl | null>(null);
  pdfTitle = signal<string>('');
  private rawPdfBlobUrl: string | null = null;

  // Version History & Diff
  historyReport = signal<ReportSummary | null>(null);
  versions = signal<VersionEntry[]>([]);
  auditLogs = signal<AuditEntry[]>([]);
  diffV1 = 1;
  diffV2 = 1;
  diffLines = signal<string[]>([]);

  constructor(private api: ReportApiService, private sanitizer: DomSanitizer) {}

  quickLogin(username: string) {
    this.loginUsername = username;
    this.doLogin();
  }

  doLogin() {
    this.loginError = '';
    this.api.login(this.loginUsername, this.loginPassword).subscribe({
      next: (user) => {
        this.api.session = user;
        this.session.set(user);
        this.activeTab.set('hub');
        this.loadReports();
      },
      error: (err) => {
        this.loginError = err?.error?.error || 'Cannot connect to ReportDesignerAPI (http://localhost:5055). Make sure start-backend.bat is running.';
      }
    });
  }

  logout() {
    this.api.session = null;
    this.session.set(null);
    this.doc.set(null);
  }

  loadReports() {
    this.api.getReports().subscribe({
      next: (resp: any) => {
        if (Array.isArray(resp)) {
          this.reports.set(resp);
          this.hubWarnings.set(null);
        } else {
          this.reports.set(resp?.Reports || []);
          this.hubWarnings.set(resp?.Warnings || null);
        }
      },
      error: () => this.showToast('Failed to load reports from central server.')
    });
  }

  filteredReports(): ReportSummary[] {
    const q = this.hubSearch().trim().toLowerCase();
    const f = this.hubFilter();
    return this.reports().filter(r => {
      if (f === 'demo' && !r.IsFeaturedDemo) return false;
      if (f === 'rpt' && r.ReportFormat !== 'RPT') return false;
      if (f === 'rdl' && r.ReportFormat !== 'RDL') return false;
      if (f === 'missing' && !r.IsMissingFile) return false;
      if (!q) return true;
      return (r.ReportName || '').toLowerCase().includes(q)
        || (r.FileName || '').toLowerCase().includes(q)
        || (r.ModuleName || '').toLowerCase().includes(q);
    }).slice(0, 80);
  }

  rdlCount(): number { return this.reports().filter(r => r.ReportFormat === 'RDL').length; }
  rptCount(): number { return this.reports().filter(r => r.ReportFormat === 'RPT').length; }

  openInDesigner(r: ReportSummary, mode: 'live' | 'draft' = 'live') {
    this.api.openReport(r.ReportCode, mode).subscribe({
      next: (model) => {
        // Fallback if backend returned legacy model without Sections
        if (!model.Sections || model.Sections.length === 0) {
          const hdrItems = (model.Textboxes || []).filter(t => !t.Name.toLowerCase().includes('footer'));
          const ftrItems = (model.Textboxes || []).filter(t => t.Name.toLowerCase().includes('footer'));
          hdrItems.forEach((t, idx) => {
            t.LeftIn = t.LeftIn || 0.25;
            t.TopIn = t.TopIn || (0.08 + idx * 0.28);
            t.WidthIn = t.WidthIn || 3.5;
            t.HeightIn = t.HeightIn || 0.24;
          });
          model.Sections = [
            { Name: 'Report Header', Kind: 'ReportHeader', HeightIn: Math.max(0.8, 0.2 + hdrItems.length * 0.3), Suppressed: false, Items: hdrItems },
            { Name: 'Details', Kind: 'Detail', HeightIn: 0.75, Suppressed: false, Items: [] },
            { Name: 'Page Footer', Kind: 'PageFooter', HeightIn: 0.45, Suppressed: false, Items: ftrItems }
          ];
        }
        this.historyPast = [];
        this.historyFuture = [];
        this.undoStack = [];
        this.doc.set(model);
        this.selectedSection.set(model.Sections?.[0] ?? null);
        this.selectedTextbox.set(model.Sections?.[0]?.Items?.[0] ?? model.Textboxes[0] ?? null);
        this.selectedColumn.set(null);
        this.healthResult.set(null);
        this.activeTab.set('designer');
      },
      error: (err) => this.showToast(err?.error?.error || 'Could not open report.')
    });
  }

  selectSection(sec: RdlSectionModel, idx?: number) {
    this.selectedSection.set(sec);
    this.selectedTextbox.set(null);
    this.selectedColumn.set(null);
    this.rightTab.set('props');
    if (idx !== undefined) {
      setTimeout(() => {
        document.getElementById(`band-row-${idx}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 0);
    }
  }

  selectTextbox(tb: RdlTextboxModel, sec?: RdlSectionModel, ev?: MouseEvent) {
    if (ev) ev.stopPropagation();
    if (sec) this.selectedSection.set(sec);
    this.selectedColumn.set(null);

    if (ev && (ev.shiftKey || ev.ctrlKey || ev.metaKey)) {
      const cur = this.selectedItems();
      if (cur.some(x => x.Name === tb.Name)) {
        const next = cur.filter(x => x.Name !== tb.Name);
        this.selectedItems.set(next);
        this.selectedTextbox.set(next[0] ?? null);
      } else {
        const next = [...cur, tb];
        this.selectedItems.set(next);
        this.selectedTextbox.set(tb);
      }
      this.linkedColumnItems.set([]);
      return;
    }

    this.selectedItems.set([tb]);
    this.selectedTextbox.set(tb);
    this.columnLinkUngrouped.set(false);
    this.computeLinkedColumnItems(tb, sec);
  }

  private computeLinkedColumnItems(tb: RdlTextboxModel, sec?: RdlSectionModel) {
    // Move only the selected item(s) by default; use Ctrl/Shift+Click to multi-select across bands.
    this.linkedColumnItems.set([]);
  }

  ungroupColumn() {
    this.columnLinkUngrouped.set(true);
    this.linkedColumnItems.set([]);
    this.showToast('Column ungrouped — header will move/resize independently.');
  }

  isSelected(tb: RdlTextboxModel): boolean {
    return this.selectedItems().some(x => x.Name === tb.Name);
  }

  isColLinked(tb: RdlTextboxModel): boolean {
    return !this.isSelected(tb) && this.linkedColumnItems().some(x => x.Name === tb.Name);
  }

  selectColumn(col: RdlColumnModel, ev?: MouseEvent) {
    if (ev) ev.stopPropagation();
    this.selectedColumn.set(col);
    this.selectedTextbox.set(null);
    this.rightTab.set('props');
  }

  pushUndoSnapshot() {
    const d = this.doc();
    if (!d) return;
    this.historyPast.push(JSON.parse(JSON.stringify(d)));
    if (this.historyPast.length > 30) this.historyPast.shift();
    this.historyFuture = [];
  }

  canUndo(): boolean { return this.historyPast.length > 0; }
  canRedo(): boolean { return this.historyFuture.length > 0; }

  undo() {
    const d = this.doc();
    const prev = this.historyPast.pop();
    if (!d || !prev) return;
    this.historyFuture.push(JSON.parse(JSON.stringify(d)));
    this.doc.set(prev);
    this.selectedTextbox.set(null);
    this.selectedColumn.set(null);
    this.showToast('Undid last change');
  }

  redo() {
    const d = this.doc();
    const next = this.historyFuture.pop();
    if (!d || !next) return;
    this.historyPast.push(JSON.parse(JSON.stringify(d)));
    this.doc.set(next);
    this.selectedTextbox.set(null);
    this.selectedColumn.set(null);
    this.showToast('Redid change');
  }

  startDrag(tb: RdlTextboxModel, sec: RdlSectionModel, ev: MouseEvent) {
    ev.stopPropagation();
    if (tb.LockPosition) {
      this.selectTextbox(tb, sec, ev);
      this.showToast(`${tb.Name} is locked (unlock in Format Editor).`);
      return;
    }
    this.pushUndoSnapshot();
    if (!this.isSelected(tb) && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey) {
      this.selectTextbox(tb, sec);
    }
    this.draggingItem = tb;
    this.draggingSection = sec;
    this.dragStartX = ev.clientX;
    this.dragStartY = ev.clientY;
    this.origLeftIn = tb.LeftIn;
    this.origTopIn = tb.TopIn;

    this.multiOrigPositions.clear();
    for (const item of this.selectedItems()) {
      this.multiOrigPositions.set(item.Name, { left: item.LeftIn, top: item.TopIn });
    }
    this.linkedOrigPositions.clear();
    for (const linked of this.linkedColumnItems()) {
      this.linkedOrigPositions.set(linked.Name, { left: linked.LeftIn, width: linked.WidthIn });
    }
  }

  startResize(tb: RdlTextboxModel, ev: MouseEvent) {
    ev.stopPropagation();
    ev.preventDefault();
    this.pushUndoSnapshot();
    this.resizingItem = tb;
    this.dragStartX = ev.clientX;
    this.dragStartY = ev.clientY;
    this.origWidthIn = tb.WidthIn;
    this.origHeightIn = tb.HeightIn;
    this.linkedOrigPositions.clear();
    for (const linked of this.linkedColumnItems()) {
      this.linkedOrigPositions.set(linked.Name, { left: linked.LeftIn, width: linked.WidthIn });
    }
  }

  startSectionResize(sec: RdlSectionModel, ev: MouseEvent) {
    ev.stopPropagation();
    ev.preventDefault();
    this.pushUndoSnapshot();
    this.resizingSection = sec;
    this.dragStartY = ev.clientY;
    this.origSecHeightIn = sec.HeightIn;
  }

  @HostListener('document:mousemove', ['$event'])
  onCanvasMouseMove(ev: MouseEvent) {
    const scale = this.pxPerInch * this.zoom;
    if (this.drawingLine) {
      const rx = Math.max(0, (ev.clientX - this.drawingLine.rect.left) / scale);
      this.drawingLine.endXIn = Math.round(rx * 100) / 100;
      return;
    }
    if (this.draggingItem) {
      let dx = (ev.clientX - this.dragStartX) / scale;
      let dy = (ev.clientY - this.dragStartY) / scale;
      let nextLeft = Math.max(0, this.origLeftIn + dx);
      let rawNextTop = this.origTopIn + dy;

      const d = this.doc();
      if (d) {
        const ps = d.PageSetup;
        const pw = parseFloat(ps?.PageWidth || '') || 8.5;
        const ml = parseFloat(ps?.LeftMargin || '') || 0.25;
        const mr = parseFloat(ps?.RightMargin || '') || 0.25;
        const maxPageW = Math.max(2, pw - ml - mr);
        nextLeft = Math.min(nextLeft, Math.max(0, maxPageW - this.draggingItem.WidthIn));
      }
      if (d && this.draggingSection && this.selectedItems().length === 1) {
        let curIdx = d.Sections.indexOf(this.draggingSection);
        while (curIdx >= 0 && rawNextTop >= this.draggingSection.HeightIn && curIdx + 1 < d.Sections.length) {
          const shift = this.draggingSection.HeightIn;
          rawNextTop -= shift;
          this.origTopIn -= shift;
          const mOrig = this.multiOrigPositions.get(this.draggingItem.Name);
          if (mOrig) mOrig.top -= shift;
          this.draggingSection.Items = this.draggingSection.Items.filter(i => i.Name !== this.draggingItem!.Name);
          curIdx++;
          this.draggingSection = d.Sections[curIdx];
          this.draggingSection.Items.push(this.draggingItem);
          this.draggingItem.SectionName = this.draggingSection.Name;
          this.selectedSection.set(this.draggingSection);
        }
        while (curIdx > 0 && rawNextTop < 0) {
          const prevSec = d.Sections[curIdx - 1];
          const shift = prevSec.HeightIn;
          rawNextTop += shift;
          this.origTopIn += shift;
          const mOrig = this.multiOrigPositions.get(this.draggingItem.Name);
          if (mOrig) mOrig.top += shift;
          this.draggingSection.Items = this.draggingSection.Items.filter(i => i.Name !== this.draggingItem!.Name);
          curIdx--;
          this.draggingSection = prevSec;
          this.draggingSection.Items.push(this.draggingItem);
          this.draggingItem.SectionName = this.draggingSection.Name;
          this.selectedSection.set(this.draggingSection);
        }
      }

      let nextTop = Math.max(0, rawNextTop);

      if (this.snapToGrid()) {
        nextLeft = Math.round(nextLeft * 20) / 20;
        nextTop = Math.round(nextTop * 20) / 20;
      }

      // Smart alignment guides against other items
      let gx: number | null = null;
      let gy: number | null = null;
      if (d) {
        for (const s of d.Sections) {
          for (const other of s.Items) {
            if (this.isSelected(other)) continue;
            if (Math.abs(nextLeft - other.LeftIn) <= 0.06) { nextLeft = other.LeftIn; gx = other.LeftIn; }
            if (Math.abs(nextTop - other.TopIn) <= 0.06 && s.Items.includes(this.draggingItem)) { nextTop = other.TopIn; gy = other.TopIn; }
          }
        }
      }
      this.guideXIn.set(gx);
      this.guideYIn.set(gy);

      const appliedDx = nextLeft - this.origLeftIn;
      const appliedDy = nextTop - this.origTopIn;
      for (const item of this.selectedItems()) {
        const orig = this.multiOrigPositions.get(item.Name);
        if (orig) {
          item.LeftIn = Math.max(0, Math.round((orig.left + appliedDx) * 100) / 100);
          item.TopIn = Math.max(0, Math.round((orig.top + appliedDy) * 100) / 100);
        }
      }
      for (const linked of this.linkedColumnItems()) {
        const orig = this.linkedOrigPositions.get(linked.Name);
        if (orig) linked.LeftIn = Math.max(0, Math.round((orig.left + appliedDx) * 100) / 100);
      }
    } else if (this.resizingItem) {
      const dx = (ev.clientX - this.dragStartX) / scale;
      const dy = (ev.clientY - this.dragStartY) / scale;
      const nextW = Math.max(0.25, Math.round((this.origWidthIn + dx) * 20) / 20);
      const dw = nextW - this.origWidthIn;
      this.resizingItem.WidthIn = nextW;
      if (this.resizingItem.ObjectType !== 'Line') {
        this.resizingItem.HeightIn = Math.max(0.16, Math.round((this.origHeightIn + dy) * 20) / 20);
        const parentSec = this.doc()?.Sections.find(s => s.Items.includes(this.resizingItem!));
        if (parentSec) {
          const neededH = Math.round((this.resizingItem.TopIn + this.resizingItem.HeightIn + 0.08) * 100) / 100;
          if (neededH > parentSec.HeightIn) parentSec.HeightIn = neededH;
        }
      }
      for (const linked of this.linkedColumnItems()) {
        const orig = this.linkedOrigPositions.get(linked.Name);
        if (orig) linked.WidthIn = Math.max(0.25, Math.round((orig.width + dw) * 100) / 100);
      }
    } else if (this.resizingSection) {
      const dy = (ev.clientY - this.dragStartY) / scale;
      this.resizingSection.HeightIn = Math.max(0.24, Math.round((this.origSecHeightIn + dy) * 20) / 20);
    }
  }

  @HostListener('document:mouseup')
  stopDrag() {
    if (this.drawingLine) {
      const dl = this.drawingLine;
      const d = this.doc();
      this.drawingLine = null;
      this.drawLineMode = false;
      if (d) {
        this.pushUndoSnapshot();
        const rawW = Math.abs(dl.endXIn - dl.startXIn);
        const leftIn = Math.round(Math.min(dl.startXIn, dl.endXIn) * 100) / 100;
        const widthIn = rawW >= 0.12 ? Math.round(rawW * 100) / 100 : 2.0;
        const item: RdlTextboxModel = {
          Name: `Line_${Date.now().toString().slice(-4)}`,
          ObjectType: 'Line',
          SectionName: dl.sec.Name,
          LeftIn: leftIn,
          TopIn: Math.max(0.02, Math.round(dl.startYIn * 100) / 100),
          WidthIn: widthIn,
          HeightIn: 0.02,
          Value: '',
          FontFamily: 'Arial',
          FontSize: '8pt',
          FontWeight: 'Normal',
          FontStyle: 'Normal',
          Color: '#000000',
          BackgroundColor: 'Transparent',
          BorderStyle: 'Solid',
          LineWidthPt: 0.5,
          TextAlign: 'Left',
          Hidden: false
        };
        dl.sec.Items.push(item);
        d.Textboxes.push(item);
        this.selectTextbox(item, dl.sec);
        this.showToast(`Line drawn (${widthIn.toFixed(2)}" Hairline)`);
      }
      return;
    }
    if (this.draggingItem && this.draggingSection && this.draggingItem.ObjectType !== 'Line') {
      const neededH = Math.round((this.draggingItem.TopIn + this.draggingItem.HeightIn + 0.08) * 100) / 100;
      if (neededH > this.draggingSection.HeightIn) {
        this.draggingSection.HeightIn = neededH;
      }
    }
    this.draggingItem = null;
    this.draggingSection = null;
    this.resizingItem = null;
    this.resizingSection = null;
    this.guideXIn.set(null);
    this.guideYIn.set(null);
  }

  @HostListener('document:keydown', ['$event'])
  onKeyDown(ev: KeyboardEvent) {
    if (this.activeTab() !== 'designer') return;
    const el = ev.target as HTMLElement;
    const tag = el?.tagName;
    const isTextInput = tag === 'TEXTAREA' || (tag === 'INPUT' && (el as HTMLInputElement).type === 'text');
    if (isTextInput) return;

    if (ev.key === 'Escape' && this.drawLineMode) {
      this.drawLineMode = false;
      this.drawingLine = null;
      return;
    }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); this.undo(); return; }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') { ev.preventDefault(); this.redo(); return; }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'c') { ev.preventDefault(); this.copySelected(); return; }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'v') { ev.preventDefault(); this.pasteSelected(); return; }

    const items = this.selectedItems();
    if (items.length === 0) return;
    if (ev.key === 'Delete') { this.deleteSelected(); return; }
    if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(ev.key)) {
      ev.preventDefault();
      this.pushUndoSnapshot();
      const dx = ev.key === 'ArrowRight' ? 0.05 : ev.key === 'ArrowLeft' ? -0.05 : 0;
      const dy = ev.key === 'ArrowDown' ? 0.05 : ev.key === 'ArrowUp' ? -0.05 : 0;
      for (const tb of items) {
        tb.LeftIn = Math.max(0, Math.round((tb.LeftIn + dx) * 20) / 20);
        tb.TopIn = Math.max(0, Math.round((tb.TopIn + dy) * 20) / 20);
      }
      for (const linked of this.linkedColumnItems()) {
        linked.LeftIn = Math.max(0, Math.round((linked.LeftIn + dx) * 20) / 20);
      }
    }
  }

  copySelected() {
    const items = this.selectedItems();
    if (items.length === 0) return;
    this.clipboardItems = JSON.parse(JSON.stringify(items));
    this.showToast(`Copied ${items.length} item(s)`);
  }

  pasteSelected() {
    const d = this.doc();
    if (!d || this.clipboardItems.length === 0) return;
    this.pushUndoSnapshot();
    const sec = this.selectedSection() ?? d.Sections[0];
    if (!sec) return;
    const pasted: RdlTextboxModel[] = [];
    for (const src of this.clipboardItems) {
      const copy: RdlTextboxModel = {
        ...JSON.parse(JSON.stringify(src)),
        Name: `${src.Name}_P${Date.now().toString().slice(-3)}`,
        SectionName: sec.Name,
        LeftIn: Math.round((src.LeftIn + 0.15) * 20) / 20,
        TopIn: Math.round((src.TopIn + 0.1) * 20) / 20
      };
      sec.Items.push(copy);
      d.Textboxes.push(copy);
      pasted.push(copy);
    }
    this.selectedItems.set(pasted);
    this.selectedTextbox.set(pasted[0] ?? null);
    this.showToast(`Pasted ${pasted.length} item(s) into ${sec.Name}`);
  }

  alignSelected(mode: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom') {
    const items = this.selectedItems();
    if (items.length < 2) return;
    this.pushUndoSnapshot();
    const minL = Math.min(...items.map(i => i.LeftIn));
    const maxR = Math.max(...items.map(i => i.LeftIn + i.WidthIn));
    const midX = (minL + maxR) / 2;
    const minT = Math.min(...items.map(i => i.TopIn));
    const maxB = Math.max(...items.map(i => i.TopIn + i.HeightIn));
    const midY = (minT + maxB) / 2;

    for (const i of items) {
      if (mode === 'left') i.LeftIn = minL;
      if (mode === 'right') i.LeftIn = Math.max(0, Math.round((maxR - i.WidthIn) * 100) / 100);
      if (mode === 'center') i.LeftIn = Math.max(0, Math.round((midX - i.WidthIn / 2) * 100) / 100);
      if (mode === 'top') i.TopIn = minT;
      if (mode === 'bottom') i.TopIn = Math.max(0, Math.round((maxB - i.HeightIn) * 100) / 100);
      if (mode === 'middle') i.TopIn = Math.max(0, Math.round((midY - i.HeightIn / 2) * 100) / 100);
    }
    this.showToast(`Aligned ${items.length} items (${mode})`);
  }

  distributeSelected(axis: 'horizontal' | 'vertical') {
    const items = [...this.selectedItems()];
    if (items.length < 3) return;
    this.pushUndoSnapshot();
    if (axis === 'horizontal') {
      items.sort((a, b) => a.LeftIn - b.LeftIn);
      const step = (items[items.length - 1].LeftIn - items[0].LeftIn) / (items.length - 1);
      items.forEach((it, idx) => it.LeftIn = Math.round((items[0].LeftIn + idx * step) * 100) / 100);
    } else {
      items.sort((a, b) => a.TopIn - b.TopIn);
      const step = (items[items.length - 1].TopIn - items[0].TopIn) / (items.length - 1);
      items.forEach((it, idx) => it.TopIn = Math.round((items[0].TopIn + idx * step) * 100) / 100);
    }
    this.showToast(`Distributed ${items.length} items (${axis})`);
  }

  addLine() {
    this.drawLineMode = !this.drawLineMode;
    this.drawingLine = null;
    if (this.drawLineMode) {
      this.showToast('Pencil Mode: Click and drag in any section to draw a straight line (Esc to cancel)');
    }
  }

  onBandMouseDown(sec: RdlSectionModel, ev: MouseEvent) {
    if (!this.drawLineMode || ev.button !== 0) return;
    ev.stopPropagation();
    ev.preventDefault();
    const el = ev.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const scale = this.pxPerInch * this.zoom;
    const xIn = Math.max(0, Math.round(((ev.clientX - rect.left) / scale) * 100) / 100);
    const yIn = Math.max(0.02, Math.round(((ev.clientY - rect.top) / scale) * 100) / 100);
    this.drawingLine = { sec, rect, startXIn: xIn, startYIn: yIn, endXIn: xIn, endYIn: yIn };
  }

  getDrawingPreviewLeftPx(): number {
    if (!this.drawingLine) return 0;
    return Math.min(this.drawingLine.startXIn, this.drawingLine.endXIn) * this.pxPerInch * this.zoom;
  }

  getDrawingPreviewTopPx(): number {
    if (!this.drawingLine) return 0;
    return this.drawingLine.startYIn * this.pxPerInch * this.zoom;
  }

  getDrawingPreviewWidthPx(): number {
    if (!this.drawingLine) return 0;
    return Math.max(4, Math.abs(this.drawingLine.endXIn - this.drawingLine.startXIn) * this.pxPerInch * this.zoom);
  }

  addBox() {
    const d = this.doc();
    if (!d) return;
    this.pushUndoSnapshot();
    const sec = this.selectedSection() ?? d.Sections[0];
    if (!sec) return;
    const item: RdlTextboxModel = {
      Name: `Box_${Date.now().toString().slice(-3)}`,
      ObjectType: 'Text',
      SectionName: sec.Name,
      LeftIn: 0.25, TopIn: 0.05, WidthIn: 2.4, HeightIn: 0.35,
      Value: '', FontFamily: 'Arial', FontSize: '10pt', FontWeight: 'Normal', FontStyle: 'Normal',
      Underline: false, Color: '#0F172A', BackgroundColor: '#F8FAFC', BorderStyle: 'Solid',
      TextAlign: 'Left', Hidden: false
    };
    sec.Items.push(item);
    d.Textboxes.push(item);
    this.selectTextbox(item, sec);
    this.showToast(`Added Bordered Box to ${sec.Name}`);
  }

  openFormulaBuilder() {
    const d = this.doc();
    if (!d) return;
    this.formulaField = d.AvailableFields[0] || 'NetAmount';
    this.formulaFn = 'Sum';
    this.updateFormulaPreview();
    this.showFormulaModal = true;
  }

  updateFormulaPreview() {
    if (this.formulaFn === 'IIF') {
      this.formulaCustom = `=IIF(Fields!${this.formulaField}.Value > 0, "Dr", "Cr")`;
    } else if (this.formulaFn === 'Upper') {
      this.formulaCustom = `=UCase(Fields!${this.formulaField}.Value)`;
    } else if (this.formulaFn === 'Date') {
      this.formulaCustom = `=Format(Fields!${this.formulaField}.Value, "dd-MMM-yyyy")`;
    } else {
      this.formulaCustom = `${this.formulaFn}({${this.formulaField}})`;
    }
  }

  applyFormulaBuilder() {
    const d = this.doc();
    if (!d) return;
    this.pushUndoSnapshot();
    const sec = this.selectedSection() ?? d.Sections.find(s => s.Kind === 'GroupFooter' || s.Kind === 'Detail') ?? d.Sections[0];
    if (!sec) return;
    const item: RdlTextboxModel = {
      Name: `Formula_${Date.now().toString().slice(-3)}`,
      ObjectType: 'Formula',
      SectionName: sec.Name,
      LeftIn: 2.5, TopIn: 0.05, WidthIn: 1.8, HeightIn: 0.22,
      Value: this.formulaCustom,
      FontFamily: 'Arial', FontSize: '9pt', FontWeight: 'Bold', FontStyle: 'Normal',
      Underline: false, Color: '#1D4ED8', BackgroundColor: 'Transparent', BorderStyle: 'None',
      TextAlign: 'Right', Hidden: false
    };
    sec.Items.push(item);
    d.Textboxes.push(item);
    this.selectTextbox(item, sec);
    this.showFormulaModal = false;
    this.showToast(`Inserted formula into ${sec.Name}`);
  }

  duplicateSelected() {
    const d = this.doc();
    const tb = this.selectedTextbox();
    const sec = this.selectedSection() ?? d?.Sections[0];
    if (!d || !tb || !sec) return;
    this.pushUndoSnapshot();
    const copy: RdlTextboxModel = {
      ...JSON.parse(JSON.stringify(tb)),
      Name: `${tb.Name}_Copy_${Date.now().toString().slice(-3)}`,
      LeftIn: Math.round((tb.LeftIn + 0.2) * 20) / 20,
      TopIn: Math.round((tb.TopIn + 0.1) * 20) / 20
    };
    sec.Items.push(copy);
    d.Textboxes.push(copy);
    this.selectTextbox(copy, sec);
    this.showToast(`Duplicated ${tb.Name}`);
  }

  addTextbox() {
    const d = this.doc();
    if (!d) return;
    this.pushUndoSnapshot();
    const sec = this.selectedSection() ?? d.Sections[0];
    if (!sec) return;
    const item: RdlTextboxModel = {
      Name: `CustomText_${Date.now().toString().slice(-4)}`,
      ObjectType: 'Text',
      SectionName: sec.Name,
      LeftIn: 0.25,
      TopIn: 0.05,
      WidthIn: 1.8,
      HeightIn: 0.24,
      Value: 'New Label',
      FontFamily: 'Arial',
      FontSize: '10pt',
      FontWeight: 'Bold',
      FontStyle: 'Normal',
      Underline: false,
      Color: '#0F172A',
      BackgroundColor: 'Transparent',
      BorderStyle: 'None',
      TextAlign: 'Left',
      Hidden: false
    };
    sec.Items.push(item);
    d.Textboxes.push(item);
    this.selectTextbox(item, sec);
    this.showToast(`Added Textbox to ${sec.Name}`);
  }

  private draggingFieldName: string | null = null;

  onFieldDragStart(fieldName: string, ev: DragEvent) {
    this.draggingFieldName = fieldName;
    if (ev.dataTransfer) ev.dataTransfer.setData('text/plain', fieldName);
  }

  private isNumericFieldName(name: string): boolean {
    return /(amount|amt|total|balance|rate|price|qty|quantity|debit|credit|tax|gst|discount|net|gross)/i.test(name);
  }

  private humanizeFieldName(name: string): string {
    return name
      .replace(/^_+/, '')
      .replace(/_/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/\s+/g, ' ')
      .trim();
  }

  onBandDrop(sec: RdlSectionModel, ev: MouseEvent) {
    ev.preventDefault();
    const d = this.doc();
    if (!d || !this.draggingFieldName) return;
    const target = ev.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const scale = this.pxPerInch * this.zoom;
    let leftIn = Math.max(0.1, Math.round(((ev.clientX - rect.left) / scale) * 20) / 20);
    const topIn = Math.max(0.05, Math.round(((ev.clientY - rect.top) / scale) * 20) / 20);

    this.pushUndoSnapshot();
    const fieldName = this.draggingFieldName;
    this.draggingFieldName = null;
    const isNum = this.isNumericFieldName(fieldName);
    const isDate = /date/i.test(fieldName);
    const widthIn = isNum ? 1.05 : 1.4;
    const gap = Math.max(0.02, this.smartGapIn || 0.08);

    // Smart Reflow: shift existing items in the same horizontal row to prevent overlap
    const rowItems = sec.Items
      .filter(i => i.ObjectType !== 'Line' && Math.abs(i.TopIn - topIn) < 0.25)
      .sort((a, b) => a.LeftIn - b.LeftIn);
    for (const existing of rowItems) {
      if (existing.LeftIn < leftIn + widthIn + gap && existing.LeftIn + existing.WidthIn + gap > leftIn) {
        if (existing.LeftIn < leftIn) {
          leftIn = Math.round((existing.LeftIn + existing.WidthIn + gap) * 100) / 100;
        }
      }
    }
    let cursor = leftIn + widthIn + gap;
    for (const existing of rowItems) {
      if (existing.LeftIn >= leftIn && existing.LeftIn < cursor) {
        existing.LeftIn = Math.round(cursor * 100) / 100;
        cursor = existing.LeftIn + existing.WidthIn + gap;
      }
    }

    const item: RdlTextboxModel = {
      Name: `Field_${fieldName}_${Date.now().toString().slice(-3)}`,
      ObjectType: 'Field',
      SectionName: sec.Name,
      LeftIn: leftIn,
      TopIn: topIn,
      WidthIn: widthIn,
      HeightIn: 0.24,
      Value: d.ReportFormat === 'RPT' ? `{${fieldName}}` : `=Fields!${fieldName}.Value`,
      FontFamily: 'Arial',
      FontSize: '9pt',
      FontWeight: 'Normal',
      FontStyle: 'Normal',
      Underline: false,
      Color: '#0F172A',
      BackgroundColor: 'Transparent',
      BorderStyle: 'None',
      TextAlign: isNum ? 'Right' : 'Left',
      FormatType: isNum ? 'Number' : isDate ? 'Date' : 'General',
      DecimalPlaces: isNum ? 2 : 0,
      UseThousandSep: isNum,
      DateFormat: isDate ? 'dd-MM-yyyy' : undefined,
      Hidden: false
    };
    sec.Items.push(item);
    d.Textboxes.push(item);
    sec.HeightIn = Math.max(sec.HeightIn, Math.round((topIn + item.HeightIn + 0.08) * 100) / 100);

    // Auto-Pair Header Label in Page Header when dropping into Details
    let pairedNote = '';
    if (this.autoPairHeader() && (sec.Kind === 'Detail' || sec.Kind === 'Details' || sec.Name.toLowerCase().includes('detail'))) {
      const hdrSec = d.Sections.find(s => !s.Suppressed && (s.Kind === 'PageHeader' || s.Name.toLowerCase().includes('page header')));
      if (hdrSec) {
        const hdrTop = Math.max(0.06, Math.round((hdrSec.HeightIn - 0.28) * 100) / 100);
        const hdrItem: RdlTextboxModel = {
          Name: `Hdr_${fieldName}_${Date.now().toString().slice(-3)}`,
          ObjectType: 'Text',
          SectionName: hdrSec.Name,
          LeftIn: leftIn,
          TopIn: hdrTop,
          WidthIn: widthIn,
          HeightIn: 0.22,
          Value: this.humanizeFieldName(fieldName),
          FontFamily: 'Arial',
          FontSize: '9pt',
          FontWeight: 'Bold',
          FontStyle: 'Normal',
          Underline: false,
          Color: '#0F172A',
          BackgroundColor: 'Transparent',
          BorderStyle: 'None',
          TextAlign: isNum ? 'Right' : 'Left',
          Hidden: false
        };
        hdrSec.Items.push(hdrItem);
        d.Textboxes.push(hdrItem);
        pairedNote = ' + paired Header';
      }
    }

    this.selectTextbox(item, sec);
    this.showToast(`Dropped ${fieldName}${pairedNote} (reflowed with ${gap}" gap)`);
  }

  insertField(fieldName: string) {
    const d = this.doc();
    if (!d) return;
    const sec = this.selectedSection() ?? d.Sections.find(s => s.Kind === 'Detail') ?? d.Sections[0];
    if (!sec) return;
    this.pushUndoSnapshot();
    const item: RdlTextboxModel = {
      Name: `Field_${fieldName}_${Date.now().toString().slice(-3)}`,
      ObjectType: 'Field',
      SectionName: sec.Name,
      LeftIn: 0.25,
      TopIn: 0.04,
      WidthIn: 1.4,
      HeightIn: 0.22,
      Value: `{${fieldName}}`,
      FontFamily: 'Arial',
      FontSize: '9pt',
      FontWeight: 'Normal',
      FontStyle: 'Normal',
      Underline: false,
      Color: '#0F172A',
      BackgroundColor: 'Transparent',
      BorderStyle: 'None',
      TextAlign: 'Left',
      Hidden: false
    };
    sec.Items.push(item);
    d.Textboxes.push(item);
    this.selectTextbox(item, sec);
    this.showToast(`Inserted {${fieldName}} into ${sec.Name}`);
  }

  deleteSelected() {
    const d = this.doc();
    const tb = this.selectedTextbox();
    if (!d || !tb) return;
    this.pushUndoSnapshot();
    for (const sec of d.Sections) {
      sec.Items = sec.Items.filter(i => i.Name !== tb.Name);
    }
    d.Textboxes = d.Textboxes.filter(i => i.Name !== tb.Name);
    this.selectedTextbox.set(null);
    this.showToast(`Removed ${tb.Name}`);
  }

  // Context menu & Group/Formula helpers
  sectionMenu: { sec: RdlSectionModel; x: number; y: number } | null = null;

  openSectionMenu(sec: RdlSectionModel, ev: MouseEvent) {
    ev.preventDefault();
    ev.stopPropagation();
    this.selectSection(sec);
    this.sectionMenu = { sec, x: ev.clientX, y: ev.clientY };
  }

  closeSectionMenu() {
    this.sectionMenu = null;
  }

  toggleSuppressSection(sec: RdlSectionModel) {
    sec.Suppressed = !sec.Suppressed;
    this.sectionMenu = null;
  }

  fitSection(sec: RdlSectionModel) {
    if (sec.Items.length === 0) {
      sec.HeightIn = 0.28;
    } else {
      const maxBottom = Math.max(...sec.Items.map(i => (i.TopIn || 0) + (i.HeightIn || 0.22)));
      sec.HeightIn = Math.max(0.28, Math.round((maxBottom + 0.06) * 100) / 100);
    }
    this.sectionMenu = null;
    this.showToast(`Fitted ${sec.Name} height to ${sec.HeightIn}in`);
  }

  insertSectionBelow(sec: RdlSectionModel) {
    const d = this.doc();
    if (!d) return;
    const idx = d.Sections.indexOf(sec);
    const newSec: RdlSectionModel = {
      Name: `${sec.Name} (b)`,
      Kind: sec.Kind,
      HeightIn: 0.35,
      Suppressed: false,
      Items: []
    };
    d.Sections.splice(idx + 1, 0, newSec);
    this.selectSection(newSec);
    this.sectionMenu = null;
    this.showToast(`Inserted ${newSec.Name}`);
  }

  addGroupBand() {
    const d = this.doc();
    if (!d) return;
    const detailIdx = d.Sections.findIndex(s => s.Kind === 'Detail');
    const gh: RdlSectionModel = { Name: 'Group Header #2', Kind: 'GroupHeader', HeightIn: 0.32, Suppressed: false, Items: [] };
    const gf: RdlSectionModel = { Name: 'Group Footer #2', Kind: 'GroupFooter', HeightIn: 0.32, Suppressed: false, Items: [] };
    if (detailIdx >= 0) {
      d.Sections.splice(detailIdx, 0, gh);
      d.Sections.splice(detailIdx + 2, 0, gf);
    } else {
      d.Sections.push(gh, gf);
    }
    this.sectionMenu = null;
    this.showToast('Added Group Header #2 & Group Footer #2');
  }

  deleteSection(sec: RdlSectionModel) {
    const d = this.doc();
    if (!d) return;
    d.Sections = d.Sections.filter(s => s !== sec);
    this.sectionMenu = null;
    this.showToast(`Removed ${sec.Name}`);
  }

  addFormula() {
    const d = this.doc();
    if (!d) return;
    const sec = this.selectedSection() ?? d.Sections.find(s => s.Kind === 'Detail') ?? d.Sections[0];
    if (!sec) return;
    const item: RdlTextboxModel = {
      Name: `Formula_${Date.now().toString().slice(-3)}`,
      ObjectType: 'Formula',
      SectionName: sec.Name,
      LeftIn: 0.4, TopIn: 0.05, WidthIn: 1.5, HeightIn: 0.22,
      Value: '{@CustomFormula}',
      FontFamily: 'Arial', FontSize: '9pt', FontWeight: 'Bold', FontStyle: 'Normal',
      Underline: false, Color: '#1D4ED8', BackgroundColor: 'Transparent', BorderStyle: 'None',
      TextAlign: 'Right', Hidden: false
    };
    sec.Items.push(item);
    d.Textboxes.push(item);
    this.selectTextbox(item, sec);
    this.showToast(`Inserted Formula into ${sec.Name}`);
  }

  addColumn() {
    const d = this.doc();
    if (!d || d.ReportFormat === 'RPT' || d.Columns.length === 0) return;
    this.pushUndoSnapshot();
    const idx = d.Columns.length;
    const field = d.AvailableFields[0] || 'ItemName';
    const newCol: RdlColumnModel = {
      Index: idx,
      HeaderName: `HdrCol_${idx}`,
      HeaderText: `Column ${idx + 1}`,
      FieldExpression: `=Fields!${field}.Value`,
      Width: '1.1in',
      HeaderBgColor: d.Columns[0]?.HeaderBgColor || '#1E3A8A',
      HeaderTextColor: d.Columns[0]?.HeaderTextColor || '#FFFFFF',
      TextAlign: 'Left',
      Hidden: false
    };
    d.Columns.push(newCol);
    this.selectedColumn.set(newCol);
    this.selectedTextbox.set(null);
    this.showToast(`Added "${newCol.HeaderText}" to table`);
  }

  addPageNumbers() {
    const d = this.doc();
    if (!d) return;
    this.pushUndoSnapshot();
    const sec = d.Sections.find(s => s.Kind === 'PageFooter') ?? d.Sections[d.Sections.length - 1];
    if (!sec) return;
    const item: RdlTextboxModel = {
      Name: `PageNum_${Date.now().toString().slice(-3)}`,
      ObjectType: 'Formula',
      SectionName: sec.Name,
      LeftIn: 5.5, TopIn: 0.1, WidthIn: 1.8, HeightIn: 0.24,
      Value: d.ReportFormat === 'RPT' ? 'Page N of M' : '="Page " & Globals!PageNumber & " of " & Globals!TotalPages',
      FontFamily: 'Segoe UI', FontSize: '9pt', FontWeight: 'Normal', FontStyle: 'Italic',
      Underline: false, Color: '#475569', BackgroundColor: 'Transparent', BorderStyle: 'None',
      TextAlign: 'Right', Hidden: false
    };
    sec.Items.push(item);
    d.Textboxes.push(item);
    this.selectTextbox(item, sec);
    this.showToast('Added Page Numbers (Page N of M)');
  }

  addSummary() {
    const d = this.doc();
    if (!d) return;
    this.pushUndoSnapshot();
    const sec = this.selectedSection() ?? d.Sections.find(s => s.Kind === 'PageFooter') ?? d.Sections[0];
    if (!sec) return;
    const firstField = d.AvailableFields.find(f => f.toLowerCase().includes('amount') || f.toLowerCase().includes('total')) || d.AvailableFields[0] || 'NetAmount';
    const item: RdlTextboxModel = {
      Name: `Total_${Date.now().toString().slice(-3)}`,
      ObjectType: 'Formula',
      SectionName: sec.Name,
      LeftIn: 5.0, TopIn: 0.1, WidthIn: 2.2, HeightIn: 0.25,
      Value: d.ReportFormat === 'RPT' ? `Sum({${firstField}})` : `="Total: " & Sum(Fields!${firstField}.Value)`,
      FontFamily: 'Segoe UI', FontSize: '10pt', FontWeight: 'Bold', FontStyle: 'Normal',
      Underline: false, Color: '#0F172A', BackgroundColor: 'Transparent', BorderStyle: 'Solid',
      TextAlign: 'Right', Hidden: false
    };
    sec.Items.push(item);
    d.Textboxes.push(item);
    this.selectTextbox(item, sec);
    this.showToast(`Added Total for ${firstField}`);
  }

  applyTheme(theme: 'navy' | 'emerald' | 'classic' | 'amber') {
    const d = this.doc();
    if (!d) return;
    this.pushUndoSnapshot();
    const palette = {
      navy: { primary: '#1E3A8A', accent: '#2563EB', text: '#0F172A' },
      emerald: { primary: '#0F766E', accent: '#0D9488', text: '#0F172A' },
      classic: { primary: '#1E293B', accent: '#334155', text: '#000000' },
      amber: { primary: '#B45309', accent: '#D97706', text: '#1C1917' }
    }[theme];

    for (const col of d.Columns) {
      col.HeaderBgColor = palette.primary;
      col.HeaderTextColor = '#FFFFFF';
    }
    for (const sec of d.Sections) {
      for (const item of sec.Items) {
        if (item.Name.toLowerCase().includes('title') || item.FontWeight === 'Bold') {
          item.Color = palette.primary;
        }
      }
    }
    this.showToast(`Applied ${theme.toUpperCase()} theme!`);
  }

  friendlyValue(tb: RdlTextboxModel): string {
    const raw = (tb.Value || '').trim();
    if (!raw) return '';
    if (this.showSampleData()) {
      return this.getSampleDataFor(tb);
    }
    let clean = raw
      .replace(/^=Fields!/i, '')
      .replace(/\.Value$/i, '')
      .replace(/^\{@?/, '')
      .replace(/\}$/, '')
      .replace(/\(Calculated\)/gi, '')
      .trim();
    // Handle table-qualified names like AccLedgerReport_ttx.LedgerGroupName
    if (clean.includes('.')) clean = clean.split('.').pop() || clean;
    // Split camelCase / PascalCase into readable words
    return clean.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/_/g, ' ').trim();
  }

  getSampleDataFor(tb: RdlTextboxModel): string {
    const raw = (tb.Value || '').toLowerCase();
    if (tb.ObjectType === 'Text' && !raw.startsWith('{') && !raw.startsWith('=')) return tb.Value;
    if (raw.includes('company')) return 'Softcon Enterprise Solutions Pvt. Ltd.';
    if (raw.includes('title')) return 'Customer Account Ledger (FY 2026-27)';
    if (raw.includes('printdate') || raw.includes('docdate') || raw.includes('billdate')) return '30-Nov-2026';
    if (raw.includes('pagenofm') || raw.includes('pagenumber')) return 'Page 1 of 3';
    if (raw.includes('group') || raw.includes('customer')) return 'Apex Retail Pvt. Ltd.';
    if (raw.includes('vouchertype')) return 'Sales Invoice';
    if (raw.includes('voucherno') || raw.includes('billno')) return 'INV-26-0418';
    if (raw.includes('narration') || raw.includes('comment') || raw.includes('item')) return 'Being goods sold on credit';
    if (raw.includes('debit') || raw.includes('amount') || raw.includes('rate')) return '45,200.00';
    if (raw.includes('credit') || raw.includes('discount')) return '0.00';
    if (raw.includes('opening') || raw.includes('closing') || raw.includes('formula12') || raw.includes('formula13')) return '1,28,450.00 Dr';
    if (raw.includes('qty')) return '12';
    return 'Sample Value';
  }

  getSampleCell(col: RdlColumnModel): string {
    if (!this.showSampleData()) {
      const clean = (col.FieldExpression || '').replace(/^=Fields!/i, '').replace(/\.Value$/i, '');
      return clean.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
    }
    const h = (col.HeaderText || '').toLowerCase();
    if (h.includes('item')) return 'eSBNX Enterprise License';
    if (h.includes('qty')) return '2';
    if (h.includes('rate')) return '25,000.00';
    if (h.includes('discount')) return '2,500.00';
    if (h.includes('amount')) return '47,500.00';
    if (h.includes('bill no')) return 'INV-2026-001';
    if (h.includes('customer')) return 'Apex Retail Pvt Ltd';
    if (h.includes('date')) return '30-Nov-2026';
    return '10,500.00';
  }

  toggleGroup(key: 'text' | 'position' | 'appearance' | 'visibility' | 'advanced') {
    this.openGroups[key] = !this.openGroups[key];
  }

  applyVisibilityMode(tb: RdlTextboxModel) {
    this.pushUndoSnapshot();
    if (this.visMode === 'show') {
      tb.Hidden = false;
      tb.VisibilityExpression = undefined;
    } else if (this.visMode === 'hide') {
      tb.Hidden = true;
      tb.VisibilityExpression = undefined;
    } else {
      tb.Hidden = false;
      const fld = this.visField || this.doc()?.AvailableFields[0] || 'NetAmount';
      const op = this.visOp === '!=' ? '<>' : this.visOp === '==' ? '=' : this.visOp;
      tb.VisibilityExpression = `=IIF(Fields!${fld}.Value ${op} "${this.visVal}", True, False)`;
      this.showToast(`Visibility rule set: ${tb.VisibilityExpression}`);
    }
  }

  setOrientation(orientation: 'Portrait' | 'Landscape') {
    const d = this.doc();
    if (!d) return;
    d.PageSetup.Orientation = orientation;
    if (orientation === 'Landscape') {
      d.PageSetup.PageWidth = '11.69in';
      d.PageSetup.PageHeight = '8.27in';
    } else {
      d.PageSetup.PageWidth = '8.27in';
      d.PageSetup.PageHeight = '11.69in';
    }
  }

  runHealthCheck() {
    const d = this.doc();
    if (!d) return;
    this.api.healthCheck(d.ReportCode, d).subscribe({
      next: (res) => this.healthResult.set(res),
      error: () => this.showToast('Health check failed.')
    });
  }

  previewCurrentPdf() {
    const d = this.doc();
    if (!d) return;
    this.api.previewPdf(d.ReportCode, d).subscribe({
      next: (blob) => this.openPdfModal(blob, `Live Preview (Unsaved): ${d.ReportName}`),
      error: (err) => this.showToast(err?.error?.error || 'Failed to render PDF preview.')
    });
  }

  erpPrintLive(r: ReportSummary) {
    if (r.ReportFormat === 'RPT') {
      this.rptModalReport.set(r);
      return;
    }
    this.api.livePrintPdf(r.ReportCode).subscribe({
      next: (blob) => this.openPdfModal(blob, `ERP Print Output (Live Central File): ${r.FileName} [v${r.CurrentVersion}]`),
      error: () => this.showToast('Failed to render live report.')
    });
  }

  saveDraft() {
    const d = this.doc();
    if (!d) return;
    this.api.saveDraft(d.ReportCode, d).subscribe({
      next: () => {
        d.IsDraft = true;
        this.loadReports();
        this.showToast('Draft saved to SQL Server! Live ERP report is unaffected.');
      },
      error: (err) => this.showToast(err?.error?.error || 'Draft save failed.')
    });
  }

  confirmPublish() {
    const d = this.doc();
    if (!d) return;
    this.api.publish(d.ReportCode, d, this.publishNote || 'Updated via Browser Studio').subscribe({
      next: (res) => {
        this.showPublishModal = false;
        this.publishNote = '';
        d.IsDraft = false;
        d.CurrentVersion = res.version.VersionNo;
        this.loadReports();
        this.showToast(`Published v${res.version.VersionNo} directly to Central ServerReports!`);
      },
      error: (err) => this.showToast(err?.error?.error || 'Publish failed.')
    });
  }

  sendAiPrompt(preset?: string) {
    const promptText = (preset ?? this.chatInput).trim();
    const d = this.doc();
    if (!promptText || !d) return;

    this.chatInput = '';
    this.chatHistory.update((h) => [...h, { sender: 'user', text: promptText }]);
    this.chatLoading = true;

    const snapshot: RdlDocumentModel = JSON.parse(JSON.stringify(d));

    this.api.aiChat(d.ReportCode, promptText, d).subscribe({
      next: (res) => {
        this.chatLoading = false;
        if (res.AppliedChanges && res.AppliedChanges.length > 0 && res.UpdatedModel) {
          this.undoStack.push(snapshot);
          this.doc.set(res.UpdatedModel);
          this.selectedTextbox.set(res.UpdatedModel.Sections?.[0]?.Items?.[0] ?? res.UpdatedModel.Textboxes[0] ?? null);
          this.selectedColumn.set(null);
        }
        this.chatHistory.update((h) => [...h, { sender: 'ai', text: res.Reply, engine: res.EngineUsed }]);
      },
      error: (err) => {
        this.chatLoading = false;
        this.chatHistory.update((h) => [
          ...h,
          { sender: 'ai', text: err?.error?.error || 'AI Copilot error.' }
        ]);
      }
    });
  }

  undoLastAi() {
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.doc.set(prev);
    this.selectedTextbox.set(prev.Sections?.[0]?.Items?.[0] ?? prev.Textboxes[0] ?? null);
    this.selectedColumn.set(null);
    this.showToast('Reverted last AI edit.');
  }

  canUndoAi(): boolean {
    return this.undoStack.length > 0;
  }

  openHistory(r: ReportSummary) {
    this.historyReport.set(r);
    this.activeTab.set('history');
    this.diffLines.set([]);
    this.api.getVersions(r.ReportCode).subscribe({
      next: (list) => {
        this.versions.set(list);
        if (list.length >= 2) {
          this.diffV1 = list[list.length - 1].VersionNo;
          this.diffV2 = list[0].VersionNo;
        } else if (list.length === 1) {
          this.diffV1 = list[0].VersionNo;
          this.diffV2 = list[0].VersionNo;
        }
      }
    });
    this.api.getAudit(r.ReportCode).subscribe({
      next: (logs) => this.auditLogs.set(logs)
    });
  }

  previewVersion(v: VersionEntry) {
    const r = this.historyReport();
    if (!r) return;
    this.api.previewVersionPdf(r.ReportCode, v.VersionNo).subscribe({
      next: (blob) => this.openPdfModal(blob, `Historical Preview: ${r.ReportName} [v${v.VersionNo}]`),
      error: () => this.showToast('Failed to preview historical version.')
    });
  }

  compareVersions() {
    const r = this.historyReport();
    if (!r) return;
    this.api.getDiff(r.ReportCode, this.diffV1, this.diffV2).subscribe({
      next: (lines) => this.diffLines.set(lines)
    });
  }

  rollbackTo(v: VersionEntry) {
    const r = this.historyReport();
    if (!r) return;
    this.api.rollback(r.ReportCode, v.VersionNo).subscribe({
      next: (res) => {
        this.showToast(`Restored v${v.VersionNo} as live v${res.version.VersionNo}!`);
        this.loadReports();
        this.openHistory({ ...r, CurrentVersion: res.version.VersionNo });
      },
      error: (err) => this.showToast(err?.error?.error || 'Rollback failed.')
    });
  }

  // =========================================================================
  // CRYSTAL REPORTS EXPERTS: Section, Format, Group, Sort, Select, Page Setup
  // =========================================================================
  openSectionExpert(sec?: RdlSectionModel) {
    const d = this.doc();
    if (!d) return;
    this.expertSection.set(sec ?? this.selectedSection() ?? d.Sections[0] ?? null);
    this.sectionExpertTab = 'common';
    this.showSectionExpert = true;
  }

  insertSubSection() {
    const d = this.doc();
    const cur = this.expertSection();
    if (!d || !cur) return;
    this.pushUndoSnapshot();
    const baseName = cur.Name.replace(/\s+[a-z]$/i, '');
    const sameBase = d.Sections.filter(s => s.Name === baseName || s.Name.startsWith(baseName + ' '));
    const nextLetter = String.fromCharCode(97 + sameBase.length); // a, b, c...
    if (sameBase.length === 1 && !/\s+[a-z]$/i.test(cur.Name)) {
      cur.Name = `${baseName} a`;
    }
    const newSec: RdlSectionModel = {
      Name: `${baseName} ${nextLetter}`,
      Kind: cur.Kind,
      HeightIn: 0.4,
      Suppressed: false,
      FreeFormPlacement: true,
      BackgroundColor: 'Transparent',
      Items: []
    };
    const idx = d.Sections.indexOf(cur);
    d.Sections.splice(idx + 1, 0, newSec);
    this.expertSection.set(newSec);
    this.selectedSection.set(newSec);
    this.showToast(`Inserted sub-section "${newSec.Name}"`);
  }

  deleteSubSection() {
    const d = this.doc();
    const cur = this.expertSection();
    if (!d || !cur || d.Sections.length <= 1) return;
    this.pushUndoSnapshot();
    const idx = d.Sections.indexOf(cur);
    const removedNames = new Set(cur.Items.map(i => i.Name));
    d.Textboxes = d.Textboxes.filter(t => !removedNames.has(t.Name));
    d.Sections.splice(idx, 1);
    const next = d.Sections[Math.max(0, idx - 1)] ?? null;
    this.expertSection.set(next);
    this.selectedSection.set(next);
    this.showToast(`Deleted section "${cur.Name}"`);
  }

  mergeSubSection() {
    const d = this.doc();
    const cur = this.expertSection();
    if (!d || !cur) return;
    const idx = d.Sections.indexOf(cur);
    const next = d.Sections[idx + 1];
    if (!next || next.Kind !== cur.Kind) {
      this.showToast('Select a section followed by another section of the same type to merge.');
      return;
    }
    this.pushUndoSnapshot();
    const offset = cur.HeightIn;
    for (const item of next.Items) {
      item.TopIn = Math.round((item.TopIn + offset) * 100) / 100;
      item.SectionName = cur.Name;
      cur.Items.push(item);
    }
    cur.HeightIn = Math.round((cur.HeightIn + next.HeightIn) * 100) / 100;
    d.Sections.splice(idx + 1, 1);
    this.showToast(`Merged "${next.Name}" into "${cur.Name}"`);
  }

  moveSectionOrder(delta: -1 | 1) {
    const d = this.doc();
    const cur = this.expertSection();
    if (!d || !cur) return;
    const idx = d.Sections.indexOf(cur);
    const target = idx + delta;
    if (target < 0 || target >= d.Sections.length) return;
    this.pushUndoSnapshot();
    d.Sections.splice(idx, 1);
    d.Sections.splice(target, 0, cur);
  }

  openX2Formula(target: any, key: string, title: string) {
    this.x2Target = { target, key };
    this.x2Title = title;
    target.Formulas = target.Formulas || {};
    this.x2FormulaText = target.Formulas[key] || '';
    this.showX2Modal = true;
  }

  saveX2Formula() {
    if (!this.x2Target) return;
    this.pushUndoSnapshot();
    this.x2Target.target.Formulas = this.x2Target.target.Formulas || {};
    if (this.x2FormulaText.trim()) {
      this.x2Target.target.Formulas[this.x2Target.key] = this.x2FormulaText.trim();
    } else {
      delete this.x2Target.target.Formulas[this.x2Target.key];
    }
    this.showX2Modal = false;
    this.showToast(`Saved x-2 formula for ${this.x2Title}`);
  }

  hasX2Formula(target: any, key: string): boolean {
    return Boolean(target?.Formulas?.[key]);
  }

  openFormatEditor() {
    if (!this.selectedTextbox()) {
      this.showToast('Select a field or textbox first to open Format Editor.');
      return;
    }
    this.formatEditorTab = 'common';
    this.showFormatEditor = true;
  }

  openGroupExpert() {
    const d = this.doc();
    if (!d) return;
    d.Groups = d.Groups || [];
    this.newGroupField = d.AvailableFields[0] || '';
    this.showGroupExpert = true;
  }

  addGroup() {
    const d = this.doc();
    if (!d || !this.newGroupField) return;
    this.pushUndoSnapshot();
    d.Groups = d.Groups || [];
    const grpNum = d.Groups.length + 1;
    d.Groups.push({
      GroupNumber: grpNum,
      FieldName: this.newGroupField,
      SortDirection: this.newGroupDir,
      RepeatGroupHeader: false,
      KeepTogether: true
    });
    const detailIdx = d.Sections.findIndex(s => s.Kind === 'Detail' || s.Kind === 'Details');
    const hdrSec: RdlSectionModel = {
      Name: `Group Header #${grpNum} (${this.newGroupField})`,
      Kind: 'GroupHeader',
      HeightIn: 0.35,
      Suppressed: false,
      Items: [{
        Name: `GrpHdr_${grpNum}_${Date.now().toString().slice(-3)}`,
        ObjectType: 'Field',
        SectionName: `Group Header #${grpNum} (${this.newGroupField})`,
        LeftIn: 0.15, TopIn: 0.05, WidthIn: 2.2, HeightIn: 0.24,
        Value: d.ReportFormat === 'RPT' ? `{${this.newGroupField}}` : `=Fields!${this.newGroupField}.Value`,
        FontFamily: 'Arial', FontSize: '10pt', FontWeight: 'Bold', FontStyle: 'Normal',
        Color: '#0F172A', BackgroundColor: 'Transparent', BorderStyle: 'None', TextAlign: 'Left', Hidden: false
      }]
    };
    const ftrSec: RdlSectionModel = {
      Name: `Group Footer #${grpNum} (${this.newGroupField})`,
      Kind: 'GroupFooter',
      HeightIn: 0.35,
      Suppressed: false,
      Items: []
    };
    if (detailIdx >= 0) {
      d.Sections.splice(detailIdx, 0, hdrSec);
      d.Sections.splice(detailIdx + 2, 0, ftrSec);
    } else {
      d.Sections.push(hdrSec, ftrSec);
    }
    d.Textboxes.push(...hdrSec.Items);
    this.showToast(`Added Group #${grpNum} on ${this.newGroupField}`);
  }

  removeGroup(idx: number) {
    const d = this.doc();
    if (!d || !d.Groups) return;
    this.pushUndoSnapshot();
    const removed = d.Groups.splice(idx, 1)[0];
    if (removed) {
      d.Sections = d.Sections.filter(s => !s.Name.includes(`Group Header #${removed.GroupNumber}`) && !s.Name.includes(`Group Footer #${removed.GroupNumber}`));
      this.showToast(`Removed Group #${removed.GroupNumber}`);
    }
  }

  openSortExpert() {
    const d = this.doc();
    if (!d) return;
    d.Sorts = d.Sorts || [];
    this.newSortField = d.AvailableFields[0] || '';
    this.showSortExpert = true;
  }

  addSort() {
    const d = this.doc();
    if (!d || !this.newSortField) return;
    this.pushUndoSnapshot();
    d.Sorts = d.Sorts || [];
    d.Sorts.push({ FieldName: this.newSortField, Direction: this.newSortDir });
  }

  removeSort(idx: number) {
    const d = this.doc();
    if (!d || !d.Sorts) return;
    this.pushUndoSnapshot();
    d.Sorts.splice(idx, 1);
  }

  openSelectExpert(mode: 'record' | 'group' = 'record') {
    const d = this.doc();
    if (!d) return;
    this.selectMode = mode;
    this.selectField = d.AvailableFields[0] || '';
    this.showSelectExpert = true;
  }

  appendSelectCondition() {
    const d = this.doc();
    if (!d || !this.selectField) return;
    this.pushUndoSnapshot();
    const clause = `{${this.selectField}} ${this.selectOp} "${this.selectVal}"`;
    if (this.selectMode === 'group') {
      d.GroupSelectionFormula = d.GroupSelectionFormula?.trim()
        ? `${d.GroupSelectionFormula.trim()} and ${clause}`
        : clause;
    } else {
      d.SelectionFormula = d.SelectionFormula?.trim()
        ? `${d.SelectionFormula.trim()} and ${clause}`
        : clause;
    }
    this.selectVal = '';
  }

  openPageSetup() {
    const d = this.doc();
    if (!d) return;
    this.marginTopIn = parseFloat((d.PageSetup.TopMargin || '0.5in').replace('in', '')) || 0.5;
    this.marginBottomIn = parseFloat((d.PageSetup.BottomMargin || '0.5in').replace('in', '')) || 0.5;
    this.marginLeftIn = parseFloat((d.PageSetup.LeftMargin || '0.5in').replace('in', '')) || 0.5;
    this.marginRightIn = parseFloat((d.PageSetup.RightMargin || '0.5in').replace('in', '')) || 0.5;
    this.showPageSetupModal = true;
  }

  applyPageSetupModal() {
    const d = this.doc();
    if (!d) return;
    this.pushUndoSnapshot();
    d.PageSetup.TopMargin = `${this.marginTopIn}in`;
    d.PageSetup.BottomMargin = `${this.marginBottomIn}in`;
    d.PageSetup.LeftMargin = `${this.marginLeftIn}in`;
    d.PageSetup.RightMargin = `${this.marginRightIn}in`;
    this.showPageSetupModal = false;
    this.showToast('Updated Page Setup margins & paper size');
  }

  openParamModal() {
    this.newParamName = '';
    this.newParamPrompt = '';
    this.newParamDefault = '';
    this.showParamModal = true;
  }

  saveParameter() {
    const d = this.doc();
    if (!d || !this.newParamName.trim()) return;
    this.pushUndoSnapshot();
    d.Parameters = d.Parameters || [];
    d.Parameters.push({
      Name: this.newParamName.trim(),
      DataType: this.newParamType,
      PromptText: this.newParamPrompt.trim() || `Enter ${this.newParamName.trim()}`,
      DefaultValue: this.newParamDefault
    });
    this.showParamModal = false;
    this.showToast(`Created Parameter ?${this.newParamName.trim()}`);
  }

  onObjectDoubleClick(tb: RdlTextboxModel) {
    if (tb.ObjectType === 'Line') {
      this.openFormatLineModal(tb);
    } else {
      this.editingInlineName.set(tb.Name);
    }
  }

  openFormatLineModal(tb: RdlTextboxModel) {
    this.lineEditTarget = tb;
    this.lineEditStyle = tb.BorderStyle && tb.BorderStyle !== 'None' ? tb.BorderStyle : 'Solid';
    this.lineEditWidthPt = tb.LineWidthPt ?? 0.5;
    this.lineEditColor = tb.Color || '#000000';
    this.lineEditMoveToBottom = !!tb.MoveToBottom;
    this.lineEditSuppress = !!tb.Hidden;
    this.showFormatLineModal = true;
  }

  getLineWidthLabel(pt: number): string {
    return this.lineWidthOptions.find(o => Math.abs(o.pt - pt) < 0.05)?.label || `${pt} pt`;
  }

  getLineHeightPx(tb: RdlTextboxModel): number {
    return Math.max(8, (tb.LineWidthPt ?? 0.5) * 1.33 * this.zoom + 4);
  }

  getLineBorderTop(tb: RdlTextboxModel): string {
    const px = Math.max(1, Math.round((tb.LineWidthPt ?? 0.5) * 1.33 * this.zoom));
    const st = tb.BorderStyle === 'Dashed' ? 'dashed'
      : tb.BorderStyle === 'Dotted' ? 'dotted'
      : tb.BorderStyle === 'None' ? 'none' : 'solid';
    return `${px}px ${st} ${tb.Color || '#000000'}`;
  }

  saveFormatLine() {
    if (!this.lineEditTarget) return;
    this.pushUndoSnapshot();
    this.lineEditTarget.BorderStyle = this.lineEditStyle;
    this.lineEditTarget.LineWidthPt = this.lineEditWidthPt;
    this.lineEditTarget.Color = this.lineEditColor || '#000000';
    this.lineEditTarget.MoveToBottom = this.lineEditMoveToBottom;
    this.lineEditTarget.Hidden = this.lineEditSuppress;
    this.showFormatLineModal = false;
    this.toast.set(`Updated line (${this.getLineWidthLabel(this.lineEditWidthPt)})`);
  }

  openVerifyDatabaseModal() {
    this.verifyDbResult = null;
    this.verifyDbTtxContent = '';
    this.verifyDbRemap = {};
    this.verifyDbError = '';
    this.showVerifyDbModal = true;
    this.runVerifyDatabase();
  }

  onVerifyTtxFileSelected(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      this.verifyDbTtxContent = String(reader.result || '');
      this.runVerifyDatabase(file.name, this.verifyDbTtxContent);
      input.value = '';
    };
    reader.readAsText(file);
  }

  runVerifyDatabase(ttxName?: string, ttxContent?: string) {
    const d = this.doc();
    if (!d) return;
    this.verifyDbBusy = true;
    this.verifyDbError = '';
    const currentFields = (d.TtxFields && d.TtxFields.length)
      ? d.TtxFields
      : this.getExplorerDbFields(d).map(f => ({ Name: f.name, DataType: '', Length: '', IsUsedInReport: true }));
    const usedFields = this.getUsedReportFields(d);

    this.api.verifyTtx({
      ReportCode: d.ReportCode,
      TtxName: ttxName || d.UploadedTtxName || d.DataSetName || '',
      TtxContent: ttxContent ?? (this.verifyDbTtxContent || undefined),
      CurrentFields: currentFields,
      UsedFields: usedFields
    }).subscribe({
      next: res => {
        this.verifyDbResult = res;
        this.verifyDbRemap = {};
        for (const rf of res?.RemovedUsedFields || []) {
          this.verifyDbRemap[rf] = res?.AddedFields?.[0]?.Name || '__REMOVE__';
        }
        this.verifyDbBusy = false;
      },
      error: (err) => {
        this.verifyDbBusy = false;
        this.verifyDbError = err?.error?.error || 'Could not reach the backend Verify Database service. Ensure the 32-bit backend is running.';
      }
    });
  }

  applyVerifyDatabase() {
    const d = this.doc();
    const res = this.verifyDbResult;
    if (!d || !res || !res.ParsedFields?.length) {
      this.showVerifyDbModal = false;
      return;
    }
    this.pushUndoSnapshot();
    d.TtxFields = res.ParsedFields;
    d.AvailableFields = res.ParsedFields.map(f => f.Name);
    if (this.verifyDbTtxContent) {
      d.UploadedTtxName = res.TtxName;
      d.UploadedTtxContent = this.verifyDbTtxContent;
    }
    // Remap or remove missing fields on canvas
    for (const oldF of res.RemovedUsedFields || []) {
      const target = this.verifyDbRemap[oldF];
      for (const sec of d.Sections || []) {
        if (target === '__REMOVE__') {
          sec.Items = sec.Items.filter(it => !(it.ObjectType === 'Field' && it.Value?.replace(/^\{|\}$/g, '').trim() === oldF));
        } else if (target) {
          for (const it of sec.Items) {
            if (it.ObjectType === 'Field' && it.Value?.replace(/^\{|\}$/g, '').trim() === oldF) {
              it.Value = `{${target}}`;
            }
          }
        }
      }
      if (target && target !== '__REMOVE__') {
        for (const ff of d.FormulaFields || []) {
          ff.Text = (ff.Text || '').replace(new RegExp(`\\{${oldF}\\}`, 'gi'), `{${target}}`);
        }
      }
    }
    d.Textboxes = (d.Sections || []).flatMap(s => s.Items || []);
    this.doc.set({ ...d });
    this.showVerifyDbModal = false;
    this.toast.set(res.IsUpToDate ? 'The database is up to date.' : `Database verified & updated (${res.ParsedFields.length} fields)`);
  }

  openRunningTotalModal() {
    const d = this.doc();
    if (!d) return;
    this.newRtName = `RTotal${d.RunningTotals?.length || 0}`;
    this.newRtField = '';
    this.rtPickedField = this.getExplorerDbFields(d)[0]?.name || '';
    this.rtFieldFilter = '';
    this.newRtSummary = 'Sum';
    this.newRtEvalMode = 'record';
    this.newRtEvalField = '';
    this.newRtEvalGroup = d.Groups?.[0]?.FieldName || '';
    this.newRtResetMode = 'never';
    this.newRtResetField = '';
    this.newRtResetGroup = d.Groups?.[0]?.FieldName || '';
    this.rtFormulaHolder = { Formulas: {} };
    this.showRunningTotalModal = true;
  }

  assignRtField(target: 'summary' | 'eval' | 'reset', fieldName?: string) {
    const f = fieldName || this.rtPickedField;
    if (!f) return;
    if (target === 'summary') {
      this.newRtField = f;
    } else if (target === 'eval') {
      this.newRtEvalMode = 'field';
      this.newRtEvalField = f;
    } else {
      this.newRtResetMode = 'field';
      this.newRtResetField = f;
    }
  }

  saveRunningTotal() {
    const d = this.doc();
    if (!d || !this.newRtName.trim() || !this.newRtField) return;
    this.pushUndoSnapshot();
    d.RunningTotals = d.RunningTotals || [];
    const resetOn: 'Never' | 'Group' | 'Record' =
      this.newRtResetMode === 'group' ? 'Group' :
      this.newRtResetMode === 'never' ? 'Never' : 'Record';
    d.RunningTotals.push({
      Name: this.newRtName.trim(),
      FieldName: this.newRtField,
      SummaryType: this.newRtSummary,
      ResetOn: resetOn,
      ResetGroup: this.newRtResetMode === 'group' ? this.newRtResetGroup : undefined,
      EvaluateMode: this.newRtEvalMode,
      EvaluateField: this.newRtEvalMode === 'field' ? this.newRtEvalField : undefined,
      EvaluateGroup: this.newRtEvalMode === 'group' ? this.newRtEvalGroup : undefined,
      EvaluateFormula: this.newRtEvalMode === 'formula' ? (this.rtFormulaHolder.Formulas['eval'] || '') : undefined,
      ResetMode: this.newRtResetMode,
      ResetField: this.newRtResetMode === 'field' ? this.newRtResetField : undefined,
      ResetFormula: this.newRtResetMode === 'formula' ? (this.rtFormulaHolder.Formulas['reset'] || '') : undefined
    });
    this.showRunningTotalModal = false;
    this.showToast(`Created Running Total #${this.newRtName.trim()}`);
  }

  insertSpecialField(sf: { name: string; expr: string }) {
    const d = this.doc();
    if (!d) return;
    const sec = this.selectedSection() ?? d.Sections.find(s => s.Kind === 'PageHeader' || s.Kind === 'PageFooter') ?? d.Sections[0];
    if (!sec) return;
    this.pushUndoSnapshot();
    const item: RdlTextboxModel = {
      Name: `Special_${sf.expr.replace(/\s+/g, '')}_${Date.now().toString().slice(-3)}`,
      ObjectType: 'Formula',
      SectionName: sec.Name,
      LeftIn: 5.5, TopIn: 0.08, WidthIn: 1.6, HeightIn: 0.22,
      Value: d.ReportFormat === 'RPT' ? sf.name : `=${sf.expr}`,
      FontFamily: 'Arial', FontSize: '9pt', FontWeight: 'Normal', FontStyle: 'Normal',
      Color: '#334155', BackgroundColor: 'Transparent', BorderStyle: 'None', TextAlign: 'Right', Hidden: false
    };
    sec.Items.push(item);
    d.Textboxes.push(item);
    this.selectTextbox(item, sec);
    this.showToast(`Inserted Special Field: ${sf.name}`);
  }

  insertCrystalObject(kind: 'Picture' | 'Chart' | 'CrossTab' | 'Subreport') {
    const d = this.doc();
    if (!d) return;
    if (kind === 'Picture') {
      const inp = document.getElementById('crystalPicInput') as HTMLInputElement | null;
      if (inp) {
        inp.value = '';
        inp.click();
      }
      return;
    }
    const fields = d.TtxFields?.length ? d.TtxFields.map(t => t.Name) : d.AvailableFields;
    if (kind === 'Chart') {
      this.chartType = 'Bar';
      this.chartCategoryField = fields.find(f => !this.isNumericFieldName(f)) || fields[0] || 'Category';
      this.chartValueField = fields.find(f => this.isNumericFieldName(f)) || fields[1] || fields[0] || 'Amount';
      this.chartTitle = `${this.humanizeFieldName(this.chartValueField)} by ${this.humanizeFieldName(this.chartCategoryField)}`;
      this.showChartExpert = true;
      return;
    }
    if (kind === 'CrossTab') {
      this.crossTabRowField = fields[0] || 'RowField';
      this.crossTabColField = fields[1] || fields[0] || 'ColField';
      this.crossTabSummaryField = fields.find(f => this.isNumericFieldName(f)) || fields[0] || 'Amount';
      this.showCrossTabExpert = true;
      return;
    }
    if (kind === 'Subreport') {
      this.subreportCode = this.wizardAvailableImportReports()[0]?.ReportCode || '';
      this.subreportLinkField = fields[0] || '';
      this.showSubreportExpert = true;
      return;
    }
  }

  onPictureFileSelected(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    const d = this.doc();
    if (!file || !d) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const sec = this.selectedSection() ?? d.Sections.find(s => !s.Suppressed && (s.Kind === 'ReportHeader' || s.Kind === 'PageHeader')) ?? d.Sections[0];
      if (!sec) return;
      this.pushUndoSnapshot();
      const item: RdlTextboxModel = {
        Name: `Picture_${Date.now().toString().slice(-3)}`,
        ObjectType: 'Picture',
        SectionName: sec.Name,
        LeftIn: 0.25, TopIn: 0.08, WidthIn: 1.5, HeightIn: 0.75,
        Value: file.name,
        ImageDataUrl: dataUrl,
        FontFamily: 'Segoe UI', FontSize: '9pt', FontWeight: 'Normal', FontStyle: 'Normal',
        Color: '#0F172A', BackgroundColor: 'Transparent', BorderStyle: 'None', TextAlign: 'Center', Hidden: false
      };
      sec.HeightIn = Math.max(sec.HeightIn, Math.round((item.TopIn + item.HeightIn + 0.1) * 100) / 100);
      sec.Items.push(item);
      d.Textboxes.push(item);
      this.selectTextbox(item, sec);
      this.showToast(`Inserted image "${file.name}" into ${sec.Name}`);
    };
    reader.readAsDataURL(file);
  }

  confirmInsertChart() {
    const d = this.doc();
    if (!d) return;
    const sec = this.selectedSection() ?? d.Sections.find(s => !s.Suppressed && (s.Kind === 'ReportHeader' || s.Kind === 'ReportFooter' || s.Kind === 'PageHeader')) ?? d.Sections[0];
    if (!sec) return;
    this.pushUndoSnapshot();
    const item: RdlTextboxModel = {
      Name: `Chart_${Date.now().toString().slice(-3)}`,
      ObjectType: 'Chart',
      SectionName: sec.Name,
      LeftIn: 0.3, TopIn: 0.08, WidthIn: 2.8, HeightIn: 1.15,
      Value: this.chartTitle || `${this.chartType} Chart`,
      ChartType: this.chartType,
      ChartCategoryField: this.chartCategoryField,
      ChartValueField: this.chartValueField,
      FontFamily: 'Segoe UI', FontSize: '9pt', FontWeight: 'Bold', FontStyle: 'Normal',
      Color: '#1E3A8A', BackgroundColor: '#FFFFFF', BorderStyle: 'Solid', TextAlign: 'Center', Hidden: false
    };
    sec.HeightIn = Math.max(sec.HeightIn, Math.round((item.TopIn + item.HeightIn + 0.1) * 100) / 100);
    sec.Items.push(item);
    d.Textboxes.push(item);
    this.selectTextbox(item, sec);
    this.showChartExpert = false;
    this.showToast(`Inserted ${this.chartType} Chart into ${sec.Name}`);
  }

  confirmInsertCrossTab() {
    const d = this.doc();
    if (!d) return;
    const sec = this.selectedSection() ?? d.Sections.find(s => !s.Suppressed && (s.Kind === 'ReportFooter' || s.Kind === 'GroupFooter' || s.Kind === 'ReportHeader')) ?? d.Sections[0];
    if (!sec) return;
    this.pushUndoSnapshot();
    const item: RdlTextboxModel = {
      Name: `CrossTab_${Date.now().toString().slice(-3)}`,
      ObjectType: 'CrossTab',
      SectionName: sec.Name,
      LeftIn: 0.25, TopIn: 0.08, WidthIn: 3.4, HeightIn: 1.05,
      Value: `${this.crossTabRowField} × ${this.crossTabColField}`,
      CrossTabRowField: this.crossTabRowField,
      CrossTabColField: this.crossTabColField,
      CrossTabSummaryField: this.crossTabSummaryField,
      FontFamily: 'Segoe UI', FontSize: '8pt', FontWeight: 'Normal', FontStyle: 'Normal',
      Color: '#0F172A', BackgroundColor: '#FFFFFF', BorderStyle: 'Solid', TextAlign: 'Left', Hidden: false
    };
    sec.HeightIn = Math.max(sec.HeightIn, Math.round((item.TopIn + item.HeightIn + 0.1) * 100) / 100);
    sec.Items.push(item);
    d.Textboxes.push(item);
    this.selectTextbox(item, sec);
    this.showCrossTabExpert = false;
    this.showToast(`Inserted Cross-Tab into ${sec.Name}`);
  }

  confirmInsertSubreport() {
    const d = this.doc();
    if (!d) return;
    const sec = this.selectedSection() ?? d.Sections.find(s => !s.Suppressed && (s.Kind === 'Detail' || s.Kind === 'Details' || s.Kind === 'ReportFooter')) ?? d.Sections[0];
    if (!sec) return;
    const rep = this.reports().find(r => r.ReportCode === this.subreportCode);
    this.pushUndoSnapshot();
    const item: RdlTextboxModel = {
      Name: `Subreport_${Date.now().toString().slice(-3)}`,
      ObjectType: 'Subreport',
      SectionName: sec.Name,
      LeftIn: 0.25, TopIn: 0.08, WidthIn: 3.2, HeightIn: 0.65,
      Value: rep?.ReportName || this.subreportCode || 'Subreport',
      SubreportCode: this.subreportCode,
      SubreportLinkField: this.subreportLinkField,
      FontFamily: 'Segoe UI', FontSize: '9pt', FontWeight: 'Bold', FontStyle: 'Normal',
      Color: '#0F766E', BackgroundColor: '#F0FDFA', BorderStyle: 'Solid', TextAlign: 'Left', Hidden: false
    };
    sec.HeightIn = Math.max(sec.HeightIn, Math.round((item.TopIn + item.HeightIn + 0.1) * 100) / 100);
    sec.Items.push(item);
    d.Textboxes.push(item);
    this.selectTextbox(item, sec);
    this.showSubreportExpert = false;
    this.showToast(`Inserted Subreport "${item.Value}" into ${sec.Name}`);
  }

  // =========================================================================
  // SMART LAYOUT WIZARD & 1-CLICK AUTO-ALIGN EXPERT (.RPT + .RDL)
  // =========================================================================
  wizardAllFields(): string[] {
    const d = this.doc();
    if (!d) return [];
    const list = d.TtxFields?.length ? d.TtxFields.map(t => t.Name) : d.AvailableFields;
    const q = this.wizardFieldFilter.trim().toLowerCase();
    return q ? list.filter(f => f.toLowerCase().includes(q)) : list;
  }

  openLayoutWizard() {
    const d = this.doc();
    if (!d) return;
    this.wizardFieldFilter = '';
    this.wizardActiveZone = 'section';

    // Mirror EVERY actual section of the current report 1:1 (including suppressed sections & all Field/Formula/Text items)
    this.wizardSections = d.Sections.map(sec => ({
      secRef: sec,
      name: sec.Name,
      kind: sec.Kind,
      suppressed: !!sec.Suppressed,
      items: sec.Items
        .filter(it => it.ObjectType !== 'Line')
        .sort((a, b) => a.TopIn - b.TopIn || a.LeftIn - b.LeftIn)
        .map(it => ({
          origName: it.Name,
          objectType: it.ObjectType || 'Text',
          value: it.Value || '',
          label: it.ObjectType === 'Text' ? (it.Value || '') : this.humanizeFieldName((it.Value || it.Name).replace(/[{@}]/g, '')),
          weight: it.WidthIn < 0.85 ? 'narrow' : it.WidthIn > 1.85 ? 'wide' : 'normal',
          fontWeight: it.FontWeight,
          textAlign: it.TextAlign
        }))
    }));

    const firstActive = this.wizardSections.findIndex(s => !s.suppressed && s.items.length > 0);
    this.wizardSelectedSecIdx = firstActive >= 0 ? firstActive : 0;
    this.showLayoutWizard = true;
  }

  autoSuggestWizard() {
    const d = this.doc();
    if (!d) return;
    const fields = d.TtxFields?.length ? d.TtxFields.map(t => t.Name) : d.AvailableFields;
    this.wizardHeaderFields = [];
    this.wizardDetailCols = [];
    this.wizardTotalFields = [];
    this.wizardGroupField = '';

    for (const f of fields) {
      const low = f.toLowerCase();
      if (/(company|title|docno|docdate|voucherno|voucherdate|billno|billdate|address|phone|gst|email)/i.test(low)) {
        if (this.wizardHeaderFields.length < 6) this.wizardHeaderFields.push(f);
      } else if (!this.wizardGroupField && /(party|ledger|customer|vendor|group|category)/i.test(low) && !low.includes('amount')) {
        this.wizardGroupField = f;
        this.wizardDetailCols.push({ field: f, label: this.humanizeFieldName(f), weight: 'wide' });
      } else if (this.isNumericFieldName(low)) {
        if (this.wizardDetailCols.length < 7) {
          this.wizardDetailCols.push({ field: f, label: this.humanizeFieldName(f), weight: 'normal' });
        }
        if (/(amount|total|net|credit|debit|balance)/i.test(low) && this.wizardTotalFields.length < 3) {
          this.wizardTotalFields.push(f);
        }
      } else if (this.wizardDetailCols.length < 6) {
        const isNarrow = /(sr|sno|code|id|qty|unit)/i.test(low);
        const isWide = /(name|desc|narration|item|particular)/i.test(low);
        this.wizardDetailCols.push({
          field: f,
          label: this.humanizeFieldName(f),
          weight: isNarrow ? 'narrow' : isWide ? 'wide' : 'normal'
        });
      }
    }
    this.showToast('Auto-suggested Header, Group, Details & Totals from report schema');
  }

  applyWizardPreset(preset: 'invoice' | 'ledger' | 'register') {
    this.autoSuggestWizard();
    if (preset === 'invoice') {
      this.wizardHeaderStyle = 'centered';
      this.wizardIncludeSignature = true;
      this.wizardGroupSubtotals = false;
    } else if (preset === 'ledger') {
      this.wizardHeaderStyle = 'left';
      this.wizardGroupSubtotals = true;
      this.wizardIncludeSignature = false;
    } else {
      this.wizardHeaderStyle = 'compact';
      this.wizardGroupField = '';
      this.wizardIncludeSignature = false;
    }
    this.showToast(`Applied ${preset} preset`);
  }

  addToWizardZone(field: string, zone: 'header' | 'group' | 'detail' | 'total') {
    if (zone === 'header' && !this.wizardHeaderFields.includes(field)) {
      this.wizardHeaderFields.push(field);
    } else if (zone === 'group') {
      this.wizardGroupField = field;
    } else if (zone === 'detail' && !this.wizardDetailCols.some(c => c.field === field)) {
      this.wizardDetailCols.push({ field, label: this.humanizeFieldName(field), weight: 'normal' });
    } else if (zone === 'total' && !this.wizardTotalFields.includes(field)) {
      this.wizardTotalFields.push(field);
    }
  }

  moveWizardItem<T>(arr: T[], idx: number, delta: -1 | 1) {
    const next = idx + delta;
    if (next < 0 || next >= arr.length) return;
    const [item] = arr.splice(idx, 1);
    arr.splice(next, 0, item);
  }

  removeWizardItem<T>(arr: T[], idx: number) {
    arr.splice(idx, 1);
  }

  secDropInvalidIdx: number | null = null;

  private getSectionBandRank(sec: { Kind?: string; Name?: string; kind?: string; name?: string }): number {
    const k = (sec.Kind || sec.kind || '').toLowerCase();
    const n = (sec.Name || sec.name || '').toLowerCase();
    const numMatch = n.match(/#\s*(\d+)/);
    const gNum = numMatch ? parseInt(numMatch[1], 10) : 1;
    if (k === 'reportheader' || n.includes('report header')) return 100;
    if (k === 'pageheader' || n.includes('page header')) return 200;
    if (k === 'groupheader' || n.includes('group header')) return 300 + gNum;
    if (k === 'detail' || n.includes('detail')) return 400;
    if (k === 'groupfooter' || n.includes('group footer')) return 500 + (99 - gNum);
    if (k === 'reportfooter' || n.includes('report footer')) return 600;
    if (k === 'pagefooter' || n.includes('page footer')) return 700;
    return 400;
  }

  validateSectionMove(sections: { Kind?: string; Name?: string; kind?: string; name?: string }[], fromIdx: number, toIdx: number): { ok: boolean; reason?: string } {
    if (fromIdx < 0 || toIdx < 0 || fromIdx >= sections.length || toIdx >= sections.length) {
      return { ok: false, reason: 'Invalid section index.' };
    }
    const copy = [...sections];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);

    for (let i = 0; i < copy.length - 1; i++) {
      if (this.getSectionBandRank(copy[i]) > this.getSectionBandRank(copy[i + 1])) {
        const mRank = this.getSectionBandRank(moved);
        if (mRank === 100) return { ok: false, reason: 'Blocked: Report Header must stay at the top of the report.' };
        if (mRank === 200) return { ok: false, reason: 'Blocked: Page Header must stay below Report Header and above Group/Details.' };
        if (mRank >= 300 && mRank < 400) return { ok: false, reason: 'Blocked: Group Header must stay above Details and follow group nesting order.' };
        if (mRank === 400) return { ok: false, reason: 'Blocked: Details must stay between Headers and Footers.' };
        if (mRank >= 500 && mRank < 600) return { ok: false, reason: 'Blocked: Group Footer must stay below Details and above Report/Page Footer.' };
        if (mRank === 600) return { ok: false, reason: 'Blocked: Report Footer must stay below Details/Group Footers and above Page Footer.' };
        if (mRank === 700) return { ok: false, reason: 'Blocked: Page Footer must stay at the bottom of the report.' };
        return { ok: false, reason: 'Blocked: Invalid Crystal Reports section order.' };
      }
    }
    return { ok: true };
  }

  onSectionDragStart(idx: number, ev: DragEvent) {
    this.draggingSecIdx = idx;
    this.secDropInvalidIdx = null;
    if (ev.dataTransfer) {
      ev.dataTransfer.setData('text/plain', String(idx));
      ev.dataTransfer.effectAllowed = 'move';
    }
  }

  onSectionDragOver(targetIdx: number, ev: DragEvent) {
    ev.preventDefault();
    const d = this.doc();
    if (!d || this.draggingSecIdx === null || this.draggingSecIdx === targetIdx) {
      this.secDropInvalidIdx = null;
      return;
    }
    const check = this.validateSectionMove(d.Sections, this.draggingSecIdx, targetIdx);
    this.secDropInvalidIdx = check.ok ? null : targetIdx;
    if (ev.dataTransfer) {
      ev.dataTransfer.dropEffect = check.ok ? 'move' : 'none';
    }
  }

  onSectionDragEnd() {
    this.draggingSecIdx = null;
    this.secDropInvalidIdx = null;
  }

  onSectionDrop(targetIdx: number, ev: DragEvent) {
    ev.preventDefault();
    const d = this.doc();
    const fromIdx = this.draggingSecIdx;
    this.draggingSecIdx = null;
    this.secDropInvalidIdx = null;
    if (!d || fromIdx === null || fromIdx === targetIdx) return;

    const check = this.validateSectionMove(d.Sections, fromIdx, targetIdx);
    if (!check.ok) {
      this.showToast(check.reason || 'Cannot move section here.');
      return;
    }

    this.pushUndoSnapshot();
    const [moved] = d.Sections.splice(fromIdx, 1);
    d.Sections.splice(targetIdx, 0, moved);
    this.showToast(`Moved section "${moved.Name}"`);
  }

  onWizardSecDragStart(idx: number, ev: DragEvent) {
    this.draggingWizSecIdx = idx;
    if (ev.dataTransfer) {
      ev.dataTransfer.setData('text/plain', String(idx));
      ev.dataTransfer.effectAllowed = 'move';
    }
  }

  onWizardSecDrop(targetIdx: number, ev: DragEvent) {
    ev.preventDefault();
    const fromIdx = this.draggingWizSecIdx;
    this.draggingWizSecIdx = null;
    if (fromIdx === null || fromIdx === targetIdx) return;

    const check = this.validateSectionMove(this.wizardSections, fromIdx, targetIdx);
    if (!check.ok) {
      this.showToast(check.reason || 'Cannot move section here.');
      return;
    }
    const [moved] = this.wizardSections.splice(fromIdx, 1);
    this.wizardSections.splice(targetIdx, 0, moved);
    this.wizardSelectedSecIdx = targetIdx;
  }

  onWizardDragStartNew(field: string, ev: DragEvent) {
    this.wizardDragSource = { kind: 'new', field };
    if (ev.dataTransfer) {
      ev.dataTransfer.setData('text/plain', field);
      ev.dataTransfer.effectAllowed = 'copy';
    }
  }

  addFieldToWizardSection(field: string, secIdx = this.wizardSelectedSecIdx) {
    const ws = this.wizardSections[secIdx];
    const d = this.doc();
    if (!ws || !d) return;
    const isRpt = d.ReportFormat === 'RPT';
    const isNum = this.isNumericFieldName(field);
    ws.items.push({
      objectType: 'Field',
      value: isRpt ? `{${field}}` : `=Fields!${field}.Value`,
      label: this.humanizeFieldName(field),
      weight: isNum ? 'normal' : /name|desc|addr/i.test(field) ? 'wide' : 'normal',
      fontWeight: 'Normal',
      textAlign: isNum ? 'Right' : 'Left'
    });
  }

  onWizardDragStartChip(secIdx: number, index: number, ev: DragEvent) {
    ev.stopPropagation();
    this.wizardDragSource = { kind: 'reorder', secIdx, index };
    if (ev.dataTransfer) {
      ev.dataTransfer.setData('text/plain', String(index));
      ev.dataTransfer.effectAllowed = 'move';
    }
  }

  onWizardDropSection(secIdx: number, ev: DragEvent) {
    ev.preventDefault();
    const src = this.wizardDragSource;
    this.wizardDragSource = null;
    if (!src) return;
    const ws = this.wizardSections[secIdx];
    if (!ws) return;
    if (src.kind === 'new') {
      this.addFieldToWizardSection(src.field, secIdx);
    } else if (src.kind === 'reorder' && src.secIdx === secIdx) {
      if (src.index >= 0 && src.index < ws.items.length) {
        const [item] = ws.items.splice(src.index, 1);
        ws.items.push(item);
      }
    }
  }

  onWizardDropOnSecChip(secIdx: number, targetIndex: number, ev: DragEvent) {
    ev.preventDefault();
    ev.stopPropagation();
    const src = this.wizardDragSource;
    this.wizardDragSource = null;
    if (!src) return;
    const ws = this.wizardSections[secIdx];
    if (!ws) return;
    if (src.kind === 'reorder' && src.secIdx === secIdx) {
      if (src.index === targetIndex) return;
      const [item] = ws.items.splice(src.index, 1);
      ws.items.splice(targetIndex, 0, item);
    } else if (src.kind === 'new') {
      const d = this.doc();
      const isRpt = d?.ReportFormat === 'RPT';
      const isNum = this.isNumericFieldName(src.field);
      ws.items.splice(targetIndex, 0, {
        objectType: 'Field',
        value: isRpt ? `{${src.field}}` : `=Fields!${src.field}.Value`,
        label: this.humanizeFieldName(src.field),
        weight: isNum ? 'normal' : /name|desc|addr/i.test(src.field) ? 'wide' : 'normal',
        fontWeight: 'Normal',
        textAlign: isNum ? 'Right' : 'Left'
      });
    }
  }

  wizardAvailableImportReports(): ReportSummary[] {
    const cur = this.doc()?.ReportCode;
    const curMeta = this.reports().find(r => r.ReportCode === cur);
    const all = this.reports().filter(r => !r.IsMissingFile && r.ReportCode !== cur);
    const sameTtx = (r: ReportSummary) => Boolean(curMeta?.TtxName && r.TtxName && r.TtxName.toLowerCase() === curMeta.TtxName.toLowerCase());
    const sameMod = (r: ReportSummary) => Boolean(curMeta?.ModuleName && r.ModuleName && r.ModuleName.toLowerCase() === curMeta.ModuleName.toLowerCase());

    if (this.wizardImportSameSchemaOnly && curMeta && (curMeta.TtxName || curMeta.ModuleName)) {
      const matched = all.filter(r => sameTtx(r) || sameMod(r));
      if (matched.length > 0) {
        return matched.sort((a, b) => (sameTtx(b) ? 1 : 0) - (sameTtx(a) ? 1 : 0)).slice(0, 120);
      }
    }
    return all
      .sort((a, b) => ((sameTtx(b) ? 2 : sameMod(b) ? 1 : 0) - (sameTtx(a) ? 2 : sameMod(a) ? 1 : 0)))
      .slice(0, 120);
  }

  getImportSectionCompat(sec: RdlSectionModel): { total: number; incompatible: string[] } {
    const d = this.doc();
    if (!d) return { total: 0, incompatible: [] };
    const valid = new Set(
      (d.TtxFields?.length ? d.TtxFields.map(t => t.Name) : d.AvailableFields).map(x => x.toLowerCase())
    );
    const incompatible: string[] = [];
    let total = 0;
    for (const it of sec.Items) {
      if (it.ObjectType !== 'Field') continue;
      total++;
      let raw = (it.Value || '').replace(/^=Fields!/i, '').replace(/\.Value$/i, '').replace(/[{@}]/g, '').trim();
      if (raw.includes('.')) raw = raw.split('.').pop() || raw;
      if (raw && !valid.has(raw.toLowerCase()) && !incompatible.includes(raw)) {
        incompatible.push(raw);
      }
    }
    return { total, incompatible };
  }

  loadWizardImportReport() {
    if (!this.wizardImportReportCode) return;
    this.wizardImportLoading = true;
    this.api.openReport(this.wizardImportReportCode, 'live').subscribe({
      next: (loaded) => {
        this.wizardImportDoc.set(loaded);
        this.wizardImportLoading = false;
      },
      error: (err) => {
        this.wizardImportLoading = false;
        this.showToast(err?.error?.error || 'Could not load template report');
      }
    });
  }

  importSectionFromOtherReport(sourceSec: RdlSectionModel, targetKind: 'same' | 'new') {
    const d = this.doc();
    if (!d) return;
    this.pushUndoSnapshot();
    const stamp = Date.now().toString().slice(-3);
    const clonedItems: RdlTextboxModel[] = sourceSec.Items.map((it, idx) => ({
      ...JSON.parse(JSON.stringify(it)),
      Name: `${it.Name}_Imp_${stamp}_${idx}`
    }));

    if (targetKind === 'same') {
      const targetSec = d.Sections.find(s => s.Kind === sourceSec.Kind && !s.Suppressed)
        ?? d.Sections.find(s => (s.Kind + ' ' + s.Name).toLowerCase().includes(sourceSec.Kind.toLowerCase()));
      if (targetSec) {
        const removedNames = new Set(targetSec.Items.map(i => i.Name));
        d.Textboxes = d.Textboxes.filter(t => !removedNames.has(t.Name));
        for (const ci of clonedItems) ci.SectionName = targetSec.Name;
        targetSec.Items = clonedItems;
        targetSec.HeightIn = sourceSec.HeightIn;
        targetSec.BackgroundColor = sourceSec.BackgroundColor;
        d.Textboxes.push(...clonedItems);
        this.showLayoutWizard = false;
        this.showToast(`Imported "${sourceSec.Name}" design into "${targetSec.Name}"`);
        return;
      }
    }

    const newSec: RdlSectionModel = {
      ...JSON.parse(JSON.stringify(sourceSec)),
      Name: `${sourceSec.Name} (Imported)`,
      Items: clonedItems
    };
    for (const ci of clonedItems) ci.SectionName = newSec.Name;
    d.Sections.push(newSec);
    d.Textboxes.push(...clonedItems);
    this.showLayoutWizard = false;
    this.showToast(`Added imported section "${newSec.Name}"`);
  }

  applyLayoutWizard() {
    const d = this.doc();
    if (!d) return;
    this.pushUndoSnapshot();

    const pageW = d.PageSetup.Orientation === 'Landscape' ? 10.2 : 7.6;
    const leftMargin = 0.15;
    const usableW = pageW - leftMargin * 2;
    const gap = Math.max(0.03, Number(this.smartGapIn) || 0.08);
    let uid = 1;
    const mkId = (prefix: string) => `${prefix}_W_${Date.now().toString().slice(-3)}_${uid++}`;

    const reorderedSections: RdlSectionModel[] = [];
    for (let si = 0; si < this.wizardSections.length; si++) {
      const ws = this.wizardSections[si];
      const sec = ws.secRef ?? d.Sections[si];
      if (!sec) continue;
      reorderedSections.push(sec);
      sec.Suppressed = ws.suppressed;
      const existingLines = this.wizardAddDividers ? sec.Items.filter(it => it.ObjectType === 'Line') : [];
      const oldByName = new Map(sec.Items.map(it => [it.Name, it]));

      const newItems: RdlTextboxModel[] = [];
      if (ws.items.length > 0) {
        const weights = ws.items.map(c => c.weight === 'narrow' ? 0.65 : c.weight === 'wide' ? 1.85 : 1.15);
        const totalWeight = weights.reduce((a, b) => a + b, 0);
        const totalGap = gap * Math.max(0, ws.items.length - 1);
        const availW = Math.max(2, usableW - totalGap);

        let curX = leftMargin;
        const rowTop = existingLines.some(l => l.TopIn < 0.08) ? 0.07 : 0.05;
        for (let i = 0; i < ws.items.length; i++) {
          const wi = ws.items[i];
          const w = this.wizardAutoFitWidth
            ? Math.round((availW * (weights[i] / totalWeight)) * 100) / 100
            : Math.round(weights[i] * 1.15 * 100) / 100;
          const prev = wi.origName ? oldByName.get(wi.origName) : undefined;
          const isNum = this.isNumericFieldName(wi.value);

          newItems.push({
            Name: prev?.Name || mkId(wi.objectType === 'Text' ? 'Txt' : 'Fld'),
            ObjectType: (wi.objectType as any) || 'Text',
            SectionName: sec.Name,
            LeftIn: curX,
            TopIn: rowTop,
            WidthIn: w,
            HeightIn: prev?.HeightIn || 0.22,
            Value: wi.objectType === 'Text' ? wi.label : wi.value,
            FontFamily: prev?.FontFamily || 'Arial',
            FontSize: prev?.FontSize || '9pt',
            FontWeight: wi.fontWeight || prev?.FontWeight || (sec.Kind.includes('Header') || sec.Kind.includes('Footer') ? 'Bold' : 'Normal'),
            FontStyle: prev?.FontStyle || 'Normal',
            Underline: prev?.Underline || false,
            Color: prev?.Color || '#0F172A',
            BackgroundColor: prev?.BackgroundColor || 'Transparent',
            BorderStyle: prev?.BorderStyle || 'None',
            TextAlign: wi.textAlign || prev?.TextAlign || (isNum ? 'Right' : 'Left'),
            Hidden: false
          });
          curX = Math.round((curX + w + gap) * 100) / 100;
        }
        sec.HeightIn = Math.max(0.32, Math.round((rowTop + 0.28) * 100) / 100);
      }

      sec.Items = [...existingLines, ...newItems];
    }

    if (reorderedSections.length > 0) d.Sections = reorderedSections;
    d.Textboxes = d.Sections.flatMap(s => s.Items);
    this.showLayoutWizard = false;
    this.showToast(`Applied layout across ${this.wizardSections.length} sections (${gap}" gap)`);
  }

  autoAlignReport() {
    const d = this.doc();
    if (!d) return;
    this.pushUndoSnapshot();

    const leftMargin = 0.15;
    const gap = Math.max(0.04, Number(this.smartGapIn) || 0.08);
    let fixedCount = 0;

    // 1. Align Column Header <-> Details 1:1 first so both share exact non-overlapping column slots
    const detailSecs = d.Sections.filter(s => !s.Suppressed && (s.Kind === 'Detail' || s.Kind === 'Details') && s.Items.some(i => i.ObjectType !== 'Line'));
    const hdrSecs = d.Sections.filter(s => !s.Suppressed && (s.Kind === 'PageHeader' || s.Name.toLowerCase().includes('page header')) && s.Items.filter(i => i.ObjectType !== 'Line').length >= 2);
    const colHdrSec = hdrSecs.length > 0 ? hdrSecs[hdrSecs.length - 1] : null;
    const primaryDetailSec = detailSecs.length > 0 ? detailSecs[0] : null;

    let alignedTableRight = d.PageSetup.Orientation === 'Landscape' ? 10.2 : 7.6;

    if (colHdrSec && primaryDetailSec) {
      const hdrCols = colHdrSec.Items.filter(i => i.ObjectType !== 'Line' && !i.Hidden).sort((a, b) => a.LeftIn - b.LeftIn);
      const allDetCandidates: { det: RdlTextboxModel; sec: RdlSectionModel }[] = [];
      for (const ds of detailSecs) {
        for (const it of ds.Items) {
          if (it.ObjectType !== 'Line' && !it.Hidden) {
            allDetCandidates.push({ det: it, sec: ds });
          }
        }
      }
      const detCols = primaryDetailSec.Items.filter(i => i.ObjectType !== 'Line' && !i.Hidden).sort((a, b) => a.LeftIn - b.LeftIn);

      if (hdrCols.length > 0 && allDetCandidates.length > 0) {
        let curX = leftMargin;
        const hdrTop = Math.max(0.05, Math.round((hdrCols[0].TopIn || 0.06) * 20) / 20);
        const detTop = Math.max(0.04, Math.round(((detCols[0]?.TopIn || allDetCandidates[0].det.TopIn) || 0.05) * 20) / 20);
        const usedDet = new Set<RdlTextboxModel>();

        const normTokens = (s: string): string[] =>
          this.humanizeFieldName((s || '').replace(/[{@}]/g, ''))
            .toLowerCase()
            .replace(/\bamt\b/g, 'amount')
            .replace(/\bdisc\b/g, 'discount')
            .replace(/\bret\b/g, 'return')
            .replace(/\bcom(\d*)\b/g, 'comm$1')
            .replace(/\bded\b/g, 'deduction')
            .split(/[^a-z0-9]+/)
            .filter(t => t.length >= 2 && !['agc', 'rpt', 'fo', 'txt', 'fld', 'ru'].includes(t));

        // Pass 1: Global best keyword matches across ALL Details sections (e.g., Sr. <-> Ru Sr No, Name <-> Ad Name)
        const pairedByHeader = new Map<RdlTextboxModel, { det: RdlTextboxModel; sec: RdlSectionModel } | null>();
        const scoredEdges: { h: RdlTextboxModel; cand: { det: RdlTextboxModel; sec: RdlSectionModel }; score: number }[] = [];
        for (const h of hdrCols) {
          const hToks = normTokens(h.Value);
          const hCenter = h.LeftIn + h.WidthIn / 2;
          for (const cand of allDetCandidates) {
            const dToks = normTokens(cand.det.Value);
            let exact = 0;
            let prefix = 0;
            for (const ht of hToks) {
              if (dToks.includes(ht)) exact++;
              else if (dToks.some(dt => dt.startsWith(ht) || ht.startsWith(dt))) prefix++;
            }
            if (exact === 0 && prefix === 0) continue;
            const extraToks = Math.max(0, dToks.length - exact - prefix);
            const dist = Math.abs((cand.det.LeftIn + cand.det.WidthIn / 2) - hCenter);
            const score = exact * 14 + prefix * 8 - extraToks * 2.5 - dist * 0.4;
            scoredEdges.push({ h, cand, score });
          }
        }
        scoredEdges.sort((a, b) => b.score - a.score);
        for (const edge of scoredEdges) {
          if (pairedByHeader.has(edge.h) || usedDet.has(edge.cand.det)) continue;
          pairedByHeader.set(edge.h, edge.cand);
          usedDet.add(edge.cand.det);
        }

        // Pass 2: Positional fallback in primaryDetailSec only for headers with no keyword match
        const pairs: { h: RdlTextboxModel; det: RdlTextboxModel | null }[] = [];
        for (const h of hdrCols) {
          let chosen = pairedByHeader.get(h) || null;
          if (!chosen) {
            const hCenter = h.LeftIn + h.WidthIn / 2;
            let bestDist = Infinity;
            for (const cand of allDetCandidates) {
              if (cand.sec !== primaryDetailSec || usedDet.has(cand.det)) continue;
              const dist = Math.abs((cand.det.LeftIn + cand.det.WidthIn / 2) - hCenter);
              if (dist < bestDist) {
                bestDist = dist;
                chosen = cand;
              }
            }
            if (chosen) usedDet.add(chosen.det);
          }
          if (chosen && chosen.sec !== primaryDetailSec) {
            chosen.sec.Items = chosen.sec.Items.filter(i => i !== chosen!.det);
            primaryDetailSec.Items.push(chosen.det);
            chosen.det.SectionName = primaryDetailSec.Name;
          }
          pairs.push({ h, det: chosen ? chosen.det : null });
        }

        const pw = parseFloat(d.PageSetup?.PageWidth || '') || 8.5;
        const ml = parseFloat(d.PageSetup?.LeftMargin || '') || 0.25;
        const mr = parseFloat(d.PageSetup?.RightMargin || '') || 0.25;
        const maxPageRight = Math.max(6.8, pw - ml - mr);

        const rawWidths = pairs.map(p => {
          const val = (p.det?.Value || '').replace(/[{@}]/g, '').trim();
          const ttxMeta = d.TtxFields?.find(tf => tf.Name.toLowerCase() === val.toLowerCase());
          const ttxLen = ttxMeta?.Length ? parseInt(ttxMeta.Length, 10) : 0;
          const isShort = /\b(sr|no|code|id|qty|tax|rate|amt|date|dt|pin|zip)\b/i.test(`${val} ${p.h.Value}`);
          const isWide = /\b(name|addr|address|desc|remark|narration|company|party|group|email)\b/i.test(`${val} ${p.h.Value}`);
          const baseW = Math.max(p.h.WidthIn, p.det?.WidthIn || 0.45);
          const minNeeded = isShort ? 0.45 : (isWide ? Math.max(1.1, Math.min(2.2, (ttxLen || 30) * 0.045)) : 0.7);
          return { baseW: Math.max(0.45, Math.round(baseW * 100) / 100), minW: isShort ? 0.42 : (isWide ? 0.95 : 0.55), targetW: Math.max(baseW, minNeeded) };
        });
        const totalGap = gap * Math.max(0, pairs.length - 1);
        const rawSum = rawWidths.reduce((a, b) => a + b.baseW, 0);
        const availForCols = Math.max(2, maxPageRight - leftMargin - totalGap);
        const minSum = rawWidths.reduce((a, b) => a + b.minW, 0);
        const slackAvail = Math.max(0, availForCols - minSum);
        const slackDesired = Math.max(0.01, rawWidths.reduce((a, b) => a + Math.max(0, b.targetW - b.minW), 0));

        for (let idx = 0; idx < pairs.length; idx++) {
          const p = pairs[idx];
          const wSpec = rawWidths[idx];
          let colW = wSpec.baseW;
          if (rawSum > availForCols) {
            // Distribute available space above each column's semantic minimum so wide fields keep priority
            const share = Math.max(0, wSpec.targetW - wSpec.minW) / slackDesired;
            colW = Math.round((wSpec.minW + slackAvail * share) * 100) / 100;
            if (p.det && colW < wSpec.baseW) p.det.CanGrow = true;
          }
          const isNum = this.isNumericFieldName((p.det?.Value || '') + ' ' + p.h.Value);
          p.h.LeftIn = curX;
          p.h.TopIn = hdrTop;
          p.h.WidthIn = colW;
          if (isNum) p.h.TextAlign = 'Right';
          fixedCount++;

          if (p.det) {
            p.det.LeftIn = curX;
            p.det.TopIn = detTop;
            p.det.WidthIn = colW;
            if (isNum) p.det.TextAlign = 'Right';
            fixedCount++;
          }
          curX = Math.round((curX + colW + gap) * 100) / 100;
        }

        // Place any unmatched Detail fields cleanly on a second sub-row or trailing without overlapping
        const unmatched = detCols.filter(det => !usedDet.has(det));
        if (unmatched.length > 0) {
          let subX = leftMargin;
          const subTop = Math.round((detTop + 0.24) * 100) / 100;
          for (const u of unmatched) {
            u.LeftIn = subX;
            u.TopIn = subTop;
            u.WidthIn = Math.max(0.6, u.WidthIn);
            subX = Math.round((subX + u.WidthIn + gap) * 100) / 100;
            fixedCount++;
          }
          primaryDetailSec.HeightIn = Math.max(primaryDetailSec.HeightIn, Math.round((subTop + 0.26) * 100) / 100);
        }

        alignedTableRight = Math.max(alignedTableRight, Math.round((curX - gap) * 100) / 100);
      }
    }

    // 2. Tidy horizontal overlaps & spacing per row in all remaining sections
    for (const sec of d.Sections) {
      if (sec.Suppressed || sec === colHdrSec || sec === primaryDetailSec) continue;
      const nonLines = sec.Items.filter(i => i.ObjectType !== 'Line').sort((a, b) => a.TopIn - b.TopIn || a.LeftIn - b.LeftIn);
      const rows: RdlTextboxModel[][] = [];
      for (const item of nonLines) {
        const row = rows.find(r => Math.abs(r[0].TopIn - item.TopIn) <= 0.18);
        if (row) row.push(item);
        else rows.push([item]);
      }

      for (const row of rows) {
        row.sort((a, b) => a.LeftIn - b.LeftIn);
        const avgTop = Math.max(0.04, Math.round(row[0].TopIn * 20) / 20);
        let cursorX = Math.max(leftMargin, row[0].LeftIn);
        for (const it of row) {
          it.TopIn = avgTop;
          if (it.LeftIn < cursorX) {
            it.LeftIn = Math.round(cursorX * 100) / 100;
            fixedCount++;
          }
          cursorX = it.LeftIn + it.WidthIn + gap;
        }
      }

      // Snap Group/Report Footer items to matching Detail columns above them
      if (primaryDetailSec && (sec.Kind.includes('Footer') || sec.Name.toLowerCase().includes('footer'))) {
        const detCols = primaryDetailSec.Items.filter(i => i.ObjectType !== 'Line');
        for (const fItem of nonLines) {
          if (fItem.ObjectType === 'Text' && /total/i.test(fItem.Value)) continue;
          const fc = fItem.LeftIn + fItem.WidthIn / 2;
          const match = detCols.find(dc => Math.abs((dc.LeftIn + dc.WidthIn / 2) - fc) <= 0.45);
          if (match) {
            fItem.LeftIn = match.LeftIn;
            fItem.WidthIn = match.WidthIn;
            fixedCount++;
          }
        }
      }
    }

    // 3. Stretch horizontal divider lines cleanly across aligned table width
    for (const sec of d.Sections) {
      if (sec.Suppressed) continue;
      for (const ln of sec.Items.filter(i => i.ObjectType === 'Line' && i.WidthIn >= 2.0)) {
        ln.LeftIn = leftMargin;
        ln.WidthIn = Math.round((alignedTableRight - leftMargin) * 100) / 100;
      }
    }

    this.showToast(`Auto-Aligned columns & fixed overlaps (${fixedCount} adjustments, ${gap}" gap)`);
  }

  downloadLocalReport() {
    const d = this.doc();
    if (!d) return;
    const ext = d.ReportFormat === 'RPT' ? 'rpt' : 'rdl';
    const meta = this.reports().find(r => r.ReportCode === d.ReportCode);
    const filename = meta?.FileName || `${d.ReportCode}.${ext}`;
    this.showToast(`Preparing ${filename}...`);
    this.api.exportReportFile(d.ReportCode, d).subscribe({
      next: async (blob) => {
        const picker = (window as any).showSaveFilePicker;
        if (typeof picker === 'function') {
          try {
            const handle = await picker({
              suggestedName: filename,
              types: [{
                description: ext === 'rpt' ? 'Crystal Report (.rpt)' : 'RDL Report (.rdl)',
                accept: { 'application/octet-stream': [`.${ext}`] }
              }]
            });
            const writable = await handle.createWritable();
            await writable.write(blob);
            await writable.close();
            this.showToast(`Saved ${handle.name || filename}`);
            return;
          } catch (e: any) {
            if (e?.name === 'AbortError') {
              this.showToast('Save cancelled');
              return;
            }
          }
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        this.showToast(`Saved ${filename} to Downloads`);
      },
      error: (err) => this.showToast(err?.error?.error || `Failed to export ${filename} (restart backend if needed)`)
    });
  }

  openNewFormulaNamePrompt() {
    this.newFormulaNameInput = `Formula${(this.doc()?.FormulaFields?.length || 0) + 1}`;
    this.showFormulaNameModal = true;
  }

  confirmFormulaName() {
    const name = this.newFormulaNameInput.trim().replace(/^@+/, '').replace(/\s+/g, '_');
    if (!name) return;
    this.showFormulaNameModal = false;
    this.openFormulaWorkshop(name, '');
  }

  matchesExplorerFilter(val: string): boolean {
    const q = this.explorerFilter.trim().toLowerCase();
    return !q || val.toLowerCase().includes(q);
  }

  getUsedReportFields(d: RdlDocumentModel): string[] {
    const used = new Set<string>();
    const allItems = d.Sections?.flatMap(s => s.Items || []) || d.Textboxes || [];
    for (const it of allItems) {
      if (it.ObjectType === 'Field' && it.Value) {
        const clean = it.Value.replace(/^\{|\}$/g, '').trim();
        if (clean && !clean.startsWith('@') && !clean.startsWith('#') && !clean.startsWith('?')) {
          used.add(clean);
        }
      }
    }
    return Array.from(used);
  }

  getExplorerDbFields(d: RdlDocumentModel): { name: string; meta?: string; unused?: boolean }[] {
    if (d.TtxFields && d.TtxFields.length > 0) {
      return d.TtxFields.map(tf => ({
        name: tf.Name,
        meta: tf.DataType ? `${tf.DataType}${tf.Length ? `(${tf.Length})` : ''}` : undefined,
        unused: !tf.IsUsedInReport
      }));
    }
    return (d.AvailableFields || [])
      .filter(f => f !== 'PrintDate' && f !== 'PageNofM' && !/^GroupName\s*\(/i.test(f))
      .map(f => ({ name: f }));
  }

  getExplorerGroupNameFields(d: RdlDocumentModel): { label: string; expr: string }[] {
    const out: { label: string; expr: string }[] = [];
    const seen = new Set<string>();
    for (const g of d.Groups || []) {
      const expr = `GroupName (${g.FieldName})`;
      if (!seen.has(expr)) {
        seen.add(expr);
        out.push({ label: `Group #${g.GroupNumber || out.length + 1}: ${g.FieldName}`, expr });
      }
    }
    for (const f of d.AvailableFields || []) {
      if (/^GroupName\s*\(/i.test(f) && !seen.has(f)) {
        seen.add(f);
        const short = f.replace(/^GroupName\s*\(\s*\{?|\}?\s*\)$/g, '');
        out.push({ label: short, expr: f });
      }
    }
    return out;
  }

  selectExplorerCategory(cat: 'db' | 'formula' | 'param' | 'running' | 'group' | 'special') {
    this.explorerActiveCat = cat;
    this.explorerSelected = null;
  }

  selectExplorerItem(kind: 'db' | 'formula' | 'param' | 'running' | 'group' | 'special', name: string, text?: string) {
    this.explorerActiveCat = kind;
    this.explorerSelected = { kind, name, text };
  }

  explorerInsertSelected() {
    const sel = this.explorerSelected;
    if (!sel) return;
    if (sel.kind === 'db') this.insertField(sel.name);
    else if (sel.kind === 'formula') this.insertFormulaField(sel.name);
    else if (sel.kind === 'param') this.insertField('?' + sel.name);
    else if (sel.kind === 'running') this.insertField('#' + sel.name);
    else if (sel.kind === 'group') this.insertField(`GroupName (${sel.name})`);
    else if (sel.kind === 'special') {
      const sf = this.specialFields.find(s => s.name === sel.name);
      if (sf) this.insertSpecialField(sf);
    }
  }

  explorerNewForCategory() {
    if (this.explorerActiveCat === 'param') this.openParamModal();
    else if (this.explorerActiveCat === 'running') this.openRunningTotalModal();
    else this.openNewFormulaNamePrompt();
  }

  explorerEditSelected() {
    const sel = this.explorerSelected;
    if (!sel) return;
    if (sel.kind === 'formula') {
      const ff = this.doc()?.FormulaFields?.find(f => f.Name === sel.name);
      this.openFormulaWorkshop(sel.name, ff?.Text ?? sel.text ?? '');
    } else if (sel.kind === 'param') {
      this.openParamModal();
    } else if (sel.kind === 'running') {
      this.openRunningTotalModal();
    }
  }

  explorerRenameSelected() {
    const sel = this.explorerSelected;
    const d = this.doc();
    if (!sel || sel.kind !== 'formula' || !d?.FormulaFields) return;
    const raw = prompt('Rename Formula Field:', sel.name);
    const next = raw?.trim().replace(/^@+/, '').replace(/\s+/g, '_');
    if (!next || next === sel.name) return;
    const ff = d.FormulaFields.find(f => f.Name === sel.name);
    if (ff) {
      ff.Name = next;
      this.explorerSelected = { kind: 'formula', name: next, text: ff.Text };
      this.doc.set({ ...d });
      this.toast.set(`Renamed formula to @${next}`);
    }
  }

  explorerDeleteSelected() {
    const sel = this.explorerSelected;
    const d = this.doc();
    if (!sel || !d) return;
    if (sel.kind === 'formula' && d.FormulaFields) {
      d.FormulaFields = d.FormulaFields.filter(f => f.Name !== sel.name);
    } else if (sel.kind === 'param' && d.Parameters) {
      d.Parameters = d.Parameters.filter(p => p.Name !== sel.name);
    } else if (sel.kind === 'running' && d.RunningTotals) {
      d.RunningTotals = d.RunningTotals.filter(r => r.Name !== sel.name);
    } else {
      return;
    }
    this.explorerSelected = null;
    this.doc.set({ ...d });
    this.toast.set(`Deleted ${sel.name}`);
  }

  openFormulaWorkshop(name: string, text: string) {
    this.editingFormulaName = name.replace(/^@+/, '');
    this.editingFormulaText = text || '';
    this.formulaUndoStack = [];
    this.formulaRedoStack = [];
    this.formulaSyntaxResult = null;
    this.formulaSaveErrorPrompt = false;
    this.showFormulaWorkshop = true;
  }

  switchFormulaInEditor(name: string) {
    const ff = this.doc()?.FormulaFields?.find(f => f.Name === name);
    if (ff) this.openFormulaWorkshop(ff.Name, ff.Text);
  }

  private pushFormulaUndo() {
    const cur = this.editingFormulaText || '';
    if (this.formulaUndoStack[this.formulaUndoStack.length - 1] !== cur) {
      this.formulaUndoStack.push(cur);
      if (this.formulaUndoStack.length > 60) this.formulaUndoStack.shift();
    }
    this.formulaRedoStack = [];
  }

  onFormulaInput(newVal: string) {
    this.pushFormulaUndo();
    this.editingFormulaText = newVal;
    this.formulaSyntaxResult = null;
    this.formulaSaveErrorPrompt = false;
  }

  formulaUndo() {
    if (!this.formulaUndoStack.length) return;
    this.formulaRedoStack.push(this.editingFormulaText || '');
    this.editingFormulaText = this.formulaUndoStack.pop()!;
    this.formulaSyntaxResult = null;
    this.formulaSaveErrorPrompt = false;
  }

  formulaRedo() {
    if (!this.formulaRedoStack.length) return;
    this.formulaUndoStack.push(this.editingFormulaText || '');
    this.editingFormulaText = this.formulaRedoStack.pop()!;
    this.formulaSyntaxResult = null;
    this.formulaSaveErrorPrompt = false;
  }

  onFormulaKeyDown(ev: KeyboardEvent) {
    const mod = ev.ctrlKey || ev.metaKey;
    if (!mod) return;
    const k = ev.key.toLowerCase();
    if (k === 'z' && !ev.shiftKey) {
      ev.preventDefault();
      this.formulaUndo();
    } else if (k === 'y' || (k === 'z' && ev.shiftKey)) {
      ev.preventDefault();
      this.formulaRedo();
    }
  }

  syncFormulaScroll(ev: Event) {
    const ta = ev.target as HTMLTextAreaElement;
    const pre = document.getElementById('crystalFormulaHighlight');
    if (pre) {
      pre.scrollTop = ta.scrollTop;
      pre.scrollLeft = ta.scrollLeft;
    }
  }

  highlightCrystalFormula(text: string): SafeHtml {
    const src = text || '';
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const tokenRe = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\{[^{}]+\})|\b(if|then|else|and|or|not|select|case|default|local|shared|global|whileprintingrecords|whilereadingrecords|beforereadingrecords|true|false|stringvar|numbervar|datevar|currencyvar|booleanvar)\b|\b(Abs|Round|Truncate|Remainder|Int|Ceiling|Floor|Sqr|Sum|Count|DistinctCount|Average|Maximum|Minimum|PV|FV|PMT|Trim|LTrim|RTrim|UpperCase|LowerCase|ProperCase|Left|Right|Mid|Len|InStr|Replace|CurrentDate|CurrentTime|Year|Month|Day|MonthName|DateAdd|DateDiff|YearToDate|MonthToDate|LastFullMonth|LastFullWeek|MakeArray|UBound|ToText|ToNumber|ToWords|CDate|CStr|Val|IIF|Switch|Choose|EvaluateAfter|PageNumber|TotalPageCount|RecordNumber|GroupNumber|OnFirstRecord|OnLastRecord|Previous|Next|IsNull)\b|\b(\d+(?:\.\d+)?)\b/gi;
    let out = '';
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = tokenRe.exec(src)) !== null) {
      if (m.index > last) out += esc(src.slice(last, m.index));
      const val = esc(m[0]);
      if (m[1]) out += `<span style="color:#b45309;">${val}</span>`;
      else if (m[2]) out += `<span style="color:#0f766e;font-weight:600;">${val}</span>`;
      else if (m[3]) out += `<span style="color:#7c3aed;font-weight:700;">${val}</span>`;
      else if (m[4]) out += `<span style="color:#2563eb;font-weight:700;">${val}</span>`;
      else if (m[5]) out += `<span style="color:#4338ca;">${val}</span>`;
      last = tokenRe.lastIndex;
    }
    if (last < src.length) out += esc(src.slice(last));
    if (src.endsWith('\n')) out += ' ';
    return this.sanitizer.bypassSecurityTrustHtml(out);
  }

  appendToFormulaEditor(snippet: string) {
    this.pushFormulaUndo();
    const ta = document.getElementById('crystalFormulaTextarea') as HTMLTextAreaElement | null;
    const cur = this.editingFormulaText || '';
    const hasSel = !!(ta && typeof ta.selectionStart === 'number' && ta.selectionEnd > ta.selectionStart);
    const selected = hasSel && ta ? cur.slice(ta.selectionStart, ta.selectionEnd).trim() : '';

    let resolved = snippet;
    let cursorOffset: number | null = null;

    if (snippet.includes('{Field}')) {
      if (selected) {
        resolved = snippet.replace(/\s*\(\{Field\}/, `(${selected}`).replace(/\{Field\}/g, selected);
      } else {
        // Insert function with empty placeholder and place cursor right inside ()
        const normalized = snippet.replace(/\s+\(/, '(');
        const idx = normalized.indexOf('{Field}');
        resolved = normalized.replace(/\{Field\}/g, '');
        cursorOffset = idx;
      }
    } else if (snippet.includes('(') && snippet.includes(')')) {
      // e.g. Remainder (x, y) -> Remainder(, ) with cursor after '('
      const normalized = snippet.replace(/\s+\(/, '(');
      const openIdx = normalized.indexOf('(');
      if (normalized === 'Remainder(x, y)') {
        resolved = 'Remainder(, )';
        cursorOffset = openIdx + 1;
      } else if (normalized.startsWith('PV(') || normalized.startsWith('FV(') || normalized.startsWith('PMT(')) {
        resolved = `${normalized.slice(0, openIdx + 1)})`;
        cursorOffset = openIdx + 1;
      }
    }

    if (ta && typeof ta.selectionStart === 'number') {
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const prefix = start > 0 && !/\s|\(|,/.test(cur[start - 1]) ? ' ' : '';
      this.editingFormulaText = cur.slice(0, start) + prefix + resolved + cur.slice(end);
      setTimeout(() => {
        ta.focus();
        const base = start + prefix.length;
        const pos = cursorOffset !== null ? base + cursorOffset : base + resolved.length;
        ta.setSelectionRange(pos, pos);
      });
    } else {
      this.editingFormulaText = cur ? `${cur} ${resolved}` : resolved;
    }
    this.formulaSyntaxResult = null;
    this.formulaSaveErrorPrompt = false;
  }

  validateCrystalFormula(expr: string): { ok: boolean; message: string } {
    const text = (expr || '').trim();
    if (!text) return { ok: false, message: 'Formula cannot be empty.' };

    // 1. Balanced parentheses, braces, and quotes
    let paren = 0;
    let brace = 0;
    let inDouble = false;
    let inSingle = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"' && !inSingle) inDouble = !inDouble;
      else if (ch === "'" && !inDouble) inSingle = !inSingle;
      else if (!inDouble && !inSingle) {
        if (ch === '(') paren++;
        else if (ch === ')') paren--;
        else if (ch === '{') brace++;
        else if (ch === '}') brace--;
        if (paren < 0) return { ok: false, message: 'Unmatched closing parenthesis ")".' };
        if (brace < 0) return { ok: false, message: 'Unmatched closing brace "}".' };
      }
    }
    if (inDouble || inSingle) return { ok: false, message: 'Unterminated string literal (missing quote).' };
    if (paren !== 0) return { ok: false, message: 'Unclosed parenthesis "(".' };
    if (brace !== 0) return { ok: false, message: 'Unclosed field brace "{".' };

    // 2. Check {Field} references against report fields
    const d = this.doc();
    if (d) {
      const validFields = new Set(
        (d.TtxFields?.length ? d.TtxFields.map(t => t.Name) : d.AvailableFields).map(f => f.toLowerCase())
      );
      const validFormulas = new Set((d.FormulaFields || []).map(ff => '@' + ff.Name.toLowerCase()));
      const matches = text.match(/\{([^}]+)\}/g) || [];
      for (const m of matches) {
        const inner = m.slice(1, -1).trim();
        if (inner.startsWith('@')) {
          if (!validFormulas.has(inner.toLowerCase())) {
            return { ok: false, message: `Unknown formula reference ${m}.` };
          }
          continue;
        }
        const fieldName = inner.includes('.') ? inner.split('.').pop()!.trim() : inner;
        if (!inner.startsWith('?') && !inner.startsWith('#') && validFields.size > 0 && !validFields.has(fieldName.toLowerCase())) {
          return { ok: false, message: `Field "${fieldName}" does not exist in this report.` };
        }
      }
    }

    // 3. Check if..then structure
    if (/\bif\b/i.test(text) && !/\bthen\b/i.test(text)) {
      return { ok: false, message: 'Missing "then" keyword after "if".' };
    }

    // 4. Reject bare gibberish identifier that isn't a number, string, field, or known keyword/function
    const knownSingle = /^(currentdate|currenttime|pagenumber|totalpagecount|recordnumber|groupnumber|true|false|null)$/i;
    if (/^[a-z_][a-z0-9_]*$/i.test(text) && !knownSingle.test(text)) {
      return { ok: false, message: `Unknown identifier "${text}". Wrap text in quotes ("...") or fields in braces ({...}).` };
    }

    return { ok: true, message: 'No errors found.' };
  }

  checkFormulaSyntax() {
    this.formulaSyntaxResult = this.validateCrystalFormula(this.editingFormulaText);
  }

  saveFormulaWorkshop(forceSave = false) {
    const check = this.validateCrystalFormula(this.editingFormulaText);
    this.formulaSyntaxResult = check;
    if (!check.ok && !forceSave) {
      this.formulaSaveErrorPrompt = true;
      return;
    }

    const d = this.doc();
    if (!d) return;
    this.pushUndoSnapshot();
    d.FormulaFields = d.FormulaFields || [];
    const existing = d.FormulaFields.find(f => f.Name.toLowerCase() === this.editingFormulaName.toLowerCase());
    if (existing) {
      existing.Text = this.editingFormulaText;
    } else {
      d.FormulaFields.push({ Name: this.editingFormulaName, Text: this.editingFormulaText });
    }
    this.formulaSaveErrorPrompt = false;
    this.showFormulaWorkshop = false;
    this.showToast(`Saved formula @${this.editingFormulaName}${check.ok ? '' : ' (with warning)'}`);
  }

  insertFormulaField(name: string) {
    const d = this.doc();
    if (!d) return;
    const sec = this.selectedSection() ?? d.Sections.find(s => !s.Suppressed && (s.Kind === 'Detail' || s.Kind === 'Details')) ?? d.Sections[0];
    if (!sec) return;
    this.pushUndoSnapshot();
    const clean = name.replace(/^@+/, '');
    const item: RdlTextboxModel = {
      Name: `Formula_${clean}_${Date.now().toString().slice(-3)}`,
      ObjectType: 'Formula',
      SectionName: sec.Name,
      LeftIn: 0.25, TopIn: 0.05, WidthIn: 1.4, HeightIn: 0.22,
      Value: `{@${clean}}`,
      FontFamily: 'Arial', FontSize: '9pt', FontWeight: 'Normal', FontStyle: 'Normal',
      Color: '#0F172A', BackgroundColor: 'Transparent', BorderStyle: 'None', TextAlign: 'Left', Hidden: false
    };
    sec.Items.push(item);
    d.Textboxes.push(item);
    this.selectTextbox(item, sec);
    this.showToast(`Inserted {@${clean}} into ${sec.Name}`);
  }

  private openPdfModal(blob: Blob, title: string) {
    if (this.rawPdfBlobUrl) URL.revokeObjectURL(this.rawPdfBlobUrl);
    this.rawPdfBlobUrl = URL.createObjectURL(blob);
    this.pdfUrl.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.rawPdfBlobUrl));
    this.pdfTitle.set(title);
  }

  closePdfModal() {
    this.pdfUrl.set(null);
    if (this.rawPdfBlobUrl) {
      URL.revokeObjectURL(this.rawPdfBlobUrl);
      this.rawPdfBlobUrl = null;
    }
  }

  showToast(msg: string) {
    this.toast.set(msg);
    setTimeout(() => {
      if (this.toast() === msg) this.toast.set('');
    }, 4000);
  }
}
