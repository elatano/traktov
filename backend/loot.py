"""Modo looteo: reconoce el ítem que está bajo el mouse y lo avisa al PC/celular.

Cómo, sin tocar el juego:
  - pregunta a Windows dónde está el mouse y qué ventana está al frente (no lee nada del juego);
  - copia un recuadro chico de la pantalla alrededor del mouse (como una captura) y lo analiza en memoria;
  - nada se dibuja encima del juego, no se simulan teclas ni clics, no se guardan archivos.
Solo trabaja cuando lo activas y Tarkov es la ventana del frente.
"""
import asyncio
import ctypes
import ctypes.wintypes as wt
import difflib
import io
import os
import threading
import time

import mss
import numpy as np
from PIL import Image, ImageDraw

from . import config
from .events import bus
from .items import db

user32 = ctypes.windll.user32


def cursor_pos():
    pt = wt.POINT()
    user32.GetCursorPos(ctypes.byref(pt))
    return pt.x, pt.y


def foreground_title():
    hwnd = user32.GetForegroundWindow()
    buf = ctypes.create_unicode_buffer(256)
    user32.GetWindowTextW(hwnd, buf, 256)
    return buf.value


def is_tarkov_foreground():
    return foreground_title().lower().replace(" ", "") in ("escapefromtarkov", "escapefromtarkovarena")


def _game_size():
    """Width and height of the window in front (the game's, when this is asked)."""
    r = wt.RECT()
    user32.GetClientRect(user32.GetForegroundWindow(), ctypes.byref(r))
    return r.right, r.bottom


# ---------------------------------------------------------------- detección del ítem bajo el mouse
def _phase(profile, cell):
    """Desfase de la grilla: el corrimiento con más bordes repetidos cada `cell` píxeles."""
    scores = [profile[ph::cell].sum() for ph in range(cell)]
    return int(np.argmax(scores))


class Grid:
    """Grilla de casillas alrededor del mouse y qué tan marcado está cada tramo de línea."""

    def __init__(self, gray, cell):
        self.cell = cell
        self.gx = np.abs(np.diff(gray, axis=1))
        self.gy = np.abs(np.diff(gray, axis=0))
        self.th = max(8.0, float(np.percentile(self.gx, 85)))
        self.px = _phase((self.gx > self.th).sum(axis=0).astype(float), cell)
        self.py = _phase((self.gy > self.th).sum(axis=1).astype(float), cell)
        self.H, self.W = gray.shape

    def vline(self, i, j):
        """Fracción del tramo vertical a la izquierda de la casilla (i, j) que tiene borde."""
        x = self.px + i * self.cell
        y1, y2 = self.py + j * self.cell + 4, self.py + (j + 1) * self.cell - 4
        if x < 1 or x >= self.W - 1 or y1 < 0 or y2 > self.H:
            return 0.0
        col = np.maximum(self.gx[y1:y2, x - 1], self.gx[y1:y2, x])
        return float((col > self.th).mean())

    def hline(self, i, j):
        y = self.py + j * self.cell
        x1, x2 = self.px + i * self.cell + 4, self.px + (i + 1) * self.cell - 4
        if y < 1 or y >= self.H - 1 or x1 < 0 or x2 > self.W:
            return 0.0
        row = np.maximum(self.gy[y - 1, x1:x2], self.gy[y, x1:x2])
        return float((row > self.th).mean())

    def border(self, left, top, w, h):
        """Qué tan completo es el contorno del rectángulo de casillas (0 a 1)."""
        sides = [self.vline(left, top + j) for j in range(h)] + [self.vline(left + w, top + j) for j in range(h)]
        sides += [self.hline(left + i, top) for i in range(w)] + [self.hline(left + i, top + h) for i in range(w)]
        return sum(sides) / len(sides)

    def periodicity(self):
        """Qué tanto se repiten los bordes exactamente cada casilla, en ambos ejes (el menor de los dos).
        La grilla del inventario da 2 o más; una escena de la incursión o un menú, cerca de 1 (sus bordes
        no se repiten a esa distancia). Así no se analiza lo que no es un inventario."""
        def ratio(profile, ph):
            on = np.zeros(len(profile), bool)
            for k in range(ph, len(profile), self.cell):
                on[max(0, k - 1):k + 1] = True
            return float(profile[on].mean() / max(1e-6, profile[~on].mean()))
        return min(ratio((self.gx > self.th).sum(axis=0).astype(float), self.px),
                   ratio((self.gy > self.th).sum(axis=1).astype(float), self.py))

    def is_label(self, x1, y1, x2, y2):
        """¿Ese renglón de texto (en píxeles de la captura) es el nombre corto de una casilla? Esos van
        pegados arriba a la derecha de cada ítem: borde derecho junto a una línea vertical de la grilla y
        borde de arriba junto a una horizontal."""
        c = self.cell
        dx = (self.px - x2) % c          # cuánto falta hasta la línea vertical de la derecha
        dy = (y1 - self.py) % c          # cuánto bajó desde la línea horizontal de arriba
        return (dx <= 10 or dx >= c - 2) and dy <= 0.35 * c and (y2 - y1) <= 0.3 * c

    def inner(self, left, top, w, h):
        """Qué tanto se ven líneas de casillas DENTRO del rectángulo (0 a 1). Un ítem las tapa: si se
        ven, el rectángulo junta varias casillas sueltas (por ejemplo un ítem chico y casillas vacías)."""
        lines = [self.vline(left + i, top + j) for i in range(1, w) for j in range(h)]
        lines += [self.hline(left + i, top + j) for i in range(w) for j in range(1, h)]
        return sum(lines) / len(lines) if lines else 0.0


def locate(img, gray, cx, cy, cell, max_side=6, g=None):
    """Prueba cada tamaño y posición posibles del ítem que contiene (cx, cy) y devuelve el mejor:
    (rect, candidatos, puntaje). Puntaje = parecido con la imagen + castigo si faltan bordes."""
    g = g or Grid(gray, cell)
    i0, j0 = (cx - g.px) // cell, (cy - g.py) // cell
    best = None
    # Tamaños posibles en la grilla: los de la base y los mismos girados (el ítem puede estar rotado).
    footprints = {}
    for (w, h) in db.by_size:
        if w <= max_side and h <= max_side:
            footprints.setdefault((w, h), []).append(((w, h), False))
            if w != h:
                footprints.setdefault((h, w), []).append(((w, h), True))
    # 1) Contornos posibles (barato): solo los que coinciden con líneas de la grilla.
    hyps = []
    for (w, h), classes in footprints.items():
        for ox in range(w):
            for oy in range(h):
                left, top = i0 - ox, j0 - oy
                x1, y1 = g.px + left * cell, g.py + top * cell
                x2, y2 = x1 + w * cell, y1 + h * cell
                if x1 < 0 or y1 < 0 or x2 > g.W or y2 > g.H:
                    continue
                bscore = g.border(left, top, w, h)
                if bscore >= 0.55 and g.inner(left, top, w, h) < 0.9:
                    hyps.append((bscore, (x1, y1, x2, y2, w, h), classes))
    # 2) Comparar imágenes solo para los mejores contornos.
    hyps.sort(key=lambda t: -t[0])
    for bscore, rect, classes in hyps[:8]:
        x1, y1, x2, y2, w, h = rect
        crop = img.crop((x1 + 1, y1 + 1, x2, y2))
        cands = []
        for (cw, ch), rotated in classes:
            cands += db.identify(crop.transpose(Image.ROTATE_90) if rotated else crop, cw, ch)
        if not cands:
            continue
        cands.sort(key=lambda c: c[1])
        score = cands[0][1] + 10 * (1 - bscore)
        if best is None or score < best[2]:
            best = (rect, cands, score)
    return best


def read_short_name(crop, cell):
    """Lee el nombre corto que el juego dibuja arriba a la derecha de cada ítem (siempre visible)."""
    w = crop.width
    strip = crop.crop((max(0, w - int(cell * 1.6)), 0, w, int(cell * 0.32)))
    strip = strip.resize((strip.width * 3, strip.height * 3), Image.LANCZOS)
    try:
        return " ".join(_ocr(strip))
    except Exception:
        return ""


# ---------------------------------------------------------------- lectura de texto (cartel del nombre)
_engine = None


def _ocr(img):
    return [t for t, _ in _ocr_lines(img)]


def _ocr_lines(img):
    """Renglones leídos y dónde está cada uno en `img`: [(texto, (x1, y1, x2, y2))]."""
    return [(t, b) for t, b, _ in _ocr_words(img)]


def _ocr_words(img):
    """Lo mismo, y además las palabras de cada renglón: [(texto, caja, [(palabra, caja)])]."""
    global _engine
    from winsdk.windows.media.ocr import OcrEngine
    from winsdk.windows.graphics.imaging import SoftwareBitmap, BitmapPixelFormat, BitmapAlphaMode
    from winsdk.windows.storage.streams import DataWriter

    async def run():
        # El lector de Windows tarda más de un segundo en crearse: se crea una vez y se reutiliza.
        global _engine
        if _engine is None:
            _engine = OcrEngine.try_create_from_user_profile_languages()
        eng = _engine
        rgba = img.convert("RGBA")
        w = DataWriter()
        w.write_bytes(rgba.tobytes())
        sb = SoftwareBitmap.create_copy_from_buffer(w.detach_buffer(), BitmapPixelFormat.RGBA8, rgba.width, rgba.height, BitmapAlphaMode.PREMULTIPLIED)
        res = await eng.recognize_async(sb)
        out = []
        for line in res.lines:
            ws = [(wd.text, (b.x, b.y, b.x + b.width, b.y + b.height)) for wd in line.words for b in [wd.bounding_rect]]
            out.append((line.text, _around([b for _, b in ws]), ws))
        return out

    return asyncio.run(run())


def _around(boxes):
    return (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes)) if boxes else (0, 0, 0, 0)


def _split_labels(words, cell):
    """Separa dos etiquetas leídas como un solo renglón. Toda etiqueta termina en el borde derecho de una casilla, así que
    se corta después de cada palabra que termina un número entero de casillas antes que la última."""
    end, parts, cur = words[-1][1][2], [], []
    for word in words:
        cur.append(word)
        off = (end - word[1][2]) / cell
        if off > 0.5 and abs(off - round(off)) < 0.08:
            parts.append(cur)
            cur = []
    parts.append(cur)
    return [(" ".join(t for t, _ in p), _around([b for _, b in p])) for p in parts] if len(parts) > 1 else []


def _norm(s):
    return "".join(ch for ch in s.lower().replace("ø", "0") if ch.isalnum() or ch == " ").strip()


_names = {"items": None, "list": [], "exact": {}, "words": {}}


def _words(s):
    return {w for w in s.split() if len(w) >= 3}


def _name_index():
    """Nombres normalizados de todos los ítems y, por cada palabra, en qué nombres aparece (se arma una
    vez por lista de ítems, no en cada lectura)."""
    if _names["items"] is not db.items:
        lst = [(it["id"], _norm(it[k])) for k in ("n", "nEn") for it in db.items.values() if it.get(k)]
        lst = [(i, n) for i, n in lst if n]
        words = {}
        for pos, (_, n) in enumerate(lst):
            for w in _words(n):
                words.setdefault(w, []).append(pos)
        _names.update(items=db.items, list=lst, exact={n: i for i, n in lst}, words=words)
    return _names


_shorts = {"items": None, "by_size": {}}
# Letras que el lector de Windows confunde en el texto chico de las casillas (l/i, f/i, t/i…).
_SKELETON = str.maketrans({"l": "i", "1": "i", "|": "i", "!": "i", "f": "i", "t": "i", "0": "o", "5": "s", "8": "b"})


def _skel(s):
    return s.replace(" ", "").translate(_SKELETON)


def match_short(text, w, h, prefer=()):
    """Ítem cuyo nombre corto (el de la esquina de la casilla) se parece a `text`, entre los de ese
    tamaño (en cualquier orientación), tolerando las letras que el lector confunde. Si varios ítems
    comparten ese nombre corto, el que la imagen puso más arriba (prefer); si dos nombres distintos
    quedan casi igual de parecidos, no se elige ninguno (mejor esperar el cartel que equivocarse)."""
    if _shorts["items"] is not db.items:
        by = {}
        for it in db.items.values():
            for k in ("s", "sEn"):
                n = _norm(it.get(k) or "")
                if n:
                    by.setdefault((it.get("w") or 1, it.get("h") or 1), []).append((it["id"], n, _skel(n)))
        _shorts.update(items=db.items, by_size=by)
    t = _norm(text)
    if len(t) < 2:
        return None
    cands = _shorts["by_size"].get((w, h), []) + ([] if w == h else _shorts["by_size"].get((h, w), []))
    # Primero la coincidencia exacta (lo habitual); si no hay, la más parecida.
    scored = [(1.0, iid, n) for iid, n, _ in cands if n == t]
    if not scored:
        ts = _skel(t)
        for iid, n, ns in cands:
            # Etiqueta cortada: el juego recorta las largas ("TG Reunió" de "TG Reunión") y el lector a
            # veces pierde el comienzo ("Reunió"). Si lo leído es un trozo seguido del nombre corto y cubre
            # buena parte de él, cuenta casi como igual (gana a "parecidos" como "Reun. 1").
            if len(ts) >= 5 and ts in ns and len(ts) >= 0.5 * len(ns):
                scored.append((0.96, iid, n))
                continue
            if len(t) <= 5:   # textos muy cortos: solo iguales (salvo letras confundidas), no "parecidos"
                if ts == ns:
                    scored.append((0.99, iid, n))
                continue
            m = difflib.SequenceMatcher(None, ts, ns)
            if m.real_quick_ratio() >= 0.82 and m.quick_ratio() >= 0.82:
                sc = m.ratio()
                if sc >= 0.82:
                    scored.append((sc, iid, n))
    if not scored:
        return None
    top = max(sc for sc, _, _ in scored)
    best_names = {n for sc, _, n in scored if sc >= top - 0.02}
    if top < 1.0 and any(n not in best_names and sc >= top - 0.06 for sc, _, n in scored):
        return None
    if top == 0.96 and len(best_names) > 1:   # trozo que calza en dos nombres distintos: no se sabe cuál
        return None
    return {iid for sc, iid, n in scored if n in best_names}


def _short_set():
    if _shorts.get("set_items") is not db.items:
        _shorts["set"] = {_norm(it.get(k) or "") for it in db.items.values() for k in ("s", "sEn")} - {""}
        _shorts["set_items"] = db.items
    return _shorts["set"]


def _short_index():
    """Nombre corto normalizado -> ítems, y lo mismo con las letras que el lector confunde."""
    if _shorts.get("idx_items") is not db.items:
        exact, skel = {}, {}
        for it in db.items.values():
            for k in ("s", "sEn"):
                n = _norm(it.get(k) or "")
                if n:
                    exact.setdefault(n, set()).add(it["id"])
                    skel.setdefault(_skel(n), set()).add(it["id"])
        _shorts.update(idx_items=db.items, exact=exact, skel=skel)
    return _shorts["exact"], _shorts["skel"]


LOOKS_LIKE, TWINS = 0.50, 0.04


def by_picture(img, shapes):
    """Which of the items in `shapes` {id: [(box, rotated), ...]} is the one in the picture: (id, box, doubtful).
    (None, None, False) if it looks like none of them; doubtful if two look the same and sell for different prices."""
    seen = []
    for iid, boxes in shapes.items():
        sc, box = max(((db.alike(img, iid, b, r), b) for b, r in boxes), key=lambda t: t[0])
        if sc >= LOOKS_LIKE:
            seen.append((sc, iid, box))
    if not seen:
        return None, None, False, 0
    seen.sort(key=lambda t: -t[0])
    worth = lambda i: (db.items[i].get("price") or 0, db.items[i].get("traderPrice") or 0)
    if any(seen[0][0] - sc < TWINS and worth(i) != worth(seen[0][1]) for sc, i, _ in seen[1:]):
        return None, seen[0][2], True, seen[0][0]
    return seen[0][1], seen[0][2], False, seen[0][0]


def read_labels(img, cx, cy, cell, scale=None):
    """Lee los textos de la zona donde puede estar la etiqueta del ítem bajo el mouse: arriba y a la
    derecha del mouse (la etiqueta va en la esquina de arriba a la derecha del ítem). Devuelve
    [(texto, (x1, y1, x2, y2))] en píxeles de `img`."""
    scale = scale or 2.5 * 63 / cell   # the letters always the same size, whatever the screen
    L, T = max(0, cx - 2 * cell), max(0, cy - 6 * cell)
    R, B = min(img.width, cx + 6 * cell), min(img.height, cy + cell // 3)
    reg = img.crop((L, T, R, B))
    big = reg.resize((int(reg.width * scale), int(reg.height * scale)), Image.LANCZOS)
    try:
        exact, skel = _short_index()
        lines = []
        for t, b, ws in _ocr_words(big):
            n = _norm(t)
            lines += [(t, b)] if n in exact or _skel(n) in skel or not ws else _split_labels(ws, cell * scale) or [(t, b)]
    except Exception:
        return []
    return [(t, (L + b[0] / scale, T + b[1] / scale, L + b[2] / scale, T + b[3] / scale)) for t, b in lines]


def match_label(img, lines, cx, cy, cell):
    """El ítem bajo el mouse según las etiquetas: una etiqueta que es el nombre corto de un ítem cuyo
    tamaño (en cualquier orientación), medido desde esa esquina, cubre al mouse. Si varias calzan, la más
    cercana. Si el nombre corto lo comparten varios ítems, decide la imagen.
    Devuelve (id, rect, texto, cuántas etiquetas parecían de ítems) o (None, None, None, n)."""
    exact, skel = _short_index()
    found = []
    n_labels = 0
    for text, (x1, y1, x2, y2) in lines:
        if y2 - y1 > 0.35 * cell:          # letra grande: no es una etiqueta de casilla
            continue
        n = _norm(text)
        if len(n) < 2:
            continue
        ids = exact.get(n) or skel.get(_skel(n))
        if not ids:
            continue
        n_labels += 1
        s = cell / 63
        right, top = x2 + 3 * s, y1 - 4 * s   # esquina del ítem: la etiqueta va pegada arriba a la derecha
        shapes = {}
        for iid in ids:
            it = db.items.get(iid) or {}
            sizes = it.get("sizes") or [(it.get("w") or 1, it.get("h") or 1)]
            for w, h in sizes:
                for ww, hh in {(w, h), (h, w)}:
                    if right - ww * cell - 3 * s <= cx <= right + 3 * s and top - 3 * s <= cy <= top + hh * cell + 3 * s:
                        shapes.setdefault(iid, []).append(((right - ww * cell, top, right, top + hh * cell), (ww, hh) != (w, h)))
        if shapes:
            found.append(((right - cx) + (cy - top), shapes, text))
    best = None
    for _, shapes, text in sorted(found, key=lambda t: t[0]):
        iid, box, doubtful, score = by_picture(img, shapes)
        if iid or doubtful:   # primero el que está de verdad bajo el mouse, después el más parecido
            rank = (box[0] <= cx < box[2] and box[1] <= cy < box[3], score)
            if best is None or rank > best[0]:
                best = (rank, iid, box, text)
    return (*best[1:], n_labels) if best else (None, None, None, n_labels)
def match_name_ex(lines):
    """Ítem cuyo nombre completo calza con algún renglón leído (o 2-3 renglones unidos, porque el juego
    parte los nombres largos). Devuelve (id, parecido, renglón dudoso). Si dos ítems distintos quedan
    casi igual de parecidos (p. ej. "...combate SJ1" y "...combate SJ6" cuando el lector leyó "SJI" o
    "SOS"), no elige: devuelve (None, parecido, ese renglón) para releerlo mejor."""
    if not lines or not db.ready:
        return None, 0, None
    idx = _name_index()
    # Un renglón igual al nombre corto de algún ítem es la etiqueta de una casilla vecina ("Tornillos"),
    # no el cartel del ítem bajo el mouse: no sirve para decidir.
    shorts = _short_set()
    lines = [l for l in lines if _norm(l) not in shorts]
    # Los nombres largos el juego los parte en 2 o 3 renglones: también se prueban unidos (solo los
    # renglones largos, como los del cartel; los nombres cortos de la grilla no).
    long_lines = [l for l in lines if len(_norm(l)) >= 6]
    joined = [" ".join(long_lines[i:i + k]) for k in (3, 2) for i in range(len(long_lines) - k + 1)]
    scores = {}   # id -> (parecido, renglón)
    for line in joined + list(lines):
        ln = _norm(line)
        if len(ln) < 4:
            continue
        if ln in idx["exact"]:
            return idx["exact"][ln], 1.0, None
        if len(ln) < 10:
            continue
        # Solo se compara con los nombres que comparten alguna palabra con el renglón (no con todos).
        cand = set()
        for w in _words(ln):
            cand.update(idx["words"].get(w, ()))
        for pos in cand:
            iid, n = idx["list"][pos]
            # Con largos muy distintos el parecido no puede pasar de 0.82 (descarta casi todo sin calcular).
            if abs(len(n) - len(ln)) > 0.31 * max(len(n), len(ln)):
                continue
            m = difflib.SequenceMatcher(None, ln, n)
            if m.quick_ratio() < 0.86:
                continue
            sc = m.ratio()
            if sc > 0.86 and sc > scores.get(iid, (0, ""))[0]:
                scores[iid] = (sc, line)
    if not scores:
        return None, 0, None
    ranked = sorted(scores.items(), key=lambda kv: -kv[1][0])
    best_id, (best_sc, best_line) = ranked[0]
    if len(ranked) > 1 and ranked[1][1][0] >= best_sc - 0.03:
        return None, best_sc, best_line
    return best_id, best_sc, None


def match_name(lines):
    iid, score, _ = match_name_ex(lines)
    return iid, score


def reread_line(tip, lines, doubtful):
    """Vuelve a leer, con más aumento y contraste, solo los renglones que forman `doubtful` (en `tip`,
    la imagen ya agrandada que se leyó). Devuelve los textos nuevos."""
    parts = [b for t, b in lines if t and t in doubtful]
    if not parts:
        return []
    x1, y1 = min(b[0] for b in parts) - 6, min(b[1] for b in parts) - 6
    x2, y2 = max(b[2] for b in parts) + 6, max(b[3] for b in parts) + 6
    crop = tip.crop((max(0, int(x1)), max(0, int(y1)), min(tip.width, int(x2)), min(tip.height, int(y2))))
    if crop.width < 8 or crop.height < 8:
        return []
    from PIL import ImageOps
    big = ImageOps.autocontrast(crop.convert("L"), cutoff=1).resize((crop.width * 2, crop.height * 2), Image.LANCZOS)
    try:
        return _ocr(big.convert("RGB"))
    except Exception:
        return []


# ---------------------------------------------------------------- bucle del escáner
class LootScanner(threading.Thread):
    def __init__(self):
        super().__init__(daemon=True, name="loot")
        self.enabled = False
        self.status = "Apagado"
        self.last = None          # último resultado publicado
        self._debug_src = None    # última captura con el recuadro detectado (se arma el PNG solo si se pide)
        self._candidate = None
        self._since_none = 0.0
        self._still_since = 0.0
        self._shown_at = None     # posición del mouse donde ya se mostró el ítem
        self.before_capture = None  # lo pone la HUD junto al mouse: esconderla antes de capturar
        self.quiet_inside = False   # True con la HUD junto al mouse: no re-analizar sobre el mismo ítem
        self.stats = []             # últimos reconocimientos: método y cuánto tardaron
        self._rest_found = False    # ya se reconoció un ítem con el mouse detenido en este lugar
        self._rest_tries = 0        # análisis hechos con el mouse detenido en este lugar
        self._left_rect = True      # el mouse salió del ítem mostrado desde que se reconoció

    def set_enabled(self, on):
        self.enabled = bool(on)
        if self.enabled:
            db.ensure_icons()
            # Preparar el lector de texto y la lista de nombres ahora y no en la primera lectura.
            threading.Thread(target=self._warm_up, daemon=True, name="loot-warmup").start()
        self.status = "Activo" if self.enabled else "Apagado"
        if not self.enabled:
            self._forget()
        bus.publish("lootstatus", self.state())

    def _forget(self):
        """No item under the mouse any more (scanner off, or another program in front)."""
        if self.last:
            self.last = None
            bus.publish("loot", {"id": None})

    def state(self):
        return {"enabled": self.enabled, "status": self.status, "db": db.status, "ready": db.icons_ready}

    def _warm_up(self):
        try:
            _ocr(Image.new("RGB", (64, 32), "white"))
            if db.ready:
                _name_index()
        except Exception:
            pass

    def run(self):
        with mss.mss() as sct:
            while True:
                time.sleep(0.1)
                if not self.enabled:
                    continue
                try:
                    db.freshen()
                    self._tick(sct)
                except Exception as exc:  # nunca dejar caer el hilo
                    self.status = f"Error: {exc}"
                if self.status != getattr(self, "_published_status", None):
                    self._published_status = self.status
                    bus.publish("lootstatus", self.state())

    def _cell(self, sct):
        # Tamaño de casilla: el del juego según la altura de la pantalla (63 px a 1080). Antes también se
        # estimaba por las líneas de la grilla, pero esa estimación se iba a cualquier valor (44 a 101 px)
        # según lo que hubiera en pantalla y entonces no se encontraba ninguna casilla.
        cfg = config.load()
        if cfg.get("cellPx"):
            return int(cfg["cellPx"])
        w, h = _game_size()
        if w < 800 or h < 600:
            mon = sct.monitors[1]
            w, h = mon["width"], mon["height"]
        return max(35, round(63 * min(w / 1920, h / 1080)))

    def _tick(self, sct):
        if not db.icons_ready:
            self.status = db.status
            if not db._loading and time.time() - getattr(self, "_last_try", 0) > 20:
                self._last_try = time.time()
                db.ensure_icons()
            return
        if not is_tarkov_foreground():
            self.status = "Esperando a que Tarkov esté al frente"
            self._forget()
            return
        self.status = "Activo"
        cell = self._cell(sct)
        x, y = cursor_pos()
        now = time.time()
        r = self.last and self.last.get("rect")
        inside = bool(r and r[0] <= x <= r[2] and r[1] <= y <= r[3])
        if not inside:
            self._left_rect = True   # salió del ítem mostrado: lo que haya bajo el mouse es otra cosa
        # Mientras el mouse se mueve no se analiza (un ítem a medio camino no sirve y ocupa el
        # escáner justo cuando llega al bueno): se espera a que se detenga.
        prev, self._prev_xy = getattr(self, "_prev_xy", None), (x, y)
        if prev is None or abs(x - prev[0]) > 2 or abs(y - prev[1]) > 2:
            self._still_since, self._rest_found, self._rest_tries = now, False, 0
            return
        last_check = getattr(self, "_last_check", 0)
        # Sobre el ítem ya mostrado (sin haber salido) o ya reconocido en este lugar: no hace falta
        # volver a mirar (con la HUD junto al mouse, nunca; si no, cada 2 s por si cambió lo de abajo).
        if inside and not self._left_rect and (self.quiet_inside or now - last_check < 2.0):
            return
        if self._rest_found and now - last_check < 2.0:
            return
        # Sin resultado todavía: la imagen se mira al detenerse; después se reintenta cada 0,25 s (el
        # cartel del juego tarda en aparecer) hasta 3 s. Pasado eso no se insiste hasta que el mouse se
        # mueva: en la incursión el cursor queda fijo y si no, se analizaría sin parar.
        still_for = now - self._still_since
        if self._rest_tries and (still_for > 3.0 or now - last_check < 0.25):
            if not inside:
                self._publish(None, (x, y), True)
            return
        # Lo que no es un inventario (escena, menús) se mira dos veces como mucho por lugar.
        if self._rest_tries >= 2 and not getattr(self, "_rest_grid", False) and (still_for < 0.8 or self._rest_tries >= 3):
            if not inside:
                self._publish(None, (x, y), True)
            return
        self._rest_tries += 1
        self._last_check = now
        half = cell * 5
        box = {"left": x - half, "top": y - half, "width": half * 2, "height": half * 2}
        if self.before_capture:   # la HUD junto al mouse no debe salir en la captura
            self.before_capture()
        t_start = time.time()
        shot = sct.grab(box)
        img = Image.frombytes("RGB", shot.size, shot.rgb)
        gray = np.asarray(img.convert("L"), dtype=np.float32)
        result = None
        text = ""
        lines = []
        # Bajo el mouse no hay nada (fondo parejo, como una casilla vacía): no hay qué reconocer.
        if float(gray.std()) < 4.0:
            self._analysis_ms = round((time.time() - t_start) * 1000)
            self._publish(None, (x, y), True)
            return
        # 1) Lo principal: la etiqueta (nombre corto) del ítem, que el juego dibuja siempre en su esquina
        #    de arriba a la derecha. Se leen los textos arriba/derecha del mouse y vale la etiqueta de un
        #    ítem cuyo tamaño, desde esa esquina, cubre al mouse. No depende de adivinar el contorno.
        labels = read_labels(img, half, half, cell)
        iid, lrect, ltext, n_labels = match_label(img, labels, half, half, cell)
        # Si alrededor hay etiquetas de ítems, es un inventario: vale la pena reintentar unos segundos.
        self._rest_grid = n_labels > 0
        if iid:
            lx1, ly1, lx2, ly2 = lrect
            result = {"id": iid, "method": "etiqueta", "score": 1.0,
                      "rect": [box["left"] + int(lx1), box["top"] + int(ly1), box["left"] + int(lx2), box["top"] + int(ly2)]}
            text = ltext
        g = Grid(gray, cell)
        found = locate(img, gray, half, half, cell, g=g) if not result and not lrect and self._rest_grid else None   # lrect sin ítem: gemelos, solo el nombre completo los distingue
        if found:
            rect, cands, score = found
            x1, y1, x2, y2, w, h = rect
            top = cands[0]
            close = len(cands) > 1 and cands[1][1] - top[1] < max(1.0, top[1] * 0.15)
            # rect: dónde está el ítem en la pantalla (para la HUD junto al mouse).
            screen_rect = [box["left"] + x1, box["top"] + y1, box["left"] + x2, box["top"] + y2]
            # Lo más confiable es el nombre corto de la esquina de la casilla (siempre visible, se lee en
            # unos milisegundos): se busca entre los ítems de ese tamaño. La imagen sola se equivoca
            # entre ítems parecidos con puntajes que parecen buenos, así que solo vale si coincide con
            # lo que dice la casilla (o, si no se pudo leer nada, con una imagen casi idéntica).
            text = read_short_name(img.crop((x1 + 1, y1 + 1, x2, y2)), cell)
            tied = match_short(text, w, h) or ()
            turned = lambda i: w != h and (w, h) not in [tuple(z) for z in db.items[i].get("sizes") or [(db.items[i]["w"], db.items[i]["h"])]]
            iid, _, doubtful, _ = by_picture(img, {i: [((x1, y1, x2, y2), turned(i))] for i in tied})
            img_short = _norm(db.items.get(top[0], {}).get("s", ""))
            agrees = bool(text) and difflib.SequenceMatcher(None, _norm(text), img_short).ratio() >= 0.6
            if iid:
                result = {"id": iid, "method": "nombre corto", "score": round(score, 1), "rect": screen_rect}
            elif not doubtful and score < 20 and not close and (agrees or (not _norm(text) and score < 4.5)):
                result = {"id": top[0], "method": "imagen", "score": round(score, 1), "rect": screen_rect}
            self._debug(img, rect, cands)
        # Respaldo: leer el texto alrededor del mouse. Sin grilla (listas del mercado o de comerciantes)
        # el nombre ya está escrito en la fila: se lee al instante. En el inventario hay que esperar el
        # cartel del juego (aparece con el mouse quieto un momento, abajo o arriba del ítem).
        if not result and (not found or still_for >= 0.3):
            ox, oy = max(0, half - cell * 3), max(0, half - cell * 3)
            tip = img.crop((ox, oy, min(img.width, half + cell * 6), min(img.height, half + cell * 4)))
            zoom = 2.5 * 63 / cell
            tip = tip.resize((round(tip.width * zoom), round(tip.height * zoom)), Image.LANCZOS)
            lines = _ocr_lines(tip)
            # (match_name descarta los renglones que son etiquetas de casillas vecinas.)
            iid, score, doubtful = match_name_ex([t for t, _ in lines])
            if not iid and doubtful:
                # Dos ítems casi iguales (SJ1/SJ6): se relee ese renglón más grande y con contraste.
                again = reread_line(tip, lines, doubtful)
                if again:
                    iid, score, _ = match_name_ex(again + [" ".join(again)])
            if iid:
                result = {"id": iid, "method": "nombre", "score": round(score, 2), "rect": [x - 24, y - 24, x + 24, y + 24]}
        self._analysis_ms = round((time.time() - t_start) * 1000)
        if self._rest_grid or result:
            self._log(found, text, lines or labels, result)
        if not result and found and still_for >= 1.0:   # solo casillas que no se pudieron identificar
            self._save_failure(img, found)
        elif result and result.get("method") in ("nombre", "imagen"):
            self._save_failure(img, found, "nombre-" + (db.items.get(result["id"], {}).get("s") or ""))
        cx, cy = cursor_pos()
        rr = result and result.get("rect")
        steady = (rr[0] - 8 <= cx <= rr[2] + 8 and rr[1] - 8 <= cy <= rr[3] + 8) if rr else (abs(cx - x) <= 3 and abs(cy - y) <= 3)
        self._analysis_ms = round((time.time() - t_start) * 1000)
        self._publish(result, (x, y), steady)

    def _publish(self, result, xy, steady):
        now = time.time()
        if not self.enabled:   # switched off while it was looking
            return
        if result is None:
            if self.last and now - self._since_none > 1.5:
                self.last = None
                bus.publish("loot", {"id": None})
            return
        self._since_none = now
        # Si el mouse se movió mientras se analizaba, confirmar en una segunda lectura para no saltar
        # entre ítems; si siguió quieto, la lectura vale y se muestra de inmediato.
        if not steady and self._candidate != result["id"]:
            self._candidate = result["id"]
            return
        self._candidate = result["id"]
        self._rest_found, self._left_rect = True, False
        if self.last and self.last["id"] == result["id"]:
            self._shown_at = xy
            if self.last.get("rect") != result.get("rect"):   # el mismo ítem, en otro lugar
                self.last = dict(self.last, rect=result.get("rect"), time=now * 1000)
                bus.publish("loot", self.last)
            return
        # Cuánto tardó desde que el mouse llegó ahí (para revisar la velocidad con /api/loot/stats).
        self.stats = (self.stats + [{"metodo": result.get("method"), "ms": round((now - self._still_since) * 1000),
                                     "analisis_ms": getattr(self, "_analysis_ms", 0), "a": time.strftime("%H:%M:%S")}])[-40:]
        it = db.items.get(result["id"], {})
        n, s = config.tr(("n", "s"), ("nEn", "sEn"))
        payload = dict(result, name=it.get(n), shortName=it.get(s), icon=it.get("icon"), price=it.get("price"),
                       trader=it.get("trader"), traderPrice=it.get("traderPrice"), w=it.get("w"), h=it.get("h"), time=now * 1000)
        self.last = payload
        self._shown_at = xy
        bus.publish("loot", payload)

    def _log(self, found, text, lines, result):
        """Registro de texto de cada análisis en el inventario (solo en este PC, en la carpeta de
        diagnóstico), para revisar después qué se leyó y qué se eligió."""
        try:
            it = db.items.get(result["id"], {}) if result else {}
            shape = ""
            if found:
                (x1, y1, x2, y2, w, h), cands, score = found
                shape = f" contorno={w}x{h} img={db.items.get(cands[0][0], {}).get('s')}:{cands[0][1]:.1f}"
            row = (f"{time.strftime('%H:%M:%S')} etiqueta='{text}'{shape} {getattr(self, '_analysis_ms', 0)}ms"
                   f" -> {(result or {}).get('method', 'nada')}:{it.get('s', '')} | " + " / ".join(t for t, _ in lines[:10]))
            folder = os.path.join(config.APP_DIR, "diagnostico")
            os.makedirs(folder, exist_ok=True)
            path = os.path.join(folder, "registro.txt")
            if os.path.exists(path) and os.path.getsize(path) > 300_000:
                os.replace(path, path + ".1")
            with open(path, "a", encoding="utf-8") as f:
                f.write(row + "\n")
        except Exception:
            pass

    def _save_failure(self, img, found, tag="fallo"):
        """Guarda (en la carpeta de Traktov, solo en este PC) la zona que no se pudo reconocer (o que se
        reconoció por el cartel, para revisar que fue el ítem correcto), para poder ajustar el
        reconocimiento: como mucho una cada 3 s y las últimas 30."""
        now = time.time()
        if now - getattr(self, "_last_fail_save", 0) < 3.0:
            return
        self._last_fail_save = now
        tag = "".join(ch for ch in tag if ch.isalnum() or ch in "-_")[:40]
        try:
            folder = os.path.join(config.APP_DIR, "diagnostico")
            os.makedirs(folder, exist_ok=True)
            dbg = img.copy()
            if found:
                ImageDraw.Draw(dbg).rectangle(found[0][:4], outline=(0, 255, 0), width=2)
            dbg.save(os.path.join(folder, time.strftime("%Y%m%d-%H%M%S-") + tag + ".png"))
            files = sorted((f for f in os.listdir(folder) if f.endswith(".png")), key=lambda f: os.path.getmtime(os.path.join(folder, f)))
            for f in files[:-40]:
                os.remove(os.path.join(folder, f))
            self.stats = (self.stats + [{"metodo": "sin reconocer", "grilla": bool(found), "a": time.strftime("%H:%M:%S")}])[-40:]
        except OSError:
            pass

    def _debug(self, img, rect, cands):
        self._debug_src = (img, rect, cands)

    @property
    def debug_png(self):
        if not self._debug_src:
            return None
        img, rect, cands = self._debug_src
        try:
            dbg = img.copy()
            d = ImageDraw.Draw(dbg)
            d.rectangle(rect[:4], outline=(0, 255, 0), width=2)
            txt = " | ".join(f"{db.items.get(i, {}).get('s', i)} {s:.1f}" for i, s in cands[:3])
            d.text((4, 4), txt, fill=(255, 255, 0))
            buf = io.BytesIO()
            dbg.save(buf, "PNG")
            return buf.getvalue()
        except Exception:
            return None


scanner = LootScanner()
