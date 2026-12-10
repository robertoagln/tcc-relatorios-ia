@echo off
REM Testa varios modelos do Gemini com a chave do .env
cd /d "%~dp0"
set LLM_TENTATIVAS=2
node avaliacao\testar_llm.js gemini-3.5-flash gemini-3.5-flash-lite gemini-flash-latest gemini-3-flash-preview gemini-3.1-flash-lite gemini-2.5-flash-lite gemini-2.5-pro
timeout /t 3 >nul
