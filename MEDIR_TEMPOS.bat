@echo off
REM Mede os tempos do banco e da validacao neste computador (para o TC)
cd /d "%~dp0"
node avaliacao\medir_tempos.js
systeminfo > avaliacao\resultados\systeminfo_pc.txt 2>&1
echo.
echo Pronto. Pode fechar esta janela.
pause
