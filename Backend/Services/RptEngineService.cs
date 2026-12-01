using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using CrystalDecisions.CrystalReports.Engine;
using CrystalDecisions.ReportAppServer.ClientDoc;
using CrystalDecisions.ReportAppServer.ReportDefModel;
using CrystalDecisions.Shared;
using ReportDesignerAPI.Models;

namespace ReportDesignerAPI.Services
{
    public class RptEngineService
    {
        private const double TwipsPerInch = 1440.0;

        public RdlDocumentModel ParseRpt(string rptPath, string reportCode, string reportName, int currentVersion, bool isDraft)
        {
            var model = new RdlDocumentModel
            {
                ReportCode = reportCode,
                ReportName = reportName,
                ReportFormat = "RPT",
                CurrentVersion = currentVersion,
                IsDraft = isDraft,
                PageSetup = new RdlPageSetup
                {
                    PageWidth = "8.27in",
                    PageHeight = "11.69in",
                    LeftMargin = "0.35in",
                    RightMargin = "0.35in",
                    TopMargin = "0.4in",
                    BottomMargin = "0.4in",
                    BodyWidth = "7.5in",
                    Orientation = "Portrait"
                }
            };

            using (var rd = new CrystalDecisions.CrystalReports.Engine.ReportDocument())
            {
                rd.Load(rptPath);

                model.PageSetup.Orientation = rd.PrintOptions.PaperOrientation == PaperOrientation.Landscape
                    ? "Landscape"
                    : "Portrait";
                try
                {
                    var pm = rd.PrintOptions.PageMargins;
                    model.PageSetup.LeftMargin = $"{Math.Round(pm.leftMargin / TwipsPerInch, 2)}in";
                    model.PageSetup.RightMargin = $"{Math.Round(pm.rightMargin / TwipsPerInch, 2)}in";
                    model.PageSetup.TopMargin = $"{Math.Round(pm.topMargin / TwipsPerInch, 2)}in";
                    model.PageSetup.BottomMargin = $"{Math.Round(pm.bottomMargin / TwipsPerInch, 2)}in";
                }
                catch { }

                try
                {
                    model.SelectionFormula = rd.DataDefinition.RecordSelectionFormula ?? "";
                    int gIdx = 1;
                    foreach (CrystalDecisions.CrystalReports.Engine.Group grp in rd.DataDefinition.Groups)
                    {
                        model.Groups.Add(new ReportGroupModel
                        {
                            GroupNumber = gIdx++,
                            FieldName = grp.ConditionField?.Name ?? $"Group{gIdx}",
                            SortDirection = "Ascending",
                            KeepTogether = true
                        });
                    }
                    foreach (CrystalDecisions.CrystalReports.Engine.SortField sf in rd.DataDefinition.SortFields)
                    {
                        model.Sorts.Add(new ReportSortModel
                        {
                            FieldName = sf.Field?.Name ?? "",
                            Direction = sf.SortDirection == SortDirection.DescendingOrder ? "Descending" : "Ascending"
                        });
                    }
                }
                catch { }

                foreach (CrystalDecisions.CrystalReports.Engine.Area area in rd.ReportDefinition.Areas)
                {
                    foreach (CrystalDecisions.CrystalReports.Engine.Section sec in area.Sections)
                    {
                        var secModel = new RdlSectionModel
                        {
                            Name = FriendlySectionName(area.Kind, sec.Name),
                            Kind = area.Kind.ToString(),
                            HeightIn = Math.Max(0.28, Math.Round(sec.Height / TwipsPerInch, 2)),
                            Suppressed = sec.SectionFormat.EnableSuppress,
                            KeepTogether = sec.SectionFormat.EnableKeepTogether,
                            NewPageBefore = sec.SectionFormat.EnableNewPageBefore,
                            NewPageAfter = sec.SectionFormat.EnableNewPageAfter,
                            ResetPageNumberAfter = sec.SectionFormat.EnableResetPageNumberAfter,
                            PrintAtBottom = sec.SectionFormat.EnablePrintAtBottomOfPage,
                            SuppressBlankSection = sec.SectionFormat.EnableSuppressIfBlank,
                            UnderlayFollowing = sec.SectionFormat.EnableUnderlaySection,
                            BackgroundColor = sec.SectionFormat.BackgroundColor.A > 0
                                ? ColorTranslator.ToHtml(sec.SectionFormat.BackgroundColor)
                                : "Transparent"
                        };

                        foreach (CrystalDecisions.CrystalReports.Engine.ReportObject obj in sec.ReportObjects)
                        {
                            if (obj is CrystalDecisions.CrystalReports.Engine.TextObject txt)
                            {
                                var item = new RdlTextboxModel
                                {
                                    Name = txt.Name,
                                    ObjectType = "Text",
                                    SectionName = secModel.Name,
                                    LeftIn = Math.Round(txt.Left / TwipsPerInch, 2),
                                    TopIn = Math.Round(txt.Top / TwipsPerInch, 2),
                                    WidthIn = Math.Max(0.3, Math.Round(txt.Width / TwipsPerInch, 2)),
                                    HeightIn = Math.Max(0.18, Math.Round(txt.Height / TwipsPerInch, 2)),
                                    Value = txt.Text ?? "",
                                    FontFamily = txt.Font?.FontFamily?.Name ?? "Arial",
                                    FontSize = $"{(int)Math.Round(txt.Font?.Size ?? 10)}pt",
                                    FontWeight = (txt.Font?.Bold ?? false) ? "Bold" : "Normal",
                                    FontStyle = (txt.Font?.Italic ?? false) ? "Italic" : "Normal",
                                    Underline = txt.Font?.Underline ?? false,
                                    Color = ColorTranslator.ToHtml(txt.Color),
                                    BackgroundColor = txt.Border.BackgroundColor.A > 0 ? ColorTranslator.ToHtml(txt.Border.BackgroundColor) : "Transparent",
                                    BorderStyle = txt.Border.TopLineStyle != LineStyle.NoLine || txt.Border.BottomLineStyle != LineStyle.NoLine ? "Solid" : "None",
                                    TextAlign = MapAlignment(txt.ObjectFormat.HorizontalAlignment),
                                    Hidden = txt.ObjectFormat.EnableSuppress,
                                    CanGrow = txt.ObjectFormat.EnableCanGrow,
                                    CloseBorderOnPageBreak = txt.ObjectFormat.EnableCloseAtPageBreak
                                };
                                secModel.Items.Add(item);
                                model.Textboxes.Add(item);
                            }
                            else if (obj is CrystalDecisions.CrystalReports.Engine.FieldObject fld)
                            {
                                var dsName = fld.DataSource?.Name ?? fld.Name;
                                var isFormula = fld.DataSource?.Kind == FieldKind.FormulaField;
                                var item = new RdlTextboxModel
                                {
                                    Name = fld.Name,
                                    ObjectType = isFormula ? "Formula" : "Field",
                                    SectionName = secModel.Name,
                                    LeftIn = Math.Round(fld.Left / TwipsPerInch, 2),
                                    TopIn = Math.Round(fld.Top / TwipsPerInch, 2),
                                    WidthIn = Math.Max(0.3, Math.Round(fld.Width / TwipsPerInch, 2)),
                                    HeightIn = Math.Max(0.18, Math.Round(fld.Height / TwipsPerInch, 2)),
                                    Value = isFormula ? $"{{@{dsName}}}" : $"{{{dsName}}}",
                                    FontFamily = fld.Font?.FontFamily?.Name ?? "Arial",
                                    FontSize = $"{(int)Math.Round(fld.Font?.Size ?? 9)}pt",
                                    FontWeight = (fld.Font?.Bold ?? false) ? "Bold" : "Normal",
                                    FontStyle = (fld.Font?.Italic ?? false) ? "Italic" : "Normal",
                                    Underline = fld.Font?.Underline ?? false,
                                    Color = ColorTranslator.ToHtml(fld.Color),
                                    BackgroundColor = "Transparent",
                                    BorderStyle = "None",
                                    TextAlign = MapAlignment(fld.ObjectFormat.HorizontalAlignment),
                                    Hidden = fld.ObjectFormat.EnableSuppress,
                                    CanGrow = fld.ObjectFormat.EnableCanGrow,
                                    CloseBorderOnPageBreak = fld.ObjectFormat.EnableCloseAtPageBreak
                                };
                                secModel.Items.Add(item);
                                model.Textboxes.Add(item);
                                if (!model.AvailableFields.Contains(dsName))
                                    model.AvailableFields.Add(dsName);
                            }
                            else if (obj is CrystalDecisions.CrystalReports.Engine.LineObject line)
                            {
                                var item = new RdlTextboxModel
                                {
                                    Name = line.Name,
                                    ObjectType = "Line",
                                    SectionName = secModel.Name,
                                    LeftIn = Math.Round(line.Left / TwipsPerInch, 2),
                                    TopIn = Math.Round(line.Top / TwipsPerInch, 2),
                                    WidthIn = Math.Max(0.4, Math.Round((line.Right - line.Left) / TwipsPerInch, 2)),
                                    HeightIn = 0.04,
                                    Value = "",
                                    Color = ColorTranslator.ToHtml(line.LineColor),
                                    BackgroundColor = "Transparent",
                                    BorderStyle = "Solid",
                                    Hidden = line.ObjectFormat.EnableSuppress
                                };
                                secModel.Items.Add(item);
                                model.Textboxes.Add(item);
                            }
                        }

                        model.Sections.Add(secModel);
                    }
                }
            }

            return model;
        }

        private string FriendlySectionName(AreaSectionKind kind, string rawName)
        {
            switch (kind)
            {
                case AreaSectionKind.ReportHeader: return "Report Header";
                case AreaSectionKind.PageHeader: return "Page Header";
                case AreaSectionKind.GroupHeader: return "Group Header #1";
                case AreaSectionKind.Detail: return "Details";
                case AreaSectionKind.GroupFooter: return "Group Footer #1";
                case AreaSectionKind.ReportFooter: return "Report Footer";
                case AreaSectionKind.PageFooter: return "Page Footer";
                default: return rawName;
            }
        }

        public byte[] ApplyModelToRptBytes(string sourceRptPath, RdlDocumentModel model)
        {
            var tempOut = Path.Combine(Path.GetTempPath(), $"poc_edit_{Guid.NewGuid():N}.rpt");
            try
            {
                using (var rd = new CrystalDecisions.CrystalReports.Engine.ReportDocument())
                {
                    rd.Load(sourceRptPath);

                    if (model?.PageSetup != null)
                    {
                        rd.PrintOptions.PaperOrientation = model.PageSetup.Orientation == "Landscape"
                            ? PaperOrientation.Landscape
                            : PaperOrientation.Portrait;
                    }

                    var allItems = model?.Sections?.SelectMany(s => s.Items).ToList()
                                   ?? model?.Textboxes
                                   ?? new List<RdlTextboxModel>();

                    var existingNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                    foreach (CrystalDecisions.CrystalReports.Engine.Section sec in rd.ReportDefinition.Sections)
                    {
                        var secMatch = model?.Sections?.FirstOrDefault(s =>
                            string.Equals(s.Name, sec.Name, StringComparison.OrdinalIgnoreCase) ||
                            s.Items.Any(i => sec.ReportObjects.Cast<CrystalDecisions.CrystalReports.Engine.ReportObject>().Any(ro => ro.Name == i.Name)));
                        if (secMatch != null)
                        {
                            try
                            {
                                sec.Height = Math.Max(200, (int)(secMatch.HeightIn * TwipsPerInch));
                                sec.SectionFormat.EnableSuppress = secMatch.Suppressed;
                                sec.SectionFormat.EnableKeepTogether = secMatch.KeepTogether;
                                sec.SectionFormat.EnableNewPageBefore = secMatch.NewPageBefore;
                                sec.SectionFormat.EnableNewPageAfter = secMatch.NewPageAfter;
                                sec.SectionFormat.EnableResetPageNumberAfter = secMatch.ResetPageNumberAfter;
                                sec.SectionFormat.EnablePrintAtBottomOfPage = secMatch.PrintAtBottom;
                                sec.SectionFormat.EnableSuppressIfBlank = secMatch.SuppressBlankSection;
                                sec.SectionFormat.EnableUnderlaySection = secMatch.UnderlayFollowing;
                                if (!string.IsNullOrEmpty(secMatch.BackgroundColor) && secMatch.BackgroundColor != "Transparent")
                                    sec.SectionFormat.BackgroundColor = ColorTranslator.FromHtml(secMatch.BackgroundColor);
                            }
                            catch { }
                        }

                        foreach (CrystalDecisions.CrystalReports.Engine.ReportObject obj in sec.ReportObjects)
                        {
                            existingNames.Add(obj.Name);
                            if (obj is CrystalDecisions.CrystalReports.Engine.LineObject) continue;
                            var m = allItems.FirstOrDefault(t => t.Name == obj.Name);
                            if (m == null) continue;

                            obj.Left = (int)(m.LeftIn * TwipsPerInch);
                            obj.Top = (int)(m.TopIn * TwipsPerInch);
                            obj.Width = (int)(m.WidthIn * TwipsPerInch);
                            obj.Height = (int)(m.HeightIn * TwipsPerInch);
                            obj.ObjectFormat.EnableSuppress = m.Hidden;
                            obj.ObjectFormat.HorizontalAlignment = UnmapAlignment(m.TextAlign);
                            try
                            {
                                obj.ObjectFormat.EnableCanGrow = m.CanGrow;
                                obj.ObjectFormat.EnableCloseAtPageBreak = m.CloseBorderOnPageBreak;
                            }
                            catch { }

                            if (obj is CrystalDecisions.CrystalReports.Engine.TextObject txt)
                            {
                                txt.Text = m.Value ?? "";
                                if (!string.IsNullOrEmpty(m.Color))
                                {
                                    try { txt.Color = ColorTranslator.FromHtml(m.Color); } catch { }
                                }
                                float size = 10f;
                                float.TryParse((m.FontSize ?? "10pt").Replace("pt", ""), out size);
                                var style = FontStyle.Regular;
                                if (m.FontWeight == "Bold") style |= FontStyle.Bold;
                                if (m.FontStyle == "Italic") style |= FontStyle.Italic;
                                if (m.Underline) style |= FontStyle.Underline;
                                try { txt.ApplyFont(new System.Drawing.Font(m.FontFamily ?? "Arial", size > 0 ? size : 10f, style)); } catch { }
                            }
                        }
                    }

                    // If newly added items exist and in-process RAS (CR 13.0+) is available, add them via ReportClientDocument
                    var newItems = allItems.Where(i => !existingNames.Contains(i.Name)).ToList();
                    if (newItems.Count > 0)
                    {
                        try
                        {
                            ISCDReportClientDocument rcd = rd.ReportClientDocument;
                            string tableAlias = rd.Database.Tables.Count > 0 ? rd.Database.Tables[0].Name : "Table";
                            var rasArea = rcd.ReportDefController.ReportDefinition.DetailArea;
                            var rasSec = rasArea.Sections[0];
                            foreach (var ni in newItems)
                            {
                                if (ni.ObjectType == "Field" || ni.ObjectType == "Formula")
                                {
                                    var fld = new CrystalDecisions.ReportAppServer.ReportDefModel.FieldObject();
                                    fld.Name = ni.Name;
                                    fld.Left = (int)(ni.LeftIn * TwipsPerInch);
                                    fld.Top = (int)(ni.TopIn * TwipsPerInch);
                                    fld.Width = (int)(ni.WidthIn * TwipsPerInch);
                                    fld.Height = (int)(ni.HeightIn * TwipsPerInch);
                                    var rawField = (ni.Value ?? ni.Name).Trim('{', '}');
                                    fld.DataSourceName = rawField.Contains(".") ? "{" + rawField + "}" : "{" + tableAlias + "." + rawField + "}";
                                    rcd.ReportDefController.ReportObjectController.Add(fld, rasSec, -1);
                                }
                                else
                                {
                                    var rasTxt = new CrystalDecisions.ReportAppServer.ReportDefModel.TextObject();
                                    rasTxt.Name = ni.Name;
                                    rasTxt.Left = (int)(ni.LeftIn * TwipsPerInch);
                                    rasTxt.Top = (int)(ni.TopIn * TwipsPerInch);
                                    rasTxt.Width = (int)(ni.WidthIn * TwipsPerInch);
                                    rasTxt.Height = (int)(ni.HeightIn * TwipsPerInch);
                                    var p = new Paragraph();
                                    var te = new ParagraphTextElement { Text = ni.Value ?? "Text" };
                                    p.ParagraphElements.Add(te);
                                    rasTxt.Paragraphs.Add(p);
                                    rcd.ReportDefController.ReportObjectController.Add(rasTxt, rasSec, -1);
                                }
                            }
                            rcd.SaveAs(Path.GetFileName(tempOut), Path.GetDirectoryName(tempOut), (int)CdReportClientDocumentSaveAsOptionsEnum.cdReportClientDocumentSaveAsOverwriteExisting);
                            return File.ReadAllBytes(tempOut);
                        }
                        catch (InvalidOperationException)
                        {
                            // CR 10.5 without RAS server: fall through to standard ReportDocument.SaveAs for existing objects
                        }
                    }

                    rd.SaveAs(tempOut, true);
                }

                return File.ReadAllBytes(tempOut);
            }
            finally
            {
                if (File.Exists(tempOut)) File.Delete(tempOut);
            }
        }

        public byte[] ExportPdf(string rptPath)
        {
            using (var rd = new CrystalDecisions.CrystalReports.Engine.ReportDocument())
            {
                rd.Load(rptPath);
                using (var stream = rd.ExportToStream(ExportFormatType.PortableDocFormat))
                using (var ms = new MemoryStream())
                {
                    stream.CopyTo(ms);
                    return ms.ToArray();
                }
            }
        }

        private string MapAlignment(Alignment align)
        {
            switch (align)
            {
                case Alignment.HorizontalCenterAlign: return "Center";
                case Alignment.RightAlign: return "Right";
                default: return "Left";
            }
        }

        private Alignment UnmapAlignment(string align)
        {
            switch (align)
            {
                case "Center": return Alignment.HorizontalCenterAlign;
                case "Right": return Alignment.RightAlign;
                default: return Alignment.LeftAlign;
            }
        }
    }
}
