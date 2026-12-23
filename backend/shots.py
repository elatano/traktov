"""Vigila la carpeta de capturas del juego. Tarkov escribe tus coordenadas en el nombre del archivo:
al aparecer una captura nueva, se avisa al instante (posición en el mapa). Solo lee nombres de archivo."""
import os
import re
import threading
import time

from . import config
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

    def run(self):
        while True:
            try:
                self._tick()
            except OSError as exc:
                self.status = f"No pude leer la carpeta de capturas: {exc}"
            time.sleep(0.3)

    def _tick(self):
        folder = config.shots_dir(config.load())
        if folder != self.folder:
            self.folder = folder
            self._seen = set()
            if not os.path.isdir(folder):
                self.status = f"No existe la carpeta {folder} (haz una captura en el juego o elige otra)"
                self.folder = None
                return
            # Las capturas viejas no cuentan: solo las nuevas.
            self._seen = {e.name for e in os.scandir(folder) if e.name.lower().endswith(IMG_EXT)}
            self.status = f"Vigilando {folder}"
            return
        if not self.folder or not os.path.isdir(self.folder):
            self.folder = None
            return
        fresh = sorted(e.name for e in os.scandir(self.folder) if e.name.lower().endswith(IMG_EXT) and e.name not in self._seen)
        for name in fresh:
            self._seen.add(name)
            shot = parse(name)
            if shot:
                bus.publish("position", shot)
            else:
                bus.publish("menushot", {"name": name, "time": time.time() * 1000})


watcher = ShotWatcher()
