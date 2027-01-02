"""Lee los logs que Tarkov escribe en su carpeta de instalación (solo lectura, como TarkovMonitor):
  - push-notifications: misiones aceptadas (10), falladas (11) y completadas (12), con el ID de la misión;
  - application: el mapa en el que entras. Lo dicen dos líneas: la carga del mapa ("scene preset path:maps/customs_preset.bundle"),
    que sale siempre, y la conexión al servidor ("Location: bigmap"), que falta en las partidas locales (PvE y práctica).
La carpeta se detecta sola con el registro de Windows y las bibliotecas de Steam (o se elige en Sincronizar); ver folders.py."""
import bisect
import json
import os
import re
import threading
import time

from . import config, folders
from .events import bus

LINE_RE = re.compile(r"^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}\.\d{3})(?: [+-]\d{2}:\d{2})?\|[^|\n]*\|[^|\n]*\|(.*)$", re.M)
MAP_RE = re.compile(r"scene preset path:maps/(\w+?)(?:_preset)?\.bundle|TRACE-NetworkGameCreate profileStatus[^\n]*?Location: ([^,\s']+)")
# Nombre del archivo del mapa -> nombre interno. Uno que no esté aquí pasa tal cual (la página también prueba con el nombre parecido).
PRESETS = {
    "city": "TarkovStreets", "customs": "bigmap", "factory_day": "factory4_day", "factory_night": "factory4_night",
    "factory_event": "factory_event", "icebreaker": "Icebreaker", "laboratory": "laboratory", "laboratory_event": "laboratory_event",
    "labyrinth": "Labyrinth", "lighthouse": "Lighthouse", "rezerv_base": "RezervBase", "sandbox": "Sandbox", "sandbox_high": "Sandbox_high",
    "sandbox_start": "Sandbox_start", "shopping_mall": "Interchange", "shoreline": "Shoreline", "woods": "Woods",
}
# Cada sesión anota el modo elegido (y otra vez al cambiarlo en el menú). Los logs mezclan los
# tres modos, así que cada misión se etiqueta con el modo activo en ese momento.
MODE_RE = re.compile(r"^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3})[^|\n]*\|[^|\n]*\|[^|\n]*\|[^|\n]*\|Session mode: (\w+)", re.M)
MODES = {"pvpseason": "pvp-season", "regular": "regular", "pve": "pve"}


def _ms(ts):
    """Hora local del registro («2026-12-28 02:15:31») en milisegundos. None si no se entiende."""
    try:
        return time.mktime(time.strptime(ts, "%Y-%m-%d %H:%M:%S")) * 1000
    except (ValueError, OverflowError):
        return None


class LogWatcher(threading.Thread):
    def __init__(self):
        super().__init__(daemon=True, name="logs")
        self.status = "Buscando la carpeta de Tarkov…"
        self.folder = None
        self.events = []      # todas las misiones vistas: {key, task, type, dt}
        self.map = None       # nombre interno del último mapa
        self.map_time = None  # cuándo empezó esa partida (ms)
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
            except Exception as exc:   # algo inesperado en un registro no puede detener la lectura para siempre
                self.status = f"No pude leer los logs: {exc!r}"
            time.sleep(2)

    def snapshot(self):
        with self._lock:
            return {"events": list(self.events), "map": self.map, "mapTime": self.map_time, "gameMode": self.game_mode, "folder": self.folder}

    def _tick(self):
        folder = folders.logs_dir(config.load())
        if folder != self.folder:
            self.folder, self._offsets, self._modes = folder, {}, []
            self.map = self.map_time = None
        if not folder or not os.path.isdir(folder):
            self.status = "No encontré la carpeta Logs de Tarkov. Elígela en Sincronizar."
            return
        os.scandir(folder).close()   # no permission: say so (run() shows it), not "there are no logs"
        if not folders.last_session(folder):
            self.status = f"Todavía no hay registros en {folder}. Abre el juego una vez." if folders.is_game_logs(folder) else \
                f"Aquí no hay registros de Tarkov: {folder}. Elige la carpeta Logs, dentro de la del juego."
            return
        sessions = sorted((e for e in os.scandir(folder) if e.is_dir() and e.name.startswith("log_")), key=lambda e: folders.session_key(e.name))
        new_events, new_map, map_ts, files, raid = [], None, None, 0, False
        for s in sessions:
            try:
                inside = sorted(os.scandir(s.path), key=lambda e: e.name)
            except OSError:   # deleted meanwhile, or no permission: the other sessions go on
                continue
            for f in inside:
                low = f.name.lower()
                is_notif = "notifications" in low and low.endswith(".log")
                is_app = "application" in low and low.endswith(".log")
                if not (is_notif or is_app):
                    continue
                files += 1
                # os.stat y no f.stat(): en Windows el tamaño que da el listado de la carpeta no se
                # actualiza mientras el juego tiene el archivo abierto (el mapa llegaba minutos tarde).
                try:
                    size = os.stat(f.path).st_size
                except OSError:   # the rest of this session waits for the next look (its game mode is in the first file)
                    break
                off = self._offsets.get(f.path, 0)
                if size == off:
                    continue
                if size < off:
                    off = 0
                try:
                    with open(f.path, "rb") as fh:
                        fh.seek(off)
                        chunk = fh.read(size - off)
                except OSError:
                    break
                # Solo hasta el último salto de línea (un bloque podría estar a medio escribir).
                cut = chunk.rfind(b"\n")
                if is_notif and cut >= 0:
                    open_ = chunk.rfind(b"\n{", 0, cut)
                    if open_ >= 0 and chunk.find(b"\n}", open_, cut) < 0:
                        cut = chunk.rfind(b"\n", 0, open_)
                    elif b"Got notification" in chunk[chunk.rfind(b"\n", 0, cut) + 1: cut]:
                        cut = chunk.rfind(b"\n", 0, cut)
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
                    for m in MAP_RE.finditer(text):
                        new_map = m.group(2) or PRESETS.get(m.group(1), m.group(1))
                        raid = raid or bool(m.group(1))   # la carga del mapa: empieza una partida, aunque sea en el mismo mapa
                        start = text.rfind("\n", 0, m.start()) + 1
                        map_ts = text[start:start + 19]
        with self._lock:
            fresh = [e for e in new_events if e["key"] not in self._keys]
            for e in fresh:
                self._keys.add(e["key"])
                self.events.append(e)
            if new_map:
                self.map_time = _ms(map_ts)
            if new_map and (raid or new_map != self.map):
                self.map = new_map
                bus.publish("map", {"nameId": new_map, "time": self.map_time})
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
                msg = json.loads(text[start + 1: end + 2]).get("message")
            except ValueError:
                continue
            if not isinstance(msg, dict):
                continue
            kind = msg.get("type")
            if kind not in (10, 11, 12):
                continue
            task = str(msg.get("templateId", "")).split(" ")[0]
            ts = f"{m.group(1)} {m.group(2)}"
            out.append({"key": msg.get("_id") or f"{task}-{kind}-{msg.get('dt')}", "task": task, "type": kind, "dt": msg.get("dt"), "mode": mode_at(ts)})
        return out


watcher = LogWatcher()
