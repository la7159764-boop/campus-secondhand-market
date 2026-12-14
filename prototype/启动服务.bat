@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ======================================================
echo   校园集市 · 校园二手交易平台 (Full-Stack Server)
echo   正在启动本地服务 http://127.0.0.1:3000 ...
echo ======================================================
where node >nul 2>nul
if errorlevel 1 (
  echo [提示] 未检测到 Node.js，正在为您以离线演示模式直接打开 index.html ...
  start "" "%~dp0index.html"
  exit /b 0
)
start "" /min cmd /c "timeout /t 1 /nobreak >nul && start http://127.0.0.1:3000"
node server.mjs
pause
