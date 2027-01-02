// "Conexión" segura con el juego: solo LEE archivos que Tarkov escribe en disco
// (logs y capturas de pantalla). No toca el proceso del juego, su memoria ni su red,
// igual que TarkovMonitor. Usa la File System Access API de Chrome/Edge.
window.TT = window.TT || {};

TT.sync = (() => {
  const supported = 'showDirectoryPicker' in window;
  const state = {
    logsDir: null,
    shotsDir: null,
    logsStatus: 'Sin conectar',
    shotsStatus: 'Sin conectar',
    currentMapNameId: null,
    lastEvents: [], // {time, text}
    lastShot: null,
  };
  const fileOffsets = {}; // ruta -> bytes ya leídos
  const seenShots = new Set();
  let pollTimer = null;
  let onChange = () => {};

  const LINE_RE = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}\.\d{3})(?: [+-]\d{2}:\d{2})?\|[^|\n]*\|[^|\n]*\|(.*)$/gm;
  const SHOT_RE = /\d{4}-\d{2}-\d{2}\[\d{2}-\d{2}\]_?(.+) \(\d+\)\.png$/;
  const SHOT_POS_RE = /(-?\d+\.\d{2}), (-?\d+\.\d{2}), (-?\d+\.\d{2})_?(-?[\d.]\.\d{1,5}), (-?[\d.]\.\d{1,5}), (-?[\d.]\.\d{1,5}), (-?[\d.]\.\d{1,5})/;

  function pushEvent(text) {
    state.lastEvents.unshift({ time: new Date(), text });
    state.lastEvents.length = Math.min(state.lastEvents.length, 30);
  }

  async function ensurePermission(handle, ask) {
    if (!handle) return false;
    const opts = { mode: 'read' };
    if ((await handle.queryPermission(opts)) === 'granted') return true;
    if (!ask) return false;
    return (await handle.requestPermission(opts)) === 'granted';
  }

  async function restore() {
    if (!supported) return;
    state.logsDir = (await TT.idb.get('dir-logs')) || null;
    state.shotsDir = (await TT.idb.get('dir-shots')) || null;
    if (state.logsDir) state.logsStatus = (await ensurePermission(state.logsDir, false)) ? 'Conectado' : 'Necesita permiso (pulsa "Reconectar")';
    if (state.shotsDir) state.shotsStatus = (await ensurePermission(state.shotsDir, false)) ? 'Conectado' : 'Necesita permiso (pulsa "Reconectar")';
  }

  async function pick(kind) {
    const handle = await window.showDirectoryPicker({ id: kind === 'logs' ? 'eft-logs' : 'eft-shots', mode: 'read' });
    if (kind === 'logs') {
      state.logsDir = handle;
      await TT.idb.set('dir-logs', handle);
      for (const k in fileOffsets) delete fileOffsets[k];
    } else {
      state.shotsDir = handle;
      await TT.idb.set('dir-shots', handle);
      seenShots.clear();
    }
    await reconnect();
  }

  async function forget(kind) {
    if (kind === 'logs') { state.logsDir = null; state.logsStatus = 'Sin conectar'; await TT.idb.del('dir-logs'); }
    else { state.shotsDir = null; state.shotsStatus = 'Sin conectar'; await TT.idb.del('dir-shots'); }
    onChange({ type: 'status' });
  }

  async function reconnect() {
    if (state.logsDir) state.logsStatus = (await ensurePermission(state.logsDir, true)) ? 'Conectado' : 'Permiso denegado';
    if (state.shotsDir) state.shotsStatus = (await ensurePermission(state.shotsDir, true)) ? 'Conectado' : 'Permiso denegado';
    start();
    await tick(true);
  }

  // La carpeta elegida puede ser "Logs" (con subcarpetas log_*) o una subcarpeta concreta.
  async function collectLogFiles(dir) {
    const files = [];
    async function walk(d, prefix, depth) {
      for await (const [name, h] of d.entries()) {
        if (h.kind === 'directory' && depth < 1) await walk(h, prefix + name + '/', depth + 1);
        else if (h.kind === 'file' && /(notifications|application)(_\d+)?\.log$/i.test(name)) files.push({ path: prefix + name, handle: h });
      }
    }
    await walk(dir, '', 0);
    files.sort((a, b) => a.path.localeCompare(b.path));
    return files;
  }

  function applyTaskEvent(msg, when) {
    const delJuego = String(msg.templateId || '').split(' ')[0];
    const taskId = TT.D.tasks[delJuego] ? delJuego : ((TT.D.porJuego || {})[delJuego] || delJuego);
    const task = TT.D.tasks[taskId];
    if (!task) return false;
    if (msg.dt && msg.dt < TT.desde()) return false; // de una temporada anterior o de antes de empezar de cero
    const key = msg._id || `${taskId}-${msg.type}-${msg.dt}`;
    if (TT.progress.appliedEvents.includes(key)) return false;
    TT.progress.appliedEvents.push(key);
    if (TT.progress.appliedEvents.length > 30000) TT.progress.appliedEvents.splice(0, 1000);
    const status = { 10: 'active', 11: 'failed', 12: 'completed' }[msg.type];
    if (!status) return false;
    const prev = TT.progress.tasks[taskId];
    if (status === 'completed') TT.logic.setTaskStatus(taskId, 'completed');
    else if (status === 'failed') TT.logic.setTaskStatus(taskId, 'failed');
    else if (prev !== 'completed') TT.logic.setTaskStatus(taskId, 'active');
    const verb = { active: TX('Aceptada'), failed: TX('Fallada'), completed: TX('Completada') }[status];
    pushEvent(`${verb}: ${task.name}`);
    return true;
  }

  // Archivo del mapa -> nombre interno (la misma lista que backend/logs.py).
  const PRESETS = {
    city: 'TarkovStreets', customs: 'bigmap', factory_day: 'factory4_day', factory_night: 'factory4_night', icebreaker: 'Icebreaker',
    labyrinth: 'Labyrinth', lighthouse: 'Lighthouse', rezerv_base: 'RezervBase', sandbox: 'Sandbox', sandbox_high: 'Sandbox_high',
    sandbox_start: 'Sandbox_start', shopping_mall: 'Interchange', shoreline: 'Shoreline', woods: 'Woods',
  };

  function parseChunk(text, isNotifications) {
    let changed = false;
    let mapChanged = false;
    LINE_RE.lastIndex = 0;
    let m;
    while ((m = LINE_RE.exec(text))) {
      const line = m[3];
      if (isNotifications && line.includes('ChatMessageReceived')) {
        // El JSON viene en las líneas siguientes: desde "{" a inicio de línea hasta "}" a inicio de línea.
        const start = text.indexOf('\n{', LINE_RE.lastIndex - 1);
        const nextLine = text.indexOf('\n', LINE_RE.lastIndex);
        if (start === -1 || start > nextLine + 1) continue;
        const end = text.indexOf('\n}', start);
        if (end === -1) continue;
        try {
          const json = JSON.parse(text.slice(start + 1, end + 2));
          const msg = json.message || {};
          if (msg.type >= 10 && msg.type <= 12 && applyTaskEvent(msg, m[1] + ' ' + m[2])) changed = true;
        } catch (e) { /* bloque incompleto o con otro formato */ }
      } else if (!isNotifications) {
        // La carga del mapa sale siempre; la conexión al servidor falta en las partidas locales (PvE y práctica).
        const p = /scene preset path:maps\/(\w+?)(?:_preset)?\.bundle/.exec(line);
        const loc = p || (line.includes('TRACE-NetworkGameCreate profileStatus') && /Location: ([^,\s']+)/.exec(line));
        const id = p ? PRESETS[p[1]] || p[1] : loc && loc[1];
        if (id && (p || id !== state.currentMapNameId)) { // otra partida en el mismo mapa también cuenta
          state.currentMapNameId = id;
          mapChanged = true;
        }
      }
    }
    return { changed, mapChanged };
  }

  async function readLogs(initial) {
    if (!state.logsDir || !(await ensurePermission(state.logsDir, false))) return;
    const files = await collectLogFiles(state.logsDir);
    if (!files.length) { state.logsStatus = 'Conectado, pero no encontré archivos .log (¿es la carpeta Logs del juego?)'; return; }
    let changed = false, mapChanged = false;
    const newestApp = files.filter((f) => /application/i.test(f.path)).pop();
    for (const f of files) {
      const file = await f.handle.getFile();
      const offset = fileOffsets[f.path] || 0;
      if (file.size === offset) continue;
      const start = file.size < offset ? 0 : offset;
      // Para no partir un bloque JSON a la mitad, solo avanzamos hasta el último salto de línea.
      let text = await file.slice(start).text();
      const lastNl = text.lastIndexOf('\n');
      if (lastNl === -1) continue;
      text = text.slice(0, lastNl + 1);
      fileOffsets[f.path] = start + new Blob([text]).size;
      const isNotif = /notifications/i.test(f.path);
      // El mapa actual solo importa del log de aplicación más reciente.
      if (!isNotif && f !== newestApp) continue;
      const r = parseChunk(text, isNotif);
      changed = changed || r.changed;
      mapChanged = mapChanged || r.mapChanged;
    }
    state.logsStatus = `Conectado · ${files.length} archivos de log · última lectura ${new Date().toLocaleTimeString(TX.local)}`;
    if (changed) onChange({ type: 'tasks' });
    if (mapChanged && !initial) onChange({ type: 'map', nameId: state.currentMapNameId });
    else if (mapChanged) onChange({ type: 'map-initial', nameId: state.currentMapNameId });
  }

  async function readShots(initial) {
    if (!state.shotsDir || !(await ensurePermission(state.shotsDir, false))) return;
    const fresh = [];
    for await (const [name, h] of state.shotsDir.entries()) {
      if (h.kind !== 'file' || !name.endsWith('.png')) continue;
      if (seenShots.has(name)) continue;
      seenShots.add(name);
      fresh.push({ name, h });
    }
    state.shotsStatus = `Conectado · última revisión ${new Date().toLocaleTimeString(TX.local)}`;
    if (!fresh.length || initial) return; // al conectar no procesamos capturas viejas
    fresh.sort((a, b) => a.name.localeCompare(b.name));
    let moved = false;
    for (const { name, h } of fresh) {
      const m = SHOT_RE.exec(name);
      const p = m && SHOT_POS_RE.exec(m[1]);
      if (!p) {
        // Captura sin coordenadas (menú): puede ser la pantalla de Tareas.
        pushEvent(TX`Captura de menú detectada (${name.slice(0, 18)})`);
        onChange({ type: 'menu-shot', name, file: h.getFile() });
        continue;
      }
      const nums = p.slice(1).map(Number);
      state.lastShot = { name, pos: [nums[0], nums[1], nums[2]], rot: [nums[3], nums[4], nums[5], nums[6]], time: new Date() };
      moved = true;
    }
    if (moved) {
      pushEvent(TX`Posición detectada (captura ${state.lastShot.name.slice(0, 18)})`);
      onChange({ type: 'position', shot: state.lastShot });
    }
  }

  async function tick(initial = false) {
    try { await readLogs(initial); } catch (e) { state.logsStatus = TX('Error leyendo logs: ') + e.message; }
    try { await readShots(initial); } catch (e) { state.shotsStatus = TX('Error leyendo capturas: ') + e.message; }
    onChange({ type: 'status' });
  }

  function start() {
    if (pollTimer) return;
    pollTimer = setInterval(() => tick(false), 3000);
  }

  async function rereadAll() {
    for (const k in fileOffsets) delete fileOffsets[k];
    TT.progress.appliedEvents = [];
    await tick(true);
  }

  function init(handler) {
    onChange = handler;
    return restore().then(() => {
      if (state.logsDir || state.shotsDir) { start(); tick(true); }
    });
  }

  // Eventos de misiones leídos por el programa Traktov (sin navegador).
  function applyEvents(events) {
    let changed = false;
    for (const ev of events || []) {
      if (ev.mode !== TT.settings.mode) continue; // los logs mezclan PvP, Temporada y PvE
      if (applyTaskEvent({ _id: ev.key, type: ev.type, templateId: ev.task, dt: ev.dt })) changed = true;
    }
    return changed;
  }

  // Cómo quedó cada misión según todos los registros (el último cambio de cada una) y cuáles están distintas aquí.
  function segunLogs(events) {
    const ult = {};
    for (const ev of [...(events || [])].sort((a, b) => a.dt - b.dt || a.type - b.type)) {
      if (ev.mode !== TT.settings.mode || (ev.dt && ev.dt < TT.desde())) continue;
      const id = TT.D.tasks[ev.task] ? ev.task : (TT.D.porJuego || {})[ev.task], st = { 10: 'active', 11: 'failed', 12: 'completed' }[ev.type];
      if (!TT.D.tasks[id] || !st || (st === 'active' && ult[id] === 'completed')) continue;
      ult[id] = st;
    }
    return { total: Object.keys(ult).length, ult, cambios: Object.keys(ult).filter((id) => TT.progress.tasks[id] !== ult[id]) };
  }

  function ponerSegunLogs(r) {
    for (const id of r.cambios) TT.logic.setTaskStatus(id, r.ult[id]);
    for (const id in r.ult) if (TT.progress.tasks[id] !== r.ult[id]) TT.logic.setTaskStatus(id, r.ult[id]); // lo que una cascada haya pisado
  }

  return { supported, state, init, pick, forget, reconnect, rereadAll, applyEvents, segunLogs, ponerSegunLogs, pushEvent };
})();
