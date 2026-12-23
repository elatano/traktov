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

TT.settings = Object.assign({
  mode: 'regular',          // regular (PvP) | pve
  mapKey: 'customs',
  mapStyle: 'svg',          // svg (Abstracto) | 3d
  mapOnlyActive: true,
  mapShowDone: false,
  mapLayers: { expmc: true, exscav: false, exshared: true, extransit: true, spawnpmc: false, spawnscav: false, boss: false, key: false },
  mapIconScale: 0.85,       // tamaño de los íconos del mapa (1 = normal)
  autoMapFromLogs: true,
  questFilters: { status: 'available', trader: 'all', map: 'all', search: '', kappa: false },
  itemFilters: { source: 'all', search: '', firOnly: false, hideDone: true },
}, TT.ls.get('tt-settings', {}));
TT.settings.lang = TX.lang; // ver js/idioma.js
TT.saveSettings = () => TT.ls.set('tt-settings', TT.settings);
if (TT.settings.mapStyle === 'tile') TT.settings.mapStyle = 'svg'; // la vista Satélite se quitó en la 135
// Hasta la 112, el botón de mapa de una misión no activa dejaba el mapa en "Activas + disponibles": se repone una sola vez.
if (!TT.settings.scopeFix) { TT.settings.scopeFix = true; TT.settings.mapOnlyActive = true; TT.saveSettings(); }

TT.progress = null;
TT.loadProgress = () => {
  TT.progress = Object.assign(
    { name: '', level: 1, faction: 'USEC', traders: {}, tasks: {}, objectives: {}, hideout: {}, owned: {}, appliedEvents: [] },
    TT.ls.get('tt-progress-' + TT.settings.mode, {})
  );
};
TT.saveProgress = () => {
  TT.progress.updated = Date.now();
  TT.ls.set('tt-progress-' + TT.settings.mode, TT.progress);
  if (TT.onProgressSaved) TT.onProgressSaved();
};
