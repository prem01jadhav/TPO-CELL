@echo off
echo Checking company table structure...
mysql -u root -p tpo_erp_system -e "DESCRIBE company;"
pause
