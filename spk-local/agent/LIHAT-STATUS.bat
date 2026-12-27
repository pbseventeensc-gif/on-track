@echo off
title Wellen Print - Status Watcher
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0status-watcher.ps1"
pause
