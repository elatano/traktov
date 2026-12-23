@echo off

REM Arma dist\Traktov.exe (un solo archivo con la app, el servidor y el escaner).

REM Requiere el entorno .venv con: mss numpy pillow winsdk pywebview pyinstaller

cd /d "%~dp0"

if not exist ".venv\Scripts\python.exe" (

  echo Falta el entorno .venv. Crealo con:  uv venv .venv  y  uv pip install --python .venv\Scripts\python.exe mss numpy pillow winsdk pywebview pyinstaller

  exit /b 1

)

".venv\Scripts\python.exe" make_icon.py

".venv\Scripts\python.exe" -m PyInstaller --noconfirm --onefile --noconsole --name Traktov --icon assets\icon.ico ^

  --add-data "index.html;web" --add-data "hud.html;web" --add-data "css;web\css" --add-data "js;web\js" --add-data "planos;web\planos" ^

  --hidden-import winsdk.windows.media.ocr --hidden-import winsdk.windows.graphics.imaging --hidden-import winsdk.windows.storage.streams ^
  --hidden-import clr --collect-all webview ^

  main.py

echo.

echo Listo: dist\Traktov.exe

