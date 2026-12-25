@echo off
chcp 65001 >nul
pushd "%~dp0"
node tools\edit-tables.mjs --play --open
set "err=%errorlevel%"
popd
if not "%err%"=="0" pause
exit /b %err%
