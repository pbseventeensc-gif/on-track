@echo off
setlocal
cd /d "%~dp0..\.."

set "STARTUP_DIR=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "TARGET_BAT=%cd%\spk-local\windows\STARTUP-ALL.bat"
set "WORK_DIR=%cd%"
set "SHORTCUT_PATH=%STARTUP_DIR%\WellenProduksi.lnk"
set "BACKUP_PS1=%cd%\spk-local\windows\backup-daily.ps1"

echo === Memasang Auto-Start Wellen Produksi + Watcher ===
echo Folder aplikasi: %WORK_DIR%
echo.

rem Bersihkan file .bat lama yang mungkin sempat di-copy manual ke folder Startup
if exist "%STARTUP_DIR%\START-PRODUKSI.bat" del /f /q "%STARTUP_DIR%\START-PRODUKSI.bat"
if exist "%STARTUP_DIR%\JALANKAN-WATCHER.bat" del /f /q "%STARTUP_DIR%\JALANKAN-WATCHER.bat"

powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut('%SHORTCUT_PATH%'); $sc.TargetPath = '%TARGET_BAT%'; $sc.WorkingDirectory = '%WORK_DIR%'; $sc.WindowStyle = 7; $sc.Description = 'Wellen Produksi Server + Watcher (Auto-Start)'; $sc.Save()"

if errorlevel 1 (
  echo [ERROR] Gagal membuat shortcut di folder Startup.
  pause
  exit /b 1
)
echo [OK] Shortcut auto-start terpasang: %SHORTCUT_PATH%
echo      (Server jalan dulu, tunggu 8 detik, lalu Watcher jalan otomatis saat login Windows.)

echo.
echo Mendaftarkan backup harian WellenProduksiBackup (jam 23:00)...
schtasks /Create /F /TN "WellenProduksiBackup" /SC DAILY /ST 23:00 /TR "powershell.exe -NoProfile -ExecutionPolicy Bypass -File \"%BACKUP_PS1%\"" >nul 2>&1
if errorlevel 1 (
  echo [INFO] Backup harian dilewati (opsional; jalankan Run as Administrator jika ingin aktifkan).
) else (
  echo [OK] Backup harian aktif setiap jam 23:00.
)

echo.
echo [SELESAI] Sekarang tiap PC restart dan login Windows, Server + Watcher langsung otomatis jalan.
pause
