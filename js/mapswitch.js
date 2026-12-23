// Elige entre el mapa 2D (mapview.js, Leaflet) y el 3D (mapview3d.js). Los dos tienen la misma
// interfaz: el resto de la app llama a TT.mapview sin saber cuál está a la vista.
// El 3D es un módulo que carga un poco después: lo que se le pida antes queda en cola.
window.TT = window.TT || {};
(() => {
  const two = TT.mapview;
  TT.mapview2d = two;
  let use3d = false;
  let early = null; // configuración del mapa 3D mientras su módulo termina de cargar
  const queue = [];
  const three = () => TT.mapview3d;
  const canGL = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
  const want3d = (c) => canGL && TT.settings && TT.settings.mapStyle === '3d' && c && (!!c.svgPath || !!TT.mapas3d.de(c.key));
  // Respuestas mientras el 3D carga.
  const before = { currentConfig: () => early, getFloor: () => '', floorFor: () => '', floorBadge: (n) => two.floorBadge(n), pick: () => false, focusObjective: () => false, highlight: () => false, pointToGame: () => null, cancelPick: () => false };
  const api = {};
  for (const k of Object.keys(two)) {
    api[k] = (...a) => {
      if (!use3d) return two[k](...a);
      if (three()) return three()[k](...a);
      queue.push([k, a]);
      return before[k] ? before[k](...a) : undefined;
    };
  }
  api.show = (container, c) => {
    if (want3d(c)) {
      two.destroy();
      use3d = true;
      if (three()) return three().show(container, c);
      queue.length = 0;
      queue.push(['show', [container, c]]);
      early = two.fixConfig(c);
      const real = TT.mapas3d.de(c.key);
      return { style: '3d', floors: real ? real.pisos : (early.layers || []).map((l) => l.name) };
    }
    if (use3d && three()) three().destroy();
    use3d = false;
    queue.length = 0;
    return two.show(container, c);
  };
  api.is3d = () => use3d;
  api.can3d = (c) => canGL && !!(c && (c.svgPath || TT.mapas3d.de(c.key)));
  document.addEventListener('tt-3d-ready', () => { for (const [k, a] of queue.splice(0)) three()[k](...a); });
  TT.mapview = api;
})();
