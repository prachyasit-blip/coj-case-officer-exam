@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo กำลังเปิดเว็บแอป "สอบติดเจ้าพนักงานคดี ศาลยุติธรรม" ...
python start.py
pause
