@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo.
echo  ========================================
echo   GYM구 — 실제 서버 열기 (프로덕션)
echo  ========================================
echo.
echo  ※ 임시 Cloudflare 터널(3000)은 건드리지 않습니다.
echo  ※ 이 서버는 http://localhost:3080 에서 같은 사이트를 엽니다.
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [오류] Node.js 가 필요합니다. https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo 의존성 설치 중...
  call npm install
)

REM 이미 3080이 살아 있으면 빌드/재시작 없이 브라우저만 연다
curl -s -f http://127.0.0.1:3080/api/health >nul 2>nul
if not errorlevel 1 (
  echo  실제 서버가 이미 실행 중입니다.
  start "" "http://localhost:3080"
  echo  → http://localhost:3080
  echo.
  pause
  exit /b 0
)

echo  프로덕션 빌드 중...
call npm run build
if errorlevel 1 (
  echo [오류] 빌드에 실패했습니다.
  pause
  exit /b 1
)

echo  실제 서버 시작 (포트 3080)...
echo  종료하려면 이 창에서 Ctrl+C
echo.
start "" "http://localhost:3080"
set PORT=3080
set NODE_ENV=production
call npm start
pause
