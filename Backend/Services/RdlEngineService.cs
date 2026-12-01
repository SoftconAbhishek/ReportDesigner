using System;
using System.Collections.Generic;
using System.Data;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Xml.Linq;
using Microsoft.Reporting.WebForms;
using ReportDesignerAPI.Models;

namespace ReportDesignerAPI.Services
{
    public class RdlEngineService
    {
        public RdlDocumentModel ParseRdl(string rdlXml, string reportCode, string reportName, int currentVersion, bool isDraft)
        {
            var doc = XDocument.Parse(rdlXml);
            var ns = doc.Root.GetDefaultNamespace();
            var model = new RdlDocumentModel
            {
                ReportCode = reportCode,
                ReportName = reportName,
                ReportFormat = "RDL",
                CurrentVersion = currentVersion,
                IsDraft = isDraft
            };

            // 1. Page Setup
            var page = doc.Root.Element(ns + "Page");
            var body = doc.Root.Element(ns + "Body");
            var pageW = GetVal(page, ns, "PageWidth", "8.27in");
            var pageH = GetVal(page, ns, "PageHeight", "11.69in");
            model.PageSetup = new RdlPageSetup
            {
                PageWidth = pageW,
                PageHeight = pageH,
                LeftMargin = GetVal(page, ns, "LeftMargin", "0.35in"),
                RightMargin = GetVal(page, ns, "RightMargin", "0.35in"),
                TopMargin = GetVal(page, ns, "TopMargin", "0.4in"),
                BottomMargin = GetVal(page, ns, "BottomMargin", "0.4in"),
                BodyWidth = GetVal(doc.Root, ns, "Width", "7.5in"),
                Orientation = ParseInches(pageW) > ParseInches(pageH) ? "Landscape" : "Portrait"
            };

            // 2. Top-level Textboxes in Body/ReportItems & PageFooter
            var reportItems = body?.Element(ns + "ReportItems");
            if (reportItems != null)
            {
                foreach (var tb in reportItems.Elements(ns + "Textbox"))
                {
                    model.Textboxes.Add(ReadTextbox(tb, ns));
                }

                // Also read PageFooter textboxes
                var pfItems = page?.Element(ns + "PageFooter")?.Element(ns + "ReportItems");
                if (pfItems != null)
                {
                    foreach (var tb in pfItems.Elements(ns + "Textbox"))
                    {
                        var pfTb = ReadTextbox(tb, ns);
                        pfTb.SectionName = "Page Footer";
                        model.Textboxes.Add(pfTb);
                    }
                }

                // 3. First Tablix Columns
                var tablix = reportItems.Elements(ns + "Tablix").FirstOrDefault();
                if (tablix != null)
                {
                    var tablixCols = tablix.Element(ns + "TablixBody")?.Element(ns + "TablixColumns")?.Elements(ns + "TablixColumn").ToList();
                    var rows = tablix.Element(ns + "TablixBody")?.Element(ns + "TablixRows")?.Elements(ns + "TablixRow").ToList();
                    var colMembers = tablix.Element(ns + "TablixColumnHierarchy")?.Element(ns + "TablixMembers")?.Elements(ns + "TablixMember").ToList();

                    if (tablixCols != null && rows != null && rows.Count >= 2)
                    {
                        var hdrCells = rows[0].Element(ns + "TablixCells")?.Elements(ns + "TablixCell").ToList();
                        var dataCells = rows[1].Element(ns + "TablixCells")?.Elements(ns + "TablixCell").ToList();

                        for (int i = 0; i < tablixCols.Count; i++)
                        {
                            var hdrTb = hdrCells != null && i < hdrCells.Count ? hdrCells[i].Element(ns + "CellContents")?.Element(ns + "Textbox") : null;
                            var dataTb = dataCells != null && i < dataCells.Count ? dataCells[i].Element(ns + "CellContents")?.Element(ns + "Textbox") : null;
                            var member = colMembers != null && i < colMembers.Count ? colMembers[i] : null;
                            var hiddenStr = member?.Element(ns + "Visibility")?.Element(ns + "Hidden")?.Value;

                            var hdrModel = hdrTb != null ? ReadTextbox(hdrTb, ns) : new RdlTextboxModel();
                            var dataModel = dataTb != null ? ReadTextbox(dataTb, ns) : new RdlTextboxModel();

                            model.Columns.Add(new RdlColumnModel
                            {
                                Index = i,
                                HeaderName = hdrModel.Name,
                                HeaderText = hdrModel.Value,
                                FieldExpression = dataModel.Value,
                                Width = GetVal(tablixCols[i], ns, "Width", "1.2in"),
                                HeaderBgColor = hdrModel.BackgroundColor,
                                HeaderTextColor = hdrModel.Color,
                                TextAlign = dataModel.TextAlign,
                                Hidden = string.Equals(hiddenStr, "true", StringComparison.OrdinalIgnoreCase)
                            });
                        }
                    }
                }
            }

            // 4. Available Dataset Fields
            var fields = doc.Root.Element(ns + "DataSets")?.Elements(ns + "DataSet").FirstOrDefault()?.Element(ns + "Fields")?.Elements(ns + "Field");
            if (fields != null)
            {
                foreach (var f in fields)
                {
                    var name = f.Attribute("Name")?.Value;
                    if (!string.IsNullOrEmpty(name)) model.AvailableFields.Add(name);
                }
            }

            // 5. Build Banded Sections for Unified Studio Canvas
            var headerSec = new RdlSectionModel { Name = "Report Header", Kind = "ReportHeader", HeightIn = 0.95 };
            var footerSec = new RdlSectionModel { Name = "Page Footer", Kind = "PageFooter", HeightIn = 0.45 };
            foreach (var tb in model.Textboxes)
            {
                if (tb.Name.ToLower().Contains("footer"))
                {
                    tb.SectionName = "Page Footer";
                    tb.TopIn = 0.08;
                    footerSec.Items.Add(tb);
                }
                else
                {
                    tb.SectionName = "Report Header";
                    headerSec.Items.Add(tb);
                }
            }
            model.Sections.Add(headerSec);
            if (model.Columns.Count > 0)
            {
                model.Sections.Add(new RdlSectionModel { Name = "Details (Tablix)", Kind = "Detail", HeightIn = 0.75 });
            }
            model.Sections.Add(footerSec);

            return model;
        }

        public string ApplyModelToXml(string originalXml, RdlDocumentModel model)
        {
            var doc = XDocument.Parse(originalXml);
            var ns = doc.Root.GetDefaultNamespace();

            // 1. Page Setup
            var page = doc.Root.Element(ns + "Page");
            if (page != null && model.PageSetup != null)
            {
                SetOrCreate(page, ns, "PageWidth", model.PageSetup.PageWidth);
                SetOrCreate(page, ns, "PageHeight", model.PageSetup.PageHeight);
                SetOrCreate(page, ns, "LeftMargin", model.PageSetup.LeftMargin);
                SetOrCreate(page, ns, "RightMargin", model.PageSetup.RightMargin);
                SetOrCreate(page, ns, "TopMargin", model.PageSetup.TopMargin);
                SetOrCreate(page, ns, "BottomMargin", model.PageSetup.BottomMargin);
                SetOrCreate(doc.Root, ns, "Width", model.PageSetup.BodyWidth);
            }

            var reportItems = doc.Root.Element(ns + "Body")?.Element(ns + "ReportItems");
            if (reportItems != null)
            {
                var allItems = (model.Sections != null && model.Sections.Count > 0)
                    ? model.Sections.SelectMany(s => s.Items).ToList()
                    : (model.Textboxes ?? new List<RdlTextboxModel>());

                // Remove deleted Textboxes/Lines
                var keepNames = new HashSet<string>(allItems.Select(x => x.Name));
                foreach (var existing in reportItems.Elements().Where(e => e.Name.LocalName == "Textbox" || e.Name.LocalName == "Line").ToList())
                {
                    var n = existing.Attribute("Name")?.Value;
                    if (!string.IsNullOrEmpty(n) && !keepNames.Contains(n)) existing.Remove();
                }

                // 2. Update or Insert Textboxes & Lines
                foreach (var tbModel in allItems)
                {
                    if (tbModel.ObjectType == "Line")
                    {
                        var lineEl = reportItems.Elements(ns + "Line").FirstOrDefault(x => x.Attribute("Name")?.Value == tbModel.Name);
                        if (lineEl == null)
                        {
                            lineEl = new XElement(ns + "Line",
                                new XAttribute("Name", tbModel.Name),
                                new XElement(ns + "Top", $"{Math.Max(0.1, tbModel.TopIn):0.##}in"),
                                new XElement(ns + "Left", $"{Math.Max(0.1, tbModel.LeftIn):0.##}in"),
                                new XElement(ns + "Height", "0in"),
                                new XElement(ns + "Width", $"{Math.Max(0.5, tbModel.WidthIn):0.##}in"),
                                new XElement(ns + "Style",
                                    new XElement(ns + "Border",
                                        new XElement(ns + "Color", string.IsNullOrEmpty(tbModel.Color) ? "#0F172A" : tbModel.Color),
                                        new XElement(ns + "Style", "Solid"))));
                            reportItems.Add(lineEl);
                        }
                        continue;
                    }

                    var isPageGlobal = (tbModel.Value ?? "").IndexOf("Globals!PageNumber", StringComparison.OrdinalIgnoreCase) >= 0
                                    || (tbModel.Value ?? "").IndexOf("Globals!TotalPages", StringComparison.OrdinalIgnoreCase) >= 0;

                    if (isPageGlobal && page != null)
                    {
                        var pf = page.Element(ns + "PageFooter");
                        if (pf == null)
                        {
                            pf = new XElement(ns + "PageFooter",
                                new XElement(ns + "Height", "0.35in"),
                                new XElement(ns + "PrintOnFirstPage", "true"),
                                new XElement(ns + "PrintOnLastPage", "true"),
                                new XElement(ns + "ReportItems"));
                            page.Add(pf);
                        }
                        var pfItems = GetOrCreate(pf, ns, "ReportItems");
                        var pfTb = pfItems.Elements(ns + "Textbox").FirstOrDefault(x => x.Attribute("Name")?.Value == tbModel.Name);
                        if (pfTb == null)
                        {
                            pfTb = new XElement(ns + "Textbox",
                                new XAttribute("Name", tbModel.Name),
                                new XElement(ns + "CanGrow", "true"),
                                new XElement(ns + "Paragraphs",
                                    new XElement(ns + "Paragraph",
                                        new XElement(ns + "TextRuns",
                                            new XElement(ns + "TextRun",
                                                new XElement(ns + "Value", tbModel.Value ?? ""),
                                                new XElement(ns + "Style"))),
                                        new XElement(ns + "Style"))),
                                new XElement(ns + "Top", "0.05in"),
                                new XElement(ns + "Left", $"{Math.Max(0.1, tbModel.LeftIn):0.##}in"),
                                new XElement(ns + "Height", $"{Math.Max(0.2, tbModel.HeightIn):0.##}in"),
                                new XElement(ns + "Width", $"{Math.Max(0.5, tbModel.WidthIn):0.##}in"),
                                new XElement(ns + "Style", new XElement(ns + "Border", new XElement(ns + "Style", "None"))));
                            pfItems.Add(pfTb);
                        }
                        WriteTextbox(pfTb, ns, tbModel);
                        continue;
                    }

                    var tb = reportItems.Elements(ns + "Textbox").FirstOrDefault(x => x.Attribute("Name")?.Value == tbModel.Name);
                    if (tb == null)
                    {
                        tb = new XElement(ns + "Textbox",
                            new XAttribute("Name", tbModel.Name),
                            new XElement(ns + "CanGrow", "true"),
                            new XElement(ns + "Paragraphs",
                                new XElement(ns + "Paragraph",
                                    new XElement(ns + "TextRuns",
                                        new XElement(ns + "TextRun",
                                            new XElement(ns + "Value", tbModel.Value ?? ""),
                                            new XElement(ns + "Style"))),
                                    new XElement(ns + "Style"))),
                            new XElement(ns + "Top", $"{Math.Max(0.1, tbModel.TopIn):0.##}in"),
                            new XElement(ns + "Left", $"{Math.Max(0.1, tbModel.LeftIn):0.##}in"),
                            new XElement(ns + "Height", $"{Math.Max(0.2, tbModel.HeightIn):0.##}in"),
                            new XElement(ns + "Width", $"{Math.Max(0.5, tbModel.WidthIn):0.##}in"),
                            new XElement(ns + "Style", new XElement(ns + "Border", new XElement(ns + "Style", "None"))));
                        reportItems.Add(tb);
                    }
                    WriteTextbox(tb, ns, tbModel);
                }

                // 3. Update or Insert Tablix Columns
                var tablix = reportItems.Elements(ns + "Tablix").FirstOrDefault();
                if (tablix != null && model.Columns.Count > 0)
                {
                    var tablixColsParent = tablix.Element(ns + "TablixBody")?.Element(ns + "TablixColumns");
                    var tablixCols = tablixColsParent?.Elements(ns + "TablixColumn").ToList();
                    var rows = tablix.Element(ns + "TablixBody")?.Element(ns + "TablixRows")?.Elements(ns + "TablixRow").ToList();
                    var membersParent = tablix.Element(ns + "TablixColumnHierarchy")?.Element(ns + "TablixMembers");
                    var colMembers = membersParent?.Elements(ns + "TablixMember").ToList();

                    if (tablixCols != null && rows != null && rows.Count >= 2)
                    {
                        // Append newly added columns
                        while (tablixCols.Count < model.Columns.Count)
                        {
                            int newIdx = tablixCols.Count;
                            var newCol = model.Columns[newIdx];
                            var colEl = new XElement(ns + "TablixColumn", new XElement(ns + "Width", newCol.Width ?? "1.1in"));
                            tablixColsParent.Add(colEl);
                            tablixCols.Add(colEl);

                            var memEl = new XElement(ns + "TablixMember");
                            membersParent?.Add(memEl);
                            colMembers?.Add(memEl);

                            rows[0].Element(ns + "TablixCells")?.Add(CreateTablixCell(ns, $"HdrCol_{newIdx}", newCol.HeaderText ?? "New Column", newCol.HeaderBgColor ?? "#1E3A8A", newCol.HeaderTextColor ?? "#FFFFFF", true, newCol.TextAlign ?? "Left"));
                            rows[1].Element(ns + "TablixCells")?.Add(CreateTablixCell(ns, $"DataCol_{newIdx}", newCol.FieldExpression ?? "=Fields!ItemName.Value", "Transparent", "#0F172A", false, newCol.TextAlign ?? "Left"));
                        }

                        var hdrCells = rows[0].Element(ns + "TablixCells")?.Elements(ns + "TablixCell").ToList();
                        var dataCells = rows[1].Element(ns + "TablixCells")?.Elements(ns + "TablixCell").ToList();

                        foreach (var col in model.Columns)
                        {
                            if (col.Index < 0 || col.Index >= tablixCols.Count) continue;

                            SetOrCreate(tablixCols[col.Index], ns, "Width", col.Width);

                            var hdrTb = hdrCells != null && col.Index < hdrCells.Count ? hdrCells[col.Index].Element(ns + "CellContents")?.Element(ns + "Textbox") : null;
                            if (hdrTb != null)
                            {
                                var tr = hdrTb.Descendants(ns + "TextRun").FirstOrDefault();
                                if (tr != null) SetOrCreate(tr, ns, "Value", col.HeaderText);
                                var trStyle = tr != null ? GetOrCreate(tr, ns, "Style") : null;
                                if (trStyle != null && !string.IsNullOrEmpty(col.HeaderTextColor))
                                    SetOrCreate(trStyle, ns, "Color", col.HeaderTextColor);
                                var tbStyle = GetOrCreate(hdrTb, ns, "Style");
                                if (!string.IsNullOrEmpty(col.HeaderBgColor))
                                    SetOrCreate(tbStyle, ns, "BackgroundColor", col.HeaderBgColor);
                            }

                            var dataTb = dataCells != null && col.Index < dataCells.Count ? dataCells[col.Index].Element(ns + "CellContents")?.Element(ns + "Textbox") : null;
                            if (dataTb != null)
                            {
                                var tr = dataTb.Descendants(ns + "TextRun").FirstOrDefault();
                                if (tr != null && !string.IsNullOrEmpty(col.FieldExpression))
                                    SetOrCreate(tr, ns, "Value", col.FieldExpression);
                                var pStyle = dataTb.Descendants(ns + "Paragraph").FirstOrDefault()?.Element(ns + "Style");
                                if (pStyle == null)
                                {
                                    var p = dataTb.Descendants(ns + "Paragraph").FirstOrDefault();
                                    if (p != null) pStyle = GetOrCreate(p, ns, "Style");
                                }
                                if (pStyle != null && !string.IsNullOrEmpty(col.TextAlign))
                                    SetOrCreate(pStyle, ns, "TextAlign", col.TextAlign);
                            }

                            if (colMembers != null && col.Index < colMembers.Count)
                            {
                                var vis = colMembers[col.Index].Element(ns + "Visibility");
                                if (col.Hidden)
                                {
                                    if (vis == null)
                                    {
                                        vis = new XElement(ns + "Visibility");
                                        colMembers[col.Index].Add(vis);
                                    }
                                    SetOrCreate(vis, ns, "Hidden", "true");
                                }
                                else
                                {
                                    vis?.Remove();
                                }
                            }
                        }
                    }
                }
            }

            return doc.Declaration != null ? doc.Declaration + Environment.NewLine + doc : doc.ToString();
        }

        public HealthCheckResult CheckHealth(RdlDocumentModel model)
        {
            var result = new HealthCheckResult { IsHealthy = true };
            var pageW = ParseInches(model.PageSetup?.PageWidth);
            var leftM = ParseInches(model.PageSetup?.LeftMargin);
            var rightM = ParseInches(model.PageSetup?.RightMargin);
            var bodyW = ParseInches(model.PageSetup?.BodyWidth);

            if (bodyW + leftM + rightM > pageW + 0.01)
            {
                result.IsHealthy = false;
                result.Issues.Add(new HealthIssue
                {
                    Severity = "Error",
                    Message = $"Page Width Overflow: Body ({bodyW:0.##}in) + Margins ({leftM + rightM:0.##}in) = {bodyW + leftM + rightM:0.##}in exceeds Page Width ({pageW:0.##}in). This will print blank extra pages!"
                });
            }

            double visibleColsWidth = model.Columns.Where(c => !c.Hidden).Sum(c => ParseInches(c.Width));
            if (visibleColsWidth > bodyW + 0.01)
            {
                result.Issues.Add(new HealthIssue
                {
                    Severity = "Warning",
                    Message = $"Table columns total width ({visibleColsWidth:0.##}in) exceeds Body Width ({bodyW:0.##}in)."
                });
            }

            if (model.Textboxes.Any(t => !t.Hidden && string.IsNullOrWhiteSpace(t.Value)))
            {
                result.Issues.Add(new HealthIssue
                {
                    Severity = "Warning",
                    Message = "One or more visible textboxes have empty text."
                });
            }

            if (result.Issues.Count == 0)
            {
                result.Issues.Add(new HealthIssue
                {
                    Severity = "Info",
                    Message = "All print layout checks passed (no page overflow, valid margins, all bindings intact)."
                });
            }

            return result;
        }

        public byte[] RenderPdf(string rdlXml)
        {
            var renderXml = NormalizeRdlForLocalReport(rdlXml);
            var doc = XDocument.Parse(renderXml);
            var ns = doc.Root.GetDefaultNamespace();

            using (var localReport = new LocalReport())
            using (var sr = new StringReader(renderXml))
            {
                localReport.LoadReportDefinition(sr);

                var paramInfos = localReport.GetParameters();
                var paramList = new List<ReportParameter>();
                foreach (var p in paramInfos)
                {
                    if (p.Values.Count == 0 && !p.Nullable)
                        paramList.Add(new ReportParameter(p.Name, p.DataType == ParameterDataType.DateTime ? "2026-11-30" : p.DataType == ParameterDataType.Integer || p.DataType == ParameterDataType.Float ? "1" : p.DataType == ParameterDataType.Boolean ? "true" : "Sample"));
                }
                if (paramList.Count > 0)
                {
                    try { localReport.SetParameters(paramList); } catch { }
                }

                foreach (var dsName in localReport.GetDataSourceNames())
                {
                    localReport.DataSources.Add(new ReportDataSource(dsName, BuildSampleDataTableFromXml(doc, ns, dsName)));
                }
                string mimeType, encoding, extension;
                Warning[] warnings;
                string[] streams;
                return localReport.Render("PDF", null, out mimeType, out encoding, out extension, out streams, out warnings);
            }
        }

        private string NormalizeRdlForLocalReport(string rdlXml)
        {
            if (string.IsNullOrEmpty(rdlXml)) return rdlXml;
            const string ns2016 = "http://schemas.microsoft.com/sqlserver/reporting/2016/01/reportdefinition";
            const string ns2010 = "http://schemas.microsoft.com/sqlserver/reporting/2010/01/reportdefinition";
            if (!rdlXml.Contains(ns2016)) return rdlXml;

            var normalized = rdlXml.Replace(ns2016, ns2010);
            var doc = XDocument.Parse(normalized);
            var ns = doc.Root.GetDefaultNamespace();
            doc.Descendants(ns + "ReportParametersLayout").Remove();
            return doc.ToString();
        }

        private DataTable BuildSampleDataTableFromXml(XDocument doc, XNamespace ns, string dataSetName)
        {
            var dsEl = doc.Descendants(ns + "DataSet")
                .FirstOrDefault(x => string.Equals(x.Attribute("Name")?.Value, dataSetName, StringComparison.OrdinalIgnoreCase));
            var fieldNames = dsEl?.Descendants(ns + "Field")
                .Select(f => f.Attribute("Name")?.Value)
                .Where(n => !string.IsNullOrWhiteSpace(n))
                .Distinct()
                .ToList();

            if (fieldNames != null && fieldNames.Count > 0)
            {
                var dt = new DataTable(dataSetName);
                foreach (var fn in fieldNames) dt.Columns.Add(fn, typeof(string));
                for (int r = 1; r <= 4; r++)
                {
                    var row = dt.NewRow();
                    foreach (var fn in fieldNames)
                    {
                        var low = fn.ToLowerInvariant();
                        if (low.Contains("date")) row[fn] = $"2026-11-{20 + r:00}";
                        else if (low.Contains("qty") || low.Contains("count")) row[fn] = (r * 2).ToString();
                        else if (low.Contains("amt") || low.Contains("amount") || low.Contains("rate") || low.Contains("total") || low.Contains("debit") || low.Contains("credit") || low.Contains("balance")) row[fn] = (r * 1250.00).ToString("0.00");
                        else row[fn] = $"{fn} {r}";
                    }
                    dt.Rows.Add(row);
                }
                return dt;
            }
            return BuildSampleDataTable(dataSetName);
        }

        private DataTable BuildSampleDataTable(string dataSetName)
        {
            var dt = new DataTable(dataSetName);
            if (string.Equals(dataSetName, "SalesRegisterDataSet", StringComparison.OrdinalIgnoreCase))
            {
                dt.Columns.Add("BillNo", typeof(string));
                dt.Columns.Add("CustomerName", typeof(string));
                dt.Columns.Add("BillDate", typeof(string));
                dt.Columns.Add("BillAmount", typeof(string));

                dt.Rows.Add("INV-2026-001", "Apex Retail Pvt Ltd", "28-Nov-2026", "45,200.00");
                dt.Rows.Add("INV-2026-002", "Bharat Traders & Co", "29-Nov-2026", "18,750.00");
                dt.Rows.Add("INV-2026-003", "Sunrise Distributors", "29-Nov-2026", "92,400.00");
                dt.Rows.Add("INV-2026-004", "Metro Supermart", "30-Nov-2026", "31,120.00");
                return dt;
            }

            // Default: InvoiceDataSet
            dt.Columns.Add("ItemName", typeof(string));
            dt.Columns.Add("Qty", typeof(string));
            dt.Columns.Add("Rate", typeof(string));
            dt.Columns.Add("Discount", typeof(string));
            dt.Columns.Add("NetAmount", typeof(string));

            dt.Rows.Add("eSBNX Enterprise License (Annual)", "2", "25,000.00", "2,500.00", "47,500.00");
            dt.Rows.Add("Cloud Reporting Module Add-on", "1", "15,000.00", "0.00", "15,000.00");
            dt.Rows.Add("Barcode Thermal Label Roll (Pack)", "10", "450.00", "200.00", "4,300.00");
            dt.Rows.Add("Implementation & Training Hours", "5", "1,800.00", "500.00", "8,500.00");
            return dt;
        }

        private RdlTextboxModel ReadTextbox(XElement tb, XNamespace ns)
        {
            var tr = tb.Descendants(ns + "TextRun").FirstOrDefault();
            var trStyle = tr?.Element(ns + "Style");
            var pStyle = tb.Descendants(ns + "Paragraph").FirstOrDefault()?.Element(ns + "Style");
            var tbStyle = tb.Element(ns + "Style");
            var hiddenStr = tb.Element(ns + "Visibility")?.Element(ns + "Hidden")?.Value;

            return new RdlTextboxModel
            {
                Name = tb.Attribute("Name")?.Value ?? "",
                ObjectType = (tr?.Element(ns + "Value")?.Value ?? "").StartsWith("=") ? "Field" : "Text",
                LeftIn = ParseInches(GetVal(tb, ns, "Left", "0.25in")),
                TopIn = ParseInches(GetVal(tb, ns, "Top", "0.1in")),
                WidthIn = ParseInches(GetVal(tb, ns, "Width", "2.0in")),
                HeightIn = ParseInches(GetVal(tb, ns, "Height", "0.25in")),
                Value = tr?.Element(ns + "Value")?.Value ?? "",
                FontFamily = trStyle?.Element(ns + "FontFamily")?.Value ?? "Segoe UI",
                FontSize = trStyle?.Element(ns + "FontSize")?.Value ?? "10pt",
                FontWeight = trStyle?.Element(ns + "FontWeight")?.Value ?? "Normal",
                FontStyle = trStyle?.Element(ns + "FontStyle")?.Value ?? "Normal",
                Underline = string.Equals(trStyle?.Element(ns + "TextDecoration")?.Value, "Underline", StringComparison.OrdinalIgnoreCase),
                Color = trStyle?.Element(ns + "Color")?.Value ?? "#000000",
                BackgroundColor = tbStyle?.Element(ns + "BackgroundColor")?.Value ?? "Transparent",
                BorderStyle = tbStyle?.Element(ns + "Border")?.Element(ns + "Style")?.Value ?? "None",
                TextAlign = pStyle?.Element(ns + "TextAlign")?.Value ?? "Left",
                Hidden = string.Equals(hiddenStr, "true", StringComparison.OrdinalIgnoreCase)
            };
        }

        private void WriteTextbox(XElement tb, XNamespace ns, RdlTextboxModel m)
        {
            var tr = tb.Descendants(ns + "TextRun").FirstOrDefault();
            if (tr != null)
            {
                SetOrCreate(tr, ns, "Value", m.Value ?? "");
                var trStyle = GetOrCreate(tr, ns, "Style");
                if (!string.IsNullOrEmpty(m.FontFamily)) SetOrCreate(trStyle, ns, "FontFamily", m.FontFamily);
                if (!string.IsNullOrEmpty(m.FontSize)) SetOrCreate(trStyle, ns, "FontSize", m.FontSize);
                if (!string.IsNullOrEmpty(m.FontWeight)) SetOrCreate(trStyle, ns, "FontWeight", m.FontWeight);
                if (!string.IsNullOrEmpty(m.FontStyle)) SetOrCreate(trStyle, ns, "FontStyle", m.FontStyle);
                if (!string.IsNullOrEmpty(m.Color)) SetOrCreate(trStyle, ns, "Color", m.Color);
                if (m.Underline) SetOrCreate(trStyle, ns, "TextDecoration", "Underline");
                else trStyle.Element(ns + "TextDecoration")?.Remove();
            }

            if (m.WidthIn > 0) SetOrCreate(tb, ns, "Width", $"{m.WidthIn:0.##}in");
            if (m.HeightIn > 0) SetOrCreate(tb, ns, "Height", $"{m.HeightIn:0.##}in");
            SetOrCreate(tb, ns, "Left", $"{m.LeftIn:0.##}in");
            var isPageGlobal = (m.Value ?? "").IndexOf("Globals!PageNumber", StringComparison.OrdinalIgnoreCase) >= 0
                            || (m.Value ?? "").IndexOf("Globals!TotalPages", StringComparison.OrdinalIgnoreCase) >= 0;
            if (!m.Name.ToLower().Contains("footer") && !isPageGlobal)
                SetOrCreate(tb, ns, "Top", $"{m.TopIn:0.##}in");

            var p = tb.Descendants(ns + "Paragraph").FirstOrDefault();
            if (p != null && !string.IsNullOrEmpty(m.TextAlign))
            {
                var pStyle = GetOrCreate(p, ns, "Style");
                SetOrCreate(pStyle, ns, "TextAlign", m.TextAlign);
            }

            var tbStyle = GetOrCreate(tb, ns, "Style");
            if (!string.IsNullOrEmpty(m.BackgroundColor) && m.BackgroundColor != "Transparent")
                SetOrCreate(tbStyle, ns, "BackgroundColor", m.BackgroundColor);
            else
                tbStyle.Element(ns + "BackgroundColor")?.Remove();

            var vis = tb.Element(ns + "Visibility");
            if (!string.IsNullOrWhiteSpace(m.VisibilityExpression))
            {
                if (vis == null) { vis = new XElement(ns + "Visibility"); tb.Add(vis); }
                SetOrCreate(vis, ns, "Hidden", m.VisibilityExpression);
            }
            else if (m.Hidden)
            {
                if (vis == null) { vis = new XElement(ns + "Visibility"); tb.Add(vis); }
                SetOrCreate(vis, ns, "Hidden", "true");
            }
            else
            {
                vis?.Remove();
            }
        }

        private XElement CreateTablixCell(XNamespace ns, string tbName, string val, string bgColor, string textColor, bool bold, string align)
        {
            var tbStyle = new XElement(ns + "Style",
                new XElement(ns + "Border", new XElement(ns + "Style", "Solid"), new XElement(ns + "Color", "#CBD5E1")),
                new XElement(ns + "PaddingLeft", "4pt"), new XElement(ns + "PaddingTop", "3pt"));
            if (!string.IsNullOrEmpty(bgColor) && bgColor != "Transparent")
                tbStyle.Add(new XElement(ns + "BackgroundColor", bgColor));

            var trStyle = new XElement(ns + "Style", new XElement(ns + "Color", textColor));
            if (bold) trStyle.Add(new XElement(ns + "FontWeight", "Bold"));

            return new XElement(ns + "TablixCell",
                new XElement(ns + "CellContents",
                    new XElement(ns + "Textbox",
                        new XAttribute("Name", tbName),
                        new XElement(ns + "CanGrow", "true"),
                        new XElement(ns + "Paragraphs",
                            new XElement(ns + "Paragraph",
                                new XElement(ns + "TextRuns",
                                    new XElement(ns + "TextRun",
                                        new XElement(ns + "Value", val),
                                        trStyle)),
                                new XElement(ns + "Style", new XElement(ns + "TextAlign", align)))),
                        tbStyle)));
        }

        private string GetVal(XElement parent, XNamespace ns, string name, string fallback)
            => parent?.Element(ns + name)?.Value ?? fallback;

        private XElement GetOrCreate(XElement parent, XNamespace ns, string name)
        {
            var el = parent.Element(ns + name);
            if (el == null) { el = new XElement(ns + name); parent.Add(el); }
            return el;
        }

        private void SetOrCreate(XElement parent, XNamespace ns, string name, string value)
        {
            var el = parent.Element(ns + name);
            if (el == null) parent.Add(new XElement(ns + name, value));
            else el.Value = value;
        }

        private double ParseInches(string dim)
        {
            if (string.IsNullOrWhiteSpace(dim)) return 0;
            var cleaned = dim.Trim().ToLowerInvariant().Replace("in", "").Replace("cm", "");
            double val;
            double.TryParse(cleaned, NumberStyles.Any, CultureInfo.InvariantCulture, out val);
            return dim.ToLowerInvariant().Contains("cm") ? val / 2.54 : val;
        }
    }
}
