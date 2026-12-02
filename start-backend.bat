@echo off
"C:\Program Files\Microsoft Visual Studio\2022\Community\MSBuild\Current\Bin\MSBuild.exe" "%~dp0Backend\ReportDesignerAPI.csproj" /p:Configuration=Debug /v:minimal
if errorlevel 1 exit /b 1
%SystemRoot%\SysWOW64\WindowsPowerShell\v1.0\powershell.exe -ExecutionPolicy Bypass -File "%~dp0Start-Backend.ps1"
