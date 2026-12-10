@echo off
REM Sobe o sistema e abre no navegador
cd /d "%~dp0"
if not exist .env copy env_exemplo.txt .env >nul
REM garante o modelo usado na avaliacao, mesmo que o .env tenha outro
set LLM_MODEL=gemini-3.5-flash-lite
REM abre o navegador 3 segundos depois, quando o servidor ja subiu
start "" cmd /c "timeout /t 3 >/dev/null & start http://localhost:3000"
npm start
