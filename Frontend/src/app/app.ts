import { Component, HostListener, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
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
  newRtName = '';
  newRtField = '';
  newRtSummary: 'Sum' | 'Count' | 'Average' | 'Max' | 'Min' = 'Sum';
  newRtReset: 'Never' | 'Group' | 'Record' = 'Never';

  showX2Modal = false;
  x2Title = '';
  x2FormulaText = '';
  private x2Target: { target: any; key: string } | null = null;

  explorerGroupOpen = {
    db: true,
    formula: true,
    param: true,
    running: true,
    special: true
  };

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
  wizardActiveZone: 'header' | 'group' | 'detail' | 'total' | 'import' = 'detail';
  private wizardDragSource: { kind: 'new'; field: string } | { kind: 'reorder'; zone: 'header' | 'detail' | 'total'; index: number } | null = null;
  wizardImportReportCode = '';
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
    if (this.draggingItem) {
      let dx = (ev.clientX - this.dragStartX) / scale;
      let dy = (ev.clientY - this.dragStartY) / scale;
      let nextLeft = Math.max(0, this.origLeftIn + dx);
      let rawNextTop = this.origTopIn + dy;

      const d = this.doc();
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
    const d = this.doc();
    if (!d) return;
    this.pushUndoSnapshot();
    const sec = this.selectedSection() ?? d.Sections[0];
    if (!sec) return;
    const item: RdlTextboxModel = {
      Name: `Line_${Date.now().toString().slice(-3)}`,
      ObjectType: 'Line' as any,
      SectionName: sec.Name,
      LeftIn: 0.15, TopIn: 0.15, WidthIn: 6.8, HeightIn: 0.04,
      Value: '', FontFamily: 'Arial', FontSize: '9pt', FontWeight: 'Normal', FontStyle: 'Normal',
      Underline: false, Color: '#0F172A', BackgroundColor: 'Transparent', BorderStyle: 'Solid',
      TextAlign: 'Left', Hidden: false
    };
    sec.Items.push(item);
    d.Textboxes.push(item);
    this.selectTextbox(item, sec);
    this.showToast(`Added Horizontal Line to ${sec.Name}`);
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
    if (!raw) return '(Empty)';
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

  openSelectExpert() {
    const d = this.doc();
    if (!d) return;
    this.selectField = d.AvailableFields[0] || '';
    this.showSelectExpert = true;
  }

  appendSelectCondition() {
    const d = this.doc();
    if (!d || !this.selectField) return;
    this.pushUndoSnapshot();
    const clause = `{${this.selectField}} ${this.selectOp} "${this.selectVal}"`;
    d.SelectionFormula = d.SelectionFormula?.trim()
      ? `${d.SelectionFormula.trim()} and ${clause}`
      : clause;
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

  openRunningTotalModal() {
    const d = this.doc();
    if (!d) return;
    this.newRtName = `RTotal_${(d.RunningTotals?.length || 0) + 1}`;
    this.newRtField = d.AvailableFields[0] || '';
    this.showRunningTotalModal = true;
  }

  saveRunningTotal() {
    const d = this.doc();
    if (!d || !this.newRtName.trim() || !this.newRtField) return;
    this.pushUndoSnapshot();
    d.RunningTotals = d.RunningTotals || [];
    d.RunningTotals.push({
      Name: this.newRtName.trim(),
      FieldName: this.newRtField,
      SummaryType: this.newRtSummary,
      ResetOn: this.newRtReset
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
    const sec = this.selectedSection() ?? d.Sections.find(s => s.Kind === 'ReportHeader' || s.Kind === 'PageHeader' || s.Kind === 'Detail' || s.Kind === 'Details') ?? d.Sections[0];
    if (!sec) return;
    this.pushUndoSnapshot();
    const labels: Record<typeof kind, string> = {
      Picture: '[Company Logo / Picture]',
      Chart: '[Bar / Pie Chart Object]',
      CrossTab: '[Cross-Tab Matrix]',
      Subreport: '[Embedded Subreport]'
    };
    const item: RdlTextboxModel = {
      Name: `${kind}_${Date.now().toString().slice(-3)}`,
      ObjectType: kind,
      SectionName: sec.Name,
      LeftIn: 0.3, TopIn: 0.08,
      WidthIn: kind === 'Picture' ? 1.4 : 2.6,
      HeightIn: kind === 'Picture' ? 0.65 : 0.9,
      Value: labels[kind],
      FontFamily: 'Segoe UI', FontSize: '9pt', FontWeight: 'Bold', FontStyle: 'Normal',
      Color: '#1E3A8A', BackgroundColor: '#EFF6FF', BorderStyle: 'Solid', TextAlign: 'Center', Hidden: false
    };
    sec.HeightIn = Math.max(sec.HeightIn, item.TopIn + item.HeightIn + 0.12);
    sec.Items.push(item);
    d.Textboxes.push(item);
    this.selectTextbox(item, sec);
    this.showToast(`Inserted ${kind} into ${sec.Name}`);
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
    this.wizardHeaderFields = [];
    this.wizardDetailCols = [];
    this.wizardTotalFields = [];
    this.wizardGroupField = d.Groups?.[0]?.FieldName || '';

    // Pre-populate from existing report sections if already designed
    for (const sec of d.Sections) {
      const low = (sec.Kind + ' ' + sec.Name).toLowerCase();
      for (const item of sec.Items) {
        if (item.ObjectType !== 'Field') continue;
        const m = item.Value.match(/\{([^@}?#\s][^}]*)\}|Fields!([A-Za-z0-9_]+)/);
        const fname = (m?.[1] || m?.[2] || '').trim();
        if (!fname) continue;
        if (low.includes('header') && !low.includes('group')) {
          if (!this.wizardHeaderFields.includes(fname)) this.wizardHeaderFields.push(fname);
        } else if (low.includes('detail')) {
          if (!this.wizardDetailCols.some(c => c.field === fname)) {
            this.wizardDetailCols.push({
              field: fname,
              label: this.humanizeFieldName(fname),
              weight: item.WidthIn < 0.8 ? 'narrow' : item.WidthIn > 1.8 ? 'wide' : 'normal'
            });
          }
        } else if (low.includes('footer')) {
          if (!this.wizardTotalFields.includes(fname)) this.wizardTotalFields.push(fname);
        }
      }
    }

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

  onWizardDragStartNew(field: string, ev: DragEvent) {
    this.wizardDragSource = { kind: 'new', field };
    if (ev.dataTransfer) {
      ev.dataTransfer.setData('text/plain', field);
      ev.dataTransfer.effectAllowed = 'copy';
    }
  }

  onWizardDragStartChip(zone: 'header' | 'detail' | 'total', index: number, ev: DragEvent) {
    ev.stopPropagation();
    this.wizardDragSource = { kind: 'reorder', zone, index };
    if (ev.dataTransfer) {
      ev.dataTransfer.setData('text/plain', String(index));
      ev.dataTransfer.effectAllowed = 'move';
    }
  }

  onWizardDropZone(zone: 'header' | 'group' | 'detail' | 'total', ev: DragEvent) {
    ev.preventDefault();
    const src = this.wizardDragSource;
    this.wizardDragSource = null;
    if (!src) return;
    if (src.kind === 'new') {
      this.addToWizardZone(src.field, zone);
    } else if (src.kind === 'reorder' && src.zone === zone) {
      const arr: any[] = zone === 'header' ? this.wizardHeaderFields : zone === 'detail' ? this.wizardDetailCols : this.wizardTotalFields;
      if (src.index >= 0 && src.index < arr.length) {
        const [item] = arr.splice(src.index, 1);
        arr.push(item);
      }
    }
  }

  onWizardDropOnChip(zone: 'header' | 'detail' | 'total', targetIndex: number, ev: DragEvent) {
    ev.preventDefault();
    ev.stopPropagation();
    const src = this.wizardDragSource;
    this.wizardDragSource = null;
    if (!src) return;
    const arr: any[] = zone === 'header' ? this.wizardHeaderFields : zone === 'detail' ? this.wizardDetailCols : this.wizardTotalFields;
    if (src.kind === 'reorder' && src.zone === zone) {
      if (src.index === targetIndex) return;
      const [item] = arr.splice(src.index, 1);
      arr.splice(targetIndex, 0, item);
    } else if (src.kind === 'new') {
      if (zone === 'header' && !this.wizardHeaderFields.includes(src.field)) {
        this.wizardHeaderFields.splice(targetIndex, 0, src.field);
      } else if (zone === 'detail' && !this.wizardDetailCols.some(c => c.field === src.field)) {
        this.wizardDetailCols.splice(targetIndex, 0, { field: src.field, label: this.humanizeFieldName(src.field), weight: 'normal' });
      } else if (zone === 'total' && !this.wizardTotalFields.includes(src.field)) {
        this.wizardTotalFields.splice(targetIndex, 0, src.field);
      }
    }
  }

  wizardAvailableImportReports(): ReportSummary[] {
    const cur = this.doc()?.ReportCode;
    return this.reports().filter(r => !r.IsMissingFile && r.ReportCode !== cur).slice(0, 120);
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

    const isRpt = d.ReportFormat === 'RPT';
    const pageW = d.PageSetup.Orientation === 'Landscape' ? 10.2 : 7.6;
    const leftMargin = 0.15;
    const usableW = pageW - leftMargin * 2;
    const gap = Math.max(0.03, Number(this.smartGapIn) || 0.08);
    const makeVal = (f: string) => (isRpt ? `{${f}}` : `=Fields!${f}.Value`);
    let uid = 1;
    const mkId = (prefix: string) => `${prefix}_W_${Date.now().toString().slice(-3)}_${uid++}`;

    const findOrCreateSec = (kindMatch: string[], defaultName: string, kindVal: string): RdlSectionModel => {
      let s = d.Sections.find(x => !x.Suppressed && kindMatch.some(k => (x.Kind + ' ' + x.Name).toLowerCase().includes(k)));
      if (!s) {
        s = { Name: defaultName, Kind: kindVal, HeightIn: 0.4, Suppressed: false, FreeFormPlacement: true, BackgroundColor: 'Transparent', Items: [] };
        d.Sections.push(s);
      }
      return s;
    };

    const pageHdr = findOrCreateSec(['pageheader', 'page header'], 'Page Header', 'PageHeader');
    const detailSec = findOrCreateSec(['detail'], 'Details', 'Detail');
    const rptFooter = findOrCreateSec(['reportfooter', 'report footer', 'pagefooter', 'page footer'], 'Report Footer', 'ReportFooter');
    const pageFooter = d.Sections.find(x => (x.Kind + ' ' + x.Name).toLowerCase().includes('page footer')) ?? rptFooter;

    // 1. Rebuild Page Header
    pageHdr.Items = [];
    let hdrY = 0.08;
    const titleField = this.wizardHeaderFields.find(f => /company|title/i.test(f));
    const otherHdrFields = this.wizardHeaderFields.filter(f => f !== titleField);

    if (titleField || this.wizardHeaderStyle !== 'compact') {
      const titleText = titleField ? makeVal(titleField) : d.ReportName;
      pageHdr.Items.push({
        Name: mkId('Title'),
        ObjectType: titleField ? 'Field' : 'Text',
        SectionName: pageHdr.Name,
        LeftIn: leftMargin,
        TopIn: hdrY,
        WidthIn: usableW,
        HeightIn: 0.28,
        Value: titleText,
        FontFamily: 'Arial',
        FontSize: '14pt',
        FontWeight: 'Bold',
        FontStyle: 'Normal',
        Color: '#0F172A',
        BackgroundColor: 'Transparent',
        BorderStyle: 'None',
        TextAlign: this.wizardHeaderStyle === 'centered' ? 'Center' : 'Left',
        Hidden: false
      });
      hdrY += 0.32;
    }

    // Arrange remaining header fields in a clean 2-column grid
    const colW = Math.round(((usableW - gap) / 2) * 100) / 100;
    for (let i = 0; i < otherHdrFields.length; i++) {
      const f = otherHdrFields[i];
      const colIdx = i % 2;
      const rowIdx = Math.floor(i / 2);
      const x = Math.round((leftMargin + colIdx * (colW + gap)) * 100) / 100;
      const y = Math.round((hdrY + rowIdx * 0.24) * 100) / 100;
      pageHdr.Items.push({
        Name: mkId('HdrFld'),
        ObjectType: 'Field',
        SectionName: pageHdr.Name,
        LeftIn: x,
        TopIn: y,
        WidthIn: colW,
        HeightIn: 0.21,
        Value: makeVal(f),
        FontFamily: 'Arial',
        FontSize: '9pt',
        FontWeight: 'Normal',
        FontStyle: 'Normal',
        Color: '#1E293B',
        BackgroundColor: 'Transparent',
        BorderStyle: 'None',
        TextAlign: colIdx === 1 ? 'Right' : 'Left',
        Hidden: false
      });
    }
    if (otherHdrFields.length > 0) {
      hdrY += Math.ceil(otherHdrFields.length / 2) * 0.24 + 0.08;
    }

    // 2. Group Header / Footer if selected
    d.Groups = d.Groups || [];
    if (this.wizardGroupField) {
      d.Groups = [{
        GroupNumber: 1,
        FieldName: this.wizardGroupField,
        SortDirection: this.wizardGroupDir,
        RepeatGroupHeader: true,
        KeepTogether: true
      }];
      let grpHdr = d.Sections.find(s => s.Kind === 'GroupHeader');
      if (!grpHdr) {
        grpHdr = { Name: `Group Header #1 (${this.wizardGroupField})`, Kind: 'GroupHeader', HeightIn: 0.32, Suppressed: false, Items: [] };
        const dIdx = d.Sections.indexOf(detailSec);
        d.Sections.splice(Math.max(0, dIdx), 0, grpHdr);
      }
      grpHdr.Items = [{
        Name: mkId('GrpTitle'),
        ObjectType: 'Field',
        SectionName: grpHdr.Name,
        LeftIn: leftMargin,
        TopIn: 0.05,
        WidthIn: Math.min(4.0, usableW),
        HeightIn: 0.22,
        Value: makeVal(this.wizardGroupField),
        FontFamily: 'Arial',
        FontSize: '10pt',
        FontWeight: 'Bold',
        FontStyle: 'Normal',
        Color: '#1E3A8A',
        BackgroundColor: '#EFF6FF',
        BorderStyle: 'None',
        TextAlign: 'Left',
        Hidden: false
      }];
      grpHdr.HeightIn = 0.32;
    }

    // 3. Details Columns + Perfectly Aligned Column Headers
    detailSec.Items = [];
    const cols = this.wizardDetailCols;
    if (cols.length > 0) {
      const weights = cols.map(c => c.weight === 'narrow' ? 0.65 : c.weight === 'wide' ? 1.85 : 1.15);
      const totalWeight = weights.reduce((a, b) => a + b, 0);
      const totalGap = gap * Math.max(0, cols.length - 1);
      const availForCols = Math.max(2, usableW - totalGap);

      if (this.wizardAddDividers) {
        pageHdr.Items.push({
          Name: mkId('HdrTopLine'), ObjectType: 'Line', SectionName: pageHdr.Name,
          LeftIn: leftMargin, TopIn: hdrY, WidthIn: usableW, HeightIn: 0.02,
          Value: '', FontFamily: 'Arial', FontSize: '9pt', FontWeight: 'Normal', FontStyle: 'Normal',
          Color: '#0F172A', BackgroundColor: 'Transparent', BorderStyle: 'Solid', TextAlign: 'Left', Hidden: false
        });
        hdrY += 0.05;
      }

      let curX = leftMargin;
      for (let i = 0; i < cols.length; i++) {
        const col = cols[i];
        const w = this.wizardAutoFitWidth
          ? Math.round((availForCols * (weights[i] / totalWeight)) * 100) / 100
          : Math.round(weights[i] * 1.1 * 100) / 100;
        const isNum = this.isNumericFieldName(col.field);

        if (this.wizardAddHeaderLabels) {
          pageHdr.Items.push({
            Name: mkId('ColHdr'), ObjectType: 'Text', SectionName: pageHdr.Name,
            LeftIn: curX, TopIn: hdrY, WidthIn: w, HeightIn: 0.22,
            Value: col.label,
            FontFamily: 'Arial', FontSize: '9pt', FontWeight: 'Bold', FontStyle: 'Normal',
            Color: '#0F172A', BackgroundColor: 'Transparent', BorderStyle: 'None',
            TextAlign: isNum ? 'Right' : 'Left', Hidden: false
          });
        }

        detailSec.Items.push({
          Name: mkId('ColVal'), ObjectType: 'Field', SectionName: detailSec.Name,
          LeftIn: curX, TopIn: 0.05, WidthIn: w, HeightIn: 0.22,
          Value: makeVal(col.field),
          FontFamily: 'Arial', FontSize: '9pt', FontWeight: 'Normal', FontStyle: 'Normal',
          Color: '#0F172A', BackgroundColor: 'Transparent', BorderStyle: 'None',
          TextAlign: isNum ? 'Right' : 'Left',
          FormatType: isNum ? 'Number' : 'General',
          DecimalPlaces: isNum ? 2 : 0,
          Hidden: false
        });

        // If this field is also in Totals, place its Sum() at the exact same X and Width in Report Footer!
        if (this.wizardTotalFields.includes(col.field)) {
          if (rptFooter.Items.length === 0) {
            if (this.wizardAddDividers) {
              rptFooter.Items.push({
                Name: mkId('TotLine'), ObjectType: 'Line', SectionName: rptFooter.Name,
                LeftIn: leftMargin, TopIn: 0.04, WidthIn: usableW, HeightIn: 0.02,
                Value: '', FontFamily: 'Arial', FontSize: '9pt', FontWeight: 'Normal', FontStyle: 'Normal',
                Color: '#0F172A', BackgroundColor: 'Transparent', BorderStyle: 'Solid', TextAlign: 'Left', Hidden: false
              });
            }
            rptFooter.Items.push({
              Name: mkId('TotLbl'), ObjectType: 'Text', SectionName: rptFooter.Name,
              LeftIn: leftMargin, TopIn: 0.1, WidthIn: 1.1, HeightIn: 0.22,
              Value: 'TOTAL :',
              FontFamily: 'Arial', FontSize: '9pt', FontWeight: 'Bold', FontStyle: 'Normal',
              Color: '#0F172A', BackgroundColor: 'Transparent', BorderStyle: 'None', TextAlign: 'Left', Hidden: false
            });
          }
          rptFooter.Items.push({
            Name: mkId('TotVal'), ObjectType: 'Formula', SectionName: rptFooter.Name,
            LeftIn: curX, TopIn: 0.1, WidthIn: w, HeightIn: 0.22,
            Value: isRpt ? `Sum({${col.field}})` : `=Sum(Fields!${col.field}.Value)`,
            FontFamily: 'Arial', FontSize: '9pt', FontWeight: 'Bold', FontStyle: 'Normal',
            Color: '#0F172A', BackgroundColor: 'Transparent', BorderStyle: 'None', TextAlign: 'Right', Hidden: false
          });
        }

        curX = Math.round((curX + w + gap) * 100) / 100;
      }

      if (this.wizardAddHeaderLabels) hdrY += 0.24;
      if (this.wizardAddDividers) {
        pageHdr.Items.push({
          Name: mkId('HdrBotLine'), ObjectType: 'Line', SectionName: pageHdr.Name,
          LeftIn: leftMargin, TopIn: hdrY, WidthIn: usableW, HeightIn: 0.02,
          Value: '', FontFamily: 'Arial', FontSize: '9pt', FontWeight: 'Normal', FontStyle: 'Normal',
          Color: '#0F172A', BackgroundColor: 'Transparent', BorderStyle: 'Solid', TextAlign: 'Left', Hidden: false
        });
        hdrY += 0.06;
      }
    }

    pageHdr.HeightIn = Math.max(0.35, Math.round((hdrY + 0.04) * 100) / 100);
    detailSec.HeightIn = 0.32;

    if (this.wizardIncludeSignature) {
      rptFooter.Items.push({
        Name: mkId('AuthSig'), ObjectType: 'Text', SectionName: rptFooter.Name,
        LeftIn: Math.round((leftMargin + usableW - 1.8) * 100) / 100, TopIn: 0.42, WidthIn: 1.8, HeightIn: 0.22,
        Value: 'Authorised Signatory',
        FontFamily: 'Arial', FontSize: '9pt', FontWeight: 'Bold', FontStyle: 'Normal',
        Color: '#334155', BackgroundColor: 'Transparent', BorderStyle: 'None', TextAlign: 'Right', Hidden: false
      });
      rptFooter.HeightIn = Math.max(0.7, rptFooter.HeightIn);
    }

    if (this.wizardIncludePageNumbers && pageFooter) {
      pageFooter.Items.push({
        Name: mkId('PgNum'), ObjectType: 'Formula', SectionName: pageFooter.Name,
        LeftIn: Math.round((leftMargin + usableW - 1.5) * 100) / 100, TopIn: 0.08, WidthIn: 1.5, HeightIn: 0.22,
        Value: isRpt ? 'Page N of M' : '="Page " & Globals!PageNumber & " of " & Globals!TotalPages',
        FontFamily: 'Arial', FontSize: '8pt', FontWeight: 'Normal', FontStyle: 'Italic',
        Color: '#475569', BackgroundColor: 'Transparent', BorderStyle: 'None', TextAlign: 'Right', Hidden: false
      });
    }

    d.Textboxes = d.Sections.flatMap(s => s.Items);
    this.showLayoutWizard = false;
    this.showToast(`Applied Smart Layout (${cols.length} aligned columns, ${gap}" gap)`);
  }

  autoAlignReport() {
    const d = this.doc();
    if (!d) return;
    this.pushUndoSnapshot();

    const maxPageW = d.PageSetup.Orientation === 'Landscape' ? 10.2 : 7.6;
    const leftMargin = 0.15;
    const gap = Math.max(0.03, Number(this.smartGapIn) || 0.08);
    let fixedCount = 0;

    // 1. Tidy horizontal overlaps & spacing per row inside every active section
    for (const sec of d.Sections) {
      if (sec.Suppressed) continue;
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
        // Fit to printable page width if overflowing
        const totalRight = cursorX - gap;
        if (totalRight > maxPageW) {
          const usable = maxPageW - leftMargin;
          const totalItemsW = row.reduce((s, x) => s + x.WidthIn, 0);
          const targetItemsW = Math.max(1, usable - gap * (row.length - 1));
          const ratio = targetItemsW / Math.max(0.1, totalItemsW);
          let x = leftMargin;
          for (const it of row) {
            it.LeftIn = Math.round(x * 100) / 100;
            it.WidthIn = Math.max(0.35, Math.round(it.WidthIn * ratio * 100) / 100);
            x += it.WidthIn + gap;
          }
          fixedCount += row.length;
        }
      }
    }

    // 2. Snap Page Header column labels to Details columns directly below them
    const detailSec = d.Sections.find(s => !s.Suppressed && (s.Kind === 'Detail' || s.Kind === 'Details'));
    const hdrSecs = d.Sections.filter(s => !s.Suppressed && (s.Kind === 'PageHeader' || s.Name.toLowerCase().includes('page header')));
    if (detailSec && hdrSecs.length > 0) {
      const detailCols = detailSec.Items.filter(i => i.ObjectType !== 'Line').sort((a, b) => a.LeftIn - b.LeftIn);
      const lastHdr = hdrSecs[hdrSecs.length - 1];
      const hdrLabels = lastHdr.Items.filter(i => i.ObjectType !== 'Line');
      for (const lbl of hdrLabels) {
        const lblCenter = lbl.LeftIn + lbl.WidthIn / 2;
        const match = detailCols.find(dc => Math.abs((dc.LeftIn + dc.WidthIn / 2) - lblCenter) <= 0.45);
        if (match) {
          lbl.LeftIn = match.LeftIn;
          lbl.WidthIn = match.WidthIn;
          fixedCount++;
        }
      }
    }

    this.showToast(`Auto-Aligned & Tidied report (${fixedCount} adjustments, ${gap}" gap)`);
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
