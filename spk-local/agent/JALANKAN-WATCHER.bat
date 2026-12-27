@echo off
title Wellen Print - SPK Auto-Import Watcher
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0wellen-watcher.ps1"
pause
