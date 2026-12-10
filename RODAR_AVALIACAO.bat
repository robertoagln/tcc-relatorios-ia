@echo off
REM Roda os testes e a avaliacao completa com o LLM (com e sem curadoria)
cd /d "%~dp0"
set LLM_MODEL=gemini-3.5-flash-lite
if not exist .env copy env_exemplo.txt .env >nul
findstr /C:"COLE_A_CHAVE_AQUI" .env >nul
if %errorlevel%==0 (
  echo Cole a sua chave do Gemini na linha LLM_API_KEY do arquivo que vai abrir, salve e feche o Bloco de Notas.
  notepad .env
)
findstr /C:"COLE_A_CHAVE_AQUI" .env >nul
if %errorlevel%==0 (echo A chave nao foi colada. & pause & exit /b 1)
call npm test
call npm run avaliar:completo
echo.
echo Resultado em avaliacao\resultados\RESUMO_PARA_O_TC.md
pause
