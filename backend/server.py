"""Servidor local: sirve la app, hace de puente PC ↔ celular y entrega los eventos en vivo.

Solo el propio PC (127.0.0.1) puede publicar estado o cambiar la configuración; desde la red
(el celular) solo se puede leer, y encender/apagar el modo looteo.
"""
import base64
import hashlib
import hmac
import io
import json
import threading
import os
import re
import socket
import time
import urllib.request
from http.cookies import CookieError, SimpleCookie
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

from . import config, folders, update
from .events import bus
from .items import db
from .logs import watcher as log_watcher
from .loot import scanner
from .shots import watcher

MAX_BODY = 64 * 1024 * 1024

store = {"state": b"{}", "state_ver": 0, "data": None, "data_time": 0}
quit_requested = False
# Ventanas de la app abiertas en este PC (conexiones en vivo locales). Cuando se cierra la última,
# el programa se apaga solo (ver main.py).
progress_lock = threading.Lock()   # de a uno: leer o escribir un archivo de progreso
local_pages = {"open": 0, "seen": False, "last_close": 0.0}
# Selector de carpetas nativo (lo pone main.py según la ventana que se use).
pick_folder = None
# Cierra la ventana propia al pulsar "Cerrar Traktov" (lo pone main.py).
on_quit = None
# Ventana HUD (backend/hud.py; la pone main.py).
hud = None


def quit_app():
    """Cierra Traktov: la ventana propia, la HUD y el servidor."""
    global quit_requested
    quit_requested = True
    if on_quit:
        on_quit()


def lan_ips():
    """IPs de este PC en la red; primero la de la interfaz con salida (el Wi-Fi/cable real)."""
    primary = None
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))  # UDP no envía nada; solo elige la interfaz de salida
        primary = s.getsockname()[0]
        s.close()
    except OSError:
        pass
    others = set()
    try:
        for info in socket.getaddrinfo(socket.gethostname(), None, socket.AF_INET):
            others.add(info[4][0])
    except OSError:
        pass
    # Las 192.168.x suelen ser la red de casa; las 172.x suelen ser adaptadores virtuales (WSL, Hyper-V).
    rest = sorted((ip for ip in others if ip != primary and not ip.startswith("127.")), key=lambda ip: (not ip.startswith("192.168."), ip))
    return ([primary] if primary and not primary.startswith("127.") else []) + rest


# Páginas desde las que se leen datos. Cualquier otra queda bloqueada por el navegador.
DATA_SITES = "https://json.tarkov.dev https://assets.tarkov.dev https://raw.githubusercontent.com https://escapefromtarkov.fandom.com"
CDN = "https://cdnjs.cloudflare.com/ajax/libs/"


def content_policy(root):
    """Política de contenido: solo corre el código propio y las dos bibliotecas fijadas (además llevan huella).
    Si la wiki, los datos o un mapa trajeran código, no se ejecuta."""
    hashes = []
    for name in ("index.html", "hud.html"):
        try:
            with open(os.path.join(root, name), encoding="utf-8", newline="") as f:
                html = f.read().replace("\r\n", "\n")
        except OSError:
            continue
        for m in re.finditer(r"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>", html, re.S):
            hashes.append("'sha256-" + base64.b64encode(hashlib.sha256(m.group(1).encode("utf-8")).digest()).decode() + "'")
    return "; ".join([
        "default-src 'self'", "script-src 'self' " + " ".join([CDN + "leaflet/1.9.4/", CDN + "qrcodejs/1.0.0/"] + hashes),
        "style-src 'self' 'unsafe-inline' " + CDN + "leaflet/1.9.4/", "img-src 'self' data: blob: https:",
        "connect-src 'self' blob: " + DATA_SITES, "worker-src 'self' blob:", "object-src 'none'", "base-uri 'none'",
        "form-action 'none'", "frame-ancestors 'self'"])


def make_handler(root, port):
    # Versión de la página que trae este programa (la de "app.js?v=N" en index.html).
    try:
        with open(os.path.join(root, "index.html"), encoding="utf-8") as f:
            web_version = int(re.search(r"app\.js\?v=(\d+)", f.read()).group(1))
    except (OSError, AttributeError, ValueError):
        web_version = 0

    maps_dir = config.maps3d_dir()
    policy = content_policy(root)
    phone_key = config.phone_key()

    def page_version(handler):
        try:
            return int((parse_qs(urlparse(handler.path).query).get("v") or ["0"])[0])
        except ValueError:
            return 0
    class Handler(SimpleHTTPRequestHandler):
        # Tipos fijos: en algunos Windows el registro dice que .js es texto y la página no abriría.
        extensions_map = dict(SimpleHTTPRequestHandler.extensions_map, **{
            ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
            ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml",
            ".gz": "application/octet-stream"})

        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=root, **kwargs)

        def log_message(self, fmt, *args):
            pass

        def translate_path(self, path):
            # Los datos de los mapas 3D pesan mucho para ir dentro del ejecutable: van en una carpeta al lado.
            full = super().translate_path(path)
            inside = os.path.join(root, "mapa3d", "datos") + os.sep
            if maps_dir and full.startswith(inside):
                return os.path.join(maps_dir, full[len(inside):])
            return full

        def end_headers(self):
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Content-Security-Policy", policy)
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            if getattr(self, "_pair", False):   # celular que llega con la clave del QR: queda vinculado
                self._pair = False
                self.send_header("Set-Cookie", f"traktov={phone_key}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Strict")
            super().end_headers()

        def list_directory(self, path):
            self.send_error(404)
            return None

        def _json(self, obj, status=200):
            body = obj if isinstance(obj, bytes) else json.dumps(obj).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _trusted(self):
            """Solo acepta pedidos del propio Traktov. Sin esto, cualquier página web abierta en este PC
            podría mandarle órdenes (cambiar carpetas, pisar el progreso, cerrarla) o leerla con un dominio
            propio que apunte a 127.0.0.1."""
            host = (self.headers.get("Host") or "").lower()
            name = host.rsplit(":", 1)[0] if not host.endswith("]") else host
            if name != "localhost" and not re.fullmatch(r"\d{1,3}(\.\d{1,3}){3}|\[[0-9a-f:]+\]", name):
                return False
            origin = self.headers.get("Origin")
            return origin is None or origin.lower() == f"http://{host}"

        def _paired(self):
            """Desde otro aparato hace falta la clave del QR (en la dirección o ya guardada)."""
            if self._is_local():
                return True
            given = (parse_qs(urlparse(self.path).query).get("k") or [""])[0]
            if given and hmac.compare_digest(given.encode(), phone_key.encode()):
                self._pair = True
                return True
            try:
                saved = SimpleCookie(self.headers.get("Cookie") or "").get("traktov") or SimpleCookie(self.headers.get("Cookie") or "").get("bitacora")   # el segundo, para los celulares vinculados con el nombre anterior
            except CookieError:
                return False
            return bool(saved) and hmac.compare_digest(saved.value.encode(), phone_key.encode())

        def _refuse(self):
            """Responde y devuelve True si el pedido no viene del propio Traktov o de un celular vinculado."""
            if not self._trusted():
                self._json({"error": "Origen no permitido"}, 403)
                return True
            if not self._paired():
                body = ("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width'><title>Traktov</title>"
                        "<p style='font:18px sans-serif;margin:2em'>" + config.tr(
                            "Para vincular este celular, escanea el código QR que muestra Traktov en el PC: pestaña Mapa, botón Celular.",
                            "To link this phone, scan the QR code shown by Traktov on the PC: Map tab, Phone button.") + "</p>").encode("utf-8")
                self.send_response(403)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(body)
                return True
            return False

        def do_HEAD(self):
            if not self._refuse():
                super().do_HEAD()

        def _is_local(self):
            return self.client_address[0] in ("127.0.0.1", "::1")

        def _body(self):
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > MAX_BODY:
                return None
            return self.rfile.read(length)

        # ------------------------------------------------------------ GET
        def do_GET(self):
            if self._refuse():
                return
            url = urlparse(self.path)
            path, qs = url.path, parse_qs(url.query)
            if path == "/mapa3d/datos/indice.json":   # qué mapas 3D están instalados: quitar uno es borrar su carpeta
                names = sorted(os.listdir(maps_dir)) if maps_dir else []
                return self._json([n for n in names if os.path.isfile(os.path.join(maps_dir, n, "mapa.json.gz"))])
            if path == "/api/info":
                info = {"port": port, "dataTime": store["data_time"], "stateVer": store["state_ver"], "backend": 2, "app": "traktov", "web": web_version}
                if self._is_local():
                    info.update(ips=lan_ips(), phoneKey=phone_key)
                return self._json(info)
            if path == "/api/state":
                return self._json(store["state"])
            if path == "/api/data":
                if store["data"] is None:
                    return self._json({"error": "El PC todavía no publicó los datos"}, 404)
                return self._json(store["data"])
            if path == "/api/events":
                return self._events()
            if path == "/api/status":
                return self._json(self._status())
            if path == "/api/loot/stats" and self._is_local():   # velocidad de los últimos reconocimientos
                return self._json({"stats": scanner.stats})
            if path == "/api/loot/debug" and self._is_local():
                png = scanner.debug_png
                if not png:
                    body = ("<!doctype html><meta charset='utf-8'><body style='background:#14181b;color:#e6e9ec'><p style='font:18px sans-serif;margin:2em'>" + config.tr(
                        "Todavía no hay capturas del escáner.", "Nothing yet. Turn the scanner on and point at an item first.") + "</p>").encode("utf-8")
                    self.send_response(404)
                    self.send_header("Content-Type", "text/html; charset=utf-8")
                    self.send_header("Content-Length", str(len(body)))
                    self.end_headers()
                    self.wfile.write(body)
                    return
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.send_header("Content-Length", str(len(png)))
                self.end_headers()
                self.wfile.write(png)
                return
            if path == "/api/shot" and self._is_local():
                return self._shot(qs.get("name", [""])[0])
            if path == "/api/config" and self._is_local():
                cfg = config.load()
                cfg["shotsDirDefault"] = config.default_shots_dir()
                cfg["logsDirDefault"] = folders.auto_logs(True) or ""
                return self._json(cfg)
            if path == "/api/update" and self._is_local():   # ¿hay una versión nueva publicada?
                return self._json(update.state(web_version))
            if path == "/api/logs":
                return self._json(log_watcher.snapshot())
            if path == "/api/progress" and self._is_local():
                mode = (parse_qs(urlparse(self.path).query).get("mode") or ["regular"])[0]
                p = os.path.join(config.APP_DIR, f"progreso-{os.path.basename(mode)}.json")
                if not os.path.isfile(p):
                    return self._json({})
                with progress_lock:
                    with open(p, "rb") as f:
                        raw = f.read()
                    try:
                        good = isinstance(json.loads(raw), dict)
                    except ValueError:
                        good = False
                    if not good:
                        os.replace(p, p + ".damaged")
                        return self._json({})
                return self._json(raw)
            return super().do_GET()

        def _status(self):
            return {"shots": watcher.status, "logs": log_watcher.status, "loot": scanner.state(), "items": db.status,
                    "hud": hud.state() if hud else None}

        def _events(self):
            # Server-Sent Events: el PC y el celular reciben la posición y el ítem al instante.
            self.close_connection = True
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Connection", "keep-alive")
            self.end_headers()
            local = self._is_local()
            if local:
                local_pages["open"] += 1
                local_pages["seen"] = True
            try:
                for kind, (seq, data) in sorted(bus.latest.items(), key=lambda kv: kv[1][0]):
                    self.wfile.write(f"event: {kind}\ndata: {json.dumps(data)}\n\n".encode("utf-8"))
                self.wfile.write(f"event: status\ndata: {json.dumps(self._status())}\n\n".encode("utf-8"))
                self.wfile.flush()
                last = bus.seq
                while not quit_requested:
                    events = bus.wait(last, timeout=5)  # ping frecuente: así se nota pronto si se cerró la ventana
                    if not events:
                        self.wfile.write(b": ping\n\n")
                    for seq, kind, data in events:
                        last = seq
                        self.wfile.write(f"event: {kind}\ndata: {json.dumps(data)}\n\n".encode("utf-8"))
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
                return
            finally:
                if local:
                    local_pages["open"] -= 1
                    local_pages["last_close"] = time.time()

        def _shot(self, name):
            folder = config.shots_dir(config.load())
            path = os.path.join(folder, os.path.basename(name))
            if not name.lower().endswith((".png", ".jpg", ".jpeg")) or not os.path.isfile(path):
                return self._json({"error": "No existe"}, 404)
            # El aviso sale apenas aparece el archivo: esperar a que el juego termine de escribirlo.
            data, limit = b"", time.time() + 4
            while True:
                try:
                    with open(path, "rb") as f:
                        data = f.read()
                except OSError:
                    data = b""
                if b"IEND" in data[-12:] or data.endswith(b"\xff\xd9") or time.time() > limit:
                    break
                time.sleep(0.15)
            if not data:
                return self._json({"error": "No existe"}, 404)
            self.send_response(200)
            self.send_header("Content-Type", "image/png" if name.lower().endswith(".png") else "image/jpeg")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        # ------------------------------------------------------------ POST
        def do_POST(self):
            path = urlparse(self.path).path
            body = self._body()
            if self._refuse():
                return
            # El celular puede encender/apagar el modo looteo.
            if path == "/api/loot":
                try:
                    on = bool(json.loads(body or b"{}").get("enabled"))
                except ValueError:
                    return self._json({"error": "JSON inválido"}, 400)
                scanner.set_enabled(on)
                return self._json(scanner.state())
            # El celular puede sumar/restar un ítem del inventario; el PC aplica el cambio y lo guarda.
            if path == "/api/owned":
                try:
                    req = json.loads(body or b"{}")
                    change = {"id": str(req["id"]), "delta": int(req["delta"])}
                except (ValueError, KeyError, TypeError):
                    return self._json({"error": "JSON inválido"}, 400)
                bus.publish("owned", change)
                return self._json({"ok": True})
            if not self._is_local():
                return self._json({"error": "Solo el PC puede publicar"}, 403)
            if path == "/api/debug/event":  # solo desde este PC: simular un evento para probar la interfaz
                try:
                    ev = json.loads(body or b"{}")
                    bus.publish(str(ev["kind"]), ev.get("data"))
                except (ValueError, KeyError):
                    return self._json({"error": "JSON inválido"}, 400)
                return self._json({"ok": True})
            if path == "/api/ocr":  # leer el texto de una imagen (pantalla de Tareas) con el lector de Windows
                from PIL import Image
                from .loot import _ocr
                try:
                    img = Image.open(io.BytesIO(body or b"")).convert("RGB")
                    return self._json({"lines": _ocr(img)})
                except Exception as exc:
                    return self._json({"error": f"No pude leer la imagen: {exc}"}, 400)
            if path == "/api/hud":  # abrir, cerrar o fijar la ventana HUD (solo desde este PC)
                if not hud:
                    return self._json({"error": "La HUD no está disponible"}, 501)
                try:
                    req = json.loads(body or b"{}")
                except ValueError:
                    return self._json({"error": "JSON inválido"}, 400)
                if "lock" in req:
                    hud.set_locked(bool(req["lock"]))
                if "open" in req:
                    hud.open() if req["open"] else hud.close()
                return self._json(dict(hud.state(), open=bool(req.get("open", hud.is_open))))
            if path == "/api/quit":
                self._json({"ok": True})
                threading.Timer(0.3, quit_app).start()
                return
            if path == "/api/update":   # el usuario pidió actualizar
                update.start(web_version, quit_app)
                return self._json(update.state(web_version))
            if body is None:
                return self._json({"error": "Tamaño inválido"}, 400)
            if path == "/api/state":
                store["state"] = body
                store["state_ver"] += 1
                bus.publish("state", {"ver": store["state_ver"]})
                return self._json({"ok": True, "stateVer": store["state_ver"]})
            if path == "/api/needs":  # lo que falta para misiones y hideout: lo muestra la HUD
                try:
                    bus.publish("needs", dict(json.loads(body)))
                except (ValueError, TypeError):
                    return self._json({"error": "JSON inválido"}, 400)
                return self._json({"ok": True})
            if path == "/api/data":
                try:
                    store["data_time"] = int(json.loads(body).get("time") or 0)
                except (ValueError, AttributeError):
                    return self._json({"error": "JSON inválido"}, 400)
                store["data"] = body
                return self._json({"ok": True})
            if path == "/api/progress":
                if page_version(self) < web_version:
                    return self._json({"error": "Página desactualizada: recárgala"}, 409)
                mode = (parse_qs(urlparse(self.path).query).get("mode") or ["regular"])[0]
                try:
                    updated = json.loads(body).get("updated") or 0
                except (ValueError, AttributeError):
                    return self._json({"error": "JSON inválido"}, 400)
                p = os.path.join(config.APP_DIR, f"progreso-{os.path.basename(mode)}.json")
                with progress_lock:
                    with open(p + ".tmp", "wb") as f:
                        f.write(body)
                    for left in range(10, -1, -1):   # el antivirus puede retener el archivo un momento
                        try:
                            os.replace(p + ".tmp", p)
                            break
                        except PermissionError:
                            if not left:
                                raise
                            time.sleep(0.05)
                bus.publish("progress", {"mode": mode, "updated": updated})
                return self._json({"ok": True})
            if path == "/api/pickfolder":
                if not pick_folder:
                    return self._json({"error": "No hay selector de carpetas disponible"}, 501)
                try:
                    start = json.loads(body or b"{}").get("start") or ""
                except ValueError:
                    start = ""
                return self._json({"path": pick_folder(start) or ""})
            if path == "/api/config":
                try:
                    changes = json.loads(body)
                except ValueError:
                    return self._json({"error": "JSON inválido"}, 400)
                folder_result = {}   # la carpeta equivocada se corrige sola y la página lo cuenta
                for k in ("logsDir", "shotsDir"):
                    if k in changes:
                        changes[k], folder_result[k] = folders.resolve(k, str(changes[k] or ""))
                with config.LOCK:
                    cfg = config.load()
                    old_mode = cfg.get("mode", "regular")
                    if page_version(self) < web_version:
                        changes.pop("mode", None)  # una página vieja no cambia el modo
                    for k in ("shotsDir", "logsDir", "cellPx", "mode", "hudStyle", "lang"):
                        if k in changes:
                            cfg[k] = changes[k]
                    config.save(cfg)
                if "lang" in changes and "hudStyle" not in changes:  # la HUD se redibuja en el idioma nuevo
                    bus.publish("hudstyle", cfg.get("hudStyle"))
                if "hudStyle" in changes:  # la HUD (y su vista previa) se actualizan al instante
                    bus.publish("hudstyle", cfg["hudStyle"])
                if cfg.get("mode", "regular") != old_mode:  # precios e ítems del modo nuevo
                    threading.Thread(target=db.load, args=(cfg["mode"],), daemon=True, name="items").start()
                return self._json(dict(cfg, folders=folder_result, shotsDirDefault=config.default_shots_dir()))
            return self._json({"error": "Ruta desconocida"}, 404)

    return Handler


def serve(root, port):
    ThreadingHTTPServer.request_queue_size = 128   # la página pide unos 50 archivos a la vez; con 5 (lo normal) alguno se rechazaba
    server = ThreadingHTTPServer(("0.0.0.0", port), make_handler(root, port))
    server.daemon_threads = True
    return server
