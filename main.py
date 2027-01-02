"""Traktov: punto de entrada de la app de escritorio.

Arranca el servidor local (app + puente con el celular), la vigilancia de capturas (posición al
instante) y el escáner del modo looteo, y abre la app en su propia ventana. Al cerrar la ventana
se cierra todo. Opciones: --sin-ventana (solo el servidor), --puerto N.
"""
import argparse
import ctypes
import json
import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser

from backend import config, folders, server, update
from backend.hud import hud
from backend.items import db
from backend.logs import watcher as log_watcher
from backend.loot import scanner
from backend.shots import watcher


def web_root():
    base = getattr(sys, "_MEIPASS", None)
    return os.path.join(base, "web") if base else os.path.dirname(os.path.abspath(__file__))


def alert(text):
    """Mensaje de Windows (el ejecutable no tiene consola donde imprimir)."""
    print(text)
    try:
        ctypes.windll.user32.MessageBoxW(None, text, "Traktov", 0x30)
    except (AttributeError, OSError):
        pass


def port_in_use(port):
    try:
        for host in ("0.0.0.0", "127.0.0.1"):
            with socket.socket() as s:
                s.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
                s.bind((host, port))
        return False
    except OSError:
        pass   # ocupado, o eso parece: se pregunta como siempre
    with socket.socket() as s:
        s.settimeout(0.3)
        return s.connect_ex(("127.0.0.1", port)) == 0


def native_window(url):
    """Ventana propia con WebView2 (viene con Windows): sin barra de navegador ni depender de Edge,
    Chrome o Brave. Devuelve False si no se pudo abrir (entonces se usa un navegador)."""
    try:
        import webview
    except ImportError:
        return False
    try:
        window = webview.create_window("Traktov", url, width=1500, height=900, min_size=(900, 600), background_color="#0c0e11")

        def pick(start=""):
            result = window.create_file_dialog(webview.FOLDER_DIALOG, directory=start or "")
            return result[0] if result else None

        server.pick_folder = pick
        # Al cerrar la ventana principal también se cierra la HUD.
        server.on_quit = lambda: (hud.close(), window.destroy())
        window.events.closing += hud.close
        webview.settings["ALLOW_DOWNLOADS"] = True  # «Exportar progreso» pregunta dónde guardar el archivo
        webview.start(private_mode=False, storage_path=os.path.join(config.APP_DIR, "webview"))
        return True
    except Exception as exc:  # sin WebView2 u otro problema: se usa el navegador
        print(f"No pude abrir la ventana propia: {exc}")
        return False


def tk_pick_folder(start=""):
    """Selector de carpetas de Windows cuando no hay ventana propia."""
    import tkinter
    from tkinter import filedialog
    root = tkinter.Tk()
    root.withdraw()
    root.attributes("-topmost", True)
    try:
        return filedialog.askdirectory(initialdir=start or None, title=config.tr("Elige la carpeta", "Choose the folder")) or None
    finally:
        root.destroy()


def find_browser():
    candidates = [
        shutil.which("msedge"),
        os.path.expandvars(r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"),
        os.path.expandvars(r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"),
        shutil.which("chrome"),
        os.path.expandvars(r"%ProgramFiles%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"),
        os.path.expandvars(r"%LocalAppData%\Google\Chrome\Application\chrome.exe"),
    ]
    return next((c for c in candidates if c and os.path.isfile(c)), None)


def open_window(url):
    """Abre la app como ventana propia (perfil aparte) y devuelve el proceso, o None si no hay Edge/Chrome."""
    exe = find_browser()
    if not exe:
        webbrowser.open(url)
        return None
    profile = os.path.join(config.APP_DIR, "ventana")
    return subprocess.Popen([exe, f"--app={url}", f"--user-data-dir={profile}", "--no-first-run",
                             "--no-default-browser-check", "--window-size=1500,900"])


def finish(httpd):
    """Apaga el servidor y, si se acaba de actualizar, abre la versión nueva."""
    httpd.shutdown()
    httpd.server_close()
    update.relaunch()
    return 0


def main():
    ap = argparse.ArgumentParser(description="Traktov")
    ap.add_argument("--puerto", type=int, default=int(os.environ.get("TT_PORT", "5517")))
    ap.add_argument("--sin-ventana", action="store_true", help="solo el servidor (sin abrir la ventana)")
    ap.add_argument("--autoprueba", action="store_true", help="prueba la lectura de texto y escribe el resultado en autoprueba.txt")
    args = ap.parse_args()
    url = f"http://localhost:{args.puerto}/"

    if args.autoprueba:
        from PIL import Image, ImageDraw, ImageFont
        from backend.loot import _ocr
        img = Image.new("RGB", (420, 60), (20, 22, 18))
        try:
            font = ImageFont.truetype("arial.ttf", 22)
        except OSError:
            font = ImageFont.load_default()
        ImageDraw.Draw(img).text((10, 15), "LEDX Skin Transilluminator", fill=(220, 220, 210), font=font)
        try:
            result = "OK: " + " ".join(_ocr(img))
        except Exception as exc:
            result = f"ERROR: {exc!r}"
        with open(os.path.join(config.APP_DIR, "autoprueba.txt"), "w", encoding="utf-8") as f:
            f.write(result + "\n" + f"web: {web_root()} existe={os.path.isfile(os.path.join(web_root(), 'index.html'))}\n")
        return 0

    # Si Traktov ya está abierto, solo mostrar otra ventana; si el puerto lo usa otro programa
    # (por ejemplo una versión vieja), avisar en vez de conectarse a él.
    if port_in_use(args.puerto):
        try:
            with urllib.request.urlopen(url + "api/info", timeout=2) as r:
                ours = json.loads(r.read().decode("utf-8")).get("app") == "traktov"
        except (OSError, ValueError):
            ours = False
        if ours:
            if not args.sin_ventana:
                open_window(url)
            return 0
        alert(config.tr(f"Otro programa está usando el puerto {args.puerto} (puede ser una versión anterior de esta app).\n\n"
                        "Ciérralo y vuelve a abrir Traktov.",
                        f"Another program is using port {args.puerto} (it may be an older version of this app).\n\n"
                        "Close it and open Traktov again."))
        return 1

    folders.repair()
    watcher.start()
    log_watcher.start()
    scanner.start()
    threading.Thread(target=lambda: db.load(config.load().get("mode", "regular")), daemon=True, name="items").start()
    server.hud = hud
    httpd = server.serve(web_root(), args.puerto)
    threading.Thread(target=httpd.serve_forever, daemon=True, name="http").start()
    print(f"Traktov en {url}")
    for ip in server.lan_ips():
        print(f"  Celular (mismo Wi-Fi): http://{ip}:{args.puerto}/?remoto=1")

    if not args.sin_ventana and native_window(url):
        return finish(httpd)
    # Sin ventana propia: Edge/Chrome en modo aplicación o el navegador predeterminado.
    server.pick_folder = tk_pick_folder
    if not args.sin_ventana:
        open_window(url)
    started = time.time()
    try:
        while not server.quit_requested:
            if not args.sin_ventana:
                pages = server.local_pages
                # Se cerró la ventana (o la pestaña) de la app: ya no queda ninguna conexión del PC.
                if pages["seen"] and pages["open"] <= 0 and time.time() - pages["last_close"] > 15:
                    break
                # Nunca se llegó a abrir la app en el PC (por ejemplo, se cerró al instante).
                if not pages["seen"] and time.time() - started > 300:
                    break
            time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    return finish(httpd)


if __name__ == "__main__":
    sys.exit(main())
