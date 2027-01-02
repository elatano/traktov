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
        self._want = "regular"   # el último modo pedido: la respuesta atrasada de otro se descarta
        self.when = 0            # cuándo se bajaron estos precios
        self.icons_ready = False
        self._lock = threading.Lock()
        self._loading = False

    # ----- datos -----
    def load(self, mode="regular"):
        self._want = mode
        try:
            return self._load(mode)
        except Exception:
            if not self._load(mode, True):
                raise

    def freshen(self):
        """Precios de más de 12 horas (el programa quedó abierto): se bajan de nuevo sin detener el escáner."""
        now = time.time()
        if self.ready and now - self.when > 12 * 3600 and now - getattr(self, "_asked", 0) > 1800:
            self._asked = now
            threading.Thread(target=self.load, args=(self._want,), daemon=True, name="items").start()

    def _load(self, mode, any_age=False):
        cache = os.path.join(config.APP_DIR, f"items-{mode}.json")
        try:
            if os.path.exists(cache) and (any_age or time.time() - os.path.getmtime(cache) < 12 * 3600):
                with open(cache, encoding="utf-8") as f:
                    saved = json.load(f)
                if not any("sizes" in it for it in saved.values()):   # a list from before the guns had their real size
                    raise ValueError
                if self._want != mode:
                    return True
                self.items = saved
                self.when = os.path.getmtime(cache)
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
        builds = {}   # weapon -> every size its ready-made builds have
        for it in raw.values():
            base = (it.get("properties") or {}).get("baseItem")
            if base:
                builds.setdefault(base, set()).add((it.get("width") or 1, it.get("height") or 1))
        for iid, it in raw.items():
            prop = it.get("properties") or {}
            stock = raw.get(prop.get("defaultPreset")) if isinstance(prop.get("defaultPreset"), str) else None
            if stock:
                it = dict(it, width=stock.get("width"), height=stock.get("height"), sellToTrader=stock.get("sellToTrader"),
                          gridImageLink=stock.get("gridImageLink") or it.get("gridImageLink"))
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
            if stock:
                items[iid]["sizes"] = sorted(builds.get(iid, set()) | {(items[iid]["w"], items[iid]["h"])})
        with open(cache, "w", encoding="utf-8") as f:
            json.dump(items, f)
        if self._want != mode:
            return True
        self.items = items
        self.when = time.time()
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
        path = os.path.join(GRID_DIR, item["id"] + ("-b" if item.get("sizes") else "") + ".webp")
        if not os.path.exists(path) and item["grid"]:
            req = urllib.request.Request(item["grid"], headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
            tmp = f"{path}.{threading.get_ident()}"
            with open(tmp, "wb") as f:
                f.write(data)
            os.replace(tmp, path)
        return path

    def _feat_cache(self):
        return os.path.join(config.APP_DIR, f"huellas2-{CELL_FEAT}-{TEXT_ROWS}.npz")

    def _load_feat_cache(self):
        try:
            data = np.load(self._feat_cache(), allow_pickle=False)
            groups = {}
            for key in data.files:
                if key.startswith("ids_"):
                    w, h = map(int, key[4:].split("x"))
                    groups[(w, h)] = (list(data[key]), data[f"mat_{w}x{h}"])
            return groups   # whatever is there; what is missing is added by _build_icons
        except Exception:   # also a cut-off file: it is made again
            pass
        return None

    def _build_icons(self):
        try:
            if not self.ready:
                self.load(config.load().get("mode", "regular"))
            cached = self._load_feat_cache() or {}
            known = {i for ids, _ in cached.values() for i in ids}
            pics = [it for it in self.items.values() if it["grid"]]
            todo = [it for it in pics if it["id"] not in known]
            if len(todo) <= 0.05 * len(pics):   # good enough to start with; the few missing ones follow
                self.by_size = cached
                self.icons_ready = True
                self.status = f"Listo: {len(self.items)} ítems"
                if not todo:
                    return
            os.makedirs(GRID_DIR, exist_ok=True)
            done = 0
            groups = {k: (list(ids), list(mat)) for k, (ids, mat) in cached.items()}
            with concurrent.futures.ThreadPoolExecutor(max_workers=16) as pool:
                futures = {pool.submit(self._fetch_grid, it): it for it in todo}
                for fut in concurrent.futures.as_completed(futures):
                    it = futures[fut]
                    done += 1
                    if done % 200 == 0:
                        self.status = f"Preparando imágenes de ítems… {done}/{len(todo)}"
                    try:
                        path = fut.result()
                        try:
                            with Image.open(path) as img:
                                feat = feature(img, it["w"], it["h"])
                        except Exception:   # cut-off file: away with it, fetched again next time
                            if os.path.exists(path):
                                os.remove(path)
                            raise
                        groups.setdefault((it["w"], it["h"]), ([], []))
                        groups[(it["w"], it["h"])][0].append(it["id"])
                        groups[(it["w"], it["h"])][1].append(feat)
                    except Exception:
                        continue
            if sum(len(ids) for ids, _ in groups.values()) < 0.9 * len(pics):
                raise OSError(config.tr("sin conexión", "no connection"))
            self.by_size = {k: (ids, np.stack(feats)) for k, (ids, feats) in groups.items()}
            arrays = {}
            for (w, h), (ids, mat) in self.by_size.items():
                arrays[f"ids_{w}x{h}"] = np.array(ids)
                arrays[f"mat_{w}x{h}"] = mat
            if sum(len(v[0]) for v in self.by_size.values()) > len(known):   # only when there is something new, and whole or not at all
                tmp = self._feat_cache()[:-4] + ".new.npz"
                np.savez(tmp, **arrays)
                os.replace(tmp, self._feat_cache())
            self.icons_ready = True
            self.status = f"Listo: {len(self.items)} ítems, {sum(len(v[0]) for v in self.by_size.values())} imágenes"
        except Exception as exc:
            self.status = f"Error preparando ítems: {exc}"
        finally:
            self._loading = False

    def alike(self, img, iid, box, rotated=False):
        """How much the picture inside `box` looks like item `iid` (-1 to 1; the best of a few small shifts)."""
        if getattr(self, "_rows_of", None) is not self.by_size:
            self._rows = {i: (size, n) for size, (ids, _) in self.by_size.items() for n, i in enumerate(ids)}
            self._rows_of = self.by_size
        size, n = self._rows.get(iid, (None, 0))
        if not size:
            return 0.5   # no picture of it: the label alone decides
        own = self.by_size[size][1][n]
        # No cuentan la esquina con la cantidad o la marca FIR ni, en un ítem girado, su etiqueta (queda a la izquierda).
        keep = np.ones((size[1] * CELL_FEAT - TEXT_ROWS, size[0] * CELL_FEAT), bool)
        if rotated:
            keep[:, :TEXT_ROWS] = False
            keep[:5 - TEXT_ROWS, -3:] = False
        else:
            keep[-3:, -5:] = False
        part = lambda v: (lambda q: q - q.mean(axis=0))(v.reshape(-1, 3)[keep.ravel()])
        own = part(own)
        x1, y1, x2, y2 = box
        step = max(2, round((x2 - x1) / (size[1] if rotated else size[0]) / 25))
        best = -1.0
        for dx in (-step, 0, step):
            for dy in (-step, 0, step):
                crop = img.crop((int(x1 + dx), int(y1 + dy), int(x2 + dx), int(y2 + dy)))
                f = part(feature(crop.transpose(Image.ROTATE_90) if rotated else crop, *size))
                best = max(best, float((f * own).sum() / (np.sqrt(float((f * f).sum()) * float((own * own).sum())) + 1e-6)))
        return best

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
