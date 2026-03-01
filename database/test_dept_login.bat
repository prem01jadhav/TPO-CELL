@echo off
echo Testing department login...
curl -X POST "http://localhost:3001/api/login" -H "Content-Type: application/json" -d "{\"email\":\"prem21@gmail.com\",\"password\":\"prem123\",\"role\":\"department\"}" --cookie-jar "cookies.txt"
echo.
pause
