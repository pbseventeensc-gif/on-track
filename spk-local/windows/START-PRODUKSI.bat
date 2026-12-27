@echo off
setlocal
cd /d "%~dp0..\.."

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js tidak ditemukan. Install Node.js 24 LTS dari https://nodejs.org/
  pause
  exit /b 1
)

for /f "delims=" %%v in ('node -p "process.versions.node.split('.')[0]"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 24 (
  echo [ERROR] Diperlukan Node.js 24 atau lebih baru (terdeteksi v%NODE_MAJOR%).
  pause
  exit /b 1
)

set "HOST=127.0.0.1"
set "PORT=3100"
set "SPK_DATA_DIR=%cd%\data"

echo Menjalankan Wellen Production Server di http://%HOST%:%PORT%/spk-local/
echo Folder data: %SPK_DATA_DIR%
node spk-local\server\standalone.cjs
pause
