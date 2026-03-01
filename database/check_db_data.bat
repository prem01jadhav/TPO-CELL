@echo off
echo Checking database tables...
mysql -u root -p tpo_erp_system -e "SELECT COUNT(*) as drive_count FROM collaborate;"
mysql -u root -p tpo_erp_system -e "SELECT COUNT(*) as student_count FROM student;"
mysql -u root -p tpo_erp_system -e "SELECT COUNT(*) as notice_count FROM notice;"
pause
