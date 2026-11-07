@echo off
setlocal
cd /d "%~dp0"
set "HOST=127.0.0.1"
if not defined PORT set "PORT=4173"
if not defined GROWZA_DATA_DIR set "GROWZA_DATA_DIR=%~dp0.local"
if exist "%~dp0dist\index.html" (set "GROWZA_PUBLIC_DIR=%~dp0dist") else (set "GROWZA_PUBLIC_DIR=%~dp0")
set "GROWZA_NODE=node"
if exist "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" set "GROWZA_NODE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
echo Website: http://127.0.0.1:%PORT%/
echo Admin:   http://127.0.0.1:%PORT%/admin
echo Administration key file: %GROWZA_DATA_DIR%\admin-token.txt
echo Local preview only. Press Ctrl+C to stop.
"%GROWZA_NODE%" "%~dp0server\index.mjs"
pause
