"""Configuración y carpetas de la app (en %LOCALAPPDATA%\\Traktov)."""
import ctypes
import json
import os
import secrets
import threading
import time
import sys
import uuid

_BASE = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~")
APP_DIR = os.path.join(_BASE, "Traktov")
# Si existe la carpeta de un nombre anterior, se reutiliza (progreso, configuración, caché de ítems, perfil de la ventana).
# Si no se puede mover porque la versión vieja sigue abierta, se sigue usando donde está: nunca se parte de cero.
for _old in ("Bitacora", "TarkovTracker"):
    _old_dir = os.path.join(_BASE, _old)
    if not os.path.exists(APP_DIR) and os.path.isdir(_old_dir):
        try:
            os.rename(_old_dir, APP_DIR)
        except OSError:
            APP_DIR = _old_dir
        break
os.makedirs(APP_DIR, exist_ok=True)
CONFIG_PATH = os.path.join(APP_DIR, "config.json")

DEFAULTS = {"shotsDir": "", "mode": "regular"}


def documents_dir():
    """Carpeta Documentos real (también si está redirigida a OneDrive)."""
    try:
        class GUID(ctypes.Structure):
            _fields_ = [("d1", ctypes.c_ulong), ("d2", ctypes.c_ushort), ("d3", ctypes.c_ushort), ("d4", ctypes.c_ubyte * 8)]
        g = uuid.UUID("{FDD39AD0-238F-46AF-ADB4-6C85480369C7}")
        guid = GUID(g.fields[0], g.fields[1], g.fields[2], (ctypes.c_ubyte * 8)(*g.bytes[8:]))
        path = ctypes.c_wchar_p()
        if ctypes.windll.shell32.SHGetKnownFolderPath(ctypes.byref(guid), 0, None, ctypes.byref(path)) == 0:
            result = path.value
            ctypes.windll.ole32.CoTaskMemFree(path)
            return result
    except (AttributeError, OSError):
        pass
    return os.path.join(os.path.expanduser("~"), "Documents")


def default_shots_dir():
    return os.path.join(documents_dir(), "Escape From Tarkov", "Screenshots")


def maps3d_dir():
    """Carpeta con los datos de los mapas 3D: junto al ejecutable o en la carpeta de más arriba.
    None si no está (queda entonces el plano abstracto)."""
    base = os.path.dirname(os.path.abspath(sys.executable if getattr(sys, "frozen", False) else os.path.dirname(__file__)))
    for d in (base, os.path.dirname(base)):
        full = os.path.join(d, "mapa3d", "datos")
        if os.path.isdir(full):
            return full
    return None


LOCK = threading.RLock()   # hold it from load to save, so two changes at once don't undo each other


def _patient(job):
    """El antivirus puede retener el archivo un momento: se insiste durante un segundo."""
    for left in range(20, -1, -1):
        try:
            return job()
        except PermissionError:
            if not left:
                raise
            time.sleep(0.05)


def load():
    cfg = dict(DEFAULTS)
    try:
        with LOCK, _patient(lambda: open(CONFIG_PATH, encoding="utf-8")) as f:
            saved = json.load(f)
        if isinstance(saved, dict):
            cfg.update(saved)
    except (OSError, ValueError):
        pass
    for k in ("shotsDir", "logsDir", "mode"):
        if not isinstance(cfg.get(k, ""), str):
            cfg[k] = DEFAULTS.get(k, "")
    return cfg


def save(cfg):
    global _lang
    _lang = cfg.get("lang")
    with LOCK:
        with open(CONFIG_PATH + ".tmp", "w", encoding="utf-8") as f:
            json.dump(cfg, f, indent=2)
        _patient(lambda: os.replace(CONFIG_PATH + ".tmp", CONFIG_PATH))


_lang = None


def tr(es, en):
    """Texto en el idioma elegido en la app (antes de abrirla por primera vez, el de Windows)."""
    global _lang
    if _lang is None:
        _lang = load().get("lang")
    if not _lang:
        try:
            _lang = "es" if ctypes.windll.kernel32.GetUserDefaultUILanguage() & 0x3FF == 0x0A else "en"
        except AttributeError:
            _lang = "es"
    return en if _lang == "en" else es


def phone_key():
    """Clave que va en el QR del celular: sin ella, nadie más de la red puede ver ni tocar Traktov."""
    cfg = load()
    if not cfg.get("phoneKey"):
        cfg["phoneKey"] = secrets.token_urlsafe(12)
        save(cfg)
    return cfg["phoneKey"]


def shots_dir(cfg):
    """Carpeta de capturas en uso: la elegida o, si no hay o ya no existe, la de Documentos."""
    chosen = cfg.get("shotsDir")
    return chosen if chosen and os.path.isdir(chosen) else default_shots_dir()
