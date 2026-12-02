using System;
using System.Collections.Generic;
using System.Configuration;
using System.Data.SqlClient;
using System.IO;
using System.Linq;
using System.Xml.Linq;
using ReportDesignerAPI.Models;

namespace ReportDesignerAPI.Services
{
    public class CatalogService
    {
        private readonly string _serverReportsPath;
        private readonly string _rptBaseFolder;
        private readonly string _rdlBaseFolder;
        private readonly string _smartBusinessConfig;
        private readonly string _storageMode;
        private readonly string _saveTargetPath;

        private Dictionary<string, string> _rptFileIndex;
        private Dictionary<string, string> _ttxFileIndex;

        public CatalogService()
        {
            _serverReportsPath = ConfigurationManager.AppSettings["ServerReportsPath"] ?? @"C:\SVNData\ReportDesignerPOC\ServerReports";
            _rptBaseFolder = ConfigurationManager.AppSettings["RptBaseFolder"] ?? @"C:\Binaries";
            _rdlBaseFolder = ConfigurationManager.AppSettings["RdlBaseFolder"] ?? @"\\shiv\C\SVNData\ERPBusinessSolution\trunk\webapi\reports";
            _smartBusinessConfig = ConfigurationManager.AppSettings["SmartBusinessConfigPath"] ?? @"C:\SVNData\SmartBusiness\trunk\SmartBusiness\app.config";
            _storageMode = ConfigurationManager.AppSettings["StorageMode"] ?? "Local";
            _saveTargetPath = ConfigurationManager.AppSettings["SaveTargetPath"] ?? @"C:\SVNData\ReportDesignerPOC\TestOutput";
        }

        public ReportCatalogResponse BuildCatalog(VersioningService versioning)
        {
            EnsureFileIndexes();
            var resp = new ReportCatalogResponse
            {
                Warnings = new HubWarnings
                {
                    StorageMode = _storageMode,
                    SaveTargetPath = _saveTargetPath
                }
            };

            var existingMeta = versioning.GetReports().ToDictionary(r => r.ReportCode, StringComparer.OrdinalIgnoreCase);

            // 1. Featured Demo Reports pinned at the top
            resp.Reports.Add(new ReportSummary
            {
                ReportCode = "DEBIT_CREDIT_RPT",
                ReportName = "Debit / Credit Note (Primary RPT Demo)",
                ReportFormat = "RPT",
                ModuleName = "Accounts",
                FileName = "DebitCreditNote.rpt",
                FullPath = Path.Combine(_serverReportsPath, "DebitCreditNote.rpt"),
                IsFeaturedDemo = true,
                CurrentVersion = existingMeta.ContainsKey("DEBIT_CREDIT_RPT") ? existingMeta["DEBIT_CREDIT_RPT"].CurrentVersion : 1,
                LastModifiedBy = existingMeta.ContainsKey("DEBIT_CREDIT_RPT") ? existingMeta["DEBIT_CREDIT_RPT"].LastModifiedBy : "Baseline",
                LastModifiedOn = existingMeta.ContainsKey("DEBIT_CREDIT_RPT") ? existingMeta["DEBIT_CREDIT_RPT"].LastModifiedOn : ""
            });

            resp.Reports.Add(new ReportSummary
            {
                ReportCode = "ACCOUNTS_LEDGER_RDL",
                ReportName = "Accounts Ledger Report (Primary RDL Demo)",
                ReportFormat = "RDL",
                ModuleName = "Accounts",
                FileName = "AccountsLedgerReport.rdl",
                FullPath = Path.Combine(_serverReportsPath, "AccountsLedgerReport.rdl"),
                IsFeaturedDemo = true,
                CurrentVersion = existingMeta.ContainsKey("ACCOUNTS_LEDGER_RDL") ? existingMeta["ACCOUNTS_LEDGER_RDL"].CurrentVersion : 1,
                LastModifiedBy = existingMeta.ContainsKey("ACCOUNTS_LEDGER_RDL") ? existingMeta["ACCOUNTS_LEDGER_RDL"].LastModifiedBy : "Baseline",
                LastModifiedOn = existingMeta.ContainsKey("ACCOUNTS_LEDGER_RDL") ? existingMeta["ACCOUNTS_LEDGER_RDL"].LastModifiedOn : ""
            });

            // 2. Load RPT catalog from Rep_Custom + Rep_CustomTrn (Gardotnet)
            var dbFileNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            try
            {
                var connStr = ReadGardotnetConnString();
                if (!string.IsNullOrEmpty(connStr))
                {
                    using (var cn = new SqlConnection(connStr))
                    {
                        cn.Open();
                        var sql = @"
SELECT rc.Rep_No, ISNULL(rc.Rep_Desc,'') AS Rep_Desc, ISNULL(rc.Rep_TtxName,'') AS Rep_TtxName,
       ISNULL(rc.Rep_PathName,'') AS Rep_PathName,
       rct.Rct_No, ISNULL(rct.Rct_Desc,'') AS Rct_Desc, ISNULL(rct.Rct_FileName,'') AS Rct_FileName,
       ISNULL(rct.Rct_ReportType, 0) AS Rct_ReportType
FROM Rep_CustomTrn rct
INNER JOIN Rep_Custom rc ON rc.Rep_No = rct.Rct_RepNo
WHERE ISNULL(rct.Rct_Inactive, '') <> 'Y'
ORDER BY rc.Rep_Desc, rct.Rct_Order, rct.Rct_No;";
                        using (var cmd = new SqlCommand(sql, cn))
                        using (var rdr = cmd.ExecuteReader())
                        {
                            while (rdr.Read())
                            {
                                long repNo = Convert.ToInt64(rdr["Rep_No"]);
                                long rctNo = Convert.ToInt64(rdr["Rct_No"]);
                                string repDesc = rdr["Rep_Desc"].ToString().Trim();
                                string rctDesc = rdr["Rct_Desc"].ToString().Trim();
                                string fileName = rdr["Rct_FileName"].ToString().Trim();
                                string ttxName = rdr["Rep_TtxName"].ToString().Trim();
                                string pathName = rdr["Rep_PathName"].ToString().Trim();
                                int repType = Convert.ToInt32(rdr["Rct_ReportType"]);

                                bool isBlank = string.IsNullOrWhiteSpace(fileName);
                                string resolvedPath = null;
                                if (!isBlank)
                                {
                                    dbFileNames.Add(fileName);
                                    var candidate = Path.Combine(_rptBaseFolder, pathName, fileName);
                                    if (File.Exists(candidate)) resolvedPath = candidate;
                                    else if (_rptFileIndex.TryGetValue(fileName, out var found)) resolvedPath = found;
                                }

                                bool isMissing = isBlank || string.IsNullOrEmpty(resolvedPath);
                                if (isBlank) resp.Warnings.BlankFileCount++;
                                else if (isMissing) resp.Warnings.MissingRptCount++;

                                var code = $"RPT_{rctNo}";
                                resp.Reports.Add(new ReportSummary
                                {
                                    ReportCode = code,
                                    ReportName = string.IsNullOrEmpty(rctDesc) ? repDesc : $"{repDesc} — {rctDesc}",
                                    ReportFormat = "RPT",
                                    ModuleName = repDesc,
                                    FileName = isBlank ? "(Blank Filename)" : fileName,
                                    FullPath = resolvedPath ?? "",
                                    TtxName = ttxName,
                                    RctNo = rctNo,
                                    RepNo = repNo,
                                    RctReportType = repType,
                                    IsBlankFileName = isBlank,
                                    IsMissingFile = isMissing,
                                    CurrentVersion = existingMeta.ContainsKey(code) ? existingMeta[code].CurrentVersion : 1,
                                    LastModifiedBy = existingMeta.ContainsKey(code) ? existingMeta[code].LastModifiedBy : "Rep_CustomTrn",
                                    LastModifiedOn = existingMeta.ContainsKey(code) ? existingMeta[code].LastModifiedOn : ""
                                });
                            }
                        }
                    }

                    // Count orphan .rpt files on disk with no Rep_CustomTrn row
                    resp.Warnings.OrphanFileCount = _rptFileIndex.Keys.Count(k => !dbFileNames.Contains(k));
                }
            }
            catch
            {
                // If Gardotnet is unreachable, keep local POC reports working cleanly
            }

            // 3. Load RDL files from webapi\reports\ (since devsoft has no central RDL registry)
            if (Directory.Exists(_rdlBaseFolder))
            {
                foreach (var f in Directory.GetFiles(_rdlBaseFolder, "*.rdl", SearchOption.AllDirectories).OrderBy(x => Path.GetFileName(x)))
                {
                    var name = Path.GetFileName(f);
                    if (string.Equals(name, "AccountsLedgerReport.rdl", StringComparison.OrdinalIgnoreCase)) continue;
                    var code = "RDL_" + Path.GetFileNameWithoutExtension(name);
                    resp.Reports.Add(new ReportSummary
                    {
                        ReportCode = code,
                        ReportName = Path.GetFileNameWithoutExtension(name),
                        ReportFormat = "RDL",
                        ModuleName = "Web ERP",
                        FileName = name,
                        FullPath = f,
                        CurrentVersion = existingMeta.ContainsKey(code) ? existingMeta[code].CurrentVersion : 1,
                        LastModifiedBy = existingMeta.ContainsKey(code) ? existingMeta[code].LastModifiedBy : "webapi\\reports",
                        LastModifiedOn = existingMeta.ContainsKey(code) ? existingMeta[code].LastModifiedOn : ""
                    });
                }
            }

            return resp;
        }

        public List<TtxFieldModel> ParseTtxFields(string ttxName, List<string> usedFieldNames)
        {
            if (string.IsNullOrWhiteSpace(ttxName)) return new List<TtxFieldModel>();
            var path = ResolveTtxPath(ttxName);
            if (string.IsNullOrEmpty(path) || !File.Exists(path)) return new List<TtxFieldModel>();
            return ParseTtxContent(File.ReadAllText(path), usedFieldNames);
        }

        private string ResolveTtxPath(string ttxName)
        {
            if (string.IsNullOrWhiteSpace(ttxName)) return null;
            EnsureFileIndexes();
            var direct = Path.Combine(_rptBaseFolder, "Reports", "Reports", ttxName);
            if (File.Exists(direct)) return direct;
            return _ttxFileIndex.TryGetValue(ttxName, out var p) ? p : null;
        }

        public List<TtxFieldModel> ParseTtxContent(string content, IEnumerable<string> usedFieldNames)
        {
            var list = new List<TtxFieldModel>();
            if (string.IsNullOrWhiteSpace(content)) return list;
            var used = new HashSet<string>(usedFieldNames ?? Enumerable.Empty<string>(), StringComparer.OrdinalIgnoreCase);
            foreach (var rawLine in content.Split(new[] { "\r\n", "\n" }, StringSplitOptions.None))
            {
                if (string.IsNullOrWhiteSpace(rawLine)) continue;
                var parts = rawLine.Split('\t');
                if (parts.Length < 2) continue;
                var name = parts[0].Trim();
                var dtype = parts[1].Trim();
                var len = parts.Length >= 3 ? parts[2].Trim() : "";
                if (string.IsNullOrEmpty(name)) continue;
                list.Add(new TtxFieldModel
                {
                    Name = name,
                    DataType = dtype,
                    Length = len,
                    IsUsedInReport = used.Contains(name)
                });
            }
            return list;
        }

        public VerifyTtxResponse VerifyTtx(VerifyTtxRequest req, ReportSummary meta)
        {
            var ttxName = !string.IsNullOrWhiteSpace(req?.TtxName) ? req.TtxName : (meta?.TtxName ?? "Local.ttx");
            string content = req?.TtxContent;
            if (string.IsNullOrWhiteSpace(content) && !string.IsNullOrWhiteSpace(ttxName))
            {
                var path = ResolveTtxPath(ttxName);
                if (!string.IsNullOrEmpty(path) && File.Exists(path))
                    content = File.ReadAllText(path);
            }

            if (string.IsNullOrWhiteSpace(content))
            {
                return new VerifyTtxResponse
                {
                    IsUpToDate = false,
                    TtxName = ttxName,
                    Message = "No .TTX schema found on server. Select a local .TTX file from your computer to verify."
                };
            }

            var used = req?.UsedFields ?? new List<string>();
            var parsed = ParseTtxContent(content, used);
            var currentByName = (req?.CurrentFields ?? new List<TtxFieldModel>())
                .Where(f => !string.IsNullOrWhiteSpace(f.Name))
                .GroupBy(f => f.Name, StringComparer.OrdinalIgnoreCase)
                .ToDictionary(g => g.Key, g => g.First(), StringComparer.OrdinalIgnoreCase);

            var parsedNames = new HashSet<string>(parsed.Select(p => p.Name), StringComparer.OrdinalIgnoreCase);
            var added = new List<TtxFieldModel>();
            var changed = new List<string>();

            foreach (var pf in parsed)
            {
                if (!currentByName.TryGetValue(pf.Name, out var cf))
                {
                    added.Add(pf);
                }
                else
                {
                    var oldType = (cf.DataType ?? "").Trim();
                    var newType = (pf.DataType ?? "").Trim();
                    if (!string.IsNullOrEmpty(oldType) && !string.IsNullOrEmpty(newType) &&
                        !string.Equals(oldType, newType, StringComparison.OrdinalIgnoreCase))
                    {
                        changed.Add($"{pf.Name} ({oldType} → {newType})");
                    }
                }
            }

            var removedUsed = used
                .Where(u => !string.IsNullOrWhiteSpace(u) && !u.StartsWith("@") && !u.StartsWith("#") && !u.StartsWith("?") && !parsedNames.Contains(u))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();

            bool upToDate = added.Count == 0 && changed.Count == 0 && removedUsed.Count == 0;
            return new VerifyTtxResponse
            {
                IsUpToDate = upToDate,
                TtxName = ttxName,
                Message = upToDate
                    ? "The database is up to date."
                    : $"The database file '{ttxName}' has changed: {added.Count} added, {changed.Count} type changed, {removedUsed.Count} missing from report.",
                ParsedFields = parsed,
                AddedFields = added,
                ChangedFields = changed,
                RemovedUsedFields = removedUsed
            };
        }

        private void EnsureFileIndexes()
        {
            if (_rptFileIndex != null && _ttxFileIndex != null) return;
            _rptFileIndex = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            _ttxFileIndex = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);

            if (!Directory.Exists(_rptBaseFolder)) return;
            foreach (var f in Directory.GetFiles(_rptBaseFolder, "*.rpt", SearchOption.AllDirectories))
            {
                var name = Path.GetFileName(f);
                if (!_rptFileIndex.ContainsKey(name)) _rptFileIndex[name] = f;
            }
            foreach (var f in Directory.GetFiles(_rptBaseFolder, "*.ttx", SearchOption.AllDirectories))
            {
                var name = Path.GetFileName(f);
                if (!_ttxFileIndex.ContainsKey(name)) _ttxFileIndex[name] = f;
            }
        }

        private string ReadGardotnetConnString()
        {
            if (!File.Exists(_smartBusinessConfig)) return null;
            var doc = XDocument.Load(_smartBusinessConfig);
            var cs = doc.Descendants("connectionStrings").Descendants("add")
                .Select(x => x.Attribute("connectionString")?.Value)
                .FirstOrDefault(v => !string.IsNullOrEmpty(v) && (v.Contains("PLANET") || v.Contains("Gardotnet")));
            if (!string.IsNullOrEmpty(cs)) return cs;

            return doc.Descendants("appSettings").Descendants("add")
                .Select(x => x.Attribute("value")?.Value)
                .FirstOrDefault(v => !string.IsNullOrEmpty(v) && (v.Contains("PLANET") || v.Contains("Gardotnet")));
        }
    }
}
