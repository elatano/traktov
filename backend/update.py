"""Actualización de Traktov: avisa si hay una versión nueva en GitHub y, solo si el usuario lo pide, la instala.

Pasos: baja Traktov.zip de la última versión publicada, comprueba su huella SHA-256 con la que informa GitHub,
deja el programa actual como «Traktov_anterior.exe», pone el nuevo en su lugar y lo abre al cerrar este.
El progreso no se toca: vive en otra carpeta (config.APP_DIR). No baja ni instala nada por su cuenta.
"""
import hashlib
import json
import os
import re
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import zipfile

from . import config

REPO = "elatano/traktov"
API = f"https://api.github.com/repos/{REPO}/releases/latest"
FILES = f"https://github.com/{REPO}/releases/download/"
PAGE = f"https://github.com/{REPO}/releases/latest"
MAX_SIZE = 400 * 1024 * 1024
EVERY = 3600   # no preguntar a GitHub más de una vez por hora

_lock = threading.Lock()
_found = {"time": 0.0, "latest": 0, "asset": None}
_job = {"phase": "", "pct": 0, "error": ""}   # phase: "", "bajando", "instalando", "listo"
_relaunch = None


def _open(url, timeout=20):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Traktov"}), timeout=timeout)


def _check(every=EVERY):
    if time.time() - _found["time"] < every and _found["time"]:
        return
    _found["time"] = time.time()
    try:
        with _open(API) as r:
            rel = json.loads(r.read(4 * 1024 * 1024).decode("utf-8"))
        version = int(re.fullmatch(r"v(\d+)", rel["tag_name"]).group(1))
        asset = next(a for a in rel["assets"] if a["name"] == "Traktov.zip")
        digest = re.fullmatch(r"sha256:([0-9a-f]{64})", asset.get("digest") or "").group(1)
        if not asset["browser_download_url"].startswith(FILES) or not 0 < int(asset["size"]) < MAX_SIZE:
            return
        _found.update(latest=version, asset={"url": asset["browser_download_url"], "size": int(asset["size"]), "sha256": digest})
    except (OSError, ValueError, KeyError, TypeError, AttributeError, StopIteration):
        pass   # sin internet o GitHub no responde: se prueba más tarde


def state(current):
    with _lock:
        _check()
    asset = _found["asset"]
    return {"current": current, "latest": _found["latest"], "newer": bool(asset) and _found["latest"] > current,
            "mb": round(asset["size"] / 1e6) if asset else 0, "can": bool(getattr(sys, "frozen", False)), "page": PAGE, **_job}


def start(current, quit_app):
    """Empieza la actualización en segundo plano. `quit_app` cierra el programa cuando el nuevo ya está en su lugar."""
    with _lock:
        if _job["phase"] or not getattr(sys, "frozen", False) or not _found["asset"] or _found["latest"] <= current:
            return
        _job.update(phase="bajando", pct=0, error="")
    threading.Thread(target=_go, args=(current, quit_app), daemon=True, name="update").start()


def _go(current, quit_app):
    # Lo que se sabía puede tener horas: si entretanto salió otra versión, el archivo anterior ya no está.
    with _lock:
        _check(every=30)
        asset = dict(_found["asset"])
    _run(asset, quit_app)


def _run(asset, quit_app):
    global _relaunch
    exe = os.path.abspath(sys.executable)
    folder = os.path.dirname(exe)
    pack, fresh = os.path.join(config.APP_DIR, "actualizacion.zip"), os.path.join(folder, "Traktov_nuevo.exe")
    old = os.path.join(folder, "Traktov_anterior.exe")
    if os.path.normcase(exe) == os.path.normcase(old):   # se está usando la versión de respaldo
        old = os.path.join(folder, "Traktov_anterior_2.exe")
    try:
        with open(fresh, "wb"):   # antes de bajar nada: ¿se puede escribir en esta carpeta?
            pass
        digest, done = hashlib.sha256(), 0
        with _open(asset["url"], 60) as r, open(pack, "wb") as f:
            while chunk := r.read(1 << 18):
                done += len(chunk)
                if done > asset["size"]:
                    break
                f.write(chunk)
                digest.update(chunk)
                _job["pct"] = int(done * 100 / asset["size"])
        if done != asset["size"] or digest.hexdigest() != asset["sha256"]:
            raise ValueError(config.tr("La descarga llegó incompleta. Prueba de nuevo.", "The download was incomplete. Try again."))
        _job["phase"] = "instalando"
        with zipfile.ZipFile(pack) as z, z.open("Traktov.exe") as a, open(fresh, "wb") as b:
            while chunk := a.read(1 << 20):
                b.write(chunk)
        # Windows deja renombrar un programa abierto, pero no pisarlo.
        os.replace(exe, old)
        try:
            os.replace(fresh, exe)
        except OSError:
            os.replace(old, exe)
            raise
        _relaunch = exe
        _job["phase"] = "listo"
        time.sleep(1.5)   # la página alcanza a mostrar que se va a reabrir
        quit_app()
    except urllib.error.HTTPError:   # justo se está publicando otra versión: GitHub tarda un minuto en mostrarla
        _found["time"] = 0.0
        _fail(config.tr("GitHub todavía está publicando la versión nueva. Prueba de nuevo en un minuto.",
                        "GitHub is still publishing the new version. Try again in a minute."))
    except PermissionError:
        _fail(config.tr("Windows no deja escribir en la carpeta de Traktov. Muévelo a otra carpeta o baja la versión nueva a mano.",
                        "Windows doesn't allow writing to Traktov's folder. Move it to another folder or download the new version yourself."))
    except ValueError as exc:
        _fail(str(exc))
    except (OSError, KeyError, zipfile.BadZipFile) as exc:
        _fail(config.tr(f"No se pudo actualizar: {exc}", f"The update failed: {exc}"))
    finally:
        for p in (pack, fresh):
            try:
                os.remove(p)
            except OSError:
                pass


def _fail(text):
    _job.update(phase="", pct=0, error=text)


def relaunch():
    """Abre el programa nuevo. Lo llama main.py al final, con el puerto ya libre."""
    if not _relaunch:
        return
    # El programa viene en un solo archivo que se descomprime al abrir: el nuevo no debe heredar la carpeta de este.
    env = {k: v for k, v in os.environ.items() if not k.startswith(("_PYI_", "_MEI"))}
    env["PYINSTALLER_RESET_ENVIRONMENT"] = "1"
    try:
        import ctypes
        ctypes.windll.kernel32.SetDllDirectoryW(None)
    except (AttributeError, OSError):
        pass
    subprocess.Popen([_relaunch, *sys.argv[1:]], cwd=os.path.dirname(_relaunch), env=env, close_fds=True)
