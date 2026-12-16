@echo off
chcp 65001 >nul
pushd "%~dp0"
node tools\sync-tables.mjs %*
set "err=%errorlevel%"
popd
if "%~1"=="" pause
exit /b %err%
