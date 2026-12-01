using System;
using System.Collections.Generic;
using System.Configuration;
using System.Linq;
using System.Net.Http;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using ReportDesignerAPI.Models;

namespace ReportDesignerAPI.Services
{
    public class AiCopilotService
    {
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer();

        public AiChatResponse ProcessPrompt(AiChatRequest req)
        {
            var apiKey = Environment.GetEnvironmentVariable("GEMINI_API_KEY");
            if (string.IsNullOrWhiteSpace(apiKey))
                apiKey = ConfigurationManager.AppSettings["GeminiApiKey"];

            if (!string.IsNullOrWhiteSpace(apiKey))
            {
                try
                {
                    var geminiResp = TryGemini(apiKey, req);
                    if (geminiResp != null) return geminiResp;
                }
                catch
                {
                    // Fall back cleanly to built-in smart command parser
                }
            }

            return ApplyBuiltInParser(req.Prompt ?? "", req.CurrentModel);
        }

        private AiChatResponse TryGemini(string apiKey, AiChatRequest req)
        {
            var modelName = ConfigurationManager.AppSettings["GeminiModel"] ?? "gemini-2.5-flash";
            var url = $"https://generativelanguage.googleapis.com/v1beta/models/{modelName}:generateContent?key={apiKey}";

            var systemPrompt =
                "You are an ERP RDL Report Designer Copilot. Given the current RdlDocumentModel JSON and user instruction, " +
                "return ONLY valid JSON matching the exact RdlDocumentModel schema with the requested edits applied. " +
                "Do not add markdown fences. Preserve all existing names/fields unless asked to change them.";

            var payloadObj = new
            {
                contents = new[]
                {
                    new
                    {
                        parts = new[]
                        {
                            new { text = systemPrompt + "\n\nCurrent Model:\n" + _json.Serialize(req.CurrentModel) + "\n\nUser Request: " + req.Prompt }
                        }
                    }
                }
            };

            using (var http = new HttpClient { Timeout = TimeSpan.FromSeconds(15) })
            {
                var content = new StringContent(_json.Serialize(payloadObj), Encoding.UTF8, "application/json");
                var resp = http.PostAsync(url, content).Result;
                if (!resp.IsSuccessStatusCode) return null;

                var body = resp.Content.ReadAsStringAsync().Result;
                var parsed = _json.Deserialize<Dictionary<string, object>>(body);
                var candidates = parsed["candidates"] as System.Collections.ArrayList;
                var first = candidates[0] as Dictionary<string, object>;
                var contentObj = first["content"] as Dictionary<string, object>;
                var parts = contentObj["parts"] as System.Collections.ArrayList;
                var text = ((parts[0] as Dictionary<string, object>)["text"] as string ?? "").Trim();
                text = text.Replace("```json", "").Replace("```", "").Trim();

                var updated = _json.Deserialize<RdlDocumentModel>(text);
                return new AiChatResponse
                {
                    EngineUsed = $"Gemini ({modelName})",
                    Reply = $"Applied your request via Gemini: \"{req.Prompt}\". Click Preview PDF to verify!",
                    UpdatedModel = updated,
                    AppliedChanges = new List<string> { "Updated layout via Gemini AI" }
                };
            }
        }

        private AiChatResponse ApplyBuiltInParser(string prompt, RdlDocumentModel model)
        {
            var p = prompt.ToLowerInvariant();
            var changes = new List<string>();
            var titleBox = model.Textboxes.FirstOrDefault(t => t.Name.ToLower().Contains("title")) ?? model.Textboxes.FirstOrDefault();
            var subBox = model.Textboxes.FirstOrDefault(t => t.Name.ToLower().Contains("sub")) ?? (model.Textboxes.Count > 1 ? model.Textboxes[1] : null);
            var footerBox = model.Textboxes.FirstOrDefault(t => t.Name.ToLower().Contains("footer"));

            // 1. Change title / header text: e.g. "change title to GST INVOICE"
            var titleMatch = Regex.Match(prompt, @"(?:change|set|rename)\s+(?:the\s+)?title\s+to\s+[""']?(.+?)[""']?(?:\s+and\s+|\s*,|\s*$)", RegexOptions.IgnoreCase);
            if (titleMatch.Success && titleBox != null)
            {
                titleBox.Value = titleMatch.Groups[1].Value.Trim();
                changes.Add($"Title text -> \"{titleBox.Value}\"");
            }

            // 2. Rename column: e.g. "rename Qty to Quantity"
            var renameColMatch = Regex.Match(prompt, @"rename\s+(?:column\s+)?[""']?([a-zA-Z0-9\s]+?)[""']?\s+to\s+[""']?([a-zA-Z0-9\s]+)[""']?", RegexOptions.IgnoreCase);
            if (renameColMatch.Success)
            {
                var fromName = renameColMatch.Groups[1].Value.Trim().ToLower();
                var toName = renameColMatch.Groups[2].Value.Trim();
                var col = model.Columns.FirstOrDefault(c => c.HeaderText.ToLower().Contains(fromName));
                if (col != null)
                {
                    col.HeaderText = toName;
                    changes.Add($"Renamed column to \"{toName}\"");
                }
            }

            // 3. Hide / Show column
            foreach (var col in model.Columns)
            {
                var cname = col.HeaderText.ToLower();
                if (p.Contains("hide") && p.Contains(cname))
                {
                    col.Hidden = true;
                    changes.Add($"Hidden column \"{col.HeaderText}\"");
                }
                else if ((p.Contains("show") || p.Contains("unhide")) && p.Contains(cname))
                {
                    col.Hidden = false;
                    changes.Add($"Shown column \"{col.HeaderText}\"");
                }
            }

            // 4. Font size e.g. "20pt" or "size 22"
            var sizeMatch = Regex.Match(p, @"(\d{1,2})\s*pt|size\s+(\d{1,2})");
            if (sizeMatch.Success && titleBox != null)
            {
                var pt = !string.IsNullOrEmpty(sizeMatch.Groups[1].Value) ? sizeMatch.Groups[1].Value : sizeMatch.Groups[2].Value;
                titleBox.FontSize = pt + "pt";
                changes.Add($"Title font size -> {titleBox.FontSize}");
            }

            // 5. Bold / Italic / Alignment on title
            if (titleBox != null)
            {
                if (p.Contains("bold")) { titleBox.FontWeight = "Bold"; changes.Add("Title -> Bold"); }
                if (p.Contains("italic")) { titleBox.FontStyle = "Italic"; changes.Add("Title -> Italic"); }
                if (p.Contains("center")) { titleBox.TextAlign = "Center"; changes.Add("Title align -> Center"); }
                else if (p.Contains("left")) { titleBox.TextAlign = "Left"; changes.Add("Title align -> Left"); }
                else if (p.Contains("right")) { titleBox.TextAlign = "Right"; changes.Add("Title align -> Right"); }
            }

            // 6. Colors (title & table header)
            var colorMap = new Dictionary<string, string>
            {
                { "red", "#DC2626" }, { "blue", "#1D4ED8" }, { "navy", "#1E3A8A" },
                { "green", "#0F766E" }, { "purple", "#7C3AED" }, { "orange", "#EA580C" },
                { "black", "#0F172A" }, { "dark", "#1E293B" }
            };
            foreach (var kv in colorMap)
            {
                if (p.Contains(kv.Key))
                {
                    if (p.Contains("table") || p.Contains("header background"))
                    {
                        foreach (var c in model.Columns) c.HeaderBgColor = kv.Value;
                        changes.Add($"Table header background -> {kv.Key} ({kv.Value})");
                    }
                    else if (titleBox != null)
                    {
                        titleBox.Color = kv.Value;
                        changes.Add($"Title color -> {kv.Key} ({kv.Value})");
                    }
                    break;
                }
            }

            // 7. Orientation
            if (p.Contains("landscape"))
            {
                model.PageSetup.PageWidth = "11.69in";
                model.PageSetup.PageHeight = "8.27in";
                model.PageSetup.Orientation = "Landscape";
                changes.Add("Page Orientation -> Landscape (A4)");
            }
            else if (p.Contains("portrait"))
            {
                model.PageSetup.PageWidth = "8.27in";
                model.PageSetup.PageHeight = "11.69in";
                model.PageSetup.Orientation = "Portrait";
                changes.Add("Page Orientation -> Portrait (A4)");
            }

            // 8. Footer text
            var footerMatch = Regex.Match(prompt, @"(?:footer|note)\s+to\s+[""']?([^""']+)[""']?", RegexOptions.IgnoreCase);
            if (footerMatch.Success && footerBox != null)
            {
                footerBox.Value = footerMatch.Groups[1].Value.Trim();
                changes.Add($"Footer -> \"{footerBox.Value}\"");
            }

            var reply = changes.Count > 0
                ? "Done! Applied: " + string.Join(", ", changes) + ". Click 'Preview PDF' to see it live."
                : "I didn't catch a specific layout command. Try: \"Change title to GST INVOICE\", \"Make title 20pt bold red center\", \"Hide Discount column\", \"Rename Qty to Quantity\", or \"Switch to Landscape\".";

            return new AiChatResponse
            {
                EngineUsed = "Built-In Smart Parser (Offline Ready)",
                Reply = reply,
                UpdatedModel = model,
                AppliedChanges = changes
            };
        }
    }
}
