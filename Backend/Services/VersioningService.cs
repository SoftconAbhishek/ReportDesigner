using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Web.Script.Serialization;
using ReportDesignerAPI.Models;

namespace ReportDesignerAPI.Services
{
    public class StoreData
    {
        public List<ReportSummary> Reports { get; set; } = new List<ReportSummary>();
        public Dictionary<string, List<VersionEntry>> Versions { get; set; } = new Dictionary<string, List<VersionEntry>>();
        public List<AuditEntry> AuditLogs { get; set; } = new List<AuditEntry>();
    }

    public class VersioningService
    {
        private readonly string _serverReportsPath;
        private readonly string _storeDataPath;
        private readonly string _saveTargetPath;
        private readonly string _versionsDir;
        private readonly string _draftsDir;
        private readonly string _storeFile;
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        private readonly object _lock = new object();

        public VersioningService(string serverReportsPath, string storeDataPath, string saveTargetPath = null)
        {
            _serverReportsPath = serverReportsPath;
            _storeDataPath = storeDataPath;
            _saveTargetPath = string.IsNullOrWhiteSpace(saveTargetPath)
                ? Path.Combine(Path.GetDirectoryName(serverReportsPath) ?? serverReportsPath, "TestOutput")
                : saveTargetPath;
            _versionsDir = Path.Combine(storeDataPath, "Versions");
            _draftsDir = Path.Combine(storeDataPath, "Drafts");
            _storeFile = Path.Combine(storeDataPath, "store.json");

            Directory.CreateDirectory(_serverReportsPath);
            Directory.CreateDirectory(_storeDataPath);
            Directory.CreateDirectory(_saveTargetPath);
            Directory.CreateDirectory(_versionsDir);
            Directory.CreateDirectory(_draftsDir);

            EnsureSeeded();
        }

        public string GetSaveTargetFile(string fileName)
        {
            if (string.IsNullOrWhiteSpace(fileName)) return null;
            return Path.Combine(_saveTargetPath, Path.GetFileName(fileName));
        }

        private ReportSummary EnsureReportLocked(StoreData store, string code, ReportSummary catalogMeta)
        {
            var report = store.Reports.FirstOrDefault(r => string.Equals(r.ReportCode, code, StringComparison.OrdinalIgnoreCase));
            if (report != null) return report;
            if (catalogMeta == null) throw new FileNotFoundException("Report not found: " + code);

            report = new ReportSummary
            {
                ReportCode = catalogMeta.ReportCode,
                ReportName = catalogMeta.ReportName,
                ReportFormat = catalogMeta.ReportFormat,
                ModuleName = catalogMeta.ModuleName,
                FileName = Path.GetFileName(catalogMeta.FileName),
                FullPath = catalogMeta.FullPath,
                TtxName = catalogMeta.TtxName,
                CurrentVersion = 1,
                HasDraft = false,
                LastModifiedBy = "System Baseline",
                LastModifiedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm")
            };
            store.Reports.Add(report);

            if (!string.IsNullOrEmpty(catalogMeta.FullPath) && File.Exists(catalogMeta.FullPath))
            {
                if (string.Equals(catalogMeta.ReportFormat, "RPT", StringComparison.OrdinalIgnoreCase))
                {
                    var bytes = File.ReadAllBytes(catalogMeta.FullPath);
                    store.Versions[report.ReportCode] = new List<VersionEntry>
                    {
                        WriteCompressedBinaryVersion(report.ReportCode, 1, bytes, "Original Crystal .RPT Baseline (v1)", "System Baseline")
                    };
                }
                else
                {
                    var xml = File.ReadAllText(catalogMeta.FullPath, Encoding.UTF8);
                    store.Versions[report.ReportCode] = new List<VersionEntry>
                    {
                        WriteCompressedVersion(report.ReportCode, 1, xml, "Original ERP Baseline (v1)", "System Baseline")
                    };
                }
            }
            return report;
        }

        private void EnsureSeeded()
        {
            lock (_lock)
            {
                if (File.Exists(_storeFile))
                {
                    var existing = LoadStore();
                    if (!existing.Reports.Any(r => r.ReportCode == "DEBIT_CREDIT_RPT") && File.Exists(Path.Combine(_serverReportsPath, "DebitCreditNote.rpt")))
                    {
                        var rpt2 = new ReportSummary
                        {
                            ReportCode = "DEBIT_CREDIT_RPT",
                            ReportName = "Debit / Credit Note (Crystal .RPT)",
                            ReportFormat = "RPT",
                            ModuleName = "Accounts",
                            FileName = "DebitCreditNote.rpt",
                            CurrentVersion = 1,
                            HasDraft = false,
                            LastModifiedBy = "System Baseline",
                            LastModifiedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm")
                        };
                        existing.Reports.Add(rpt2);
                        var bytes2 = File.ReadAllBytes(Path.Combine(_serverReportsPath, "DebitCreditNote.rpt"));
                        existing.Versions["DEBIT_CREDIT_RPT"] = new List<VersionEntry>
                        {
                            WriteCompressedBinaryVersion("DEBIT_CREDIT_RPT", 1, bytes2, "Original Crystal .RPT Baseline (v1)", "System Baseline")
                        };
                        SaveStore(existing);
                    }
                    return;
                }

                var store = new StoreData();
                SeedRdl(store, "TAX_INV", "Tax Invoice (Standard)", "Sales", "TaxInvoice.rdl");
                SeedRdl(store, "SALES_REG", "Sales Register Summary", "Sales", "SalesRegister.rdl");

                // Seed CustomerLedger.rpt if present in ServerReports
                var rptPath = Path.Combine(_serverReportsPath, "CustomerLedger.rpt");
                var rptReport = new ReportSummary
                {
                    ReportCode = "CUST_LEDGER_RPT",
                    ReportName = "Customer Ledger (Crystal .RPT)",
                    ReportFormat = "RPT",
                    ModuleName = "Accounts",
                    FileName = "CustomerLedger.rpt",
                    CurrentVersion = 1,
                    HasDraft = false,
                    LastModifiedBy = "System Baseline",
                    LastModifiedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm")
                };
                store.Reports.Add(rptReport);
                if (File.Exists(rptPath))
                {
                    var rptBytes = File.ReadAllBytes(rptPath);
                    var v1Rpt = WriteCompressedBinaryVersion("CUST_LEDGER_RPT", 1, rptBytes, "Original Crystal .RPT Baseline (v1)", "System Baseline");
                    store.Versions["CUST_LEDGER_RPT"] = new List<VersionEntry> { v1Rpt };
                    store.AuditLogs.Add(new AuditEntry
                    {
                        ReportCode = "CUST_LEDGER_RPT",
                        ActionType = "BASELINE",
                        Details = "Initial .RPT baseline v1 imported from ServerReports",
                        PerformedBy = "System",
                        PerformedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")
                    });
                }

                SaveStore(store);
            }
        }

        private void SeedRdl(StoreData store, string code, string name, string module, string fileName)
        {
            var fullPath = Path.Combine(_serverReportsPath, fileName);
            if (!File.Exists(fullPath)) return;

            var xml = File.ReadAllText(fullPath, Encoding.UTF8);
            var report = new ReportSummary
            {
                ReportCode = code,
                ReportName = name,
                ReportFormat = "RDL",
                ModuleName = module,
                FileName = fileName,
                CurrentVersion = 1,
                HasDraft = false,
                LastModifiedBy = "System Baseline",
                LastModifiedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm")
            };
            store.Reports.Add(report);

            var v1 = WriteCompressedVersion(code, 1, xml, "Original ERP Baseline (v1)", "System Baseline");
            store.Versions[code] = new List<VersionEntry> { v1 };
            store.AuditLogs.Add(new AuditEntry
            {
                ReportCode = code,
                ActionType = "BASELINE",
                Details = "Initial baseline v1 imported from ServerReports",
                PerformedBy = "System",
                PerformedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")
            });
        }

        public List<ReportSummary> GetReports()
        {
            lock (_lock) return LoadStore().Reports;
        }

        public ReportSummary GetReport(string code)
        {
            lock (_lock) return LoadStore().Reports.FirstOrDefault(r => r.ReportCode == code);
        }

        public string GetReportXml(string code, string mode, ReportSummary catalogMeta = null)
        {
            lock (_lock)
            {
                var store = LoadStore();
                var report = store.Reports.FirstOrDefault(r => string.Equals(r.ReportCode, code, StringComparison.OrdinalIgnoreCase));
                if (report == null && catalogMeta != null)
                {
                    report = EnsureReportLocked(store, code, catalogMeta);
                    SaveStore(store);
                }
                if (report == null) throw new FileNotFoundException("Report not found: " + code);

                if (string.Equals(mode, "draft", StringComparison.OrdinalIgnoreCase) && report.HasDraft)
                {
                    var draftFile = Path.Combine(_draftsDir, report.ReportCode + ".rdl.gz");
                    if (File.Exists(draftFile)) return ReadCompressedText(draftFile);
                }

                var savedPath = GetSaveTargetFile(report.FileName);
                if (!string.IsNullOrEmpty(savedPath) && File.Exists(savedPath))
                    return File.ReadAllText(savedPath, Encoding.UTF8);

                if (!string.IsNullOrEmpty(catalogMeta?.FullPath) && File.Exists(catalogMeta.FullPath))
                    return File.ReadAllText(catalogMeta.FullPath, Encoding.UTF8);

                if (!string.IsNullOrEmpty(report.FullPath) && File.Exists(report.FullPath))
                    return File.ReadAllText(report.FullPath, Encoding.UTF8);

                var livePath = Path.Combine(_serverReportsPath, report.FileName);
                return File.ReadAllText(livePath, Encoding.UTF8);
            }
        }

        public void SaveDraft(string code, string xml, string user, ReportSummary catalogMeta = null)
        {
            lock (_lock)
            {
                var store = LoadStore();
                var report = EnsureReportLocked(store, code, catalogMeta);

                var draftFile = Path.Combine(_draftsDir, report.ReportCode + ".rdl.gz");
                WriteCompressedFile(draftFile, xml);

                report.HasDraft = true;
                report.LastModifiedBy = user;
                report.LastModifiedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm");

                store.AuditLogs.Insert(0, new AuditEntry
                {
                    ReportCode = report.ReportCode,
                    ActionType = "SAVE_DRAFT",
                    Details = "Saved draft changes (live report unaffected)",
                    PerformedBy = user,
                    PerformedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")
                });
                SaveStore(store);
            }
        }

        public VersionEntry Publish(string code, string xml, string changeNote, string user, ReportSummary catalogMeta = null)
        {
            lock (_lock)
            {
                var store = LoadStore();
                var report = EnsureReportLocked(store, code, catalogMeta);

                if (!store.Versions.ContainsKey(report.ReportCode)) store.Versions[report.ReportCode] = new List<VersionEntry>();
                var versions = store.Versions[report.ReportCode];

                var newHash = ComputeSha256(xml);
                var latest = versions.OrderByDescending(v => v.VersionNo).FirstOrDefault();
                if (latest != null && latest.ContentHash == newHash)
                {
                    var initialTarget = GetSaveTargetFile(report.FileName);
                    if (!string.IsNullOrEmpty(initialTarget) && !File.Exists(initialTarget))
                        File.WriteAllText(initialTarget, xml, Encoding.UTF8);
                    report.HasDraft = false;
                    SaveStore(store);
                    return latest;
                }

                int nextVer = (latest?.VersionNo ?? 0) + 1;
                var entry = WriteCompressedVersion(report.ReportCode, nextVer, xml, string.IsNullOrWhiteSpace(changeNote) ? $"Published v{nextVer}" : changeNote, user);
                versions.Insert(0, entry);

                // Write to configurable SaveTargetPath (e.g. TestOutput) without touching live ERP files
                var targetPath = GetSaveTargetFile(report.FileName) ?? Path.Combine(_serverReportsPath, report.FileName);
                var tmpPath = targetPath + ".tmp";
                File.WriteAllText(tmpPath, xml, Encoding.UTF8);
                if (File.Exists(targetPath)) File.Delete(targetPath);
                File.Move(tmpPath, targetPath);

                // Remove draft
                var draftFile = Path.Combine(_draftsDir, report.ReportCode + ".rdl.gz");
                if (File.Exists(draftFile)) File.Delete(draftFile);

                report.CurrentVersion = nextVer;
                report.HasDraft = false;
                report.LastModifiedBy = user;
                report.LastModifiedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm");

                store.AuditLogs.Insert(0, new AuditEntry
                {
                    ReportCode = report.ReportCode,
                    ActionType = "PUBLISH",
                    Details = $"Published v{nextVer} to {Path.GetFileName(_saveTargetPath)}: {entry.ChangeNote}",
                    PerformedBy = user,
                    PerformedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")
                });

                SaveStore(store);
                return entry;
            }
        }

        public VersionEntry Rollback(string code, int targetVersion, string user)
        {
            var xml = GetVersionXml(code, targetVersion);
            var entry = Publish(code, xml, $"Rolled back to v{targetVersion}", user);
            lock (_lock)
            {
                var store = LoadStore();
                store.AuditLogs.Insert(0, new AuditEntry
                {
                    ReportCode = code,
                    ActionType = "ROLLBACK",
                    Details = $"Restored v{targetVersion} as new live v{entry.VersionNo}",
                    PerformedBy = user,
                    PerformedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")
                });
                SaveStore(store);
            }
            return entry;
        }

        public List<VersionEntry> GetVersions(string code)
        {
            lock (_lock)
            {
                var store = LoadStore();
                return store.Versions.ContainsKey(code)
                    ? store.Versions[code].OrderByDescending(v => v.VersionNo).ToList()
                    : new List<VersionEntry>();
            }
        }

        public string GetVersionXml(string code, int versionNo)
        {
            var gzFile = Path.Combine(_versionsDir, $"{code}_v{versionNo}.rdl.gz");
            if (!File.Exists(gzFile)) throw new FileNotFoundException($"Version v{versionNo} not found for {code}");
            return ReadCompressedText(gzFile);
        }

        public List<string> GetDiffSummary(string code, int v1, int v2, RdlEngineService engine)
        {
            var m1 = engine.ParseRdl(GetVersionXml(code, v1), code, code, v1, false);
            var m2 = engine.ParseRdl(GetVersionXml(code, v2), code, code, v2, false);
            var diffs = new List<string>();

            if (m1.PageSetup.Orientation != m2.PageSetup.Orientation)
                diffs.Add($"Orientation: {m1.PageSetup.Orientation} -> {m2.PageSetup.Orientation}");
            if (m1.PageSetup.PageWidth != m2.PageSetup.PageWidth)
                diffs.Add($"PageWidth: {m1.PageSetup.PageWidth} -> {m2.PageSetup.PageWidth}");

            foreach (var t2 in m2.Textboxes)
            {
                var t1 = m1.Textboxes.FirstOrDefault(x => x.Name == t2.Name);
                if (t1 == null) continue;
                if (t1.Value != t2.Value) diffs.Add($"{t2.Name} Text: \"{t1.Value}\" -> \"{t2.Value}\"");
                if (t1.FontSize != t2.FontSize) diffs.Add($"{t2.Name} FontSize: {t1.FontSize} -> {t2.FontSize}");
                if (t1.FontWeight != t2.FontWeight) diffs.Add($"{t2.Name} Weight: {t1.FontWeight} -> {t2.FontWeight}");
                if (t1.Color != t2.Color) diffs.Add($"{t2.Name} Color: {t1.Color} -> {t2.Color}");
                if (t1.TextAlign != t2.TextAlign) diffs.Add($"{t2.Name} Align: {t1.TextAlign} -> {t2.TextAlign}");
                if (t1.Hidden != t2.Hidden) diffs.Add($"{t2.Name} Hidden: {t1.Hidden} -> {t2.Hidden}");
            }

            foreach (var c2 in m2.Columns)
            {
                var c1 = m1.Columns.FirstOrDefault(x => x.Index == c2.Index);
                if (c1 == null) continue;
                if (c1.HeaderText != c2.HeaderText) diffs.Add($"Col[{c2.Index}] Header: \"{c1.HeaderText}\" -> \"{c2.HeaderText}\"");
                if (c1.Hidden != c2.Hidden) diffs.Add($"Col[{c2.Index}] ({c2.HeaderText}) Visible: {!c1.Hidden} -> {!c2.Hidden}");
                if (c1.Width != c2.Width) diffs.Add($"Col[{c2.Index}] ({c2.HeaderText}) Width: {c1.Width} -> {c2.Width}");
            }

            if (diffs.Count == 0) diffs.Add("No visual differences detected.");
            return diffs;
        }

        public List<AuditEntry> GetAuditLog(string code)
        {
            lock (_lock)
            {
                var logs = LoadStore().AuditLogs;
                return string.IsNullOrEmpty(code) ? logs : logs.Where(l => l.ReportCode == code).ToList();
            }
        }

        public string GetReportPath(string code, ReportSummary catalogMeta = null)
        {
            lock (_lock)
            {
                var report = LoadStore().Reports.FirstOrDefault(r => string.Equals(r.ReportCode, code, StringComparison.OrdinalIgnoreCase))
                             ?? catalogMeta;
                if (report == null) throw new FileNotFoundException("Report not found: " + code);

                var savedPath = GetSaveTargetFile(report.FileName);
                if (!string.IsNullOrEmpty(savedPath) && File.Exists(savedPath)) return savedPath;
                if (!string.IsNullOrEmpty(catalogMeta?.FullPath) && File.Exists(catalogMeta.FullPath)) return catalogMeta.FullPath;
                if (!string.IsNullOrEmpty(report.FullPath) && File.Exists(report.FullPath)) return report.FullPath;
                return Path.Combine(_serverReportsPath, report.FileName);
            }
        }

        public VersionEntry PublishBinary(string code, byte[] bytes, string changeNote, string user, ReportSummary catalogMeta = null)
        {
            lock (_lock)
            {
                var store = LoadStore();
                var report = EnsureReportLocked(store, code, catalogMeta);

                if (!store.Versions.ContainsKey(report.ReportCode)) store.Versions[report.ReportCode] = new List<VersionEntry>();
                var versions = store.Versions[report.ReportCode];

                var latest = versions.OrderByDescending(v => v.VersionNo).FirstOrDefault();
                int nextVer = (latest?.VersionNo ?? 0) + 1;

                var entry = WriteCompressedBinaryVersion(report.ReportCode, nextVer, bytes, string.IsNullOrWhiteSpace(changeNote) ? $"Published v{nextVer}" : changeNote, user);
                versions.Insert(0, entry);

                var targetPath = GetSaveTargetFile(report.FileName) ?? Path.Combine(_serverReportsPath, report.FileName);
                var tmpPath = targetPath + ".tmp";
                File.WriteAllBytes(tmpPath, bytes);
                if (File.Exists(targetPath)) File.Delete(targetPath);
                File.Move(tmpPath, targetPath);

                report.CurrentVersion = nextVer;
                report.HasDraft = false;
                report.LastModifiedBy = user;
                report.LastModifiedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm");

                store.AuditLogs.Insert(0, new AuditEntry
                {
                    ReportCode = report.ReportCode,
                    ActionType = "PUBLISH",
                    Details = $"Published v{nextVer} to {Path.GetFileName(_saveTargetPath)}: {entry.ChangeNote}",
                    PerformedBy = user,
                    PerformedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")
                });

                SaveStore(store);
                return entry;
            }
        }

        public VersionEntry WriteCompressedBinaryVersion(string code, int versionNo, byte[] bytes, string note, string user)
        {
            var gzFile = Path.Combine(_versionsDir, $"{code}_v{versionNo}.bin.gz");
            using (var fs = File.Create(gzFile))
            using (var gz = new GZipStream(fs, CompressionLevel.Optimal))
            {
                gz.Write(bytes, 0, bytes.Length);
            }
            return new VersionEntry
            {
                VersionNo = versionNo,
                ContentHash = ComputeSha256Bytes(bytes),
                ChangeNote = note,
                CreatedBy = user,
                CreatedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"),
                OriginalBytes = bytes.Length,
                CompressedBytes = new FileInfo(gzFile).Length
            };
        }

        private string ComputeSha256Bytes(byte[] bytes)
        {
            using (var sha = SHA256.Create())
            {
                var hash = sha.ComputeHash(bytes);
                return BitConverter.ToString(hash).Replace("-", "").ToLowerInvariant();
            }
        }

        private VersionEntry WriteCompressedVersion(string code, int versionNo, string xml, string note, string user)
        {
            var gzFile = Path.Combine(_versionsDir, $"{code}_v{versionNo}.rdl.gz");
            long originalBytes = Encoding.UTF8.GetByteCount(xml);
            WriteCompressedFile(gzFile, xml);
            long compressedBytes = new FileInfo(gzFile).Length;

            return new VersionEntry
            {
                VersionNo = versionNo,
                ContentHash = ComputeSha256(xml),
                ChangeNote = note,
                CreatedBy = user,
                CreatedOn = DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss"),
                OriginalBytes = originalBytes,
                CompressedBytes = compressedBytes
            };
        }

        private void WriteCompressedFile(string path, string text)
        {
            var bytes = Encoding.UTF8.GetBytes(text);
            using (var fs = File.Create(path))
            using (var gz = new GZipStream(fs, CompressionLevel.Optimal))
            {
                gz.Write(bytes, 0, bytes.Length);
            }
        }

        private string ReadCompressedText(string path)
        {
            using (var fs = File.OpenRead(path))
            using (var gz = new GZipStream(fs, CompressionMode.Decompress))
            using (var sr = new StreamReader(gz, Encoding.UTF8))
            {
                return sr.ReadToEnd();
            }
        }

        private string ComputeSha256(string text)
        {
            using (var sha = SHA256.Create())
            {
                var hash = sha.ComputeHash(Encoding.UTF8.GetBytes(text));
                return BitConverter.ToString(hash).Replace("-", "").ToLowerInvariant();
            }
        }

        private StoreData LoadStore() => _json.Deserialize<StoreData>(File.ReadAllText(_storeFile, Encoding.UTF8));
        private void SaveStore(StoreData store) => File.WriteAllText(_storeFile, _json.Serialize(store), Encoding.UTF8);
    }
}
