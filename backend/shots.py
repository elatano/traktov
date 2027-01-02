"""Vigila la carpeta de capturas del juego. Tarkov escribe tus coordenadas en el nombre del archivo:
al aparecer una captura nueva, se avisa al instante (posición en el mapa). Solo lee nombres de archivo."""
import os
import re
import threading
import time

from . import config, folders, logs
from .events import bus

IMG_EXT = (".png", ".jpg", ".jpeg")  # Tarkov puede guardar las capturas en PNG o JPG
SHOT_RE = re.compile(r"\d{4}-\d{2}-\d{2}\[\d{2}-\d{2}\]_?(.+) \(\d+\)\.(png|jpe?g)$", re.IGNORECASE)
# Acepta punto o coma decimal (por si el juego usa la configuración regional de Windows).
POS_RE = re.compile(
    r"(-?\d+[.,]\d{2}), (-?\d+[.,]\d{2}), (-?\d+[.,]\d{2})_?"
    r"(-?\d[.,]\d{1,5}), (-?\d[.,]\d{1,5}), (-?\d[.,]\d{1,5}), (-?\d[.,]\d{1,5})"
)


def parse(name):
    m = SHOT_RE.search(name)
    p = POS_RE.search(m.group(1)) if m else None
    if not p:
        return None
    nums = [float(x.replace(",", ".")) for x in p.groups()]
    return {"name": name, "pos": nums[:3], "rot": nums[3:], "time": time.time() * 1000}


class ShotWatcher(threading.Thread):
    def __init__(self):
        super().__init__(daemon=True, name="shots")
        self.folder = None
        self.status = "Buscando la carpeta de capturas…"
        self._seen = set()
        self._missing = None   # carpeta que todavía no existe: el juego la crea con la primera captura

    def run(self):
        while True:
            try:
                self._tick()
            except OSError as exc:
                self.status = f"No pude leer la carpeta de capturas: {exc}"
            except Exception as exc:
                self.status = f"No pude leer la carpeta de capturas: {exc!r}"
            time.sleep(0.3)

    def _tick(self):
        folder = config.shots_dir(config.load())
        if folder != self.folder:
            self.folder = folder
            self._seen = set()
            if not os.path.isdir(folder):
                self.status = f"No existe la carpeta {folder} (haz una captura en el juego o elige otra)"
                self.folder, self._missing = None, folder
                return
            # Las capturas viejas no cuentan: solo las nuevas (si la carpeta recién apareció, todas lo son).
            if folder != self._missing:
                self._seen = {e.name for e in os.scandir(folder) if e.name.lower().endswith(IMG_EXT)}
            self._missing = None
            if folders.has_game_shots(folder):
                self.status = f"Vigilando {folder}"
            elif folders.find_shots(folder):
                self.status = f"Vigilando {folder} · Todavía no hay capturas: saca una en la partida con la tecla de captura del juego."
            else:
                self.status = f"Vigilando {folder}, pero ahí no hay capturas del juego. Elige la carpeta Screenshots."
            return
        if not self.folder or not os.path.isdir(self.folder):
            self.folder = None
            return
        fresh = sorted(e.name for e in os.scandir(self.folder) if e.name.lower().endswith(IMG_EXT) and e.name not in self._seen)
        for name in fresh:
            self._seen.add(name)
            shot = parse(name)
            if shot or folders.GAME_SHOT_RE.match(name):
                self.status = f"Vigilando {self.folder}"
            if shot:
                shot["mapTime"] = logs.watcher.map_time   # para notar si el mapa anotado es de otra partida
                bus.publish("position", shot)
            else:
                bus.publish("menushot", {"name": name, "time": time.time() * 1000})


watcher = ShotWatcher()
