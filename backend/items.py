"""Base de ítems para el escáner: nombres, tamaño en casillas, precios y una "huella" de su imagen de
inventario (las imágenes de tarkov.dev son iguales a cómo se ve cada ítem en el juego)."""
import concurrent.futures
import io
import json
import os
import threading
import time
import urllib.request

import numpy as np
from PIL import Image

from . import config

BASE = "https://json.tarkov.dev/"
GRID_DIR = os.path.join(config.APP_DIR, "grid")
CELL_FEAT = 12         # píxeles de la huella por casilla
TEXT_ROWS = 3          # filas de arriba que se ignoran (ahí va el nombre corto, que cambia con el idioma)
UA = {"User-Agent": "Traktov/1.0"}


def _get_json(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))


def feature(img, w, h):
    """Huella de una imagen de w x h casillas: color reducido, sin la franja del nombre, brillo normalizado."""
    small = np.asarray(img.convert("RGB").resize((w * CELL_FEAT, h * CELL_FEAT), Image.BILINEAR), dtype=np.float32)
    small = small[TEXT_ROWS:, :, :]
    small -= small.reshape(-1, 3).mean(axis=0)
    return small.ravel()


class ItemDB:
    def __init__(self):
        self.items = {}       # id -> datos
        self.by_size = {}     # (w, h) -> (ids, matriz de huellas)
        self.status = "Sin cargar"
        self.ready = False
        self.icons_ready = False
        self._lock = threading.Lock()
        self._loading = False

    # ----- datos -----
    def load(self, mode="regular"):
        try:
            return self._load(mode)
        except Exception:
            if not self._load(mode, True):
                raise

    def _load(self, mode, any_age=False):
        cache = os.path.join(config.APP_DIR, f"items-{mode}.json")
        try:
            if os.path.exists(cache) and (any_age or time.time() - os.path.getmtime(cache) < 12 * 3600):
                with open(cache, encoding="utf-8") as f:
                    self.items = json.load(f)
                self.ready = True
                self.status = f"{len(self.items)} ítems (caché)"
                return True
        except (OSError, ValueError):
            pass
        if any_age:
            return False
        self.status = "Descargando lista de ítems…"
        raw = _get_json(f"{BASE}{mode}/items")["data"]["items"]
        en = _get_json(f"{BASE}{mode}/items_en")["data"]
        try:
            es = _get_json(f"{BASE}{mode}/items_es")["data"]
        except Exception:
            es = {}
        items = {}
        for iid, it in raw.items():
            best = max(it.get("sellToTrader") or [], key=lambda s: s.get("priceRUB") or 0, default=None)
            items[iid] = {
                "id": iid,
                "n": es.get(it["name"]) or en.get(it["name"]) or it["name"],
                "nEn": en.get(it["name"]) or it["name"],
                "s": es.get(it["shortName"]) or en.get(it["shortName"]) or "",
                "sEn": en.get(it["shortName"]) or "",
                "w": it.get("width") or 1,
                "h": it.get("height") or 1,
                "grid": it.get("gridImageLink") or "",
                "icon": it.get("iconLink") or "",
                "price": it.get("avg24hPrice") or it.get("lastLowPrice") or 0,
                "trader": best.get("trader") if best else None,
                "traderPrice": best.get("priceRUB") if best else 0,
            }
        self.items = items
        with open(cache, "w", encoding="utf-8") as f:
            json.dump(items, f)
        self.ready = True
        self.status = f"{len(items)} ítems"

    # ----- huellas de las imágenes -----
    def ensure_icons(self):
        with self._lock:
            if self.icons_ready or self._loading:
                return
            self._loading = True
        threading.Thread(target=self._build_icons, daemon=True, name="icons").start()

    def _fetch_grid(self, item):
        path = os.path.join(GRID_DIR, item["id"] + ".webp")
        if not os.path.exists(path) and item["grid"]:
            req = urllib.request.Request(item["grid"], headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
            with open(path, "wb") as f:
                f.write(data)
        return path

    def _feat_cache(self):
        return os.path.join(config.APP_DIR, f"huellas-{CELL_FEAT}-{TEXT_ROWS}.npz")

    def _load_feat_cache(self):
        try:
            data = np.load(self._feat_cache(), allow_pickle=False)
            groups = {}
            for key in data.files:
                if key.startswith("ids_"):
                    w, h = map(int, key[4:].split("x"))
                    groups[(w, h)] = (list(data[key]), data[f"mat_{w}x{h}"])
            ids = {i for v in groups.values() for i in v[0]}
            if groups and len(ids) >= 0.95 * len([it for it in self.items.values() if it["grid"]]):
                return groups
        except (OSError, ValueError, KeyError):
            pass
        return None

    def _build_icons(self):
        try:
            if not self.ready:
                self.load(config.load().get("mode", "regular"))
            cached = self._load_feat_cache()
            if cached:
                self.by_size = cached
                self.icons_ready = True
                self.status = f"Listo: {len(self.items)} ítems"
                return
            os.makedirs(GRID_DIR, exist_ok=True)
            todo = [it for it in self.items.values() if it["grid"]]
            done = 0
            groups = {}
            with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool:
                futures = {pool.submit(self._fetch_grid, it): it for it in todo}
                for fut in concurrent.futures.as_completed(futures):
                    it = futures[fut]
                    done += 1
                    if done % 200 == 0:
                        self.status = f"Preparando imágenes de ítems… {done}/{len(todo)}"
                    try:
                        path = fut.result()
                        with Image.open(path) as img:
                            feat = feature(img, it["w"], it["h"])
                        groups.setdefault((it["w"], it["h"]), ([], []))
                        groups[(it["w"], it["h"])][0].append(it["id"])
                        groups[(it["w"], it["h"])][1].append(feat)
                    except Exception:
                        continue
            self.by_size = {k: (ids, np.stack(feats)) for k, (ids, feats) in groups.items()}
            arrays = {}
            for (w, h), (ids, mat) in self.by_size.items():
                arrays[f"ids_{w}x{h}"] = np.array(ids)
                arrays[f"mat_{w}x{h}"] = mat
            np.savez(self._feat_cache(), **arrays)
            self.icons_ready = True
            self.status = f"Listo: {len(self.items)} ítems, {sum(len(v[0]) for v in self.by_size.values())} imágenes"
        except Exception as exc:
            self.status = f"Error preparando ítems: {exc}"
        finally:
            self._loading = False

    def identify(self, img, w, h, k=5):
        """Devuelve [(id, distancia)] de los k más parecidos entre los ítems de ese tamaño."""
        entry = self.by_size.get((w, h))
        if not entry:
            return []
        ids, mat = entry
        f = feature(img, w, h)
        d = np.abs(mat - f).mean(axis=1)
        order = np.argsort(d)[:k]
        return [(ids[i], float(d[i])) for i in order]


db = ItemDB()
