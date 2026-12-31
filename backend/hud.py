"""HUD: ventana chica de Traktov fijada encima de las demás, con el último ítem del escáner.

Es una ventana nativa de Windows con "siempre visible", como cualquier otro programa fijado encima;
no toca otras ventanas. Se dibuja como una imagen con transparencia por píxel, así el fondo y el
texto/imagen tienen cada uno su opacidad (fondo en 0 % = solo se ve el texto y la imagen).
Se abre, se cierra y se fija desde Traktov (pestaña Looteo):
  - sin fijar (modo edición): muestra fondo y borde punteado y se arrastra para ubicarla;
  - fijada: queda quieta y es "transparente al mouse": los clics pasan a lo que esté debajo.
Modo "junto al mouse": siempre activa pero invisible; aparece al lado del cursor solo mientras está
sobre el ítem reconocido (y siempre deja pasar los clics). Nunca toma el foco de otra ventana.
"""
import ctypes
import ctypes.wintypes as wt
import io
import os
import threading
import time
import urllib.request

from . import config
from .config import tr
from .events import bus

TITLE = "Traktov HUD"
GWL_EXSTYLE, WS_EX_LAYERED, WS_EX_TRANSPARENT, WS_EX_TOOLWINDOW, WS_EX_APPWINDOW = -20, 0x80000, 0x20, 0x80, 0x40000
WS_EX_NOACTIVATE = 0x08000000
SW_HIDE, SW_SHOWNOACTIVATE = 0, 4
HWND_TOPMOST, SWP_NOSIZE, SWP_NOMOVE, SWP_NOACTIVATE, SWP_SHOWWINDOW = -1, 0x1, 0x2, 0x10, 0x40

DEFAULT_STYLE = {
    "font": 13, "width": 280, "bg": "#0c0e11", "text": "#e6e9ec", "muted": "#8b949e", "line": "#2a3138",
    "good": "#4cbb5a", "mid": "#e5c100", "low": "#8b949e", "hi": 25000, "lo": 8000,
    "bgOpacity": 100, "textOpacity": 100, "outline": True,
    "mode": "fixed", "corner": "tr", "gap": 18,   # mode: fixed (donde se ubique) o cursor (junto al mouse)
    "show": {"icon": True, "short": True, "full": True, "need": True, "trader": True, "market": True, "slot": True, "size": False},
}
# Nombres de los comerciantes por su id (los precios vienen con el id).
TRADERS = {
    "54cb50c76803fa8b248b4571": "Prapor", "54cb57776803fa99248b456e": "Therapist", "579dc571d53a0658a154fbec": "Fence",
    "58330581ace78e27b8b10cee": "Skier", "5935c25fb3acc3127c3d8cd9": "Peacekeeper", "5a7c2eca46aef81a7ca2145d": "Mechanic",
    "5ac3b934156ae10c4430e83c": "Ragman", "5c0647fdd443bc2504c2d371": "Jaeger", "6617beeaa9cfa777ca915b7c": "Ref",
    "638f541a29ffd1183d187f57": "Lightkeeper",
}

user32 = ctypes.windll.user32
gdi32 = ctypes.windll.gdi32
user32.GetParent.restype = wt.HWND
user32.MonitorFromPoint.argtypes = [wt.POINT, wt.DWORD]
user32.MonitorFromPoint.restype = wt.HANDLE
user32.GetDC.restype = wt.HDC
user32.ReleaseDC.argtypes = [wt.HWND, wt.HDC]
gdi32.CreateCompatibleDC.argtypes = [wt.HDC]
gdi32.CreateCompatibleDC.restype = wt.HDC
gdi32.CreateDIBSection.argtypes = [wt.HDC, ctypes.c_void_p, wt.UINT, ctypes.POINTER(ctypes.c_void_p), wt.HANDLE, wt.DWORD]
gdi32.CreateDIBSection.restype = wt.HBITMAP
gdi32.SelectObject.argtypes = [wt.HDC, wt.HGDIOBJ]
gdi32.SelectObject.restype = wt.HGDIOBJ
gdi32.DeleteObject.argtypes = [wt.HGDIOBJ]
gdi32.DeleteDC.argtypes = [wt.HDC]


class MONITORINFO(ctypes.Structure):
    _fields_ = [("cbSize", wt.DWORD), ("rcMonitor", wt.RECT), ("rcWork", wt.RECT), ("dwFlags", wt.DWORD)]


class BITMAPINFOHEADER(ctypes.Structure):
    _fields_ = [("biSize", wt.DWORD), ("biWidth", wt.LONG), ("biHeight", wt.LONG), ("biPlanes", wt.WORD), ("biBitCount", wt.WORD),
                ("biCompression", wt.DWORD), ("biSizeImage", wt.DWORD), ("biXPelsPerMeter", wt.LONG), ("biYPelsPerMeter", wt.LONG),
                ("biClrUsed", wt.DWORD), ("biClrImportant", wt.DWORD)]


class BLENDFUNCTION(ctypes.Structure):
    _fields_ = [("BlendOp", ctypes.c_ubyte), ("BlendFlags", ctypes.c_ubyte), ("SourceConstantAlpha", ctypes.c_ubyte), ("AlphaFormat", ctypes.c_ubyte)]


user32.UpdateLayeredWindow.argtypes = [wt.HWND, wt.HDC, ctypes.POINTER(wt.POINT), ctypes.POINTER(wt.SIZE), wt.HDC,
                                       ctypes.POINTER(wt.POINT), wt.COLORREF, ctypes.POINTER(BLENDFUNCTION), wt.DWORD]
user32.SetWindowPos.argtypes = [wt.HWND, wt.HWND, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, wt.UINT]
user32.ShowWindow.argtypes = [wt.HWND, ctypes.c_int]
user32.GetWindowLongW.argtypes = [wt.HWND, ctypes.c_int]
user32.SetWindowLongW.argtypes = [wt.HWND, ctypes.c_int, wt.LONG]
user32.GetWindowRect.argtypes = [wt.HWND, ctypes.POINTER(wt.RECT)]


def work_area(pt):
    """Área útil del monitor donde está el punto (sin la barra de tareas)."""
    mi = MONITORINFO()
    mi.cbSize = ctypes.sizeof(MONITORINFO)
    user32.GetMonitorInfoW(user32.MonitorFromPoint(pt, 2), ctypes.byref(mi))
    return mi.rcWork


def blit(hwnd, img, x, y):
    """Pone la imagen RGBA como contenido de la ventana, con transparencia por píxel."""
    import numpy as np
    w, h = img.size
    a = np.asarray(img, dtype=np.uint16)
    alpha = a[..., 3:4]
    rgb = a[..., :3] * alpha // 255                      # Windows espera colores premultiplicados
    bgra = np.dstack([rgb[..., 2], rgb[..., 1], rgb[..., 0], a[..., 3]]).astype(np.uint8)
    screen = user32.GetDC(None)
    mem = gdi32.CreateCompatibleDC(screen)
    bmi = BITMAPINFOHEADER(ctypes.sizeof(BITMAPINFOHEADER), w, -h, 1, 32, 0, 0, 0, 0, 0, 0)
    bits = ctypes.c_void_p()
    bmp = gdi32.CreateDIBSection(mem, ctypes.byref(bmi), 0, ctypes.byref(bits), None, 0)
    try:
        ctypes.memmove(bits, bgra.tobytes(), w * h * 4)
        old = gdi32.SelectObject(mem, bmp)
        user32.UpdateLayeredWindow(hwnd, screen, ctypes.byref(wt.POINT(x, y)), ctypes.byref(wt.SIZE(w, h)), mem,
                                   ctypes.byref(wt.POINT(0, 0)), 0, ctypes.byref(BLENDFUNCTION(0, 0, 255, 1)), 2)
        gdi32.SelectObject(mem, old)
    finally:
        gdi32.DeleteObject(bmp)
        gdi32.DeleteDC(mem)
        user32.ReleaseDC(None, screen)


def style_from(s):
    s = dict(s or {})
    # Estilos guardados antes de las dos opacidades.
    if "bgOpacity" not in s and "transparent" in s:
        s["bgOpacity"] = 0 if s.get("transparent") else s.get("opacity", 100)
    if "textOpacity" not in s and "opacity" in s:
        s["textOpacity"] = s["opacity"]
    out = dict(DEFAULT_STYLE, **{k: v for k, v in s.items() if k != "show"})
    out["show"] = dict(DEFAULT_STYLE["show"], **(s.get("show") or {}))
    return out


def rub(n):
    return f"{round(n):,}".replace(",", tr(".", ",")) + " ₽" if n else "—"


def rgba(color, opacity):
    color = (color or "#ffffff").lstrip("#")
    return tuple(int(color[i:i + 2], 16) for i in (0, 2, 4)) + (max(0, min(255, round(opacity * 255))),)


_fonts = {}


def font(px, bold=False):
    from PIL import ImageFont
    key = (px, bold)
    if key not in _fonts:
        folder = os.path.join(os.environ.get("WINDIR", r"C:\Windows"), "Fonts")
        try:
            _fonts[key] = ImageFont.truetype(os.path.join(folder, "segoeuib.ttf" if bold else "segoeui.ttf"), px)
        except OSError:
            _fonts[key] = ImageFont.load_default()
    return _fonts[key]


def fit_text(s, f, width):
    """Corta el texto con "…" si no cabe en el ancho."""
    if f.getlength(s) <= width:
        return s
    while s and f.getlength(s + "…") > width:
        s = s[:-1]
    return s + "…"


class Hud:
    def __init__(self):
        self._thread = None
        self._root = None
        self._want_close = False
        self._icons = {}          # url -> bytes descargados (None mientras se descarga)
        self._seen = {}           # último seq de cada evento ya dibujado
        self._shown = False
        self.locked = bool(config.load().get("hudLocked"))

    # ---------------------------------------------------------------- desde otros hilos
    @property
    def is_open(self):
        return self._thread is not None and self._thread.is_alive()

    def state(self):
        return {"open": self.is_open, "locked": self.locked}

    def open(self):
        self._want_close = False
        if self.is_open:
            return
        self._thread = threading.Thread(target=self._run, daemon=True, name="hud")
        self._thread.start()

    def close(self):
        self._want_close = True

    @property
    def follows_cursor(self):
        return getattr(self, "style", DEFAULT_STYLE).get("mode") == "cursor"

    def hide_now(self):
        """Lo llama el escáner antes de capturar: con la HUD junto al mouse, esconderla un momento."""
        hwnd = getattr(self, "_hwnd_cached", None)
        if self.follows_cursor and self._shown and hwnd:
            user32.ShowWindow(hwnd, SW_HIDE)
            self._shown = False
            time.sleep(0.03)   # que la pantalla alcance a redibujarse sin ella

    def _hook_scanner(self, on):
        from .loot import scanner
        scanner.before_capture = self.hide_now if on else None
        scanner.quiet_inside = bool(on and self.follows_cursor)

    def set_locked(self, on):
        self.locked = bool(on)
        with config.LOCK:
            cfg = config.load()
            cfg["hudLocked"] = self.locked
            config.save(cfg)
        bus.publish("hud", self.state())

    # ---------------------------------------------------------------- hilo de la ventana
    def _run(self):
        import tkinter as tk
        root = tk.Tk()
        self._root = root
        self._seen = {}
        root.title(TITLE)
        # Se crea oculta y se muestra sin activarla: nunca le quita el foco a otra ventana. (Tk activa
        # la ventana al mostrarla y con "-topmost"; por eso eso se hace aquí con Windows directamente.)
        root.withdraw()
        root.overrideredirect(True)          # sin barra ni bordes
        root.bind("<ButtonPress-1>", self._drag_start)
        root.bind("<B1-Motion>", self._drag_move)
        root.bind("<ButtonRelease-1>", self._drag_end)
        pos = config.load().get("hud") or {}
        self._xy = (pos.get("x", 200), pos.get("y", 200))
        self.style = style_from(config.load().get("hudStyle"))
        self._applied_lock = None
        self._size = (1, 1)
        self._shown = False   # la muestra _apply_window (fija) o _follow (junto al mouse)
        root.geometry(f"10x10+{self._xy[0]}+{self._xy[1]}")
        root.update_idletasks()
        self._hwnd_cached = self._hwnd()
        user32.SetWindowLongW(self._hwnd_cached, GWL_EXSTYLE, user32.GetWindowLongW(self._hwnd_cached, GWL_EXSTYLE) | WS_EX_LAYERED)
        self._redraw()
        self._hook_scanner(True)
        bus.publish("hud", {"open": True, "locked": self.locked})
        root.after(150, self._poll)
        try:
            root.mainloop()
        finally:
            self._hook_scanner(False)
            self._root = None
            self._hwnd_cached = None
            self._shown = False
            bus.publish("hud", {"open": False, "locked": self.locked})

    def _hwnd(self):
        return user32.GetParent(self._root.winfo_id()) or self._root.winfo_id()

    def _poll(self):
        root = self._root
        if self._want_close:
            root.destroy()
            return
        try:
            changed = False
            for kind in ("loot", "lootstatus", "hudstyle", "needs"):
                seq, data = bus.latest.get(kind) or (0, None)
                if seq != self._seen.get(kind, 0):
                    self._seen[kind] = seq
                    if kind == "hudstyle":
                        self.style = style_from(data)
                        self._hook_scanner(True)
                    changed = True
            if self._applied_lock != self.locked:
                changed = True
            if getattr(self, "_new_icon", False):   # llegó una imagen descargada
                self._new_icon = False
                changed = True
            if changed:
                self._redraw()
            if self.follows_cursor:
                self._follow()
        finally:
            root.after(40 if self.follows_cursor else 150, self._poll)

    def _follow(self):
        """Junto al mouse: visible solo con el cursor sobre el ítem reconocido, al lado del cursor."""
        hwnd = self._hwnd_cached
        loot = (bus.latest.get("loot") or (0, None))[1] or {}
        r = loot.get("rect") if loot.get("id") else None
        pt = wt.POINT()
        user32.GetCursorPos(ctypes.byref(pt))
        inside = r and r[0] - 6 <= pt.x <= r[2] + 6 and r[1] - 6 <= pt.y <= r[3] + 6
        if not inside:
            if self._shown:
                user32.ShowWindow(hwnd, SW_HIDE)
                self._shown = False
            return
        w, h = self._size
        gap, corner = int(self.style.get("gap") or 18), self.style.get("corner") or "tr"
        x = pt.x + gap if corner[1] == "r" else pt.x - gap - w
        y = pt.y + gap if corner[0] == "b" else pt.y - gap - h
        area = work_area(pt)   # si no cabe por ese lado, al otro lado del cursor
        if x + w > area.right:
            x = pt.x - gap - w
        if x < area.left:
            x = pt.x + gap
        if y + h > area.bottom:
            y = pt.y - gap - h
        if y < area.top:
            y = pt.y + gap
        user32.SetWindowPos(hwnd, HWND_TOPMOST, x, y, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW)
        self._shown = True

    def _icon(self, url, size):
        """Imagen del ítem (PIL): se descarga en otro hilo y se usa cuando ya llegó."""
        from PIL import Image
        if not url:
            return None
        data = self._icons.get(url)
        if data is None:
            if url not in self._icons:
                self._icons[url] = None

                def fetch():
                    try:
                        req = urllib.request.Request(url, headers={"User-Agent": "Traktov/1.0"})
                        self._icons[url] = urllib.request.urlopen(req, timeout=15).read()
                        self._new_icon = True
                    except Exception:
                        self._icons.pop(url, None)   # try again the next time it is drawn
                threading.Thread(target=fetch, daemon=True).start()
            return None
        try:
            img = Image.open(io.BytesIO(data)).convert("RGBA")
            img.thumbnail((size, size))
            return img
        except Exception:
            return None

    def _content(self):
        """Lo que se muestra: (cabecera: imagen y nombres, filas: (izquierda, derecha, color))."""
        st, sh = self.style, self.style["show"]
        loot = (bus.latest.get("loot") or (0, None))[1]
        scan = (bus.latest.get("lootstatus") or (0, None))[1] or {}
        item = loot if loot and loot.get("id") else getattr(self, "_last_item", None)
        # Sin nada reconocido bajo el mouse se sigue mostrando el último ítem, pero atenuado.
        self._stale = bool(item and not (loot and loot.get("id")))
        self._last_item = item
        if not item:
            return None, [], [(tr("Escáner apagado", "Scanner off") if scan and not scan.get("enabled") else tr("Esperando un ítem…", "Waiting for an item…"), "", st["text"])]
        slots = (item.get("w") or 1) * (item.get("h") or 1)
        price, tprice = item.get("price") or 0, item.get("traderPrice") or 0
        per_slot = (price or tprice) / slots   # con el precio del mercado; si no se vende ahí, el del comerciante
        cls = st["good"] if per_slot >= st["hi"] else st["mid"] if per_slot >= st["lo"] else st["low"]
        names = []   # (texto, color, grande)
        if sh["short"]:
            names.append((item.get("shortName") or item.get("name") or "", st["text"], True))
        if sh["full"]:
            names.append((item.get("name") or "", st["muted"] if names else st["text"], not names))
        rows = []
        need = ((bus.latest.get("needs") or (0, None))[1] or {}).get(item.get("id"))
        if sh["need"] and need:
            left, why, fir = need
            rows.append((tr("Guárdalo: ", "Keep it: ") + tr(("misión", "hideout", "hideout y misión"), ("quest", "hideout", "hideout and quest"))[why - 1],
                         tr("falta " if left == 1 else "faltan ", "need ") + str(left) + (" FIR" if fir else ""), st["good"]))
        if sh["trader"]:
            rows.append((TRADERS.get(item.get("trader"), tr("Comerciante", "Trader")), rub(tprice), st["text"]))
        if sh["market"]:
            rows.append((tr("Mercado (prom. 24 h)", "Flea market (24 h avg.)"), rub(price), st["text"]))
        if sh["slot"]:
            rows.append((tr("Por casilla", "Per slot") + ("" if price else tr(" (comerciante)", " (trader)")), rub(per_slot), cls))
        if sh["size"]:
            rows.append((tr("Tamaño", "Size"), f"{item.get('w') or 1}×{item.get('h') or 1}", st["text"]))
        return (item.get("icon") if sh["icon"] else None), names, rows

    def _redraw(self):
        self._apply_window(self.render())

    def render(self):
        """Dibuja la HUD como imagen RGBA (sin tocar la ventana)."""
        from PIL import Image, ImageDraw
        st = self.style
        editing = not (self.locked or self.follows_cursor)
        # Tamaños en píxeles reales de pantalla (sin la escala de Windows): lo que se elige es lo que se ve.
        fs = max(6, int(st["font"]))
        pad = max(4, fs // 2)
        width = max(100, int(st["width"]))
        icon_url, names, rows = self._content()
        f_big, f_small = font(fs + 1, True), font(max(6, fs - 2))
        f_row, f_val = font(fs), font(fs, True)
        width = max([width] + [round(f_val.getlength(right)) + pad * 2 + 2 for _, right, _ in rows])
        row_h = round(fs * 1.5)
        icon_px = round(fs * 2.6) if icon_url else 0
        name_h = [round((fs + 1 if big else fs - 2) * 1.45) for _, _, big in names]
        head_h = max(icon_px, sum(name_h)) if (icon_px or names) else 0
        height = pad * 2 + head_h + (pad // 2 if head_h and rows else 0) + row_h * len(rows)
        # Opacidades: el fondo y el texto/imagen por separado. En modo edición el fondo se ve
        # siempre un poco, para poder agarrarla aunque esté en 0 %.
        bg_op = max(0, min(1, st["bgOpacity"] / 100))
        tx_op = max(0.1, min(1, st["textOpacity"] / 100)) * (0.45 if getattr(self, "_stale", False) else 1)
        if editing:
            bg_op = max(bg_op, 0.35)
        img = Image.new("RGBA", (width, height), (0, 0, 0, 0))
        d = ImageDraw.Draw(img)
        if bg_op > 0:
            d.rectangle((0, 0, width - 1, height - 1), fill=rgba(st["bg"], bg_op),
                        outline=rgba(st["line"], bg_op) if not editing else None)
        if editing:   # borde punteado para ubicarla
            dash = rgba(st["muted"], 1)
            for x in range(0, width, 7):
                d.line((x, 0, min(x + 3, width - 1), 0), fill=dash)
                d.line((x, height - 1, min(x + 3, width - 1), height - 1), fill=dash)
            for y in range(0, height, 7):
                d.line((0, y, 0, min(y + 3, height - 1)), fill=dash)
                d.line((width - 1, y, width - 1, min(y + 3, height - 1)), fill=dash)
        stroke = 1 if st["outline"] and bg_op < 0.6 else 0   # contorno: para leer sobre cualquier fondo
        shade = (0, 0, 0, round(255 * tx_op))

        def text(xy, s, color, f, anchor="lm"):
            d.text(xy, s, fill=rgba(color, tx_op), font=f, anchor=anchor, stroke_width=stroke, stroke_fill=shade)

        y = pad
        if head_h:
            x = pad
            if icon_px:
                ic = self._icon(icon_url, icon_px)
                if ic:
                    if tx_op < 1:
                        ic.putalpha(ic.getchannel("A").point(lambda v: round(v * tx_op)))
                    img.alpha_composite(ic, (x + (icon_px - ic.width) // 2, y + (head_h - ic.height) // 2))
                x += icon_px + pad
            ny = y + (head_h - sum(name_h)) // 2
            for (s, color, big), lh in zip(names, name_h):
                f = f_big if big else f_small
                text((x, ny + lh // 2), fit_text(s, f, width - x - pad), color, f)
                ny += lh
            y += head_h + pad // 2
        for left, right, color in rows:
            val_w = f_val.getlength(right) if right else 0
            text((pad, y + row_h // 2), fit_text(left, f_row, width - pad * 3 - val_w), st["muted"] if right else st["text"], f_row)
            if right:
                text((width - pad, y + row_h // 2), right, color, f_val, anchor="rm")
            y += row_h
        return img

    def _apply_window(self, img):
        root, hwnd = self._root, self._hwnd_cached
        width, height = img.size
        cursor = self.follows_cursor
        editing = not (self.locked or cursor)
        self._size = (width, height)
        if cursor:
            r = wt.RECT()
            user32.GetWindowRect(hwnd, ctypes.byref(r))
            x, y = r.left, r.top
        else:
            x, y = self._xy
            area = work_area(wt.POINT(x + width // 2, y + height // 2))   # always whole on a monitor that is there
            x = max(area.left, min(x, area.right - width))
            y = max(area.top, min(y, area.bottom - height))
            self._xy = (x, y)
        # La ventana de Tk recibe el mouse (para arrastrarla); el dibujo lo pone blit.
        root.geometry(f"{width}x{height}+{x}+{y}")
        root.update_idletasks()
        ex = user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
        ex = (ex | WS_EX_LAYERED | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE) & ~WS_EX_APPWINDOW   # sin barra de tareas ni tomar el foco
        ex = (ex & ~WS_EX_TRANSPARENT) if editing else (ex | WS_EX_TRANSPARENT)
        user32.SetWindowLongW(hwnd, GWL_EXSTYLE, ex)
        blit(hwnd, img, x, y)
        user32.SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE)
        if cursor and not self._shown:
            user32.ShowWindow(hwnd, SW_HIDE)
        elif not cursor and not self._shown:
            user32.ShowWindow(hwnd, SW_SHOWNOACTIVATE)
            self._shown = True
        self._applied_lock = self.locked

    # ---------------------------------------------------------------- mover (solo sin fijar)
    def _drag_start(self, e):
        self._drag = (e.x_root - self._xy[0], e.y_root - self._xy[1])

    def _drag_move(self, e):
        if self.locked or self.follows_cursor or not getattr(self, "_drag", None):
            return
        self._xy = (e.x_root - self._drag[0], e.y_root - self._drag[1])
        user32.SetWindowPos(self._hwnd_cached, HWND_TOPMOST, self._xy[0], self._xy[1], 0, 0, SWP_NOSIZE | SWP_NOACTIVATE)

    def _drag_end(self, e):
        if self.follows_cursor:
            return
        self._drag = None
        with config.LOCK:
            cfg = config.load()
            cfg["hud"] = {"x": self._xy[0], "y": self._xy[1]}
            config.save(cfg)


hud = Hud()
