@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo.
echo  ========================================
echo   GymBuddy — 공개 사이트 열기
echo  ========================================
echo.
echo  1) 로컬 서버 실행 (127.0.0.1:3000)
echo  2) Cloudflare 공개 URL 발급
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [오류] Node.js 가 필요합니다. https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules\" call npm install

REM 이미 떠 있으면 재시작하지 않음
curl -s -o nul -w "%%{http_code}" http://127.0.0.1:3000/api/health 2>nul | findstr /r "200" >nul
if errorlevel 1 (
  echo  서버 시작 중…
  start "GymBuddy Server" cmd /k "cd /d ""%~dp0"" && npm run dev"
) else (
  echo  서버가 이미 실행 중입니다.
)

echo  서버 준비 대기 중 (최대 60초)…
set /a tries=0
:wait_ready
set /a tries+=1
curl -s -f http://127.0.0.1:3000/api/health >nul 2>nul
if not errorlevel 1 goto ready
if %tries% geq 30 (
  echo.
  echo  [오류] http://127.0.0.1:3000 에 연결되지 않습니다.
  echo  GymBuddy Server 창에 빨간 오류가 있는지 확인하세요.
  echo  Cloudflare Host Error / Bad Gateway 는 거의 항상 이 원인입니다.
  pause
  exit /b 1
)
timeout /t 2 /nobreak >nul
goto wait_ready

:ready
echo  서버 OK — Cloudflare 터널 연결 중…
echo.
echo  아래에 나오는 https://….trycloudflare.com 주소를 친구에게 보내세요.
echo  (이 창과 서버 창을 끄면 공개 사이트가 닫힙니다)
echo.
REM localhost(IPv6 ::1) 대신 127.0.0.1 — Windows에서 Host Error 자주 남
call npx --yes cloudflared tunnel --url http://127.0.0.1:3000
pause
