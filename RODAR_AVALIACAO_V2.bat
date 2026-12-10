@echo off
REM Avaliacao da versao 2 (com autocorrecao e regras novas) e das perguntas novas
cd /d "%~dp0"
set LLM_MODEL=gemini-3.5-flash-lite
set LOG=avaliacao\resultados\log_v2.txt
echo inicio %date% %time% > %LOG%
call npm test >> %LOG% 2>&1
call node avaliacao\avaliar.js --versao 2 --repeticoes 3 >> %LOG% 2>&1
call node avaliacao\avaliar.js --versao 2 --novas --repeticoes 3 >> %LOG% 2>&1
call node avaliacao\avaliar.js --versao 1 --novas --repeticoes 3 >> %LOG% 2>&1
echo FIM %date% %time% >> %LOG%
