@echo off
setlocal
cd /d "%~dp0"

echo Actualizando resultados del Loto...
where python >nul 2>nul
if errorlevel 1 (
  echo No se encontro Python. Instala Python 3.9 o superior.
  pause
  exit /b 1
)

python scripts\fetch_data.py
if errorlevel 1 (
  echo.
  echo Fallo la actualizacion. Revisa el mensaje de arriba.
  pause
  exit /b 1
)

echo.
echo Abriendo Loto Stats...
start "" "%~dp0index.html"
endlocal
