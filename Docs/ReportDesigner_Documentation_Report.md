# Softcon Development Hackathon 2026 — Task 5 Documentation
## Crystal Reports (`.rpt`) & RDL (`.rdl`) Browser Report Designer Tool

**Team:** Team 5 — Crystal Reports / RDL Report Designer Tool  
**Team Members:** Abhishek Santosh Singh & Yadnyesh More  
**Projects / Scope:** eSBNX / eSRNX  
**Reporting To:** Ramnath Sir  
**Submission Date:** 2 December 2026  

---

## 1. Problem & Implemented Solution

### Previous Way (Before)
Users requesting even small report changes (title, font size, hidden column, page orientation) had to wait for a developer to download the `.rpt` or `.rdl` file, edit it on a local PC with desktop software, and re-upload it by FTP—overwriting the old file with no backup and risking broken prints across all companies.

### What We Built
We built a **browser-based Report Designer** from scratch—focused primarily on **Crystal Reports (`.rpt`)** with a basic **`.rdl`** baseline—and integrated its first phase into the live **eSBNX** ERP:
- **Edit in the Browser (No Desktop Tools):** Authorised users open reports directly in the browser, edit layouts, fields, fonts, colors, and formulas, and save centrally without manual download/upload.
- **Simple, Fast Design Tools:** Includes **Smart Report Layout Wizard**, **Auto-Align**, **1-Click Color Themes**, **Field Explorer**, and **Crystal Experts** to speed up layout design.
- **Safe Preview & Backup:** Users check **Preview PDF** and **Print Health Check** (warns if a report is too wide) before saving, while every save keeps a backup copy for **1-Click Restore**. Existing ERP printing remains unchanged.
- **Company-Wise ERP Integration (`eSBNX` Phase 1):** Integrated into the ERP **Report Design** tab and **Company-wise Report Assignment** screen so each company can view and manage its own reports in safe `DRY-RUN` trial mode without affecting other companies.

---

## 2. Completed Work vs. Pending Work

### 2.1 What Has Been Completed
1. **Browser Crystal `.rpt` Designer & `.rdl` Baseline:**
   - **Visual Banded Canvas & Undo/Redo:** `Report Header`, `Page Header`, `Group Header`, `Details`, `Group Footer`, `Page Footer`, and `Report Footer` with zoom, rulers, drag/resize, and **Undo / Redo (`Ctrl+Z` / `Ctrl+Y`)**.
   - **Smart Layout Wizard:** Mirrors report sections 1:1, lets users drag/reorder fields, set width weights (`Narrow`, `Normal`, `Wide`), toggle `Suppress Section` / `Keep Lines`, pick presets (`Invoice`, `Ledger`, `Register`), **Import Section from Existing Report**, set column gaps, and **Auto-Fit Page Width**.
   - **Auto-Align & 1-Click Themes:** Pairs headers with detail columns, snaps footer totals, stretches divider lines, and applies color themes (`Navy`, `Emerald`, `Classic`, `Amber`). *(Known limitation: currently expands column widths to `max(header, detail)` with a `0.58in` minimum without shrinking to fit page width, which can push rightmost columns like `Tax` past the visible canvas on wide tables.)*
   - **Property Inspector, Field Explorer & Crystal Experts:** Edit text, fonts, colors, borders, alignment, number/date formatting, `CanGrow`, suppression/visibility formulas, Section/Group/Sort Experts, Parameters, Running Totals, Formula Builder, and `.ttx` field verification.
   - **Preview, Backup & Restore:** Live PDF Preview, Print Health Check, Save Draft, Publish with backup history, Version Diff, and 1-Click Restore.
   - **`.rdl` Baseline:** Basic open and PDF preview only (full RDL designing was not worked on extensively in this POC).
2. **`eSBNX` Phase 1 ERP Integration & Safety Validation:**
   - **ERP Report Design & Custom Report Screens:** Added a **Design** button on every report row and a **Company-wise Assignment** button at the top.
   - **Company-wise Report Assignment:** Displays `62,688` report entries across `148` companies, filterable by **Company ID**, report name, type, and status, and lets admins assign a report to selected companies only.
   - **Safe `DRY-RUN` Mode & Isolation:** Saves go to a separate safe folder during trial mode; company isolation and folder-path security were verified so one company's save never touches another company's file.
   - **Real ERP Report Testing (`329` Files):** Opened and re-saved all `329` real `.rpt` files without changes and compared them; fixed `9` real-world issues (previously `43` files were getting damaged) so all `329` remain intact.

### 2.2 What Is Still Pending

| Pending Item | Current State | What Needs to Be Done |
| :--- | :--- | :--- |
| **eSBNX Company-Wise Publishing & Live Testing** | Phase 1 lists reports by Company ID in `DRY-RUN` mode | Complete live publishing/saving per Company ID and test with real multi-company user logins & non-trial saves |
| **Full RDL Designing Process** | Basic open/preview baseline only | Build full RDL designer (Tablix, datasets, expressions, parameters, grouping) |
| **Printer Settings** | Basic orientation & margins only | Add Printer Settings dialog (printer selection, paper tray, duplex, custom paper size, collate) |
| **Verify Database (Live Schema)** | Offline `.ttx` file check only | Connect live SQL / stored-procedure schema verification and field remapping |
| **Crystal 13 `DataSet` Support** | Uses legacy `.ttx` definitions | Support ADO.NET `DataSet` / `XSD` (required for Crystal Reports 13) |
| **Missing Crystal Desktop Features** | Text, Field, Formula & Line edits work on `.rpt` | Add inline Subreports, Charts, Cross-Tabs, Pictures/OLE, Set Datasource Location, and Report Alerts |
| **Auto-Align Page-Width Fit** | Expands columns without shrinking to page width | Scale columns proportionally to fit page width so right-edge fields (e.g. `Tax`) stay visible |
| **AI Copilot** | Not implemented yet | Add natural-language editing and value/formula explainability |

---

## 3. Future Enhancements (High-Impact & Optional Ideas)

### High-Impact Planned Enhancements
1. **AI Assistant for Reports (Explainability + RDL/RPT Designing):**
   - **"Why is this value coming?"**: Click any field or total and ask AI why a value appears — AI traces the bound field, formula, running total, and suppression rules to explain it.
   - **RDL vs. RPT AI Capability:** Since `.rdl` is open XML, AI can design and modify full RDL layouts reliably. Since `.rpt` is binary, AI cannot edit `.rpt` bytes directly, but can send structured JSON commands to our `.NET 4.6.1` SAP RAS SDK backend for supported edits (text, fonts, colors, suppression, formulas).
2. **Crystal Reports 13 `DataSet` Verification & Live Verify Database:**
   - *Verified:* Crystal 8.5 used `.ttx`, whereas **Crystal Reports 13** deprecates `.ttx` in modern ADO.NET pipelines and uses **`DataSet` / `DataTable` (`SetDataSource(DataSet)`)** or `XSD`/OLE DB. Supporting `DataSet` + live **Verify Database** will modernize schema checks.
3. **Full RDL Designing:** Complete the RDL designer for the 600+ `.rdl` ERP reports so both `.rpt` and `.rdl` are edited in one place.

### Optional Future Productivity Ideas *(Not Planned Yet)*
- **Side-by-Side Live Data Preview** while editing so users see real output immediately.
- **Format Painter & Smart Snap Alignment Guides** for faster, pixel-accurate styling.
- **Reusable Company Header/Footer Presets** and **Automated `.rpt`-to-`.rdl` Migration Assistant**.

---

## 4. Application Screenshots

### A. Browser Report Designer Tool
1. **Central Report Catalog Hub**  
   ![Report Catalog Hub](screenshots/02_catalog_hub.png)
2. **Crystal `.rpt` Visual Designer Canvas & Property Inspector**  
   ![RPT Designer Canvas](screenshots/03_rpt_designer.png)
3. **Smart Report Layout Wizard (Presets, Section Import & Auto-Fit)**  
   ![Smart Report Layout Wizard](screenshots/07_smart_layout_wizard.png)
4. **Live PDF Preview**  
   ![Live PDF Preview](screenshots/04_rpt_pdf_preview.png)
5. **Version History & 1-Click Restore**  
   ![Version History](screenshots/05_version_history_ai.png)

### B. `eSBNX` Phase 1 ERP Integration
6. **ERP Report Design Tab (`Design` & `Company-wise Assignment` Buttons)**  
   ![ERP Report Design Tab](screenshots/erp/dba6250dd867117566f98ed585f3be2349a56ce0.png)
7. **Company-wise Report Assignment (`62,688` Entries Across `148` Companies)**  
   ![Company-wise Assignment](screenshots/erp/d37896eae9ba8422af6a12dcecc7e1bef18d7ca0.png)
8. **Report Designer Opened Inside `eSBNX` (`Moving Product Wise.rpt`)**  
   ![Designer Inside eSBNX](screenshots/erp/f62f775c605e75beddfcddf502553ffb1ffb5fe3.png)

---

## 5. Final Team Submission Format (Hackathon Section 4)

| Particulars | Team Submission |
| :--- | :--- |
| **Team Name / Task** | Team 5 — Task 5: Crystal Reports / RDL Report Designer Tool |
| **Project / Module** | eSBNX / eSRNX (`ReportDesignerPOC` + `eSBNX` Phase 1) |
| **Team Members** | Abhishek Santosh Singh, Yadnyesh More |
| **Assigned Objective** | Allow authorised ERP users to open, edit, preview, version, and save `.rpt` and `.rdl` reports in the browser without local desktop tools or manual upload/download. |
| **Work Completed** | Browser `.rpt` designer (Smart Layout Wizard, Auto-Align, Themes, Crystal Experts, Live PDF Preview, Print Health Check, Backup/Restore, `.rdl` baseline) + `eSBNX` Phase 1 integration (ERP Report Design tab, Company-wise Assignment across 148 companies, `DRY-RUN` mode, 329 real `.rpt` files validated). |
| **Final Output / Achievement** | Working browser `.rpt` designer POC connected to `eSBNX` Phase 1 company-wise report listing, with safe preview and backup/restore. |
| **Git Branch / Commit Reference** | `c:\SVNData\ReportDesignerPOC` + `eSBNX` Phase 1 integration |
| **Testing Status** | Validated on `DebitCreditNote.rpt` (edit, wizard, preview, backup/restore) and 329 real ERP `.rpt` files. Live multi-company user login testing, non-trial save, and automated tests pending. |
| **Issues Faced** | 1. Crystal RAS SDK requires 32-bit (`x86`) `.NET 4.6.1`.<br>2. 43 of 329 real `.rpt` files initially had issues until 9 edge cases were fixed.<br>3. Crystal 13 deprecates `.ttx` in favor of `DataSet`.<br>4. Auto-Align expands wide tables past the right edge without page-width scaling. |
| **Issues Resolved** | 1. Hosted SAP `ReportClientDocument` in 32-bit `.NET 4.6.1` API.<br>2. Fixed all 9 `.rpt` parsing/saving edge cases across all 329 real reports.<br>3. Added `DRY-RUN` trial mode and company-level file isolation. |
| **Pending Work** | eSBNX company-wise publishing (WIP) & live multi-company login testing, Full RDL designing, Printer Settings, live Verify Database, Crystal 13 `DataSet` support, missing Crystal objects (Charts, Cross-Tabs, Subreports, Pictures), Auto-Align page-width fit, and AI Copilot. |
| **Final Status** | **Partially Completed (Core `.rpt` Designer POC & `eSBNX` Phase 1 Company Listing Completed; Publishing WIP, Full RDL & Advanced Features Pending)** |

### Mandatory Submission Checklist
- [x] Working application / POC & `eSBNX` Phase 1 integration
- [x] Source code changes (`ReportDesignerPOC` + `eSBNX`)
- [x] Live application & ERP integration screenshots (`Docs/screenshots/`)
- [x] Technical documentation (`ReportDesigner_Documentation_Report.md`, `.docx`, `.pdf`)
- [x] Issues faced, resolutions & pending work documented
- [ ] Final demonstration to seniors (Ramnath Sir)

---

## 6. Individual AI Usage & Reflection Report (Hackathon Section 7)

### Summary of Team AI Reflections (Reflections 1–5)
- **AI Tools Used:** **Antigravity AI** (used for building the browser `.rpt` designer, Smart Layout Wizard, Auto-Align, Crystal Experts, and `.NET 4.6.1` RAS SDK backend) and **Claude Code** (used inside VS Code for understanding the existing `eSBNX` ERP, integrating the ERP Report Design & Company-wise Assignment screens, and testing 329 real `.rpt` files).
- **Experience:** AI significantly sped up understanding legacy ERP code, scaffolding UI/API features, and fixing `x86` Crystal runtime and `.rpt` edge cases. First-pass AI output was ~80–85% accurate and always required testing against real `.rpt` binaries.
- **Do's and Don'ts:** **Do** break tasks into small steps, specify exact framework/SDK constraints (`.NET 4.6.1 x86`, Crystal `13.0.4000.0`), test on real reports, and protect customer data/keys. **Don't** copy code blindly, trust "done" without PDF/file verification, or share passwords/customer data.
- **Better Prompts:** Providing exact schemas, file paths, constraints (what must not change), and exact error messages produces far better results than short, vague prompts.
- **Key Learnings:** Gained practical knowledge of SAP RAS SDK (`ReportClientDocument`), Crystal 13 `DataSet` vs. `.ttx`, RDL XML, safe `DRY-RUN` + backup workflows, and multi-company ERP isolation.

### Individual Reflection — Abhishek Santosh Singh

| Particulars | Participant Response |
| :--- | :--- |
| **Developer Name** | Abhishek Santosh Singh |
| **Team Name** | Team 5 – Crystal Reports / RDL Report Designer Tool |
| **AI Agent Used** | Antigravity AI Assistant |
| **Task Assigned** | Task 5: Browser Crystal Reports / RDL Report Designer Tool |
| **My Experience** | AI helped build the browser `.rpt` designer, Smart Layout Wizard, Auto-Align, Crystal Experts, and `.NET 4.6.1` RAS SDK backend much faster than coding from scratch. However, AI sometimes made wrong assumptions (like using a newer web version instead of our ERP's Angular 9/12, over-claiming RDL/AI progress, or Auto-Align widening columns and pushing `Tax` off-page). Constant testing on real `.rpt` files and reviewing every output was essential. |
| **Do's and Don'ts** | **Do:** Specify exact project versions upfront, test every change on real `.rpt` PDFs, share screenshots of UI issues, and review generated code/docs line by line. **Don't:** Give short vague prompts expecting AI to guess your ERP setup, trust "done" without testing edge cases, or let AI add unrequested features. |
| **My Learning About Better Prompts** | Early on, giving brief prompts caused AI to assume things I didn't intend (wrong framework version, bloated docs, or missing real edge cases). Once I provided exact constraints, real screenshots (such as `Tax` disappearing after Auto-Align), and clear boundaries of what is actually done vs. pending, the results became much more accurate. |
| **My Key Technical Learnings** | How `.rpt` files work internally with SAP RAS SDK (`ReportClientDocument` 32-bit), why Crystal 13 requires `DataSet` instead of legacy `.ttx`, how Smart Layout Wizard and Auto-Align coordinate math behave, and how `.rdl` XML differs from binary `.rpt`. |
| **How I Will Apply These Learnings in Future Development** | Use AI as a fast pair-programmer for prototyping and debugging in `eSBNX`/`eSRNX`, while locking down exact stack constraints upfront, testing on real ERP reports, and keeping human control over architecture and validation. |

### Individual Reflection — Yadnyesh More

| Particulars | Participant Response |
| :--- | :--- |
| **Developer Name** | Yadnyesh More |
| **Team Name** | Team 5 – Crystal Reports / RDL Report Designer Tool |
| **AI Agent Used** | Claude Code (AI assistant inside Visual Studio Code) |
| **Task Assigned** | Report Designer ERP Integration (`eSBNX` Phase 1): let customers change, preview, back up, and restore ERP report layouts from the ERP screen without a developer. |
| **My Experience** | AI helped us move the designer into the live ERP in 2 days. It was very good at explaining existing ERP code and fixing errors. Its first version was not fully correct; testing on all 329 real `.rpt` reports found 9 problems, which were then fixed. |
| **Do's and Don'ts** | **Do:** Give clear instructions, small steps, test on real data, and protect customer data. **Don't:** Copy code blindly, trust "done" without testing, or share passwords and customer data. |
| **My Learning About Better Prompts** | Say what you want, what must not change, and what result you expect. Paste exact errors. Ask for small changes and for test results as proof. |
| **My Key Technical Learnings** | How report files work inside, PDF preview on the server, keeping backups of every change, and keeping each company's report data separate (`Company-wise Assignment` & `DRY-RUN` mode). |
| **How I Will Apply These Learnings in Future Development** | Use AI to understand and test before changing shared ERP code, keep a safe trial mode (`DRY-RUN`) for risky changes, and always review AI work with the team. |
