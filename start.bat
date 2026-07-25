@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo.
echo  ========================================
echo   GymBuddy 운동메이트 — 웹 서버 시작
echo  ========================================
echo.
echo  ※ index.html 을 더블클릭하면 안 됩니다.
echo    이 파일을 실행한 뒤 브라우저에서
echo    http://localhost:3000  을 여세요.
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [오류] Node.js 가 설치되어 있지 않습니다.
  echo https://nodejs.org 에서 LTS 버전을 설치하세요.
  pause
  exit /b 1
)

if not exist "node_modules\" (
  echo 의존성 설치 중...
  call npm install
)

echo 서버 실행 중... 코드 저장하면 사이트에 바로 반영됩니다.
echo 종료하려면 이 창에서 Ctrl+C
echo.
call npm run dev
pause
