using System;
using System.Collections.Generic;
using System.Configuration;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Web.Script.Serialization;
using ReportDesignerAPI.Models;
using ReportDesignerAPI.Services;

namespace ReportDesignerAPI
{
    class Program
    {
        private static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
        private static RdlEngineService _rdlEngine;
        private static RptEngineService _rptEngine;
        private static CatalogService _catalog;
        private static VersioningService _versioning;
        private static AiCopilotService _aiCopilot;

        private static readonly Dictionary<string, UserSession> Users = new Dictionary<string, UserSession>(StringComparer.OrdinalIgnoreCase)
        {
            { "admin", new UserSession { Username = "admin", FullName = "Yadnyesh More (Admin)", Role = "Admin", Token = "tok-admin" } },
            { "designer", new UserSession { Username = "designer", FullName = "Abhishek Singh (Designer)", Role = "Designer", Token = "tok-designer" } },
            { "viewer", new UserSession { Username = "viewer", FullName = "ERP Standard User (Viewer)", Role = "Viewer", Token = "tok-viewer" } }
        };

        public static void StartServerBackground()
        {
            var t = new System.Threading.Thread(() => Main(new string[0])) { IsBackground = true };
            t.Start();
        }

        static void Main(string[] args)
        {
            File.WriteAllText(@"C:\SVNData\ReportDesignerPOC\App_Data\trace.txt", "Main started\r\n");
            try
            {
                var port = ConfigurationManager.AppSettings["ApiPort"] ?? "5055";
                var reportsPath = ConfigurationManager.AppSettings["ServerReportsPath"] ?? @"C:\SVNData\ReportDesignerPOC\ServerReports";
                var storePath = ConfigurationManager.AppSettings["StoreDataPath"] ?? @"C:\SVNData\ReportDesignerPOC\App_Data";
                var saveTargetPath = ConfigurationManager.AppSettings["SaveTargetPath"] ?? @"C:\SVNData\ReportDesignerPOC\TestOutput";

                File.AppendAllText(@"C:\SVNData\ReportDesignerPOC\App_Data\trace.txt", "Creating RdlEngineService\r\n");
                _rdlEngine = new RdlEngineService();
                _rptEngine = new RptEngineService();
                _catalog = new CatalogService();
                File.AppendAllText(@"C:\SVNData\ReportDesignerPOC\App_Data\trace.txt", "Creating VersioningService\r\n");
                _versioning = new VersioningService(reportsPath, storePath, saveTargetPath);
                File.AppendAllText(@"C:\SVNData\ReportDesignerPOC\App_Data\trace.txt", "Creating AiCopilotService\r\n");
                _aiCopilot = new AiCopilotService();

                var prefix = $"http://localhost:{port}/";
                var listener = new HttpListener();
                listener.Prefixes.Add(prefix);
                listener.Start();
                File.AppendAllText(@"C:\SVNData\ReportDesignerPOC\App_Data\trace.txt", $"Listening on {prefix}\r\n");

                Console.WriteLine($"ReportDesignerAPI (.NET 4.6.1) listening on {prefix}");
                Console.WriteLine($"Central ServerReports: {reportsPath}");
                Console.WriteLine("Press Ctrl+C to stop.");
                Console.Out.Flush();

                while (true)
                {
                    var ctx = listener.GetContext();
                    System.Threading.ThreadPool.QueueUserWorkItem(_ => HandleRequest(ctx));
                }
            }
            catch (Exception ex)
            {
                File.WriteAllText(@"C:\SVNData\ReportDesignerPOC\App_Data\startup_error.txt", ex.ToString());
                Console.Error.WriteLine(ex.ToString());
                Environment.Exit(1);
            }
        }

        private static void HandleRequest(HttpListenerContext ctx)
        {
            var req = ctx.Request;
            var res = ctx.Response;

            res.AddHeader("Access-Control-Allow-Origin", "*");
            res.AddHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
            res.AddHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-User-Role, X-User-Name");

            if (req.HttpMethod == "OPTIONS")
            {
                res.StatusCode = 200;
                res.Close();
                return;
            }

            try
            {
                var path = req.Url.AbsolutePath.TrimEnd('/').ToLowerInvariant();
                var role = req.Headers["X-User-Role"] ?? "Admin";

                if (path == "/api/health")
                {
                    WriteJson(res, new { status = "ok", framework = ".NET Framework 4.6.1" });
                    return;
                }

                if (path == "/api/auth/login" && req.HttpMethod == "POST")
                {
                    var login = ReadBody<LoginRequest>(req);
                    UserSession user;
                    if (login == null || !Users.TryGetValue(login.Username ?? "", out user))
                    {
                        res.StatusCode = 401;
                        WriteJson(res, new { error = "Invalid username. Try admin, designer, or viewer." });
                        return;
                    }
                    WriteJson(res, user);
                    return;
                }

                if (path == "/api/reports" && req.HttpMethod == "GET")
                {
                    WriteJson(res, _catalog.BuildCatalog(_versioning));
                    return;
                }

                if (path == "/api/reports/open" && req.HttpMethod == "GET")
                {
                    var code = req.QueryString["code"];
                    var mode = req.QueryString["mode"] ?? "live";
                    var meta = ResolveCatalogReport(code);
                    if (meta == null) { res.StatusCode = 404; WriteJson(res, new { error = "Report not found: " + code }); return; }

                    var effectivePath = _versioning.GetReportPath(meta.ReportCode, meta);
                    if (meta.IsMissingFile || string.IsNullOrEmpty(effectivePath) || !File.Exists(effectivePath))
                    {
                        res.StatusCode = 404;
                        WriteJson(res, new { error = $"Report file missing on disk: {meta.FileName}" });
                        return;
                    }

                    if (meta.ReportFormat == "RPT")
                    {
                        var rptModel = _rptEngine.ParseRpt(effectivePath, meta.ReportCode, meta.ReportName, meta.CurrentVersion, false);
                        rptModel.TtxFields = _catalog.ParseTtxFields(meta.TtxName, rptModel.AvailableFields);
                        WriteJson(res, rptModel);
                        return;
                    }

                    var xml = _versioning.GetReportXml(meta.ReportCode, mode, meta);
                    var model = _rdlEngine.ParseRdl(xml, meta.ReportCode, meta.ReportName, meta.CurrentVersion, mode == "draft" && meta.HasDraft);
                    WriteJson(res, model);
                    return;
                }

                if (path == "/api/reports/verify-ttx" && req.HttpMethod == "POST")
                {
                    var verifyReq = ReadBody<VerifyTtxRequest>(req);
                    var meta = !string.IsNullOrWhiteSpace(verifyReq?.ReportCode) ? ResolveCatalogReport(verifyReq.ReportCode) : null;
                    WriteJson(res, _catalog.VerifyTtx(verifyReq, meta));
                    return;
                }

                if (path == "/api/reports/preview" && req.HttpMethod == "POST")
                {
                    var saveReq = ReadBody<SaveReportRequest>(req);
                    var meta = ResolveCatalogReport(saveReq.ReportCode);
                    if (meta == null) { res.StatusCode = 404; WriteJson(res, new { error = "Report not found: " + saveReq.ReportCode }); return; }

                    if (meta.ReportFormat == "RPT")
                    {
                        var rptPath = _versioning.GetReportPath(meta.ReportCode, meta);
                        var tmpRpt = Path.Combine(Path.GetTempPath(), $"preview_{Guid.NewGuid():N}.rpt");
                        try
                        {
                            var bytes = saveReq.Model != null ? _rptEngine.ApplyModelToRptBytes(rptPath, saveReq.Model) : File.ReadAllBytes(rptPath);
                            File.WriteAllBytes(tmpRpt, bytes);
                            WritePdf(res, _rptEngine.ExportPdf(tmpRpt));
                        }
                        catch (Exception ex)
                        {
                            res.StatusCode = 400;
                            WriteJson(res, new { error = "Crystal PDF preview unavailable for this report on this PC (" + ex.Message + ")" });
                        }
                        finally
                        {
                            if (File.Exists(tmpRpt)) File.Delete(tmpRpt);
                        }
                        return;
                    }
                    var baseXml = _versioning.GetReportXml(meta.ReportCode, "live", meta);
                    var updatedXml = saveReq.Model != null ? _rdlEngine.ApplyModelToXml(baseXml, saveReq.Model) : baseXml;
                    var pdfBytes = _rdlEngine.RenderPdf(updatedXml);
                    WritePdf(res, pdfBytes);
                    return;
                }

                if (path == "/api/reports/export-file" && req.HttpMethod == "POST")
                {
                    var saveReq = ReadBody<SaveReportRequest>(req);
                    var meta = ResolveCatalogReport(saveReq.ReportCode);
                    if (meta == null) { res.StatusCode = 404; WriteJson(res, new { error = "Report not found: " + saveReq.ReportCode }); return; }

                    byte[] fileBytes;
                    if (meta.ReportFormat == "RPT")
                    {
                        var rptPath = _versioning.GetReportPath(meta.ReportCode, meta);
                        try { fileBytes = saveReq.Model != null ? _rptEngine.ApplyModelToRptBytes(rptPath, saveReq.Model) : ReadAllBytesShared(rptPath); }
                        catch { fileBytes = ReadAllBytesShared(rptPath); }
                    }
                    else
                    {
                        var baseXml = _versioning.GetReportXml(meta.ReportCode, "live", meta);
                        var updatedXml = saveReq.Model != null ? _rdlEngine.ApplyModelToXml(baseXml, saveReq.Model) : baseXml;
                        fileBytes = Encoding.UTF8.GetBytes(updatedXml);
                    }

                    var outName = Path.GetFileName(meta.FileName);
                    res.ContentType = "application/octet-stream";
                    res.AddHeader("Content-Disposition", $"attachment; filename=\"{outName}\"");
                    res.ContentLength64 = fileBytes.Length;
                    res.OutputStream.Write(fileBytes, 0, fileBytes.Length);
                    res.Close();
                    return;
                }

                if (path == "/api/reports/live-pdf" && req.HttpMethod == "GET")
                {
                    var code = req.QueryString["code"];
                    var meta = ResolveCatalogReport(code);
                    if (meta == null) { res.StatusCode = 404; WriteJson(res, new { error = "Report not found: " + code }); return; }

                    if (meta.ReportFormat == "RPT")
                    {
                        var rptPath = _versioning.GetReportPath(meta.ReportCode, meta);
                        WritePdf(res, _rptEngine.ExportPdf(rptPath));
                        return;
                    }
                    var liveXml = _versioning.GetReportXml(meta.ReportCode, "live", meta);
                    var pdfBytes = _rdlEngine.RenderPdf(liveXml);
                    WritePdf(res, pdfBytes);
                    return;
                }

                if (path == "/api/reports/healthcheck" && req.HttpMethod == "POST")
                {
                    var saveReq = ReadBody<SaveReportRequest>(req);
                    WriteJson(res, _rdlEngine.CheckHealth(saveReq.Model));
                    return;
                }

                if (path == "/api/reports/draft" && req.HttpMethod == "POST")
                {
                    if (!CanEdit(role, res)) return;
                    var saveReq = ReadBody<SaveReportRequest>(req);
                    var meta = ResolveCatalogReport(saveReq.ReportCode);
                    if (meta == null) { res.StatusCode = 404; WriteJson(res, new { error = "Report not found: " + saveReq.ReportCode }); return; }
                    var baseXml = _versioning.GetReportXml(meta.ReportCode, "live", meta);
                    var updatedXml = _rdlEngine.ApplyModelToXml(baseXml, saveReq.Model);
                    _versioning.SaveDraft(meta.ReportCode, updatedXml, saveReq.PerformedBy ?? "Designer", meta);
                    WriteJson(res, new { ok = true, message = "Draft saved (live report untouched)." });
                    return;
                }

                if (path == "/api/reports/publish" && req.HttpMethod == "POST")
                {
                    if (!CanEdit(role, res)) return;
                    var saveReq = ReadBody<SaveReportRequest>(req);
                    var meta = ResolveCatalogReport(saveReq.ReportCode);
                    if (meta == null) { res.StatusCode = 404; WriteJson(res, new { error = "Report not found: " + saveReq.ReportCode }); return; }
                    if (meta.ReportFormat == "RPT")
                    {
                        var rptPath = _versioning.GetReportPath(meta.ReportCode, meta);
                        byte[] rptBytes;
                        try { rptBytes = _rptEngine.ApplyModelToRptBytes(rptPath, saveReq.Model); }
                        catch { rptBytes = File.ReadAllBytes(rptPath); }
                        var rptVer = _versioning.PublishBinary(meta.ReportCode, rptBytes, saveReq.ChangeNote, saveReq.PerformedBy ?? "Designer", meta);
                        WriteJson(res, new { ok = true, version = rptVer, savedTo = _versioning.GetSaveTargetFile(meta.FileName) });
                        return;
                    }
                    var baseXml = _versioning.GetReportXml(meta.ReportCode, "live", meta);
                    var updatedXml = _rdlEngine.ApplyModelToXml(baseXml, saveReq.Model);
                    var ver = _versioning.Publish(meta.ReportCode, updatedXml, saveReq.ChangeNote, saveReq.PerformedBy ?? "Designer", meta);
                    WriteJson(res, new { ok = true, version = ver, savedTo = _versioning.GetSaveTargetFile(meta.FileName) });
                    return;
                }

                if (path == "/api/reports/versions" && req.HttpMethod == "GET")
                {
                    var code = req.QueryString["code"];
                    WriteJson(res, _versioning.GetVersions(code));
                    return;
                }

                if (path == "/api/reports/version-preview" && req.HttpMethod == "GET")
                {
                    var code = req.QueryString["code"];
                    int ver = int.Parse(req.QueryString["version"] ?? "1");
                    var xml = _versioning.GetVersionXml(code, ver);
                    WritePdf(res, _rdlEngine.RenderPdf(xml));
                    return;
                }

                if (path == "/api/reports/diff" && req.HttpMethod == "GET")
                {
                    var code = req.QueryString["code"];
                    int v1 = int.Parse(req.QueryString["v1"] ?? "1");
                    int v2 = int.Parse(req.QueryString["v2"] ?? "1");
                    WriteJson(res, _versioning.GetDiffSummary(code, v1, v2, _rdlEngine));
                    return;
                }

                if (path == "/api/reports/rollback" && req.HttpMethod == "POST")
                {
                    if (!CanEdit(role, res)) return;
                    var rb = ReadBody<RollbackRequest>(req);
                    var ver = _versioning.Rollback(rb.ReportCode, rb.TargetVersion, rb.PerformedBy ?? "Admin");
                    WriteJson(res, new { ok = true, version = ver });
                    return;
                }

                if (path == "/api/reports/audit" && req.HttpMethod == "GET")
                {
                    var code = req.QueryString["code"];
                    WriteJson(res, _versioning.GetAuditLog(code));
                    return;
                }

                if (path == "/api/reports/ai-chat" && req.HttpMethod == "POST")
                {
                    if (!CanEdit(role, res)) return;
                    var chatReq = ReadBody<AiChatRequest>(req);
                    WriteJson(res, _aiCopilot.ProcessPrompt(chatReq));
                    return;
                }

                res.StatusCode = 404;
                WriteJson(res, new { error = "Endpoint not found: " + path });
            }
            catch (Exception ex)
            {
                res.StatusCode = 500;
                WriteJson(res, new { error = ex.Message });
            }
        }

        private static byte[] ReadAllBytesShared(string path)
        {
            using (var fs = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
            using (var ms = new MemoryStream())
            {
                fs.CopyTo(ms);
                return ms.ToArray();
            }
        }

        private static ReportSummary ResolveCatalogReport(string code)
        {
            if (string.IsNullOrWhiteSpace(code)) return null;
            var catalog = _catalog.BuildCatalog(_versioning);
            return catalog.Reports.FirstOrDefault(r => string.Equals(r.ReportCode, code, StringComparison.OrdinalIgnoreCase))
                   ?? _versioning.GetReport(code);
        }

        private static bool CanEdit(string role, HttpListenerResponse res)
        {
            if (role == "Admin" || role == "Designer") return true;
            res.StatusCode = 403;
            WriteJson(res, new { error = "Permission denied: Viewer role cannot modify or publish reports." });
            return false;
        }

        private static T ReadBody<T>(HttpListenerRequest req)
        {
            using (var sr = new StreamReader(req.InputStream, req.ContentEncoding ?? Encoding.UTF8))
            {
                return Json.Deserialize<T>(sr.ReadToEnd());
            }
        }

        private static void WriteJson(HttpListenerResponse res, object data)
        {
            var bytes = Encoding.UTF8.GetBytes(Json.Serialize(data));
            res.ContentType = "application/json; charset=utf-8";
            res.ContentLength64 = bytes.Length;
            res.OutputStream.Write(bytes, 0, bytes.Length);
            res.Close();
        }

        private static void WritePdf(HttpListenerResponse res, byte[] pdfBytes)
        {
            res.ContentType = "application/pdf";
            res.ContentLength64 = pdfBytes.Length;
            res.OutputStream.Write(pdfBytes, 0, pdfBytes.Length);
            res.Close();
        }
    }
}
