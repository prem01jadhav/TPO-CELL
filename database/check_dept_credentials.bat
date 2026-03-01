@echo off
echo Checking department login credentials...
"C:\xampp\mysql\bin\mysql" -u root -e "USE tpo_erp_system; SELECT dept_id, dept_name, email FROM department LIMIT 5;"
echo.
pause
