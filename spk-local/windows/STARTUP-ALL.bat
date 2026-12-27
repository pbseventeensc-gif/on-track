@echo off
setlocal
cd /d "%~dp0..\.."

echo Menjalankan Wellen Produksi Server...
start "Wellen Produksi Server" /min cmd /c "%cd%\START-PRODUKSI.bat"

echo Menunggu 8 detik agar server dan koneksi NAS siap...
timeout /t 8 /nobreak >nul

echo Menjalankan Wellen Watcher (SPK + SJ)...
start "Wellen Watcher" /min cmd /c "%cd%\JALANKAN-WATCHER.bat"
