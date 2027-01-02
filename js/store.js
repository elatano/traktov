// Persistencia: IndexedDB para datos grandes y handles de carpetas, localStorage para el progreso.
window.TT = window.TT || {};

TT.idb = (() => {
  let dbPromise = null;
  function open() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open('tarkov-tracker', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('kv');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    return dbPromise;
  }
  async function get(key) {
    try {
      const db = await open();
      return await new Promise((resolve, reject) => {
        const req = db.transaction('kv').objectStore('kv').get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      console.warn('IDB get', key, e);
      return undefined;
    }
  }
  async function set(key, value) {
    try {
      const db = await open();
      await new Promise((resolve, reject) => {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').put(value, key);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
    } catch (e) {
      console.warn('IDB set', key, e);
    }
  }
  async function del(key) {
    try {
      const db = await open();
      await new Promise((resolve) => {
        const tx = db.transaction('kv', 'readwrite');
        tx.objectStore('kv').delete(key);
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    } catch (e) { /* noop */ }
  }
  return { get, set, del };
})();

TT.ls = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch (e) {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      console.warn('localStorage set', key, e);
    }
  },
};

// Pone lo que falta o no es del tipo esperado (ajustes de otra versión o dañados) y respeta lo demás.
TT.completar = (base, v) => {
  const r = Object.assign({}, v);
  for (const k of Object.keys(base)) {
    const b = base[k], x = r[k];
    if (b && typeof b === 'object') r[k] = TT.completar(b, x && typeof x === 'object' && !Array.isArray(x) ? x : {});
    else if (typeof x !== typeof b) r[k] = b;
  }
  return r;
};
// Partes dañadas del progreso: se vacían para que la página abra igual.
TT.sanear = (p) => {
  for (const k of ['traders', 'tasks', 'objectives', 'hideout', 'owned', 'story']) if (k in p && (!p[k] || typeof p[k] !== 'object' || Array.isArray(p[k]))) p[k] = {};
  if ('appliedEvents' in p && !Array.isArray(p.appliedEvents)) p.appliedEvents = [];
  if ('level' in p) p.level = Math.max(1, Math.min(79, Math.floor(Number(p.level)) || 1));
  return p;
};

TT.settings = TT.completar({
  mode: 'regular',          // regular (PvP) | pve
  mapKey: 'customs',
  mapStyle: 'svg',          // svg (Abstracto) | 3d
  mapOnlyActive: true,
  mapShowDone: false,
  mapLayers: { expmc: true, exscav: false, exshared: true, extransit: true, spawnpmc: false, spawnscav: false, boss: false, key: false },
  mapIconScale: 0.85,       // tamaño de los íconos del mapa (1 = normal)
  mapNames: 'justos',       // nombres de zonas: pocos | justos (sin encimarse) | todos
  mapNamesScale: 1,         // tamaño de esos nombres
  autoMapFromLogs: true,
  scanAuto: true,           // lee solas las capturas del menú hechas con la tecla del juego
  questFilters: { status: 'available', trader: 'all', map: 'all', search: '', kappa: false },
  itemFilters: { source: 'all', search: '', firOnly: false, hideDone: true },
}, TT.ls.get('tt-settings', {}));
TT.settings.lang = TX.lang; // ver js/idioma.js
TT.saveSettings = () => TT.ls.set('tt-settings', TT.settings);
if (TT.settings.mapStyle === 'tile') TT.settings.mapStyle = 'svg'; // la vista Satélite se quitó en la 135
// Hasta la 112, el botón de mapa de una misión no activa dejaba el mapa en "Activas + disponibles": se repone una sola vez.
if (!TT.settings.scopeFix) { TT.settings.scopeFix = true; TT.settings.mapOnlyActive = true; TT.saveSettings(); }

// Temporada en curso. Al empezar otra: cambiar estos datos y las misiones con «temporada» de extraquests.js.
TT.temporada = { n: 2, nombre: 'UNTAR Control', inicio: Date.UTC(2026, 11, 26, 7) / 1000 };
// Desde cuándo valen los registros del juego (segundos): lo anterior es de otro personaje y no se vuelve a marcar.
TT.desde = () => Math.max((TT.progress && TT.progress.desde) || 0, TT.settings.mode === 'pvp-season' ? TT.temporada.inicio : 0);

TT.progress = null;
TT.loadProgress = () => {
  TT.progress = TT.sanear(Object.assign(
    { name: '', level: 1, faction: 'USEC', traders: {}, tasks: {}, objectives: {}, hideout: {}, owned: {}, appliedEvents: [] },
    TT.ls.get('tt-progress-' + TT.settings.mode, {})
  ));
  TT.alCargar = JSON.stringify(TT.progress); // para saber qué se marcó antes de que llegara el progreso del programa
};
TT.saveProgress = () => {
  TT.progress.updated = Date.now();
  TT.ls.set('tt-progress-' + TT.settings.mode, TT.progress);
  if (TT.onProgressSaved) TT.onProgressSaved();
};
