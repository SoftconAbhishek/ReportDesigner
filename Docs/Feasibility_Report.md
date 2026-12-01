# Technology Feasibility Report & Solution Comparison
**Task 5 – Crystal Reports / RDL Report Designer Tool**  
**Team:** Yadnyesh More & Abhishek Santosh Singh | **Projects:** eSBNX / eSRNX

---

## 1. Current ERP Landscape (Verified from Repository)
* **Backend (`ERPBusinessSolution\trunk\webapi`):** ASP.NET Web API + Web Forms (`ReportViewer.aspx`), `.NET Framework 4.6.1`.
* **Frontend (`ERPBusinessSolutionUI\trunk`):** Angular 9 with DevExtreme, PrimeNG, and `ngx-ssrs-reportviewer`.
* **Database:** Microsoft SQL Server (`devsoft` / `devsoftreporting`).
* **Report Inventory:** **614 `.rdl`**, **3 `.rdlc`**, and **264 `.rpt`** files stored in `webapi\reports\` (loaded by file path via `LocalReport` and `CrystalDecisions` `13.0.4000.0`).
* **Authentication:** JWT Bearer tokens with ERP user/screen permissions (`userid`, `compid`, `screenid`).

---

## 2. Format Feasibility: `.rdl` vs. `.rpt`

| Dimension | RDL / RDLC (617 Reports) | Crystal Reports `.rpt` (264 Reports) |
| :--- | :--- | :--- |
| **Underlying Format** | Open XML (Microsoft RDL schema) | Proprietary binary format (SAP) |
| **Browser Editing** | **Full native support** via XML parse/update in `.NET` + Angular UI | No native open-source browser designer exists |
| **Automated AI Edits** | **High** — AI outputs structured JSON commands applied safely to XML | **Medium** — Same AI JSON commands mapped to **SAP RAS SDK (`ReportClientDocument`)** |
| **Preview Engine** | `Microsoft.Reporting.WebForms.LocalReport` (already in `webapi`) | `CrystalDecisions.CrystalReports.Engine` / RAS Export to PDF |
| **2-Day POC Status** | **Implemented & Working End-to-End** | **Validated Architecture & Phase 2 Approach** |

---

## 3. Solution Comparison Matrix

| Criteria | Custom Browser RDL Editor + AI Copilot *(Recommended)* | Bold Reports / Syncfusion | Stimulsoft Reports.Web | DevExpress Web Designer | SAP Crystal RAS SDK (for `.rpt`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **License Cost** | **$0 (Zero vendor lock-in)** | Commercial (Per-server/dev) | Commercial | Commercial (Expensive) | Included with CR VS Runtime (`13.0.4000.0`) |
| **`.NET 4.6.1` + Angular Fit** | **100% Native** | Requires specific SDK versions | Requires Stimulsoft `.mrt` conversion | Best on newer .NET / DevExtreme | **Already referenced in `webapi`** |
| **RDL / RDLC Support** | **Native** (keeps existing `LocalReport` printing intact) | Native RDL | Uses `.mrt` (requires conversion) | Uses `.repx` (requires conversion) | N/A (`.rpt` only) |
| **AI Chat Copilot** | **Built-in** (Offline parser + Gemini API) | Not included | Not included | Not included | **Can reuse same AI UI** |
| **Central Versioning & Rollback** | **Built-in** (SQL GZip snapshots + Diff) | Custom build required | Custom build required | Custom build required | **Uses same SQL Versioning table** |
| **Effort to Production** | Low–Medium (incremental per feature) | Fast UI, high license review | Medium (migration effort) | Medium (migration effort) | Medium (for `.rpt` object edits) |

---

## 4. Recommendation
Adopt a **2-track centralized strategy**:
1. **Track 1 (Immediate — `.rdl`/`.rdlc`):** Deploy our **Custom Browser RDL Designer + AI Copilot** directly inside `ERPBusinessSolutionUI` & `webapi`. Zero license cost, preserves `ReportViewer.aspx` printing untouched, and covers **70% of all ERP reports (617 files)** immediately.
2. **Track 2 (Phase 2 — `.rpt`):** Use **SAP RAS SDK (`ReportClientDocument`)** on the `.NET 4.6.1` server behind the **same Angular UI & SQL Versioning** for quick `.rpt` layout/style/visibility edits, while gradually migrating legacy `.rpt` reports to `.rdl`.
