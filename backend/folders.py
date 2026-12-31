"""Encuentra las carpetas del juego (registros y capturas) y corrige la que se eligió mal.
Solo mira nombres de carpetas y archivos."""
import ctypes
import os
import re
import time
import winreg

from . import config

SESSION_RE = re.compile(r"log_(\d{4})\.(\d{2})\.(\d{2})_(\d{1,2})-(\d{2})-(\d{2})")
# Nombre de una captura del juego: fecha entre corchetes y, en la partida, las coordenadas.
GAME_SHOT_RE = re.compile(r"^\d{4}-\d{2}-\d{2}\[\d{2}-\d{2}\].*\.(png|jpe?g)$", re.IGNORECASE)
GAME_DIRS = ("Escape from Tarkov", "EFT", os.path.join("Escape from Tarkov", "build"))


def clean(path):
    """Ruta escrita o pegada: sin comillas ni espacios de más («Copiar como ruta» de Windows las agrega)."""
    path = os.path.expandvars((path or "").strip().strip('"').strip())
    return os.path.normpath(path) if path else ""


def _names(path):
    try:
        with os.scandir(path) as it:
            return [(e.name, e.is_dir()) for e in it]
    except OSError:
        return []


def session_key(name):
    """Orden real de las carpetas de sesión (sus horas no tienen cero a la izquierda)."""
    m = SESSION_RE.search(name)
    return tuple(int(x) for x in m.groups()) if m else (0,)


def last_session(path):
    """Fecha de la sesión más nueva dentro de una carpeta Logs; () si no es una carpeta Logs con sesiones."""
    return max((session_key(n) for n, d in _names(path) if d and SESSION_RE.match(n)), default=())


def _parents(path, levels):
    for _ in range(levels):
        up = os.path.dirname(path)
        if not up or up == path:
            return
        path = up
        yield path


def is_game_logs(path):
    """¿Es la carpeta Logs del juego? Tiene sesiones o, si está vacía, el juego está al lado."""
    return bool(last_session(path)) or (os.path.basename(path).lower() == "logs" and os.path.isdir(path)
                                        and os.path.isfile(os.path.join(os.path.dirname(path), "EscapeFromTarkov.exe")))


def _logs_in(folder):
    """Carpeta Logs que corresponde a una carpeta del juego (o a la que contiene al juego)."""
    options = [os.path.join(folder, "Logs"), os.path.join(folder, "build", "Logs")]
    options += [os.path.join(folder, g, "Logs") for g in GAME_DIRS]
    found = [(last_session(p), p) for p in options if is_game_logs(p)]
    return max(found)[1] if found else None


def find_logs(path):
    """Carpeta Logs a partir de la que se eligió: ella misma, una de adentro o una de más arriba. None si no hay."""
    path = clean(path)
    if os.path.isfile(path):
        path = os.path.dirname(path)
    if not os.path.isdir(path):
        return None
    if is_game_logs(path):
        return path
    inside = _logs_in(path)
    if inside:
        return inside
    # Se eligió una sesión («log_…») o una carpeta cualquiera de adentro del juego.
    for up in _parents(path, 4):
        if last_session(up):
            return up
        if os.path.isfile(os.path.join(up, "EscapeFromTarkov.exe")):
            return _logs_in(up)
    return None


def has_game_shots(path):
    return any(not d and GAME_SHOT_RE.match(n) for n, d in _names(path))


def find_shots(path):
    """Carpeta de capturas a partir de la que se eligió. None si ahí no hay ninguna."""
    path = clean(path)
    if os.path.isfile(path):
        path = os.path.dirname(path)
    if not os.path.isdir(path):
        return None
    if has_game_shots(path):
        return path
    for sub in ("Screenshots", os.path.join("Escape From Tarkov", "Screenshots"),
                os.path.join("Documents", "Escape From Tarkov", "Screenshots"),
                os.path.join("Documentos", "Escape From Tarkov", "Screenshots")):
        p = os.path.join(path, sub)
        # «Screenshots» también es el nombre de la carpeta de capturas de Windows (en Imágenes).
        if os.path.isdir(p) and (has_game_shots(p) or os.path.basename(os.path.dirname(p)).lower() == "escape from tarkov"):
            return p
    if os.path.basename(path).lower() == "screenshots" and os.path.basename(os.path.dirname(path)).lower() == "escape from tarkov":
        return path  # vacía: todavía no hay capturas
    return None


def _registry_dirs():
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
                                loc = clean(winreg.QueryValueEx(k, "InstallLocation")[0])
                                if loc:
                                    yield loc
                    except (OSError, AttributeError):
                        continue
        except OSError:
            continue


def _steam_libraries():
    """Bibliotecas de Steam, según el archivo donde Steam las anota."""
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"SOFTWARE\Valve\Steam") as k:
            steam = clean(winreg.QueryValueEx(k, "SteamPath")[0])
        with open(os.path.join(steam, "steamapps", "libraryfolders.vdf"), encoding="utf-8", errors="replace") as f:
            found = re.findall(r'"path"\s+"([^"]+)"', f.read())
    except OSError:
        return []
    return [os.path.join(clean(p.replace("\\\\", "\\")), "steamapps", "common") for p in [steam] + found]


def _fixed_drives():
    """Discos internos (los de red y los extraíbles pueden tardar mucho en responder)."""
    k32 = ctypes.windll.kernel32
    mask = k32.GetLogicalDrives()
    drives = [f"{chr(65 + i)}:\\" for i in range(26) if mask >> i & 1]
    return [d for d in drives if k32.GetDriveTypeW(ctypes.c_wchar_p(d)) == 3]


def detect_logs():
    """Carpeta Logs del juego instalado. Si hay varias copias, la que tiene la sesión más nueva
    (al mover el juego a mano, Windows puede seguir anotando la carpeta vieja)."""
    found = {}
    def add(folder):
        p = _logs_in(folder)
        if p:
            found.setdefault(os.path.normcase(p), (last_session(p), p))
    for d in _registry_dirs():
        add(d)
    for d in _steam_libraries():
        add(d)
    for drive in _fixed_drives():
        for sub in ("", "Battlestate Games", "Games", "Juegos", os.path.join("Program Files", "Battlestate Games"),
                    os.path.join("SteamLibrary", "steamapps", "common")):
            add(os.path.join(drive, sub))
    return max(found.values())[1] if found else None


_auto = [0.0, None]   # la vigilancia pregunta cada 2 segundos: no hace falta recorrer los discos cada vez


def auto_logs(fresh=False):
    if fresh or time.time() - _auto[0] > 15:
        _auto[:] = [time.time(), detect_logs()]
    return _auto[1]


def logs_dir(cfg):
    """Carpeta Logs en uso: la elegida, salvo que ya no exista o que el juego instalado tenga una sesión más nueva
    (al reinstalar o mover el juego puede quedar la carpeta vieja, con el último mapa de esa época)."""
    chosen, auto = cfg.get("logsDir"), auto_logs()
    if not chosen or not os.path.isdir(chosen):
        return auto or chosen
    return auto if auto and last_session(auto) > last_session(chosen) else chosen


def resolve(kind, path):
    """Revisa la carpeta elegida ("logsDir" o "shotsDir"). Devuelve (carpeta por guardar, resultado):
    "ok"     era la correcta
    "fixed"  no era, pero se encontró la correcta adentro o más arriba
    "auto"   ahí no hay nada del juego: se vuelve a la que se detecta sola ("" = automática)
    "ajenas" tiene imágenes, pero no del juego (las capturas de Windows no traen la posición): se vuelve a la automática
    "bad"    ahí no hay nada del juego y tampoco se detecta otra: queda la elegida"""
    path = clean(path)
    if not path:
        return "", "ok"
    good = find_logs(path) if kind == "logsDir" else find_shots(path)
    if good:
        return good, "ok" if os.path.normcase(good) == os.path.normcase(path) else "fixed"
    if not os.path.exists(os.path.splitdrive(path)[0] + "\\"):   # that drive is not there now: the choice stays
        return path, "away"
    if kind == "shotsDir" and any(not d and n.lower().endswith((".png", ".jpg", ".jpeg")) for n, d in _names(path)):
        return "", "ajenas"
    auto = auto_logs(True) if kind == "logsDir" else find_shots(config.default_shots_dir())
    return ("", "auto") if auto else (path, "bad")


def repair():
    """Al abrir: corrige una carpeta mal elegida en una versión anterior. Si el disco no está conectado, no toca nada."""
    cfg = config.load()
    changed = False
    for kind in ("logsDir", "shotsDir"):
        old = cfg.get(kind)
        if old and os.path.isdir(clean(old)):
            new, result = resolve(kind, old)
            if result != "bad" and new != old:
                cfg[kind], changed = new, True
    if changed:
        config.save(cfg)
