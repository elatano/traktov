"""Lee los logs que Tarkov escribe en su carpeta de instalación (solo lectura, como TarkovMonitor):
  - push-notifications: misiones aceptadas (10), falladas (11) y completadas (12), con el ID de la misión;
  - application: el mapa en el que entras ("Location: bigmap").
La carpeta se detecta sola con el registro de Windows (o se elige en Sincronizar)."""
import bisect
import json
import os
import re
import threading
import time
import winreg

from . import config
from .events import bus

LINE_RE = re.compile(r"^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}\.\d{3})(?: [+-]\d{2}:\d{2})?\|[^|\n]*\|[^|\n]*\|(.*)$", re.M)
SESSION_RE = re.compile(r"log_(\d{4})\.(\d{2})\.(\d{2})_(\d{1,2})-(\d{2})-(\d{2})")
LOCATION_RE = re.compile(r"Location: ([^,\s']+)")
# Cada sesión anota el modo elegido (y otra vez al cambiarlo en el menú). Los logs mezclan los
# tres modos, así que cada misión se etiqueta con el modo activo en ese momento.
MODE_RE = re.compile(r"^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3})[^|\n]*\|[^|\n]*\|[^|\n]*\|[^|\n]*\|Session mode: (\w+)", re.M)
MODES = {"pvpseason": "pvp-season", "regular": "regular", "pve": "pve"}


def detect_install_dir():
    """Carpeta de instalación de Tarkov según el registro (launcher de BSG o Steam)."""
    keys = [
        (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
        (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
        (winreg.HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
    ]
    for hive, path in keys:
        try:
            with winreg.OpenKey(hive, path) as root:
                for i in range(winreg.QueryInfoKey(root)[0]):
                    try:
                        with winreg.OpenKey(root, winreg.EnumKey(root, i)) as k:
                            name = winreg.QueryValueEx(k, "DisplayName")[0]
                            if "tarkov" in name.lower() and "arena" not in name.lower():
                                loc = winreg.QueryValueEx(k, "InstallLocation")[0]
                                if loc and os.path.isdir(loc):
                                    return loc
                    except OSError:
                        continue
        except OSError:
            continue
    for guess in (r"C:\Battlestate Games\EFT", r"C:\Battlestate Games\Escape from Tarkov"):
        if os.path.isdir(guess):
            return guess
    return None


def detect_logs_dir():
    inst = detect_install_dir()
    if not inst:
        return None
    for sub in ("Logs", os.path.join("build", "Logs")):
        p = os.path.join(inst, sub)
        if os.path.isdir(p):
            return p
    return None


def logs_dir(cfg=None):
    cfg = cfg or config.load()
    return cfg.get("logsDir") or detect_logs_dir()


def _session_key(name):
    """Orden real de las carpetas de sesión (sus horas no tienen cero a la izquierda)."""
    m = SESSION_RE.search(name)
    return tuple(int(x) for x in m.groups()) if m else (0,)


class LogWatcher(threading.Thread):
    def __init__(self):
        super().__init__(daemon=True, name="logs")
        self.status = "Buscando la carpeta de Tarkov…"
        self.folder = None
        self.events = []      # todas las misiones vistas: {key, task, type, dt}
        self.map = None       # nombre interno del último mapa
        self.game_mode = None # modo del juego ahora (regular, pvp-season, pve)
        self._modes = []      # (fecha y hora, modo) en orden
        self._offsets = {}
        self._keys = set()
        self._lock = threading.Lock()

    def run(self):
        while True:
            try:
                self._tick()
            except OSError as exc:
                self.status = f"No pude leer los logs: {exc}"
            time.sleep(2)

    def snapshot(self):
        with self._lock:
            return {"events": list(self.events), "map": self.map, "gameMode": self.game_mode, "folder": self.folder}

    def _tick(self):
        folder = logs_dir()
        if folder != self.folder:
            self.folder, self._offsets, self._modes = folder, {}, []
        if not folder or not os.path.isdir(folder):
            self.status = "No encontré la carpeta Logs de Tarkov. Elígela en Sincronizar."
            return
        sessions = sorted((e for e in os.scandir(folder) if e.is_dir() and e.name.startswith("log_")), key=lambda e: _session_key(e.name))
        new_events, new_map, files = [], None, 0
        for s in sessions:
            for f in sorted(os.scandir(s.path), key=lambda e: e.name):
                low = f.name.lower()
                is_notif = "notifications" in low and low.endswith(".log")
                is_app = "application" in low and low.endswith(".log")
                if not (is_notif or is_app):
                    continue
                files += 1
                # os.stat y no f.stat(): en Windows el tamaño que da el listado de la carpeta no se
                # actualiza mientras el juego tiene el archivo abierto (el mapa llegaba minutos tarde).
                size = os.stat(f.path).st_size
                off = self._offsets.get(f.path, 0)
                if size == off:
                    continue
                if size < off:
                    off = 0
                with open(f.path, "rb") as fh:
                    fh.seek(off)
                    chunk = fh.read(size - off)
                # Solo hasta el último salto de línea (un bloque podría estar a medio escribir).
                cut = chunk.rfind(b"\n")
                if cut < 0:
                    continue
                self._offsets[f.path] = off + cut + 1
                text = chunk[: cut + 1].decode("utf-8", errors="replace")
                if is_notif:
                    new_events += self._parse_notifications(text, self._mode_at)
                else:
                    for m in MODE_RE.finditer(text):
                        mode = MODES.get(m.group(2).lower(), m.group(2).lower())
                        bisect.insort(self._modes, (m.group(1), mode))
                    for m in LOCATION_RE.finditer(text):
                        if "TRACE-NetworkGameCreate" in text[max(0, m.start() - 300): m.start()]:
                            new_map = m.group(1)
        with self._lock:
            fresh = [e for e in new_events if e["key"] not in self._keys]
            for e in fresh:
                self._keys.add(e["key"])
                self.events.append(e)
            if new_map and new_map != self.map:
                self.map = new_map
                bus.publish("map", {"nameId": new_map})
            mode = self._modes[-1][1] if self._modes else None
            if mode != self.game_mode:
                self.game_mode = mode
                bus.publish("gamemode", {"mode": mode})
        if fresh:
            bus.publish("tasks", {"events": fresh})
        self.status = f"Leyendo {folder} · {len(sessions)} sesiones, {files} archivos · {len(self.events)} cambios de misión"

    def _mode_at(self, ts):
        i = bisect.bisect_right(self._modes, (ts, "~"))
        return self._modes[i - 1][1] if i else None

    @staticmethod
    def _parse_notifications(text, mode_at):
        out = []
        for m in LINE_RE.finditer(text):
            if "ChatMessageReceived" not in m.group(3) or "Got notification" not in m.group(3):
                continue
            start = text.find("\n{", m.end())
            if start != m.end():  # el JSON va justo en la línea siguiente
                continue
            end = text.find("\n}", start)
            if end == -1:
                continue
            try:
                msg = json.loads(text[start + 1: end + 2]).get("message", {})
            except ValueError:
                continue
            kind = msg.get("type")
            if kind not in (10, 11, 12):
                continue
            task = str(msg.get("templateId", "")).split(" ")[0]
            ts = f"{m.group(1)} {m.group(2)}"
            out.append({"key": msg.get("_id") or f"{task}-{kind}-{msg.get('dt')}", "task": task, "type": kind, "dt": msg.get("dt"), "mode": mode_at(ts)})
        return out


watcher = LogWatcher()
