// Panel «Ruta» de la pestaña Mapa: une las misiones elegidas en el mejor orden, desde donde estás hasta
// la salida, y dibuja el camino en la vista 3D. Los destinos son las marcas de misiones e Historia que el
// mapa está mostrando, así que siguen tu progreso, tus filtros y el 👁 de cada misión.
window.TT = window.TT || {};
TT.ruta = (() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const TOPE = 12;
  let cfg = null, lista = [], salidas = [], yo = null, activa = false, quiere = false, firma = '', turno = 0;
  const vista = () => (TT.mapview3d && TT.mapview3d.real && TT.mapview3d.real()) || null;
  const guardado = () => { const r = (TT.settings.ruta = TT.settings.ruta || {}); return (r[cfg.key] = r[cfg.key] || { van: [], salida: '' }); };
  // rapida: lo más corto · cubierta: evita lo que se ve de lejos · evita: además rodea las zonas de PvP.
  const MODOS = () => [['evita', TX('Evitar PvP'), TX('Rodea las zonas de PvP y los lugares que se ven de lejos, aunque camines más')], ['cubierta', TX('Con cobertura'), TX('Evita los lugares que se ven de lejos, pero puede cruzar zonas de PvP')], ['rapida', TX('Más corta'), TX('Directo, con riesgo: no evita nada')]];
  const modo = () => (['rapida', 'cubierta'].includes(TT.settings.rutaModo) ? TT.settings.rutaModo : 'evita');
  const zonas = () => (TT.pvp ? TT.pvp.activas(cfg.key) : []);
  const llave = (m) => (m.kind.startsWith('st:') ? 'h' : 'm') + m.p.map((v) => (v == null ? '' : Math.round(v))).join(',');
  // «<b>Misión</b><br>Objetivo…» -> las dos líneas en texto.
  const textos = (html) => { const d = document.createElement('div'); d.innerHTML = String(html || '').replace(/<br>/g, '\n'); const t = d.textContent.split('\n').map((x) => x.trim()).filter(Boolean); return [t[0] || TX('Misión'), t.slice(1).join(' · ')]; };
  const rotulo = (m) => m.ruta || textos(m.tooltip);
  const lugares = (m) => (m.group && !m.objectiveIds ? m.group.map((g) => g.p) : [m.p]);
  // Los puntos de una misma misión van juntos: una fila por misión, que se abre para elegir punto por punto.
  const abiertas = new Set();
  function grupos() {
    const G = new Map();
    for (const m of lista) { const [t] = rotulo(m), k = (m.kind.startsWith('st:') ? 'h' : 'm') + t; if (!G.has(k)) G.set(k, { k, t, L: [] }); G.get(k).L.push(m); }
    return [...G.values()];
  }
  function filaGrupo({ k, t, L }, van) {
    const una = (m, clase, titulo, texto) => { const q = llave(m); return `<label class="rt-it ${clase}"><input type="checkbox" data-ruta-va="${q}" ${van.has(q) ? 'checked' : ''}><span>${titulo ? `<b>${esc(titulo)}</b>` : ''}<small>${esc(texto)}</small></span></label>`; };
    if (L.length === 1) return una(L[0], '', t, rotulo(L[0])[1]);
    const n = L.filter((m) => van.has(llave(m))).length, ab = abiertas.has(k), textos = L.map((m) => rotulo(m)[1]);
    const veces = (x) => textos.filter((y) => y === x).length;
    const puntos = ab ? L.map((m, i) => una(m, 'rt-sub', '', textos[i] + (veces(textos[i]) > 1 ? TX` (lugar ${textos.slice(0, i + 1).filter((y) => y === textos[i]).length} de ${veces(textos[i])})` : ''))).join('') : '';
    return `<div class="rt-g"><div class="rt-gh"><label class="rt-it"><input type="checkbox" data-ruta-grupo="${esc(k)}" ${n === L.length ? 'checked' : ''} ${n && n < L.length ? 'data-medio' : ''}><span><b>${esc(t)}</b><small>${n && n < L.length ? TX`${n} de ${L.length} puntos` : TX`${L.length} puntos`} · ${esc([...new Set(textos)].filter(Boolean).join(' · '))}</small></span></label>
      <button class="rt-ab" data-ruta-abrir="${esc(k)}" aria-expanded="${ab}" title="${ab ? TX('Plegar') : TX('Elegir punto por punto')}">${ab ? '▾' : '▸'}</button></div>${puntos}</div>`;
  }
  const lejos = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  const cercano = (L) => (yo ? L.reduce((a, b) => (lejos(b, yo.p) < lejos(a, yo.p) ? b : a)) : L[0]);
  // Objeto que sale en uno de varios lugares: la ruta pasa por todos, menos los marcados «No está aquí» (valen hasta la
  // próxima partida). Los que están a menos de 25 m, en el mismo edificio, cuentan como una sola parada.
  // Lugares a los que no se llega caminando por el mapa, y cómo se llega (wiki).
  const APARTE = {
    woods: 'Al depósito de trenes solo se llega en el taxi del conductor del BTR.',
  };
  const vacios = new Set(), clave = (p) => cfg.key + p.map((v) => Math.round(v || 0)).join();
  function sitios(m) {
    // Varios objetivos en un solo ícono: una parada por cada lugar que quede a más de 25 m (una zona de eliminar se visita una vez).
    if (m.objectiveIds && m.group) {
      const S = [], baja = (g) => (g.kind === 'q_kill' ? 1 : 0);
      for (const g of m.group.filter((g) => !g.done).sort((a, b) => baja(a) - baja(b))) {
        if (baja(g) && S.some((x) => x.ids.has(g.objectiveId))) continue;
        let x = S.find((y) => lejos(y.p, g.p) < 25);
        if (!x) S.push(x = { m, p: g.p, L: [g.p], de: 1, ids: new Set(), que: new Set() });
        x.ids.add(g.objectiveId); if (g.que) x.que.add(g.que);
      }
      if (S.length) return S;
    }
    const C = [];
    for (const p of lugares(m)) { const c = C.find((x) => x.some((q) => lejos(p, q) < 25)); if (c) c.push(p); else C.push([p]); }
    const Q = C.map((L, i) => ({ m, L, i: i + 1, de: C.length, p: C.length > 1 ? cercano(L) : cercano(lugares(m)) })).filter((x) => !vacios.has(clave(x.L[0])));
    for (const x of Q) x.quedan = Q.length;
    return Q;
  }
  const descartados = () => elegidas().reduce((n, m) => { const Q = sitios(m); return n + (Q.length ? Math.max(0, Q[0].de - Q.length) : 0); }, 0);
  const punto = (m) => cercano(sitios(m).map((x) => x.p));

  // La app avisa cada vez que cambian las marcas del mapa.
  function datos(c, marcas, sal) {
    const otro = !cfg || cfg.key !== c.key;
    cfg = c; salidas = sal;
    if (otro) { activa = quiere = false; yo = null; resultado = corto = ''; turno++; fija = ''; metros.clear(); }
    const visto = new Set();
    lista = marcas.filter((m) => m.p && !m.done && (m.kind.startsWith('q_') || m.kind.startsWith('st:'))).filter((m) => { const k = llave(m) + '|' + rotulo(m)[0]; if (visto.has(k)) return false; visto.add(k); return true; })
      .sort((a, b) => b.kind.startsWith('st:') - a.kind.startsWith('st:'));
    pintar();
    if (activa && firma !== pedido()) trazar();
  }
  // La ruta sale sola en cuanto hay posición y destino, en cualquier orden, hasta que se apriete «Quitar».
  const hayDestino = () => !!cfg && (solo ? opciones().length > 0 : elegidas().length > 0 || salidas.some((x) => x.id === guardado().salida));
  // «Solo salida»: la línea va directo a una salida, sin misiones. Sin elegir, a la más cercana a pie (los tránsitos no cuentan:
  // llevan a otro mapa). Vale hasta la próxima partida. Se ofrecen las salidas que el mapa está mostrando (PMC o Scav).
  let solo = false, fija = '', metros = new Map();
  const opciones = () => { const V = salidas.filter((s) => s.seVe); return V.length ? V : salidas; };
  const TIPO = () => ({ pmc: 'PMC', scav: 'Scav', shared: TX('PMC y Scav'), transit: TX('Tránsito') });
  function filasSalida() {
    const m = (s) => (metros.has(s.id) ? metros.get(s.id) : undefined), peso = (s) => (m(s) == null ? 1e9 : m(s)), L = opciones().slice().sort((a, b) => peso(a) - peso(b) || (a.tipo === 'transit') - (b.tipo === 'transit') || a.nombre.localeCompare(b.nombre));
    if (fija && !L.some((s) => s.id === fija)) fija = '';
    const una = (id, t, x, d) => `<label class="rt-it"><input type="radio" name="rt-solo" data-ruta-solo="${esc(id)}" ${fija === id ? 'checked' : ''}><span><b>${esc(t)}</b><small>${esc(x)}</small></span>${d ? `<em>${d}</em>` : ''}</label>`;
    return una('', TX('La más cercana'), TX('Se salta las que piden algo especial'), '') + L.map((s) => una(s.id, s.nombre, [TIPO()[s.tipo], s.pide].filter(Boolean).join(' · '), m(s) === undefined ? '' : m(s) === null ? TX('sin camino') : m(s) + ' m')).join('');
  }
  function sola() {
    quiere = true;
    if (yo && hayDestino()) return trazar();
    if (activa) { quitar(); quiere = true; } else pintar();
  }
  const elegidas = () => { const v = new Set(guardado().van); return lista.filter((m) => v.delete(llave(m))); };   // delete: un lugar, una parada
  const parada = (m) => { const k = llave(m), r = rotulo(m), T = [...new Set(lista.filter((x) => llave(x) === k).map((x) => rotulo(x)[0]))]; return T.length > 1 ? [T.join(' + '), r[1]] : r; };
  const pedido = () => JSON.stringify([solo && [fija, opciones().map((s) => s.id)], elegidas().map(llave), guardado().salida, modo(), yo && yo.p, [...vacios], zonas().map((z) => z.id)]);

  function pintar() {
    const caja = $('#m-ruta');
    if (!caja || !cfg) return;
    const hay3d = !!(TT.mapas3d && TT.mapas3d.de(cfg.key));
    $('#m-ruta-panel').classList.toggle('hidden', !hay3d);
    if (!hay3d) return;
    $('#m-ruta-panel').classList.toggle('con-ruta', activa);
    $('#m-ruta-n').textContent = activa && !solo ? elegidas().length || '' : '';
    if (!vista()) { caja.innerHTML = TX('<p class="muted small">Las rutas se dibujan en la vista 3D.</p><button class="btn small" data-ruta="3d">Ver en 3D</button>'); return; }
    const g = guardado(), van = new Set(g.van), arriba = caja.querySelector('.rt-lista') ? caja.querySelector('.rt-lista').scrollTop : 0;
    const filas = grupos().map((x) => filaGrupo(x, van)).join(''), foco = caja.contains(document.activeElement) ? document.activeElement.dataset : null;
    const op = (tipo, t) => { const L = salidas.filter((s) => s.tipo === tipo); return L.length ? `<optgroup label="${t}">${L.map((s) => `<option value="${esc(s.id)}" ${s.id === g.salida ? 'selected' : ''}>${esc(s.nombre)}</option>`).join('')}</optgroup>` : ''; };
    caja.innerHTML = TX`<div class="rt-yo"><span>${yo ? esc(yo.texto) : TX('Saca una captura en la partida o marca dónde estás.')}</span><button class="btn small" data-ruta="marcar">Marcar</button></div>
      <div class="seg seg-wide rt-modo"><button data-ruta-que="" class="${solo ? '' : 'active'}" title="Une tus misiones elegidas y, si quieres, termina en una salida">Misiones</button><button data-ruta-que="1" class="${solo ? 'active' : ''}" title="La línea va directo a una salida, sin misiones">Solo salida</button></div>
      ${solo ? `<div class="rt-lista">${filasSalida()}</div>` : lista.length ? TX`<div class="rt-acc"><button data-ruta="cerca">Elegir las más cercanas</button><button data-ruta="nada">Ninguna</button></div><div class="rt-lista">${filas}</div>` : TX('<p class="muted small">No hay objetivos con lugar en este mapa con los filtros actuales.</p>')}
      ${solo ? '' : TX`<select data-ruta-sal aria-label="Terminar en"><option value="">Sin salida fija</option>${op('shared', TX('Salidas para todos'))}${op('pmc', TX('Salidas de PMC'))}${op('scav', TX('Salidas de Scav'))}${op('transit', TX('Tránsitos'))}</select>`}
      <div class="seg seg-wide rt-modo">${MODOS().map(([k, n, d]) => `<button data-ruta-modo="${k}" class="${modo() === k ? 'active' : ''}" title="${esc(d)}">${esc(n)}</button>`).join('')}</div>
      <div class="rt-acc2">${barra()}</div>
      <div id="m-ruta-res" aria-live="polite">${resultado}</div>`;
    if (caja.querySelector('.rt-lista')) caja.querySelector('.rt-lista').scrollTop = arriba;
    for (const c of caja.querySelectorAll('[data-medio]')) c.indeterminate = true;
    // Al repintar no se pierde el lugar del teclado.
    if (foco) for (const q of ['rutaVa', 'rutaGrupo', 'rutaAbrir', 'rutaSolo', 'rutaQue']) if (foco[q] != null) { const n = [...caja.querySelectorAll('input, button')].find((x) => x.dataset[q] === foco[q]); if (n) n.focus({ preventScroll: true }); }
  }
  let resultado = '', corto = '', pasos = [];
  // Siempre a la vista al pie del panel: lo que falta para trazar o, con la ruta puesta, su resumen.
  const barra = () => (activa ? TX`<button class="btn small primary" data-ruta="pasos" title="Ver las paradas en orden">${esc(corto || TX('Buscando…'))}</button><button class="btn small" data-ruta="quitar">Quitar</button>`
    : !hayDestino() ? TX('<button class="btn small primary" disabled>Elige una misión o una salida</button>')
      : !yo ? TX('<button class="btn small primary" data-ruta="marcar">Falta marcar dónde estás</button>')
        : TX('<button class="btn small primary" data-ruta="trazar">Trazar ruta</button>'));
  const resumir = (t) => { corto = t; const b = document.querySelector('#m-ruta .rt-acc2'); if (b) b.innerHTML = barra(); };
  // Baja el panel hasta las paradas.
  const verPasos = () => { const c = $('#m-ruta-panel .panel-body'), f = $('#m-ruta-res'); if (c && f) c.scrollTop += f.getBoundingClientRect().top - c.getBoundingClientRect().top - 8; };
  const decir = (h) => { resultado = h; const r = $('#m-ruta-res'); if (r) r.innerHTML = h; };

  // Campos minados del mapa (contornos en coordenadas del juego): las líneas los rodean y el mapa los pinta de rojo.
  TT.minas = (c) => { const ids = TT.logic.mapIdsForConfig(c), ya = new Set(), L = []; for (const id of ids) for (const h of (TT.D.maps[id] || {}).hazards || []) { const k = h.pos.map(Math.round).join(); if (h.type !== 'minefield' || !h.outline || h.outline.length < 3 || ya.has(k)) continue; ya.add(k); L.push({ o: h.outline, y: h.pos[1], alto: h.alto || 0 }); } return L; };
  async function trazar() {
    const v = vista();
    if (!v) return;
    const E = solo ? opciones() : null, faciles = E ? E.filter((x) => x.tipo !== 'transit' && !x.especial).length : 0, sel = solo ? [] : elegidas();
    let s = solo ? E.find((x) => x.id === fija) || E[0] : salidas.find((x) => x.id === guardado().salida);
    if (!yo || (!sel.length && !s)) { if (activa) quitar(); return; }
    if (sel.length > TOPE) { activa = true; turno++; firma = pedido(); v.borrarRuta(); v.numeros([]); pintar(); decir(''); return resumir(TX`Son ${sel.length}: deja ${TOPE} o menos`); }
    const mio = ++turno, estaba = activa;
    activa = true; firma = pedido();
    if (!v.lista()) { pintar(); return resumir(TX('Cargando el mapa…')); }   // sigue sola cuando termine de cargar
    let D = sel.flatMap(sitios);
    if (D.length > TOPE) D = sel.map((m) => ({ m, p: punto(m), de: 1 }));   // demasiadas paradas: de cada una, solo el lugar más cercano
    const destinos = D.map((x) => x.p);
    if (!estaba) pintar();
    resumir(TX('Buscando…')); decir(TX('<p>Buscando el mejor camino…</p>'));
    const r = await v.rutear({ inicio: yo.p, destinos, salida: s && s.p, pasos: s && s.pasos && s.pasos.map((x) => x.p), salidas: E && E.map((x) => x.p), cadenas: E && E.map((x) => (x.pasos ? x.pasos.map((y) => y.p) : null)), valen: E && E.map((x) => (fija ? x.id === fija : x.tipo !== 'transit' && (!x.especial || faciles === 0))), modo: modo() === 'rapida' ? 'rapida' : 'cubierta', zonas: zonas(), evitar: modo() === 'evita', minas: TT.minas(cfg) });
    if (!r || mio !== turno) return;
    if (r.metros) { E.forEach((x, i) => metros.set(x.id, r.metros[i] == null ? null : Math.round(r.metros[i]))); if (r.cual >= 0) s = E[r.cual]; }
    if (r.error) { v.numeros([]); resumir(TX('Sin camino: ver por qué')); return decir(`<p>${esc(TX(r.error))}</p>`); }
    pasos = r.tramos.map((t) => ({ t, p: t.salida ? s.p : t.palanca != null ? s.pasos[t.palanca].p : destinos[t.a], d: t.salida || t.palanca != null ? null : D[t.a], tx: t.palanca != null ? [s.nombre, TX`Primero: ${s.pasos[t.palanca].es}`] : t.salida ? [TX('Salida'), s.nombre] : D[t.a].que && D[t.a].que.size ? [rotulo(D[t.a].m)[0], [...D[t.a].que].join(' · ')] : parada(D[t.a].m) }));
    v.numeros(pasos.map((x) => x.p));
    const filas = pasos.map(({ t, tx, d }, i) => {
      const av = [];
      if (t.puertas) av.push(t.puertas > 1 ? TX`cruza ${t.puertas} puertas o pasos cerrados` : TX('cruza una puerta o paso cerrado'));
      if (t.falta > 8) av.push(TX`los últimos ${Math.round(t.falta)} m van en línea recta: ahí el mapa no tiene datos del suelo`);
      // El centro de una zona de eliminar puede estar en el aire: ahí la altura no dice nada.
      if (Math.abs(t.sube) > 2.5 && !(d && d.m.kind === 'q_kill')) av.push(TX`está unos ${Math.round(Math.abs(t.sube))} m más ${t.sube > 0 ? TX('arriba') : TX('abajo')} de donde termina el camino`);
      if (t.minas) av.push(TX('CUIDADO: aquí no hay otro camino y cruza un campo minado'));
      // El puente del faro: se avisa en el tramo que lo cruza.
      if (cfg.key === 'lighthouse') for (let k = 0; k < t.xyz.length; k += 4) if (t.xyz[k] < -190 && t.xyz[k] > -300 && t.xyz[k + 2] > 495) { av.push(TX('Cruza el puente del faro: está minado (91 minas, en rojo en el mapa 3D) y lo vigila Zryachiy. Solo se cruza a salvo con el transmisor DSP codificado (Digital secure DSP radio transmitter).')); break; }
      if (t.salida && s.pide) av.push(esc(s.pide));
      const sigue = i && pasos[i - 1].tx[0] === tx[0];   // otra parada de la misma misión: no se repite el nombre
      const varios = d && d.de > 1, cual = varios ? TX`Lugar posible ${d.i} de ${d.de}` : '';
      if (varios && d.quedan > 1) av.push(`<button class="btn small rt-no" data-ruta-vacio="${esc(d.L.map(clave).join('|'))}">${TX('No está aquí')}</button>`);
      return `<li data-ruta-paso="${i}" class="${sigue ? 'rt-sigue' : ''}"><i>${i + 1}</i><div>${sigue ? '' : `<b>${esc(tx[0])}</b>`}<small>${esc(varios ? (sigue ? cual : cual + ' · ' + tx[1]) : tx[1])}</small>${av.length ? `<small class="rt-av">${av.join(' · ')}</small>` : ''}</div><span>${Math.round(t.largo)} m</span></li>`;
    }).join('');
    resumir(pasos.length ? `${Math.round(r.largo)} m · ${pasos.length} ${pasos.length > 1 ? TX('paradas') : TX('parada')}` : TX('Sin camino: ver por qué'));
    const no = r.fuera.map((i) => D[i]).filter(Boolean).map((x) => rotulo(x.m)[0] + (x.de > 1 ? ` (${TX`Lugar posible ${x.i} de ${x.de}`})` : ''));
    const pvp = TT.pvp ? TT.pvp.cruce(cfg.key, r.tramos) : { total: 0, zonas: [] };
    const riesgo = !zonas().length ? '' : pvp.zonas.length ? TX`<p class="rt-pvp">${Math.round(pvp.total)} m por zonas de PvP: ${pvp.zonas.map(esc).join(' · ')}</p>` : TX('<p class="rt-pvp libre">No pasa por zonas de PvP</p>');
    decir(TX`<p class="rt-tot"><b>${Math.round(r.largo)} m</b> en total · ${Math.round(100 * r.visto / Math.max(1, r.largo))}% a la vista</p>${riesgo}
      <div class="rt-ley"><span><i style="background:#35c77f"></i>Cubierto</span><span><i style="background:#f0c23c"></i>A medias</span><span><i style="background:#ee5340"></i>Expuesto o PvP</span></div>
      <ol class="rt-pasos">${filas}</ol>${descartados() ? `<button class="btn small" data-ruta="volver">${TX`Volver a mostrar los descartados (${descartados()})`}</button>` : ''}${r.sinSalida ? TX('<p>No encontré camino a esa salida.</p>') : ''}${no.length ? TX`<p>Sin camino a pie: ${[...new Set(no)].map(esc).join(' · ')}</p>` : ''}${no.length && APARTE[cfg.key] ? `<p class="rt-av">${TX(APARTE[cfg.key])}</p>` : ''}`);
    if (solo) pintar();   // la lista queda ordenada por metros
  }
  function quitar() { activa = quiere = false; turno++; resultado = corto = ''; const v = vista(); if (v) { v.borrarRuta(); v.numeros([]); } pintar(); }
  // Posición nueva (captura de la partida o marcada a mano): la ruta abierta se recalcula sola.
  function posicion(p, texto) {
    if (!cfg || (yo && yo.p.join() === p.join())) return;
    yo = { p, texto };
    pintar();
    if (activa || (quiere && hayDestino())) trazar();
  }

  // Partida nueva: el objeto pudo salir en otro lugar, así que vuelven todos.
  function partida() {
    if (solo) { solo = false; fija = ''; if (activa) { quitar(); quiere = true; if (yo && hayDestino()) trazar(); } else pintar(); }
    if (!vacios.size) return;
    vacios.clear();
    document.dispatchEvent(new Event('tt-lugar-vacio'));
    if (activa) trazar();
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest || !e.target.closest('#m-ruta')) return;
    const b = e.target.closest('[data-ruta]'), md = e.target.closest('[data-ruta-modo]'), ps = e.target.closest('[data-ruta-paso]'), ab = e.target.closest('[data-ruta-abrir]');
    if (ab) { const k = ab.dataset.rutaAbrir; if (!abiertas.delete(k)) abiertas.add(k); return pintar(); }
    const qu = e.target.closest('[data-ruta-que]');
    if (qu) { solo = !!qu.dataset.rutaQue; fija = ''; pintar(); return sola(); }
    if (md) { TT.settings.rutaModo = md.dataset.rutaModo; TT.saveSettings(); pintar(); if (activa) trazar(); return; }
    const no = e.target.closest('[data-ruta-vacio]');
    if (no) { for (const k of no.dataset.rutaVacio.split('|')) vacios.add(k); document.dispatchEvent(new Event('tt-lugar-vacio')); return trazar(); }
    if (ps) { const v = vista(); if (v) v.irA(pasos[ps.dataset.rutaPaso].p); return; }
    if (!b) return;
    const q = b.dataset.ruta;
    if (q === '3d') { const x = $('#m-styles [data-style="3d"]'); if (x) x.click(); }
    else if (q === 'trazar') trazar();
    else if (q === 'quitar') quitar();
    else if (q === 'pasos') verPasos();
    else if (q === 'volver') { partida(); }
    else if (q === 'nada') { guardado().van = []; TT.saveSettings(); sola(); pintar(); }
    else if (q === 'cerca') {
      // Misiones completas, de la más cercana a la más lejana, hasta juntar unos 6 puntos.
      const de = yo ? yo.p : null, dist = (m) => lejos(punto(m), de), G = grupos(), van = [];
      if (de) { for (const x of G) x.L.sort((a, c) => dist(a) - dist(c)); G.sort((a, c) => dist(a.L[0]) - dist(c.L[0])); }
      for (const x of G) { if (van.length >= 6) break; if (van.length + x.L.length <= 8 || !van.length) van.push(...x.L.slice(0, TOPE).map(llave)); }
      guardado().van = van; TT.saveSettings(); pintar(); sola();
    } else if (q === 'marcar') {
      quiere = true;
      const v = vista();
      if (v && v.caminando()) return posicion(v.dondeCamino(), TX('Marcado donde estabas caminando.'));
      if (TT.mapview.pick((p) => posicion(p, TX('Marcado a mano.')))) { b.textContent = TX('Haz clic donde estás…'); b.classList.add('active'); }
    }
  });
  document.addEventListener('tt-marca-fin', () => { if (document.querySelector('#m-ruta [data-ruta="marcar"].active')) pintar(); });
  document.addEventListener('change', (e) => {
    const t = e.target;
    if (!t.closest || !t.closest('#m-ruta')) return;
    if (t.dataset.rutaSolo != null) { fija = t.dataset.rutaSolo; pintar(); return sola(); }
    if (t.dataset.rutaVa) { const g = guardado(), k = t.dataset.rutaVa; g.van = g.van.filter((x) => x !== k); if (t.checked) g.van.push(k); }
    else if (t.dataset.rutaGrupo) {
      const g = guardado(), x = grupos().find((y) => y.k === t.dataset.rutaGrupo), suyas = x ? x.L.map(llave) : [];
      g.van = g.van.filter((y) => !suyas.includes(y)); if (t.checked) g.van.push(...suyas);
    }
    else if (t.matches('[data-ruta-sal]')) guardado().salida = t.value;
    TT.saveSettings();
    pintar(); sola();
  });
  // Al entrar o salir de la vista 3D, el panel cambia; una ruta abierta no pasa de un motor a otro.
  document.addEventListener('tt-mapa-real', () => { activa = false; turno++; resultado = corto = ''; pintar(); if (vista() && quiere && yo && hayDestino()) trazar(); });
  document.addEventListener('tt-mapa-modo', () => { const v = vista(); if (activa && corto === TX('Cargando el mapa…') && v && v.lista()) trazar(); });
  return { datos, posicion, partida, vacio: (p) => !!cfg && vacios.has(clave(p)) };
})();
