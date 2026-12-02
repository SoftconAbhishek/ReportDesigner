$asm = [System.Reflection.Assembly]::LoadFrom("C:\SVNData\ReportDesignerPOC\Backend\bin\Debug\ReportDesignerAPI.exe")
$asm.GetType("ReportDesignerAPI.Program").GetMethod("StartServerBackground").Invoke($null, @())
Write-Host "ReportDesignerAPI (32-bit) is running on http://localhost:5055/ (Press Ctrl+C or close window to stop)" -ForegroundColor Green
while ($true) { Start-Sleep -Seconds 60 }
