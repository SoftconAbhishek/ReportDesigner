# Softcon Development Hackathon 2026 — Task 5 Documentation
## Crystal Reports (`.rpt`) & RDL (`.rdl`) Browser Report Designer Tool

**Team:** Team 5 — Crystal Reports / RDL Report Designer Tool  
**Team Members:** Yadnyesh More & Abhishek Santosh Singh  
**Projects / Scope:** eSBNX / eSRNX  
**Reporting To:** Ramnath Sir  
**Submission Date:** 1 December 2026  

---

## 1. Executive Summary & Problem Statement

### Previous Workflow (Before)
Users previously had to download `.rpt` or `.rdl` report files from the ERP/server, open them in local desktop tools (Crystal Reports Designer or Report Builder / Visual Studio), manually edit layouts on individual PCs, save locally, and re-upload files back to the ERP server. This created PC dependencies, lacked centralized version control or audit trails, and risked breaking live printing.

### Implemented Solution (Built From Scratch)
We built a **centralized, browser-accessible Report Designer POC** from scratch for both **Crystal Reports (`.rpt`)** and **Microsoft RDL (`.rdl`)** reports:
- **Zero-download browser editing:** Authorised users log in, browse the central report catalog, open `.rpt` or `.rdl` reports in a WYSIWYG banded designer, edit layouts/fields/formulas/sections, preview live PDFs, and publish directly to the central repository.
- **Safety-first publishing:** Draft mode, **Print Health Check** (page-width overflow detection), **Live PDF Preview**, **SHA-256 deduplicated GZip versioning**, **Version Diff**, **1-Click Rollback**, and **Audit Logging**.
- **Built-in AI Copilot:** Natural-language report editing via Gemini API (`gemini-2.5-flash`) with an offline rule-based parser fallback.
- **Zero impact on existing ERP printing:** Continues writing a single active report file per report while keeping historical versions compressed separately.

---

## 2. Technology Stack & Architecture

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | Angular `^21.1.0` (`Frontend/src/app/`) | Standalone SPA with WYSIWYG banded canvas, property inspector, experts, PDF preview, version history, audit log, and AI Copilot |
| **Backend API** | `.NET Framework 4.6.1` (`x86` 32-bit `HttpListener` REST API on `http://localhost:5055/`) | Native compatibility with SAP Crystal Reports RAS SDK (`13.0.4000.0`) and `Microsoft.Reporting.WebForms.LocalReport` |
| **RDL Engine** | `RdlEngineService.cs` | XML parse/update, Print Health Check, and PDF rendering via `LocalReport` |
| **RPT Engine** | `RptEngineService.cs` | Live `.rpt` inspection, modification, and PDF export via `CrystalDecisions.CrystalReports.Engine` & `ReportClientDocument` (RAS SDK) |
| **Versioning & Audit** | `VersioningService.cs` | Drafts (`App_Data/Drafts/`), GZip snapshots (`App_Data/Versions/*.gz`), SHA-256 deduplication, Diff, 1-Click Rollback, Audit (`App_Data/store.json`) |
| **Catalog** | `CatalogService.cs` | Featured demos + live SQL `Rep_Custom` / `Rep_CustomTrn` (Gardotnet) indexing + `.rpt`/`.ttx`/`.rdl` file discovery + missing/orphan file warnings |
| **AI Copilot** | `AiCopilotService.cs` | Natural-language to `RdlDocumentModel` JSON edits (`gemini-2.5-flash` + offline smart command parser fallback) |
| **Database Schema** | `Database/01_CreateDatabaseAndTables.sql`, `Database/02_VersionAuditPermissionTables.sql` | SQL Server tables: `Users`, `ReportMaster`, `ReportVersions`, `ReportAuditLog`, `ReportDesigner_Permissions`, `ReportDesigner_Versions`, `ReportDesigner_AuditLog` |

---

## 3. What Has Been Completed vs. Pending Work

### 3.1 Completed Features (Working End-to-End in POC)

1. **Authentication & Role-Based Access Control (POC)**
   - `/api/auth/login` with `Admin` (`admin`), `Designer` (`designer`), and `Viewer` (`viewer`) roles (`CanEdit`, `CanPublish` enforcement).
2. **Central Report Catalog Hub (`/api/reports`)**
   - Pinned primary demos: `DEBIT_CREDIT_RPT` (`DebitCreditNote.rpt`) and `ACCOUNTS_LEDGER_RDL` (`AccountsLedgerReport.rdl`).
   - Integration with Gardotnet SQL (`Rep_Custom` + `Rep_CustomTrn`) when configured, plus local `.rpt`/`.rdl`/`.ttx` indexing and hub diagnostics (`MissingRptCount`, `BlankFileCount`, `OrphanFileCount`).
3. **Browser WYSIWYG Banded Report Designer**
   - Banded section canvas (`Report Header`, `Page Header`, `Group Header`, `Details`, `Group Footer`, `Page Footer`, `Report Footer`) with zoom, rulers, snap-to-grid, drag-and-drop positioning, and resizing.
   - **Toolbox Objects:** Text, Field, Formula, Line, Picture, Chart, CrossTab, and Subreport.
   - **Property Inspector:** Font family/size/weight/style/underline, foreground/background colors, borders, alignment, number/currency/date formatting, `CanGrow`, `SuppressIfDuplicated`, `SuppressIfZero`, `LockPosition`, `VisibilityExpression`.
4. **Crystal Reports (`.rpt`) & RDL (`.rdl`) Engines**
   - **`.rdl`:** Full XML read/write, table column editing, page setup/margins/orientation, Print Health Check, and `LocalReport` PDF preview.
   - **`.rpt`:** Live `.rpt` parsing and saving via SAP RAS SDK (`ReportClientDocument`), section height/suppression/page-break/color updates, text/field/formula/line object edits, Record/Group Selection Formulas, Formula Fields, Groups, Sorts, Parameters, Running Totals, `.ttx` schema verification (`/api/reports/verify-ttx`), and live PDF export/preview.
5. **Draft, Publish, Versioning, Diff, Rollback & Audit**
   - `Save Draft` (`/api/reports/draft`) without affecting the live report.
   - `Publish` (`/api/reports/publish`) with mandatory change note, atomic active-file update, and GZip snapshot (`v1`, `v2`, `v3`...).
   - `Version History` (`/api/reports/versions`), `Version PDF Preview` (`/api/reports/version-preview`), `Version Diff` (`/api/reports/diff`), `1-Click Rollback` (`/api/reports/rollback`), and `Audit Log` (`/api/reports/audit`).
   - `Export File` (`/api/reports/export-file`) and `Live Print PDF` (`/api/reports/live-pdf`).
6. **AI Copilot (`/api/reports/ai-chat`)**
   - Natural-language editing panel powered by Gemini (`gemini-2.5-flash`) with automatic fallback to an offline rule-based command parser.

### 3.2 Pending Work (Remaining for Production Rollout)

| Pending Item | Current POC State | Target Production Implementation | Est. Target |
| :--- | :--- | :--- | :--- |
| **ERP JWT Authentication** | Hardcoded POC users (`admin`, `designer`, `viewer`) + `X-User-Role` header | Integrate existing `ERPBusinessSolution` JWT Bearer validation (`userid`, `compid`, `screenid`) | Week 1 |
| **SQL Server Persistence** | Metadata & audit stored in `App_Data/store.json` + `.gz` files on disk | Persist versions (`VARBINARY(MAX)`), permissions, and audit logs in SQL tables from `Database/01_*.sql` & `02_*.sql` | Week 1 |
| **Multi-Tenant FTP Storage** | Reads/writes local `ServerReports/` & `TestOutput/` folders | Implement `FtpReportStorage` provider for customer-specific FTP folders | Week 2 |
| **Advanced `.rpt` Object Creation** | Text, Field, Formula, and Line edits work on `.rpt`; Chart/CrossTab/Subreport/Picture models exist in UI | Complete RAS SDK server-side creation/modification for Charts, CrossTabs, Subreports, and embedded Pictures in `.rpt` | Week 3 |
| **Live Data Preview Binding** | PDF preview renders report structure/sample data | Bind live SQL stored-procedure / dataset parameters during preview | Week 3 |
| **Automated Test Suite & IIS Hosting** | Self-hosted `HttpListener` + manual end-to-end verification | Host Web API in IIS (32-bit App Pool for Crystal RAS) and add automated unit/API/E2E tests | Week 4 |

---

## 4. Application Screenshots

All screenshots below were captured from the live running application (`http://localhost:4200/` + `http://localhost:5055/`).

1. **Login Screen (Role-Based Access)**  
   ![Login Screen](screenshots/01_login.png)
2. **Central Report Catalog Hub (RPT & RDL Inventory + Warnings)**  
   ![Report Catalog Hub](screenshots/02_catalog_hub.png)
3. **Crystal `.rpt` Visual Designer Canvas & Property Inspector**  
   ![RPT Designer Canvas](screenshots/03_rpt_designer.png)
4. **Live PDF Preview (`DebitCreditNote.rpt`)**  
   ![Live PDF Preview](screenshots/04_rpt_pdf_preview.png)
5. **Version History, Diff, Rollback & AI Copilot**  
   ![Version History and AI Copilot](screenshots/05_version_history_ai.png)
6. **RDL Visual Designer Canvas (`AccountsLedgerReport.rdl`)**  
   ![RDL Designer Canvas](screenshots/06_rdl_designer.png)

---

## 5. Final Team Submission Format (Hackathon Section 4)

| Particulars | Team Submission |
| :--- | :--- |
| **Team Name / Task** | Team 5 — Task 5: Crystal Reports / RDL Report Designer Tool |
| **Project / Module** | eSBNX / eSRNX (`ReportDesignerPOC`) |
| **Team Members** | Yadnyesh More, Abhishek Santosh Singh |
| **Assigned Objective** | Build a centralized browser-accessible solution allowing authorised ERP users to open, edit, preview, version, and save `.rpt` and `.rdl` reports without local desktop tools or manual download/upload. |
| **Work Completed** | Full-stack POC: `.NET 4.6.1` (32-bit) REST API (`RdlEngineService`, `RptEngineService` using SAP RAS SDK, `CatalogService`, `VersioningService`, `AiCopilotService`), Angular 21 WYSIWYG banded designer UI, SQL schema scripts, Live PDF preview, Print Health Check, GZip versioning, Diff, 1-Click Rollback, Audit log, and TTX field verification. |
| **Final Output / Achievement** | Working browser-based `.rpt` and `.rdl` editor with central saving, live PDF preview, version rollback, and AI Copilot — supporting both formats end-to-end. |
| **Git Branch / Commit Reference** | `c:\SVNData\ReportDesignerPOC` (POC workspace; ready for SVN/Git trunk integration) |
| **Testing Status** | Manual end-to-end validation completed on `DebitCreditNote.rpt` and `AccountsLedgerReport.rdl` (open, edit, health check, PDF preview, draft, publish, version preview, rollback). Automated test suite pending. |
| **Issues Faced** | 1. Crystal Reports RAS SDK requires 32-bit (`x86`) process execution.<br>2. `.rpt` binary structure cannot be edited directly in browser JS.<br>3. Mapping Crystal twips (`1440 twips/inch`), sections, and formulas cleanly to a unified JSON model. |
| **Issues Resolved** | 1. Compiled `ReportDesignerAPI` as `x86` `.NET 4.6.1` hosting SAP `ReportClientDocument`.<br>2. Built unified `RdlDocumentModel` DTO bridging `.rdl` XML and `.rpt` RAS objects.<br>3. Added Print Health Check and Draft/Publish workflow to prevent broken live reports. |
| **Pending Work** | ERP JWT auth integration, SQL Server persistence (replacing `store.json`), multi-tenant FTP storage, `.rpt` RAS creation for Charts/CrossTabs/Subreports, live data parameter binding, and IIS deployment. |
| **Estimated Completion Date for Pending Work** | Phased 4-week production rollout (Weeks 1–4 post-hackathon) |
| **Final Status** | **Partially Completed (Working POC Completed for Both RDL & RPT; Production ERP Integration Pending)** |

### Mandatory Submission Checklist
- [x] Working application, implementation, or POC (`Backend/` + `Frontend/`)
- [x] Source code changes (`Backend/`, `Frontend/`, `Database/`)
- [x] Live application screenshots (`Docs/screenshots/01_login.png` – `06_rdl_designer.png`)
- [x] Technical documentation (`Docs/Task5_Hackathon_Documentation.md`, `Docs/Feasibility_Report.md`, `Docs/Architecture_and_Roadmap.md`)
- [x] Issues faced and resolutions (documented above)
- [x] Pending work with estimated completion dates (documented above)
- [ ] Final demonstration to seniors (Ramnath Sir)

---

## 6. Individual AI Usage & Reflection Report (Hackathon Section 7)

### Reflection 1 – Which AI Agent / Tools Did You Use?
- **AI Tools Used:** Antigravity AI coding assistant (Gemini) and Gemini API (`gemini-2.5-flash` integrated into the application's AI Copilot).
- **Tasks Used For:**
  - Researching `.NET Framework 4.6.1` compatibility with SAP Crystal Reports RAS SDK (`ReportClientDocument`) and `Microsoft.Reporting.WebForms.LocalReport`.
  - Designing the unified `RdlDocumentModel` schema bridging `.rdl` XML and `.rpt` binary structures.
  - Generating boilerplate for the Angular WYSIWYG banded canvas, property inspector, and REST API endpoints.
  - Debugging 32-bit (`x86`) Crystal runtime loading errors and twip-to-inch coordinate conversions.
- **Why Selected & Most Useful Tool:** Antigravity with workspace context was most useful because it could read existing ERP files, inspect `App_Data` error logs (`cr85_error.txt`, `startup_error.txt`), and iterate directly on both C# backend and Angular frontend code.

### Reflection 2 – How Was Your Experience?
- **Completed Tasks Faster?** Yes — building a full-stack `.rdl` + `.rpt` designer, versioning engine, and UI from scratch within a 2-day hackathon would not have been possible without AI-assisted scaffolding and debugging.
- **Understanding Unfamiliar Technologies:** Helped quickly understand SAP RAS SDK (`ReportAppServer.ClientDoc` / `ReportDefModel`), twip coordinate math, and RDL XML namespaces.
- **Resolving Technical Errors:** Very effective at diagnosing `x86` vs `AnyCPU` Crystal assembly loading failures and CORS/HTTP listener issues.
- **Accuracy & Limitations:** Generated output was ~80–85% accurate on first pass; Crystal Reports proprietary COM/RAS APIs occasionally required manual verification against installed `13.0.4000.0` assemblies and live `.rpt` test files (`DebitCreditNote.rpt`).
- **Regular Development Usage:** Yes — especially for scaffolding, refactoring, documentation, and exploring unfamiliar SDKs, always paired with manual testing.

### Reflection 3 – Do's and Don'ts of Using AI
**Do:**
- Provide clear, specific technical constraints (e.g., `.NET Framework 4.6.1`, `x86`, `CrystalDecisions 13.0.4000.0`).
- Break large features (Catalog → Designer Canvas → RPT RAS Engine → Versioning → AI Copilot) into small, testable increments.
- Validate every AI-generated `.rpt`/`.rdl` edit by opening the exported file and rendering a real PDF preview.
- Keep database credentials, API keys (`GEMINI_API_KEY`), and customer data out of prompts and source control.

**Don't:**
- Do not blindly copy AI-generated Crystal SDK calls without compiling and testing against the actual `.rpt` binary.
- Do not assume AI knows proprietary ERP table schemas (`Rep_Custom`, `Rep_CustomTrn`) without providing the exact column names.
- Do not skip code review or overwrite existing working ERP print paths (`ReportViewer.aspx`).

### Reflection 4 – Learning About Better Prompts
- **Key Takeaway:** Vague prompts produce generic prototypes that don't fit our ERP stack; prompts with exact framework versions, file paths, data models, and acceptance criteria produce production-aligned code.
- **Weak Prompt Example:** *"Create a browser Crystal Report editor."*
- **Better Prompt Example:** *"Using `.NET Framework 4.6.1` (`x86`) and `CrystalDecisions.ReportAppServer.ClientDoc`, parse `DebitCreditNote.rpt` sections and text/field objects into `RdlDocumentModel` (converting twips at 1440/inch), allow updating font, color, text, and section suppression from Angular, save back to `.rpt` via `ReportClientDocument`, and return a live PDF preview without modifying existing `ReportViewer.aspx`."*

### Reflection 5 – Your Key Learnings
- **New Technology Learned:** SAP Crystal Reports RAS SDK (`ReportClientDocument`), `.rdl` XML manipulation + `LocalReport` rendering, GZip + SHA-256 snapshot versioning, and integrating Gemini API as an in-app Copilot.
- **Problem Solved Using AI:** Eliminated the dependency on local desktop Crystal/RDL designers by building a unified browser editor + central versioning + live PDF preview POC in 2 days.
- **What We Would Do Differently Next Time:** Set up automated API/UI regression tests and SQL persistence earlier rather than starting with `store.json`.
- **Applying to Regular ERP Development:** Use AI for feasibility spikes, boilerplate CRUD/API generation, legacy `.rpt` inspection, and structured documentation while enforcing strict human review and testing.
- **Suggestions for Next Hackathon:** Provide a pre-configured test SQL database and Chrome remote-debugging / Playwright environment from Hour 1.

---

### Individual Reflection Submission Template — Member 1

| Particulars | Participant Response |
| :--- | :--- |
| **Developer Name** | Yadnyesh More |
| **Team Name** | Team 5 – Crystal Reports / RDL Report Designer Tool |
| **AI Agent Used** | Antigravity AI Assistant (Gemini) + Gemini API (`gemini-2.5-flash`) |
| **Task Assigned** | Task 5: Crystal Reports / RDL Report Designer Tool (eSBNX / eSRNX) |
| **My Experience** | AI significantly accelerated backend architecture, `.rpt` RAS SDK / `.rdl` XML engine implementation, versioning/rollback logic, and debugging `x86` runtime issues. Manual testing with real `.rpt` and `.rdl` files was essential to validate every edit. |
| **Do's and Don'ts** | **Do:** Specify `.NET 4.6.1 x86` constraints, test PDF outputs after every change, protect keys/data. **Don't:** Copy SDK code without compiling/testing, or hardcode customer credentials. |
| **My Learning About Better Prompts** | Providing exact schema, file paths, and expected JSON/API contracts yields far better code than high-level feature requests. |
| **My Key Technical Learnings** | SAP RAS SDK (`ReportClientDocument`), twips-to-inches conversion, RDL XML + `LocalReport` PDF rendering, GZip + SHA-256 versioning, and AI Copilot JSON command design. |
| **How I Will Apply These Learnings in Future Development** | Integrate AI-assisted prototyping and structured prompt engineering into daily ERP feature development, paired with automated tests and strict code reviews. |

### Individual Reflection Submission Template — Member 2

| Particulars | Participant Response |
| :--- | :--- |
| **Developer Name** | Abhishek Santosh Singh |
| **Team Name** | Team 5 – Crystal Reports / RDL Report Designer Tool |
| **AI Agent Used** | Antigravity AI Assistant (Gemini) + Gemini API (`gemini-2.5-flash`) |
| **Task Assigned** | Task 5: Crystal Reports / RDL Report Designer Tool (eSBNX / eSRNX) |
| **My Experience** | AI helped build the Angular WYSIWYG banded report canvas, property inspector, experts (Section, Group, Sort, Parameter, Formula, TTX verification), and catalog UI much faster than manual coding, while requiring careful UI/UX verification. |
| **Do's and Don'ts** | **Do:** Break UI components into focused steps, share exact TypeScript interfaces (`RdlDocumentModel`), and verify in browser. **Don't:** Accept UI/CSS changes blindly without testing responsiveness and interactions. |
| **My Learning About Better Prompts** | Sharing exact TypeScript models and API endpoint contracts prevents mismatched DTOs between Angular and `.NET`. |
| **My Key Technical Learnings** | Angular standalone architecture, drag-and-drop banded report canvas design, Crystal Report section/formula/TTX concepts, and end-to-end API integration. |
| **How I Will Apply These Learnings in Future Development** | Use AI to speed up UI scaffolding, DTO alignment, and documentation in `eSBNX`/`eSRNX` while maintaining clean component structure and thorough testing. |
