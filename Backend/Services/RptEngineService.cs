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
                model.RptVersion = DetectRptVersion(rptPath);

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
                    model.GroupSelectionFormula = rd.DataDefinition.GroupSelectionFormula ?? "";
                    foreach (CrystalDecisions.CrystalReports.Engine.FormulaFieldDefinition ff in rd.DataDefinition.FormulaFields)
                    {
                        model.FormulaFields.Add(new FormulaFieldModel
                        {
                            Name = ff.Name ?? "",
                            Text = ff.Text ?? ""
                        });
                    }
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
                                    BorderStyle = line.LineStyle == LineStyle.DashLine ? "Dashed"
                                                : line.LineStyle == LineStyle.DotLine ? "Dotted"
                                                : line.LineStyle == LineStyle.NoLine ? "None" : "Solid",
                                    LineWidthPt = line.LineThickness <= 10 ? 0.5 : Math.Round(line.LineThickness / 20.0, 2),
                                    MoveToBottom = line.EnableExtendToBottomOfSection,
                                    Hidden = line.ObjectFormat.EnableSuppress
                                };
                                secModel.Items.Add(item);
                                model.Textboxes.Add(item);
                            }
                        }

                        model.Sections.Add(secModel);
                    }
                }

                // Extract full TTX / Database table schema, Parameters, and Running Totals
                try
                {
                    var usedNames = new HashSet<string>(model.AvailableFields, StringComparer.OrdinalIgnoreCase);
                    if (rd.Database != null && rd.Database.Tables != null)
                    {
                        foreach (CrystalDecisions.CrystalReports.Engine.Table tbl in rd.Database.Tables)
                        {
                            if (string.IsNullOrEmpty(model.DataSetName) && !string.IsNullOrEmpty(tbl.Name))
                                model.DataSetName = tbl.Name;

                            if (tbl.Fields == null) continue;
                            foreach (CrystalDecisions.CrystalReports.Engine.DatabaseFieldDefinition df in tbl.Fields)
                            {
                                var fn = df.Name ?? "";
                                if (string.IsNullOrEmpty(fn)) continue;
                                if (!model.TtxFields.Any(x => string.Equals(x.Name, fn, StringComparison.OrdinalIgnoreCase)))
                                {
                                    model.TtxFields.Add(new TtxFieldModel
                                    {
                                        Name = fn,
                                        DataType = df.ValueType.ToString().Replace("Field", ""),
                                        Length = "",
                                        IsUsedInReport = usedNames.Contains(fn)
                                    });
                                }
                                if (!model.AvailableFields.Contains(fn))
                                    model.AvailableFields.Add(fn);
                            }
                        }
                    }

                    if (rd.DataDefinition?.ParameterFields != null)
                    {
                        foreach (CrystalDecisions.CrystalReports.Engine.ParameterFieldDefinition pf in rd.DataDefinition.ParameterFields)
                        {
                            var pn = pf.Name ?? "";
                            if (string.IsNullOrEmpty(pn) || pf.IsLinked()) continue;
                            if (!model.Parameters.Any(p => string.Equals(p.Name, pn, StringComparison.OrdinalIgnoreCase)))
                            {
                                model.Parameters.Add(new ReportParameterModel
                                {
                                    Name = pn,
                                    DataType = pf.ValueType.ToString().Replace("Field", ""),
                                    PromptText = pf.PromptText ?? pn
                                });
                            }
                        }
                    }

                    if (rd.DataDefinition?.RunningTotalFields != null)
                    {
                        foreach (CrystalDecisions.CrystalReports.Engine.RunningTotalFieldDefinition rt in rd.DataDefinition.RunningTotalFields)
                        {
                            var rn = rt.Name ?? "";
                            if (string.IsNullOrEmpty(rn)) continue;
                            if (!model.RunningTotals.Any(r => string.Equals(r.Name, rn, StringComparison.OrdinalIgnoreCase)))
                            {
                                model.RunningTotals.Add(new RunningTotalModel
                                {
                                    Name = rn,
                                    FieldName = rt.SummarizedField?.Name ?? "",
                                    SummaryType = rt.Operation.ToString(),
                                    ResetOn = rt.ResetConditionType.ToString().Contains("Group") ? "Group"
                                            : rt.ResetConditionType.ToString().Contains("Never") ? "Never" : "Record"
                                });
                            }
                        }
                    }
                }
                catch { }
            }

            return model;
        }

        private static T RunOnSta<T>(Func<T> func)
        {
            T result = default(T);
            Exception captured = null;
            var t = new System.Threading.Thread(() =>
            {
                try { result = func(); }
                catch (Exception ex) { captured = ex; }
            });
            t.SetApartmentState(System.Threading.ApartmentState.STA);
            t.Start();
            t.Join();
            if (captured != null) throw captured;
            return result;
        }

        private string DetectRptVersion(string rptPath)
        {
            return RunOnSta(() =>
            {
                dynamic app = null;
                dynamic rpt = null;
                try
                {
                    var rdcType = Type.GetTypeFromProgID("CrystalDesignRunTime.Application");
                    if (rdcType != null)
                    {
                        app = Activator.CreateInstance(rdcType);
                        rpt = app.OpenReport(rptPath);
                        if (rpt != null) return "8.5";
                    }
                }
                catch { }
                finally
                {
                    try { if (rpt != null) System.Runtime.InteropServices.Marshal.FinalReleaseComObject(rpt); } catch { }
                    try { if (app != null) System.Runtime.InteropServices.Marshal.FinalReleaseComObject(app); } catch { }
                }
                return "10.5+";
            });
        }

        private bool TryApplyWithCr85Rdc(string sourceRptPath, RdlDocumentModel model, string tempOut)
        {
            return RunOnSta(() =>
            {
                var rdcType = Type.GetTypeFromProgID("CrystalDesignRunTime.Application");
                if (rdcType == null) return false;

                dynamic app = null;
                dynamic rpt = null;
                string tempTtxPath = null;
                try
                {
                    app = Activator.CreateInstance(rdcType);
                    rpt = app.OpenReport(sourceRptPath);

                    if (!string.IsNullOrWhiteSpace(model.UploadedTtxContent))
                    {
                        try
                        {
                            tempTtxPath = Path.Combine(Path.GetTempPath(), $"poc_ttx_{Guid.NewGuid():N}.ttx");
                            File.WriteAllText(tempTtxPath, model.UploadedTtxContent);
                            if ((int)rpt.Database.Tables.Count > 0)
                            {
                                rpt.Database.Tables.Item(1).Location = tempTtxPath;
                                rpt.Database.Verify();
                            }
                        }
                        catch { }
                    }

                string tableAlias = "Table";
                try
                {
                    if (rpt.Database.Tables.Count > 0)
                        tableAlias = (string)rpt.Database.Tables.Item(1).Name;
                }
                catch { }

                var allItems = model.Sections?.SelectMany(s => s.Items).ToList()
                               ?? model.Textboxes
                               ?? new List<RdlTextboxModel>();
                var existingNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

                int secCount = (int)rpt.Sections.Count;
                for (int si = 1; si <= secCount; si++)
                {
                    dynamic sec = rpt.Sections.Item(si);
                    string secName = "";
                    try { secName = (string)sec.Name; } catch { }

                    RdlSectionModel secMatch = null;
                    if (model.Sections != null && si - 1 < model.Sections.Count)
                        secMatch = model.Sections[si - 1];

                    if (secMatch != null)
                    {
                        try
                        {
                            sec.Height = Math.Max(200, (int)(secMatch.HeightIn * TwipsPerInch));
                            sec.Suppress = secMatch.Suppressed;
                        }
                        catch { }
                    }

                    var targetNames = new HashSet<string>(
                        (secMatch?.Items ?? new List<RdlTextboxModel>()).Select(i => i.Name ?? ""),
                        StringComparer.OrdinalIgnoreCase);

                    int objCount = (int)sec.ReportObjects.Count;
                    for (int oi = objCount; oi >= 1; oi--)
                    {
                        dynamic obj = sec.ReportObjects.Item(oi);
                        string oName = "";
                        try { oName = (string)obj.Name; } catch { }

                        if (secMatch != null && !string.IsNullOrEmpty(oName) && !targetNames.Contains(oName))
                        {
                            try { sec.DeleteObject(obj); } catch { }
                            continue;
                        }

                        if (!string.IsNullOrEmpty(oName)) existingNames.Add(oName);
                        var m = secMatch?.Items.FirstOrDefault(t => string.Equals(t.Name, oName, StringComparison.OrdinalIgnoreCase))
                                ?? allItems.FirstOrDefault(t => string.Equals(t.Name, oName, StringComparison.OrdinalIgnoreCase));
                        if (m == null) continue;

                        try
                        {
                            obj.Left = (int)(m.LeftIn * TwipsPerInch);
                            obj.Top = (int)(m.TopIn * TwipsPerInch);
                            obj.Width = Math.Max(100, (int)(m.WidthIn * TwipsPerInch));
                            obj.Height = Math.Max(40, (int)(m.HeightIn * TwipsPerInch));
                            obj.Suppress = m.Hidden;
                        }
                        catch { }

                        try
                        {
                            // LineObject formatting (Hairline = 0 twips, else pt * 20 twips)
                            int kind = (int)obj.Kind;
                            if (kind == 4) // crLineObject
                            {
                                obj.LineThickness = m.LineWidthPt <= 0.5 ? 0 : (int)(m.LineWidthPt * 20);
                                obj.LineStyle = m.BorderStyle == "Dashed" ? 2
                                              : m.BorderStyle == "Dotted" ? 3
                                              : m.BorderStyle == "None" ? 0 : 1;
                                if (!string.IsNullOrEmpty(m.Color))
                                {
                                    var c = ColorTranslator.FromHtml(m.Color);
                                    obj.LineColor = (uint)ColorTranslator.ToOle(c);
                                }
                                try { obj.ExtendToBottomOfSection = m.MoveToBottom; } catch { }
                            }
                        }
                        catch { }

                        try
                        {
                            // TextObject has SetText; FieldObject does not
                            obj.SetText(m.Value ?? "");
                        }
                        catch { }
                    }

                    // Add newly dragged/inserted items belonging to this section
                    if (secMatch != null)
                    {
                        foreach (var ni in secMatch.Items.Where(x => !existingNames.Contains(x.Name)))
                        {
                            int leftTw = (int)(ni.LeftIn * TwipsPerInch);
                            int topTw = (int)(ni.TopIn * TwipsPerInch);
                            int wTw = Math.Max(200, (int)(ni.WidthIn * TwipsPerInch));
                            int hTw = Math.Max(150, (int)(ni.HeightIn * TwipsPerInch));
                            try
                            {
                                if (ni.ObjectType == "Line")
                                {
                                    dynamic addedLine = sec.AddLineObject(leftTw, topTw, leftTw + wTw, topTw, Type.Missing);
                                    try
                                    {
                                        addedLine.LineThickness = ni.LineWidthPt <= 0.5 ? 0 : (int)(ni.LineWidthPt * 20);
                                        addedLine.LineStyle = ni.BorderStyle == "Dashed" ? 2
                                                            : ni.BorderStyle == "Dotted" ? 3
                                                            : ni.BorderStyle == "None" ? 0 : 1;
                                        if (!string.IsNullOrEmpty(ni.Color))
                                        {
                                            var c = ColorTranslator.FromHtml(ni.Color);
                                            addedLine.LineColor = (uint)ColorTranslator.ToOle(c);
                                        }
                                        addedLine.Suppress = ni.Hidden;
                                        addedLine.ExtendToBottomOfSection = ni.MoveToBottom;
                                    }
                                    catch { }
                                }
                                else if (ni.ObjectType == "Field" || (ni.ObjectType == "Formula" && (ni.Value ?? "").Trim().StartsWith("{@")))
                                {
                                    var rawField = (ni.Value ?? ni.Name).Trim('{', '}');
                                    var expr = rawField.StartsWith("@") || rawField.StartsWith("#") || rawField.StartsWith("?") || rawField.Contains(".")
                                        ? "{" + rawField + "}"
                                        : "{" + tableAlias + "." + rawField + "}";
                                    dynamic added = sec.AddFieldObject(expr, leftTw, topTw);
                                    added.Width = wTw;
                                    added.Height = hTw;
                                }
                                else
                                {
                                    dynamic added = sec.AddTextObject(ni.Value ?? "Text", leftTw, topTw, Type.Missing);
                                    added.Width = wTw;
                                    added.Height = hTw;
                                }
                                existingNames.Add(ni.Name);
                            }
                            catch { }
                        }
                    }
                }

                if (model.FormulaFields != null && model.FormulaFields.Count > 0)
                {
                    foreach (var ff in model.FormulaFields)
                    {
                        if (string.IsNullOrWhiteSpace(ff.Name)) continue;
                        try
                        {
                            bool updated = false;
                            for (int fi = 1; fi <= (int)rpt.FormulaFields.Count; fi++)
                            {
                                dynamic existingFf = rpt.FormulaFields.Item(fi);
                                string eName = "";
                                try { eName = ((string)existingFf.FormulaFieldName ?? "").TrimStart('@'); } catch { }
                                if (string.Equals(eName, ff.Name.TrimStart('@'), StringComparison.OrdinalIgnoreCase))
                                {
                                    existingFf.Text = ff.Text ?? "";
                                    updated = true;
                                    break;
                                }
                            }
                            if (!updated)
                            {
                                rpt.FormulaFields.Add(ff.Name.TrimStart('@'), ff.Text ?? "\"\"");
                            }
                        }
                        catch { }
                    }
                }

                // Helper to find a DatabaseFieldDefinition or FormulaFieldDefinition by name for RunningTotal binding
                Func<string, dynamic> findCrField = (fieldName) =>
                {
                    if (string.IsNullOrWhiteSpace(fieldName)) return null;
                    var clean = fieldName.Trim().Trim('{', '}');
                    if (clean.StartsWith("@"))
                    {
                        var fn = clean.TrimStart('@');
                        try
                        {
                            for (int fi = 1; fi <= (int)rpt.FormulaFields.Count; fi++)
                            {
                                dynamic fobj = rpt.FormulaFields.Item(fi);
                                string en = "";
                                try { en = ((string)fobj.FormulaFieldName ?? "").TrimStart('@'); } catch { }
                                if (string.Equals(en, fn, StringComparison.OrdinalIgnoreCase)) return fobj;
                            }
                        }
                        catch { }
                    }
                    var dotIdx = clean.IndexOf('.');
                    var shortName = dotIdx >= 0 ? clean.Substring(dotIdx + 1) : clean;
                    try
                    {
                        for (int ti = 1; ti <= (int)rpt.Database.Tables.Count; ti++)
                        {
                            dynamic tbl = rpt.Database.Tables.Item(ti);
                            for (int fi = 1; fi <= (int)tbl.Fields.Count; fi++)
                            {
                                dynamic df = tbl.Fields.Item(fi);
                                string dn = "";
                                try { dn = (string)df.Name ?? ""; } catch { }
                                if (string.Equals(dn, shortName, StringComparison.OrdinalIgnoreCase) ||
                                    string.Equals(dn, clean, StringComparison.OrdinalIgnoreCase))
                                    return df;
                            }
                        }
                    }
                    catch { }
                    return null;
                };

                // Persist Parameter Fields
                if (model.Parameters != null && model.Parameters.Count > 0)
                {
                    foreach (var p in model.Parameters)
                    {
                        if (string.IsNullOrWhiteSpace(p.Name)) continue;
                        try
                        {
                            bool exists = false;
                            for (int pi = 1; pi <= (int)rpt.ParameterFields.Count; pi++)
                            {
                                dynamic ep = rpt.ParameterFields.Item(pi);
                                string en = "";
                                try { en = ((string)ep.ParameterFieldName ?? "").TrimStart('?'); } catch { }
                                if (string.Equals(en, p.Name.TrimStart('?'), StringComparison.OrdinalIgnoreCase)) { exists = true; break; }
                            }
                            if (!exists)
                            {
                                // CRFieldValueType: Number=7, Currency=8, Boolean=9, Date=10, String=12
                                int crType = string.Equals(p.DataType, "Number", StringComparison.OrdinalIgnoreCase) ? 7
                                           : string.Equals(p.DataType, "Boolean", StringComparison.OrdinalIgnoreCase) ? 9
                                           : string.Equals(p.DataType, "Date", StringComparison.OrdinalIgnoreCase) ? 10 : 12;
                                dynamic addedP = rpt.ParameterFields.Add(p.Name.TrimStart('?'), crType);
                                if (!string.IsNullOrEmpty(p.PromptText))
                                    try { addedP.Prompt = p.PromptText; } catch { }
                            }
                        }
                        catch { }
                    }
                }

                // Persist Running Total Fields
                if (model.RunningTotals != null && model.RunningTotals.Count > 0)
                {
                    foreach (var rt in model.RunningTotals)
                    {
                        if (string.IsNullOrWhiteSpace(rt.Name)) continue;
                        try
                        {
                            bool exists = false;
                            for (int ri = 1; ri <= (int)rpt.RunningTotalFields.Count; ri++)
                            {
                                dynamic er = rpt.RunningTotalFields.Item(ri);
                                string en = "";
                                try { en = ((string)er.RunningTotalFieldName ?? "").TrimStart('#'); } catch { }
                                if (string.Equals(en, rt.Name.TrimStart('#'), StringComparison.OrdinalIgnoreCase)) { exists = true; break; }
                            }
                            if (!exists)
                            {
                                dynamic addedRt = rpt.RunningTotalFields.Add(rt.Name.TrimStart('#'));
                                var sumFld = findCrField(rt.FieldName);
                                if (sumFld != null) addedRt.SetSummarizedField(sumFld);

                                // CRSummaryType: Sum=0, Average=1, Maximum=4, Minimum=5, Count=6, DistinctCount=9
                                int st = string.Equals(rt.SummaryType, "Average", StringComparison.OrdinalIgnoreCase) ? 1
                                       : string.Equals(rt.SummaryType, "Max", StringComparison.OrdinalIgnoreCase) || string.Equals(rt.SummaryType, "Maximum", StringComparison.OrdinalIgnoreCase) ? 4
                                       : string.Equals(rt.SummaryType, "Min", StringComparison.OrdinalIgnoreCase) || string.Equals(rt.SummaryType, "Minimum", StringComparison.OrdinalIgnoreCase) ? 5
                                       : string.Equals(rt.SummaryType, "Count", StringComparison.OrdinalIgnoreCase) ? 6
                                       : string.Equals(rt.SummaryType, "DistinctCount", StringComparison.OrdinalIgnoreCase) ? 9 : 0;
                                addedRt.SummaryType = st;

                                // Evaluate condition
                                if (rt.EvaluateMode == "field" && !string.IsNullOrEmpty(rt.EvaluateField))
                                {
                                    var ef = findCrField(rt.EvaluateField);
                                    if (ef != null) addedRt.SetEvaluateConditionField(ef);
                                }
                                else if (rt.EvaluateMode == "group")
                                {
                                    int gNum = 1;
                                    if (model.Groups != null && !string.IsNullOrEmpty(rt.EvaluateGroup))
                                    {
                                        var g = model.Groups.FirstOrDefault(x => string.Equals(x.FieldName, rt.EvaluateGroup, StringComparison.OrdinalIgnoreCase));
                                        if (g != null && g.GroupNumber > 0) gNum = g.GroupNumber;
                                    }
                                    try { addedRt.EvaluateGroupNumber = (short)gNum; } catch { }
                                }
                                else if (rt.EvaluateMode == "formula" && !string.IsNullOrEmpty(rt.EvaluateFormula))
                                {
                                    try { addedRt.EvaluateConditionFormula = rt.EvaluateFormula; } catch { }
                                }
                                else
                                {
                                    try { addedRt.SetNoEvaluateCondition(); } catch { }
                                }

                                // Reset condition
                                if (rt.ResetMode == "field" && !string.IsNullOrEmpty(rt.ResetField))
                                {
                                    var rf = findCrField(rt.ResetField);
                                    if (rf != null) addedRt.SetResetConditionField(rf);
                                }
                                else if (rt.ResetMode == "group" || rt.ResetOn == "Group")
                                {
                                    int gNum = 1;
                                    var gTarget = rt.ResetGroup;
                                    if (model.Groups != null && !string.IsNullOrEmpty(gTarget))
                                    {
                                        var g = model.Groups.FirstOrDefault(x => string.Equals(x.FieldName, gTarget, StringComparison.OrdinalIgnoreCase));
                                        if (g != null && g.GroupNumber > 0) gNum = g.GroupNumber;
                                    }
                                    try { addedRt.ResetGroupNumber = (short)gNum; } catch { }
                                }
                                else if (rt.ResetMode == "formula" && !string.IsNullOrEmpty(rt.ResetFormula))
                                {
                                    try { addedRt.ResetConditionFormula = rt.ResetFormula; } catch { }
                                }
                                else
                                {
                                    try { addedRt.SetNoResetCondition(); } catch { }
                                }
                            }
                        }
                        catch { }
                    }
                }

                if (!string.IsNullOrEmpty(model.SelectionFormula))
                {
                    try { rpt.RecordSelectionFormula = model.SelectionFormula; } catch { }
                }
                if (!string.IsNullOrEmpty(model.GroupSelectionFormula))
                {
                    try { rpt.GroupSelectionFormula = model.GroupSelectionFormula; } catch { }
                }

                rpt.Save(tempOut);
                return File.Exists(tempOut);
            }
            catch (Exception ex)
            {
                try { File.WriteAllText(@"C:\SVNData\ReportDesignerPOC\App_Data\cr85_error.txt", DateTime.Now + "\r\n" + ex); } catch { }
                return false;
            }
            finally
            {
                try { if (!string.IsNullOrEmpty(tempTtxPath) && File.Exists(tempTtxPath)) File.Delete(tempTtxPath); } catch { }
                try { if (rpt != null) System.Runtime.InteropServices.Marshal.FinalReleaseComObject(rpt); } catch { }
                try { if (app != null) System.Runtime.InteropServices.Marshal.FinalReleaseComObject(app); } catch { }
            }
            });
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
            var tempIn = Path.Combine(Path.GetTempPath(), $"poc_src_{Guid.NewGuid():N}.rpt");
            var tempOut = Path.Combine(Path.GetTempPath(), $"poc_edit_{Guid.NewGuid():N}.rpt");
            try
            {
                using (var src = new FileStream(sourceRptPath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
                using (var dst = File.Create(tempIn))
                {
                    src.CopyTo(dst);
                }

                var isNewerRpt = !string.IsNullOrEmpty(model?.RptVersion) && model.RptVersion != "8.5";
                if (model != null && !isNewerRpt && TryApplyWithCr85Rdc(tempIn, model, tempOut))
                {
                    return File.ReadAllBytes(tempOut);
                }

                using (var rd = new CrystalDecisions.CrystalReports.Engine.ReportDocument())
                {
                    rd.Load(tempIn);

                    if (model?.PageSetup != null)
                    {
                        rd.PrintOptions.PaperOrientation = model.PageSetup.Orientation == "Landscape"
                            ? PaperOrientation.Landscape
                            : PaperOrientation.Portrait;
                    }

                    if (!string.IsNullOrEmpty(model?.SelectionFormula))
                    {
                        try { rd.RecordSelectionFormula = model.SelectionFormula; } catch { }
                    }
                    if (!string.IsNullOrEmpty(model?.GroupSelectionFormula))
                    {
                        try { rd.DataDefinition.GroupSelectionFormula = model.GroupSelectionFormula; } catch { }
                    }
                    if (model?.FormulaFields != null)
                    {
                        foreach (var ff in model.FormulaFields)
                        {
                            if (string.IsNullOrWhiteSpace(ff.Name)) continue;
                            try
                            {
                                var fn = ff.Name.TrimStart('@');
                                foreach (CrystalDecisions.CrystalReports.Engine.FormulaFieldDefinition df in rd.DataDefinition.FormulaFields)
                                {
                                    if (string.Equals(df.Name, fn, StringComparison.OrdinalIgnoreCase))
                                    {
                                        df.Text = ff.Text ?? "";
                                        break;
                                    }
                                }
                            }
                            catch { }
                        }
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
                if (File.Exists(tempIn)) try { File.Delete(tempIn); } catch { }
                if (File.Exists(tempOut)) try { File.Delete(tempOut); } catch { }
            }
        }

        public byte[] ExportPdf(string rptPath)
        {
            var tempIn = Path.Combine(Path.GetTempPath(), $"poc_pdfsrc_{Guid.NewGuid():N}.rpt");
            try
            {
                using (var src = new FileStream(rptPath, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
                using (var dst = File.Create(tempIn))
                {
                    src.CopyTo(dst);
                }

                try
                {
                    using (var rd = new CrystalDecisions.CrystalReports.Engine.ReportDocument())
                    {
                        rd.Load(tempIn);
                        using (var stream = rd.ExportToStream(ExportFormatType.PortableDocFormat))
                        using (var ms = new MemoryStream())
                        {
                            stream.CopyTo(ms);
                            return ms.ToArray();
                        }
                    }
                }
                catch
                {
                    var cr85Pdf = TryExportPdfWithCr85Rdc(tempIn);
                    if (cr85Pdf != null && cr85Pdf.Length > 0) return cr85Pdf;
                    throw;
                }
            }
            finally
            {
                if (File.Exists(tempIn)) try { File.Delete(tempIn); } catch { }
            }
        }

        private byte[] TryExportPdfWithCr85Rdc(string rptPath)
        {
            return RunOnSta(() =>
            {
                var rdcType = Type.GetTypeFromProgID("CrystalDesignRunTime.Application");
                if (rdcType == null) return null;

            var pdfOut = Path.Combine(Path.GetTempPath(), $"poc_cr85_{Guid.NewGuid():N}.pdf");
            dynamic app = null;
            dynamic rpt = null;
            try
            {
                app = Activator.CreateInstance(rdcType);
                rpt = app.OpenReport(rptPath);
                try { rpt.DiscardSavedData(); } catch { }

                var adoType = Type.GetTypeFromProgID("ADODB.Recordset");
                if (adoType != null && (int)rpt.Database.Tables.Count > 0)
                {
                    for (int ti = 1; ti <= (int)rpt.Database.Tables.Count; ti++)
                    {
                        try
                        {
                            dynamic tbl = rpt.Database.Tables.Item(ti);
                            dynamic rs = Activator.CreateInstance(adoType);
                            try
                            {
                                var fNames = new List<string>();
                                for (int fi = 1; fi <= (int)tbl.Fields.Count; fi++)
                                {
                                    string fn = (string)tbl.Fields.Item(fi).Name;
                                    fNames.Add(fn);
                                    rs.Fields.Append(fn, 200, 255);
                                }
                                if (fNames.Count > 0)
                                {
                                    rs.Open();
                                    for (int row = 1; row <= 3; row++)
                                    {
                                        rs.AddNew();
                                        foreach (var fn in fNames)
                                        {
                                            var low = fn.ToLowerInvariant();
                                            rs.Fields.Item(fn).Value = low.Contains("date") ? $"2026-11-2{row}"
                                                : (low.Contains("amt") || low.Contains("rate") || low.Contains("total") || low.Contains("code")) ? (row * 100).ToString()
                                                : $"{fn} {row}";
                                        }
                                        rs.Update();
                                    }
                                }
                            }
                            catch { }
                            tbl.SetDataSource(rs, 3);
                        }
                        catch { }
                    }
                }

                rpt.ExportOptions.FormatType = 31; // crEFTPortableDocFormat
                rpt.ExportOptions.DestinationType = 1; // crEDTDiskFile
                rpt.ExportOptions.DiskFileName = pdfOut;
                rpt.Export(false);
                return File.Exists(pdfOut) ? File.ReadAllBytes(pdfOut) : null;
            }
            catch
            {
                return null;
            }
            finally
            {
                if (File.Exists(pdfOut)) try { File.Delete(pdfOut); } catch { }
                try { if (rpt != null) System.Runtime.InteropServices.Marshal.FinalReleaseComObject(rpt); } catch { }
                try { if (app != null) System.Runtime.InteropServices.Marshal.FinalReleaseComObject(app); } catch { }
            }
            });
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
