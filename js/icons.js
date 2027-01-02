// Íconos del mapa: un círculo oscuro con borde de color y un símbolo blanco (SVG propio).
window.TT = window.TT || {};

TT.icons = (() => {
  const W = 'fill="none" stroke="#fff" stroke-width="2.2"';
  const G = {
    flag: '<path d="M6 3h2v18H6z"/><path d="M8 4h10l-2.6 4L18 12H8z"/>',
    target: `<circle cx="12" cy="12" r="5.5" ${W}/><circle cx="12" cy="12" r="1.6"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5" ${W}/>`,
    plant: '<path d="M10.8 3h2.4v8.2l2.9-2.9 1.7 1.7L12 15.8 6.2 10l1.7-1.7 2.9 2.9z"/><path d="M4 17h16v4H4z"/>',
    star: '<path d="M12 2.5l2.8 6.1 6.7.7-5 4.6 1.4 6.6L12 17.2l-5.9 3.3 1.4-6.6-5-4.6 6.7-.7z"/>',
    skull: '<path d="M12 2.5a8 8 0 0 0-8 8c0 2.7 1.3 4.7 3 5.9V20h2.2v-2H11v2h2v-2h1.8v2H17v-3.6c1.7-1.2 3-3.2 3-5.9a8 8 0 0 0-8-8zM8.8 9.4a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8zm6.4 0a1.9 1.9 0 1 1 0 3.8 1.9 1.9 0 0 1 0-3.8z"/>',
    bang: '<path d="M10.6 3.5h2.8l-.5 11h-1.8z"/><circle cx="12" cy="18.6" r="1.8"/>',
    exit: '<path d="M4 3h10v5h-2.2V5.2H6.2v13.6h5.6V16H14v5H4z"/><path d="M15 7.5l5.5 4.5-5.5 4.5V13.2H9v-2.4h6z"/>',
    transit: '<path d="M6 6h11.2l-2.6-2.6 1.6-1.6L21.6 7.2l-5.4 5.4-1.6-1.6 2.6-2.6H6z"/><path d="M18 18H6.8l2.6 2.6-1.6 1.6-5.4-5.4 5.4-5.4 1.6 1.6L6.8 15.6H18z"/>',
    person: '<circle cx="12" cy="6.5" r="3.6"/><path d="M5 21v-4.5a7 7 0 0 1 14 0V21z"/>',
    crown: '<path d="M3 7.5l4.6 3.8L12 4l4.4 7.3L21 7.5l-2 10H5z"/><path d="M5 19h14v2.4H5z"/>',
    hood: '<path d="M12 2C7.5 2 5 6 5 11v11h14V11c0-5-2.5-9-7-9zm0 6.5c1.9 0 3.2 1.6 3.2 3.8 0 2-1.3 3.4-3.2 3.4s-3.2-1.4-3.2-3.4c0-2.2 1.3-3.8 3.2-3.8z"/>',
    mask: '<path d="M4 6c2.5-1.5 5-2 8-2s5.5.5 8 2c0 7-3 13-8 14C7 19 4 13 4 6zm4.2 4.2c-.9 0-1.6.8-1.6 1.6h4.4c0-.8-1.9-1.6-2.8-1.6zm7.6 0c-.9 0-2.8.8-2.8 1.6h4.4c0-.8-.7-1.6-1.6-1.6z"/>',
    helmet: '<path d="M3 15a9 9 0 0 1 18 0v1H3z"/><path d="M2 17h20v2.5H2z"/><path d="M11 6h2v6h-2z" fill="#1b1d19"/>',
    shield: '<path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z"/><path d="M8 12h8" stroke="#1b1d19" stroke-width="2"/>',
    scope: `<circle cx="12" cy="12" r="7" ${W}/><path d="M12 3v18M3 12h18" stroke="#fff" stroke-width="1.6"/>`,
    doc: '<path d="M6 2h8.5L19 6.5V22H6z"/><path d="M9 11.5h7M9 15h7M9 18.5h4.5" stroke="#1b1d19" stroke-width="1.7"/>',
    key: `<circle cx="8" cy="12" r="4.2" ${W} stroke-width="2.6"/><path d="M12 10.8h10v2.6h-2.2V16h-2.6v-2.6H12z"/>`,
    lock: '<path d="M7 10V7.5a5 5 0 0 1 10 0V10h-2.4V7.5a2.6 2.6 0 0 0-5.2 0V10z"/><path d="M5 10h14v11H5z"/><circle cx="12" cy="15.5" r="1.8" fill="#1b1d19"/>',
    lever: '<path d="M4 18h16v3H4z"/><path d="M11 18L15.5 5l2.2.8L13.6 18z"/><circle cx="16.8" cy="5" r="2.6"/>',
    prohibido: '<path fill-rule="evenodd" d="M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM6.5 10.2h11v3.6h-11z"/>',
    mine: '<circle cx="12" cy="14" r="6"/><path d="M11 3h2v5h-2zM4.2 6.6l1.4-1.4 3 3-1.4 1.4zM15.4 8.2l3-3 1.4 1.4-3 3z"/>',
    gun: '<path d="M2 9h15v2h5v3h-5l-1 2h-3l-.5-2H8l-2 6H3l1.6-6H2z"/>',
    bus: '<path d="M3 6h15l3 5v6h-2a2 2 0 0 1-4 0H9a2 2 0 0 1-4 0H3z"/><path d="M5 8h4v3H5zM11 8h4v3h-4z" fill="#1b1d19"/>',
    label: '<path d="M4 6h16v3h-6.5v11h-3V9H4z"/>',
    crate: '<path d="M3 6h18v14H3z"/><path d="M3 6l18 14M21 6L3 20M3 11h18" stroke="#1b1d19" stroke-width="1.6"/>',
    grenade: '<circle cx="12" cy="14.5" r="6.5"/><path d="M10 4h4v4h-4zM14 5h4v2h-4z"/>',
    safe: '<path d="M3 3h18v17H3z"/><circle cx="12" cy="11.5" r="4" fill="#1b1d19"/><path d="M12 9v5M9.5 11.5h5" stroke="#fff" stroke-width="1.4"/><path d="M5 20h3v2H5zM16 20h3v2h-3z"/>',
    body: '<circle cx="5.5" cy="15" r="2.6"/><path d="M8.5 13h12v4.5h-12z"/><path d="M10 17.5h3v3h-3zM16 17.5h3v3h-3z"/>',
    jacket: '<path d="M8 3l4 3 4-3 5 4-2.4 4.2L17 10v11H7V10l-1.6 1.2L3 7z"/><path d="M12 6v15" stroke="#1b1d19" stroke-width="1.4"/>',
    drawer: '<path d="M4 3h16v18H4z"/><path d="M4 9h16M4 15h16" stroke="#1b1d19" stroke-width="1.6"/><path d="M10 5.6h4M10 11.6h4M10 17.6h4" stroke="#1b1d19" stroke-width="1.6"/>',
    bag: '<path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2h-2V5h-4v2z"/><path d="M3 7h18v13H3z"/><path d="M3 12h18" stroke="#1b1d19" stroke-width="1.6"/>',
    toolbox: '<path d="M9 6V4h6v2h-2V5.8h-2V6z"/><path d="M2 7h20v4H2zM3 12h18v8H3z"/><path d="M10 10h4v3h-4z" fill="#1b1d19"/>',
    med: '<path d="M3 6h18v15H3z"/><path d="M10.5 9h3v3h3v3h-3v3h-3v-3h-3v-3h3z" fill="#1b1d19"/><path d="M9 3h6v3H9z"/>',
    pc: '<path d="M7 2h10v20H7z"/><path d="M9 5h6M9 8h6" stroke="#1b1d19" stroke-width="1.6"/><circle cx="12" cy="17" r="1.6" fill="#1b1d19"/>',
    register: '<path d="M4 11h16v10H4z"/><path d="M6 4h12v5H6z"/><path d="M7 14h2M11 14h2M15 14h2M7 17h2M11 17h2M15 17h2" stroke="#1b1d19" stroke-width="1.6"/>',
    barrel: '<path d="M6 3h12c1.2 3 1.2 15 0 18H6c-1.2-3-1.2-15 0-18z"/><path d="M5 8h14M5 16h14" stroke="#1b1d19" stroke-width="1.6"/>',
    cache: '<path d="M3 15h18v6H3z"/><path d="M14 3l2 1-4 9-2-1z"/><path d="M8.5 12.5l5-1.8.7 1.9-5 1.8z"/>',
    box: '<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M3 7l9 5 9-5M12 12v10" stroke="#1b1d19" stroke-width="1.5"/>',
    // Solo para Historia: libro abierto = ítem o nota, pin = lugar (la estrella y la bandera son de las misiones).
    book: '<path d="M11 6.2C8.8 4.6 5.6 4 2 4.2v14.2c3.6-.2 6.8.4 9 2zM13 6.2c2.2-1.6 5.4-2.2 9-2v14.2c-3.6-.2-6.8.4-9 2z"/>',
    pin: '<path fill-rule="evenodd" d="M12 1.8a7.4 7.4 0 0 0-7.4 7.4c0 5.2 7.4 13 7.4 13s7.4-7.8 7.4-13A7.4 7.4 0 0 0 12 1.8zm0 4.4a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"/>',
    card: '<rect x="2.5" y="5.5" width="19" height="13" rx="2" stroke="#fff" stroke-width="1.6"/><path d="M2.5 9h19v2.6h-19z" fill="#fff"/><path d="M5.5 14.5h6" stroke="#fff" stroke-width="1.6"/>',
  };

  // Puertas que se abren con tarjeta: el ícono es la tarjeta, con su color.
  // "lockcard:<color>|<borde>" (el borde difiere solo cuando la tarjeta es negra, para que se vea).
  function cardInfo(kind) {
    const [fill, ring] = kind.slice(9).split('|');
    return { color: ring || fill, fill, glyph: 'card', label: TX('Puertas con tarjeta') };
  }

  const KINDS = {
    q_visit: { color: '#e5c100', glyph: 'flag', label: TX('Visitar / explorar') },
    q_mark: { color: '#f08c2e', glyph: 'target', label: TX('Marcar con marcador') },
    q_plant: { color: '#3cc6c2', glyph: 'plant', label: TX('Colocar objeto') },
    q_item: { color: '#ff7a59', glyph: 'star', label: TX('Objeto de misión') },
    q_kill: { color: '#e0533f', glyph: 'skull', label: TX('Zona de eliminación') },
    q_other: { color: '#d8c56a', glyph: 'bang', label: TX('Otro objetivo') },
    expmc: { color: '#5fbf4a', glyph: 'exit', label: TX('Salida PMC') },
    exscav: { color: '#4b8fe0', glyph: 'exit', label: TX('Salida Scav') },
    exshared: { color: '#2fb3a0', glyph: 'exit', label: TX('Salida compartida') },
    extransit: { color: '#d9d9d9', glyph: 'transit', label: TX('Tránsito a otro mapa') },
    spawnpmc: { color: '#cfcfcf', glyph: 'person', label: TX('Spawn de PMC'), small: true },
    spawnscav: { color: '#7c8a99', glyph: 'person', label: TX('Spawn de Scav'), small: true },
    boss: { color: '#d63c3c', glyph: 'crown', label: TX('Jefes') },
    cultist: { color: '#9b59d0', glyph: 'hood', label: TX('Cultistas') },
    rogue: { color: '#c96a2e', glyph: 'mask', label: 'Rogues' },
    raider: { color: '#b84a4a', glyph: 'helmet', label: 'Raiders' },
    blackdiv: { color: '#5a6170', glyph: 'shield', label: 'Black Division' },
    untar: { color: '#4f93d8', glyph: 'helmet', label: TX('Soldados de la UNTAR') },
    sniper: { color: '#d9a03b', glyph: 'scope', label: TX('Zonas de francotirador') },
    cerrada: { color: '#ff6b4a', glyph: 'prohibido', label: TX('Zonas cerradas por la UNTAR') },
    minefield: { color: '#ff8a00', glyph: 'mine', label: TX('Campos minados') },
    fuego: { color: '#e0903a', glyph: 'prohibido', label: TX('Fuego') },
    stationary: { color: '#a0a890', glyph: 'gun', label: TX('Armas fijas') },
    btr: { color: '#7fae5a', glyph: 'bus', label: TX('Paradas del BTR') },
    key: { color: '#e8c94a', glyph: 'key', label: TX('Llaves y tarjetas sueltas') },
    keyspawn: { color: '#ff9f43', glyph: 'key', label: TX('Dónde aparecen las llaves') },
    lock: { color: '#d4b45a', glyph: 'lock', label: TX('Puertas con llave') },
    switch: { color: '#6fc3df', glyph: 'lever', label: TX('Interruptores y palancas') },
    pvp: { color: '#ff3b30', glyph: 'skull', label: TX('Círculos rojos en el mapa') },
    labels: { color: '#9a9a8f', glyph: 'label', label: TX('Nombres de zonas') },
  };

  // Contenedores: un ícono por tipo (se crean a partir de los datos de cada mapa).
  const CONTAINER_GLYPH = [
    [/grenade/, 'grenade'], [/safe/, 'safe'], [/scav|body|corpse/, 'body'], [/jacket/, 'jacket'],
    [/drawer|filing|cabinet/, 'drawer'], [/bag/, 'bag'], [/toolbox/, 'toolbox'], [/med/, 'med'],
    [/pc|computer/, 'pc'], [/register/, 'register'], [/barrel/, 'barrel'], [/ground-cache|cache/, 'cache'],
    [/crate|ammo-box|weapon-box|supply/, 'crate'],
  ];
  const containerInfo = {};
  function registerContainer(type, name) {
    if (containerInfo[type]) return;
    const g = (CONTAINER_GLYPH.find(([re]) => re.test(type)) || [null, 'box'])[1];
    containerInfo[type] = { color: '#b9a37a', glyph: g, label: name, small: true };
  }

  // Ítems buscados: cada uno con el color y el símbolo que eligió el jugador.
  const HUNT_GLYPHS = ['target', 'star', 'bang', 'flag', 'crate', 'toolbox', 'pc', 'med', 'key', 'box'];
  const HUNT_COLORS = ['#ff8a3d', '#3fc2e8', '#e8d34a', '#e05ab4', '#5ad46a', '#b07cff', '#ff5a5a', '#ffffff'];
  const huntInfo = {};
  function registerHunt(id, label, color, glyph) {
    huntInfo[id] = { color: color || HUNT_COLORS[0], glyph: G[glyph] ? glyph : 'target', label };
  }

  // Capítulos de Historia: un color por capítulo; "st:clave/item" = libro, "st:clave/place" = pin.
  // Van en un cuadrado relleno con ese color, para no confundirlos con los círculos de las misiones.
  const storyInfo = {};
  function registerStory(key, label, color) {
    storyInfo[key] = { color, glyph: 'book', label, square: true, fill: '#101418' };
  }

  function info(kind) {
    if (kind.startsWith('st:')) {
      const [key, sub] = kind.split('/');
      const s = storyInfo[key] || { color: '#3fc2e8', glyph: 'book', label: key.slice(3), square: true, fill: '#101418' };
      return sub === 'place' ? Object.assign({}, s, { glyph: 'pin' }) : s;
    }
    if (kind.startsWith('h:')) {
      // "h:id~1" alta (grande y brillante), "~2" media (normal), "~3" baja (chica y tenue).
      const [id, tier] = kind.slice(2).split('~');
      const h = huntInfo[id] || { color: HUNT_COLORS[0], glyph: 'target', label: id };
      if (tier === '1') return Object.assign({}, h, { big: true });
      if (tier === '3') return Object.assign({}, h, { small: true, faint: true });
      return h;
    }
    if (kind.startsWith('lockcard:')) return cardInfo(kind);
    if (kind.startsWith('c:')) return containerInfo[kind.slice(2)] || { color: '#b9a37a', glyph: 'box', label: kind.slice(2), small: true };
    return KINDS[kind] || KINDS.q_other;
  }

  function svg(kind) {
    // tint: el dibujo va del mismo color que el borde (documentos de temporada).
    const k = info(kind);
    return `<svg viewBox="0 0 24 24" fill="${k.fill || (k.tint ? k.color : '#fff')}" aria-hidden="true">${G[k.glyph]}</svg>`;
  }

  // Ícono para leyendas y listas (sin número de piso).
  function chip(kind) {
    const k = info(kind);
    return `<span class="mi mi-chip${k.square ? ' mi-sq' : ''}" style="--c:${k.color}">${svg(kind)}</span>`;
  }

  // count: ícono que agrupa varios lugares posibles (el número va arriba a la izquierda).
  // Marcas en el mismo punto: van lado a lado, o una taparía a la otra. Corrimiento en píxeles de cada una.
  // Historia: varias cosas en una casa. Puertas con llave: la misión o la salida suele estar puesta justo en la cerradura.
  function sideBySide(markers) {
    const dx = new Map(), groups = [], cerca = (a, b, r) => Math.hypot(a.p[0] - b.p[0], a.p[2] - b.p[2]) < r;
    const puestas = markers.filter((m) => m.p && /^(st:|q_|ex)/.test(m.kind));
    for (const m of puestas) {
      if (!m.kind.startsWith('st:')) continue;
      const g = groups.find((q) => cerca(q[0], m, 5));
      if (g) g.push(m); else groups.push([m]);
    }
    for (const g of groups) g.forEach((m, i) => dx.set(m, (i - (g.length - 1) / 2) * 26));
    for (const m of markers) {
      if (!m.p || !/^lock(card:|$)/.test(m.kind)) continue;
      const juntas = puestas.filter((q) => cerca(q, m, 2.2) && (q.p[1] == null || m.p[1] == null || Math.abs(q.p[1] - m.p[1]) < 3));
      if (juntas.length) dx.set(m, Math.max(...juntas.map((q) => dx.get(q) || 0)) + 28);
    }
    return dx;
  }

  function marker(kind, { badge = '', done = false, count = 0, dx = 0 } = {}) {
    const k = info(kind);
    const size = k.small ? 20 : k.big ? 34 : 26;
    const html = `<div class="mi ${k.square ? 'mi-sq' : ''} ${k.small ? 'mi-small' : ''} ${k.big ? 'mi-big' : ''} ${k.faint ? 'mi-faint' : ''} ${done ? 'mi-done' : ''} ${count ? 'mi-group' : ''}" style="--c:${k.color}">${svg(kind)}${badge ? `<span class="mi-badge">${badge}</span>` : ''}${count ? `<span class="mi-count">${count}</span>` : ''}</div>`;
    return L.divIcon({ className: 'mi-wrap', html, iconSize: [size, size], iconAnchor: [size / 2 - dx, size / 2], popupAnchor: [dx, -size / 2], tooltipAnchor: [dx, -size / 2] });
  }

  // Tipo de ícono según el objetivo de la misión.
  function questKind(o, fromLoc) {
    if (fromLoc) return o.type === 'mark' ? 'q_mark' : 'q_item';
    if (o.type === 'visit') return 'q_visit';
    if (o.type === 'mark') return 'q_mark';
    if (o.type === 'plantItem' || o.type === 'plantQuestItem') return 'q_plant';
    if (o.type === 'findQuestItem' || o.type === 'findItem') return 'q_item';
    if (o.type === 'shoot') return 'q_kill';
    return 'q_other';
  }

  // Muestra de un símbolo con un color (para elegirlos en la ventana de Ítems buscados).
  function swatch(glyph, color) {
    return `<span class="mi mi-chip" style="--c:${color}"><svg viewBox="0 0 24 24" fill="#fff" aria-hidden="true">${G[glyph] || G.target}</svg></span>`;
  }

  return { KINDS, info, chip, marker, sideBySide, questKind, registerContainer, registerHunt, registerStory, swatch, HUNT_GLYPHS, HUNT_COLORS };
})();
