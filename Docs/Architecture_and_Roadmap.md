# Technical Architecture & Implementation Roadmap
**Task 5 – Crystal Reports / RDL Report Designer Tool**  
**Team:** Yadnyesh More & Abhishek Santosh Singh | **Projects:** eSBNX / eSRNX

---

## 1. High-Level Architecture

```mermaid
flowchart LR
    User["Authorized ERP User (Browser)"] -->|"JWT Auth + Role Check"| UI["Angular Browser Designer + AI Copilot"]
    UI -->|"Open / Edit / Preview / Publish / Rollback"| API[".NET 4.6.1 Web API (ReportDesignerController)"]
    API -->|"RDL XML Parse & Update"| RDL["RdlEngineService + LocalReport PDF"]
    API -->|"Phase 2: .RPT Edits"| RAS["SAP RAS SDK (ReportClientDocument)"]
    API -->|"Natural Language -> JSON Commands"| AI["AI Copilot (Offline Parser / Gemini API)"]
    API -->|"GZip Snapshots (v1, v2, v3...) + Audit"| SQL[("SQL Server: ReportMaster / ReportVersions")]
    API -->|"Atomic Overwrite (1 Active File)"| FTP["Central ServerReports / Customer FTP"]
    ERP["Windows & Web ERP (ReportViewer.aspx)"] -->|"Reads Active File (Unchanged)"| FTP
```

---

## 2. Key Architectural Decisions
1. **Zero FTP / Folder Bloat:** Only **1 active file** (`Invoice.rdl`) ever exists in `ServerReports\` / Customer FTP. All historical versions (`v1`, `v2`, `v3`...) are **GZip-compressed** in SQL Server (~12 KB per RDL version) with a SHA-256 deduplication check.
2. **Draft vs. Publish Safety:** Users test edits in **Draft** mode + **Print Health Check** (detecting page-width overflow) + **Live PDF Preview** before clicking **Publish**.
3. **1-Click Rollback:** Even days or weeks later, an admin can preview any historical version and restore it in 1 click—never deleting history.
4. **Zero Impact on Existing Printing:** `ReportViewer.aspx` continues loading reports from the exact same path (`webapi\reports\...`), so all existing ERP print/export flows work without modification.

---

## 3. Phased Implementation Roadmap (eSBNX / eSRNX)

* **Phase 1 (Hackathon POC — Completed):**
  * Central SQL schema (`Users`, `ReportMaster`, `ReportVersions`, `ReportAuditLog`).
  * `.NET 4.6.1` Web API: `Open`, `Preview PDF` (`LocalReport`), `Print Health Check`, `Save Draft`, `Publish`, `Diff`, `1-Click Rollback`, and `AI Copilot`.
  * Angular Browser Designer UI with role-based access (`Admin` / `Designer` / `Viewer`).
* **Phase 2 (Production Integration for RDL — Weeks 1–2):**
  * Drop `ReportDesignerController` into `ERPBusinessSolution\trunk\webapi` and the Angular module into `ERPBusinessSolutionUI\trunk`.
  * Wire existing JWT auth + screen permissions and `FtpReportStorage` for multi-tenant customer FTP folders.
* **Phase 3 (Crystal `.rpt` Support — Weeks 3–4):**
  * Enable `CrystalDecisions.ReportAppServer.ClientDoc` (`ReportClientDocument`) on `.NET 4.6.1` for server-side `.rpt` text, font, color, and suppress edits + PDF preview.
  * Store `.rpt` snapshots in the same `ReportVersions` (`VARBINARY(MAX)`) table.
* **Phase 4 (Long-Term Unification — Ongoing):**
  * Provide an **Automated RDL Maker** for new reports and gradually migrate high-change `.rpt` reports to `.rdl`.
