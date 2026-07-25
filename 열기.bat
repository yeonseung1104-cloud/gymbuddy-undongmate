@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo.
echo  GymBuddy 실행 + 브라우저 열기
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 가 필요합니다: https://nodejs.org
  pause
  exit /b 1
)

if not exist "node_modules\" call npm install

start "" "http://localhost:3000"
start "GymBuddy Server" cmd /k "cd /d ""%~dp0"" && npm run dev"
echo.
echo  브라우저에서 http://localhost:3000 이 열립니다.
echo  공개 주소가 필요하면 go-public.bat 도 실행하세요.
echo.
exit /b 0
