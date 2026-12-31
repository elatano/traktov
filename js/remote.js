// Puente PC ↔ celular a través del servidor local (misma red Wi-Fi).
// El PC publica su estado; el celular (?remoto=1) lo recibe al instante por eventos en vivo.
window.TT = window.TT || {};

TT.remote = (() => {
  const isRemote = new URLSearchParams(location.search).has('remoto');
  let info = null;
  let lastSent = '';
  let timer = null;

  async function getJSON(url) {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.json();
  }

  async function postJSON(url, body) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.json();
  }

  // ¿La app la está sirviendo el programa Traktov? (abriendo el archivo suelto no hay puente)
  async function detect() {
    if (location.protocol === 'file:') return false;
    try { info = await getJSON('/api/info'); } catch (e) { info = null; }
    return !!info;
  }

  // ----- PC -----
  async function publishData(D) {
    if (!info || isRemote || info.dataTime === D.time) return;
    try {
      await fetch('/api/data', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(D) });
      info.dataTime = D.time;
    } catch (e) { console.warn(TX('No pude publicar los datos para el celular'), e); }
  }

  function startPublishing(getState) {
    if (!info || isRemote || timer) return;
    const send = async () => {
      const body = JSON.stringify(getState());
      if (body === lastSent) return;
      try {
        await fetch('/api/state', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
        lastSent = body;
      } catch (e) { /* el servidor se cerró; se reintenta en el siguiente ciclo */ }
    };
    timer = setInterval(send, 1000);
    startPublishing.now = send;
  }
  // Publicar ya (por ejemplo, justo después de una captura).
  const publishNow = () => startPublishing.now && startPublishing.now();

  function phoneUrls() {
    return info ? info.ips.map((ip) => `http://${ip}:${info.port}/?remoto=1&k=${info.phoneKey || ''}&lang=${TX.lang}`) : [];
  }

  // ----- Eventos en vivo (posición, ítem bajo el mouse, cambios del PC) -----
  function events(handlers) {
    if (!('EventSource' in window)) return false;
    let es = null;
    const connect = () => {
      es = new EventSource('/api/events');
      for (const [kind, fn] of Object.entries(handlers)) {
        if (kind === 'online') continue;
        es.addEventListener(kind, (ev) => {
          let old = false;
          try { old = replay && sessionStorage.getItem('tt-ev-' + kind) === ev.data; if (['owned', 'position', 'map', 'menushot'].includes(kind)) sessionStorage.setItem('tt-ev-' + kind, ev.data); } catch (e) { /* sin almacenamiento */ }
          try { fn(JSON.parse(ev.data), old); } catch (e) { console.warn(kind, e); }
        });
      }
      let replay = true; // hasta el primer "status" llegan los últimos eventos, no los nuevos
      es.addEventListener('status', () => { replay = false; });
      es.onopen = () => handlers.online && handlers.online(true);
      es.onerror = () => {
        handlers.online && handlers.online(false);
        es.close();
        setTimeout(connect, 2000);
      };
    };
    connect();
    return true;
  }

  // ----- Celular -----
  const loadData = () => getJSON('/api/data');
  const loadState = () => getJSON('/api/state');

  return {
    isRemote, detect, publishData, startPublishing, publishNow, phoneUrls, events, loadData, loadState, getJSON, postJSON,
    available: () => !!info, hasBackend: () => !!(info && info.backend >= 2),
  };
})();
