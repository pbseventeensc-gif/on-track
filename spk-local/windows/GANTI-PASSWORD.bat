@echo off
setlocal
cd /d "%~dp0..\.."

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js 24 tidak ditemukan.
  pause
  exit /b 1
)

set "SPK_DATA_DIR=%cd%\data"

echo === Tambah / Ganti Password User Wellen Production ===
echo Daftar akun bawaan: admin, leader, produksi, operator, qc, checker, warehouse, purchasing
echo Ketik ALL untuk mengganti password SEMUA akun sekaligus.
echo.
set /p USERNAME=Username (atau ALL): 
set /p PASSWORD=Password baru (min. 6 karakter): 

if /I "%USERNAME%"=="ALL" (
  node spk-local\server\standalone.cjs --set-all-passwords "%PASSWORD%"
  echo.
  pause
  exit /b 0
)

set /p ROLE=Role (Enter untuk admin): 
if "%ROLE%"=="" set "ROLE=admin"

node spk-local\server\standalone.cjs --set-password "%USERNAME%" "%PASSWORD%" "%ROLE%"
echo.
pause
