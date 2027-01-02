// Interfaz: pestañas Misiones, Mapa, Hideout, Ítems y Sincronizar.
window.TT = window.TT || {};

(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const L = TT.logic;
  let currentView = 'quests';
  let mapRenderedKey = null;

  function toast(msg, action) {
    const t = $('#toast');
    t.textContent = msg;
    if (action) {
      const b = document.createElement('button');
      b.className = 'btn small toast-act';
      b.textContent = action.label;
      b.addEventListener('click', () => { t.classList.remove('show'); action.run(); });
      t.appendChild(b);
    }
    t.classList.add('show');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove('show'), action ? 7000 : 3500);
  }

  // Misiones que hay que hacer en una sola incursión: si se muere o sale antes, el juego borra el avance.
  // Desmarca todos sus objetivos (con "Deshacer" por si fue sin querer).
  function resetTaskObjectives(taskId) {
    const t = TT.D.tasks[taskId];
    if (!t) return;
    const prev = t.objectives.filter((o) => L.objectiveDone(o.id)).map((o) => o.id);
    if (!prev.length) return;
    for (const id of prev) delete TT.progress.objectives[id];
    TT.saveProgress();
    afterProgressChange();
    refreshQuestCard(taskId);
    toast(TX`Reinicié ${prev.length} ${prev.length === 1 ? TX('objetivo') : TX('objetivos')} de «${t.name}».`, {
      label: TX('Deshacer'),
      run: () => {
        for (const id of prev) TT.progress.objectives[id] = true;
        TT.saveProgress();
        afterProgressChange();
        refreshQuestCard(taskId);
      },
    });
  }

  const itemName = (id) => (TT.D.items[id] ? TT.D.items[id].n : TT.D.catalog && TT.D.catalog[id] ? TT.D.catalog[id][0] : id);
  const itemIcon = (id) => (TT.D.items[id] ? TT.D.items[id].i : TT.D.catalog && TT.D.catalog[id] ? `https://assets.tarkov.dev/${id}-icon.webp` : '');
  // Color de una tarjeta de acceso (para pintar en el mapa la puerta que abre). null si no es tarjeta.
  const KEYCARD_COLORS = { red: '#e53935', green: '#43a047', blue: '#1e88e5', violet: '#9b4fd6', yellow: '#f4d03f', black: '#141414|#d0d0d0' };
  function keycardColor(id) {
    const c = TT.D.catalog && TT.D.catalog[id];
    const en = ((c && c[2]) || '').toLowerCase();
    if (!/keycard|key_card/.test(en)) return null;
    const m = en.match(/\((red|green|blue|violet|yellow|black)\)/) || en.match(/(red|green|blue|violet|yellow|black)_marking/);
    return m ? KEYCARD_COLORS[m[1]] : '#e8e8e8';
  }
  const traderOf = (task) => TT.D.traders[task.trader] || { name: '?', image: '' };
  const mapName = (id) => (TT.D.maps[id] ? TT.D.maps[id].name : '');

  // ---------- Carga ----------
  // Lo que se le agrega y corrige a los datos recién leídos.
  function preparar() {
    TT.extraquests.apply(TT.D, TT.settings.mode);
    TT.aldia.apply(TT.D);
    if (TT.progress && TT.aldia.relevar(TT.D, TT.progress)) { if (TT.onProgressSaved) TT.saveProgress(); else TT.ls.set('tt-progress-' + TT.settings.mode, TT.progress); } // sin fecha nueva: si no, le ganaba a la copia del programa
    TT.lealtad.apply(TT.D);
    // Objetivos desactualizados en tarkov.dev, corregidos con la wiki (lo guardado se aplica al instante).
    const D = TT.D;
    TT.questfix.run(D, () => { if (TT.D !== D) return; TT.remote.publishData(TT.D); renderAll(); });
  }
  const infoDatos = () => { $('#s-data-info').textContent = TX`Datos de tarkov.dev (${({ regular: 'PvP', pve: 'PvE', 'pvp-season': TX('PvP Temporada') })[TT.settings.mode] || TT.settings.mode}) descargados el ${new Date(TT.D.time).toLocaleString(TX.local)} · ${Object.keys(TT.D.tasks).length} misiones.`; };
  // Los datos guardados tenían más de 12 horas: se bajan los nuevos sin tapar la página.
  async function renovarDatos(D) {
    await new Promise((r) => setTimeout(r, 1500));
    if (TT.D !== D) return;
    let nuevo;
    try { nuevo = await TT.data.renovar(TT.settings.mode); } catch (e) { if (TT.D === D) toast(TX('tarkov.dev no responde: usando los últimos datos guardados.')); return; }
    if (TT.D !== D) return; // cambió el modo mientras tanto
    TT.D = nuevo;
    preparar();
    TT.remote.publishData(TT.D);
    infoDatos();
    renderAll();
    if (currentView === 'map') refreshMapMarkers();
  }

  async function loadData(force) {
    const overlay = $('#loading');
    overlay.classList.remove('done');
    try {
      TT.D = await TT.data.load({ mode: TT.settings.mode, force, onStatus: (s) => ($('#loading-text').textContent = s) });
      preparar();
      if (TT.D.viejo) renovarDatos(TT.D);
      if (TT.D.stale) toast(TX('tarkov.dev no responde: usando los últimos datos guardados.'));
    } catch (e) {
      $('#loading-text').innerHTML = TX`No pude descargar los datos de tarkov.dev.<br><span class="muted">${esc(e.message)}</span><br><br><button class="btn primary" data-recargar>Reintentar</button>`;
      overlay.querySelector('.spinner').classList.add('hidden');
      throw e;
    }
    overlay.classList.add('done');
    mapRenderedKey = null;
    TT.remote.publishData(TT.D);
    infoDatos();
  }

  function renderAll() {
    renderProfile();
    renderPmc();
    renderTraders();
    renderMapFilter();
    renderQuests();
    renderHideout();
    renderItems();
    renderMapButtons();
    if (currentView === 'map') renderMap();
    renderSync();
  }

  // ---------- Perfil ----------
  function renderProfile() {
    $('#p-level').value = TT.progress.level;
    $('#p-faction').value = TT.progress.faction;
    $('#p-mode').value = TT.settings.mode;
  }

  // ---------- Misiones ----------
  const objTouchesMap = (o, ids) =>
    (o.maps || []).some((m) => ids.includes(m)) ||
    (o.zones || []).some((z) => ids.includes(z.map)) ||
    (o.locs || []).some((l) => ids.includes(l.map)) ||
    userPoints(o.id).some((u) => ids.includes(u.map));
  function taskTouchesMap(task, ids) {
    if (task.map && ids.includes(task.map)) return true;
    return task.objectives.some((o) => objTouchesMap(o, ids));
  }
  // Misión de varios mapas: cuando todo lo de este ya está hecho, lo que falta es en otro y deja de salir aquí.
  function leftOnMap(task, ids) {
    if (!taskTouchesMap(task, ids)) return false;
    const here = task.objectives.filter((o) => objTouchesMap(o, ids));
    // Un opcional sin hacer no la retiene, salvo que en este mapa solo haya opcionales.
    const serios = here.filter((o) => !o.optional);
    if (!here.length || (serios.length ? serios : here).some((o) => !L.objectiveDone(o.id))) return true;
    return !task.objectives.some((o) => !o.optional && !L.objectiveDone(o.id) && (o.maps || []).concat((o.zones || []).map((z) => z.map), (o.locs || []).map((l) => l.map)).length);
  }

  // Puntos que el jugador marcó a mano en el mapa para un objetivo (se guardan con el progreso).
  const userPoints = (objId) => ((TT.progress && TT.progress.points) || {})[objId] || [];

  function hasLocation(task) {
    return task.objectives.some((o) => (o.zones && o.zones.length) || (o.locs && o.locs.length));
  }

  function filteredTasks() {
    const f = TT.settings.questFilters;
    const q = f.search.trim().toLowerCase();
    let mapIds = null;
    if (f.map !== 'all') {
      const cfg = TT.D.mapConfigs.find((c) => c.key === f.map);
      mapIds = cfg ? L.mapIdsForConfig(cfg) : [];
    }
    return Object.values(TT.D.tasks).filter((t) => {
      const st = L.taskStatus(t);
      if (st === 'unavailable') return false;
      if (f.trader !== 'all' && t.trader !== f.trader) return false;
      if (f.status === 'available' && st !== 'available' && st !== 'active') return false;
      if (f.status === 'active' && st !== 'active') return false;
      if (f.status === 'pending' && st !== 'available') return false;
      if (f.ll && f.ll !== 'all' && TT.lealtad.de(t) !== +f.ll) return false;
      if (f.status === 'locked' && st !== 'locked') return false;
      if (f.status === 'completed' && st !== 'completed' && st !== 'failed') return false;
      if (f.kappa && !t.kappa) return false;
      if (f.goal && !goalSet.has(t.id)) return false;
      if (mapIds && !taskTouchesMap(t, mapIds)) return false;
      if (q && !t.name.toLowerCase().includes(q) && !t.objectives.some((o) => String(o.desc).toLowerCase().includes(q))) return false;
      return true;
    }).sort((a, b) => traderOf(a).order - traderOf(b).order || traderOf(a).name.localeCompare(traderOf(b).name)
      || (TT.lealtad.de(a) || 9) - (TT.lealtad.de(b) || 9) || ST_ORDER.indexOf(L.taskStatus(a)) - ST_ORDER.indexOf(L.taskStatus(b))
      || TT.lealtad.previas(a) - TT.lealtad.previas(b) || a.minLevel - b.minLevel || a.name.localeCompare(b.name));
  }
  const ST_ORDER = ['active', 'available', 'locked', 'failed', 'completed'];

  // ---------- Misiones agrupadas por comerciante y nivel de lealtad, como en el juego ----------
  const llKey = (t) => `${t.trader}:${TT.lealtad.de(t)}`;
  const llFolds = () => (TT.settings.questFolds = TT.settings.questFolds || {});
  // Cuenta todas las misiones del grupo, también las que el filtro de estado esconde.
  function llCounts() {
    const c = {};
    for (const t of Object.values(TT.D.tasks)) {
      const st = L.taskStatus(t);
      if (st === 'unavailable') continue;
      const g = (c[llKey(t)] = c[llKey(t)] || { trader: t.trader, ll: TT.lealtad.de(t), n: 0, active: 0, available: 0, locked: 0, completed: 0, failed: 0 });
      g[st]++; g.n++;
    }
    return c;
  }
  function llHeadHtml(key, g, leveled, all) {
    const tr = TT.D.traders[g.trader] || { name: '?', image: '' };
    const title = !leveled ? TX('Misiones') : g.ll ? TX`Nivel de lealtad ${g.ll}` : TX('Salen al hacer otra misión');
    const short = g.ll && L.traderLevel(g.trader) < g.ll ? TX`<span class="lh-n lock">🔒 Te falta llegar a nivel ${g.ll}</span>` : '';
    const n = (k, one, many) => (g[k] ? `<span class="lh-n ${k}"><b>${g[k]}</b> ${g[k] === 1 ? one : many}</span>` : '');
    return TX`<button class="ll-head" data-llfold="${key}" title="Plegar o desplegar">
      <span class="qr-chev">${llFolds()[key] ? '▸' : '▾'}</span>${all ? `<img src="${esc(tr.image)}" alt="" loading="lazy">` : ''}
      <span class="lh-t">${all ? `${esc(tr.name)} · ` : ''}${title}</span>${short}
      <span class="lh-c">${n('active', TX('activa'), TX('activas'))}${n('available', TX('sin activar'), TX('sin activar'))}${n('locked', TX('bloqueada'), TX('bloqueadas'))}${n('failed', TX('fallida'), TX('fallidas'))}${n('completed', TX('completada'), TX('completadas'))}</span></button>`;
  }
  function groupedQuestsHtml(list) {
    const f = TT.settings.questFilters;
    const all = f.trader === 'all';
    const counts = llCounts();
    const leveled = new Set(Object.values(counts).filter((g) => g.ll).map((g) => g.trader));
    const groups = new Map();
    // Con un comerciante elegido y sin buscar nada, se ven también los niveles sin misiones en este filtro.
    if (!all && !f.search.trim() && f.map === 'all' && !f.kappa && !f.goal) {
      Object.keys(counts).filter((k) => counts[k].trader === f.trader && (!f.ll || f.ll === 'all' || counts[k].ll === +f.ll))
        .sort((a, b) => (counts[a].ll || 9) - (counts[b].ll || 9)).forEach((k) => groups.set(k, []));
    }
    for (const t of list) {
      const k = llKey(t);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(t);
    }
    return [...groups].map(([k, ts]) => llHeadHtml(k, counts[k], leveled.has(counts[k].trader), all)
      + (llFolds()[k] ? '' : ts.map(questHtml).join('') || TX('<div class="ll-none">Ninguna con este filtro.</div>'))).join('');
  }
  // Aviso de las que el juego todavía no ofrece: piden completar antes varias misiones del mismo nivel.
  function llPending(t, st) {
    const f = st === 'locked' && TT.lealtad.falta(t);
    if (!f) return '';
    return TX`<span class="ll-need" title="Sale al completar ${f.need} misiones de nivel ${f.ll} de ${esc(traderOf(t).name)}. En Traktov llevas ${f.have}.">pide ${f.need} de nivel ${f.ll} · llevas ${f.have}</span>`;
  }

  function renderTraders() {
    const counts = {};
    let total = 0;
    for (const t of Object.values(TT.D.tasks)) {
      const st = L.taskStatus(t);
      if (st === 'available' || st === 'active') { counts[t.trader] = (counts[t.trader] || 0) + 1; total++; }
    }
    const traders = Object.values(TT.D.traders).filter((t) => t.hasTasks).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    const f = TT.settings.questFilters;
    $('#trader-list').innerHTML =
      TX`<div class="trader ${f.trader === 'all' ? 'active' : ''}" data-trader="all"><div class="tn">Todos</div><div class="tc">${total}</div></div>` +
      traders.map((t) => `<div class="trader ${f.trader === t.id ? 'active' : ''}" data-trader="${t.id}">
        <img src="${esc(t.image)}" alt="" loading="lazy"><div class="tn">${esc(t.name)}</div><div class="tc">${counts[t.id] || 0}</div></div>`).join('');
  }

  function renderMapFilter() {
    const opts = [TX`<option value="all">Todos los mapas</option>`].concat(
      TT.D.mapConfigs.map((c) => `<option value="${c.key}">${esc(configName(c))}</option>`));
    $('#f-map').innerHTML = opts.join('');
    $('#f-map').value = TT.settings.questFilters.map;
    $('#f-status').value = TT.settings.questFilters.status;
    $('#f-ll').value = TT.settings.questFilters.ll || 'all';
    $('#f-search').value = TT.settings.questFilters.search;
    $('#f-kappa').checked = TT.settings.questFilters.kappa;
    $('#f-goal').checked = !!TT.settings.questFilters.goal;
  }

  // Texto del objetivo con la cantidad cuando el juego pide más de uno y el texto no la dice
  // ("Elimina Scavs a lo largo de la playa…" → "… (×15)").
  function objDesc(o) {
    const n = o.count || 0;
    return n > 1 && !new RegExp(`(^|\\D)${n}(\\D|$)`).test(o.desc || '') ? `${o.desc} (×${n})` : o.desc;
  }

  function objectiveHtml(o) {
    const done = L.objectiveDone(o.id);
    const tags = [];
    if (o.fir) tags.push('<span class="tag fir">FIR</span>');
    if (o.optional) tags.push(TX('<span class="tag opt">opcional</span>'));
    if ((o.zones && o.zones.length) || (o.locs && o.locs.length)) tags.push(TX`<span class="tag loc" data-locate="${o.id}" title="Ver en el mapa">📍 mapa</span>`);
    let items = '';
    const ids = o.items && o.items.length <= 6 ? o.items : o.markerItem ? [o.markerItem] : [];
    if (ids.length) items = `<div class="oitems">${ids.map((id) => `<img src="${esc(itemIcon(id))}" title="${esc(itemName(id))}" alt="" loading="lazy">`).join('')}</div>`;
    if (o.questItem && o.questItem.icon) items = `<div class="oitems"><img src="${esc(o.questItem.icon)}" title="${esc(o.questItem.name)}" alt="" loading="lazy"></div>`;
    return `<li class="${done ? 'done' : ''}"><input type="checkbox" data-obj="${o.id}" ${done ? 'checked' : ''}>
      <div class="od">${esc(objDesc(o))}${tags.join('')}${items}</div></li>`;
  }

  const expandedRows = new Set();

  function questActions(t, st) {
    const acts = [];
    if (st === 'available' || st === 'locked') acts.push(TX`<button class="btn small" data-act="active">Aceptar</button>`);
    if (st !== 'completed' && st !== 'failed') acts.push(TX`<button class="btn small primary" data-act="completed">Completar</button>`);
    if (st === 'active') acts.push(TX`<button class="btn small" data-act="failed">Fallar</button><button class="btn small" data-act="" title="Quitar de activas">Quitar</button>`);
    if (st === 'completed' || st === 'failed') acts.push(TX`<button class="btn small" data-act="">Deshacer</button>`);
    if (st !== 'completed' && t.objectives.some((o) => L.objectiveDone(o.id))) acts.push(TX`<button class="btn small" data-reset="${t.id}" title="Desmarcar todos sus objetivos (por ejemplo, si el juego reinició la misión al no hacerla en una sola incursión)">↺</button>`);
    if (hasLocation(t)) acts.push(TX`<button class="btn small" data-showmap="1" title="Ver en mapa">🗺</button>`);
    if (t.wiki) acts.push(TX`<button class="btn small" data-ref="1" title="Imágenes de referencia">📷</button>`);
    return acts.join('');
  }

  // Fila compacta para la vista de listado; clic en la fila para ver los objetivos.
  function questRowHtml(t) {
    const st = L.taskStatus(t);
    const tr = traderOf(t);
    const done = t.objectives.filter((o) => L.objectiveDone(o.id)).length;
    const open = expandedRows.has(t.id);
    let req = '';
    if (st === 'locked') {
      const reasons = L.lockReasons(t);
      if (reasons.length) req = TX`<div class="q-req">Requiere: ${reasons.map(esc).join(', ')}</div>`;
    }
    return TX`<div class="qrow st-${st} ${open ? 'open' : ''}" id="q-${t.id}" data-task="${t.id}">
      <div class="qr-main" data-expand="1">
        <span class="qr-chev">${open ? '▾' : '▸'}</span>
        <img src="${esc(tr.image)}" alt="" loading="lazy">
        <span class="qr-name">${goalBadge(t)}${esc(t.name)}${t.kappa ? ' <span class="badge kappa">K</span>' : ''}${t.lightkeeper ? ' <span class="badge lk">LK</span>' : ''}${llPending(t, st)}</span>
        <span class="qr-col">${esc(tr.name)}</span>
        <span class="qr-col">${t.map ? esc(mapName(t.map)) : TX('<span class="muted">Varios</span>')}</span>
        <span class="qr-col qr-num">Nv ${t.minLevel || 1}</span>
        <span class="qr-col qr-num">${done}/${t.objectives.length}</span>
        <span class="pill ${st}">${L.STATUS_LABEL[st]}</span>
        <span class="qr-acts">${questActions(t, st)}</span>
      </div>
      ${open ? `<div class="qr-detail"><ul class="objs">${t.objectives.map(objectiveHtml).join('')}</ul>${req}</div>` : ''}
    </div>`;
  }

  function questHtml(t) {
    return TT.settings.questView === 'list' ? questRowHtml(t) : questCardHtml(t);
  }

  function questCardHtml(t) {
    const st = L.taskStatus(t);
    const tr = traderOf(t);
    const badges = [];
    if (t.map) badges.push(`<span class="badge">${esc(mapName(t.map))}</span>`);
    badges.push(TX`<span class="badge">Nv ${t.minLevel || 1}</span>`);
    if (t.kappa) badges.push('<span class="badge kappa">Kappa</span>');
    if (t.lightkeeper) badges.push('<span class="badge lk">Lightkeeper</span>');
    if (goalSet.has(t.id)) badges.unshift(goalBadge(t, true));
    if (t.faction !== 'Any') badges.push(`<span class="badge">${esc(t.faction)}</span>`);
    badges.push(llPending(t, st));
    let req = '';
    if (st === 'locked') {
      const reasons = L.lockReasons(t);
      if (reasons.length) req = TX`<div class="q-req">Requiere: ${t.prereqs.filter((r) => TT.D.tasks[r.task]).map((r) => `<a data-goto="${r.task}">${esc(TT.D.tasks[r.task].name)}</a>`).join(', ')}${t.minLevel > TT.progress.level ? TX` · nivel ${t.minLevel}` : ''}</div>`;
    }
    if (t.neededKeys.length) {
      const keys = t.neededKeys.flatMap((nk) => nk.keys).map(itemName);
      req += TX`<div class="q-req">🔑 Llaves: ${esc(keys.join(', '))}</div>`;
    }
    const acts = [];
    if (st === 'available' || st === 'locked') acts.push(TX`<button class="btn small" data-act="active">Aceptar</button>`);
    if (st !== 'completed' && st !== 'failed') acts.push(TX`<button class="btn small primary" data-act="completed">Completar</button>`);
    if (st === 'active') acts.push(TX`<button class="btn small" data-act="failed">Fallar</button><button class="btn small" data-act="">Quitar de activas</button>`);
    if (st === 'completed' || st === 'failed') acts.push(TX`<button class="btn small" data-act="">Deshacer</button>`);
    if (st !== 'completed' && t.objectives.some((o) => L.objectiveDone(o.id))) acts.push(TX`<button class="btn small" data-reset="${t.id}" title="Desmarcar todos sus objetivos (por ejemplo, si el juego reinició la misión al no hacerla en una sola incursión)">↺ Reiniciar objetivos</button>`);
    if (hasLocation(t)) acts.push(TX`<button class="btn small" data-showmap="1">🗺 Ver en mapa</button>`);
    if (t.wiki) acts.push(TX`<button class="btn small" data-ref="1">📷 Imágenes</button>`);
    if (t.wiki) acts.push(`<a class="btn small" href="${esc(t.wiki)}" target="_blank" rel="noopener">Wiki</a>`);
    return `<article class="quest st-${st}" id="q-${t.id}" data-task="${t.id}">
      <div class="q-head"><img src="${esc(tr.image)}" alt="" loading="lazy">
        <div><div class="q-title">${esc(t.name)}</div><div class="badges"><span class="badge">${esc(tr.name)}</span>${badges.join('')}</div></div>
        <span class="pill ${st}">${L.STATUS_LABEL[st]}</span></div>
      <ul class="objs">${t.objectives.map(objectiveHtml).join('')}</ul>
      ${req}
      <div class="q-actions">${acts.join('')}</div>
    </article>`;
  }

  // ---------- Historia (capítulos de la trama, desde la wiki) ----------
  let storyChapters = null;
  let storyLoading = false;
  const storyDone = (title, key) => !!((TT.progress.story || {})[title] || {})[key];
  // Pasos de Historia en español (js/storyes.js); al pasar el mouse se ve el original en inglés.
  const stT = (text) => (TT.storyES && !TX.en ? TT.storyES.t(text) : text);
  // Marca o desmarca un paso de Historia (no guarda: quien llama hace TT.saveProgress()).
  // Al marcar: los capítulos van en orden, así que también se marcan los anteriores y sus subpasos.
  // Los opcionales no se tocan (pudo saltárselos). Con rutas (The Ticket): solo los de la misma ruta y
  // los de rutas comunes; nunca los de una ruta que depende de otra decisión ("If …").
  // Devuelve cuántos pasos anteriores marcó además del pedido.
  function setStoryStep(chapter, key, checked) {
    const st = (TT.progress.story = TT.progress.story || {});
    const ch = (st[chapter.title] = st[chapter.title] || {});
    if (!checked) { delete ch[key]; return 0; }
    ch[key] = true;
    let extra = 0;
    const order = [];
    const walk = (list, route) => { for (const o of list) { order.push({ o, route }); walk(o.sub, o.label ? o : route); } };
    walk(chapter.objectives, null);
    const at = order.findIndex((x) => x.o.key === key);
    const myRoute = at >= 0 ? order[at].route : null;
    for (const [i, { o, route }] of order.entries()) {
      if (o.label || o.optional || ch[o.key]) continue;
      const inside = o.key.startsWith(key + '.');
      const sameOrCommon = route === myRoute || !route || !route.cond;
      if ((i < at && sameOrCommon) || inside) { ch[o.key] = true; extra++; }
    }
    return extra;
  }

  // Rutas plegadas por capítulo (lo que eligió el jugador); si no eligió, se pliegan las que no tomó.
  const routeFolds = () => (TT.settings.storyRouteFolds = TT.settings.storyRouteFolds || {});
  function routeFolded(ch, route) {
    const f = (routeFolds()[ch.title] || {})[route.key];
    return typeof f === 'boolean' ? f : routeHidden(ch, route);
  }

  function storyObjHtml(ch, list) {
    return `<ul class="st-objs">${list.map((o) => o.label
      // Título de una ruta (p. ej. "If you accept Mr. Kerman's offer"): sin casilla, con sus pasos debajo.
      ? (() => {
        // Clic en el título: pliega o despliega la ruta. Las rutas que el jugador no tomó parten plegadas.
        const folded = routeFolded(ch, o);
        const n = TT.story.countSteps(o.sub);
        return TX`<li class="st-route ${o.cond ? 'cond' : ''} ${folded ? 'folded' : ''}"><button class="st-route-t" data-sroute="${esc(o.key)}" data-schap="${esc(ch.title)}" title="${esc(o.text)} · Clic para ${folded ? TX('desplegar') : TX('plegar')}">
          <span class="chev">${folded ? '▸' : '▾'}</span>${o.cond ? '⑂ ' : ''}${esc(stT(o.text))}${folded ? TX`<span class="st-route-n">${n} pasos</span>` : ''}</button>${folded ? '' : storyObjHtml(ch, o.sub)}</li>`;
      })()
      : `<li class="${storyDone(ch.title, o.key) ? 'done' : ''} ${o.optional ? 'opt' : ''}">
      <label title="${esc(o.text)}"><input type="checkbox" data-story="${esc(ch.title)}" data-skey="${o.key}" ${storyDone(ch.title, o.key) ? 'checked' : ''}><span>${esc(stT(o.text))}</span></label>
      ${o.sub.length ? storyObjHtml(ch, o.sub) : ''}</li>`).join('')}</ul>`;
  }

  function storyProgress(ch) {
    const total = TT.story.countSteps(ch.objectives);
    let done = 0;
    const walk = (list) => { for (const o of list) { if (!o.optional && storyDone(ch.title, o.key)) done++; walk(o.sub); } };
    walk(ch.objectives);
    return { done, total };
  }

  function storyCardHtml(ch) {
    const { done, total } = storyProgress(ch);
    const pct = total ? Math.round((100 * done) / total) : 0;
    const open = (TT.settings.storyOpen || {})[ch.title] !== false;
    return `<article class="story-card ${done && done === total ? 'complete' : ''}" data-chapter="${esc(ch.title)}">
      ${ch.banner ? `<div class="sc-banner" style="background-image:url('${esc(ch.banner)}')"></div>` : ''}
      <div class="sc-head" data-stoggle="${esc(ch.title)}"><span class="chev">${open ? '▾' : '▸'}</span><h3>${esc(ch.name)}</h3>
        <span class="sc-prog"><span class="sc-bar"><i style="width:${pct}%"></i></span>${done}/${total}</span></div>
      ${open ? TX`<div class="sc-body">
        ${ch.description ? `<p class="sc-desc">${esc(ch.description)}</p>` : ''}
        ${ch.requirements ? `<p class="muted small" title="${esc(ch.requirements)}">${esc(stT(ch.requirements))}</p>` : ''}
        <h4>Objetivos</h4>${storyObjHtml(ch, ch.objectives)}
        ${ch.guide.length ? TX`<h4>Guía paso a paso</h4>${ch.guide.map((g) => `<details class="sc-step"><summary title="${esc(g.title)}">${esc(stT(g.title))}${g.images.length ? ` <span class="muted small">· ${g.images.length} ${g.images.length > 1 ? TX('imágenes') : TX('imagen')}</span>` : ''}</summary>
          ${g.text.map((t) => `<p>${esc(t)}</p>`).join('')}
          ${g.images.length ? `<div class="ref-grid">${g.images.map((im) => `<figure><div class="img-load"><img src="${esc(im.src)}" alt="" loading="lazy" referrerpolicy="no-referrer"></div>${im.caption ? `<figcaption>${esc(im.caption)}</figcaption>` : ''}</figure>`).join('')}</div>` : ''}
        </details>`).join('')}` : ''}
        <p class="muted small">Fuente: <a href="${esc(ch.url)}" target="_blank" rel="noopener">wiki de Escape from Tarkov</a> (en inglés, CC BY-NC-SA).</p>
      </div>` : ''}
    </article>`;
  }

  async function renderStory(force) {
    $('#quest-count').textContent = '';
    if (!storyChapters || force) {
      $('#quest-list').innerHTML = TX('<div class="empty">Cargando la Historia desde la wiki…</div>');
      if (storyLoading) return;
      storyLoading = true;
      try {
        storyChapters = await TT.story.load({ force, onStatus: (m) => { if (TT.settings.questKind === 'story') $('#quest-list').innerHTML = `<div class="empty">${esc(m)}</div>`; } });
      } catch (e) {
        $('#quest-list').innerHTML = TX`<div class="empty">No pude leer la wiki: ${esc(e.message)}</div>`;
        storyLoading = false;
        return;
      }
      storyLoading = false;
      if (TT.settings.questKind !== 'story') return;
    }
    $('#quest-count').textContent = TX`${storyChapters.length} capítulos`;
    $('#quest-list').innerHTML = TX`<div class="story-note muted small">Los capítulos vienen de la wiki: cada paso trae su guía con imágenes (los textos largos están en inglés). Marca los pasos a mano; los que tienen lugar aparecen en el mapa. <button class="btn small" data-story-refresh>Actualizar desde la wiki</button></div>
      ${storyChapters.map(storyCardHtml).join('')}`;
  }

  // Árbol de misiones: cada cadena como un árbol (de izquierda a derecha: la que desbloquea -> las desbloqueadas).
  // Las cadenas cruzan vendedores, así que se incluyen las misiones previas de otros vendedores.
  function treeNodeHtml(t, p, matches, ext) {
    const st = L.taskStatus(t);
    const tr = traderOf(t);
    const done = t.objectives.filter((o) => L.objectiveDone(o.id)).length;
    return TX`<button class="tnode st-${st} ${matches(t) ? '' : 'dim'} ${ext ? 'ext' : ''}" id="tn-${t.id}" data-tnode="${t.id}" style="left:${p.x}px;top:${p.y}px;width:${p.w}px;height:${p.h}px"
      title="${esc(t.name)} · ${esc(tr.name)} · ${L.STATUS_LABEL[st]}">
      <img class="tn-tr" src="${esc(tr.image)}" alt="">
      <span class="tn-body"><span class="tn-name">${esc(t.name)}${t.kappa ? ' <b class="tn-k">K</b>' : ''}</span>
      <span class="tn-meta"><span class="dotst ${st}"></span>${ext ? esc(tr.name) + ' · ' : ''}Nv ${t.minLevel || 1} · ${done}/${t.objectives.length}</span></span></button>`;
  }

  function renderQuestTree() {
    const f = TT.settings.questFilters;
    const q = f.search.trim().toLowerCase();
    let mapIds = null;
    if (f.map !== 'all') {
      const cfg = TT.D.mapConfigs.find((c) => c.key === f.map);
      mapIds = cfg ? L.mapIdsForConfig(cfg) : [];
    }
    const matches = (t) => (!q || t.name.toLowerCase().includes(q) || t.objectives.some((o) => String(o.desc).toLowerCase().includes(q)))
      && (!f.kappa || t.kappa) && (!mapIds || taskTouchesMap(t, mapIds));
    const visible = Object.values(TT.D.tasks).filter((t) => L.taskStatus(t) !== 'unavailable');
    const own = new Set(visible.filter((t) => f.trader === 'all' || t.trader === f.trader).map((t) => t.id));
    // Contexto: las misiones previas (de otros vendedores) de las misiones de este vendedor.
    const ext = new Set();
    if (f.trader !== 'all') {
      for (const id of own) for (const r of TT.D.tasks[id].prereqs) if (TT.D.tasks[r.task] && !own.has(r.task) && L.taskStatus(TT.D.tasks[r.task]) !== 'unavailable') ext.add(r.task);
    }
    const ids = [...own, ...ext];
    const set = new Set(ids);
    const edges = [];
    for (const id of ids) for (const r of TT.D.tasks[id].prereqs) if (set.has(r.task)) edges.push({ from: r.task, to: id });
    const g = TT.graph.forest(ids.map((id) => ({ id })), edges, { w: 210, h: 46, gapX: 46, gapY: 8 });
    const nodes = ids.filter((id) => g.pos[id]).map((id) => treeNodeHtml(TT.D.tasks[id], g.pos[id], matches, ext.has(id))).join('');
    const svg = TT.graph.linksSvg(g, (l) => (L.taskStatus(TT.D.tasks[l.from]) === 'completed' ? 'done' : ''));
    // Misiones sueltas (sin requisitos ni misiones que dependan de ellas): en una grilla aparte.
    const loose = g.isolated.filter((id) => own.has(id)).map((id) => TT.D.tasks[id])
      .sort((a, b) => traderOf(a).order - traderOf(b).order || a.minLevel - b.minLevel || a.name.localeCompare(b.name));
    const cols = Math.max(3, Math.min(8, Math.floor(Math.max(g.width, 900) / 256)));
    const looseHtml = loose.map((t, i) => treeNodeHtml(t, { x: 16 + (i % cols) * 256, y: 34 + Math.floor(i / cols) * 54, w: 240, h: 46 }, matches, false)).join('');
    const looseH = loose.length ? 50 + Math.ceil(loose.length / cols) * 54 : 0;
    const total = own.size;
    const trName = f.trader === 'all' ? TX('Todos los vendedores') : (TT.D.traders[f.trader] || {}).name;
    $('#quest-count').textContent = TX`${total} misiones`;
    const keepView = renderQuestTree.lastKey === f.trader && treeView.k;
    renderQuestTree.lastKey = f.trader;
    $('#quest-list').innerHTML = TX`<div class="tree-legend"><span><i class="dotst available"></i>Disponible</span><span><i class="dotst active"></i>Activa</span><span><i class="dotst locked"></i>Bloqueada</span><span><i class="dotst completed"></i>Completada</span><span class="tl-ext">Borde punteado = misión previa de otro vendedor</span>
      <span class="muted">Arrastra para moverte, rueda para acercar, clic para ver la misión.</span></div>
      <div class="tree-viewport" id="tree-vp"><div class="tree-world" id="tree-world">
        <h3 class="tree-title">${f.trader !== 'all' ? `<img src="${esc((TT.D.traders[f.trader] || {}).image)}" alt="">` : ''}${esc(trName)} · cadenas de misiones</h3>
        <div class="tree-canvas" style="width:${Math.max(g.width, 300)}px;height:${g.height}px">${svg}${nodes}</div>
        ${loose.length ? TX`<h3 class="tree-title">Sin cadena <span class="muted">(se desbloquean solo por nivel y no desbloquean otras)</span></h3>
          <div class="tree-canvas" style="width:${16 + cols * 256}px;height:${looseH}px">${looseHtml}</div>` : ''}
      </div>
        <div class="tree-ctrls"><button data-tz="in" title="Acercar">+</button><button data-tz="out" title="Alejar">−</button><button data-tz="fit" title="Centrar y ver todo">⌖ Centrar</button></div></div>`;
    if (keepView) applyTreeView(); else fitTree();
  }

  // ----- Árbol: mover con el mouse y zoom, como en el mapa -----
  const treeView = { x: 0, y: 0, k: 0 };
  function applyTreeView() {
    const w = $('#tree-world');
    if (w) w.style.transform = `translate(${treeView.x}px, ${treeView.y}px) scale(${treeView.k})`;
  }
  function fitTree() {
    const vp = $('#tree-vp'), w = $('#tree-world');
    if (!vp || !w) return;
    const ww = w.scrollWidth, wh = w.scrollHeight, vw = vp.clientWidth, vh = vp.clientHeight;
    // Con muchas filas no se achica de más: se ajusta al ancho y se centra arriba.
    const k = Math.max(0.35, Math.min(1, (vw - 40) / ww, wh > vh * 2.5 ? 1 : (vh - 40) / wh));
    treeView.k = k;
    treeView.x = Math.max(20, (vw - ww * k) / 2);
    treeView.y = wh * k < vh ? (vh - wh * k) / 2 : 20;
    applyTreeView();
  }
  function zoomTree(factor, cx, cy) {
    const vp = $('#tree-vp');
    if (!vp) return;
    const r = vp.getBoundingClientRect();
    const px = cx == null ? r.width / 2 : cx - r.left, py = cy == null ? r.height / 2 : cy - r.top;
    const k = Math.min(2, Math.max(0.2, treeView.k * factor));
    treeView.x = px - ((px - treeView.x) * k) / treeView.k;
    treeView.y = py - ((py - treeView.y) * k) / treeView.k;
    treeView.k = k;
    applyTreeView();
  }
  function bindTreePan() {
    const list = $('#quest-list');
    let drag = null;
    list.addEventListener('pointerdown', (e) => {
      const vp = e.target.closest('#tree-vp');
      if (!vp || e.target.closest('.tree-ctrls') || e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, ox: treeView.x, oy: treeView.y, moved: false, id: e.pointerId };
    });
    window.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 5) return;
      if (!drag.moved) { drag.moved = true; const vp = $('#tree-vp'); if (vp) vp.classList.add('panning'); }
      treeView.x = drag.ox + dx;
      treeView.y = drag.oy + dy;
      applyTreeView();
    });
    window.addEventListener('pointerup', () => {
      if (!drag) return;
      const vp = $('#tree-vp');
      if (vp) vp.classList.remove('panning');
      // Si se arrastró, el clic que viene después no debe abrir la misión.
      if (drag.moved) { treeDragged = true; setTimeout(() => { treeDragged = false; }, 0); }
      drag = null;
    });
    list.addEventListener('wheel', (e) => {
      if (!e.target.closest('#tree-vp')) return;
      e.preventDefault();
      zoomTree(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX, e.clientY);
    }, { passive: false });
    list.addEventListener('click', (e) => {
      const b = e.target.closest('[data-tz]');
      if (!b) return;
      if (b.dataset.tz === 'fit') fitTree(); else zoomTree(b.dataset.tz === 'in' ? 1.25 : 0.8);
    });
    window.addEventListener('resize', () => { if (TT.settings.questView === 'tree' && currentView === 'quests') fitTree(); });
  }
  let treeDragged = false;

  function openTaskModal(taskId) {
    const t = TT.D.tasks[taskId];
    if (!t) return;
    $('#modal-body').innerHTML = `<div class="modal-quest">${questCardHtml(t)}</div>`;
    $('#modal').classList.remove('hidden');
  }

  function renderQuests() {
    renderQuickActivate();
    renderGoals();
    const story = TT.settings.questKind === 'story';
    $$('#f-kind [data-qkind]').forEach((b) => b.classList.toggle('active', b.dataset.qkind === (story ? 'story' : 'side')));
    $('#view-quests').classList.toggle('story-mode', story);
    $('#quest-list').classList.toggle('as-story', story);
    if (story) {
      $('#quest-list').classList.remove('as-list', 'as-tree');
      return renderStory();
    }
    const view = TT.settings.questView || 'cards';
    $('#season-chip').classList.toggle('hidden', TT.settings.mode !== 'pvp-season');
    $$('#f-view [data-qview]').forEach((b) => b.classList.toggle('active', b.dataset.qview === view));
    $('#quest-list').classList.toggle('as-list', view === 'list');
    $('#quest-list').classList.toggle('as-tree', view === 'tree');
    $('#f-status').disabled = $('#f-ll').disabled = view === 'tree';
    if (view === 'tree') return renderQuestTree();
    const list = filteredTasks();
    const asList = view === 'list';
    $('#quest-count').textContent = TX`${list.length} misiones`;
    const head = asList && list.length ? TX`<div class="qrow qr-header"><div class="qr-main"><span class="qr-chev"></span><span class="qr-img"></span><span class="qr-name">Misión</span><span class="qr-col">Comerciante</span><span class="qr-col">Mapa</span><span class="qr-col qr-num">Nivel</span><span class="qr-col qr-num">Obj.</span><span class="pill">Estado</span><span class="qr-acts"></span></div></div>` : '';
    $('#quest-list').innerHTML = head + groupedQuestsHtml(list) || TX('<div class="empty">No hay misiones con estos filtros.</div>');
  }

  function refreshQuestCard(taskId) {
    const inModal = document.querySelector('#modal-body #q-' + taskId);
    if (inModal) inModal.outerHTML = questCardHtml(TT.D.tasks[taskId]);
    const el = document.querySelector('#quest-list #q-' + taskId);
    if (el) el.outerHTML = questHtml(TT.D.tasks[taskId]);
  }

  function afterProgressChange() {
    renderPmc();
    renderTraders();
    renderQuests();
    renderItems();
    renderMapButtons();
    if (currentView === 'map') refreshMapMarkers();
  }

  function gotoTask(taskId) {
    if (TT.settings.questView === 'tree') {
      switchView('quests');
      const node = document.getElementById('tn-' + taskId);
      if (node) node.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
      return openTaskModal(taskId);
    }
    switchView('quests');
    let el = document.getElementById('q-' + taskId);
    if (!el) {
      Object.assign(TT.settings.questFilters, { status: 'all', ll: 'all', trader: 'all', map: 'all', search: '', kappa: false, goal: false });
      if (TT.D.tasks[taskId]) delete llFolds()[llKey(TT.D.tasks[taskId])];
      TT.saveSettings();
      renderTraders(); renderMapFilter(); renderQuests();
      el = document.getElementById('q-' + taskId);
    }
    if (el && TT.settings.questView === 'list' && !expandedRows.has(taskId)) {
      expandedRows.add(taskId);
      refreshQuestCard(taskId);
      el = document.getElementById('q-' + taskId);
    }
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    }
  }

  function bindQuests() {
    $('#trader-list').addEventListener('click', (e) => {
      const el = e.target.closest('[data-trader]');
      if (!el) return;
      TT.settings.questFilters.trader = el.dataset.trader;
      TT.saveSettings();
      renderTraders(); renderQuests();
    });
    const onFilter = () => {
      Object.assign(TT.settings.questFilters, { status: $('#f-status').value, ll: $('#f-ll').value, map: $('#f-map').value, search: $('#f-search').value, kappa: $('#f-kappa').checked, goal: $('#f-goal').checked });
      TT.saveSettings();
      renderQuests();
    };
    ['#f-status', '#f-ll', '#f-map', '#f-kappa', '#f-goal'].forEach((s) => $(s).addEventListener('change', onFilter));
    $('#f-search').addEventListener('input', onFilter);

    $('#f-kind').addEventListener('click', (e) => {
      const b = e.target.closest('[data-qkind]');
      if (!b) return;
      TT.settings.questKind = b.dataset.qkind;
      TT.saveSettings();
      renderQuests();
    });
    // Historia: marcar pasos, plegar capítulos, ampliar imágenes, actualizar.
    $('#quest-list').addEventListener('change', (e) => {
      const t = e.target.dataset.story;
      if (!t) return;
      const chapter = storyChapters.find((c) => c.title === t);
      const extra = setStoryStep(chapter || { title: t, objectives: [] }, e.target.dataset.skey, e.target.checked);
      if (extra) toast(TX`También marqué ${extra} paso${extra > 1 ? 's' : ''} anterior${extra > 1 ? 'es' : ''} de este capítulo.`);
      TT.saveProgress();
      const card = e.target.closest('[data-chapter]');
      if (card && chapter) card.outerHTML = storyCardHtml(chapter);
    });
    $('#quest-list').addEventListener('click', (e) => {
      if (e.target.closest('[data-story-refresh]')) return renderStory(true);
      const sr = e.target.closest('[data-sroute]');
      if (sr) {
        const chapter = storyChapters.find((c) => c.title === sr.dataset.schap);
        const route = chapter && chapter.objectives.find((o) => o.key === sr.dataset.sroute);
        if (!route) return;
        const f = (routeFolds()[chapter.title] = routeFolds()[chapter.title] || {});
        f[route.key] = !routeFolded(chapter, route);
        TT.saveSettings();
        sr.closest('[data-chapter]').outerHTML = storyCardHtml(chapter);
        return;
      }
      const tg = e.target.closest('[data-stoggle]');
      if (tg) {
        const o = (TT.settings.storyOpen = TT.settings.storyOpen || {});
        o[tg.dataset.stoggle] = o[tg.dataset.stoggle] === false;
        TT.saveSettings();
        const chapter = storyChapters.find((c) => c.title === tg.dataset.stoggle);
        tg.closest('[data-chapter]').outerHTML = storyCardHtml(chapter);
        return;
      }
      if (e.target.matches('.ref-grid img')) e.target.classList.toggle('zoom');
    });
    $('#f-view').addEventListener('click', (e) => {
      const b = e.target.closest('[data-qview]');
      if (!b) return;
      TT.settings.questView = b.dataset.qview;
      TT.saveSettings();
      renderQuests();
    });
    const onQuestClick = (e) => {
      const fh = e.target.closest('[data-llfold]');
      if (fh) {
        const k = fh.dataset.llfold;
        if (llFolds()[k]) delete llFolds()[k]; else llFolds()[k] = true;
        TT.saveSettings();
        return renderQuests();
      }
      const node = e.target.closest('[data-tnode]');
      if (node) return treeDragged ? undefined : openTaskModal(node.dataset.tnode);
      const card = e.target.closest('[data-task]');
      if (!card) return;
      const taskId = card.dataset.task;
      if (!TT.D.tasks[taskId]) return; // de antes de cambiar de modo
      if (e.target.closest('[data-expand]') && !e.target.closest('button, a, input')) {
        if (expandedRows.has(taskId)) expandedRows.delete(taskId); else expandedRows.add(taskId);
        return refreshQuestCard(taskId);
      }
      const go = e.target.closest('[data-goto]');
      if (go) return gotoTask(go.dataset.goto);
      const loc = e.target.closest('[data-locate]');
      if (loc || e.target.closest('[data-showmap]')) $('#modal').classList.add('hidden');
      if (loc) return showOnMap(taskId, loc.dataset.locate);
      if (e.target.closest('[data-showmap]')) return showOnMap(taskId);
      if (e.target.closest('[data-ref]')) return openReference(TT.D.tasks[taskId]);
      const rs = e.target.closest('[data-reset]');
      if (rs) return resetTaskObjectives(rs.dataset.reset);
      const act = e.target.closest('[data-act]');
      if (act) {
        const cascaded = L.setTaskStatus(taskId, act.dataset.act || null);
        if (cascaded > 0) toast(TX`También marqué ${cascaded} misiones previas como completadas.`);
        if (cascaded < 0) toast(TX`También deshice ${-cascaded} misiones previas que se habían marcado con ella.`);
        afterProgressChange();
        refreshQuestCard(taskId);
      }
    };
    const onQuestChange = (e) => {
      if (!e.target.dataset.obj) return;
      L.toggleObjective(e.target.dataset.obj, e.target.checked);
      e.target.closest('li').classList.toggle('done', e.target.checked);
      renderItems();
      renderMapButtons();
      if (TT.settings.questView === 'tree') renderQuestTree();
    };
    bindTreePan();
    for (const sel of ['#quest-list', '#modal-body']) {
      $(sel).addEventListener('click', onQuestClick);
      $(sel).addEventListener('change', onQuestChange);
    }
    bindQuickActivate();
    bindGoals();
  }

  // Buscador para marcar como activas las misiones que el jugador tiene en el juego. Busca en todas
  // las misiones (sin los filtros de la lista) y al activar una completa en cascada las previas.
  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  function quickMatches(q) {
    const nq = fold(q).trim();
    if (!nq) return [];
    return Object.values(TT.D.tasks)
      .filter((t) => L.factionOk(t) && fold(t.name).includes(nq))
      .sort((a, b) => fold(b.name).startsWith(nq) - fold(a.name).startsWith(nq) || a.name.localeCompare(b.name))
      .slice(0, 10);
  }

  // ---------- Objetivos ----------
  // goalSet: misiones que piden los objetivos elegidos (id -> nombres de los objetivos).
  let goalSet = new Map();
  let goalComps = [];

  function computeGoals() {
    goalComps = TT.goals.list().map((k) => TT.goals.compute(k)).filter(Boolean);
    goalSet = new Map();
    for (const g of goalComps) for (const id of g.ids) { if (!goalSet.has(id)) goalSet.set(id, []); goalSet.get(id).push(g.title); }
  }

  function goalBadge(t, long) {
    const why = goalSet.get(t.id);
    if (!why) return '';
    return TX`<span class="badge goal" title="Necesaria para: ${esc(why.join(', '))}">🎯${long ? TX(' Objetivo') : ''}</span>${long ? '' : ' '}`;
  }

  // Estado de un capítulo de Historia (los capítulos se leen de la wiki la primera vez).
  let storyPromise = null;
  function chapterState(title) {
    if (!storyChapters) {
      if (!storyLoading && !storyPromise) {
        storyPromise = TT.story.load().then((ch) => { if (!storyChapters) storyChapters = ch; renderGoals(); }).catch(() => {});
      }
      return null;
    }
    const ch = storyChapters.find((c) => c.title === title || c.name === title);
    if (!ch) return null;
    const { done, total } = storyProgress(ch);
    return total && done === total ? 'done' : done ? 'part' : 'todo';
  }

  function goalCardHtml(g) {
    const pct = g.total ? Math.round((100 * g.done) / g.total) : 100;
    const parts = [];
    if (g.ending) {
      const c = TT.goals.choice();
      parts.push(TX`<div class="gc-choice"><span class="muted small">¿Qué haces con el maletín blindado de «Falling Skies»?</span>
        <div class="seg">${[['', TX('Aún no decido')], ['kept', TX('Me lo quedo')], ['gave', TX('Se lo doy a Prapor')]].map(([v, l]) => `<button data-case="${v}" class="${c === v ? 'active' : ''}">${l}</button>`).join('')}</div></div>`);
    }
    if (g.now.length) {
      const chips = g.now.slice(0, 10).map((p) => {
        const t = TT.D.tasks[p.id];
        const tr = traderOf(t);
        const act = TT.progress.tasks[p.id] === 'active';
        return TX`<button class="gc-q ${act ? 'active' : ''}" data-goto="${p.id}" title="${esc(tr.name)} · Nv ${t.minLevel || 1}${act ? TX(' · activa') : ''}${p.unblocks ? TX` · abre ${p.unblocks} misiones más del camino` : ''}">
          <img src="${esc(tr.image)}" alt="" loading="lazy"><span>${esc(t.name)}</span>${p.unblocks ? `<small>+${p.unblocks}</small>` : ''}</button>`;
      }).join('');
      parts.push(TX`<div class="gc-sec"><h5>Haz primero <span class="muted small">(las que puedes hacer ya; +N = cuántas del camino abre)</span></h5>
        <div class="gc-qs">${chips}${g.now.length > 10 ? TX`<button class="btn small" data-goal-filter="1">y ${g.now.length - 10} más…</button>` : ''}</div></div>`);
    }
    const miss = [];
    if (g.level.need > g.level.have) miss.push(TX`<li>Nivel <b>${g.level.need}</b> <span class="muted">(tienes ${g.level.have})</span></li>`);
    const ll = g.traders.filter((x) => x.need > x.have);
    if (ll.length) miss.push(TX`<li>Lealtad: ${ll.map((x) => TX`<b>${esc(TT.D.traders[x.id].name)} LL${x.need}</b> <span class="muted">(tienes LL${x.have})</span>`).join(' · ')}</li>`);
    const soon = [...g.ids].map((id) => TT.D.tasks[id]).filter((t) => L.taskStatus(t) === 'locked' && t.prereqs.every(L.prereqMet));
    if (soon.length) miss.push(TX`<li>Se abren al subir de nivel o lealtad: ${soon.slice(0, 5).map((t) => `<a data-goto="${t.id}">${esc(t.name)}</a> <span class="muted">(${esc(L.lockReasons(t).join(', '))})</span>`).join(' · ')}${soon.length > 5 ? TX` y ${soon.length - 5} más` : ''}</li>`);
    const build = g.build || [];
    if (build.length) {
      // Un chip por módulo, con los niveles que faltan ("Generador 1–3"), en orden de construcción.
      const by = new Map();
      for (const b of build) {
        const x = by.get(b.station.id) || { name: b.station.name, from: b.level, to: b.level, ready: false, optional: true };
        x.from = Math.min(x.from, b.level); x.to = Math.max(x.to, b.level);
        x.ready = x.ready || b.ready; x.optional = x.optional && b.optional;
        by.set(b.station.id, x);
      }
      miss.push(TX`<li>Hideout <span class="muted small">(según lo que marcaste en la pestaña Hideout)</span>: ${[...by.values()].map((x) => `<span class="gc-chip ${x.ready ? 'ready' : ''} ${x.optional ? 'opt' : ''}" title="${x.ready ? TX('Ya puedes construir el siguiente nivel') : TX('Primero lo que pide antes')}${x.optional ? TX(' · opcional') : ''}">${esc(x.name)} ${x.from === x.to ? x.from : `${x.from}–${x.to}`}${x.optional ? TX(' (opcional)') : ''}</span>`).join('')}</li>`);
    }
    if (g.story && g.story.length) {
      miss.push(TX`<li>Historia: ${g.story.map((s) => { const st = chapterState(s); return TX`<span class="gc-chip story ${st || ''}" data-story-open="1" title="Ver en 📖 Historia">${st === 'done' ? '✓' : st === 'part' ? '◐' : '○'} ${esc(s)}</span>`; }).join('')}</li>`);
    }
    for (const o of g.optTargets || []) {
      const t = TT.D.tasks[o.id];
      if (t && TT.progress.tasks[o.id] !== 'completed') miss.push(TX`<li class="muted">Opcional: <a data-goto="${t.id}">${esc(t.name)}</a> (${esc(o.why)})</li>`);
    }
    const locked = g.ids.size - g.now.length - soon.length;
    if (locked > 0) miss.push(TX`<li class="muted">${locked} misiones más del camino se irán abriendo al terminar las de arriba. <a data-goal-filter="1">Ver todas</a></li>`);
    if (miss.length) parts.push(TX`<div class="gc-sec"><h5>Te falta</h5><ul class="gc-miss">${miss.join('')}</ul></div>`);
    if (!g.now.length && !miss.length) parts.push(TX('<div class="gc-ok">✓ Ya tienes todo lo que Traktov puede comprobar para este objetivo.</div>'));
    if (g.notes) parts.push(`<ul class="gc-miss gc-notes">${g.notes.map((n) => `<li>${esc(n.t)}</li>`).join('')}</ul>`);
    if (g.steps) {
      parts.push(TX`<details class="gc-steps"><summary>Paso a paso del final</summary><ol>${g.steps.map((s) => `<li>${s.cond ? `<span class="tag opt">${s.cond === 'gave' ? TX('si se lo das a Prapor') : TX('si te lo quedas')}</span> ` : ''}${esc(s.t)}</li>`).join('')}</ol>
        <div class="muted small">Resumen del capítulo «The Ticket» de la wiki. Las decisiones son definitivas. Marca tu avance en 📖 Historia.</div></details>`);
    }
    return TX`<article class="goal-card" data-goal="${esc(g.key)}">
      <div class="gc-head"><span class="gc-icon">${g.icon}</span>
        <div class="gc-tt"><div class="gc-title">${esc(g.title)}</div><div class="muted small">${esc(g.sub)}</div></div>
        <div class="gc-prog" title="Misiones del camino terminadas">${g.total ? TX`<div class="gc-bar"><i style="width:${pct}%"></i></div><span>${g.done}/${g.total} misiones</span>` : TX('<span>no pide misiones normales</span>')}</div>
        <button class="btn small" data-goal-rm="${esc(g.key)}" title="Quitar este objetivo">✕</button></div>
      ${parts.join('')}
    </article>`;
  }

  function renderGoals() {
    computeGoals();
    const open = !$('#goal-panel').classList.contains('hidden');
    $('#goal-toggle').classList.toggle('active', open);
    $('#goal-toggle').textContent = goalComps.length ? TX`🎯 Objetivos (${goalComps.length})` : TX('🎯 Objetivo');
    if (open) {
      const q = $('#goal-input').value;
      const chosen = new Set(TT.goals.list());
      const res = TT.goals.search(q);
      $('#goal-results').innerHTML = (q.trim() ? '' : TX('<div class="muted small">Sugerencias (o escribe, por ejemplo: «Jaeger», «M4A1», «Granja de Bitcoins», el nombre de una misión…):</div>'))
        + (res.length ? res.map((r) => `<div class="qa-row">${r.item && itemIcon(r.item) ? `<img src="${esc(itemIcon(r.item))}" alt="" loading="lazy">` : `<span class="gr-icon">${r.icon}</span>`}
          <span class="qa-name">${esc(r.title)}</span><span class="muted small gr-sub">${esc(r.kind)} · ${esc(r.sub)}</span>
          ${chosen.has(r.key) ? TX('<span class="pill completed">Elegido</span>') : TX`<button class="btn small primary" data-goal-add="${esc(r.key)}">Elegir</button>`}</div>`).join('')
          : TX('<div class="muted small pad-s">Nada con ese nombre.</div>'));
      $('#goal-list').innerHTML = goalComps.map(goalCardHtml).join('');
    }
    const bar = $('#goal-bar');
    const showBar = !open && goalComps.length && TT.settings.questKind !== 'story';
    bar.classList.toggle('hidden', !showBar);
    if (showBar) {
      const now = [];
      for (const g of goalComps) for (const p of g.now) if (!now.some((x) => x.id === p.id)) now.push(p);
      now.sort((a, b) => (TT.progress.tasks[b.id] === 'active') - (TT.progress.tasks[a.id] === 'active') || b.unblocks - a.unblocks);
      bar.innerHTML = TX`${goalComps.map((g) => `<button class="gb-goal" data-goal-open="1" title="${esc(g.sub)}">${g.icon} ${esc(g.title)} <b>${g.done}/${g.total}</b></button>`).join('')}
        ${now.length ? TX`<span class="muted small">Haz primero:</span>${now.slice(0, 4).map((p) => `<a class="gb-q" data-goto="${p.id}">${esc(TT.D.tasks[p.id].name)}</a>`).join('')}` : ''}
        <button class="btn small" data-goal-open="1">Ver detalle</button>`;
    }
  }

  function bindGoals() {
    const panel = $('#goal-panel');
    const toggle = (show) => {
      panel.classList.toggle('hidden', !show);
      renderGoals();
      if (show) $('#goal-input').focus();
    };
    $('#goal-toggle').addEventListener('click', () => toggle(panel.classList.contains('hidden')));
    $('#goal-close').addEventListener('click', () => toggle(false));
    $('#goal-input').addEventListener('input', renderGoals);
    $('#goal-input').addEventListener('keydown', (e) => { if (e.key === 'Escape') toggle(false); });
    const onClick = (e) => {
      const add = e.target.closest('[data-goal-add]');
      if (add) {
        TT.goals.add(add.dataset.goalAdd);
        $('#goal-input').value = '';
        const g = TT.goals.compute(add.dataset.goalAdd);
        toast(g ? TX`Objetivo: ${g.title}. Te marqué con 🎯 las ${g.ids.size} misiones que te faltan para llegar.` : TX('Objetivo agregado.'));
        return renderQuests();
      }
      const rm = e.target.closest('[data-goal-rm]');
      if (rm) { TT.goals.remove(rm.dataset.goalRm); return renderQuests(); }
      const cs = e.target.closest('[data-case]');
      if (cs) { TT.goals.setChoice(cs.dataset.case); return renderQuests(); }
      if (e.target.closest('[data-goal-open]')) return toggle(true);
      if (e.target.closest('[data-goal-filter]')) {
        Object.assign(TT.settings.questFilters, { goal: true, status: 'all', ll: 'all', trader: 'all' });
        TT.saveSettings();
        toggle(false);
        renderTraders(); renderMapFilter(); return renderQuests();
      }
      if (e.target.closest('[data-story-open]')) {
        TT.settings.questKind = 'story';
        TT.saveSettings();
        toggle(false);
        return renderQuests();
      }
      const go = e.target.closest('[data-goto]');
      if (go) { e.preventDefault(); gotoTask(go.dataset.goto); }
    };
    panel.addEventListener('click', onClick);
    $('#goal-bar').addEventListener('click', onClick);
  }

  function renderQuickActivate() {
    if ($('#qa-panel').classList.contains('hidden')) return;
    const list = quickMatches($('#qa-input').value);
    $('#qa-results').innerHTML = !$('#qa-input').value.trim() ? ''
      : list.length ? list.map((t, i) => {
        const st = L.taskStatus(t);
        const tr = traderOf(t);
        const btn = st === 'active'
          ? TX`<button class="btn small" data-qa="" data-task="${t.id}" title="Quitar de activas">Quitar</button>`
          : TX`<button class="btn small primary" data-qa="active" data-task="${t.id}">Marcar activa</button>`;
        return TX`<div class="qa-row ${i === 0 ? 'first' : ''}"><img src="${esc(tr.image)}" alt="" loading="lazy">
          <span class="qa-name">${esc(t.name)}</span><span class="muted small">${esc(tr.name)} · Nv ${t.minLevel || 1}</span>
          <span class="pill ${st}">${L.STATUS_LABEL[st]}</span>${btn}</div>`;
      }).join('')
      : TX('<div class="muted small pad-s">Ninguna misión con ese nombre.</div>');
    const active = Object.values(TT.D.tasks).filter((t) => TT.progress.tasks[t.id] === 'active').sort((a, b) => a.name.localeCompare(b.name));
    $('#qa-active').innerHTML = active.length
      ? TX`<span class="muted small">Activas ahora (${active.length}):</span>${active.map((t) => TX`<span class="qa-chip">${esc(t.name)}<button data-qa="" data-task="${t.id}" title="Quitar de activas">✕</button></span>`).join('')}`
      : TX('<span class="muted small">Todavía no tienes misiones activas marcadas.</span>');
  }

  function quickSet(taskId, status) {
    const cascaded = L.setTaskStatus(taskId, status || null);
    if (status) toast(cascaded ? TX`«${TT.D.tasks[taskId].name}» activa. También marqué ${cascaded} misiones previas como completadas.` : TX`«${TT.D.tasks[taskId].name}» activa.`);
    afterProgressChange();
    const input = $('#qa-input');
    input.focus();
    input.select();
  }

  function bindQuickActivate() {
    const panel = $('#qa-panel');
    $('#qa-toggle').addEventListener('click', () => {
      panel.classList.toggle('hidden');
      $('#qa-toggle').classList.toggle('active', !panel.classList.contains('hidden'));
      renderQuickActivate();
      if (!panel.classList.contains('hidden')) $('#qa-input').focus();
    });
    $('#qa-close').addEventListener('click', () => { panel.classList.add('hidden'); $('#qa-toggle').classList.remove('active'); });
    $('#qa-input').addEventListener('input', renderQuickActivate);
    $('#qa-input').addEventListener('keydown', (e) => {
      if (e.key === 'Escape') return $('#qa-close').click();
      if (e.key !== 'Enter') return;
      const first = quickMatches(e.target.value)[0];
      if (first && L.taskStatus(first) !== 'active') quickSet(first.id, 'active');
    });
    panel.addEventListener('click', (e) => {
      const b = e.target.closest('[data-qa]');
      if (b) quickSet(b.dataset.task, b.dataset.qa);
    });
  }

  // ---------- Mapa ----------
  function configName(c) {
    const m = Object.values(TT.D.maps).find((x) => x.normalizedName === c.key);
    return m ? m.name : c.key;
  }

  // Grupos de la leyenda. Cada entrada se activa/desactiva con un clic; "Contenedores" se arma según el mapa.
  const LEGEND = [
    { id: 'quests', title: TX('Misiones'), keys: ['q_visit', 'q_mark', 'q_plant', 'q_item', 'q_kill', 'q_other'] },
    { id: 'story', title: TX('Historia'), keys: [] },
    { id: 'hunt', title: TX('Ítems buscados'), keys: [] },
    { id: 'exits', title: TX('Salidas'), keys: ['expmc', 'exscav', 'exshared', 'extransit'] },
    { id: 'spawns', title: TX('Spawns de jugadores'), keys: ['spawnpmc', 'spawnscav'] },
    { id: 'enemies', title: TX('Enemigos'), keys: ['boss', 'cultist', 'rogue', 'raider', 'blackdiv', 'untar', 'sniper'] },
    { id: 'loot', title: TX('Botín'), keys: ['key'] },
    { id: 'containers', title: TX('Contenedores'), keys: [] },
    { id: 'mechanics', title: TX('Llaves y mecanismos'), keys: ['keyspawn', 'lock', 'switch'] },
    { id: 'other', title: TX('Peligros y otros'), keys: ['cerrada', 'minefield', 'fuego', 'stationary', 'btr'] },
    { id: 'pvp', title: TX('Zonas de PvP'), keys: ['pvp'] },
    { id: 'map', title: TX('Mapa'), keys: ['labels'] },
  ];
  const LAYER_DEFAULTS = { q_visit: true, q_mark: true, q_plant: true, q_item: true, q_kill: true, q_other: true, expmc: true, exshared: true, extransit: true, labels: true, pvp: true, story: true, keyspawn: true, cerrada: true, minefield: true };
  const GROUP_COLLAPSED_DEFAULT = { containers: true, mechanics: true, other: true, spawns: true, pvp: true };
  const layerOn = (k) => (k in TT.settings.mapLayers ? !!TT.settings.mapLayers[k] : k.startsWith('h:') || k.startsWith('st:') ? true : !!LAYER_DEFAULTS[k]);
  // Botón PMC / Scav: prende de una vez las salidas que sirven para cada uno. Si el jugador las combinó a mano en la leyenda, no se marca ninguno.
  const BANDOS = { pmc: { expmc: true, exscav: false, exshared: true, extransit: true }, scav: { expmc: false, exscav: true, exshared: true, extransit: false } };
  const pintarBando = () => {
    for (const b of $$('#m-bando [data-bando]')) {
      const si = Object.entries(BANDOS[b.dataset.bando]).every(([k, v]) => layerOn(k) === v);
      b.classList.toggle('active', si); b.setAttribute('aria-pressed', si);
    }
  };
  // Ítems buscados: los elige el jugador (con color y símbolo) y valen para todos los mapas.
  const huntList = () => (TT.settings.huntItems = TT.settings.huntItems || []);
  const huntKeys = () => huntList().map((h) => 'h:' + h.id);
  const huntOnlyLikely = () => TT.settings.huntOnlyLikely !== false;
  const HUNT_TIER = { 1: TX('<b>Probabilidad alta</b>'), 2: TX('Probabilidad media'), 3: TX('Probabilidad baja') };
  const registerHunts = () => { for (const h of huntList()) TT.icons.registerHunt(h.id, itemName(h.id), h.color, h.glyph); };
  let lastContainerKeys = [];
  // Entradas de un grupo de la leyenda: los contenedores dependen del mapa.
  const groupKeys = (g, containerKeys) => (g.id === 'containers' ? containerKeys : g.id === 'hunt' ? huntKeys() : g.id === 'story' ? storyKeys() : g.keys);
  const hiddenTasks = () => (TT.settings.hiddenTasks = TT.settings.hiddenTasks || []);
  const foldedMapTasks = () => (TT.settings.foldedMapTasks = TT.settings.foldedMapTasks || []);
  const hasActiveTasks = () => Object.values(TT.progress.tasks).includes('active');
  // Si eligió "solo activas" pero no tiene ninguna marcada, mostramos todas las disponibles.
  // Misión abierta con su botón de mapa sin estar activa (o con el objetivo hecho): se muestra solo ella,
  // sin tocar los filtros, y se va al cambiar de mapa o de pestaña.
  let mapPeek = null;
  const effectiveOnlyActive = () => !!TT.settings.mapOnlyActive && hasActiveTasks();

  // Cada lugar de spawn trae varios puntos a pocos metros (uno por jugador del grupo): se dibujan
  // como uno solo, en el centro, para que no queden íconos apilados.
  function groupSpawns(spawns) {
    const groups = [];
    for (const sp of spawns) {
      const g = groups.find((x) => x.side === sp.side && Math.hypot(x.pos[0] - sp.pos[0], x.pos[2] - sp.pos[2]) < 15 && Math.abs(x.pos[1] - sp.pos[1]) < 4);
      if (!g) { groups.push({ side: sp.side, pos: sp.pos.slice(), sum: sp.pos.slice(), n: 1 }); continue; }
      g.n++;
      g.sum = g.sum.map((v, i) => v + sp.pos[i]);
      g.pos = g.sum.map((v) => Math.round((v / g.n) * 100) / 100);
    }
    return groups;
  }

  // Un ícono en el lugar más central; al pasar el mouse o tocarlo, el mapa muestra todos los lugares
  // posibles (cada uno con su ventana) y difumina lo demás.
  function groupMarker(t, tr, o, pts, done) {
    const cx = pts.reduce((a, pt) => a + pt.p[0], 0) / pts.length;
    const cz = pts.reduce((a, pt) => a + pt.p[2], 0) / pts.length;
    const dist = (pt) => Math.hypot(pt.p[0] - cx, pt.p[2] - cz);
    const center = pts.reduce((a, b) => (dist(b) < dist(a) ? b : a));
    return {
      kind: center.kind, p: center.p, done, objectiveId: o.id,
      tooltip: TX`<b>${esc(t.name)}</b><br>${esc(objDesc(o))}<br><span class="muted">Aparece en uno de ${pts.length} lugares posibles</span>`,
      group: pts.map((pt, i) => ({ p: pt.p, popup: (floor) => popupFor(t, tr, o, floor, { i: i + 1, n: pts.length, loc: true, key: pt.p.join(',') }) })),
    };
  }

  // Punto (x, z) dentro de un polígono de la zona [[x, z], …].
  function insidePoly(p, poly) {
    if (!poly || poly.length < 3) return false;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, zi] = poly[i], [xj, zj] = poly[j];
      if ((zi > p[2]) !== (zj > p[2]) && p[0] < ((xj - xi) * (p[2] - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  }

  // Los objetivos de una misma misión que están en el mismo lugar (a menos de 15 m y en el mismo piso,
  // o dentro de la zona amarilla de otro) van en un solo ícono: así no parecen misiones distintas. Al
  // pasar el mouse se despliegan todos sus puntos, cada uno con su ventana.
  function mergeTaskMarks(units) {
    if (units.length < 2) return units;
    const pts = (u) => (u.group ? u.group.map((g) => g.p) : [u.p]);
    const near = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]) < 15 && Math.abs((a[1] || 0) - (b[1] || 0)) < 3.5;
    const touch = (a, b) => pts(a).some((p) => pts(b).some((q) => near(p, q)))
      || pts(a).some((p) => insidePoly(p, b.outline)) || pts(b).some((p) => insidePoly(p, a.outline));
    const parent = units.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < units.length; i++) for (let j = i + 1; j < units.length; j++) if (touch(units[i], units[j])) parent[find(i)] = find(j);
    const clusters = {};
    units.forEach((u, i) => (clusters[find(i)] = clusters[find(i)] || []).push(u));
    return Object.values(clusters).map((c) => {
      if (c.length === 1) return c[0];
      const main = c.find((u) => u.outline && u.outline.length > 2) || c.find((u) => u.group) || c[0];
      const group = c.flatMap((u) => (u.group
        ? u.group.map((g) => Object.assign({ kind: u.kind, done: u.done, objectiveId: u.objectiveId }, g))
        : [{ p: u.p, kind: u.kind, done: u.done, outline: u.outline, popup: u.popup, objectiveId: u.objectiveId }]));
      return { kind: main.kind, p: main.p, done: c.every((u) => u.done), objectiveId: main.objectiveId, objectiveIds: [...new Set(c.map((u) => u.objectiveId))], group };
    });
  }

  // Todo lo que podría dibujarse en el mapa, agrupado por tipo de ícono.
  function mapContent(cfg) {
    const ids = L.mapIdsForConfig(cfg);
    const s = TT.settings;
    const onlyActive = effectiveOnlyActive();
    const byKind = {};
    for (const g of LEGEND) for (const k of g.keys) byKind[k] = [];
    const sideTasks = [];
    // El cuadro "Filtrar…" solo acorta la lista de misiones: ni la Historia ni "Qué llevar" dependen de él.
    const packTasks = [];
    const q = ($('#m-search').value || '').trim().toLowerCase();
    for (const t of Object.values(TT.D.tasks)) {
      const working = L.isWorkingTask(t, onlyActive);
      const peek = t.id === mapPeek;
      if (!working && !peek) continue;
      if (!(peek || s.mapShowDone ? taskTouchesMap : leftOnMap)(t, ids)) continue;
      if (!peek && s.mapTrader && s.mapTrader !== 'all' && t.trader !== s.mapTrader) continue;
      const showDone = s.mapShowDone || peek;
      const tr = traderOf(t);
      const hidden = hiddenTasks().includes(t.id);
      const side = { task: t, objs: [], hidden, done: 0, total: 0 };
      const taskMarks = [];
      for (const o of t.objectives) {
        const done = L.objectiveDone(o.id);
        side.total++;
        if (done) side.done++;
        const points = [];
        for (const z of o.zones || []) if (ids.includes(z.map) && z.pos) {
          if (z.top - z.bottom >= 10) TT.planos.fondo.set(z.pos, z.bottom); // zona de varios pisos: cuenta su piso más bajo
          points.push({ p: z.pos, outline: z.outline, kind: TT.icons.questKind(o, false) });
        }
        for (const l of o.locs || []) if (ids.includes(l.map)) for (const p of l.positions) points.push({ p, kind: TT.icons.questKind(o, true) });
        for (const u of userPoints(o.id)) if (ids.includes(u.map)) points.push({ p: u.pos, kind: TT.icons.questKind(o, false) });
        // Misma zona repetida para varios mapas (p. ej. Ground Zero 21+): quitar duplicados.
        const seen = new Set();
        const uniq = points.filter((pt) => { const k = pt.p.join(','); if (seen.has(k)) return false; seen.add(k); return true; });
        let kind = null;
        // Objeto que aparece en uno de varios lugares: un solo ícono que despliega los lugares.
        if (uniq.length > 1 && !(o.zones && o.zones.length)) {
          kind = uniq[0].kind;
          if (!((done && !showDone) || hidden)) taskMarks.push(groupMarker(t, tr, o, uniq, done));
        } else uniq.forEach((pt, i) => {
          kind = pt.kind;
          if ((done && !showDone) || hidden) return;
          const spot = uniq.length > 1 ? { i: i + 1, n: uniq.length, loc: false, key: pt.p.join(',') } : null;
          const tip = `<b>${esc(t.name)}</b><br>${esc(objDesc(o))}`;
          const at = { cfg, map: cfg.key, p: pt.p };
          taskMarks.push({
            kind: pt.kind, p: pt.p, outline: pt.outline, done, objectiveId: o.id,
            tooltip: tip,
            tooltipAsync: t.wiki ? () => spotRef(t, o, spot, at).then((im) => (im ? refTipHtml(t, o, im) : tip)) : null,
            popup: (floor) => popupFor(t, tr, o, floor, spot, at),
          });
        });
        if (!done || s.mapShowDone) side.objs.push({ o, kind, done });
      }
      for (const mk of mergeTaskMarks(taskMarks)) {
        // Varios objetivos en un solo ícono: su nombre para la lista del panel Ruta.
        if (mk.objectiveIds) for (const g of mk.group) { const o = t.objectives.find((x) => x.id === g.objectiveId); g.que = o ? objDesc(o) : ''; }
        if (mk.objectiveIds) mk.ruta = [t.name, t.objectives.filter((o) => mk.objectiveIds.includes(o.id) && !L.objectiveDone(o.id)).map(objDesc).join(' · ')];
        byKind[mk.kind].push(mk);
      }
      if (working && (side.done < side.total || s.mapShowDone)) {
        packTasks.push(side);
        if (!q || t.name.toLowerCase().includes(q) || tr.name.toLowerCase().includes(q)) sideTasks.push(side);
      }
    }
    const m = Object.values(TT.D.maps).find((x) => x.normalizedName === cfg.key);
    const containerKeys = [];
    if (m) {
      const factionLabel = { pmc: 'PMC', scav: 'Scav', shared: TX('PMC y Scav') };
      const exPhotos = (TT.salidas || {})[cfg.key] || {};
      for (const ex of m.extracts) {
        const key = 'ex' + (factionLabel[ex.faction] ? ex.faction : 'shared');
        const title = TX`Salida ${factionLabel[ex.faction] || ''}`;
        const lever = (TT.palancas.exits[cfg.key] || {})[ex.key];
        byKind[key].push({ kind: key, p: ex.pos, tooltip: `<b>${title}</b><br>${esc(ex.name)}`, popup: () => exitPopup(title, ex.name, exPhotos[ex.key], ex.faction === 'scav', lever, ex.nota), onClick: lever && (() => showLever(ex, lever, exPhotos[ex.key])) });
      }
      for (const tr of m.transits) byKind.extransit.push({ kind: 'extransit', p: tr.pos, tooltip: TX`<b>Tránsito</b><br>${esc(tr.name)}`, popup: () => exitPopup(TX('Tránsito'), tr.name, exPhotos[tr.key]) });
      for (const sp of groupSpawns(m.spawns || [])) {
        byKind['spawn' + sp.side].push({ kind: 'spawn' + sp.side, p: sp.pos, tooltip: TX`Spawn de ${sp.side === 'pmc' ? 'PMC' : 'Scav'}${sp.n > 1 ? TX` · ${sp.n} puntos juntos` : ''}` });
      }
      for (const n of m.npcs || []) {
        for (const l of n.locs) {
          for (const p of l.positions) {
            byKind[n.cat].push({ kind: n.cat, p, tooltip: TX`<b>${esc(n.name)}</b> · ${Math.round(n.chance * 100)}% de aparecer<br>Zona ${esc(l.name)}${n.locs.length > 1 ? ` (${Math.round(l.chance * 100)}%)` : ''}` });
          }
        }
      }
      for (const lt of m.loot || []) {
        if (lt.kind === 'key') byKind.key.push({ kind: 'key', p: lt.pos, tooltip: esc(itemName(lt.item)), popup: (floor) => lootPopup(lt.item, floor, TX('Punto de aparición posible (no siempre está).')) });
      }
      for (const c of m.containers || []) {
        const k = 'c:' + c.type;
        if (!byKind[k]) { byKind[k] = []; containerKeys.push(k); TT.icons.registerContainer(c.type, c.name); }
        byKind[k].push({ kind: k, p: c.pos, tooltip: esc(c.name) });
      }
      for (const lk of m.locks || []) {
        const card = keycardColor(lk.key);
        byKind.lock.push({ kind: card ? 'lockcard:' + card : 'lock', p: lk.pos, tooltip: `<b>${card ? TX('Puerta con tarjeta') : lk.type === 'door' ? TX('Puerta cerrada') : TX('Cerradura')}</b><br>${card ? TX('Tarjeta') : TX('Llave')}: ${esc(lk.keyName)}${lk.power ? TX('<br>Necesita electricidad') : ''}`, popup: (floor) => lootPopup(lk.key, floor, TX`${lk.type === 'door' ? TX('Puerta') : TX('Cerradura')} que abre esta llave.${lk.power ? TX(' Necesita electricidad.') : ''}`) });
      }
      // Dónde aparecen las llaves de las puertas de este mapa: todos sus puntos de botín suelto (tarkov.dev),
      // también los que comparte con otros ítems (esos no salen en "Llaves y tarjetas sueltas").
      const lootIdx = TT.D.lootIds || [];
      const lockKeys = new Map();
      for (const lk of m.locks || []) { const i = lootIdx.indexOf(lk.key); if (i >= 0 && !lockKeys.has(i)) lockKeys.set(i, lk); }
      if (lockKeys.size) {
        for (const pt of m.loose || []) {
          for (let j = 3; j < pt.length; j++) {
            const lk = lockKeys.get(pt[j]);
            if (!lk) continue;
            const extra = KEY_SPAWN_NOTES[lk.key] ? ' ' + KEY_SPAWN_NOTES[lk.key] : '';
            byKind.keyspawn.push({ kind: 'keyspawn', p: [pt[0], pt[1], pt[2]], tooltip: TX`<b>${esc(lk.keyName)}</b><br>Puede aparecer aquí${extra ? '<br>' + esc(extra.trim()) : ''}`,
              popup: (floor) => lootPopup(lk.key, floor, TX`Punto donde puede aparecer esta llave. Abre una puerta de este mapa (candado amarillo).${extra}`) });
          }
        }
      }
      for (const sw of m.switches || []) byKind.switch.push({ kind: 'switch', p: sw.pos, tooltip: esc((!TX.en && TT.palancas.es[sw.name]) || sw.name) });
      for (const hz of m.hazards || []) {
        const k = hz.type === 'sniper' ? 'sniper' : hz.type === 'minefield' ? 'minefield' : 'fuego';
        byKind[k].push({ kind: k, p: hz.pos, outline: hz.outline, tooltip: k === 'sniper' ? TX('Zona de francotirador scav') : TX`Peligro: ${esc(hz.type === 'minefield' ? TX('campo minado') : hz.name)}` });
      }
      for (const p of m.cerradas || []) byKind.cerrada.push({ kind: 'cerrada', p, tooltip: TX('<b>Zona cerrada por la UNTAR</b><br>Si te metes, los soldados pasan a ser hostiles y puede caer mortero.') });
      for (const w of m.stationary || []) byKind.stationary.push({ kind: 'stationary', p: w.pos, tooltip: esc(w.name) });
      for (const b of m.btr || []) byKind.btr.push({ kind: 'btr', p: b.pos, tooltip: TX`<b>Parada del BTR</b>${b.name && !b.name.includes('/') ? '<br>' + esc(b.name) : ''}` });
    }
    // Historia (js/storyspots.js): ítems y lugares de cada capítulo, ubicados a mano desde los mapas y
    // fotos de la wiki. Un interruptor por capítulo (su color); libro = ítem, pin = lugar.
    registerStoryKinds();
    for (const sp of ((TT.storySpots || {}).spots || {})[cfg.key] || []) {
      const key = storyKey(sp.chapter);
      const done = storySpotDone(sp);
      if (done && !s.mapShowDone) continue;
      if (storySpotOffRoute(sp) || !storySpotNow(sp)) continue;
      (byKind[key] = byKind[key] || []).push({ kind: `${key}/${sp.kind === 'place' ? 'place' : 'item'}`, p: sp.pos, done,
        tooltip: storySpotTip(sp), popup: () => storySpotPopup(sp) });
    }
    // Ítems buscados: todos los puntos de botín suelto (tarkov.dev) donde puede salir cada uno.
    // Cuantos menos ítems compiten por el punto, más probable es encontrarlo ahí.
    registerHunts();
    for (const k of huntKeys()) byKind[k] = [];
    const looseHere = new Set();
    if (m && m.loose && huntList().length) {
      const lootIds = TT.D.lootIds || [];
      const want = new Map();
      for (const h of huntList()) { const i = lootIds.indexOf(h.id); if (i >= 0) want.set(i, h); }
      for (const pt of m.loose) {
        const n = pt.length - 3;
        for (let j = 3; j < pt.length; j++) {
          const h = want.get(pt[j]);
          if (!h) continue;
          const k = 'h:' + h.id;
          // Probabilidad según cuántos ítems compiten por el punto: alta (≤3), media (≤10), baja (>10).
          const tier = n <= 3 ? 1 : n <= 10 ? 2 : 3;
          looseHere.add(h.id);
          if (tier === 3 && huntOnlyLikely()) continue;
          const odds = n === 1 ? TX('Punto fijo: aquí solo puede salir este ítem') : TX`Puede salir 1 de ${n} ítems distintos`;
          byKind[k].push({ kind: `${k}~${tier}`, p: [pt[0], pt[1], pt[2]], tooltip: `<b>${esc(itemName(h.id))}</b><br>${HUNT_TIER[tier]} · ${esc(odds)}`,
            popup: (floor) => lootPopup(h.id, floor, TX`${HUNT_TIER[tier].replace(/<[^>]+>/g, '')}. ${odds}. Botín suelto: no siempre está. Datos: tarkov.dev.`) });
        }
      }
    }
    // Contenedores donde sale según la wiki (los eligió el jugador al agregar el ítem).
    if (m && huntList().length) {
      for (const h of huntList()) {
        if (!h.conts || !h.conts.length) continue;
        const k = 'h:' + h.id;
        // Contenedores: la wiki no da probabilidades. Si el ítem también sale suelto en este mapa, los
        // contenedores cuentan como probabilidad baja; si no, son lo único que hay y van como media.
        const tier = looseHere.has(h.id) ? 3 : 2;
        if (tier === 3 && huntOnlyLikely()) continue;
        for (const c of m.containers || []) {
          if (!h.conts.includes(c.type)) continue;
          byKind[k].push({ kind: `${k}~${tier}`, p: c.pos, tooltip: TX`<b>${esc(itemName(h.id))}</b><br>${HUNT_TIER[tier]} · Dentro de: ${esc(c.name)}`,
            popup: (floor) => lootPopup(h.id, floor, TX`Dentro de: ${c.name}. Según la wiki puede salir en este tipo de contenedor; no siempre está.`) });
        }
      }
    }
    containerKeys.sort((a, b) => TT.icons.info(a).label.localeCompare(TT.icons.info(b).label));
    byKind.labels = (cfg.labels || []).map(() => ({}));
    byKind.pvp = TT.pvp.activas(cfg.key).map(() => ({}));
    sideTasks.sort((a, b) => (L.taskStatus(b.task) === 'active') - (L.taskStatus(a.task) === 'active') || traderOf(a.task).order - traderOf(b.task).order);
    return { byKind, sideTasks, packTasks, containerKeys, missingNpcs: m ? (m.npcs || []).filter((n) => n.missing && n.missing.length) : [] };
  }

  // Texto al pasar el mouse: corto aunque el punto junte varios pasos (el detalle va en la ficha al hacer clic).
  function storySpotTip(sp) {
    const capEs = (TT.capituloEs || {})[sp.chapter] || sp.chapter;
    const steps = sp.steps || [sp.step];
    if (steps.length < 2) return `<b>${esc(sp.name)}</b><br>${esc(capEs)} · ${esc(sp.where)}`;
    return TX`<b>${steps.length} pasos aquí</b><br>${esc(capEs)} · ${esc(String(sp.where || '').split(' | ')[0])}<br><span class="muted">Clic para ver la lista.</span>`;
  }
  // Objeto de la Historia: misma ficha con foto que las salidas, más dónde está y qué hacer con él.
  function storySpotPopup(sp) {
    const steps = sp.steps || [sp.step];
    // Varios pasos en el mismo punto: lista numerada (paso → dónde), en vez de todo en un solo párrafo.
    const wheres = String(sp.where || '').split(' | ');
    const multi = steps.length > 1 && wheres.length === steps.length;
    const capEs = (TT.capituloEs || {})[sp.chapter] || sp.chapter;
    const title = multi ? TX`${capEs} · ${steps.length} pasos en este lugar` : `${capEs} · ${steps.map(stT).join(' · ')}`;
    const corto = wheres[0].split(/[:.]/)[0];
    const name = multi ? (corto.length <= 70 ? corto : TX`${steps.length} pasos aquí`) : sp.name;
    const el = exitPopup(title, name, { img: sp.img || [], page: sp.page, anchor: sp.anchor, wiki: capEs });
    const info = document.createElement('div');
    const approx = sp.conf === 'baja' ? TX('≈ Ubicación aproximada (sacada del texto de la wiki, sin mapa marcado).') : TX('≈ Ubicación aproximada: guíate por la foto.');
    // Casilla "Paso hecho", como en las misiones secundarias: marca el paso (y los anteriores de su ruta).
    const ch = storyChapterOf(sp.chapter);
    const keys = ch ? storySpotKeys(ch, sp) : [];
    const lista = multi
      ? `<ol class="pp-steps">${steps.map((st, i) => `<li class="${storyStepDone(sp.chapter, st) ? 'done' : ''}"><b>${esc(stT(st))}</b><span>${esc(wheres[i])}</span></li>`).join('')}</ol>`
      : `<div class="pp-obj"><span>${esc(sp.where)}</span></div>`;
    info.innerHTML = `${lista}<div class="pp-floor">${approx}${sp.note ? ' ' + esc(sp.note) : ''}</div>
      ${keys.length ? TX`<label class="chk"><input type="checkbox" data-story-spot ${storySpotDone(sp) ? 'checked' : ''}> Paso hecho${keys.length > 1 ? TX` (${keys.length} pasos)` : ''}</label>`
        : TX('<div class="muted small">Este punto no corresponde a un paso que se marque en 📖 Historia.</div>')}`;
    el.insertBefore(info, el.lastElementChild);
    const box = info.querySelector('[data-story-spot]');
    if (box) box.addEventListener('change', () => {
      let extra = 0;
      for (const k of keys) extra += setStoryStep(ch, k, box.checked);
      TT.saveProgress();
      if (box.checked) toast(TX`Marcado como hecho${extra ? TX` (y ${extra} paso${extra > 1 ? 's' : ''} anterior${extra > 1 ? 'es' : ''})` : ''}.`);
      refreshMapMarkers();
    });
    return el;
  }
  // Pasos de 📖 Historia que corresponden a una marca del mapa (por el texto del paso; si se repite en
  // varias rutas, el de la ruta que sigue el jugador).
  function storySpotKeys(ch, sp) {
    const wants = new Set((sp.steps || [sp.step]).map(stepKey));
    const found = new Map();
    const walk = (list, route) => {
      for (const o of list) {
        if (o.label) { walk(o.sub, o); continue; }
        const k = stepKey(o.text);
        if (wants.has(k) && (!found.has(k) || (routeHidden(ch, found.get(k).route) && !routeHidden(ch, route)))) found.set(k, { key: o.key, route });
        walk(o.sub, route);
      }
    };
    walk(ch.objectives, null);
    return [...found.values()].map((x) => x.key);
  }

  // Capítulos de Historia en el mapa: una capa por capítulo, con su color.
  const storyKey = (chapter) => 'st:' + fold(chapter).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const storyKeys = () => Object.keys((TT.storySpots || {}).chapters || {}).map(storyKey);
  function registerStoryKinds() {
    for (const [name, c] of Object.entries((TT.storySpots || {}).chapters || {})) TT.icons.registerStory(storyKey(name), name, c.color);
  }
  // ¿El jugador marcó ese paso como hecho en 📖 Historia? Compara el título del paso con los objetivos del capítulo.
  function storyStepDone(chapter, step) {
    if (!storyChapters) { loadStoryForMap(); return false; }
    const ch = storyChapters.find((c) => fold(c.title).replace(/\s*\(story chapter\)/, '') === fold(chapter).replace(/\s*\(story chapter\)/, ''));
    if (!ch) return false;
    const want = fold(step).replace(/^\(?optional\)?\s*/, '').replace(/[^a-z0-9]+/g, ' ').trim();
    let hit = false;
    const walk = (list) => {
      for (const o of list) {
        const t = fold(o.text).replace(/^\(?optional\)?\s*/, '').replace(/[^a-z0-9]+/g, ' ').trim();
        if (t === want && storyDone(ch.title, o.key) && !(pendingOptional(ch, o) && chapterActive(ch))) hit = true;
        walk(o.sub);
      }
    };
    walk(ch.objectives);
    return hit;
  }
  // Un paso hecho que todavía tiene un opcional pendiente debajo (p. ej. el amuleto de Strelets en el
  // puesto Ryabina) sigue abierto mientras el capítulo esté en curso: el juego lo sigue pidiendo.
  const chapterActive = (ch) => {
    let open = false;
    const walk = (l) => { for (const o of l) { if (!o.label && !o.optional && !storyDone(ch.title, o.key)) open = true; walk(o.sub); } };
    walk(ch.objectives);
    return open;
  };
  const pendingOptional = (ch, o) => (o.sub || []).some((s) => (s.optional && !storyDone(ch.title, s.key)) || pendingOptional(ch, s));
  // Una marca puede juntar varios pasos del mismo cuarto: está hecha cuando todos lo están.
  const storySpotDone = (sp) => (sp.steps || [sp.step]).every((st) => storyStepDone(sp.chapter, st));

  // Rutas de un capítulo (The Ticket, Boreas…): si el jugador ya marcó pasos en una ruta condicional
  // ("If you accept…"), las rutas alternativas que no empiezan igual quedan fuera del mapa
  // (p. ej. las carpetas de pruebas de "If you refuse…" cuando aceptó la oferta de Kerman).
  const stepKey = (s) => fold(s).replace(/^\(?optional\)?\s*/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  function storyChapterOf(chapter) {
    if (!storyChapters) return null;
    const k = fold(chapter).replace(/\s*\(story chapter\)/, '');
    return storyChapters.find((c) => fold(c.title).replace(/\s*\(story chapter\)/, '') === k) || null;
  }
  function routeHasDone(ch, route) {
    let hit = false;
    const walk = (list) => { for (const o of list) { if (!o.label && storyDone(ch.title, o.key)) hit = true; walk(o.sub); } };
    walk(route.sub);
    return hit;
  }
  function routeHidden(ch, route) {
    if (!route || !route.cond || routeHasDone(ch, route)) return false;
    const active = ch.objectives.filter((o) => o.label && o.cond && routeHasDone(ch, o));
    if (!active.length) return false;
    const mine = fold(route.text);
    return !active.some((a) => mine.startsWith(fold(a.text).split(' — ')[0]) || fold(a.text).startsWith(mine.split(' — ')[0]));
  }
  // La marca se oculta si todos sus pasos están solo en rutas que el jugador no tomó.
  function storySpotOffRoute(sp) {
    const ch = storyChapterOf(sp.chapter);
    if (!ch) return false;
    const routes = [];
    const walk = (list, route) => { for (const o of list) { if (o.label) walk(o.sub, o); else { if (stepKey(o.text) && wants.has(stepKey(o.text))) routes.push(route); walk(o.sub, route); } } };
    const wants = new Set((sp.steps || [sp.step]).map(stepKey));
    walk(ch.objectives, null);
    return routes.length > 0 && routes.every((r) => routeHidden(ch, r));
  }

  // "Solo lo que toca ahora": de cada capítulo, los próximos pasos pendientes (no opcionales) en las
  // rutas que el jugador sigue, más los opcionales que cuelgan de ellos. Así el mapa muestra lo mismo
  // que el juego tiene activo y no los pasos que vienen más adelante.
  const STORY_WINDOW = 4;
  // Tramos que el juego da a la vez (varios lugares en cualquier orden): mientras el primer paso pendiente
  // esté en el tramo, se muestran todos los pendientes del tramo. [capítulo, primer paso, último paso]
  const STORY_PARALLEL = [['They Are Already Here', 'Locate the place marked with the Eye of the World on Lighthouse', 'Repair the Sordi tower']];
  function storyParallel(ch) {
    const main = ch.objectives.filter((o) => !o.label);
    const first = main.findIndex((o) => !o.optional && !storyDone(ch.title, o.key));
    for (const [title, from, to] of STORY_PARALLEL) {
      if (title !== ch.title) continue;
      const a = main.findIndex((o) => stepKey(o.text) === stepKey(from));
      const b = main.findIndex((o) => stepKey(o.text) === stepKey(to));
      if (a >= 0 && first >= a && first <= b) return b - first + 1 - main.slice(first, b + 1).filter((o) => o.optional || storyDone(ch.title, o.key)).length;
    }
    return 0;
  }
  const storyOnlyNow = () => TT.settings.storyOnlyNow !== false;
  function storyWindow(ch) {
    const sig = JSON.stringify(TT.progress.story || {}) + JSON.stringify(TT.settings.storyRouteFolds || {}) + (storyChapters ? storyChapters.length : 0);
    const cache = (storyWindow.cache = storyWindow.cache && storyWindow.cache.v === sig ? storyWindow.cache : { v: sig, m: new Map() });
    if (cache.m.has(ch.title)) return cache.m.get(ch.title);
    const keys = new Set();
    const max = storyParallel(ch) || STORY_WINDOW;
    let n = 0;
    const walk = (list, route) => {
      for (const o of list) {
        if (n >= max) return;
        if (o.label) { if (!routeHidden(ch, o)) walk(o.sub, o); continue; }
        if (!o.optional && !storyDone(ch.title, o.key)) {
          n++;
          keys.add(stepKey(o.text));
          const subs = (l) => { for (const s of l) { keys.add(stepKey(s.text)); subs(s.sub); } };
          subs(o.sub);
          continue;
        }
        walk(o.sub, route);
      }
    };
    walk(ch.objectives, null);
    // Opcionales que quedaron pendientes en pasos ya hechos: también tocan ahora (el juego los sigue mostrando).
    if (chapterActive(ch)) {
      const opt = (list) => {
        for (const o of list) {
          if (o.label) { if (!routeHidden(ch, o)) opt(o.sub); continue; }
          if (storyDone(ch.title, o.key) && pendingOptional(ch, o)) keys.add(stepKey(o.text));
          opt(o.sub);
        }
      };
      opt(ch.objectives);
    }
    cache.m.set(ch.title, keys);
    return keys;
  }
  function storySpotNow(sp) {
    if (!storyOnlyNow()) return true;
    const ch = storyChapterOf(sp.chapter);
    if (!ch) return true;
    // Capítulo sin ningún paso marcado: el jugador no lo ha empezado (o no lo lleva en Traktov).
    if (!Object.keys((TT.progress.story || {})[ch.title] || {}).length) return false;
    const win = storyWindow(ch);
    return (sp.steps || [sp.step]).some((st) => win.has(stepKey(st)));
  }
  // Carga la Historia (de la caché) una vez, para saber qué pasos están hechos, y redibuja el mapa.
  function loadStoryForMap() {
    if (storyLoading || loadStoryForMap.tried) return;
    loadStoryForMap.tried = true;
    storyLoading = true;
    TT.story.load({}).then((chs) => { storyChapters = chs; }).catch(() => {}).finally(() => {
      storyLoading = false;
      if (currentView === 'map' && storyChapters) refreshMapMarkers();
      if (TT.settings.questKind === 'story') renderStory(); // se abrió Historia mientras el mapa la estaba cargando
    });
  }

  // Clic en una salida que hay que activar: resalta en el mapa su palanca (o palancas, en orden).
  function showLever(ex, lever, ph) {
    const imgs = (ph && ph.img) || [];
    return TT.mapview.highlight({
      id: ex.key,
      exit: { p: ex.pos, label: `<b>${esc(ex.name)}</b><br>${esc(lever.end)}` },
      steps: lever.steps.map((st) => ({ p: st.p, label: esc(st.es),
        popup: imgs[st.img] ? () => exitPopup(TX`Activa: ${ex.name}`, st.es, Object.assign({}, ph, { img: [imgs[st.img]] })) : null })),
    });
  }

  // Salidas y tránsitos: foto de referencia del punto (tablas de extracción de la wiki, js/salidas.js).
  // lever (js/palancas.js): la salida hay que activarla antes en otro lugar.
  function exitPopup(title, name, ph, scav, lever, nota) {
    const el = document.createElement('div');
    const imgs = (ph && ph.img) || [];
    el.innerHTML = `${imgs.length ? TX`<div class="img-load pp-ref-wrap pp-car"><img class="pp-ref" alt="" referrerpolicy="no-referrer" title="Clic para ampliar">
        ${imgs.length > 1 ? TX('<button class="car-btn car-prev" title="Foto anterior">‹</button><button class="car-btn car-next" title="Foto siguiente">›</button><div class="pp-ref-note"></div>') : ''}</div>` : ''}
      <div class="pp-task">${esc(name)}</div><div class="pp-trader">${esc(title)}</div>
      ${nota ? `<div class="pp-nota">${esc(nota)}</div>` : ''}
      ${lever ? TX`<div class="pp-lever">🔒 Hay que activarla: ${lever.steps.map((x) => esc(x.es)).join(' → ')} → ${esc(lever.end)}.<br><b>Clic en la salida para ver dónde.</b></div>` : ''}
      ${imgs.length
        ? TX`<div class="muted small">Foto: <a href="https://escapefromtarkov.fandom.com/wiki/${encodeURIComponent(ph.page)}#${encodeURIComponent(ph.anchor || 'Extractions')}" target="_blank" rel="noopener">wiki</a> (${esc(ph.wiki)})</div>`
        : TX`<div class="muted small">La wiki no tiene foto de esta salida${scav ? TX(' (pasa con varias salidas solo de scav)') : ''}.</div>`}`;
    if (!imgs.length) return el;
    let i = 0;
    const img = el.querySelector('.pp-ref');
    const note = el.querySelector('.pp-ref-note');
    const show = () => { img.src = imgs[i]; if (note) note.textContent = TX`Foto ${i + 1} de ${imgs.length}`; };
    el.querySelector('.pp-car').addEventListener('click', (e) => {
      if (e.target.closest('.car-prev')) { i = (i - 1 + imgs.length) % imgs.length; show(); }
      else if (e.target.closest('.car-next')) { i = (i + 1) % imgs.length; show(); }
      else if (e.target === img) {
        $('#modal-body').innerHTML = `<h3>${esc(name)}</h3><p class="muted small">${esc(title)}</p><img class="ref-full" src="${esc(imgs[i])}" alt="" referrerpolicy="no-referrer">`;
        $('#modal').classList.remove('hidden');
      }
    });
    show();
    return el;
  }

  // Llaves que el juego pone siempre en uno de sus puntos (wiki).
  const KEY_SPAWN_NOTES = {
    '679baace4e9ca6b3d80586b2': TX('Siempre está en la mano de uno de los científicos muertos.'),
    '679bab714e9ca6b3d80586b4': TX('Siempre está en uno de sus 6 puntos (también la puede llevar la Sombra de Tagilla).'),
  };
  function lootPopup(itemId, floor, note) {
    const el = document.createElement('div');
    el.innerHTML = `<div class="pp-head"><img class="pp-icon" src="${esc(itemIcon(itemId))}" alt=""><div><div class="pp-task">${esc(itemName(itemId))}</div>
      ${floor ? TX`<div class="pp-floor">Piso: ${esc(TX(floor))}</div>` : ''}</div></div><div class="muted small">${esc(note)}</div>`;
    return el;
  }

  // ----- Ítems buscados: elegir un ítem, su símbolo y su color -----
  // Dos fuentes: los puntos de botín suelto de tarkov.dev (dónde puede estar tirado) y la wiki
  // (en qué tipos de contenedor aparece; esos contenedores se marcan en el mapa).
  // Dónde sale cada ítem del botín suelto: índice → { pts, maps: {nombre del mapa: puntos} }.
  function lootStats() {
    if (lootStats.cache && lootStats.cache.d === TT.D) return lootStats.cache.s;
    const s = new Map();
    for (const m of Object.values(TT.D.maps)) {
      for (const pt of m.loose || []) {
        for (let j = 3; j < pt.length; j++) {
          let e = s.get(pt[j]);
          if (!e) s.set(pt[j], (e = { pts: 0, maps: {} }));
          e.pts++;
          e.maps[m.name] = (e.maps[m.name] || 0) + 1;
        }
      }
    }
    lootStats.cache = { d: TT.D, s };
    return s;
  }

  // Tipos de contenedor que hay en los mapas (normalizedName de tarkov.dev → nombre traducido).
  function containerTypeNames() {
    const t = {};
    for (const m of Object.values(TT.D.maps)) for (const c of m.containers || []) t[c.type] = c.name;
    return t;
  }

  // Nombre de contenedor de la wiki → tipo de tarkov.dev ("Sport bag" → duffle-bag, "Weapon box (6x6)" → weapon-box).
  const WIKI_CONTAINER_ALIAS = { 'sport-bag': 'duffle-bag', 'sports-bag': 'duffle-bag', 'medbag-smu06': 'medbag', 'computer': 'pc-block', 'pc': 'pc-block', 'long-weapon-box': 'weapon-box', 'dead-pmc': 'pmc-body' };
  function wikiContainerType(name, known) {
    let n = fold(name).replace(/\(.*?\)/g, '').trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    if (n.startsWith('weapon-box')) n = 'weapon-box';
    n = WIKI_CONTAINER_ALIAS[n] || n;
    return known[n] ? n : null;
  }

  // Lee de la wiki la sección "Location" del ítem: contenedores que reconocemos y lo demás como texto.
  async function wikiLocations(title) {
    const url = `https://escapefromtarkov.fandom.com/api.php?action=parse&page=${encodeURIComponent(title)}&prop=wikitext&redirects=1&format=json&origin=*`;
    const r = await fetch(url);
    if (!r.ok) throw new Error('wiki ' + r.status);
    const j = await r.json();
    const txt = (j.parse && j.parse.wikitext && j.parse.wikitext['*']) || '';
    const i = txt.search(/==\s*Locations?\s*==/i);
    if (i < 0) return { types: [], other: [] };
    const rest = txt.slice(i).replace(/^==[^\n]*\n/, '');
    const end = rest.search(/\n==[^=]/);
    const sec = end >= 0 ? rest.slice(0, end) : rest;
    const known = containerTypeNames();
    const types = [];
    const other = [];
    for (const line of sec.split('\n')) {
      const s = line.trim();
      if (!s.startsWith('*') && !s.startsWith('=')) continue;
      const plain = s.replace(/^[*=\s]+|[=\s]+$/g, '').replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1').replace(/'''?/g, '').trim();
      if (!plain) continue;
      const linked = (s.match(/\[\[([^|\]]+)/) || [])[1];
      const t = wikiContainerType(linked || plain, known);
      if (t && s.startsWith('*')) { if (!types.includes(t)) types.push(t); } else other.push(plain);
    }
    return { types, other };
  }

  function openHuntDialog(editId) {
    const cat = TT.D.catalog || {};
    const lootIds = TT.D.lootIds || [];
    const body = $('#modal-body');
    if (!Object.keys(cat).length) {
      body.innerHTML = TX('<h3>🎯 Buscar un ítem</h3><p class="muted">Faltan los datos de ítems. Ve a <b>Sincronizar</b> y actualiza los datos de tarkov.dev.</p>');
      $('#modal').classList.remove('hidden');
      return;
    }
    const stats = lootStats();
    const lootIdx = new Map(lootIds.map((id, i) => [id, i]));
    const known = containerTypeNames();
    const used = huntList().map((h) => h.color);
    const prev = huntList().find((h) => h.id === editId);
    const st = {
      id: editId || null,
      color: prev ? prev.color : TT.icons.HUNT_COLORS.find((c) => !used.includes(c)) || TT.icons.HUNT_COLORS[0],
      glyph: prev ? prev.glyph : 'target',
      conts: prev ? prev.conts || [] : [],
      useConts: prev ? !!(prev.conts && prev.conts.length) : true,
      // Sin contenedores guardados y sin saber cuáles decía la wiki: se vuelve a preguntar al abrir.
      wiki: prev && (prev.wikiConts || (prev.conts || []).length) ? { types: prev.wikiConts || prev.conts, other: prev.other || [] } : null,
    };
    const all = Object.entries(cat).map(([id, c]) => ({ id, name: c[0], short: c[1], wiki: c[2], loose: stats.get(lootIdx.get(id)) || null }));
    body.innerHTML = TX`<h3>🎯 ${editId ? TX('Cambiar símbolo y color') : TX('Buscar un ítem')}</h3>
      <p class="muted small">El mapa marca dónde puede aparecer el ítem: los puntos donde sale <b>suelto</b> (tarkov.dev) y los <b>contenedores</b> donde sale según la wiki (cajas de herramientas, bolsos…). Nada asegura que esté: son lugares posibles.</p>
      ${editId ? '' : TX('<input id="hd-q" class="hd-q" type="search" placeholder="Escribe el nombre: taladro, LCD, convertidor…" autocomplete="off"><div id="hd-list" class="hd-list"></div>')}
      <div id="hd-sel" class="hd-sel"></div>
      <div class="hd-pick"><span class="muted small">Símbolo</span><div id="hd-glyphs" class="hd-opts"></div></div>
      <div class="hd-pick"><span class="muted small">Color</span><div id="hd-colors" class="hd-opts"></div></div>
      <div class="hd-actions"><button id="hd-ok" class="btn primary" disabled>${editId ? TX('Guardar') : TX('Buscar en el mapa')}</button></div>`;
    const curMap = () => Object.values(TT.D.maps).find((x) => x.normalizedName === TT.settings.mapKey);
    const here = (x) => { const m = curMap(); return m && x.loose ? x.loose.maps[m.name] || 0 : 0; };
    const mapsTxt = (x) => (x.loose ? Object.entries(x.loose.maps).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} (${c})`).join(', ') : '');
    const caja = $('#hd-sel');
    const drawSel = () => {
      if (!caja.isConnected) return; // la ventana ya muestra otra cosa
      const x = st.id && all.find((a) => a.id === st.id);
      let wikiHtml = '';
      if (x) {
        if (!st.wiki) wikiHtml = TX('<div class="muted small">Buscando en la wiki en qué contenedores sale…</div>');
        else if (st.wiki.error) wikiHtml = TX('<div class="muted small">No pude leer la wiki ahora; solo se marcan los puntos sueltos.</div>');
        else if (st.wiki.types.length) {
          wikiHtml = TX`<label class="chk small hd-conts"><input type="checkbox" data-hconts ${st.useConts ? 'checked' : ''}> Marcar también los contenedores donde sale según la wiki: ${esc(st.wiki.types.map((t) => known[t] || t).join(', '))}</label>`;
        } else wikiHtml = TX('<div class="muted small">La wiki no indica contenedores para este ítem.</div>');
        if (st.wiki && st.wiki.other && st.wiki.other.length) wikiHtml += TX`<div class="muted small">Wiki, además: ${esc(st.wiki.other.slice(0, 6).join(' · '))}</div>`;
      }
      $('#hd-sel').innerHTML = x ? `<div class="hd-item sel"><img src="${esc(itemIcon(x.id))}" alt=""><div><b>${esc(x.name)}</b>
          <div class="muted small">${x.loose ? TX`Suelto en ${x.loose.pts} puntos: ${esc(mapsTxt(x))}` : TX('No sale suelto en ningún mapa.')}</div>${wikiHtml}</div>${TT.icons.swatch(st.glyph, st.color)}</div>` : '';
      $('#hd-glyphs').innerHTML = TT.icons.HUNT_GLYPHS.map((g) => `<button class="hd-opt ${g === st.glyph ? 'on' : ''}" data-glyph="${g}">${TT.icons.swatch(g, st.color)}</button>`).join('');
      $('#hd-colors').innerHTML = TT.icons.HUNT_COLORS.map((c) => `<button class="hd-opt ${c === st.color ? 'on' : ''}" data-color="${c}" title="${c}"><span class="hd-dot" style="background:${c}"></span></button>`).join('');
      $('#hd-ok').disabled = !st.id || !st.wiki;
    };
    const drawList = () => {
      const q = fold($('#hd-q').value.trim());
      const taken = new Set(huntList().map((h) => h.id));
      const list = q.length < 2 ? all.filter((x) => x.loose).sort((a, b) => here(b) - here(a) || b.loose.pts - a.loose.pts).slice(0, 12)
        : all.filter((x) => fold(x.name).includes(q) || fold(x.short).includes(q))
          .sort((a, b) => fold(a.name).indexOf(q) - fold(b.name).indexOf(q) || !!b.loose - !!a.loose || a.name.length - b.name.length).slice(0, 40);
      $('#hd-list').innerHTML = (q.length < 2 ? TX('<div class="muted small">Escribe al menos 2 letras. Algunos ítems sueltos de este mapa:</div>') : '') + (list.length ? list.map((x) => `<button class="hd-item ${x.id === st.id ? 'sel' : ''}" data-hpick="${esc(x.id)}" ${taken.has(x.id) ? TX('disabled title="Ya lo estás buscando"') : ''}>
          <img src="${esc(itemIcon(x.id))}" alt="" loading="lazy"><div><b>${esc(x.name)}</b>${taken.has(x.id) ? TX(' <span class="muted small">· ya lo buscas</span>') : ''}<div class="muted small">${x.loose ? TX('Suelto: ') + esc(mapsTxt(x)) : TX('Solo en contenedores, recompensas o comerciantes')}</div></div></button>`).join('')
        : TX('<p class="muted small">Ningún ítem con ese nombre.</p>'));
    };
    const loadWiki = async (x) => {
      st.wiki = null;
      drawSel();
      try {
        const w = x.wiki ? await wikiLocations(x.wiki) : { types: [], other: [] };
        if (st.id !== x.id) return;
        st.wiki = w;
      } catch (err) {
        if (st.id !== x.id) return;
        st.wiki = { types: [], other: [], error: true };
      }
      if (!editId) st.useConts = true;
      drawSel();
    };
    body.onclick = (e) => {
      // El modal se reutiliza: si ya muestra otra cosa, este manejador no hace nada.
      if (!body.querySelector('#hd-ok')) { body.onclick = null; return; }
      const p = e.target.closest('[data-hpick]');
      if (p && !p.disabled) { st.id = p.dataset.hpick; drawList(); loadWiki(all.find((a) => a.id === st.id)); return; }
      const g = e.target.closest('[data-glyph]');
      if (g) { st.glyph = g.dataset.glyph; drawSel(); return; }
      const c = e.target.closest('[data-color]');
      if (c) { st.color = c.dataset.color; drawSel(); return; }
      const hc = e.target.closest('[data-hconts]');
      if (hc) { st.useConts = hc.checked; return; }
      if (e.target.closest('#hd-ok') && st.id && st.wiki) {
        const list = huntList();
        const conts = st.useConts ? st.wiki.types : [];
        const entry = { id: st.id, color: st.color, glyph: st.glyph, conts, wikiConts: st.wiki.error ? undefined : st.wiki.types, other: (st.wiki.other || []).slice(0, 6) };
        const cur = list.find((h) => h.id === st.id);
        if (cur) Object.assign(cur, entry); else list.push(entry);
        TT.settings.mapLayers['h:' + st.id] = true;
        TT.saveSettings();
        $('#modal').classList.add('hidden');
        body.onclick = null;
        refreshMapMarkers();
        const n = (refreshMapMarkers.byKind || {})['h:' + st.id];
        toast(n && n.length ? TX`${itemName(st.id)}: ${n.length} lugares posibles en este mapa.` : TX`${itemName(st.id)}: nada en este mapa; mira los otros mapas.`);
      }
    };
    if (!editId) {
      $('#hd-q').addEventListener('input', drawList);
      drawList();
    }
    drawSel();
    $('#modal').classList.remove('hidden');
    if (editId && !st.wiki) loadWiki(all.find((a) => a.id === editId) || { id: editId });
    if (!editId) $('#hd-q').focus();
  }

  // ----- Leyenda flotante: compacta, movible y con grupos plegables -----
  const legendIsOpen = () => (typeof TT.settings.legendOpen === 'boolean' ? TT.settings.legendOpen : window.innerWidth >= 1100);
  const groupCollapsed = (id) => {
    const c = TT.settings.legendCollapsed || {};
    return id in c ? !!c[id] : !!GROUP_COLLAPSED_DEFAULT[id];
  };

  // Nombres de zonas: cuántos y de qué tamaño.
  const NOMBRES = () => [['pocos', TX('Pocos'), TX('Solo los que caben con espacio alrededor')], ['justos', TX('Normal'), TX('Los que caben sin encimarse; al acercar el mapa aparecen más')], ['todos', TX('Todos'), TX('Todos, aunque se encimen')]];
  const nombresHtml = () => `<div class="lg-nombres"><div class="seg seg-wide">${NOMBRES().map(([k, n, d]) => `<button data-nombres="${k}" class="${TT.settings.mapNames === k ? 'active' : ''}" title="${esc(d)}">${esc(n)}</button>`).join('')}</div>
    <label title="${esc(TX('Tamaño de los nombres'))}"><i>A</i><input type="range" data-nombres-talla min="60" max="180" step="5" value="${Math.round((TT.settings.mapNamesScale || 1) * 100)}"><b>A</b></label></div>`;

  // Zonas de PvP del mapa: cuáles se usan (en los círculos y en la ruta) y las propias.
  const pvpHtml = () => {
    const L = TT.pvp.todas(TT.mapview.currentConfig().key);
    return `<div class="lg-pvp">${L.map((z) => `<span class="pvp-z ${z.on ? '' : 'off'} ${z.nivel > 1 ? 'alta' : ''}"><button data-pvp="${esc(z.id)}" aria-pressed="${z.on}" title="${esc(TT.pvp.rotulo(z))}">${esc(z.n)}</button>${z.mia ? `<button data-pvp-x="${esc(z.id)}" title="${esc(TX('Borrar esta zona'))}">×</button>` : ''}</span>`).join('')}
      <button class="lg-add" data-pvp-mas title="${esc(TX('Marca en el mapa un lugar donde siempre te encuentras con jugadores'))}">${esc(TX('＋ Agregar zona…'))}</button>
      <p class="muted small">${esc(L.some((z) => !z.mia) ? TX('Lugares donde suele haber jugadores, no lo que pasa en tu partida.') : TX('Este mapa no trae zonas: agrega las tuyas.'))}</p></div>`;
  };

  function renderLegend(byKind, containerKeys, missingNpcs) {
    const open = legendIsOpen();
    const groups = LEGEND.map((g) => {
      const keys = groupKeys(g, containerKeys);
      // Ítems buscados: siempre visible (con el botón para agregar), aunque en este mapa no salgan.
      const isHunt = g.id === 'hunt';
      const present = isHunt ? keys : keys.filter((k) => (byKind[k] || []).length || g.id === 'quests' || g.id === 'pvp');
      if (!present.length && !isHunt && g.id !== 'story') return '';
      const onCount = present.filter(layerOn).length;
      const collapsed = groupCollapsed(g.id);
      const rows = collapsed ? '' : present.map((k) => {
        const n = (byKind[k] || []).length;
        const btn = TX`<button class="lg-item ${layerOn(k) ? '' : 'off'}" data-layer="${esc(k)}" title="Clic para ${layerOn(k) ? TX('ocultar') : TX('mostrar')}">
          ${TT.icons.chip(k)}<span class="lg-label">${esc(TT.icons.info(k).label)}</span><span class="lg-n">${n || (isHunt ? '0' : '')}</span></button>`;
        if (!isHunt) return btn;
        const id = esc(k.slice(2));
        return TX`<div class="lg-hrow">${btn}<button class="lg-x" data-hunt-edit="${id}" title="Cambiar símbolo y color">✎</button><button class="lg-x" data-hunt-del="${id}" title="Dejar de buscar este ítem">×</button></div>`;
      }).join('') + (isHunt && !collapsed && present.length ? TX`<label class="chk small lg-floor" title="Oculta los lugares con poca probabilidad (puntos donde compiten muchos ítems). Los de probabilidad alta se ven más grandes."><input type="checkbox" data-hunt-likely ${huntOnlyLikely() ? 'checked' : ''}> Solo lugares probables</label>` : '')
        + (g.id === 'story' && !collapsed ? TX`<label class="chk small lg-floor" title="Muestra solo los próximos pasos pendientes de cada capítulo (lo que el juego tiene activo). Apágalo para ver todo el capítulo."><input type="checkbox" data-story-now ${storyOnlyNow() ? 'checked' : ''}> Solo lo que toca ahora</label>` : '')
        + (g.id === 'pvp' && !collapsed ? pvpHtml() : '')
        + (g.id === 'map' && !collapsed && layerOn('labels') ? nombresHtml() : '')
        + (isHunt && !collapsed ? TX('<button class="lg-add" data-hunt-add title="Elige un ítem y el mapa muestra dónde puede aparecer suelto">＋ Buscar un ítem…</button>') : '');
      return TX`<div class="lg-group ${collapsed ? 'collapsed' : ''}">
        <div class="lg-ghead"><button class="lg-gtoggle" data-group="${g.id}"><span class="chev"></span>${g.title}<span class="lg-gcount">${onCount}/${present.length}</span></button>
          <button class="lg-pm" data-group-all="${g.id}" data-on="0" title="Ocultar todo el grupo">−</button><button class="lg-pm" data-group-all="${g.id}" data-on="1" title="Mostrar todo el grupo">+</button></div>
        ${rows}</div>`;
    }).join('');
    const note = (layerOn('boss') || layerOn('cultist')) && missingNpcs.length
      ? TX`<p class="lg-note">Sin coordenadas en los datos: ${missingNpcs.map((n) => `${esc(n.name)} (${esc(n.missing.join(', '))})`).join(' · ')}</p>` : '';
    const el = $('#m-legend');
    el.className = 'legend' + (open ? ' open' : '');
    const floorOpt = (renderMap.floors || []).length
      ? TX`<label class="chk small lg-floor" title="Oculta todo lo que está en otros pisos (si no, se ve más tenue y con una flecha ▲▼)"><input type="checkbox" data-only-floor ${TT.settings.mapOnlyFloor ? 'checked' : ''}> Mostrar solo lo de este piso</label>` : '';
    el.innerHTML = TX`<div class="lg-head" title="Arrastra para mover"><span class="lg-grip">⠿</span><span class="lg-title-main">Leyenda</span>
        <button class="lg-collapse lg-volver" data-legend-home title="Devolver a su lugar" aria-label="Devolver a su lugar">↩</button><button class="lg-collapse" data-legend-toggle title="${open ? TX('Plegar') : TX('Desplegar')}">${open ? '–' : '+'}</button></div>
      <div class="lg-body">${floorOpt}${groups}${note}</div>${TT.paneles.TIRADORES}`;
    placeLegend();
  }

  // Posición guardada de la leyenda, siempre dentro del área del mapa.
  function placeLegend() {
    const el = $('#m-legend');
    const wrap = el.parentElement;
    const pos = TT.settings.legendPos;
    el.classList.toggle('movida', !!pos);
    TT.paneles.talla('legend');
    if (!pos) { el.style.left = '10px'; el.style.top = ''; el.style.bottom = '26px'; el.style.maxHeight = ''; return; }
    const maxX = Math.max(0, wrap.clientWidth - el.offsetWidth);
    const maxY = Math.max(0, wrap.clientHeight - (el.classList.contains('open') ? 170 : 44));
    el.style.bottom = 'auto';
    el.style.left = Math.min(Math.max(0, pos.x), maxX) + 'px';
    const y = Math.min(Math.max(0, pos.y), maxY);
    el.style.top = y + 'px';
    el.style.maxHeight = Math.max(80, wrap.clientHeight - y - 6) + 'px';
  }

  function bindLegendDrag() {
    TT.paneles.leyenda = placeLegend;
    const el = $('#m-legend');
    let drag = null;
    el.addEventListener('pointerdown', (e) => {
      if (!e.target.closest('.lg-head') || e.target.closest('button')) return;
      const r = el.getBoundingClientRect();
      const wr = el.parentElement.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, wr };
      el.setPointerCapture(e.pointerId);
      el.classList.add('dragging');
      e.preventDefault();
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag) return;
      TT.settings.legendPos = { x: e.clientX - drag.wr.left - drag.dx, y: e.clientY - drag.wr.top - drag.dy };
      placeLegend();
    });
    const end = () => { if (drag) { drag = null; el.classList.remove('dragging'); TT.saveSettings(); } };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('click', (e) => { if (e.target.closest('[data-legend-home]')) { TT.settings.legendPos = null; TT.paneles.olvidar('legend'); TT.saveSettings(); placeLegend(); } });
    // Doble clic en la cabecera: volver a la esquina.
    el.addEventListener('dblclick', (e) => {
      if (!e.target.closest('.lg-head') || e.target.closest('button')) return;
      delete TT.settings.legendPos; TT.saveSettings(); placeLegend();
    });
    window.addEventListener('resize', () => { if (currentView === 'map') placeLegend(); });
  }

  async function openReference(task) {
    const body = $('#modal-body');
    body.innerHTML = TX`<h3>${esc(task.name)}</h3><p class="muted">Buscando imágenes en la wiki…</p>`;
    $('#modal').classList.remove('hidden');
    const espera = body.firstElementChild; // si al llegar ya no está, la ventana muestra otra cosa
    try {
      const r = await TT.wiki.images(task);
      if (!espera.isConnected) return;
      body.innerHTML = TX`<h3>${esc(task.name)}</h3>
        <p class="muted small">Imágenes de la <a href="${esc(r.url)}" target="_blank" rel="noopener">wiki de Escape from Tarkov</a> (CC BY-SA). Haz clic en una para ampliarla.</p>
        ${r.images.length ? `<div class="ref-grid">${r.images.map((im) => `<figure><div class="img-load"><img src="${esc(im.src)}" alt="" referrerpolicy="no-referrer"></div>${im.caption ? `<figcaption>${esc(im.caption)}</figcaption>` : ''}</figure>`).join('')}</div>`
          : TX('<p>La wiki no tiene imágenes para esta misión.</p>')}`;
    } catch (e) {
      if (!espera.isConnected) return;
      body.innerHTML = TX`<h3>${esc(task.name)}</h3><p>No pude cargar la wiki: ${esc(e.message)}</p><a class="btn" href="${esc(task.wiki)}" target="_blank" rel="noopener">Abrir la wiki</a>`;
    }
  }

  function bindModal() {
    const close = () => $('#modal').classList.add('hidden');
    $('#modal').addEventListener('click', (e) => {
      if (e.target.id === 'modal' || e.target.closest('.modal-close')) return close();
      if (e.target.matches('.ref-grid img')) e.target.classList.toggle('zoom');
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  }

  function refTipHtml(t, o, im) {
    return `<div class="ref-tip"><div class="ref-tip-title">${esc(t.name)}</div><div class="img-load"><img src="${esc(im.src)}" alt="" referrerpolicy="no-referrer"></div>
      <div class="ref-tip-cap">${esc(im.caption || o.desc)}</div></div>`;
  }

  // Lo que hay que llevar a la incursión para el objetivo (cámara, marcador, objeto a esconder…) y las
  // llaves que pide la misión en el mapa que se está viendo.
  // Llaves que pide la misión en este mapa, según el lugar: tarkov.dev dice qué llaves pide la misión
  // por mapa, no en cuál de sus puntos. Se cruza con las cerraduras del mapa: una llave cuya puerta está
  // cerca del punto (25 m y casi el mismo piso) es la de este lugar; si su puerta está lejos, no es para
  // aquí; si no hay datos de su puerta, se muestra igual, avisando que no se sabe dónde.
  function keysForPoint(keys, ids, p) {
    const locks = Object.values(TT.D.maps).filter((m) => ids.includes(m.id)).flatMap((m) => m.locks || []);
    const near = [], far = [], unknown = [];
    for (const k of keys) {
      const mine = locks.filter((lk) => lk.key === k);
      if (!mine.length || !p) { unknown.push(k); continue; }
      const d = Math.min(...mine.map((lk) => (Math.abs((lk.pos[1] || 0) - (p[1] || 0)) <= 6 ? Math.hypot(lk.pos[0] - p[0], lk.pos[2] - p[2]) : Infinity)));
      const flat = Math.min(...mine.map((lk) => Math.hypot(lk.pos[0] - p[0], lk.pos[2] - p[2])));
      (d <= 25 ? near : far).push({ k, d: d <= 25 ? d : flat });
    }
    return { near, far, unknown };
  }

  function neededHtml(t, o, p) {
    const chip = (id) => `<span class="pp-item"><img src="${esc(itemIcon(id))}" alt="" loading="lazy">${esc(itemName(id))}</span>`;
    const list = (ids) => ids.slice(0, 4).map(chip).join(`<span class="muted"> ${TX.en ? 'or' : 'o'} </span>`) + (ids.length > 4 ? TX`<span class="muted"> (o ${ids.length - 4} más)</span>` : '');
    const rows = [];
    let carry = [];
    if (o.type === 'mark' && o.markerItem) carry = [o.markerItem];
    else if (/^(plantItem|useItem)$/.test(o.type) && o.items) carry = o.items;
    if (carry.length) rows.push(TX`<div class="pp-need"><b>Llevar:</b> ${list(carry)}</div>`);
    const cfg = TT.mapview.currentConfig();
    const ids = cfg ? L.mapIdsForConfig(cfg) : [];
    const keys = [...new Set((t.neededKeys || []).filter((k) => !k.map || ids.includes(k.map)).flatMap((k) => k.keys))];
    if (keys.length) {
      const { near, far, unknown } = keysForPoint(keys, ids, p);
      if (near.length) {
        near.sort((a, b) => a.d - b.d);
        rows.push(TX`<div class="pp-need"><b>🔑 Llave:</b> ${list(near.map((n) => n.k))}<span class="muted"> · su puerta está a ${Math.round(near[0].d)} m de este punto</span></div>`);
      }
      if (unknown.length) rows.push(TX`<div class="pp-need"><b>🔑 Llave:</b> ${list(unknown)}<span class="muted"> · la misión la pide en este mapa (no hay datos de cuál puerta abre)</span></div>`);
      if (!near.length && !unknown.length) {
        far.sort((a, b) => a.d - b.d);
        rows.push(TX`<div class="pp-need muted">🔑 Probablemente sin llave: la puerta de ${esc(itemName(far[0].k))} está a ${Math.round(far[0].d)} m${far.length > 1 ? TX(' (y las otras llaves, más lejos)') : ''}; es para otro de los lugares.</div>`);
      }
    }
    // Puerta con llave en el mismo punto, aunque la misión no diga qué llave es (cuartos marcados, oficinas, salidas).
    const marcada = p && ((TT.spotphotos || {})[o.id] || {})[p.join(',')];
    if (p && !(marcada && marcada.llave)) {
      const aqui = Object.values(TT.D.maps).filter((m) => ids.includes(m.id)).flatMap((m) => m.locks || [])
        .map((lk) => ({ key: lk.key, d: Math.abs((lk.pos[1] || 0) - (p[1] || 0)) < 3 ? Math.hypot(lk.pos[0] - p[0], lk.pos[2] - p[2]) : Infinity }))
        .filter((x) => x.d <= 2.2 && !keys.includes(x.key)).sort((x, y) => x.d - y.d);
      if (aqui.length) rows.push(TX`<div class="pp-need"><b>🔑 Puerta con llave aquí mismo:</b> ${list([...new Set(aqui.map((x) => x.key))])}</div>`);
    }
    return rows.join('');
  }

  // Cuando un objetivo tiene varios puntos: un objeto que aparece en uno de varios lugares posibles,
  // un objetivo de "cualquiera" o varios puntos que hay que hacer todos.
  function spotHtml(o, spot) {
    if (!spot) return '';
    const what = spot.loc ? TX`Lugar posible <b>${spot.i} de ${spot.n}</b>: el objeto aparece solo en uno de ellos.`
      : o.merged || /\bany\b/i.test(o.descEn || '') ? TX`Punto <b>${spot.i} de ${spot.n}</b>: sirve cualquiera.`
      : TX`Punto <b>${spot.i} de ${spot.n}</b>.`;
    const k = ((TT.spotphotos || {})[o.id] || {})[spot.key];
    const lugar = k && k.lugar ? `<div class="pp-spot"><b>${esc(k.lugar)}</b>${k.llave ? `<br>🔑 <span class="pp-item"><img src="${esc(itemIcon(k.llave))}" alt="" loading="lazy">${esc(itemName(k.llave))}</span>` : ''}</div>` : '';
    return `${lugar}<div class="pp-spot">📍 ${what}</div>`;
  }

  // Lugar posible de un objeto: la wiki tiene una foto por lugar ("Spawn 1, 2…") pero no dice cuál
  // es cuál en el mapa. Si el lugar está cruzado a mano (TT.spotphotos) se abre con su foto; si no, se
  // pueden recorrer todas y marcar la de este lugar (queda guardada y manda sobre el cruce).
  function spotPhotos(el, t, o, spot, at) {
    // En las zonas de un objetivo se parte por la foto que mejor calza con ese punto.
    Promise.all([TT.wiki.photos(t), TT.wiki.images(t), spot.loc ? null : TT.wiki.refFor(t, o, at).catch(() => null)]).then(([all, r, best]) => {
      if (best && !all.some((im) => im.name === best.name)) all = [best, ...all];
      const known = ((TT.spotphotos || {})[o.id] || {})[spot.key] || null;
      const knownOther = Object.entries((TT.spotphotos || {})[o.id] || {}).filter(([k]) => k !== spot.key).flatMap(([, v]) => v.photos);
      const light = (im) => Object.assign({}, im, { src: im.src.replace(/scale-to-width-down\/\d+/, 'scale-to-width-down/560') });
      const mineList = known ? known.photos.map((n) => r.images.find((im) => im.name === n)).filter(Boolean).map(light) : [];
      const picks = () => ((TT.progress.refPick || {})[o.id]) || {};
      // Las de otros lugares (cruzadas o elegidas) van al final.
      const takenElsewhere = (im) => knownOther.includes(im.name) || Object.entries(picks()).some(([k, n]) => k !== spot.key && n === im.name);
      const rest = all.filter((im) => !mineList.some((k) => k.name === im.name));
      const list = [...mineList, ...rest.filter((im) => !takenElsewhere(im)), ...rest.filter(takenElsewhere)];
      const pickedAt = list.findIndex((im) => im.name === picks()[spot.key]);
      if (!list.length || (spot.uno && !best && pickedAt < 0)) return;
      let i = pickedAt >= 0 ? pickedAt : Math.max(0, best && (!mineList.length || mineList.some((k) => k.name === best.name)) ? list.findIndex((im) => im.name === best.name) : 0);
      el.insertAdjacentHTML('afterbegin', `<div class="img-load pp-ref-wrap pp-car"><img class="pp-ref" alt="" referrerpolicy="no-referrer">
        ${list.length > 1 ? TX('<button class="car-btn car-prev" title="Foto anterior">‹</button><button class="car-btn car-next" title="Foto siguiente">›</button>') : ''}
        <div class="pp-ref-note"></div></div>`);
      const img = el.querySelector('.pp-ref');
      const note = el.querySelector('.pp-ref-note');
      const show = () => {
        const im = list[i];
        img.src = im.src;
        img.title = im.caption || im.name;
        const k = mineList.findIndex((x) => x.name === im.name);
        const more = mineList.length > 1 ? TX` · foto ${k + 1} de ${mineList.length}` : '';
        if (picks()[spot.key] === im.name) note.innerHTML = TX('📌 Foto que elegiste para este lugar <button class="car-pick" data-unpick>Quitar</button>');
        else if (k >= 0 && known.sure) note.innerHTML = `📍 ${known.lugar ? esc(known.lugar) : TX`Lugar ${known.n}º de la wiki`}${more}`;
        else if (k >= 0) note.innerHTML = TX`Probablemente el lugar ${known.n}º de la wiki${more} <button class="car-pick" data-pick>📌 Confirmar</button>`;
        else if (spot.uno) note.innerHTML = list.length > 1 ? TX`Foto ${i + 1} de ${list.length} · si no es la de este punto, pasa a la correcta <button class="car-pick" data-pick>📌 Es esta</button>` : '';
        else if (known) note.innerHTML = TX`Foto de otro lugar de la wiki${takenElsewhere(im) ? TX(' (de otro punto)') : ''} <button class="car-pick" data-pick>📌 Es esta</button>`;
        else note.innerHTML = TX`Foto ${i + 1} de ${list.length}${takenElsewhere(im) ? TX(' · elegida para otro lugar') : ''} · la wiki no indica cuál es de este lugar <button class="car-pick" data-pick>📌 Es esta</button>`;
      };
      const step = (d) => { i = (i + d + list.length) % list.length; show(); };
      const save = (name) => {
        TT.progress.refPick = TT.progress.refPick || {};
        const m = TT.progress.refPick[o.id] = TT.progress.refPick[o.id] || {};
        if (name) m[spot.key] = name; else delete m[spot.key];
        if (!Object.keys(m).length) delete TT.progress.refPick[o.id];
        TT.saveProgress();
        show();
      };
      el.querySelector('.pp-car').addEventListener('click', (e) => {
        if (e.target.closest('.car-prev')) step(-1);
        else if (e.target.closest('.car-next')) step(1);
        else if (e.target.closest('[data-pick]')) save(list[i].name);
        else if (e.target.closest('[data-unpick]')) save(null);
        else if (e.target === img) openReference(t);
      });
      show();
    }).catch(() => {});
  }

  // Foto para el hover de un punto: la que el usuario fijó para ese lugar ("📌 Es esta") o la mejor de la wiki.
  async function spotRef(t, o, spot, at) {
    const key = spot ? spot.key : at && at.p && at.p.join(',');
    const picked = key && ((TT.progress.refPick || {})[o.id] || {})[key];
    if (picked) {
      const im = (await TT.wiki.photos(t)).find((x) => x.name === picked);
      if (im) return im;
    }
    return TT.wiki.refFor(t, o, at);
  }

  function popupFor(t, tr, o, floor, spot, at) {
    const el = document.createElement('div');
    const kind = TT.icons.questKind(o, !(o.zones && o.zones.length));
    el.innerHTML = TX`<div class="pp-head"><img class="pp-icon" src="${esc(tr.image)}" alt=""><div><div class="pp-task">${esc(t.name)}</div><div class="pp-trader">${esc(tr.name)} · ${L.STATUS_LABEL[L.taskStatus(t)]}</div></div></div>
      <div class="pp-obj">${TT.icons.chip(kind)}<span>${esc(objDesc(o))}${o.questItem ? `<br><b>${esc(o.questItem.name)}</b>` : ''}</span></div>
      ${floor ? TX`<div class="pp-floor">Piso: ${esc(TX(floor))}</div>` : ''}${spotHtml(o, spot)}${neededHtml(t, o, (at && at.p) || (spot && spot.key ? spot.key.split(',').map(Number) : null))}
      <label class="chk"><input type="checkbox" ${L.objectiveDone(o.id) ? 'checked' : ''}> Objetivo hecho</label>
      <div class="q-actions"><button class="btn small" data-goto>Ver misión</button>${t.wiki ? TX('<button class="btn small" data-ref>📷 Imágenes de referencia</button>') : ''}</div>`;
    el.querySelector('input').addEventListener('change', (e) => {
      L.toggleObjective(o.id, e.target.checked);
      refreshQuestCard(t.id);
      renderItems();
      renderMapButtons();
      refreshMapMarkers();
    });
    el.querySelector('[data-goto]').addEventListener('click', () => gotoTask(t.id));
    // Varios lugares (o varias zonas de un mismo objetivo): carrusel con las fotos para elegir la de este punto.
    // Con un solo punto también se puede cambiar la foto, por si la wiki las numera en otro orden.
    if (t.wiki && spot && spot.key) spotPhotos(el, t, o, spot, at);
    else if (t.wiki && at && at.p) spotPhotos(el, t, o, { key: at.p.join(','), uno: true }, at);
    else if (t.wiki) {
      TT.wiki.refFor(t, o, at).then((im) => {
        if (!im) return;
        el.insertAdjacentHTML('afterbegin', `<div class="img-load pp-ref-wrap"><img class="pp-ref" src="${esc(im.src)}" alt="" referrerpolicy="no-referrer" title="${esc(im.caption || '')}"></div>`);
        el.querySelector('.pp-ref').addEventListener('click', () => openReference(t));
      }).catch(() => {});
    }
    const ref = el.querySelector('[data-ref]');
    if (ref) ref.addEventListener('click', () => openReference(t));
    return el;
  }

  function pendingCountFor(cfg) {
    const ids = L.mapIdsForConfig(cfg);
    const onlyActive = effectiveOnlyActive();
    let n = 0;
    for (const t of Object.values(TT.D.tasks)) {
      if (!L.isWorkingTask(t, onlyActive) || !leftOnMap(t, ids)) continue;
      n += t.objectives.filter((o) => !L.objectiveDone(o.id)).length ? 1 : 0;
    }
    return n;
  }

  // Barra de mapas: sin barra de desplazamiento; la rueda del mouse la mueve de lado y los bordes
  // se desvanecen cuando quedan mapas escondidos a ese lado.
  function stripFades() {
    const strip = $('#map-buttons');
    const max = strip.scrollWidth - strip.clientWidth;
    strip.classList.toggle('fade-l', max > 2 && strip.scrollLeft > 2);
    strip.classList.toggle('fade-r', max > 2 && strip.scrollLeft < max - 2);
    // Flechas ‹ › para quien no usa la rueda: aparecen solo del lado donde quedan mapas escondidos.
    const wrap = strip.parentElement;
    wrap.classList.toggle('can-l', strip.classList.contains('fade-l'));
    wrap.classList.toggle('can-r', strip.classList.contains('fade-r'));
  }
  // Deja a la vista el mapa elegido (si quedó escondido a un lado de la barra).
  function stripShowActive() {
    const strip = $('#map-buttons');
    const b = strip.querySelector('button.active');
    if (b && strip.clientWidth) {
      const pad = 48;
      if (b.offsetLeft - pad < strip.scrollLeft) strip.scrollLeft = Math.max(0, b.offsetLeft - pad);
      else if (b.offsetLeft + b.offsetWidth + pad > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = b.offsetLeft + b.offsetWidth + pad - strip.clientWidth;
    }
    stripFades();
  }
  function bindMapStrip() {
    const strip = $('#map-buttons');
    let target = null;
    strip.addEventListener('wheel', (e) => {
      const max = strip.scrollWidth - strip.clientWidth;
      if (max <= 0) return;
      const d = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) * (e.deltaMode === 1 ? 40 : 1);
      if (!d) return;
      e.preventDefault();
      target = Math.min(max, Math.max(0, (target == null ? strip.scrollLeft : target) + d * 1.5));
      strip.scrollTo({ left: target, behavior: 'smooth' });
    }, { passive: false });
    strip.addEventListener('scroll', stripFades, { passive: true });
    strip.addEventListener('scrollend', () => { target = null; });
    strip.parentElement.addEventListener('click', (e) => {
      const a = e.target.closest('[data-strip]');
      if (!a) return;
      const max = strip.scrollWidth - strip.clientWidth;
      target = Math.min(max, Math.max(0, (target == null ? strip.scrollLeft : target) + Number(a.dataset.strip) * strip.clientWidth * 0.7));
      strip.scrollTo({ left: target, behavior: 'smooth' });
    });
    window.addEventListener('resize', stripFades);
  }

  function renderMapButtons() {
    $('#map-buttons').innerHTML = TT.D.mapConfigs.map((c) => {
      const n = pendingCountFor(c);
      return `<button data-map="${c.key}" class="${c.key === TT.settings.mapKey ? 'active' : ''}"><span>${esc(configName(c))}</span>${n ? `<span class="n">${n}</span>` : ''}</button>`;
    }).join('');
    requestAnimationFrame(() => stripShowActive());
    $$('#m-scope [data-scope]').forEach((b) => b.classList.toggle('active', (b.dataset.scope === 'active') === !!TT.settings.mapOnlyActive));
    $('#m-select').innerHTML = TT.D.mapConfigs.map((c) => {
      const n = pendingCountFor(c);
      return `<option value="${c.key}" ${c.key === TT.settings.mapKey ? 'selected' : ''}>${esc(configName(c))}${n ? ` (${n})` : ''}</option>`;
    }).join('');
  }

  const mapaReal = () => (TT.mapview.is3d() && TT.mapview3d && TT.mapview3d.real()) || null;
  function renderFloorButtons(floors) {
    const cur = TT.mapview.getFloor();
    const real = mapaReal();
    $('#m-vista3d').classList.toggle('hidden', !real);
    if (real) {
      $('#m-vista3d [data-v3="caminar"]').classList.toggle('active', real.caminando());
      $('#m-vista3d [data-v3="liviano"]').classList.toggle('active', real.liviano());
    }
    $('[data-panel="floors"] .panel-hint').textContent = real ? 'E / Q' : TX('Alt + rueda');
    $('#m-floors').innerHTML = floors.length
      ? ['', ...floors].map((f) => `<button data-floor="${esc(f)}" class="${f === cur ? 'active' : ''}"><span class="fl-box"></span>${esc(TX(f) || (real ? TX('Edificio completo') : TX('Planta principal')))}<span class="fl-badge">${f ? esc(TT.mapview.floorBadge(f)) : real ? '' : '1'}</span></button>`).join('')
      : TX('<span class="muted small">Este mapa tiene un solo nivel.</span>');
    $('#m-only-floor-wrap').classList.toggle('hidden', !floors.length);
    $('#m-only-floor').checked = !!TT.settings.mapOnlyFloor;
    const lgFloor = $('#m-legend [data-only-floor]');
    if (lgFloor) lgFloor.checked = !!TT.settings.mapOnlyFloor;
    document.body.classList.toggle('map-only-floor', !!TT.settings.mapOnlyFloor && floors.length > 0);
  }

  function cycleFloor(dir) {
    const floors = ['', ...(renderMap.floors || [])];
    if (floors.length < 2) return;
    const i = floors.indexOf(TT.mapview.getFloor());
    TT.mapview.setFloor(floors[(i + dir + floors.length) % floors.length]);
  }

  function renderPanels() {
    const p = TT.settings.panels || {};
    $$('#view-map [data-panel]').forEach((el) => el.classList.toggle('collapsed', p[el.dataset.panel] === false));
    TT.paneles.colocar();
  }

  function renderMap() {
    const cfg = TT.D.mapConfigs.find((c) => c.key === TT.settings.mapKey) || TT.D.mapConfigs[0];
    TT.settings.mapKey = cfg.key;
    renderMapButtons();
    renderPanels();
    if (mapRenderedKey !== cfg.key + TT.settings.mapStyle) {
      const info = TT.mapview.show($('#map'), cfg);
      mapRenderedKey = cfg.key + TT.settings.mapStyle;
      renderMap.floors = info.floors;
      renderFloorButtons(info.floors);
      // Vistas: Abstracto (plano por pisos) y 3D (edificios y pisos en altura).
      const styles = [['svg', TX('Abstracto')]];
      if (TT.mapview.can3d && TT.mapview.can3d(cfg)) styles.push(['3d', '3D']);
      else if (TT.mapas3d.falta(cfg.key)) styles.push(['falta3d', '3D']);
      $('#m-styles').innerHTML = styles.length > 1
        ? styles.map(([k, t]) => `<button data-style="${k}" class="${info.style === k ? 'active' : ''}"${k === 'falta3d' ? TX(' title="Falta bajar los mapas 3D"') : k === '3d' ? TX(' title="Vista 3D. Arrastrar o W A S D: mover · Shift: más rápido · Clic derecho: girar · Rueda: acercar · E / Q: subir o bajar de piso"') : ''}>${t}</button>`).join('')
        : `<button class="active" disabled>${info.style === '3d' ? '3D' : TX('Abstracto')}</button>`;
      refreshMapMarkers();
      drawPlayer();
    } else {
      TT.mapview.invalidate();
      placeLegend();
    }
  }

  // ---------- Qué llevar ----------
  // Todo lo que hay que meter al inventario para avanzar las misiones de la lista en este mapa: se suman
  // los ítems por colocar, marcar o usar, y cada llave va una sola vez aunque la pidan varias misiones.
  // Las misiones ocultas con el ojo no cuentan, así se elige cuáles se van a hacer.
  const PACK_GROUPS = [['enter', TX('Para entrar')], ['key', TX('Llaves y tarjetas')], ['carry', TX('Para colocar, marcar o usar')], ['quest', TX('Objetos de misión')]];
  function packList(cfg, sideTasks) {
    const ids = L.mapIdsForConfig(cfg);
    const rows = new Map();
    const gear = [];
    const add = (group, items, n, why, text) => {
      const key = group + ':' + (items.length ? [...items].sort().join('|') : text);
      const r = rows.get(key) || { key, group, items, text, n: 0, why: new Map() };
      r.n = group === 'carry' ? r.n + n : 1;
      r.why.set(why, (r.why.get(why) || 0) + n);
      rows.set(key, r);
    };
    // Objetivos que valen en varios mapas: la llave es solo para el mapa donde está su puerta.
    const opens = (k, mine) => Object.values(TT.D.maps).some((m) => ids.includes(m.id) === mine && (m.locks || []).some((lk) => lk.key === k));
    const elsewhere = (k) => opens(k, false) && !opens(k, true);
    const here = (t, o) => {
      const at = [...(o.maps || []), ...(o.zones || []).map((z) => z.map), ...(o.locs || []).map((l) => l.map), ...userPoints(o.id).map((u) => u.map)].filter(Boolean);
      return at.length ? at.some((m) => ids.includes(m)) : !!t.map && ids.includes(t.map);
    };
    for (const { task: t, hidden } of sideTasks) {
      if (hidden) continue;
      for (const o of t.objectives) {
        if (L.objectiveDone(o.id) || !here(t, o)) continue;
        for (const g of o.keys || []) if (!g.every(elsewhere)) add('key', g.filter((k) => !elsewhere(k)), 1, t.name);
        if (o.gear) gear.push({ t, o });
        const n = o.count || 1;
        if (o.type === 'mark' && o.markerItem) add('carry', [o.markerItem], n, t.name);
        else if (/^(plantItem|useItem)$/.test(o.type) && o.items && o.items.length) add('carry', o.items, n, t.name);
        else if (/^(mark|plantItem|useItem)$/.test(o.type)) add('carry', [], 1, t.name, objDesc(o));
        else if (o.type === 'plantQuestItem') {
          // Si todavía hay que recogerlo, no se puede llevar desde el alijo.
          const find = o.questItem && t.objectives.find((x) => x.type === 'findQuestItem' && x.questItem && x.questItem.id === o.questItem.id);
          if (!find || L.objectiveDone(find.id)) add('quest', [], 1, t.name, o.questItem ? o.questItem.name : objDesc(o));
        }
      }
    }
    // Historia: lo que piden los pasos que tocan ahora.
    for (const x of TT.llevarHistoria || []) {
      if (x.map !== cfg.key) continue;
      const ch = storyChapterOf(x.chapter);
      if (!ch || !Object.keys((TT.progress.story || {})[ch.title] || {}).length || !storyWindow(ch).has(stepKey(x.step))) continue;
      const items = x.items.map(itemByWiki).filter(Boolean);
      add(x.key ? 'key' : 'carry', items, 1, TX`Historia: ${(TT.capituloEs || {})[ch.title] || ch.title}`, items.length ? '' : x.items.join(TX.en ? ' or ' : ' o '));
    }
    const m = Object.values(TT.D.maps).find((y) => y.normalizedName === cfg.key);
    if (m && m.access && m.access.length) add('enter', m.access, 1, TX('Entrada al mapa'));
    return { rows: [...rows.values()], gear };
  }
  function itemByWiki(title) {
    if (itemByWiki.src !== TT.D.catalog) {
      itemByWiki.src = TT.D.catalog;
      itemByWiki.m = new Map(Object.entries(TT.D.catalog || {}).map(([id, c]) => [c[2].replace(/_/g, ' ').toLowerCase(), id]));
    }
    return itemByWiki.m.get(title.toLowerCase()) || null;
  }
  const packedHere = (cfg) => ((TT.settings.packed || {})[cfg.key]) || {};
  function renderPack(cfg, sideTasks) {
    const { rows, gear } = packList(cfg, sideTasks);
    const packed = packedHere(cfg);
    // Buscador: por nombre del objeto (español o inglés), por misión o por lo que pide el objetivo.
    const campo = $('#m-pack-q');
    if (renderPack.mapa !== cfg.key) { renderPack.mapa = cfg.key; campo.value = ''; }
    const busca = fold(campo.value).split(/\s+/).filter(Boolean);
    const calza = (...textos) => { const t = fold(textos.join(' ')); return busca.every((b) => t.includes(b)); };
    const filas = busca.length ? rows.filter((r) => calza(r.text, ...r.why.keys(), ...r.items.map((id) => `${itemName(id)} ${((TT.D.catalog || {})[id] || []).slice(0, 3).join(' ').replace(/_/g, ' ')}`))) : rows;
    const ropa = busca.length ? gear.filter(({ t, o }) => calza(t.name, objDesc(o))) : gear;
    const isIn = (r) => (packed[r.key] || 0) >= r.n;
    const left = rows.filter((r) => !isIn(r)).length;
    $('#m-pack-count').textContent = rows.length ? (left || '✓') : '';
    const row = (r) => {
      const names = r.items.slice(0, 3).map(itemName).map(esc).join(` <span class="muted">${TX.en ? 'or' : 'o'}</span> `) + (r.items.length > 3 ? TX` <span class="muted">(o ${r.items.length - 3} más)</span>` : '');
      const why = [...r.why].map(([name, n]) => name + (r.group === 'carry' && n > 1 ? ` ×${n}` : ''));
      return `<label class="pk-row ${isIn(r) ? 'in' : ''}" title="${esc(why.join('\n'))}"><input type="checkbox" data-pack="${esc(r.key)}" data-n="${r.n}" ${isIn(r) ? 'checked' : ''}>
        ${r.items.length ? `<img src="${esc(itemIcon(r.items[0]))}" alt="" loading="lazy">` : '<span class="pk-noimg">?</span>'}
        <span class="pk-txt"><span class="pk-name"><b>${r.n}×</b> ${r.items.length ? names : esc(r.text)}</span><span class="pk-why">${esc(why.join(' · '))}</span></span></label>`;
    };
    const html = PACK_GROUPS.map(([g, title]) => {
      const list = filas.filter((r) => r.group === g).sort((a, b) => b.n - a.n);
      return list.length ? `<div class="pk-group">${title}</div>${list.map(row).join('')}` : '';
    }).join('');
    const open = busca.length > 0 || !!(TT.settings.panels || {}).packGear;
    const vacio = busca.length ? (ropa.length ? '' : TX`<p class="muted small">Nada de este mapa coincide con «${esc(campo.value.trim())}».</p>`) : TX('<p class="muted small">Ninguna misión de la lista pide llevar algo a este mapa.</p>');
    $('#m-pack').innerHTML = (html || vacio)
      + (ropa.length ? TX`<button class="pk-gear" data-pack-gear>${open ? '▾' : '▸'} Bajas con arma o ropa especial (${ropa.length})</button>${open ? ropa.map(({ t, o }) => `<div class="pk-gearrow"><b>${esc(t.name)}</b><br>${esc(objDesc(o))}</div>`).join('') : ''}` : '');
    $('#m-pack-reset').classList.toggle('hidden', !rows.some((r) => packed[r.key]));
  }

  function sideTaskHtml({ task, objs, hidden, done, total }) {
    const tr = traderOf(task);
    const st = L.taskStatus(task);
    const folded = foldedMapTasks().includes(task.id);
    const curIds = L.mapIdsForConfig(TT.mapview.currentConfig());
    const mine = (o) => userPoints(o.id).some((u) => curIds.includes(u.map));
    return TX`<div class="mt ${hidden ? 'is-hidden' : ''} ${folded ? 'folded' : ''}" data-task="${task.id}">
      <div class="mt-head">
        <button class="mt-fold" data-fold="${task.id}" title="${folded ? TX('Desplegar objetivos') : TX('Plegar objetivos')}"><span class="chev"></span></button>
        <img src="${esc(tr.image)}" alt="">
        <div class="mt-info"><div class="mt-name" data-goto="${task.id}" title="Ver la misión">${esc(task.name)}</div>
          <div class="mt-meta"><span class="dotst ${st}"></span>${esc(tr.name)} · ${done}/${total}</div></div>
        ${done ? TX`<button class="icon-btn" data-reset="${task.id}" title="Reiniciar objetivos (si el juego reinició la misión al no hacerla en una sola incursión)">↺</button>` : ''}
        <button class="icon-btn" data-hide="${task.id}" title="${hidden ? TX('Mostrar en el mapa') : TX('Ocultar del mapa')}">${hidden ? '🚫' : '👁'}</button>
      </div>
      <div class="mt-objs">${objs.map(({ o, kind, done: d }) => TX`<div class="mt-obj ${kind ? 'loc' : 'noloc'} ${d ? 'done' : ''}" ${kind ? `data-focus="${o.id}"` : ''}>
        <input type="checkbox" data-mobj="${o.id}" ${d ? 'checked' : ''} title="Marcar como hecho">
        ${kind ? TT.icons.chip(kind) : '<span class="mi-none">·</span>'}<span>${esc(objDesc(o))}</span>
        <span class="mt-pins"><button class="mt-pin" data-pin="${o.id}" title="Marcar en el mapa dónde está este objetivo">📍</button>${mine(o) ? TX`<button class="mt-pin" data-unpin="${o.id}" title="Quitar los puntos que marcaste para este objetivo en este mapa">✕</button>` : ''}</span></div>`).join('')}</div>
    </div>`;
  }

  // Marcar a mano dónde está un objetivo: el siguiente clic en el mapa guarda el punto.
  function startPin(objId) {
    const cfg = TT.mapview.currentConfig();
    if (!cfg) return;
    const t = Object.values(TT.D.tasks).find((x) => x.objectives.some((o) => o.id === objId));
    const o = t && t.objectives.find((x) => x.id === objId);
    if (!o) return;
    const note = $('#m-pick-note');
    const done = () => note.classList.add('hidden');
    const ok = TT.mapview.pick((pos) => {
      done();
      TT.progress.points = TT.progress.points || {};
      (TT.progress.points[objId] = TT.progress.points[objId] || []).push({ map: L.mapIdsForConfig(cfg)[0], pos });
      TT.saveProgress();
      refreshMapMarkers();
      toast(TX('Punto guardado.'));
    });
    if (!ok) return;
    note.innerHTML = TX`<b>Haz clic en el mapa</b> donde está: ${esc(o.desc)}<span class="muted"> · ${TT.mapview.getFloor() ? TX`piso: ${esc(TX(TT.mapview.getFloor()))} · ` : ''}Esc para cancelar</span>`;
    note.classList.remove('hidden');
    const cancel = (e) => { if (e.key === 'Escape') { done(); document.removeEventListener('keydown', cancel); } };
    document.addEventListener('keydown', cancel);
  }

  // Salidas y tránsitos de este mapa para el panel Ruta.
  function routeExits(cfg) {
    const m = Object.values(TT.D.maps).find((x) => x.normalizedName === cfg.key);
    if (!m) return [];
    const palancas = TT.palancas.exits[cfg.key] || {}, vista = { pmc: 'expmc', scav: 'exscav', shared: 'exshared', transit: 'extransit' };
    const suyas = TT.palancas.pide[cfg.key.replace(/-21$|-dark$|^night-/, '')] || {};
    const pide = (e) => [e.nota || suyas[e.faction === 'scav' ? '' : e.nameEn], palancas[e.key] && palancas[e.key].end].filter(Boolean).join('. ');
    // id: dos salidas pueden llamarse igual (la de PMC y la de Scav de Outskirts están en lugares distintos).
    const usados = new Set(), L = [...m.extracts.map((e) => ({ tipo: e.faction === 'pmc' || e.faction === 'scav' ? e.faction : 'shared', nombre: e.name, p: e.pos, pide: pide(e), especial: !!(e.nota || suyas[e.faction === 'scav' ? '' : e.nameEn]), pasos: palancas[e.key] && palancas[e.key].steps })),
      ...m.transits.map((t) => ({ tipo: 'transit', nombre: t.name, p: t.pos, pide: '' }))].filter((s) => s.p);
    for (const s of L) { s.id = usados.has(s.nombre) ? s.nombre + '|' + s.tipo : s.nombre; usados.add(s.id); s.seVe = layerOn(vista[s.tipo]); }
    return L;
  }

  let avisoSinScav = '';
  function refreshMapMarkers() {
    const cfg = TT.mapview.currentConfig();
    if (!cfg) return;
    pintarBando();
    const { byKind, sideTasks, packTasks, containerKeys, missingNpcs } = mapContent(cfg);
    lastContainerKeys = containerKeys;
    // En Scav, un mapa sin salidas de Scav quedaría vacío sin explicación: se avisa una vez por mapa.
    const hay = (k) => !!(byKind[k] && byKind[k].length), sinScav = !layerOn('expmc') && layerOn('exscav') && !hay('exscav') && !hay('exshared') && hay('expmc') ? cfg.key : '';
    if (sinScav && sinScav !== avisoSinScav) toast(TX('Este mapa no tiene salidas de Scav. Para ver las de tu PMC, aprieta «PMC» arriba del mapa.'));
    avisoSinScav = sinScav;
    const markers = [];
    for (const k in byKind) if (k !== 'labels' && k !== 'pvp' && layerOn(k)) markers.push(...byKind[k]);
    TT.mapview.setMarkers(markers);
    TT.ruta.datos(cfg, markers, routeExits(cfg));
    refreshMapMarkers.byKind = byKind;
    refreshMapMarkers.poi = markers.filter((m) => m.kind.startsWith('q_'));
    // Para el modo seguimiento: todo lo visible menos spawns y contenedores (serían demasiados).
    refreshMapMarkers.near = markers.filter((m) => !m.kind.startsWith('spawn') && !m.kind.startsWith('c:'));
    TT.mapview.setLabels(layerOn('labels'));
    TT.mapview.setZonas([...(layerOn('pvp') ? TT.pvp.activas(cfg.key) : []), ...(layerOn('minefield') ? TT.minas(cfg).map((m) => ({ o: m.o, nivel: 2 })) : [])]);
    renderLegend(byKind, containerKeys, missingNpcs);
    renderPack(cfg, packTasks);
    refreshMapMarkers.side = packTasks;
    $('#m-task-count').textContent = sideTasks.length ? sideTasks.length : '';
    renderTraderSelect(cfg);
    $('#m-show-done').checked = !!TT.settings.mapShowDone;
    const fallback = TT.settings.mapOnlyActive && !hasActiveTasks();
    const peeked = mapPeek && TT.D.tasks[mapPeek];
    $('#m-scope-note').classList.toggle('hidden', !fallback && !peeked);
    $('#m-scope-note').innerHTML = fallback ? TX('No tienes misiones activas marcadas, así que muestro todas las disponibles. Márcalas en <b>Mi PMC</b> o conecta los logs.')
      : peeked ? TX`Mostrando también <b>${esc(peeked.name)}</b> (${L.STATUS_LABEL[L.taskStatus(peeked)].toLowerCase()}). <button class="btn small" data-peek-off="1">Quitar</button>` : '';
    $('#map-tasks').innerHTML = sideTasks.length ? sideTasks.map(sideTaskHtml).join('') : TX('<p class="muted pad-s">Nada pendiente aquí con los filtros actuales.</p>');
    const allFolded = sideTasks.length && sideTasks.every((s) => foldedMapTasks().includes(s.task.id));
    $('#m-fold-all').textContent = allFolded ? '⊞' : '⊟';
    $('#m-fold-all').title = allFolded ? TX('Desplegar todas las misiones') : TX('Plegar todas las misiones');
    $('#m-fold-all').classList.toggle('hidden', !sideTasks.length);
    const allHidden = sideTasks.length && sideTasks.every((s) => hiddenTasks().includes(s.task.id));
    $('#m-hide-all').textContent = allHidden ? '🚫' : '👁';
    $('#m-hide-all').title = allHidden ? TX('Mostrar todas en el mapa') : TX('Ocultar todas del mapa (después muestras solo las que quieras con el ojo)');
    $('#m-hide-all').classList.toggle('hidden', !sideTasks.length);
  }

  // Vendedores con misiones pendientes en este mapa, con su cantidad.
  function renderTraderSelect(cfg) {
    const ids = L.mapIdsForConfig(cfg);
    const onlyActive = effectiveOnlyActive();
    const counts = {};
    for (const t of Object.values(TT.D.tasks)) {
      if (L.isWorkingTask(t, onlyActive) && (TT.settings.mapShowDone ? taskTouchesMap : leftOnMap)(t, ids)) counts[t.trader] = (counts[t.trader] || 0) + 1;
    }
    const cur = TT.settings.mapTrader || 'all';
    const traders = Object.values(TT.D.traders).filter((t) => counts[t.id] || t.id === cur).sort((a, b) => a.order - b.order);
    $('#m-trader').innerHTML = TX`<option value="all">Todos los vendedores</option>` +
      traders.map((t) => `<option value="${t.id}" ${t.id === cur ? 'selected' : ''}>${esc(t.name)} (${counts[t.id] || 0})</option>`).join('');
  }

  function setUiHidden(hidden) {
    TT.settings.mapUiHidden = hidden;
    TT.saveSettings();
    $('#view-map').classList.toggle('ui-hidden', hidden);
    setTimeout(() => TT.mapview.invalidate(), 50);
  }

  function showOnMap(taskId, objId) {
    const t = TT.D.tasks[taskId];
    const o = objId ? t.objectives.find((x) => x.id === objId) : t.objectives.find((x) => (x.zones && x.zones.length) || (x.locs && x.locs.length));
    if (!o) return;
    const mapId = (o.zones && o.zones[0] && o.zones[0].map) || (o.locs && o.locs[0] && o.locs[0].map);
    const cfg = L.configForMapId(mapId);
    if (!cfg) return toast(TX('Ese mapa no tiene mapa interactivo.'));
    // Asegurar que la misión se vea aunque no esté activa ni el tipo de ícono visible
    mapPeek = !L.isWorkingTask(t, effectiveOnlyActive()) || L.objectiveDone(o.id) || (TT.settings.mapTrader && TT.settings.mapTrader !== 'all' && TT.settings.mapTrader !== t.trader) ? t.id : null;
    TT.settings.hiddenTasks = hiddenTasks().filter((id) => id !== t.id);
    TT.settings.mapLayers[TT.icons.questKind(o, !(o.zones && o.zones.length))] = true;
    TT.settings.mapKey = cfg.key;
    TT.saveSettings();
    switchView('map');
    refreshMapMarkers();
    setTimeout(() => TT.mapview.focusObjective(o.id), 50);
  }

  // El último mapa del registro empezó hace más de 2 horas: la captura es de otra partida que el registro no tiene.
  function mapaViejo() {
    const s = TT.sync.state.lastShot;
    return !!(s && s.mapTime && s.time - s.mapTime > 2 * 3600e3);
  }

  function shotMapConfig() {
    const nameId = TT.sync.state.currentMapNameId;
    if (!nameId || mapaViejo()) return null;
    const maps = Object.values(TT.D.maps), llano = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    // Los mapas de evento (factory_event, laboratory_event) son el mismo lugar; uno nuevo se busca por el nombre parecido.
    const id = { factory_event: 'factory4_day', laboratory_event: 'laboratory' }[nameId] || nameId;
    const m = maps.find((x) => x.nameId === id) || maps.find((x) => llano(x.nameId) === llano(id) || llano(x.normalizedName) === llano(id));
    return m ? L.configForMapId(m.id) : null;
  }

  function drawPlayer() {
    const shot = TT.sync.state.lastShot;
    const cfg = TT.mapview.currentConfig();
    const box = $('#map-player');
    if (!shot || !cfg) {
      box.innerHTML = TT.sync.state.shotsDir ? TX('📷 Haz una captura en la partida para ver tu posición.') : '';
      box.classList.toggle('hidden', !TT.sync.state.shotsDir);
      return;
    }
    box.classList.remove('hidden');
    const shotCfg = shotMapConfig();
    if (shotCfg && shotCfg.key !== cfg.key) { TT.mapview.setPlayer(null); box.textContent = TX`Tu última posición es en ${configName(shotCfg)}.`; return; }
    TT.ruta.posicion(shot.pos, TX`Donde estabas a las ${shot.time.toLocaleTimeString(TX.local)}.`);
    const track = !!TT.settings.mapTrack;
    const R = TT.settings.trackRadius || 120;
    TT.mapview.setPlayer(shot.pos, shot.rot, TX`Tu posición (${shot.time.toLocaleTimeString(TX.local)})`, track ? { area: R } : null);
    // Hacia dónde mira el jugador (para decir "a tu derecha", "atrás"…).
    let fx = 0, fz = 1;
    if (shot.rot) {
      const [qx, qy, qz, qw] = shot.rot;
      fx = 2 * (qx * qz + qw * qy);
      fz = 1 - 2 * (qx * qx + qy * qy);
    }
    const side = (dx, dz) => {
      const right = dx * fz - dz * fx, fwd = dx * fx + dz * fz;
      const ang = (Math.atan2(right, fwd) * 180) / Math.PI; // 0 = adelante, 90 = derecha
      const hour = ((Math.round(ang / 30) % 12) + 12) % 12 || 12;
      const word = Math.abs(ang) <= 30 ? TX('adelante') : Math.abs(ang) >= 150 ? TX('atrás') : ang > 0 ? TX('a tu derecha') : TX('a tu izquierda');
      return TX`${word} (las ${hour})`;
    };
    const clean = (t) => { const d = document.createElement('div'); d.innerHTML = String(t || '').replace(/<br>/g, ' · '); return d.textContent; };
    // Las marcas agrupadas de misión no traen tooltip: se usa la misión y su objetivo (campo ruta).
    const label = (m) => clean(m.tooltip || (m.ruta && m.ruta.filter(Boolean).join(': ')) || (m.group && m.group.map((g) => g.tooltip).find(Boolean)));
    // Un ícono que agrupa varios lugares: cuenta el más cercano que no se haya descartado en el panel Ruta.
    const lejos = (p) => Math.hypot(p[0] - shot.pos[0], p[2] - shot.pos[2]);
    const list = (refreshMapMarkers.near || []).map((m) => {
      const P = (m.group || []).map((g) => g.p).filter((p) => !TT.ruta.vacio(p)), p = P.length ? P.reduce((a, b) => (lejos(b) < lejos(a) ? b : a)) : m.p;
      return { m, p, d: lejos(p) };
    })
      .sort((a, b) => a.d - b.d);
    // Zona: el nombre de lugar más cercano del mapa (Water Treatment, Dorms…).
    let zone = '', zd = Infinity;
    const piso = TT.mapview.floorFor(shot.pos);
    for (const lb of cfg.labels || []) {
      // En un mapa de varias plantas, el nombre de otra planta no es donde estás.
      const pisos = TT.planos.pisosDeNombre(lb, TT.mapview.floorFor), y = shot.pos[1];
      if (pisos && !pisos.has(piso) && (y < lb.bottom - 2 || y > lb.top + 2)) continue;
      const d = Math.hypot(lb.position[0] - shot.pos[0], lb.position[1] - shot.pos[2]);
      if (d < zd) { zd = d; zone = lb.text; }
    }
    const duda = shotCfg ? '' : TX('⚠ No sé en qué mapa estás: uso el que tienes abierto. Elígelo arriba y revisa la carpeta Logs en Sincronizar.') + '<br>';
    const head = duda + `📍 ${zone && zd < 110 ? TX`Estás en <b>${esc(zone)}</b> · ` : ''}${shot.time.toLocaleTimeString(TX.local)}`;
    if (track) {
      const close = list.filter((x) => x.d <= R * 1.3).slice(0, 5);
      box.innerHTML = head + (close.length
        ? `<div class="near-list">${close.map(({ m, p, d }) => `<div class="near-row">${TT.icons.chip(m.kind)}<span class="nr-t">${esc(label(m).slice(0, 60))}</span><b>${Math.round(d)} m</b><span class="muted">${side(p[0] - shot.pos[0], p[2] - shot.pos[2])}</span></div>`).join('')}</div>`
        : TX('<div class="muted">Nada de interés cerca.</div>'));
    } else {
      const poi = list.find((x) => x.m.kind.startsWith('q_'));
      box.innerHTML = head + (poi ? TX`<br>➜ Más cercano: ${esc(label(poi.m).slice(0, 80))} · <b>${Math.round(poi.d)} m</b> ${side(poi.p[0] - shot.pos[0], poi.p[2] - shot.pos[2])}` : '');
    }
  }

  function setTrack(on) {
    TT.settings.mapTrack = on;
    TT.saveSettings();
    $('#m-track').classList.toggle('active', on);
    $('#m-fitall').classList.toggle('hidden', !on);
    $('#view-map').classList.toggle('tracking', on);
    if (on && TT.sync.state.lastShot) drawPlayer();
    else if (!on) TT.mapview.fit();
    if (on && !TT.sync.state.lastShot) toast(TX('Haz una captura con la tecla del juego (Impr Pant si no la cambiaste) para ubicarte.'));
  }

  function bindMap() {
    bindMapStrip();
    $('#map-buttons').addEventListener('click', (e) => {
      const b = e.target.closest('[data-map]');
      if (!b) return;
      mapPeek = null;
      TT.settings.mapKey = b.dataset.map;
      TT.saveSettings();
      renderMap();
    });
    $('#m-track').addEventListener('click', () => setTrack(!TT.settings.mapTrack));
    const sizeIn = $('#m-size input');
    const applySize = () => $('#map').style.setProperty('--mk', TT.settings.mapIconScale || 1);
    sizeIn.value = Math.round((TT.settings.mapIconScale || 1) * 100);
    applySize();
    sizeIn.addEventListener('input', () => { TT.settings.mapIconScale = sizeIn.value / 100; applySize(); });
    sizeIn.addEventListener('change', () => { TT.saveSettings(); TT.mapview.setLabels(layerOn('labels')); });
    $('#m-fitall').addEventListener('click', () => setTrack(false));
    $('#m-track').classList.toggle('active', !!TT.settings.mapTrack);
    $('#m-fitall').classList.toggle('hidden', !TT.settings.mapTrack);
    $('#m-select').addEventListener('change', (e) => {
      mapPeek = null;
      TT.settings.mapKey = e.target.value;
      TT.saveSettings();
      if (TT.settings.mapStyle === '3d') e.target.blur(); // si no, W A S D cambiarían de mapa
      renderMap();
    });
    // Al girar el celular (o cambiar mucho el tamaño), reajustar el mapa a la pantalla nueva.
    let wasLandscape = window.innerWidth > window.innerHeight;
    window.addEventListener('resize', () => {
      clearTimeout(bindMap.resizeTimer);
      bindMap.resizeTimer = setTimeout(() => {
        TT.mapview.invalidate();
        const landscape = window.innerWidth > window.innerHeight;
        if (landscape !== wasLandscape && currentView === 'map') {
          wasLandscape = landscape;
          if (TT.sync.state.lastShot) drawPlayer(); else TT.mapview.fit();
        }
      }, 250);
    });
    $('#m-only-floor').addEventListener('change', (e) => {
      TT.settings.mapOnlyFloor = e.target.checked;
      TT.saveSettings();
      renderFloorButtons(renderMap.floors || []);
    });
    $('#m-floors').addEventListener('click', (e) => {
      const b = e.target.closest('[data-floor]');
      if (b) TT.mapview.setFloor(b.dataset.floor);
    });
    document.addEventListener('tt-floor', () => renderFloorButtons(renderMap.floors || []));
    document.addEventListener('tt-mapa-modo', () => renderFloorButtons(renderMap.floors || []));
    // Falló o falta el mapa 3D: se vuelve a abrir con el plano abstracto.
    document.addEventListener('tt-lugar-vacio', () => { if (currentView === 'map') drawPlayer(); });
    document.addEventListener('tt-mapa-cambio', () => { mapRenderedKey = null; if (currentView === 'map') renderMap(); });
    $('#m-vista3d').addEventListener('click', (e) => {
      const b = e.target.closest('[data-v3]');
      const real = mapaReal();
      if (!b || !real) return;
      if (b.dataset.v3 === 'caminar') real.caminar();
      else if (b.dataset.v3 === 'arriba') real.arriba();
      else if (b.dataset.v3 === 'liviano') { real.ponerLiviano(!real.liviano()); renderFloorButtons(renderMap.floors || []); }
      b.blur();
    });
    // Alt + rueda del ratón: cambiar de piso sin hacer zoom.
    $('#map').addEventListener('wheel', (e) => {
      if (!e.altKey) return;
      e.preventDefault();
      e.stopPropagation();
      cycleFloor(e.deltaY > 0 ? -1 : 1);
    }, { capture: true, passive: false });
    $('#m-styles').addEventListener('click', (e) => {
      const b = e.target.closest('[data-style]');
      if (!b) return;
      if (b.dataset.style === 'falta3d') return toast(TX('Para ver este mapa en 3D, baja mapas-3d.zip de la página de Traktov y descomprímelo en la carpeta de Traktov.exe. Después reinicia el programa.'));
      TT.settings.mapStyle = b.dataset.style;
      TT.saveSettings();
      renderMap();
    });
    $('#m-bando').addEventListener('click', (e) => {
      const b = e.target.closest('[data-bando]');
      if (!b) return;
      // Apretar el que ya está encendido oculta todas las salidas.
      Object.assign(TT.settings.mapLayers, b.classList.contains('active') ? { expmc: false, exscav: false, exshared: false, extransit: false } : BANDOS[b.dataset.bando]);
      TT.saveSettings();
      refreshMapMarkers();
    });
    $('#view-map .map-wrap').addEventListener('click', (e) => {
      const t = e.target.closest('[data-panel-toggle]');
      if (!t) return;
      const p = (TT.settings.panels = TT.settings.panels || {});
      p[t.dataset.panelToggle] = p[t.dataset.panelToggle] === false;
      TT.saveSettings();
      renderPanels();
    });
    const repack = () => { TT.saveSettings(); renderPack(TT.mapview.currentConfig(), refreshMapMarkers.side || []); };
    $('#m-pack-q').addEventListener('input', () => renderPack(TT.mapview.currentConfig(), refreshMapMarkers.side || []));
    $('#m-pack').addEventListener('change', (e) => {
      const b = e.target.closest('[data-pack]');
      const cfg = TT.mapview.currentConfig();
      if (!b || !cfg) return;
      const all = (TT.settings.packed = TT.settings.packed || {});
      const mine = (all[cfg.key] = all[cfg.key] || {});
      if (b.checked) mine[b.dataset.pack] = Number(b.dataset.n); else delete mine[b.dataset.pack];
      repack();
    });
    $('#m-pack').addEventListener('click', (e) => {
      if (!e.target.closest('[data-pack-gear]')) return;
      const p = (TT.settings.panels = TT.settings.panels || {});
      p.packGear = !p.packGear;
      repack();
    });
    $('#m-pack-reset').addEventListener('click', () => {
      const cfg = TT.mapview.currentConfig();
      if (cfg && TT.settings.packed) delete TT.settings.packed[cfg.key];
      repack();
    });
    $('#m-scope').addEventListener('click', (e) => {
      const b = e.target.closest('[data-scope]');
      if (!b) return;
      mapPeek = null;
      TT.settings.mapOnlyActive = b.dataset.scope === 'active';
      TT.saveSettings();
      renderMapButtons();
      refreshMapMarkers();
    });
    $('#m-scope-note').addEventListener('click', (e) => { if (e.target.closest('[data-peek-off]')) { mapPeek = null; refreshMapMarkers(); } });
    $('#m-show-done').addEventListener('change', (e) => { TT.settings.mapShowDone = e.target.checked; TT.saveSettings(); refreshMapMarkers(); });
    $('#m-search').addEventListener('input', () => refreshMapMarkers());
    $('#m-trader').addEventListener('change', (e) => { TT.settings.mapTrader = e.target.value; TT.saveSettings(); refreshMapMarkers(); });
    $('#m-ui-hide').addEventListener('click', () => setUiHidden(true));
    $('#m-ui-show').addEventListener('click', () => setUiHidden(false));
    document.addEventListener('keydown', (e) => {
      if (currentView !== 'map' || e.ctrlKey || e.altKey || e.metaKey || /input|select|textarea/i.test(e.target.tagName)) return;
      if (e.key === 'h' || e.key === 'H') setUiHidden(!TT.settings.mapUiHidden);
    });
    $('#view-map').classList.toggle('ui-hidden', !!TT.settings.mapUiHidden);
    $('#m-legend').addEventListener('change', (e) => {
      if (e.target.matches('[data-hunt-likely]')) {
        TT.settings.huntOnlyLikely = e.target.checked;
        TT.saveSettings();
        return refreshMapMarkers();
      }
      if (e.target.matches('[data-story-now]')) {
        TT.settings.storyOnlyNow = e.target.checked;
        TT.saveSettings();
        return refreshMapMarkers();
      }
      if (!e.target.matches('[data-only-floor]')) return;
      TT.settings.mapOnlyFloor = e.target.checked;
      TT.saveSettings();
      renderFloorButtons(renderMap.floors || []);
    });
    // Se terminó de marcar en el mapa (clic, Esc u otra marca en su lugar): el botón vuelve a su texto.
    document.addEventListener('tt-marca-fin', () => {
      const b = $('#m-legend [data-pvp-mas].active');
      if (b) { b.textContent = TX('＋ Agregar zona…'); b.classList.remove('active'); }
      $('#m-pick-note').classList.add('hidden');
    });
    $('#m-legend').addEventListener('input', (e) => {
      if (!e.target.matches('[data-nombres-talla]')) return;
      TT.settings.mapNamesScale = e.target.value / 100;
      TT.saveSettings();
      TT.mapview.setLabels(true, true);
    });
    $('#m-legend').addEventListener('click', (e) => {
      if (e.target.closest('[data-only-floor]') || e.target.closest('.lg-floor')) return;
      const nom = e.target.closest('[data-nombres]');
      if (nom) {
        TT.settings.mapNames = nom.dataset.nombres;
        TT.saveSettings();
        $$('#m-legend [data-nombres]').forEach((b) => b.classList.toggle('active', b === nom));
        return TT.mapview.setLabels(true);
      }
      if (e.target.closest('.lg-nombres')) return;
      const pz = e.target.closest('[data-pvp], [data-pvp-x], [data-pvp-mas]');
      if (pz) {
        const key = TT.mapview.currentConfig().key;
        if (pz.dataset.pvp) TT.pvp.alternar(key, pz.dataset.pvp);
        else if (pz.dataset.pvpX) TT.pvp.quitar(key, pz.dataset.pvpX);
        else {
          if (TT.mapview.pick((p) => { TT.pvp.agregar(key, p); refreshMapMarkers(); })) { pz.textContent = TX('Haz clic en el centro de la zona…'); pz.classList.add('active'); }
          return;
        }
        return refreshMapMarkers();
      }
      if (e.target.closest('.lg-pvp')) return;
      if (e.target.closest('[data-hunt-add]')) return openHuntDialog();
      const he = e.target.closest('[data-hunt-edit]');
      if (he) return openHuntDialog(he.dataset.huntEdit);
      const hd = e.target.closest('[data-hunt-del]');
      if (hd) {
        TT.settings.huntItems = huntList().filter((h) => h.id !== hd.dataset.huntDel);
        TT.saveSettings();
        toast(TX`Ya no se busca: ${itemName(hd.dataset.huntDel)}`);
        return refreshMapMarkers();
      }
      if (e.target.closest('[data-legend-toggle]')) {
        TT.settings.legendOpen = !legendIsOpen();
        TT.saveSettings();
        return refreshMapMarkers();
      }
      const gt = e.target.closest('[data-group]');
      if (gt) {
        const c = (TT.settings.legendCollapsed = TT.settings.legendCollapsed || {});
        c[gt.dataset.group] = !groupCollapsed(gt.dataset.group);
        TT.saveSettings();
        return refreshMapMarkers();
      }
      const ga = e.target.closest('[data-group-all]');
      if (ga) {
        const g = LEGEND.find((x) => x.id === ga.dataset.groupAll);
        for (const k of groupKeys(g, lastContainerKeys)) TT.settings.mapLayers[k] = ga.dataset.on === '1';
        TT.saveSettings();
        return refreshMapMarkers();
      }
      const item = e.target.closest('[data-layer]');
      if (!item) return;
      TT.settings.mapLayers[item.dataset.layer] = !layerOn(item.dataset.layer);
      TT.saveSettings();
      refreshMapMarkers();
    });
    bindLegendDrag();
    TT.paneles.iniciar();
    // Ocultar o mostrar de una vez todas las misiones de la lista (las de este mapa con los filtros actuales).
    $('#m-hide-all').addEventListener('click', () => {
      const ids = $$('#map-tasks .mt').map((el) => el.dataset.task);
      const allHidden = ids.length && ids.every((id) => hiddenTasks().includes(id));
      TT.settings.hiddenTasks = allHidden ? hiddenTasks().filter((id) => !ids.includes(id)) : [...new Set([...hiddenTasks(), ...ids])];
      TT.saveSettings();
      refreshMapMarkers();
      toast(allHidden ? TX('Todas las misiones visibles en el mapa.') : TX('Oculté todas: activa con el 👁 de cada una las que quieras ver.'));
    });
    $('#m-fold-all').addEventListener('click', () => {
      const ids = $$('#map-tasks .mt').map((el) => el.dataset.task);
      const allFolded = ids.length && ids.every((id) => foldedMapTasks().includes(id));
      TT.settings.foldedMapTasks = allFolded ? foldedMapTasks().filter((id) => !ids.includes(id)) : [...new Set([...foldedMapTasks(), ...ids])];
      TT.saveSettings();
      refreshMapMarkers();
    });
    $('#map-tasks').addEventListener('click', (e) => {
      if (e.target.matches('[data-mobj]')) return;
      const pin = e.target.closest('[data-pin]');
      if (pin) return startPin(pin.dataset.pin);
      const unpin = e.target.closest('[data-unpin]');
      if (unpin) {
        const ids = L.mapIdsForConfig(TT.mapview.currentConfig());
        TT.progress.points[unpin.dataset.unpin] = userPoints(unpin.dataset.unpin).filter((u) => !ids.includes(u.map));
        if (!TT.progress.points[unpin.dataset.unpin].length) delete TT.progress.points[unpin.dataset.unpin];
        TT.saveProgress();
        return refreshMapMarkers();
      }
      const fd = e.target.closest('[data-fold]');
      if (fd) {
        const list = foldedMapTasks();
        const i = list.indexOf(fd.dataset.fold);
        if (i === -1) list.push(fd.dataset.fold); else list.splice(i, 1);
        TT.saveSettings();
        return refreshMapMarkers();
      }
      const rs = e.target.closest('[data-reset]');
      if (rs) return resetTaskObjectives(rs.dataset.reset);
      const h = e.target.closest('[data-hide]');
      if (h) {
        const list = hiddenTasks();
        const i = list.indexOf(h.dataset.hide);
        if (i === -1) list.push(h.dataset.hide); else list.splice(i, 1);
        TT.saveSettings();
        return refreshMapMarkers();
      }
      const g = e.target.closest('[data-goto]');
      if (g) return gotoTask(g.dataset.goto);
      const f = e.target.closest('[data-focus]');
      if (f) TT.mapview.focusObjective(f.dataset.focus);
    });
    $('#map-tasks').addEventListener('change', (e) => {
      const id = e.target.dataset.mobj;
      if (!id) return;
      L.toggleObjective(id, e.target.checked);
      const card = e.target.closest('[data-task]');
      if (card) refreshQuestCard(card.dataset.task);
      renderItems();
      renderMapButtons();
      refreshMapMarkers();
    });
  }

  // ---------- Hideout ----------
  const stationName = (id) => (TT.D.hideout.find((s) => s.id === id) || {}).name || '?';
  const stationMax = (s) => Math.max(0, ...s.levels.map((l) => l.level));
  let selectedStation = null;

  function levelReqsHtml(lv) {
    const rows = [];
    for (const r of lv.stations) {
      const ok = (TT.progress.hideout[r.station] || 0) >= r.level;
      rows.push(TX`<div class="ri ${ok ? 'ok' : ''}">${ok ? '✔' : '⬜'} ${esc(stationName(r.station))} nivel ${r.level}</div>`);
    }
    for (const r of lv.traders) {
      const ok = L.traderLevel(r.trader) >= r.value;
      rows.push(`<div class="ri ${ok ? 'ok' : ''}">👤 ${esc((TT.D.traders[r.trader] || {}).name)} LL${r.value}</div>`);
    }
    for (const r of lv.skills) rows.push(TX`<div class="ri">📈 ${esc(r.name)} nivel ${r.level}</div>`);
    for (const r of lv.items) {
      const have = TT.progress.owned[r.item] || 0;
      rows.push(`<div class="ri ${have >= r.count ? 'ok' : ''}"><img src="${esc(itemIcon(r.item))}" alt="" loading="lazy"> ${r.count.toLocaleString(TX.local)} × ${esc(itemName(r.item))}${r.fir ? '<span class="tag fir">FIR</span>' : ''}<span class="ri-have">${have ? TX`tienes ${have}` : ''}</span></div>`);
    }
    return rows.join('') || TX('<div class="muted">Sin requisitos</div>');
  }

  // ¿Se cumplen los requisitos de módulos y comerciantes del siguiente nivel? (los ítems no cuentan)
  function canBuildNext(s) {
    const next = s.levels.find((l) => l.level === (TT.progress.hideout[s.id] || 0) + 1);
    if (!next) return false;
    return next.stations.every((r) => (TT.progress.hideout[r.station] || 0) >= r.level) && next.traders.every((r) => L.traderLevel(r.trader) >= r.value);
  }

  function renderHideoutCards() {
    $('#hideout-grid').innerHTML = TT.D.hideout.map((s) => {
      const cur = TT.progress.hideout[s.id] || 0;
      const max = stationMax(s);
      const next = s.levels.find((l) => l.level === cur + 1);
      const reqs = next ? TX`<div class="muted">Para nivel ${next.level}:</div>${levelReqsHtml(next)}
          <div class="q-actions"><button class="btn small primary" data-upgrade="${s.id}">Mejorar a nivel ${next.level}</button></div>` : TX('<div class="muted">Nivel máximo ✔</div>');
      const opts = Array.from({ length: max + 1 }, (_, i) => `<option value="${i}" ${i === cur ? 'selected' : ''}>${i === 0 ? TX('Sin construir') : TX('Nivel ') + i}</option>`).join('');
      return `<div class="station ${cur >= max ? 'maxed' : ''}">
        <div class="st-head"><img src="${esc(s.image)}" alt="" loading="lazy"><div class="st-name">${esc(s.name)}</div>
        <select data-station="${s.id}">${opts}</select></div>
        <div class="st-reqs">${reqs}</div></div>`;
    }).join('');
  }

  // Plano del búnker (forma del hideout del juego): ala oeste, sala norte, pasillo sur y la entrada en rombos.
  const PLAN_POS = {
    'shooting-range': [317, 72], workbench: [367, 145], lavatory: [271, 165], 'weapon-rack': [317, 215], 'intelligence-center': [367, 265],
    stash: [271, 305], 'bitcoin-farm': [367, 352], vents: [271, 422], illumination: [367, 422],
    'hall-of-fame': [471, 145], gym: [716, 120], 'gear-rack': [471, 305],
    'water-collector': [451, 405], 'booze-generator': [531, 405], 'defective-wall': [601, 405], medstation: [671, 405], 'rest-space': [751, 405],
    library: [801, 460], 'solar-power': [331, 500], generator: [401, 500], 'nutrition-unit': [531, 500], 'air-filtering-unit': [626, 500], heating: [726, 500],
    'scav-case': [237, 572], security: [133, 642], 'cultist-circle': [296, 646],
  };
  // Paredes: contorno exterior + tabiques interiores (con huecos de puerta).
  const PLAN_WALLS = [
    'M235,440 V32 H405 V65 H800 V365 H840 V535 H330 L298,566 L377,644 L294,724 L218,646 L150,712 L57,616 Z',
    'M405,65 V365 H588', 'M612,365 H800',
    'M218,646 L262,602', 'M284,580 L298,566',
  ];

  const hexPoints = (cx, cy, r) => Array.from({ length: 6 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 3;
    return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  }).join(' ');

  function stationState(s) {
    const cur = TT.progress.hideout[s.id] || 0;
    const max = stationMax(s);
    if (cur >= max) return 'maxed';
    if (canBuildNext(s)) return 'ready';
    return cur > 0 ? 'built' : 'blocked';
  }

  const TINT_DEFS = `<filter id="tint-green"><feColorMatrix type="matrix" values="0 0 0 0 0.55  0 0 0 0 0.83  0 0 0 0 0.24  0 0 0 1 0"/></filter>
    <filter id="tint-grey"><feColorMatrix type="matrix" values="0 0 0 0 0.5  0 0 0 0 0.5  0 0 0 0 0.46  0 0 0 1 0"/></filter>
    <filter id="tint-white"><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0"/></filter>`;

  function renderHideoutMap() {
    let extra = 0;
    const hexes = TT.D.hideout.map((s) => {
      const [cx, cy] = PLAN_POS[s.normalizedName] || [560 + (extra % 3) * 70, 160 + Math.floor(extra++ / 3) * 70];
      const st = stationState(s);
      const sel = selectedStation === s.id;
      const tint = sel ? 'tint-white' : st === 'blocked' ? 'tint-grey' : 'tint-green';
      return `<g class="hx hx-${st} ${sel ? 'sel' : ''}" data-hnode="${s.id}">
        <polygon points="${hexPoints(cx, cy, 22)}"/>
        <image href="${esc(s.image)}" x="${cx - 13}" y="${cy - 13}" width="26" height="26" filter="url(#${tint})"/>
      </g>`;
    }).join('');
    $('#hideout-canvas').innerHTML = `<svg class="plan" viewBox="30 10 840 730" xmlns="http://www.w3.org/2000/svg">
        <defs>${TINT_DEFS}<pattern id="plan-grid" width="50" height="50" patternUnits="userSpaceOnUse"><path d="M50 0H0V50" fill="none" stroke="#191b17" stroke-width="1"/></pattern></defs>
        <rect x="0" y="0" width="900" height="760" fill="url(#plan-grid)"/>
        ${PLAN_WALLS.map((d) => `<path class="plan-wall" d="${d}"/>`).join('')}
        ${hexes}
      </svg><div id="hx-tip" class="hx-tip hidden"></div>`;
    renderStationDetail();
  }

  const fmtTime = (sec) => {
    if (!sec) return TX('Instantáneo');
    const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
    return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
  };
  const fmtRub = (n) => '≈ ' + Math.round(n).toLocaleString(TX.local) + ' ₽';
  const fmtBonus = (b) => {
    const v = Math.abs(b.value) <= 1 && b.value !== 0 && !Number.isInteger(b.value) ? `${b.value > 0 ? '+' : ''}${Math.round(b.value * 100)}%` : `${b.value > 0 ? '+' : ''}${b.value}`;
    return `${esc(b.name)}${b.skill ? ` (${esc(b.skill)})` : ''}: <b>${v}</b>`;
  };

  function levelCardHtml(s, lv, cur) {
    const built = lv.level <= cur;
    const isNext = lv.level === cur + 1;
    const stOk = lv.stations.every((r) => (TT.progress.hideout[r.station] || 0) >= r.level) && lv.traders.every((r) => L.traderLevel(r.trader) >= r.value);
    const state = built ? 'built' : isNext ? (stOk ? 'next' : 'locked') : 'later';
    const cost = lv.items.reduce((t, r) => t + ((TT.D.items[r.item] || {}).p || 0) * r.count, 0);
    const reqs = [];
    for (const r of lv.stations) {
      const so = TT.D.hideout.find((x) => x.id === r.station);
      const ok = (TT.progress.hideout[r.station] || 0) >= r.level;
      reqs.push(`<div class="lc-req ${ok ? 'ok' : ''}">${so ? `<img src="${esc(so.image)}" alt="">` : ''}${esc(stationName(r.station))} ${r.level}</div>`);
    }
    for (const r of lv.traders) reqs.push(`<div class="lc-req ${L.traderLevel(r.trader) >= r.value ? 'ok' : ''}">👤 ${esc((TT.D.traders[r.trader] || {}).name)} LL${r.value}</div>`);
    for (const r of lv.skills) reqs.push(`<div class="lc-req">📈 ${esc(r.name)} ${r.level}</div>`);
    const MONEY = { '5449016a4bdc2d6f028b456f': '₽', '5696686a4bdc2da3298b456a': '$', '569668774bdc2da2298b4568': '€' };
    const money = lv.items.filter((r) => MONEY[r.item]).map((r) => `<div class="lc-money">${r.count.toLocaleString(TX.local)} ${MONEY[r.item]}</div>`).join('');
    const items = lv.items.filter((r) => !MONEY[r.item]).map((r) => {
      const have = TT.progress.owned[r.item] || 0;
      return TX`<div class="lc-item ${have >= r.count ? 'ok' : ''}" title="${esc(itemName(r.item))}${r.fir ? ' (FIR)' : ''} · tienes ${have}">
        <img src="${esc(itemIcon(r.item))}" alt="">${r.fir ? '<span class="lc-fir">FIR</span>' : ''}<span class="lc-n">×${r.count.toLocaleString(TX.local)}</span></div>`;
    }).join('');
    return TX`<div class="lcard lc-${state}">
      <div class="lc-head"><svg viewBox="0 0 60 60" class="lc-hex"><defs>${TINT_DEFS}</defs><polygon points="${hexPoints(30, 30, 26)}"/><image href="${esc(s.image)}" x="16" y="16" width="28" height="28" filter="url(#${state === 'built' ? 'tint-green' : state === 'locked' ? 'tint-grey' : 'tint-white'})"/><text x="44" y="56" class="lc-hex-n">${String(lv.level).padStart(2, '0')}</text></svg>
        <div><div class="lc-lvl">Nivel ${lv.level}</div><div class="lc-name">${esc(s.name)}</div></div>
        <span class="lc-state">${{ built: TX('Construido'), next: TX('Puedes construirlo'), locked: TX('Faltan requisitos'), later: TX('Más adelante') }[state]}</span></div>
      <div class="lc-row"><span class="muted">Tiempo de construcción:</span> ${fmtTime(lv.time)}</div>
      ${lv.bonuses && lv.bonuses.length ? TX`<div class="lc-sec">Bonificaciones</div><ul class="lc-bonus">${lv.bonuses.map((b) => `<li>${fmtBonus(b)}</li>`).join('')}</ul>` : ''}
      ${reqs.length || items || money ? TX`<div class="lc-sec">Requiere</div>${money}${reqs.join('')}${items ? `<div class="lc-items">${items}</div>` : ''}` : ''}
      ${cost ? TX`<div class="lc-row lc-cost"><span class="muted">Costo total aproximado:</span> ${fmtRub(cost)}</div>` : ''}
      <div class="lc-actions">${built
        ? TX`<button class="btn small" data-setlevel="${lv.level - 1}">Destruir</button>`
        : TX`<button class="btn small ${state === 'next' ? 'primary' : ''}" data-setlevel="${lv.level}">Construir</button>`}</div>
    </div>`;
  }

  function renderStationDetail() {
    const s = TT.D.hideout.find((x) => x.id === selectedStation);
    const box = $('#hideout-detail');
    if (!s) {
      box.innerHTML = TX`<p class="muted">Pasa el mouse por un módulo para ver su nivel; haz clic para ver qué necesita cada nivel y marcarlo.</p>
        <div class="h-legend"><span><i class="hl-hex ready"></i>Puedes construirlo</span><span><i class="hl-hex built"></i>Construido (con nivel)</span><span><i class="hl-hex maxed"></i>Nivel máximo</span><span><i class="hl-hex blocked"></i>Faltan requisitos</span></div>`;
      return;
    }
    const cur = TT.progress.hideout[s.id] || 0;
    box.innerHTML = s.levels.map((lv) => levelCardHtml(s, lv, cur)).join('');
  }

  function hexTip(e) {
    const g = e.target.closest('[data-hnode]');
    const tip = $('#hx-tip');
    if (!tip) return;
    if (!g) { tip.classList.add('hidden'); return; }
    const s = TT.D.hideout.find((x) => x.id === g.dataset.hnode);
    const cur = TT.progress.hideout[s.id] || 0;
    const max = stationMax(s);
    const next = s.levels.find((l) => l.level === cur + 1);
    const missing = next ? next.stations.filter((r) => (TT.progress.hideout[r.station] || 0) < r.level).map((r) => `${stationName(r.station)} ${r.level}`) : [];
    tip.innerHTML = TX`<b>${esc(s.name)}</b><br>Nivel ${cur} de ${max}${next ? `<br>${missing.length ? TX`Falta: ${esc(missing.join(', '))}` : TX`<span class="ok-txt">Puedes construir el nivel ${next.level}</span>`}` : TX('<br>Completo')}`;
    const wrap = $('#hideout-canvas').getBoundingClientRect();
    const r = g.getBoundingClientRect();
    tip.style.left = (r.left - wrap.left + r.width / 2) + 'px';
    tip.style.top = (r.top - wrap.top - 8) + 'px';
    tip.classList.remove('hidden');
  }

  function renderHideout() {
    const view = TT.settings.hideoutView || 'map';
    if (!selectedStation) {
      const first = TT.D.hideout.find((x) => canBuildNext(x));
      selectedStation = first ? first.id : null;
    }
    $$('#h-view [data-hview]').forEach((b) => b.classList.toggle('active', b.dataset.hview === view));
    $('#hideout-map').classList.toggle('hidden', view !== 'map');
    $('#hideout-grid').classList.toggle('hidden', view !== 'cards');
    if (view === 'map') renderHideoutMap(); else renderHideoutCards();
  }

  function bindHideout() {
    $('#hideout-canvas').addEventListener('mousemove', hexTip);
    $('#hideout-canvas').addEventListener('mouseleave', () => { const t = $('#hx-tip'); if (t) t.classList.add('hidden'); });
    $('#h-view').addEventListener('click', (e) => {
      const b = e.target.closest('[data-hview]');
      if (!b) return;
      TT.settings.hideoutView = b.dataset.hview;
      TT.saveSettings();
      renderHideout();
    });
    const setLevel = (id, lvl) => {
      TT.progress.hideout[id] = lvl;
      TT.saveProgress();
      renderHideout(); renderItems();
    };
    $('#hideout-grid').addEventListener('change', (e) => {
      if (e.target.dataset.station) setLevel(e.target.dataset.station, Number(e.target.value));
    });
    $('#view-hideout').addEventListener('click', (e) => {
      const n = e.target.closest('[data-hnode]');
      if (n) { selectedStation = n.dataset.hnode; return renderHideoutMap(); }
      const sl = e.target.closest('[data-setlevel]');
      if (sl && selectedStation) return setLevel(selectedStation, Math.max(0, Number(sl.dataset.setlevel)));
      const b = e.target.closest('[data-upgrade]');
      if (b) setLevel(b.dataset.upgrade, (TT.progress.hideout[b.dataset.upgrade] || 0) + 1);
    });
  }

  // ---------- Ítems ----------
  function itemTotals(n) {
    const src = TT.settings.itemFilters.source;
    const firOnly = TT.settings.itemFilters.firOnly;
    let need = 0, fir = 0;
    if (src !== 'hideout') { need += n.questFir + (firOnly ? 0 : n.quest); fir += n.questFir; }
    if (src !== 'quest') { need += n.hideoutFir + (firOnly ? 0 : n.hideout); fir += n.hideoutFir; }
    return { need, fir };
  }

  function itemCardHtml(n) {
    const { need, fir } = itemTotals(n);
    const have = TT.progress.owned[n.id] || 0;
    const parts = [];
    if (TT.settings.itemFilters.source !== 'hideout' && n.quest + n.questFir) parts.push(TX`Misiones: ${(n.quest + n.questFir).toLocaleString(TX.local)}${n.questFir ? ` (${n.questFir.toLocaleString(TX.local)} FIR)` : ''}`);
    if (TT.settings.itemFilters.source !== 'quest' && n.hideout + n.hideoutFir) parts.push(`Hideout: ${(n.hideout + n.hideoutFir).toLocaleString(TX.local)}${n.hideoutFir ? ` (${n.hideoutFir} FIR)` : ''}`);
    return `<div class="it ${have >= need ? 'complete' : ''}" data-item="${n.id}">
      <img src="${esc(itemIcon(n.id))}" alt="" loading="lazy">
      <div class="it-body"><div class="it-name" title="${esc(itemName(n.id))}">${esc(itemName(n.id))}${fir ? '<span class="tag fir">FIR</span>' : ''}</div>
        <div class="it-need">${parts.join(' · ')}</div>
        <div class="it-uses" title="${esc(n.uses.join('\n'))}">${esc(n.uses.join(' · '))}</div>
        <div class="it-count"><button class="btn" data-d="-1">−</button><input type="number" min="0" value="${have}"><span class="muted">/ ${need.toLocaleString(TX.local)}</span><button class="btn" data-d="1">+</button></div>
      </div></div>`;
  }

  function renderItems() {
    const f = TT.settings.itemFilters;
    const q = f.search.trim().toLowerCase();
    const list = L.neededItems().filter((n) => {
      const { need } = itemTotals(n);
      if (!need) return false;
      if (f.firOnly && !(n.questFir + n.hideoutFir)) return false;
      if (f.hideDone && (TT.progress.owned[n.id] || 0) >= need) return false;
      if (q && !itemName(n.id).toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => itemTotals(b).need - itemTotals(a).need || itemName(a.id).localeCompare(itemName(b.id)));
    $('#item-count').textContent = TX`${list.length} ítems`;
    $('#item-grid').innerHTML = list.length ? list.map(itemCardHtml).join('') : TX('<div class="empty">No te falta ningún ítem con estos filtros.</div>');
  }

  function bindItems() {
    $('#i-source').value = TT.settings.itemFilters.source;
    $('#i-search').value = TT.settings.itemFilters.search;
    $('#i-fir').checked = TT.settings.itemFilters.firOnly;
    $('#i-hide-done').checked = TT.settings.itemFilters.hideDone;
    const onFilter = () => {
      Object.assign(TT.settings.itemFilters, { source: $('#i-source').value, search: $('#i-search').value, firOnly: $('#i-fir').checked, hideDone: $('#i-hide-done').checked });
      TT.saveSettings();
      renderItems();
    };
    ['#i-source', '#i-fir', '#i-hide-done'].forEach((s) => $(s).addEventListener('change', onFilter));
    $('#i-search').addEventListener('input', onFilter);
    const setOwned = (card, value) => {
      const id = card.dataset.item;
      TT.progress.owned[id] = Math.max(0, Math.min(1e12, Math.trunc(value) || 0));
      TT.saveProgress();
      const n = L.neededItems().find((x) => x.id === id);
      if (n) {
        const { need } = itemTotals(n);
        card.classList.toggle('complete', TT.progress.owned[id] >= need);
        card.querySelector('input').value = TT.progress.owned[id];
      }
    };
    $('#item-grid').addEventListener('click', (e) => {
      const b = e.target.closest('[data-d]');
      if (!b) return;
      const card = b.closest('[data-item]');
      setOwned(card, (TT.progress.owned[card.dataset.item] || 0) + Number(b.dataset.d));
    });
    $('#item-grid').addEventListener('change', (e) => {
      if (e.target.type !== 'number') return;
      setOwned(e.target.closest('[data-item]'), Number(e.target.value));
    });
  }

  // ---------- Mi PMC ----------
  function renderPmc() {
    $('#pmc-name').value = TT.progress.name || '';
    $('#pmc-level').value = TT.progress.level;
    $('#pmc-faction').value = TT.progress.faction;
    const traders = Object.values(TT.D.traders).filter((t) => t.hasTasks).sort((a, b) => a.order - b.order);
    $('#pmc-traders').innerHTML = traders.map((t) => `<div class="tl"><img src="${esc(t.image)}" alt=""><span>${esc(t.name)}</span>
      <select data-trader-ll="${t.id}">${[1, 2, 3, 4].map((n) => `<option value="${n}" ${L.traderLevel(t.id) === n ? 'selected' : ''}>LL${n}</option>`).join('')}</select></div>`).join('');
    const counts = { active: 0, completed: 0, available: 0 };
    for (const t of Object.values(TT.D.tasks)) { const st = L.taskStatus(t); if (st in counts) counts[st]++; }
    $('#pmc-summary').textContent = TX`${counts.active} activas · ${counts.available} disponibles · ${counts.completed} completadas`;
    $('#scan-auto').checked = !!TT.settings.scanAuto;
    renderCero();
  }

  // ---------- Empezar de cero (temporada nueva, prestigio o reinicio) ----------
  const enTemporada = () => TT.settings.mode === 'pvp-season';
  const modoNombre = () => (enTemporada() ? TX('PvP Temporada') : TT.settings.mode === 'pve' ? 'PvE' : 'PvP');
  const claveCopia = () => 'tt-respaldo-' + TT.settings.mode;
  const conAvance = (p) => !!p && (p.level > 1 || ['tasks', 'objectives', 'traders', 'hideout', 'owned', 'story'].some((k) => Object.keys(p[k] || {}).some((id) => k !== 'tasks' || !(TT.D.tasks[id] || {}).prestigio)));

  function renderCero() {
    const copia = TT.ls.get(claveCopia(), null);
    $('#pmc-cero').textContent = TX`Reiniciar mi perfil ${modoNombre()}`;
    $('#pmc-cero-nota').textContent = enTemporada()
      ? TX`Borra misiones, nivel, lealtades, hideout e ítems de tu perfil de temporada. Lo que hayas hecho en la temporada ${TT.temporada.n} se vuelve a marcar solo desde los registros del juego. Tus otros perfiles no cambian.`
      : TX`Borra misiones, nivel, lealtades, hideout e ítems de tu perfil ${modoNombre()}. Tus otros perfiles no cambian.`;
    $('#pmc-volver').classList.toggle('hidden', !copia);
    if (copia) $('#pmc-volver').textContent = TX`Recuperar el perfil del ${new Date(copia.fecha).toLocaleDateString(TX.local)}`;
    const avisar = enTemporada() && conAvance(TT.progress) && TT.progress.temporada !== TT.temporada.n;
    if ($('#aviso-temporada').classList.toggle('hidden', !avisar) !== renderCero.oculto) { renderCero.oculto = !avisar; window.dispatchEvent(new Event('resize')); } // el mapa se reacomoda
    if (avisar) $('#aviso-temporada-texto').textContent = TX`Empezó la temporada ${TT.temporada.n}. Tu perfil de temporada todavía tiene los datos de la anterior.`;
  }

  // Guarda ya mismo en el programa, sin esperar el guardado agrupado.
  const guardarEnPrograma = (modo, p) => (TT.remote.hasBackend()
    ? fetch(progressUrl(modo), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) }).catch(() => {}) : null);

  // Cambia el perfil entero. Los datos que el nuevo no trae quedan vacíos: si no, otra ventana los conservaría.
  async function ponerPerfil(p) {
    for (const k of Object.keys(TT.progress)) if (!(k in p)) p[k] = Array.isArray(TT.progress[k]) ? [] : TT.progress[k] && typeof TT.progress[k] === 'object' ? {} : null;
    TT.progress = p;
    TT.saveProgress();
    if (TT.remote.hasBackend()) await applyLogSnapshot();
    await guardarEnPrograma(TT.settings.mode, TT.progress);
    renderAll();
  }

  async function empezarDeCero() {
    if (!confirm(TX`¿Reiniciar tu perfil ${modoNombre()}? Se guarda una copia y puedes recuperarla en Mi PMC.`)) return;
    const viejo = TT.progress, modo = TT.settings.mode;
    // Con solo el nivel puesto no se pisa una copia anterior: ahí puede estar el perfil completo.
    if (conAvance(viejo) && (conAvance(Object.assign({}, viejo, { level: 1 })) || !TT.ls.get(claveCopia(), null))) {
      TT.ls.set(claveCopia(), { fecha: Date.now(), progress: viejo });
      await guardarEnPrograma(modo + '-antes', viejo); // copia también en la carpeta del programa
    }
    if (TT.settings.mode !== modo) return;
    const nuevo = { name: viejo.name || '', level: 1, faction: viejo.faction, traders: {}, tasks: {}, objectives: {}, hideout: {}, owned: {}, story: {}, appliedEvents: [], points: viejo.points || {}, logsByMode: true };
    if (enTemporada()) nuevo.temporada = TT.temporada.n;
    else {
      nuevo.desde = Math.floor(Date.now() / 1000);
      // Los prestigios ya logrados no se pierden al reiniciar el perfil del juego.
      for (const t of Object.values(TT.D.tasks)) if (t.prestigio && viejo.tasks[t.id] === 'completed') nuevo.tasks[t.id] = 'completed';
    }
    await ponerPerfil(nuevo);
    toast(TX`Listo: tu perfil ${modoNombre()} empieza de cero. Pon tu nivel en Mi PMC.`);
  }

  async function recuperarPerfil() {
    const copia = TT.ls.get(claveCopia(), null);
    if (!copia || !confirm(TX`¿Volver al perfil ${modoNombre()} del ${new Date(copia.fecha).toLocaleDateString(TX.local)}? Reemplaza el actual.`)) return;
    localStorage.removeItem(claveCopia());
    await ponerPerfil(copia.progress);
    toast(TX('Perfil recuperado.'));
  }

  let scanFound = [];
  // Cuántas misiones aportó cada imagen leída (desde la última vez que se aplicó o descartó la lista).
  let scanLog = [];
  // auto: captura hecha con la tecla del juego. Puede ser de cualquier menú: solo se cambia de pestaña si trae algo nuevo.
  async function runScan(blobs, auto) {
    if (!blobs.length) return;
    const status = $('#scan-status'), modo = TT.settings.mode;
    try {
      for (let i = 0; i < blobs.length; i++) {
        const found = await TT.scanner.scan([blobs[i]], (m) => (status.textContent = blobs.length > 1 ? TX`Imagen ${i + 1} de ${blobs.length}: ${m}` : m));
        if (TT.settings.mode !== modo) { status.textContent = ''; return; } // cambió el perfil mientras se leía
        if (auto && currentView !== 'pmc') {
          const nuevas = found.filter((f) => !['active', 'completed'].includes(L.taskStatus(TT.D.tasks[f.id])));
          if (!nuevas.length) {
            status.textContent = '';
            if (found.length) toast(TX('Captura leída: sus misiones ya estaban marcadas.'));
            return;
          }
          switchView('pmc');
          setTimeout(() => $('#scan-results').scrollIntoView({ block: 'center' }), 50);
        }
        const known = new Set(scanFound.map((f) => f.id));
        const fresh = found.filter((f) => !known.has(f.id));
        scanFound.push(...fresh);
        const time = new Date().toLocaleTimeString(TX.local, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
        scanLog.push({ n: scanLog.length + 1, time, found: found.length, added: fresh.length });
      }
      const last = scanLog[scanLog.length - 1];
      status.textContent = last.found ? '' : TX('No reconocí ninguna misión en la última imagen. Prueba con una captura más grande o más nítida de la lista de Tareas.');
      renderScanResults();
    } catch (e) {
      status.textContent = TX('Error al leer la imagen: ') + e.message;
    }
  }

  // Resumen arriba de la lista: lo que sumó cada imagen y cuántas van por vendedor.
  function scanSummary() {
    if (!scanLog.length) return '';
    const imgs = scanLog.map((l) => TX`<li><b>Imagen ${l.n}</b> <span class="muted">(${esc(l.time)})</span>: ${l.found ? TX`${l.found} detectadas, <b>+${l.added} ${l.added === 1 ? TX('nueva') : TX('nuevas')}</b>${l.found > l.added ? TX` · ${l.found - l.added} ${l.found - l.added === 1 ? TX('ya estaba') : TX('ya estaban')} en la lista` : ''}` : TX('ninguna misión reconocida')}</li>`).join('');
    const per = new Map();
    for (const f of scanFound) {
      const name = traderOf(TT.D.tasks[f.id]).name;
      per.set(name, (per.get(name) || 0) + 1);
    }
    const chips = [...per.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => `<span class="scan-chip">${esc(name)} <b>${n}</b></span>`).join('');
    return TX`<div class="scan-sum"><ul class="scan-imgs">${imgs}</ul>
      <div class="scan-per"><span class="muted">En la lista: <b>${scanFound.length}</b> misiones ·</span> ${chips}</div></div>`;
  }

  function renderScanResults() {
    if (!scanFound.length) { $('#scan-results').innerHTML = scanSummary(); return; }
    const rows = scanFound.map((f) => {
      const t = TT.D.tasks[f.id];
      const st = L.taskStatus(t);
      return TX`<li><input type="checkbox" data-scan="${f.id}" checked><span class="sn">${esc(t.name)} <span class="muted">· ${esc(traderOf(t).name)} · ahora: ${L.STATUS_LABEL[st]}</span></span>
        <select data-scan-st="${f.id}"><option value="active">Activa</option><option value="completed">Completada</option></select></li>`;
    }).join('');
    $('#scan-results').innerHTML = TX`${scanSummary()}<ul class="scan-list">${rows}</ul>
      <div class="row"><button id="scan-apply" class="btn primary">Aplicar</button><button id="scan-clear" class="btn">Descartar</button></div>`;
  }

  function bindPmc() {
    $('#pmc-cero').addEventListener('click', empezarDeCero);
    $('#aviso-temporada-cero').addEventListener('click', empezarDeCero);
    $('#pmc-volver').addEventListener('click', recuperarPerfil);
    $('#aviso-temporada-ok').addEventListener('click', () => { TT.progress.temporada = TT.temporada.n; TT.saveProgress(); renderCero(); });
    $('#pmc-name').addEventListener('change', (e) => { TT.progress.name = e.target.value.trim(); TT.saveProgress(); });
    $('#pmc-level').addEventListener('change', (e) => { $('#p-level').value = e.target.value; $('#p-level').dispatchEvent(new Event('change')); e.target.value = TT.progress.level; });
    $('#pmc-faction').addEventListener('change', (e) => { $('#p-faction').value = e.target.value; $('#p-faction').dispatchEvent(new Event('change')); });
    $('#pmc-traders').addEventListener('change', (e) => {
      const id = e.target.dataset.traderLl;
      if (!id) return;
      TT.progress.traders[id] = Number(e.target.value);
      TT.saveProgress();
      afterProgressChange();
    });
    $('#scan-auto').addEventListener('change', (e) => { TT.settings.scanAuto = e.target.checked; TT.saveSettings(); });
    const drop = $('#scan-drop');
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('over');
      runScan([...e.dataTransfer.files].filter((f) => f.type.startsWith('image/')));
    });
    $('#scan-files').addEventListener('change', (e) => { runScan([...e.target.files]); e.target.value = ''; });
    document.addEventListener('paste', (e) => {
      if (currentView !== 'pmc') return;
      const items = (e.clipboardData && e.clipboardData.items) || [];
      const imgs = [...items].filter((i) => i.type.startsWith('image/')).map((i) => i.getAsFile());
      if (imgs.length) { e.preventDefault(); runScan(imgs); }
    });
    $('#scan-results').addEventListener('click', (e) => {
      if (e.target.id === 'scan-clear') { scanFound = []; scanLog = []; renderScanResults(); $('#scan-status').textContent = ''; return; }
      if (e.target.id !== 'scan-apply') return;
      let n = 0, cascaded = 0;
      for (const cb of $$('[data-scan]')) {
        if (!cb.checked) continue;
        const st = document.querySelector(`[data-scan-st="${cb.dataset.scan}"]`).value;
        if (TT.progress.tasks[cb.dataset.scan] === 'completed' && st === 'active') continue;
        cascaded += L.setTaskStatus(cb.dataset.scan, st);
        n++;
      }
      scanFound = [];
      scanLog = [];
      renderScanResults();
      $('#scan-status').textContent = TX`Listo: ${n} misiones actualizadas y ${cascaded} misiones previas marcadas como completadas.`;
      afterProgressChange();
    });
  }

  // ---------- Sincronizar ----------
  function renderSync() {
    const s = TT.sync.state;
    $('#sync-unsupported').classList.toggle('hidden', TT.sync.supported);
    $('#s-logs-status').textContent = TX(s.logsStatus);
    $('#s-shots-status').textContent = TX(s.shotsStatus);
    $('#s-auto-map').checked = TT.settings.autoMapFromLogs;
    const needPerm = /permiso/i.test(s.logsStatus + s.shotsStatus);
    $('#s-reconnect-card').classList.toggle('hidden', !needPerm);
    // Con el programa, el punto lo maneja renderAppStatus.
    if (!document.body.classList.contains('backend-mode')) $('#sync-dot').classList.toggle('on', /^Conectado/.test(s.logsStatus) || /^Conectado/.test(s.shotsStatus));
    $('#s-events').innerHTML = s.lastEvents.length
      ? s.lastEvents.map((ev) => `<li><span class="t">${ev.time.toLocaleTimeString(TX.local)}</span>${esc(ev.text)}</li>`).join('')
      : TX('<li class="muted">Sin actividad todavía.</li>');
  }

  function onSyncEvent(ev) {
    if (ev.type === 'tasks') {
      afterProgressChange();
    } else if (ev.type === 'map' || ev.type === 'map-initial') {
      const cfg = shotMapConfig();
      if (ev.type === 'map') TT.ruta.partida();
      if (cfg && ev.type === 'map' && TT.settings.autoMapFromLogs) {
        TT.settings.mapKey = cfg.key;
        TT.saveSettings();
        renderMapButtons();
        if (currentView === 'map') renderMap();
        toast(TX`Entrando a ${configName(cfg)}`);
      }
    } else if (ev.type === 'menu-shot') {
      if (TT.settings.scanAuto) {
        ev.file.then((f) => runScan([f], true));
      }
    } else if (ev.type === 'position') {
      const cfg = shotMapConfig();
      if (cfg && cfg.key !== TT.settings.mapKey) { TT.settings.mapKey = cfg.key; TT.saveSettings(); renderMapButtons(); }
      switchView('map');
      drawPlayer();
    }
    renderSync();
  }

  function bindSync() {
    const guard = (fn) => async () => {
      try { await fn(); } catch (e) { if (e.name !== 'AbortError') toast('Error: ' + e.message); }
      renderSync();
    };
    $('#s-logs').addEventListener('click', guard(() => TT.sync.pick('logs')));
    $('#s-shots').addEventListener('click', guard(() => TT.sync.pick('shots')));
    $('#s-logs-forget').addEventListener('click', guard(() => TT.sync.forget('logs')));
    $('#s-shots-forget').addEventListener('click', guard(() => TT.sync.forget('shots')));
    $('#s-reconnect').addEventListener('click', guard(() => TT.sync.reconnect()));
    $('#s-reread').addEventListener('click', guard(async () => { await TT.sync.rereadAll(); toast(TX('Logs releídos.')); }));
    $('#s-auto-map').addEventListener('change', (e) => { TT.settings.autoMapFromLogs = e.target.checked; TT.saveSettings(); });

    $('#s-export').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify({ app: 'traktov', mode: TT.settings.mode, date: new Date().toISOString(), progress: TT.progress }, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `traktov-progreso-${TT.settings.mode}-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    });
    $('#s-import').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const json = JSON.parse(await file.text());
        if (!json || !json.progress || !json.progress.tasks || typeof json.progress.tasks !== 'object') throw new Error(TX('El archivo no es un progreso válido'));
        if (json.mode && json.mode !== TT.settings.mode && !confirm(TX('Esta copia es de otro modo de juego. ¿Importarla en el modo actual de todas formas?'))) { e.target.value = ''; return; }
        // Lo que la copia no trae queda vacío: si no, se mezclaba con el perfil que reemplaza.
        await ponerPerfil(TT.sanear(Object.assign({ name: '', level: 1, faction: TT.progress.faction, logsByMode: TT.progress.logsByMode }, json.progress)));
        toast(TX('Progreso importado.'));
      } catch (err) { toast(TX('No pude importar: ') + err.message); }
      e.target.value = '';
    });
    $('#s-refresh').addEventListener('click', async () => { await loadData(true); renderAll(); if (!TT.D.stale) toast(TX('Datos actualizados.')); });
    $('#s-reset').addEventListener('click', empezarDeCero);
  }

  // ---------- General ----------
  function switchView(view) {
    currentView = view;
    $$('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    $$('.view').forEach((v) => v.classList.toggle('active', v.id === 'view-' + view));
    if (view === 'map') renderMap();
    if (view === 'quests') renderGoals(); // el hideout o los ítems pudieron cambiar en otra pestaña
    if (view === 'loot') renderLoot();
  }

  function bindProfile() {
    $('#tabs').addEventListener('click', (e) => {
      const b = e.target.closest('[data-view]');
      if (b) { mapPeek = null; switchView(b.dataset.view); }
    });
    $('#p-level').addEventListener('change', (e) => {
      TT.progress.level = Math.max(1, Math.min(79, Math.floor(e.target.value === '' ? TT.progress.level : Number(e.target.value)) || 1));   // vacío: se queda el que había
      e.target.value = TT.progress.level;
      TT.saveProgress();
      afterProgressChange();
    });
    $('#p-faction').addEventListener('change', (e) => { TT.progress.faction = e.target.value; TT.saveProgress(); afterProgressChange(); });
    $('#p-mode').addEventListener('change', (e) => setMode(e.target.value));
    // Idioma: se vuelve a cargar la página para rearmar todo (también los nombres de tarkov.dev).
    $('#p-lang').value = TX.lang;
    $('#p-lang').addEventListener('change', async (e) => {
      TT.settings.lang = e.target.value;
      TT.saveSettings();
      if (TT.remote.hasBackend()) await TT.remote.postJSON('/api/config?v=' + WEB_VERSION, { lang: e.target.value }).catch(() => {});
      location.reload();
    });
  }

  // ---------- Looteo (ítem bajo el mouse) ----------
  let lastLoot = null;
  const lootHistory = [];
  const fmtR = (n) => (n ? Math.round(n).toLocaleString(TX.local) + ' ₽' : '—');

  function renderLootStatus(st) {
    if (!st) return;
    for (const q of ['#loot', '#s-loot']) {              // el mismo interruptor en Looteo y en Sincronizar
      $(q + '-status').textContent = st.enabled ? TX`Escáner: ${TX(st.status)}` : TX('Escáner apagado');
      $(q + '-status').classList.toggle('on', !!st.enabled);
      $(q + '-toggle').textContent = st.enabled ? TX('Apagar escáner') : TX('Activar escáner');
      $(q + '-toggle').classList.toggle('primary', !st.enabled);
    }
    renderLootStatus.last = st;
  }

  // Lo que falta para misiones y hideout, para que la HUD avise si conviene guardar el ítem:
  // id -> [cuántos faltan, 1 misiones · 2 hideout · 3 los dos, si tienen que ser encontrados en incursión].
  let needsKey = '';
  function publishNeeds() {
    const key = [TT.settings.mode, TT.progress.updated, TT.D && TT.D.time].join();
    if (key === needsKey) return;
    const out = {};
    for (const n of L.neededItems()) {
      const q = n.quest + n.questFir, h = n.hideout + n.hideoutFir, left = q + h - (TT.progress.owned[n.id] || 0);
      if (left > 0) out[n.id] = [left, (q ? 1 : 0) + (h ? 2 : 0), n.quest + n.hideout === 0];
    }
    TT.remote.postJSON('/api/needs', out).then(() => { needsKey = key; }).catch(() => {});
  }

  // Estilo de la HUD: se guarda en la configuración del programa y la HUD lo aplica al instante.
  const HUD_STYLE = {
    font: 13, bg: '#0c0e11', text: '#e6e9ec', muted: '#8b949e', line: '#2a3138', good: '#4cbb5a', mid: '#e5c100', low: '#8b949e',
    hi: 25000, lo: 8000, width: 280, bgOpacity: 100, textOpacity: 100, outline: true, mode: 'fixed', corner: 'tr', gap: 18,
    show: { icon: true, short: true, full: true, need: true, trader: true, market: true, slot: true, size: false },
  };
  let hudStyle = null;

  function fillHudForm() {
    const s = hudStyle;
    $$('#hud-cfg [data-k]').forEach((el) => {
      if (el.type === 'checkbox') el.checked = !!s[el.dataset.k];
      else el.value = s[el.dataset.k];
    });
    $$('#hud-cfg [data-show]').forEach((el) => { el.checked = !!s.show[el.dataset.show]; });
    showHudOutputs();
  }

  function showHudOutputs() {
    // Deslizador y casilla de píxeles van sincronizados (sin pisar la que se está escribiendo).
    $$('#hud-cfg [data-k="font"], #hud-cfg [data-k="width"]').forEach((el) => {
      if (el !== document.activeElement) el.value = hudStyle[el.dataset.k];
    });
    $('#hud-cfg [data-out="bgOpacity"]').textContent = hudStyle.bgOpacity + ' %';
    $('#hud-cfg [data-out="textOpacity"]').textContent = hudStyle.textOpacity + ' %';
    $('#hud-cfg [data-out="gap"]').textContent = hudStyle.gap + ' px';
    // Opciones del modo junto al mouse (y el botón de fijar, que en ese modo no hace falta).
    $$('#hud-cfg .hud-cursor-only').forEach((el) => el.classList.toggle('hidden', hudStyle.mode !== 'cursor'));
    if (renderHudButton.st !== undefined) renderHudButton(renderHudButton.st);
  }

  let hudSaveTimer = null;
  function saveHudStyle() {
    showHudOutputs();
    clearTimeout(hudSaveTimer);
    hudSaveTimer = setTimeout(() => TT.remote.postJSON('/api/config', { hudStyle }).catch(() => toast(TX('No pude guardar el estilo de la HUD'))), 250);
  }

  async function bindHudConfig() {
    if (TT.remote.isRemote) return;
    let cfg = {};
    try { cfg = await TT.remote.getJSON('/api/config'); } catch (e) { return; }
    const s = Object.assign({}, cfg.hudStyle || {});
    // Estilos guardados antes de las dos opacidades (fondo y texto/imagen).
    if (s.bgOpacity == null && 'transparent' in s) s.bgOpacity = s.transparent ? 0 : (s.opacity || 100);
    if (s.textOpacity == null && 'opacity' in s) s.textOpacity = s.opacity;
    delete s.transparent; delete s.opacity;
    hudStyle = Object.assign({}, HUD_STYLE, s, { show: Object.assign({}, HUD_STYLE.show, s.show || {}) });
    fillHudForm();
    $('#hud-preview').src = 'hud.html?preview=1';
    $('#hud-cfg').classList.remove('hidden');
    $('#hud-cfg').addEventListener('input', (e) => {
      const el = e.target;
      if (el.dataset.show) hudStyle.show[el.dataset.show] = el.checked;
      else if (el.dataset.k) hudStyle[el.dataset.k] = el.type === 'checkbox' ? el.checked : (el.type === 'color' || el.tagName === 'SELECT') ? el.value : Number(el.value) || 0;
      else return;
      saveHudStyle();
    });
    $('#hud-reset').addEventListener('click', () => {
      hudStyle = JSON.parse(JSON.stringify(HUD_STYLE));
      fillHudForm();
      saveHudStyle();
    });
  }

  // st: {open, locked} del programa (null = no disponible). Solo en el PC.
  function renderHudButton(st) {
    const off = TT.remote.isRemote || !st;
    $('#loot-hud').classList.toggle('hidden', off);
    $('#loot-hud').classList.toggle('active', !!(st && st.open));
    $('#loot-hud').textContent = st && st.open ? TX('🗔 Cerrar HUD') : TX('🗔 Abrir HUD');
    $('#loot-hud-lock').classList.toggle('hidden', off || !st.open || (hudStyle && hudStyle.mode === 'cursor'));
    $('#loot-hud-lock').classList.toggle('active', !!(st && st.locked));
    $('#loot-hud-lock').textContent = st && st.locked ? TX('📌 HUD fijada (desfijar para moverla)') : TX('📌 Fijar HUD');
    renderHudButton.st = st || null;
  }

  function lootCardHtml(it) {
    const need = L.neededItems().find((n) => n.id === it.id);
    const have = TT.progress.owned[it.id] || 0;
    const questN = need ? need.quest + need.questFir : 0;
    const hideN = need ? need.hideout + need.hideoutFir : 0;
    const firN = need ? need.questFir + need.hideoutFir : 0;
    const total = questN + hideN;
    const slots = (it.w || 1) * (it.h || 1);
    const best = Math.max(it.price || 0, it.traderPrice || 0);
    const perSlot = best / slots;
    const traderName = it.trader && TT.D.traders[it.trader] ? TT.D.traders[it.trader].name : '';
    let verdict, vclass;
    if (total > have) { verdict = TX`¡Guárdalo! Te ${total - have === 1 ? TX('falta') : TX('faltan')} ${total - have}${firN ? TX(' (encontrado en incursión)') : ''}`; vclass = 'keep'; }
    else if (perSlot >= (hudStyle || HUD_STYLE).hi) { verdict = TX`Vale la pena: ${fmtR(perSlot)} por casilla`; vclass = 'good'; }
    else if (perSlot >= (hudStyle || HUD_STYLE).lo) { verdict = TX`Normal: ${fmtR(perSlot)} por casilla`; vclass = 'mid'; }
    else { verdict = TX`Poco valor: ${fmtR(perSlot)} por casilla`; vclass = 'low'; }
    const uses = need ? need.uses.slice(0, 6).map((u) => `<li>${esc(u)}</li>`).join('') : '';
    return TX`<div class="lc-top"><img src="${esc(it.icon || itemIcon(it.id))}" alt=""><div><div class="loot-name">${esc(it.name || itemName(it.id))}</div>
        <div class="muted small">${esc(it.shortName || '')} · ${it.w || 1}×${it.h || 1} · reconocido por ${esc(TX(it.method || ''))}</div></div></div>
      <div class="loot-verdict v-${vclass}">${verdict}</div>
      <div class="loot-grid">
        <div><span>Mercado (prom. 24 h)</span><b>${fmtR(it.price)}</b></div>
        <div><span>Mejor comerciante${traderName ? ` · ${esc(traderName)}` : ''}</span><b>${fmtR(it.traderPrice)}</b></div>
        <div><span>Por casilla (${(it.price || 0) >= (it.traderPrice || 0) ? TX('mercado') : TX('comerciante')})</span><b>${fmtR(perSlot)}</b></div>
        <div><span>Tamaño</span><b>${it.w || 1}×${it.h || 1} · ${slots} ${slots === 1 ? TX('casilla') : TX('casillas')}</b></div>
        <div><span>Para misiones</span><b>${questN || 0}</b></div>
        <div><span>Para hideout</span><b>${hideN || 0}</b></div>
      </div>
      <div class="loot-have"><span>Tienes</span><button class="btn" data-own="-1">−</button><b id="loot-have-n">${have}</b><button class="btn" data-own="1">+</button>
        ${total ? TX`<span class="muted">de ${total} que necesitas</span>` : ''}</div>
      ${uses ? `<ul class="loot-uses">${uses}</ul>` : ''}`;
  }

  function renderLoot(it) {
    if (it && it.id === null) it = null;
    if (it) {
      lastLoot = it;
      const i = lootHistory.findIndex((h) => h.id === it.id);
      if (i !== -1) lootHistory.splice(i, 1);
      lootHistory.unshift(it);
      lootHistory.length = Math.min(lootHistory.length, 8);
    }
    const card = $('#loot-card');
    if (lastLoot) {
      card.classList.remove('empty');
      card.innerHTML = lootCardHtml(lastLoot);
    }
    $('#loot-history').innerHTML = lootHistory.length > 1 ? TX`<div class="muted small">Recientes</div>` + lootHistory.slice(1).map((h, i) =>
      `<button class="lh" data-lh="${i + 1}"><img src="${esc(h.icon || '')}" alt="">${esc(h.shortName || h.name || '')}</button>`).join('') : '';
  }

  function changeOwned(id, delta) {
    if (TT.remote.isRemote) {
      TT.remote.postJSON('/api/owned', { id, delta }).catch(() => toast(TX('No pude avisar al PC')));
      TT.progress.owned[id] = Math.max(0, (TT.progress.owned[id] || 0) + delta);
    } else {
      TT.progress.owned[id] = Math.max(0, (TT.progress.owned[id] || 0) + delta);
      TT.saveProgress();
      renderItems();
    }
    renderLoot();
  }

  function bindLoot() {
    for (const q of ['#loot-toggle', '#s-loot-toggle']) $(q).addEventListener('click', async () => {
      const on = !(renderLootStatus.last && renderLootStatus.last.enabled);
      try { renderLootStatus(await TT.remote.postJSON('/api/loot', { enabled: on })); } catch (e) { toast(TX('El escáner necesita el programa Traktov abierto en el PC.')); }
    });
    bindHudConfig();
    const hudCall = async (body) => {
      try { renderHudButton(await TT.remote.postJSON('/api/hud', body)); } catch (e) { toast(TX('No pude cambiar la HUD.')); }
    };
    $('#loot-hud').addEventListener('click', () => hudCall({ open: !(renderHudButton.st && renderHudButton.st.open) }));
    $('#loot-hud-lock').addEventListener('click', () => hudCall({ lock: !(renderHudButton.st && renderHudButton.st.locked) }));
    $('#loot-card').addEventListener('click', (e) => {
      const b = e.target.closest('[data-own]');
      if (b && lastLoot) changeOwned(lastLoot.id, Number(b.dataset.own));
    });
    $('#loot-history').addEventListener('click', (e) => {
      const b = e.target.closest('[data-lh]');
      if (!b) return;
      lastLoot = lootHistory[Number(b.dataset.lh)];
      renderLoot();
    });
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-goview]');
      if (!b) return;
      switchView(b.dataset.goview);
      $$('[data-goview]').forEach((x) => x.classList.toggle('active', x.dataset.goview === b.dataset.goview));
    });
  }

  // Eventos en vivo del programa de escritorio (PC y celular).
  // Versión de la página: el programa rechaza el progreso de páginas más viejas (por ejemplo una
  // pestaña olvidada en el navegador) y las páginas se recargan solas cuando hay una versión nueva.
  const WEB_VERSION = 150;
  TT.version = WEB_VERSION;
  const progressUrl = (mode) => `/api/progress?mode=${encodeURIComponent(mode)}&v=${WEB_VERSION}`;

  function liveHandlers(extra) {
    return Object.assign({
      loot: renderLoot,
      lootstatus: renderLootStatus,
      status: (st) => { renderLootStatus(st.loot); renderHudButton(st.hud); renderAppStatus(st); },
      hud: (st) => renderHudButton(st),
    }, extra);
  }

  function renderAppStatus(st) {
    if (!st || !$('#s-app-status')) return;
    $('#s-app-card').classList.remove('hidden');
    const okLogs = /^Leyendo/.test(st.logs || ''), okShots = /^Vigilando/.test(st.shots || '') && !/, pero ahí no hay/.test(st.shots);
    const marca = (ok) => `<b class="${ok ? 'st-ok' : 'st-mal'}">${ok ? '✔' : '⚠'}</b> `;
    const html = marca(okLogs) + TX`Logs: ${esc(TX(st.logs || ''))}` + '<br>' + marca(okShots) + TX`Capturas: ${esc(TX(st.shots || ''))}`
      + '<br>' + TX`Ítems: ${esc(TX(st.items))}` + '<br>' + TX`Escáner: ${esc(st.loot ? TX(st.loot.status) : '')}`;
    if (renderAppStatus.last !== html) $('#s-app-status').innerHTML = renderAppStatus.last = html;
    $('#sync-dot').classList.toggle('on', okLogs || okShots);
  }

  async function bindAppSettings() {
    if (!TT.remote.hasBackend() || TT.remote.isRemote) return;
    document.body.classList.add('backend-mode');
    try {
      const cfg = await TT.remote.getJSON('/api/config');
      $('#s-shots-dir').value = cfg.shotsDir || '';
      $('#s-shots-dir').placeholder = cfg.shotsDirDefault || '';
      $('#s-logs-dir').value = cfg.logsDir || '';
      $('#s-logs-dir').placeholder = cfg.logsDirDefault || TX('No encontré la instalación de Tarkov: elige la carpeta Logs');
      $('#s-cell').value = cfg.cellPx || '';
      renderAppStatus(await TT.remote.getJSON('/api/status'));
    } catch (e) { return; }
    // Volver a poner las misiones como dicen los registros: primero muestra qué cambiaría.
    const resync = async (poner) => {
      const res = $('#s-resync-res');
      let r;
      try { r = TT.sync.segunLogs((await TT.remote.getJSON('/api/logs')).events); } catch (e) { res.textContent = TX('No pude leer los registros.'); return; }
      if (poner) { const n = r.cambios.length; TT.sync.ponerSegunLogs(r); afterProgressChange(); res.textContent = TX`Listo: ${n} misiones corregidas.`; return; }
      if (!r.total) { res.textContent = TX('Los registros no nombran ninguna misión de este modo de juego.'); return; }
      if (!r.cambios.length) { res.textContent = TX`Todo coincide: ${r.total} misiones comparadas.`; return; }
      const est = (s) => (s ? L.STATUS_LABEL[s] : TX('Sin marcar'));
      res.innerHTML = `<b>${TX`${r.cambios.length} misiones están distintas:`}</b><ul>${r.cambios.map((id) => `<li>${esc(TT.D.tasks[id].name)}: ${est(TT.progress.tasks[id])} → <b>${est(r.ult[id])}</b></li>`).join('')}</ul>
        <button class="btn primary">${TX('Ponerlas como dice el juego')}</button>`;
      res.querySelector('button').onclick = () => resync(true);
    };
    $('#s-resync').addEventListener('click', () => resync(false));
    const save = async () => {
      const cfg = await TT.remote.postJSON('/api/config', { shotsDir: $('#s-shots-dir').value.trim(), logsDir: $('#s-logs-dir').value.trim(), cellPx: Number($('#s-cell').value) || 0 });
      // El programa corrige la carpeta si se eligió una de al lado (la del juego, Documentos…).
      const r = cfg.folders || {};
      const notas = [];
      if (r.logsDir === 'away' || r.shotsDir === 'away') notas.push(TX('Ese disco no está conectado ahora. La carpeta queda guardada; mientras tanto uso la que encuentre sola.'));
      if (r.logsDir === 'fixed') notas.push(TX`Esa no era la carpeta Logs, pero la encontré: ${cfg.logsDir}`);
      if (r.logsDir === 'auto') notas.push(TX('En esa carpeta no hay registros de Tarkov. Uso la que encontré sola.'));
      if (r.logsDir === 'bad') notas.push(TX('En esa carpeta no hay registros de Tarkov. Elige la que se llama Logs, dentro de la del juego.'));
      if (r.shotsDir === 'fixed') notas.push(TX`Esa no era la carpeta de capturas, pero la encontré: ${cfg.shotsDir}`);
      if (r.shotsDir === 'auto') notas.push(TX('En esa carpeta no hay capturas del juego. Uso la que encontré sola.'));
      if (r.shotsDir === 'ajenas') notas.push(TX`Esas capturas no son del juego y no traen tu posición. Sácalas en la partida con la tecla de captura del juego (Impr Pant, o la que tengas puesta en Controles): Traktov las busca en ${cfg.shotsDirDefault}`);
      if (r.shotsDir === 'bad') notas.push(TX('En esa carpeta no hay capturas del juego. Elige Screenshots: está en Documentos, dentro de Escape From Tarkov.'));
      $('#s-logs-dir').value = cfg.logsDir || '';
      $('#s-shots-dir').value = cfg.shotsDir || '';
      $('#s-app-nota').textContent = notas.join('\n');
      $('#s-app-nota').classList.toggle('hidden', !notas.length);
      toast(notas[0] || TX('Guardado.'));
    };
    // Con la pestaña a la vista, el estado se mantiene al día (una carpeta nueva se nota sola).
    setInterval(async () => {
      if (document.hidden || !$('#view-sync').classList.contains('active')) return;
      try { renderAppStatus(await TT.remote.getJSON('/api/status')); } catch (e) { /* el programa se cerró */ }
    }, 1500);
    $('#s-app-save').addEventListener('click', save);
    $$('[data-browse]').forEach((b) => b.addEventListener('click', async () => {
      const input = $('#' + b.dataset.browse);
      try {
        const r = await TT.remote.postJSON('/api/pickfolder', { start: input.value || input.placeholder });
        if (r.path) { input.value = r.path; save(); }
      } catch (e) { toast(TX('No pude abrir el selector de carpetas: escribe la ruta y pulsa Guardar.')); }
    }));
    $('#s-quit').addEventListener('click', async () => {
      if (!confirm(TX('¿Cerrar Traktov? Se apagan el escáner y el modo celular.'))) return;
      try { await TT.remote.postJSON('/api/quit', {}); } catch (e) { /* ya se cerró */ }
      document.body.innerHTML = TX('<p style="padding:40px">Traktov se cerró. Ya puedes cerrar esta ventana.</p>');
    });
  }

  // Cambia de modo. Con el programa: primero trae el progreso guardado de ese modo (así nunca se
  // pisa con uno vacío), le aplica lo leído en los logs y avisa al programa del modo elegido.
  let turno = Promise.resolve(), pedido = null; // un cambio de modo a la vez: el siguiente espera, y solo cuenta el último pedido
  function setMode(mode, fromApp) {
    pedido = mode;
    return (turno = turno.catch(() => {}).then(() => (mode === pedido ? cambiarModo(mode, fromApp) : undefined)));
  }
  async function cambiarModo(mode, fromApp) {
    const app = TT.remote.hasBackend() && !TT.remote.isRemote;
    if (app) TT.onProgressSaved = null; // hasta traer el progreso del programa, nada se sube
    TT.settings.mode = mode;
    TT.saveSettings();
    $('#modal').classList.add('hidden'); // la misión abierta era del otro modo
    scanFound = []; scanLog = []; renderScanResults(); $('#scan-status').textContent = ''; // la lista leída era del otro perfil
    TT.loadProgress();
    await loadData(false);
    if (app) {
      if (!fromApp) TT.remote.postJSON('/api/config?v=' + WEB_VERSION, { mode }).catch(() => {});
      await syncProgressWithApp();
      await applyLogSnapshot();
    }
    renderAll();
  }

  // Misiones y mapa leídos por el programa en los logs del juego.
  async function applyLogSnapshot() {
    let snap;
    try { snap = await TT.remote.getJSON('/api/logs'); } catch (e) { return; }
    if (enTemporada() && !conAvance(TT.progress)) TT.progress.temporada = TT.temporada.n; // estaba vacío: lo que se marque ya es de esta temporada
    if (!TT.progress.logsByMode) {
      // Antes se aplicaban las misiones de los tres modos juntas: se rehacen solo con las de este modo.
      TT.progress.tasks = {};
      TT.progress.appliedEvents = [];
      TT.progress.logsByMode = true;
      TT.sync.applyEvents(snap.events);
      TT.saveProgress();
      afterProgressChange();
    } else if (TT.sync.applyEvents(snap.events)) afterProgressChange();
    if (snap.map) TT.sync.state.currentMapNameId = snap.map;
    const verbs = { 10: TX('Aceptada'), 11: TX('Fallada'), 12: TX('Completada') };
    TT.sync.state.lastEvents = (snap.events || [])
      .filter((ev) => ev.mode === TT.settings.mode && TT.D.tasks[ev.task] && verbs[ev.type])
      .sort((a, b) => b.dt - a.dt).slice(0, 30)
      .map((ev) => ({ time: new Date(ev.dt * 1000), text: `${verbs[ev.type]}: ${TT.D.tasks[ev.task].name}` }));
    onSyncEvent({ type: 'status' });
  }

  // ---------- Progreso guardado en el programa (no depende del navegador) ----------
  async function syncProgressWithApp() {
    const url = progressUrl(TT.settings.mode), mio = TT.progress;
    try {
      const remote = TT.sanear(await TT.remote.getJSON(url));
      if (TT.progress !== mio) return; // cambió el modo mientras tanto
      const localT = TT.progress.updated || 0;
      const remoteT = remote.updated || 0;
      const MAPS = ['tasks', 'traders', 'objectives', 'hideout', 'owned', 'story'];
      const legacy = !localT && MAPS.some((k) => Object.keys(TT.progress[k] || {}).length);
      const base = JSON.parse(TT.alCargar || '{}'), baseT = base.updated || 0;
      if (localT > baseT && remoteT > baseT) {
        // Se marcó algo antes de que llegara el progreso del programa: manda el del programa, más lo recién marcado.
        const p = TT.progress, igual = (a, b) => JSON.stringify(a) === JSON.stringify(b), junto = Object.assign({}, p, remote);
        for (const k of MAPS) {
          const m = junto[k] = Object.assign({}, remote[k]), antes = base[k] || {}, ahora = p[k] || {};
          for (const id of new Set([...Object.keys(antes), ...Object.keys(ahora)])) if (!igual(antes[id], ahora[id])) { if (id in ahora) m[id] = ahora[id]; else delete m[id]; }
        }
        for (const k of ['name', 'level', 'faction']) if (!igual(base[k], p[k])) junto[k] = p[k];
        junto.appliedEvents = [...new Set([...(remote.appliedEvents || []), ...(p.appliedEvents || [])])];
        Object.assign(p, junto);
        TT.saveProgress();
        await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) });
        TT.alCargar = JSON.stringify(p);
        renderAll();
      } else if (legacy && remoteT) {
        // Progreso de una versión anterior (sin fecha): se combina con el del programa en vez de perderse.
        const p = TT.progress;
        for (const k of MAPS) p[k] = Object.assign({}, remote[k], p[k]);
        p.appliedEvents = [...new Set([...(remote.appliedEvents || []), ...(p.appliedEvents || [])])];
        for (const k of Object.keys(remote)) if (!(k in p)) p[k] = remote[k];
        TT.saveProgress();
        await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(TT.progress) });
        renderAll();
      } else if (remoteT > localT) {
        TT.progress = Object.assign(TT.progress, remote);
        TT.ls.set('tt-progress-' + TT.settings.mode, TT.progress);
        renderAll();
      } else if (localT > remoteT || (!remoteT && Object.keys(TT.progress.tasks || {}).length)) {
        await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(TT.progress) });
      }
    } catch (e) { return; }
    // De aquí en adelante, cada cambio se guarda también en el programa (agrupado cada 1,5 s).
    TT.onProgressSaved = () => {
      const url = progressUrl(TT.settings.mode), p = TT.progress; // los de ahora: al guardar puede haber otro modo puesto
      const espera = syncProgressWithApp.t || (syncProgressWithApp.t = {}); // una espera por modo: guardar en uno no cancela la del otro
      clearTimeout(espera[url]);
      espera[url] = setTimeout(() => {
        fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p) }).catch(() => {});
      }, 1500);
    };
    if (TT.D && TT.aldia.relevar(TT.D, TT.progress)) { TT.saveProgress(); renderAll(); }
  }

  // ---------- Celular ----------
  // Lo que el PC comparte con el celular.
  function phoneState() {
    const shot = TT.sync.state.lastShot;
    const p = TT.progress;
    return {
      mode: TT.settings.mode,
      lang: TX.lang,
      mapKey: TT.settings.mapKey,
      floor: TT.mapview.getFloor(),
      currentMapNameId: TT.sync.state.currentMapNameId,
      shot: shot ? { pos: shot.pos, rot: shot.rot, name: shot.name, time: shot.time.getTime(), mapTime: shot.mapTime } : null,
      progress: { level: p.level, faction: p.faction, traders: p.traders, tasks: p.tasks, objectives: p.objectives, hideout: p.hideout, owned: p.owned, story: p.story },
      settings: { mapOnlyActive: TT.settings.mapOnlyActive, mapShowDone: TT.settings.mapShowDone, mapTrader: TT.settings.mapTrader, hiddenTasks: TT.settings.hiddenTasks || [] },
    };
  }

  let followPc = true;
  let lastRemoteKey = '';
  function onRemoteState(st) {
    if (!st || !st.progress) return;
    if (st.lang && st.lang !== TX.lang) { // el PC cambió de idioma
      const u = new URL(location.href);
      u.searchParams.set('lang', st.lang);
      return location.replace(u);
    }
    Object.assign(TT.progress, st.progress);
    Object.assign(TT.settings, st.settings || {});
    TT.sync.state.currentMapNameId = st.currentMapNameId;
    TT.sync.state.lastShot = st.shot ? Object.assign({}, st.shot, { time: new Date(st.shot.time) }) : null;
    const key = JSON.stringify([st.progress, st.settings]);
    if (followPc && st.mapKey && st.mapKey !== TT.settings.mapKey) {
      TT.settings.mapKey = st.mapKey;
      renderMap();
    } else if (key !== lastRemoteKey) {
      renderMapButtons();
      refreshMapMarkers();
    }
    lastRemoteKey = key;
    drawPlayer();
    if (followPc && typeof st.floor === 'string' && st.floor !== TT.mapview.getFloor()) TT.mapview.setFloor(st.floor);
  }

  async function openPhoneModal() {
    const urls = TT.remote.phoneUrls();
    $('#modal-body').innerHTML = TX`<h3>📱 Ver el mapa en el celular</h3>
      <ol class="steps"><li>Conecta el celular al <b>mismo Wi-Fi</b> que este PC.</li><li>Escanea el código o abre la dirección en el navegador del celular.</li>
      <li>El celular sigue el mapa, el piso y tu posición de este PC (cada captura que hagas en la partida).</li></ol>
      <div id="qr" class="qr"></div>
      ${urls.map((u) => `<p class="phone-url"><code>${esc(u)}</code></p>`).join('') || TX('<p>No encontré la IP de este PC en la red.</p>')}
      <p class="muted small">Si no carga, Windows puede estar bloqueando la conexión: permite a Traktov en el firewall para "redes privadas" (Windows lo pregunta la primera vez que lo abres).</p>`;
    $('#modal').classList.remove('hidden');
    if (!urls.length) return;
    try {
      if (!window.QRCode) {
        await new Promise((resolve, reject) => {
          const sc = document.createElement('script');
          sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
          sc.crossOrigin = 'anonymous'; sc.integrity = 'sha512-CNgIRecGo7nphbeZ04Sc13ka07paqdeTu0WR1IM4kNcpmBAUSHSQX0FslNhTDadL4O5SAGapGt4FodqL8My0mA==';
          sc.onload = resolve; sc.onerror = reject;
          document.head.appendChild(sc);
        });
      }
      new QRCode($('#qr'), { text: urls[0], width: 200, height: 200, colorDark: '#000', colorLight: '#fff' });
    } catch (e) { $('#qr').textContent = TX('No pude generar el código QR; escribe la dirección a mano.'); }
  }

  async function mainRemote() {
    document.body.classList.add('remote');
    TT.loadProgress();
    bindMap(); bindModal(); bindQuests(); bindHideout(); bindItems(); bindPmc();
    $('#loading-text').textContent = TX('Cargando datos desde tu PC…');
    try {
      TT.D = await TT.remote.loadData();
    } catch (e) {
      $('#loading-text').innerHTML = TX('No pude conectar con el PC.<br><span class="muted">Abre Traktov en el PC y revisa que ambos estén en el mismo Wi-Fi.</span><br><br><button class="btn primary" data-recargar>Reintentar</button>');
      $('#loading .spinner').classList.add('hidden');
      return;
    }
    $('#loading').classList.add('done');
    if (!TT.settings.panels) TT.settings.panels = { floors: false, quests: false };
    renderAll();
    switchView('map');
    $('#m-follow').classList.remove('hidden');
    $('#m-follow').addEventListener('click', () => {
      followPc = !followPc;
      $('#m-follow').classList.toggle('active', followPc);
      $('#m-follow .lbl').textContent = followPc ? TX('Siguiendo al PC') : TX('Seguir al PC');
    });
    $('#m-modes').classList.remove('hidden');
    $('#l-modes').classList.remove('hidden');
    bindLoot();
    try { onRemoteState(await TT.remote.loadState()); } catch (e) { /* aún sin estado */ }
    TT.remote.events(liveHandlers({
      state: () => TT.remote.loadState().then(onRemoteState).catch(() => {}),
      position: (shot) => { TT.sync.state.lastShot = Object.assign({}, shot, { time: new Date(shot.time) }); drawPlayer(); },
      online: (ok) => $('#m-follow').classList.toggle('offline', !ok),
    }));
  }

  async function main() {
    if (TT.remote.isRemote) return mainRemote();
    // Abierto como archivo (index.html del código fuente): el navegador bloquea los mapas y no hay lectura automática.
    if (location.protocol === 'file:') $('#aviso-archivo').classList.remove('hidden');
    TT.loadProgress();
    bindProfile(); bindPmc(); bindQuests(); bindMap(); bindHideout(); bindItems(); bindSync(); bindModal();
    renderProfile();
    const bridge = TT.remote.detect();
    await loadData(false);
    renderAll();
    bindLoot();
    if (await bridge) {
      TT.remote.publishData(TT.D);
      TT.remote.startPublishing(phoneState);
      publishNeeds();
      setInterval(publishNeeds, 1000);
      $('#m-phone').classList.remove('hidden');
      $('#m-phone').addEventListener('click', openPhoneModal);
      if (TT.remote.hasBackend()) {
        // El modo (PvP, Temporada, PvE) lo guarda el programa: todas las ventanas usan el mismo.
        // Si el juego dice en qué modo estás jugando, se usa ese.
        const cfg = await TT.remote.getJSON('/api/config').catch(() => ({}));
        const game = await TT.remote.getJSON('/api/logs').then((s) => s.gameMode).catch(() => null);
        let antes = null;
        try { antes = sessionStorage.getItem('tt-game-mode'); if (game) sessionStorage.setItem('tt-game-mode', game); } catch (e) { /* sin almacenamiento */ }
        const want = (game && game !== antes ? game : null) || cfg.mode || game;
        if (cfg.lang !== TX.lang) TT.remote.postJSON('/api/config?v=' + WEB_VERSION, { lang: TX.lang }).catch(() => {}); // para la HUD
        if (want && want !== TT.settings.mode) await setMode(want, want === cfg.mode);
        else {
          if (want && cfg.mode !== want) TT.remote.postJSON('/api/config?v=' + WEB_VERSION, { mode: want }).catch(() => {});
          await syncProgressWithApp(); await applyLogSnapshot();
        }
        bindAppSettings();
        TT.actualizar.iniciar();
        TT.remote.events(liveHandlers({
          position: (shot, old) => {
            const s = Object.assign({}, shot, { time: new Date(shot.time) });
            TT.sync.state.lastShot = s;
            if (old) { if (currentView === 'map') drawPlayer(); renderSync(); return; }
            onSyncEvent({ type: 'position', shot: s });
            TT.remote.publishNow();
          },
          menushot: (m, old) => {
            if (!TT.settings.scanAuto || old) return;
            fetch('/api/shot?name=' + encodeURIComponent(m.name)).then((r) => (r.ok ? r.blob() : null)).then((b) => b && runScan([b], true));
          },
          // Otra ventana (por ejemplo la versión anterior en el navegador) guardó un progreso más nuevo.
          progress: async (d) => {
            if (d.mode !== TT.settings.mode || d.updated <= (TT.progress.updated || 0)) return;
            const remote = TT.sanear(await TT.remote.getJSON(progressUrl(d.mode)));
            if (d.mode !== TT.settings.mode || (remote.updated || 0) <= (TT.progress.updated || 0)) return;
            TT.progress = Object.assign(TT.progress, remote);
            TT.ls.set('tt-progress-' + TT.settings.mode, TT.progress);
            renderAll();
          },
          tasks: (d) => { if (TT.sync.applyEvents(d.events)) { onSyncEvent({ type: 'tasks' }); } },
          online: async (ok) => {
            if (!ok) return;
            const info = await TT.remote.getJSON('/api/info').catch(() => ({}));
            if (info.web && info.web !== WEB_VERSION) location.reload();
          },
          gamemode: (d) => {
            let antes = null;
            try { antes = sessionStorage.getItem('tt-game-mode'); if (d.mode) sessionStorage.setItem('tt-game-mode', d.mode); } catch (e) { /* sin almacenamiento */ }
            if (!d.mode || d.mode === antes || d.mode === TT.settings.mode) return;
            toast(TX`El juego cambió a ${$('#p-mode option[value="' + d.mode + '"]').textContent}: muestro ese progreso.`);
            setMode(d.mode);
          },
          map: (d, old) => { TT.sync.state.currentMapNameId = d.nameId; onSyncEvent({ type: old ? 'map-initial' : 'map', nameId: d.nameId }); },
          owned: (ch, old) => {
            if (old) return;
            TT.progress.owned[ch.id] = Math.max(0, (TT.progress.owned[ch.id] || 0) + ch.delta);
            TT.saveProgress();
            renderItems();
            renderLoot();
          },
        }));
      }
    } else {
      $('#loot-status').textContent = $('#s-loot-status').textContent = TX('El escáner necesita el programa Traktov (Traktov.exe) abierto.');
    }
    await TT.sync.init(onSyncEvent);
    renderSync();
  }

  TX.datos();
  main().catch((e) => console.error(e));
})();
