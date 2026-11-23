@echo off
echo Cleaning up any background Chrome instances...
taskkill /F /IM chrome.exe >nul 2>&1
ping -n 2 127.0.0.1 >nul
echo Starting Google Chrome for Tulivu (tulivuapps@gmail.com / Profile 18) with DevTools port 9222...
start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --remote-debugging-port=9222 --profile-directory="Profile 18" "https://console.aws.amazon.com/ses/home"
exit /b 0
