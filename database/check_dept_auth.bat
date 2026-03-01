@echo off
echo Checking department authentication details...
"C:\xampp\mysql\bin\mysql" -u root -e "USE tpo_erp_system; SELECT dept_id, dept_name, email, password FROM department WHERE dept_id = 4;"
echo.
pause
