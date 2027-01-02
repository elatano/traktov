// Mapa interactivo con Leaflet. La proyección replica la de tarkov.dev:
// coordenadas del juego (x, z) -> rotación -> transformación lineal -> píxeles del mapa.
window.TT = window.TT || {};

TT.mapview = (() => {
  let map = null;
  let cfg = null;
  let baseLayer = null;
  let markerLayer = null;
  let playerLayer = null;
  let labelLayer = null;
  let currentFloor = '';
  let plano = null;      // plano propio de este mapa (plano.js): {info, datos, capa}
  let ultimas = [], ultimoYo = null, conNombres = false; // para repetirlos cuando el plano termina de cargar
  let placed = []; // {marker, floor, floors, z}
  let spread = null; // lugares desplegados de un ícono agrupado: {src, layer, points, pinned}
  const markerIndex = {}; // objectiveId -> [marker]

  const pos = (p) => [p[2], p[0]]; // [z, x] como [lat, lng]

  function applyRotation(latLng, rotation) {
    if (!latLng.lng && !latLng.lat) return L.latLng(0, 0);
    if (!rotation) return latLng;
    const a = (rotation * Math.PI) / 180;
    const c = Math.cos(a), s = Math.sin(a);
    const x = latLng.lng, y = latLng.lat;
    return L.latLng(x * s + y * c, x * c - y * s);
  }

  function makeCRS(c) {
    const t = c.transform || [1, 0, 1, 0];
    return L.extend({}, L.CRS.Simple, {
      transformation: new L.Transformation(t[0], t[1], t[2] * -1, t[3]),
      projection: L.extend({}, L.Projection.LonLat, {
        project: (ll) => L.Projection.LonLat.project(applyRotation(ll, c.coordinateRotation)),
        unproject: (p) => applyRotation(L.Projection.LonLat.unproject(p), (c.coordinateRotation || 0) * -1),
      }),
    });
  }

  const getBounds = (b) => L.latLngBounds([b[0][1], b[0][0]], [b[1][1], b[1][0]]);

  function scaledBounds(b, f) {
    const cx = (b[0][0] + b[1][0]) / 2, cy = (b[0][1] + b[1][1]) / 2;
    const w = (b[1][0] - b[0][0]) * f, h = (b[1][1] - b[0][1]) * f;
    return getBounds([[cx - w / 2, cy - h / 2], [cx + w / 2, cy + h / 2]]);
  }

  // Piso en el que cae una posición, según las capas del mapa.
  function floorFor(p) {
    if (plano) return plano.datos ? TT.planos.nombre(plano.info.key, TT.planos.pisoDe(plano.datos, p)) : '';
    if (!cfg || !cfg.layers || !p || p[1] == null) return '';
    const y = p[1];
    for (const layer of cfg.layers) {
      for (const ext of layer.extents || []) {
        if (!ext.height || y < ext.height[0] || y >= ext.height[1]) continue;
        if (!ext.bounds) return layer.name;
        if (ext.bounds.some((b) => getBounds(b).contains(pos(p)))) return layer.name;
      }
    }
    return '';
  }

  function destroy() {
    cancelPick();
    collapse();
    clearHighlight();
    // Si se cambia de mapa en medio de un acercamiento, Leaflet seguiría animando un mapa que ya no existe.
    if (map) { map.stop(); map._animatingZoom = false; if (map._panAnim) map._panAnim.off(); L.DomEvent.off(map.getContainer(), 'scroll', map._onScroll, map); map.remove(); } // Leaflet no suelta ese "scroll" y el mapa viejo quedaba en la memoria
    capaZonas = null; map = null; baseLayer = null; currentFloor = ''; plano = null; ultimas = []; ultimoYo = null;
  }

  // Icebreaker: la imagen de tarkov.dev no calza con su propia transformación (el barco dibujado
  // es más corto: sus spawns, botín y salida caían fuera del casco y el jugador aparecía en el
  // agua). Esta otra lo calza con el barco: spawns de popa (z -78) y proa (z 82) en sus puntas y el
  // botín de los camarotes (z 20 a 50) sobre los camarotes dibujados. Solo se usa mientras
  // tarkov.dev siga con la transformación vieja (from).
  // Pisos: la planta principal de tarkov.dev es la misma imagen que su capa "Infirmary" (la cubierta
  // donde se parte), y sus alturas no calzan con las cubiertas reales (el piso de la enfermería está a
  // 18,4 m y la cubierta exterior de proa a 19,5: quedaban en capas distintas). Estas alturas salen de
  // los spawns y el botín de tarkov.dev; deck es el número de cubierta, que da
  // el número del ícono y si algo queda arriba (▲) o abajo (▼).
  const FIX = { icebreaker: { from: [2, 125, 3.5, 91], transform: [1.84, 128.6, 1.39, 136],
    main: { name: 'Infirmary', height: [18, 20.5] },
    floors: [
      ['Bridge Roof', 10, 43.8, 10000], ['Bridge', 9, 39.9, 43.8], ['Stairs (blocked)', 8, 37.5, 39.9],
      ["Officers' Deck", 7, 34.4, 37.5], ['Accommodation (upper)', 6, 32.2, 34.4], ['Accommodation (mid)', 5, 29.2, 32.2],
      ['Accommodation (lower)', 4, 26.2, 29.2], ['Gym/Canteen', 3, 22.9, 26.2], ['Helipad', 2, 20.5, 22.9],
      ['Storage/Security', 0, 15, 18], ['Fuel Pumps', -1, 11.9, 15], ['Fuel Pumps (lower)', -2, 8.8, 11.9],
      ['Engine Room (upper)', -3, 5.7, 8.8], ['Engine Room', -4, 3.5, 5.7], ['Control Room', -5, -10000, 3.5],
    ] } };

  function fixConfig(c) {
    const f = FIX[c.key];
    if (!f || JSON.stringify(c.transform) !== JSON.stringify(f.from)) return c;
    const [a0, a1, a2, a3] = f.from, [b0, b1, b2, b3] = f.transform;
    // Mismas posiciones en la imagen con la transformación nueva (px = t1 - t0·x, py = t2·z + t3).
    const mx = (x) => (b1 - (a1 - a0 * x)) / b0;
    const mz = (z) => (a2 * z + a3 - b3) / b2;
    const mb = (b) => b.map(([x, z]) => [mx(x), mz(z)]);
    let layers = (c.layers || []).map((l) => Object.assign({}, l, {
      extents: (l.extents || []).map((e) => (e.bounds ? Object.assign({}, e, { bounds: e.bounds.map(mb) }) : e)),
    }));
    let badges = null, heightRange = c.heightRange;
    if (f.floors) {
      const byName = Object.fromEntries(layers.map((l) => [l.name, l]));
      badges = {};
      layers = f.floors.filter(([name]) => byName[name]).map(([name, deck, lo, hi]) => {
        badges[name] = String(deck);
        return Object.assign({}, byName[name], { extents: [{ height: [lo, hi] }] });
      });
      heightRange = f.main.height;
    }
    return Object.assign({}, c, {
      transform: f.transform,
      bounds: mb(c.bounds),
      layers,
      badges,
      heightRange,
      labels: (c.labels || []).map((lb) => (lb.position ? Object.assign({}, lb, { position: [mx(lb.position[0]), mz(lb.position[1])] }) : lb)),
    });
  }

  function show(container, c) {
    destroy();
    c = fixConfig(c);
    cfg = c;
    const bounds = getBounds(c.bounds);
    map = L.map(container, {
      crs: makeCRS(c),
      minZoom: c.minZoom - 1, // un nivel extra para pantallas chicas (celular en horizontal)
      maxZoom: Math.max(7, c.maxZoom),
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      maxBounds: scaledBounds(c.bounds, 1.5),
      attributionControl: true,
    });
    // Ninguna ficha más alta que el mapa: si no cabe, se desplaza por dentro (y el mapa se corre para mostrarla).
    // Al pasar el mouse el mapa no se mueve, así que la ficha no puede pasar del espacio que hay sobre el marcador.
    // Si arriba no hay espacio (marcador pegado al borde superior), la ficha se abre bajo el marcador.
    map.on('popupopen', (e) => {
      const pop = e.popup;
      const el = pop.getElement();
      if (!el) return;
      if (!pop._offsetBase) pop._offsetBase = L.point(pop.options.offset);
      const size = map.getSize();
      const full = size.y - 90;
      const y = map.latLngToContainerPoint(pop.getLatLng()).y;
      const above = y - 60;
      const below = size.y - y - 50;
      const isBelow = !pop.options.autoPan && above < 260 && below > above;
      const h = Math.round(Math.max(160, Math.min(full, pop.options.autoPan ? full : isBelow ? below : above)));
      el.classList.toggle('pp-below', isBelow);
      el.classList.remove('pp-shift');
      // Sin pop.update(): con contenido en función, Leaflet rearmaría la ficha (y recargaría las fotos).
      const place = () => {
        if (!map.hasLayer(pop)) return;
        pop.options.maxHeight = h;
        pop._updateLayout();
        const base = pop._offsetBase;
        pop.options.offset = L.point(base.x, isBelow ? el.offsetHeight + 46 : base.y);
        pop._updatePosition();
        // Sin pasar bajo los paneles que flotan sobre el mapa (leyenda a la izquierda, pisos y misiones a la derecha).
        if (pop.options.autoPan) return;
        const r = el.getBoundingClientRect();
        let dx = 0;
        for (const n of map.getContainer().parentElement.querySelectorAll('.dock:has(> .panel), .legend, #m-sueltos > .panel')) {
          const b = n.getBoundingClientRect();
          if (!b.width || r.bottom <= b.top || r.top >= b.bottom) continue;
          const mid = (b.left + b.right) / 2;
          if (mid > (r.left + r.right) / 2 && r.right > b.left - 8) dx = Math.min(dx, b.left - 8 - r.right);
          else if (mid <= (r.left + r.right) / 2 && r.left < b.right + 8) dx = Math.max(dx, b.right + 8 - r.left);
        }
        if (!dx) return;
        el.classList.add('pp-shift');
        pop.options.offset = L.point(base.x + dx, pop.options.offset.y);
        pop._updatePosition();
      };
      pop._place = place;
      place();
      // La foto carga después y agranda la ficha: se recalcula para que no tape el marcador.
      if (!el._ppLoad) { el._ppLoad = true; el.addEventListener('load', () => pop._place && pop._place(), true); }
    });
    map.attributionControl.setPrefix(false);
    const propio = TT.planos.de(c.key);
    map.attributionControl.addAttribution(TX('Nombres y datos <a href="https://tarkov.dev" target="_blank" rel="noopener">tarkov.dev</a>'));
    map.fitBounds(bounds);

    // Un mapa sin plano propio muestra solo los íconos y los nombres.
    if (propio) {
      plano = { info: propio, datos: null, capa: null };
      const este = plano;
      TT.planos.abrir(c.key).then((datos) => {
        if (plano !== este) return;
        este.datos = datos;
        baseLayer = este.capa = TT.planos.capa(datos, { minZoom: map.getMinZoom(), maxZoom: map.getMaxZoom(), bounds: scaledBounds(c.bounds, 3) });
        este.capa.poner(TT.planos.numero(currentFloor));
        este.capa.addTo(map);
        const yo = ultimoYo;
        setMarkers(ultimas);
        setLabels(conNombres);
        if (yo) setPlayer(...yo);
      }).catch(() => { if (plano === este) { TT.planos.quitar(c.key); document.dispatchEvent(new Event('tt-mapa-cambio')); } });
    }
    labelLayer = L.layerGroup().addTo(map);
    markerLayer = L.layerGroup().addTo(map);
    playerLayer = L.layerGroup().addTo(map);
    return { style: 'svg', floors: propio ? propio.pisos : (c.layers || []).map((l) => l.name) };
  }

  function setFloor(name) {
    currentFloor = name || '';
    if (!map) return;
    if (plano && plano.capa) plano.capa.poner(TT.planos.numero(currentFloor));
    applyFloorDim();
    applyLabelFloor();
    document.dispatchEvent(new CustomEvent('tt-floor', { detail: currentFloor }));
  }

  // "2nd Floor" -> "2", "Underground" -> "-1", etc.
  function floorBadge(name) {
    if (!name) return '';
    if (plano) return String(TT.planos.numero(name));
    if (cfg && cfg.badges && cfg.badges[name] != null) return cfg.badges[name];
    const d = /(\d)/.exec(name);
    if (d) return d[1];
    if (/under|tunnel|basement|bunker|technical|garage|engine|fuel/i.test(name)) return '-1';
    return name.slice(0, 2);
  }

  // Número de piso para los íconos: 2, 3, -1… y "1" en la planta principal de los mapas con
  // varios niveles (en mapas abiertos, solo dentro de los edificios que tienen pisos).
  function markerBadge(p, floor) {
    if (floor) return floorBadge(floor);
    if (plano) return '';
    const layers = (cfg && cfg.layers) || [];
    if (!layers.length || !p) return '';
    for (const layer of layers) {
      for (const ext of layer.extents || []) {
        if (!ext.bounds) return '1';
        if (ext.bounds.some((b) => getBounds(b).contains(pos(p)))) return '1';
      }
    }
    return '';
  }

  // Nivel de un piso para saber si otro queda arriba o abajo: planta principal 1, "2nd Floor" 2,
  // subterráneos -1; si el nombre no lo dice, por la altura de sus capas.
  function floorLevel(name) {
    if (!name) return 1;
    const n = Number(floorBadge(name));
    if (!Number.isNaN(n)) return n;
    const layer = (cfg.layers || []).find((l) => l.name === name);
    const ext = layer && (layer.extents || []).find((e) => e.height);
    return ext && ext.height[1] <= 0 ? -1 : 2;
  }

  // Lo que está en otro piso (también la planta principal) se ve algo más tenue, detrás del resto y
  // con una flecha: ▲ si está más arriba que el piso que se está viendo, ▼ si está más abajo.
  function dimMarker(el, floor, floors) {
    const targets = floors || [floor];
    const off = !targets.includes(currentFloor);
    el.classList.toggle('off-floor', off);
    if (!off) { delete el.dataset.dir; return off; }
    const cur = floorLevel(currentFloor);
    const avg = targets.reduce((a, f) => a + floorLevel(f), 0) / targets.length;
    el.dataset.dir = avg > cur ? 'up' : 'down';
    return off;
  }

  function applyFloorDim() {
    for (const { marker, floor, floors, z } of placed) {
      const el = marker.getElement();
      const off = el ? dimMarker(el, floor, floors) : (floors ? !floors.includes(currentFloor) : floor !== currentFloor);
      marker.setZIndexOffset(z - (off ? 500 : 0));
    }
  }

  // markers: [{kind, p, outline, popup(): HTMLElement, objectiveId, done, tooltip}]
  function setMarkers(markers) {
    if (!map) return;
    ultimas = markers;
    collapse();
    markerLayer.clearLayers();
    placed = [];
    for (const k in markerIndex) delete markerIndex[k];
    const shift = TT.icons.sideBySide(markers);
    for (const m of markers) {
      const floor = floorFor(m.p);
      // Un ícono agrupado está "en este piso" si alguno de sus lugares lo está.
      const floors = m.group ? [...new Set(m.group.map((g) => floorFor(g.p)))] : null;
      const isOff = () => (floors ? !floors.includes(currentFloor) : floor !== currentFloor);
      const z = m.kind.startsWith('st:') ? 400 : m.kind.startsWith('q_') ? 200 : m.kind.startsWith('spawn') ? -200 : 0;
      const badge = floors ? (floors.length === 1 ? markerBadge(m.p, floor) : '') : markerBadge(m.p, floor);
      const marker = L.marker(pos(m.p), { icon: TT.icons.marker(m.kind, { badge, done: m.done, count: m.group ? m.group.length : 0, dx: shift.get(m) || 0 }), riseOnHover: true, zIndexOffset: z - (isOff() ? 500 : 0) });
      placed.push({ marker, floor, floors, z });
      marker.on('add', () => { const el = marker.getElement(); if (el) dimMarker(el, floor, floors); });
      if (m.group) {
        marker._group = m;
        marker.on('mouseover', () => expand(marker, false));
        marker.on('click', () => expand(marker, true));
      }
      // En pantallas táctiles un toque abre la etiqueta y la ventana a la vez (las dos con la imagen):
      // si el marcador tiene ventana, solo se muestra esa.
      // Con mouse, pasar por encima abre la misma ventana que el clic, así que tampoco lleva etiqueta.
      const touchOnly = window.matchMedia && matchMedia('(hover: none)').matches;
      if (m.tooltip && !m.popup && !m.group) marker.bindTooltip(m.tooltip, { direction: 'top', offset: [0, -8], className: m.tooltipClass || (m.tooltipAsync ? 'tip-ref' : '') });
      if (m.tooltipAsync && marker.getTooltip()) {
        marker.on('tooltipopen', () => {
          m.tooltipAsync().then((html) => { if (marker.isTooltipOpen()) marker.setTooltipContent(html); }).catch(() => {});
        });
      }
      if (m.popup) {
        marker.bindPopup(() => m.popup(floorFor(m.p)), { maxWidth: 320 });
        marker.on('popupopen', () => marker.closeTooltip());
        marker.on('click', () => {
          const f = floorFor(m.p);
          if (f !== currentFloor) { setFloor(f); }
        });
        if (!touchOnly) hoverPopup(marker, m.onClick);
        // Táctil: el primer toque resalta (la ventana taparía el mapa) y el segundo abre la ventana con las fotos.
        else if (m.onClick) marker.on('click', () => { if (m.onClick()) marker.closePopup(); });
      }
      let poly = null;
      if (m.outline && m.outline.length > 2) {
        poly = L.polygon(m.outline.map((o) => [o[1], o[0]]), { color: '#e5c100', weight: 1, fillOpacity: 0.12, interactive: false });
        marker.on('mouseover popupopen', () => poly.addTo(markerLayer));
        marker.on('mouseout', () => { if (!marker.isPopupOpen()) markerLayer.removeLayer(poly); });
        marker.on('popupclose', () => markerLayer.removeLayer(poly));
      }
      marker.addTo(markerLayer);
      for (const id of m.objectiveIds || (m.objectiveId ? [m.objectiveId] : [])) (markerIndex[id] = markerIndex[id] || []).push(marker);
    }
  }

  // Con mouse la ventana se abre al pasar por encima y se cierra al salir del marcador y de la
  // ventana. Un clic (en el marcador o dentro de la ventana) la deja fija hasta cerrarla.
  // onClick: el clic hace eso en vez de fijar la ventana.
  function hoverPopup(marker, onClick) {
    // Leaflet alterna la ventana con cada clic: abierta por el mouse, el clic la cerraría.
    marker.off('click', marker._openPopup, marker);
    let pinned = false;
    let timer = null;
    const cancel = () => { clearTimeout(timer); timer = null; };
    const closeLater = () => { cancel(); if (!pinned) timer = setTimeout(() => marker.closePopup(), 300); };
    const open = (pan) => {
      const popup = marker.getPopup();
      popup.options.autoPan = pan;
      if (!marker.isPopupOpen()) marker.openPopup();
      else if (pan && popup._adjustPan) popup._adjustPan();
    };
    marker.on('mouseover', () => { cancel(); if (!marker.isPopupOpen() && (!marker._canHover || marker._canHover())) open(false); });
    marker.on('mouseout', closeLater);
    marker.on('click', () => {
      cancel();
      if (onClick) { marker.closePopup(); onClick(); return; }
      pinned = true; open(true);
    });
    marker.on('popupopen', () => {
      const el = marker.getPopup().getElement();
      if (!el || el._hoverBound) return;
      el._hoverBound = true;
      el.addEventListener('mouseenter', cancel);
      el.addEventListener('mouseleave', closeLater);
      el.addEventListener('mousedown', () => { pinned = true; cancel(); });
    });
    marker.on('popupclose', () => { pinned = false; cancel(); });
  }

  // Ícono agrupado: muestra sus lugares posibles y difumina el resto del mapa mientras el mouse
  // siga cerca de ellos (con un clic quedan fijos hasta hacer clic en el mapa o presionar Esc).
  function expand(src, pin) {
    if (spread && spread.src === src) { spread.pinned = spread.pinned || pin; return; }
    collapse();
    const m = src._group;
    const touchOnly = window.matchMedia && matchMedia('(hover: none)').matches;
    // La zona amarilla de los objetivos de zona se ve mientras están desplegados y cuenta para "la zona".
    const outlines = m.group.filter((g) => g.outline && g.outline.length > 2).map((g) => g.outline);
    spread = { src, pinned: pin, armed: pin, layer: L.layerGroup(),
      points: [...m.group.map((g) => L.latLng(pos(g.p))), ...outlines.flat().map((o) => L.latLng(o[1], o[0]))] };
    for (const ol of outlines) L.polygon(ol.map((o) => [o[1], o[0]]), { color: '#e5c100', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(spread.layer);
    for (const g of m.group) {
      const floor = floorFor(g.p);
      const mk = L.marker(pos(g.p), { icon: TT.icons.marker(g.kind || m.kind, { badge: markerBadge(g.p, floor), done: g.done != null ? g.done : m.done }), riseOnHover: true, zIndexOffset: 3000 });
      mk.on('add', () => {
        const el = mk.getElement();
        if (!el) return;
        el.classList.add('in-focus', 'spread-in');
      });
      mk.bindPopup(() => g.popup(floorFor(g.p)), { maxWidth: 320 });
      mk.on('click', () => { if (spread) spread.pinned = true; if (floor !== currentFloor) setFloor(floor); });
      // Los lugares aparecen bajo el mouse: ninguno abre su ventana hasta que el mouse se mueva un
      // poco, así primero se ven todos.
      mk._canHover = () => !spread || spread.armed;
      if (!touchOnly) hoverPopup(mk);
      mk.addTo(spread.layer);
    }
    spread.layer.addTo(map);
    spread.zoneEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    spread.zoneEl.setAttribute('class', 'spread-zone');
    (map.getPane('ttZone') || map.createPane('ttZone')).appendChild(spread.zoneEl);
    drawZone();
    map.on('zoomstart', hideZone);
    map.on('zoomend', drawZone);
    const el = src.getElement();
    if (el) el.classList.add('focus-src');
    src.closeTooltip();
    map.getContainer().classList.add('focusing');
    map.on('mousemove', zoneCheck);
    map.on('click', mapClick);
    map.getContainer().addEventListener('mouseleave', leaveMap);
    map.getContainer().addEventListener('mousemove', armMove, true);
    map.getContainer().addEventListener('mouseover', armMove, true);
    map.getContainer().addEventListener('mousedown', downCheck, true);
    document.addEventListener('keydown', escCollapse);
  }

  function collapse() {
    if (!spread || !map) { spread = null; return; }
    map.removeLayer(spread.layer);
    if (spread.zoneEl) spread.zoneEl.remove();
    map.off('zoomstart', hideZone);
    map.off('zoomend', drawZone);
    const el = spread.src.getElement();
    if (el) el.classList.remove('focus-src');
    map.getContainer().classList.remove('focusing');
    map.off('mousemove', zoneCheck);
    map.off('click', mapClick);
    map.getContainer().removeEventListener('mouseleave', leaveMap);
    map.getContainer().removeEventListener('mousemove', armMove, true);
    map.getContainer().removeEventListener('mouseover', armMove, true);
    map.getContainer().removeEventListener('mousedown', downCheck, true);
    document.removeEventListener('keydown', escCollapse);
    spread = null;
  }

  // Arma las ventanas de los lugares cuando el mouse ya se movió un poco (eventos del navegador,
  // porque Leaflet no avisa al mapa del movimiento sobre los íconos).
  const armMove = (e) => {
    if (!spread || spread.armed) return;
    const c = map.mouseEventToContainerPoint(e);
    if (map.latLngToContainerPoint(spread.src.getLatLng()).distanceTo(c) > 12) spread.armed = true;
  };
  // Presionar sobre el ícono o sus lugares los deja fijos. El clic puede empezar en el ícono y
  // terminar en el lugar que apareció debajo: el navegador lo entrega al mapa y no debe cerrarlos.
  const downCheck = (e) => {
    if (!spread) return;
    spread.downOnMarker = !!(e.target.closest && e.target.closest('.in-focus, .focus-src'));
    if (spread.downOnMarker) spread.pinned = spread.armed = true;
  };
  const mapClick = () => { if (spread && !spread.downOnMarker) collapse(); };
  const escCollapse = (e) => { if (e.key === 'Escape') collapse(); };
  const leaveMap = () => { if (spread && !spread.pinned) collapse(); };

  // La "zona" (en píxeles de pantalla): si los lugares están juntos, el recuadro que los contiene
  // ensanchado ZONE_R con esquinas redondas; si están repartidos, un círculo alrededor de cada uno.
  // Es lo mismo que se dibuja en celeste, así se ve hasta dónde se puede mover el mouse.
  const ZONE_R = 70;
  function zoneShape() {
    const pts = spread.points.map((ll) => map.latLngToLayerPoint(ll));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const box = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    return { pts, box, boxed: box.x1 - box.x0 < 400 && box.y1 - box.y0 < 400 };
  }

  function inZone(lp) {
    const z = zoneShape();
    if (!z.boxed) return z.pts.some((p) => p.distanceTo(lp) < ZONE_R);
    const dx = Math.max(z.box.x0 - lp.x, 0, lp.x - z.box.x1), dy = Math.max(z.box.y0 - lp.y, 0, lp.y - z.box.y1);
    return Math.hypot(dx, dy) < ZONE_R;
  }

  function zoneCheck(e) {
    if (!spread || spread.pinned) return;
    const t = e.originalEvent && e.originalEvent.target;
    if (t && t.closest && t.closest('.leaflet-popup')) return;
    if (!inZone(e.layerPoint)) collapse();
  }

  // Dibujo de la zona: las figuras se unen con un filtro SVG (relleno parejo y un solo borde).
  function drawZone() {
    if (!spread || !spread.zoneEl) return;
    const z = zoneShape(), R = ZONE_R, pad = R + 4;
    const x0 = z.box.x0 - pad, y0 = z.box.y0 - pad, w = z.box.x1 - z.box.x0 + pad * 2, h = z.box.y1 - z.box.y0 + pad * 2;
    const shapes = z.boxed
      ? `<rect x="${z.box.x0 - R}" y="${z.box.y0 - R}" width="${z.box.x1 - z.box.x0 + R * 2}" height="${z.box.y1 - z.box.y0 + R * 2}" rx="${R}"/>`
      : z.pts.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="${R}"/>`).join('');
    const svg = spread.zoneEl;
    Object.assign(svg.style, { left: x0 + 'px', top: y0 + 'px', width: w + 'px', height: h + 'px', display: '' });
    svg.setAttribute('viewBox', `${x0} ${y0} ${w} ${h}`);
    svg.innerHTML = `<defs><filter id="tt-zone-f" x="${x0}" y="${y0}" width="${w}" height="${h}" filterUnits="userSpaceOnUse">
      <feMorphology in="SourceAlpha" operator="dilate" radius="1.5" result="big"/>
      <feComposite in="big" in2="SourceAlpha" operator="out" result="ring"/>
      <feFlood class="zf-line" result="lineC"/><feComposite in="lineC" in2="ring" operator="in" result="line"/>
      <feFlood class="zf-fill" result="fillC"/><feComposite in="fillC" in2="SourceAlpha" operator="in" result="fill"/>
      <feMerge><feMergeNode in="fill"/><feMergeNode in="line"/></feMerge></filter></defs>
      <g filter="url(#tt-zone-f)">${shapes}</g>`;
  }
  const hideZone = () => { if (spread && spread.zoneEl) spread.zoneEl.style.display = 'none'; };

  function focusObjective(objId) {
    const ms = markerIndex[objId];
    if (!ms || !ms.length || !map) return false;
    if (ms[0]._group) {
      map.fitBounds(L.latLngBounds(ms[0]._group.group.map((g) => pos(g.p))).pad(0.3), { maxZoom: cfg.maxZoom - 1 });
      expand(ms[0], true);
      return true;
    }
    if (ms.length === 1) map.setView(ms[0].getLatLng(), Math.max(map.getZoom(), cfg.maxZoom - 1));
    else map.fitBounds(L.latLngBounds(ms.map((m) => m.getLatLng())).pad(0.3), { maxZoom: cfg.maxZoom });
    ms[0].openPopup();
    return true;
  }

  // Palancas de una salida: las resalta numeradas y en orden, con una línea hasta la salida. Queda fijo
  // hasta hacer clic en el mapa, en la misma salida otra vez o Esc. d: {id, exit: {p, label}, steps: [{p, label, popup}]}
  let hl = null;
  const hlKey = (e) => { if (e.key === 'Escape') clearHighlight(); };
  function clearHighlight() {
    if (!hl) return;
    if (map) { map.removeLayer(hl.layer); map.off('click', clearHighlight); }
    document.removeEventListener('keydown', hlKey);
    hl = null;
  }
  function highlight(d) {
    if (!map) return false;
    const same = hl && hl.id === d.id;
    clearHighlight();
    if (same) return false;
    const touchOnly = window.matchMedia && matchMedia('(hover: none)').matches;
    const layer = L.layerGroup();
    const pts = [...d.steps.map((s) => s.p), d.exit.p].map((p) => L.latLng(pos(p)));
    L.polyline(pts, { color: '#6fe0ff', weight: 3, dashArray: '7 8', opacity: 0.9, interactive: false }).addTo(layer);
    d.steps.forEach((s, i) => {
      const floor = floorFor(s.p);
      const badge = markerBadge(s.p, floor);
      const mk = L.marker(pos(s.p), { icon: TT.icons.marker('switch', { badge }), zIndexOffset: 4000 });
      mk.on('add', () => { const el = mk.getElement(); if (el) el.classList.add('hl-lever'); });
      mk.bindTooltip(`<b>${d.steps.length > 1 ? `${i + 1}. ` : ''}${s.label}</b>${badge ? TX`<br>Piso: ${TX(floor) || TX('Planta principal')}` : ''}`, { permanent: true, direction: 'top', offset: [0, -14], className: 'hl-tip' });
      if (s.popup) {
        mk.bindPopup(s.popup, { maxWidth: 320 });
        if (!touchOnly) hoverPopup(mk);
      }
      mk.on('click', () => { if (floor !== currentFloor) setFloor(floor); });
      mk.addTo(layer);
    });
    L.marker(pos(d.exit.p), { icon: L.divIcon({ className: 'hl-exit', iconSize: [40, 40], iconAnchor: [20, 20] }), interactive: false, zIndexOffset: -900 })
      .bindTooltip(d.exit.label, { permanent: true, direction: 'bottom', offset: [0, 16], className: 'hl-tip' }).addTo(layer);
    layer.addTo(map);
    hl = { id: d.id, layer };
    map.on('click', clearHighlight);
    document.addEventListener('keydown', hlKey);
    // Primero hay que ir a la palanca: se muestra su piso y se encuadra junto con la salida.
    const first = floorFor(d.steps[0].p);
    if (first !== currentFloor) setFloor(first);
    map.fitBounds(L.latLngBounds(pts), { paddingTopLeft: [sidePad('left'), 110], paddingBottomRight: [sidePad('right'), 100], maxZoom: cfg.maxZoom - 2 });
    return true;
  }
  // Espacio que tapan los paneles de cada lado (leyenda a la izquierda, Pisos y Misiones a la derecha),
  // más medio cartel.
  function sidePad(side) {
    const box = map.getContainer().getBoundingClientRect();
    let w = 0;
    for (const el of document.querySelectorAll('#view-map .panel, #view-map .legend')) {
      const r = el.getBoundingClientRect();
      if (!r.width || r.height < 100 || r.width > box.width / 2) continue;
      const right = r.left + r.width / 2 > box.left + box.width / 2;
      if (right === (side === 'right')) w = Math.max(w, right ? box.right - r.left : r.right - box.left);
    }
    return Math.min(w, box.width * 0.3) + Math.min(120, box.width * 0.15);
  }

  // Posición del jugador sacada del nombre de una captura de pantalla.
  // opts.area: radio en metros para encuadrar solo la zona alrededor del jugador (modo seguimiento).
  function setPlayer(p, q, label, opts) {
    if (!map) return;
    ultimoYo = p ? [p, q, label, opts] : null;
    playerLayer.clearLayers();
    if (!p) return;
    const ll = L.latLng(pos(p));
    let angle = 0;
    if (q) {
      const [qx, qy, qz, qw] = q;
      const fx = 2 * (qx * qz + qw * qy);
      const fz = 1 - 2 * (qx * qx + qy * qy);
      const a = map.project(ll, 0);
      const b = map.project(L.latLng(p[2] + fz * 10, p[0] + fx * 10), 0);
      angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
    }
    const html = `<div class="mk-player"><div class="mk-player-arrow" style="transform: rotate(${angle}deg)"></div></div>`;
    L.marker(ll, { icon: L.divIcon({ className: '', html, iconSize: [36, 36], iconAnchor: [18, 18] }), zIndexOffset: 1000 })
      .bindTooltip(label || TX('Tu posición'), { direction: 'top', offset: [0, -14], permanent: false })
      .addTo(playerLayer);
    if (opts && opts.area) {
      const r = opts.area;
      L.circle(ll, { radius: r, color: '#c8d2dc', weight: 1, opacity: 0.5, fillOpacity: 0.04, dashArray: '4 6', interactive: false }).addTo(playerLayer);
      map.fitBounds(L.latLngBounds([p[2] - r, p[0] - r], [p[2] + r, p[0] + r]), { animate: true });
    } else {
      // Encuadra unos 150 m alrededor (en el celular el casi-máximo no dejaba ver nada); si ya se
      // acercó más a mano, se respeta su zoom y solo se centra.
      const r = 150;
      const z = map.getBoundsZoom(L.latLngBounds([p[2] - r, p[0] - r], [p[2] + r, p[0] + r]));
      map.setView(ll, Math.max(map.getZoom(), z));
    }
    const f = floorFor(p);
    if (f !== currentFloor) setFloor(f);
  }

  // Zonas de PvP: círculo rojo (borde cortado si el riesgo es medio) con su rótulo en el borde de arriba.
  let capaZonas = null;
  function setZonas(L0) {
    if (!map) return;
    if (capaZonas) capaZonas.remove();
    capaZonas = L.layerGroup().addTo(map);
    for (const z of L0 || []) {
      if (z.o) { L.polygon(z.o.map((q) => [q[1], q[0]]), { color: '#ffc400', weight: 2, opacity: 1, fillColor: '#ff8a00', fillOpacity: 0.4, interactive: false }).addTo(capaZonas); continue; }   // campo minado
      L.circle([z.z, z.x], { radius: z.r, color: '#ff3b30', weight: z.nivel > 1 ? 2 : 1.5, opacity: 0.9, dashArray: z.nivel > 1 ? null : '6 6', fillColor: '#ff2a1f', fillOpacity: z.nivel > 1 ? 0.2 : 0.11, interactive: false }).addTo(capaZonas);
      const alto = [[z.z + z.r, z.x], [z.z - z.r, z.x], [z.z, z.x + z.r], [z.z, z.x - z.r]].reduce((a, b) => (map.project(b, 0).y < map.project(a, 0).y ? b : a));
      L.marker(alto, { interactive: false, keyboard: false, zIndexOffset: -400, icon: L.divIcon({ className: 'pvp-rot', html: `<span class="${z.nivel > 1 ? '' : 'medio'}">PvP</span>`, iconSize: [0, 0] }) }).addTo(capaZonas);
    }
  }

  // Nombres de zonas del mapa (Dorms, Big Red…), sacados de la configuración de tarkov.dev.
  function setLabels(show) {
    if (!map) return;
    conNombres = show;
    labelLayer.clearLayers();
    // Los nombres crecen al acercar el mapa (si no, a mucho zoom quedan diminutos frente a los edificios).
    if (!map._lzBound) {
      map._lzBound = true;
      // Tamaño normal con el mapa completo a la vista (zoom mínimo); crece 1,5× por cada nivel de zoom.
      const scale = () => {
        const z = map.getZoom() - map.getMinZoom() - 1;
        map.getContainer().style.setProperty('--lz', Math.min(3.5, Math.max(1, Math.pow(1.5, z))).toFixed(2));
      };
      map.on('zoomend', scale);
      map.on('zoomend', applyLabelFloor);
      scale();
    }
    if (!show) return;
    for (const lb of cfg.labels || []) {
      const html = `<div class="map-label" style="font-size:calc(${(lb.size || 100) * 0.12}px * var(--lz, 1) * var(--nombres, 1));transform:translate(-50%,-50%) rotate(${lb.rotation || 0}deg)">${lb.text}</div>`;
      const mk = L.marker([lb.position[1], lb.position[0]], { icon: L.divIcon({ className: 'map-label-wrap', html, iconSize: [0, 0] }), interactive: false, zIndexOffset: -1000 });
      Object.assign(mk, labelFloor(lb));
      mk._lbSize = lb.size || 100;
      mk.addTo(labelLayer);
    }
    applyLabelFloor();
  }

  // Piso de cada nombre, por su rango de altura: el piso cuyo suelo cae dentro del rango. Los de afuera
  // (sin rango, o al nivel de la calle) se ven en todos los pisos; los demás, solo en el suyo.
  // Así en Interchange no se mezclan las tiendas del 2.º y 3.er piso con los garajes de abajo.
  function labelFloor(lb) {
    if (lb.bottom == null || lb.top == null) return { _lbFloor: '', _lbOut: true };
    if (plano) {
      const pisos = TT.planos.pisosDeNombre(lb, floorFor);
      return { _lbPisos: pisos, _lbOut: !pisos };
    }
    let best = null;
    for (const layer of cfg.layers || []) {
      const hs = (layer.extents || []).filter((e) => e.height).map((e) => e.height[0]);
      if (!hs.length) continue;
      const base = Math.min(...hs) + 2;
      if (base >= lb.bottom - 1 && base < lb.top + 1 && (!best || base > best.base)) best = { name: layer.name, base };
    }
    if (best) return { _lbFloor: best.name, _lbOut: false };
    return { _lbFloor: '', _lbOut: lb.bottom > -100 && lb.top <= 12 };
  }
  // Muestra los nombres del piso que se está viendo (y los de afuera), sin que se monten: primero los
  // grandes; cada uno se corre un poco hacia arriba o abajo si lo tapa otro nombre o un ícono, y si no
  // cabe se oculta hasta acercar el mapa. Cuántos salen lo elige el jugador (TT.settings.mapNames).
  let labelTurno = 0;
  function applyLabelFloor() {
    if (!map || !labelLayer) return;
    clearTimeout(labelTurno);
    labelTurno = setTimeout(acomodarNombres, 0);
  }
  function acomodarNombres() {
    if (!map || !labelLayer) return;
    const modo = TT.settings.mapNames, near = map.getZoom() - map.getMinZoom() >= 2.5, vistos = [];
    map.getContainer().style.setProperty('--nombres', TT.settings.mapNamesScale || 1);
    labelLayer.eachLayer((mk) => {
      const el = mk.getElement && mk.getElement();
      if (!el) return;
      const mine = mk._lbOut || (mk._lbPisos ? mk._lbPisos.has(currentFloor) : mk._lbFloor === currentFloor);
      const va = mine && (modo === 'todos' || mk._lbSize >= 75 || near);
      el.style.display = va ? '' : 'none';
      el.firstChild.style.top = '0px';
      if (va) vistos.push({ el, mk });
    });
    if (modo === 'todos' || !vistos.length) return;
    const caja = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    for (const v of vistos) v.c = caja(v.el.firstChild);
    const iconos = [];
    for (const { marker } of placed) {
      const el = marker.getElement();
      const mi = el && el.querySelector('.mi');
      if (mi) iconos.push([...caja(mi), el.classList.contains('off-floor') ? 0.5 : 1]); // los de otro piso estorban menos
    }
    const pocos = modo === 'pocos', aire = pocos ? [56, 34] : [4, 0], puestos = [...map.getContainer().querySelectorAll('.pvp-rot span')].map(caja);
    const pisa = (a, b, x, y) => a[0] < b[2] + x && b[0] < a[2] + x && a[1] < b[3] + y && b[1] < a[3] + y;
    vistos.sort((a, b) => b.mk._lbSize - a.mk._lbSize);
    for (const v of vistos) {
      const alto = v.c[3] - v.c[1];
      let mejor = null;
      for (const paso of pocos ? [0, -0.75, 0.75] : [0, -0.75, 0.75, -1.4, 1.4]) {
        const d = paso * alto, r = [v.c[0], v.c[1] + d, v.c[2], v.c[3] + d];
        if (puestos.some((o) => pisa(r, o, aire[0], aire[1]))) continue;
        const tapan = iconos.reduce((n, i) => n + (pisa(r, i, -3, -3) ? i[4] : 0), 0);
        if (!mejor || tapan < mejor.tapan) mejor = { r, d, tapan };
        if (!tapan) break;
      }
      if (!mejor || mejor.tapan > (pocos ? 0.5 : 1)) { v.el.style.display = 'none'; continue; }
      v.el.firstChild.style.top = Math.round(mejor.d) + 'px';
      puestos.push(mejor.r);
    }
  }

  function invalidate() { if (map) map.invalidateSize(); }
  // Volver a encuadrar el mapa completo (por ejemplo, al girar el celular).
  function fit() { if (map && cfg) map.fitBounds(getBounds(cfg.bounds)); }
  function currentConfig() { return cfg; }
  function getFloor() { return currentFloor; }

  // Posición del juego [x, y, z] para un punto del mapa. La altura sale del piso que se está viendo
  // (a mitad de su rango), para que el punto quede en ese piso.
  function gamePos(ll) {
    let y = null;
    if (plano && plano.datos && currentFloor) y = TT.planos.alturaDe(plano.datos, ll.lng, ll.lat, TT.planos.numero(currentFloor));
    const layer = currentFloor && cfg && (cfg.layers || []).find((l) => l.name === currentFloor);
    const ext = layer && (layer.extents || []).find((e) => e.height);
    if (ext) y = Math.round(((ext.height[0] + ext.height[1]) / 2) * 100) / 100;
    return [Math.round(ll.lng * 100) / 100, y, Math.round(ll.lat * 100) / 100];
  }

  // Marcar a mano: el siguiente clic en el mapa entrega su posición del juego. Esc cancela.
  let pickCb = null;
  const onPickKey = (e) => { if (e.key === 'Escape') cancelPick(); };
  function onPickClick(e) {
    const cb = pickCb;
    cancelPick();
    if (cb) cb(gamePos(e.latlng));
  }
  function pick(cb) {
    if (!map) return false;
    cancelPick();
    pickCb = cb;
    map.getContainer().classList.add('picking');
    map.once('click', onPickClick);
    document.addEventListener('keydown', onPickKey);
    return true;
  }
  function cancelPick() {
    if (map) { map.off('click', onPickClick); map.getContainer().classList.remove('picking'); }
    document.removeEventListener('keydown', onPickKey);
    if (pickCb) { pickCb = null; document.dispatchEvent(new Event('tt-marca-fin')); return true; }
    return false;
  }
  // Para ubicar puntos desde una captura del propio mapa: píxel del contenedor -> posición del juego.
  const pointToGame = (x, y) => (map ? gamePos(map.containerPointToLatLng([x, y])) : null);

  return { show, setFloor, setMarkers, setLabels, setZonas, floorBadge, focusObjective, highlight, clearHighlight, setPlayer, invalidate, fit, floorFor, currentConfig, getFloor, pick, cancelPick, pointToGame, destroy, fixConfig };
})();
