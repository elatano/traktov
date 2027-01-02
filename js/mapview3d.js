// Vista 3D del mapa: la opción «3D» junto a Abstracto. El mapa lo dibuja el motor de mapa3d-motor.js con las
// formas de mapa3d/datos. Tiene la misma interfaz que TT.mapview (mapview.js), así que la pestaña Mapa la usa
// igual: mismos íconos, ventanas al pasar el mouse, zonas de objetivos, íconos agrupados, palancas, tu posición
// y marcar puntos a mano.
// Los íconos son los mismos elementos HTML del mapa 2D, puestos encima del 3D en su (x, y, z).
// Solo dibuja cuando algo cambia (mover la vista, cambiar de piso): quieto no gasta GPU.
import * as THREE from 'three';
import { abrirMotor } from './mapa3d-motor.js';

const T = window.TT;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const touchOnly = window.matchMedia && matchMedia('(hover: none)').matches;

// ---------------------------------------------------------------- escena (una sola, se reutiliza)
let renderer = null, scene, camera, controls, root, pane, statusEl, tipEl, ro = null, container = null;
let real = null, realKey = '';      // motor del mapa abierto

// Pone a la vista la escena del motor.
function usar(e) {
  ({ renderer, scene, camera, controls } = e);
  const cv = root.querySelector(':scope > canvas');
  if (cv !== renderer.domElement) { if (cv) cv.remove(); root.prepend(renderer.domElement); }
}
function initRoot() {
  if (root) return;
  root = document.createElement('div');
  root.className = 'm3d';
  pane = document.createElement('div');
  pane.className = 'm3d-pane';
  root.appendChild(pane);
  statusEl = document.createElement('div');
  statusEl.className = 'm3d-status';
  root.appendChild(statusEl);
  tipEl = document.createElement('div');
  tipEl.className = 'leaflet-tooltip leaflet-tooltip-top m3d-tip';
  tipEl.style.display = 'none';
  pane.appendChild(tipEl);
  bindRoot();
}
const status = (t) => { if (statusEl) { statusEl.textContent = t || ''; statusEl.style.display = t ? '' : 'none'; } };

function render() { if (real) real.dibujar(); }
function size() { if (container && real) real.medir(container.clientWidth || 800, container.clientHeight || 600); }

const zoneFill = new THREE.MeshBasicMaterial({ color: '#e5c100', transparent: true, opacity: 0.16, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
const zoneWall = new THREE.MeshBasicMaterial({ color: '#e5c100', transparent: true, opacity: 0.22, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
const zoneLine = new THREE.LineBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0.95, depthTest: false });
// Cinta vertical (muro sin grosor) siguiendo un contorno cerrado en el plano (x, -z).
function wallRibbon(pts, base, h) {
  const pos = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    if (p.distanceTo(q) < 0.05) continue;
    pos.push(p.x, base, -p.y, q.x, base, -q.y, q.x, base + h, -q.y, p.x, base, -p.y, q.x, base + h, -q.y, p.x, base + h, -p.y);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

// ---------------------------------------------------------------- estado del mapa
let token = 0; // cambia con cada mapa: lo que llegue tarde de un mapa anterior se descarta
let cfg = null, currentFloor = '', showLabels = true;

// Piso en el que cae una posición del juego.
let planta = null; // plano del mismo mapa: dice si un punto alto está bajo techo o al aire libre
const floorFor = (p) => (real ? T.mapas3d.nombre(realKey, T.planos.corregir(planta, p, real.pisoDe)) : '');
const floorBadge = (name) => (name ? String(T.mapas3d.numero(name)) : '');
const markerBadge = (p, floor) => (floor && floor !== 'Piso 1' ? floorBadge(floor) : '');

// ---------------------------------------------------------------- cámara
let flyId = 0;
function flyTo(point, dist, dirOverride) {
  const id = ++flyId;
  if (!real) return;
  real.caminar(false);
  const from = controls.target.clone(), camFrom = camera.position.clone();
  const dir = dirOverride ? dirOverride.clone().normalize() : camFrom.clone().sub(from).normalize();
  const camTo = point.clone().add(dir.multiplyScalar(dist));
  const t0 = performance.now();
  const step = (now) => {
    if (id !== flyId || !container || !real) return;
    const k = Math.min(1, (now - t0) / 500), e = k * (2 - k);
    controls.target.lerpVectors(from, point, e);
    camera.position.lerpVectors(camFrom, camTo, e);
    controls.update();
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
// Encuadra puntos del juego (con un mínimo de radio en metros).
function framePoints(ps, minR = 60) {
  const ws = ps.map(worldOf);
  const box = new THREE.Box3().setFromPoints(ws);
  const c = box.getCenter(new THREE.Vector3());
  const sz = box.getSize(new THREE.Vector3());
  const r = Math.max(minR, Math.max(sz.x, sz.z) / 2);
  flyTo(c, (r / Math.tan((camera.fov * Math.PI) / 360)) * 1.25);
}

// ---------------------------------------------------------------- íconos (HTML encima del 3D)
// Cada elemento del panel guarda su posición en el mundo; tras cada dibujo se proyecta a la pantalla.
let items = []; // {el, w: Vector3, ax, ay, rec?, kind}
const V = new THREE.Vector3();
const worldOf = (p) => new THREE.Vector3(-p[0], (p[1] != null ? p[1] : real.suelo(-p[0], p[2])) + 1, p[2]);
function screenOf(w) {
  V.copy(w).project(camera);
  if (V.z > 1 || V.z < -1) return null;
  return [((V.x + 1) / 2) * container.clientWidth, ((1 - V.y) / 2) * container.clientHeight];
}
function syncOverlay() {
  if (!container || !cfg || !real) return;
  const W = container.clientWidth, H = container.clientHeight, lejos = camera.position.distanceTo(controls.target), puestos = [];
  for (const it of rotulosPvp) { const s = screenOf(it.w); if (s) puestos.push([s[0] - 15, s[1], 30]); }   // los nombres esquivan los rótulos de PvP
  for (const it of items) {
    if (it.lugar && !lugarVisible(it, lejos)) { if (!it.hidden) { it.el.style.display = 'none'; it.hidden = true; } continue; }
    const s = screenOf(it.w);
    const out = !s || s[0] < -60 || s[1] < -60 || s[0] > W + 60 || s[1] > H + 60 || (it.lugar && choca(puestos, s, it));
    if (out) { if (!it.hidden) { it.el.style.display = 'none'; it.hidden = true; } continue; }
    if (it.hidden) { it.el.style.display = ''; it.hidden = false; }
    // Etiquetas fijas (palancas, salida): centradas arriba o abajo de su punto.
    if (it.label) { it.ax = it.el.offsetWidth / 2; it.ay = it.label === 'top' ? it.el.offsetHeight + 18 : -24; }
    it.el.style.transform = `translate3d(${Math.round(s[0] - it.ax)}px, ${Math.round(s[1] - it.ay)}px, 0)`;
    it.sx = s[0]; it.sy = s[1];
    if (it.arrow) {
      const t = screenOf(it.arrow);
      if (t) it.el.querySelector('.mk-player-arrow').style.transform = `rotate(${(Math.atan2(t[1] - s[1], t[0] - s[0]) * 180) / Math.PI}deg)`;
    }
  }
  if (pop) placePopup();
  if (tipFor) placeTip();
}
// Nombres de lugares: los chicos salen al acercarse, y si dos se enciman queda el más grande.
function lugarVisible(it, lejos) {
  if (!showLabels || (currentFloor && it.pisos && !it.pisos.has(currentFloor))) return false;
  return T.settings.mapNames === 'todos' || it.talla >= 90 || lejos < 380;
}
function choca(puestos, s, it) {
  const modo = T.settings.mapNames, k = T.settings.mapNamesScale || 1, ax = modo === 'pocos' ? 56 : 0, ay = 18 * k + (modo === 'pocos' ? 34 : 0), w = it.ancho, x = s[0] - w / 2;
  if (modo === 'todos') return false;
  for (const o of puestos) if (Math.abs(o[1] - s[1]) < ay && x < o[0] + o[2] + ax && o[0] < x + w + ax) return true;
  puestos.push([x, s[1], w]);
  return false;
}
let lugares = [], numeros = [], mapaListo = false;
function ponerLugares() {
  removeItems(lugares); lugares = [];
  const L = (cfg.labels || []).filter((l) => l.text && l.position).sort((a, b) => (b.size || 100) - (a.size || 100));
  for (const l of L) {
    const pisos = T.planos.pisosDeNombre(l, floorFor), alto = !pisos ? null : l.bottom <= -100 ? l.top - 1 : l.top >= 500 ? l.bottom + 1 : (l.bottom + l.top) / 2, p = [l.position[0], alto, l.position[1]];
    const el = document.createElement('div');
    el.className = 'm3d-lugar'; el.textContent = l.text;
    const k = T.settings.mapNamesScale || 1, ancho = l.text.length * 7.2 * k + 8, it = addItem(el, worldOf(p), ancho / 2, 10 * k, { lugar: true, talla: l.size || 100, ancho, pisos });
    Object.assign(el.style, { width: ancho + 'px', fontSize: 13 * k + 'px', lineHeight: 20 * k + 'px' });
    lugares.push(it);
  }
}
// Números de las paradas de la ruta, junto al ícono de cada una.
function ponerNumeros(ps) {
  removeItems(numeros);
  numeros = ps.map((p, i) => { const el = document.createElement('div'); el.className = 'm3d-num'; el.textContent = i + 1; el.style.zIndex = '5500'; return addItem(el, worldOf(p), -6, 26); });
  render();
}
function addItem(el, w, ax, ay, extra) {
  el.style.position = 'absolute';
  el.style.left = '0';
  el.style.top = '0';
  pane.appendChild(el);
  const it = Object.assign({ el, w, ax, ay }, extra || {});
  items.push(it);
  return it;
}
function removeItems(list) {
  const set = new Set(list);
  for (const it of list) it.el.remove();
  items = items.filter((it) => !set.has(it));
}
function iconEl(icon, cls) {
  const o = icon.options;
  const el = document.createElement('div');
  el.className = (o.className || '') + ' m3d-mk' + (cls ? ' ' + cls : '');
  el.innerHTML = o.html;
  el.style.width = o.iconSize[0] + 'px';
  el.style.height = o.iconSize[1] + 'px';
  return { el, ax: o.iconAnchor[0], ay: o.iconAnchor[1], popY: o.popupAnchor ? o.popupAnchor[1] : -o.iconSize[1] / 2 };
}

function dimMarker(it) {
  const targets = it.floors || [it.floor];
  // Con el edificio completo se ve todo, y lo que está al aire libre se ve en cualquier piso.
  const off = currentFloor && !targets.includes(currentFloor) && !targets.includes('');
  it.el.classList.toggle('off-floor', !!off);
  if (!off) delete it.el.dataset.dir;
  else {
    const cur = T.mapas3d.numero(currentFloor);
    const avg = targets.reduce((a, f) => a + T.mapas3d.numero(f), 0) / targets.length;
    it.el.dataset.dir = avg > cur ? 'up' : 'down';
  }
  it.el.style.zIndex = String(1000 + (it.z || 0) - (off ? 500 : 0));
}
function dimAll() { for (const it of items) if (it.rec) dimMarker(it); }

let markerItems = [];
let markerIndex = {};
let ultimas = [], ultimoYo = null, espera = [];       // lo pedido mientras el mapa real termina de cargar
function setMarkers(list) {
  if (!cfg) return;
  ultimas = list;
  collapse();
  closePopup(true);
  hideTip();
  removeItems(markerItems);
  markerItems = [];
  markerIndex = {};
  const shift = T.icons.sideBySide(list);
  for (const m of list) {
    if (!m.p) continue;
    const floor = floorFor(m.p);
    const floors = m.group ? [...new Set(m.group.map((g) => floorFor(g.p)))] : null;
    const badge = floors ? (floors.length === 1 ? markerBadge(m.p, floor) : '') : markerBadge(m.p, floor);
    const ic = iconEl(T.icons.marker(m.kind, { badge, done: m.done, count: m.group ? m.group.length : 0, dx: shift.get(m) || 0 }));
    const z = m.kind.startsWith('st:') ? 400 : m.kind.startsWith('q_') ? 200 : m.kind.startsWith('spawn') ? -200 : 0;
    const it = addItem(ic.el, worldOf(m.p), ic.ax, ic.ay, { rec: m, floor, floors, z, popY: ic.popY });
    markerItems.push(it);
    dimMarker(it);
    bindMarker(it);
    for (const id of m.objectiveIds || (m.objectiveId ? [m.objectiveId] : [])) (markerIndex[id] = markerIndex[id] || []).push(it);
  }
  render();
}

function bindMarker(it) {
  const m = it.rec;
  const el = it.el;
  if (m.group) {
    el.addEventListener('mouseenter', () => expand(it, false));
    el.addEventListener('click', (e) => { e.stopPropagation(); expand(it, true); });
    return;
  }
  if (m.popup) {
    el.addEventListener('mouseenter', () => { cancelClose(); showZone(it); if (!touchOnly && (!it.canHover || it.canHover())) openPopup(it, false); });
    el.addEventListener('mouseleave', () => { if (!(pop && pop.it === it)) hideZone(it); closeLater(); });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      cancelClose();
      if (it.floor !== currentFloor) setFloor(it.floor);
      if (m.onClick) { closePopup(true); if (m.onClick() === false) openPopup(it, true); return; }
      openPopup(it, true);
    });
  } else if (m.tooltip) {
    el.addEventListener('mouseenter', () => { showZone(it); showTip(it, m.tooltip, m.tooltipClass || (m.tooltipAsync ? 'tip-ref' : '')); if (m.tooltipAsync) m.tooltipAsync().then((html) => { if (tipFor === it) tipEl.innerHTML = html; placeTip(); }).catch(() => {}); });
    el.addEventListener('mouseleave', () => { hideZone(it); hideTip(); });
    el.addEventListener('click', (e) => { e.stopPropagation(); if (it.floor !== currentFloor) setFloor(it.floor); if (m.onClick) m.onClick(); });
  }
}

// ---- etiqueta (tooltip) simple
let tipFor = null;
function showTip(it, html, cls) {
  tipFor = it;
  tipEl.className = 'leaflet-tooltip leaflet-tooltip-top m3d-tip ' + (cls || '');
  tipEl.innerHTML = html;
  tipEl.style.display = '';
  placeTip();
}
function placeTip() {
  if (!tipFor) return;
  if (tipFor.free) { tipEl.style.transform = `translate3d(${tipFor.sx + 14}px, ${tipFor.sy + 14}px, 0)`; return; }
  const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  tipEl.style.transform = `translate3d(${Math.round(tipFor.sx - w / 2)}px, ${Math.round(tipFor.sy + (tipFor.popY || -13) - h - 8)}px, 0)`;
}
function hideTip() { tipFor = null; tipEl.style.display = 'none'; }

// ---- zona del objetivo (contorno amarillo a su altura)
function zoneMesh(outline, y) {
  const w = outline.map((o) => [-o[0], o[1]]), pts = w.map((p) => new THREE.Vector2(p[0], -p[1]));
  const g = new THREE.Group();
  const suelo = new THREE.ShapeGeometry(new THREE.Shape(pts), 4);
  suelo.rotateX(-Math.PI / 2);
  suelo.translate(0, y + 0.1, 0);
  const fill = new THREE.Mesh(suelo, zoneFill);
  const wall = new THREE.Mesh(wallRibbon(pts, y, 3), zoneWall);
  const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(w.map((p) => new THREE.Vector3(p[0], y + 0.12, p[1]))), zoneLine);
  for (const o of [fill, wall, line]) { o.renderOrder = 30; g.add(o); }
  return g;
}
// Zonas de PvP: un disco rojo apoyado en el terreno, un muro bajo en el borde y su rótulo.
const pvpFill = [1, 2].map((n) => new THREE.MeshBasicMaterial({ color: '#ff2a1f', transparent: true, opacity: n > 1 ? 0.28 : 0.15, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
const pvpMuro = [1, 2].map((n) => new THREE.MeshBasicMaterial({ color: '#ff3b30', transparent: true, opacity: n > 1 ? 0.42 : 0.24, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
const pvpLinea = new THREE.LineBasicMaterial({ color: '#ff5a4f', transparent: true, opacity: 0.9, depthTest: false, toneMapped: false, fog: false });
// Campos minados: naranja, para que no se confundan con las zonas de PvP.
const minaFill = pvpFill[1].clone(), minaMuro = pvpMuro[1].clone(), minaLinea = pvpLinea.clone();
for (const [m, c, o] of [[minaFill, '#ff8a00', 0.45], [minaMuro, '#ff9a1a', 0.6], [minaLinea, '#ffc400', 1]]) { m.color.set(c); m.opacity = o; }
let zonasPvp = [], grupoPvp = null, rotulosPvp = [];
function setZonas(L) { zonasPvp = L || []; ponerZonas(); }
function borrarZonas() {
  removeItems(rotulosPvp); rotulosPvp = [];
  if (grupoPvp) { if (scene) scene.remove(grupoPvp); grupoPvp.traverse((x) => x.geometry && x.geometry.dispose()); grupoPvp = null; }
}
function ponerZonas() {
  borrarZonas();
  if (!real || !scene || !mapaListo) return;
  grupoPvp = new THREE.Group();
  const bajo = T.mapas3d.numero(currentFloor) < 0;
  if (!bajo) for (const z of zonasPvp) {
    // Campo minado: el contorno del juego, con puntos cada 5 m para que siga el terreno.
    const B = z.o && z.o.flatMap((p, i) => { const q = z.o[(i + 1) % z.o.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 5)); return Array.from({ length: n }, (_, k) => [-(p[0] + ((q[0] - p[0]) * k) / n), p[1] + ((q[1] - p[1]) * k) / n]); });
    const N = B ? B.length : 72, cx = B ? B.reduce((a, p) => a + p[0], 0) / N : -z.x, cz = B ? B.reduce((a, p) => a + p[1], 0) / N : z.z, base = real.suelo(cx, cz), A = B ? Math.max(4, Math.ceil(Math.max(...B.map((p) => Math.hypot(p[0] - cx, p[1] - cz))) / 4)) : 14, pos = [], idx = [], muro = [], mi = [], borde = [];
    // El terreno manda, pero un barranco no arrastra el círculo más de 25 m.
    const y = (x, q) => (B ? real.encima(x, q) : Math.max(base - 25, Math.min(base + 25, real.suelo(x, q)))) + (B ? 1.2 : 0.6);
    for (let a = 0; a <= A; a++) for (let i = 0; i < N; i++) {
      const t = (i / N) * Math.PI * 2, r = (z.r * a) / A, x = B ? cx + ((B[i][0] - cx) * a) / A : cx + Math.cos(t) * r, q = B ? cz + ((B[i][1] - cz) * a) / A : cz + Math.sin(t) * r;
      pos.push(x, y(x, q), q);
      if (a) { const p = (a - 1) * N + i, s = (a - 1) * N + ((i + 1) % N); idx.push(p, s, p + N, s, s + N, p + N); }
    }
    for (let i = 0; i < N; i++) {
      const k = (A * N + i) * 3, h = i * 2, s = ((i + 1) % N) * 2;
      muro.push(pos[k], pos[k + 1] - 1, pos[k + 2], pos[k], pos[k + 1] + (B ? 1.5 : Math.max(3, z.r * 0.07)), pos[k + 2]); mi.push(h, h + 1, s, h + 1, s + 1, s);
      borde.push(new THREE.Vector3(pos[k], pos[k + 1], pos[k + 2]));
    }
    const malla = (p, ix, m, orden) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const o = new THREE.Mesh(g, m); o.renderOrder = orden; grupoPvp.add(o); };
    malla(pos, idx, B ? minaFill : pvpFill[z.nivel - 1], B ? 6 : 5); malla(muro, mi, B ? minaMuro : pvpMuro[z.nivel - 1], B ? 7 : 6);
    const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(borde), B ? minaLinea : pvpLinea); l.renderOrder = 7; grupoPvp.add(l);
    if (B) continue;                                     // los campos minados llevan su ícono, no un rótulo
    const el = document.createElement('div'); el.className = 'pvp-rot'; el.innerHTML = `<span class="${z.nivel > 1 ? '' : 'medio'}">PvP</span>`; el.style.zIndex = '400';
    const alto = borde.reduce((a, b) => (b.z < a.z ? b : a));
    rotulosPvp.push(addItem(el, alto.clone(), 0, 0));
  }
  scene.add(grupoPvp);
  render();
}
function showZone(it) {
  const o = it.rec && it.rec.outline;
  if (!o || o.length < 3 || it.zone) return;
  it.zone = zoneMesh(o, it.w.y - 1);
  scene.add(it.zone);
  render();
}
function hideZone(it) {
  if (!it || !it.zone) return;
  scene.remove(it.zone);
  it.zone.traverse((x) => x.geometry && x.geometry.dispose());
  it.zone = null;
  render();
}

// ---- ventana (la misma de 2D, con las clases de Leaflet para que se vea igual)
let pop = null; // {it, el, content, pinned, below}
let closeTimer = null;
const cancelClose = () => { clearTimeout(closeTimer); closeTimer = null; };
const closeLater = () => { cancelClose(); if (pop && !pop.pinned) closeTimer = setTimeout(() => closePopup(true), 300); };
function openPopup(it, pinned) {
  if (pop && pop.it === it) { pop.pinned = pop.pinned || pinned; return; }
  closePopup(true);
  const el = document.createElement('div');
  el.className = 'leaflet-popup m3d-pop';
  el.innerHTML = TX('<a class="leaflet-popup-close-button" role="button" aria-label="Cerrar" href="#">×</a><div class="leaflet-popup-content-wrapper"><div class="leaflet-popup-content"></div></div><div class="leaflet-popup-tip-container"><div class="leaflet-popup-tip"></div></div>');
  const content = el.querySelector('.leaflet-popup-content');
  const body = it.rec.popup(it.floor);
  if (typeof body === 'string') content.innerHTML = body; else if (body) content.appendChild(body);
  el.querySelector('.leaflet-popup-close-button').addEventListener('click', (e) => { e.preventDefault(); closePopup(true); });
  el.addEventListener('mouseenter', cancelClose);
  el.addEventListener('mouseleave', closeLater);
  el.addEventListener('mousedown', () => { if (pop) pop.pinned = true; cancelClose(); });
  el.addEventListener('wheel', (e) => e.stopPropagation());
  pane.appendChild(el);
  pop = { it, el, content, pinned };
  showZone(it);
  sizePopup();
  // Las fotos cargan después y agrandan la ventana: se vuelve a medir.
  el.addEventListener('load', () => { sizePopup(); }, true);
}
function sizePopup() {
  if (!pop) return;
  const H = container.clientHeight;
  const y = pop.it.sy == null ? H / 2 : pop.it.sy;
  const above = y - 60, below = H - y - 50;
  pop.below = above < 260 && below > above;
  const h = Math.round(Math.max(160, Math.min(H - 90, pop.below ? below : above)));
  pop.content.style.maxHeight = h + 'px';
  pop.content.style.overflowY = 'auto';
  pop.el.classList.toggle('pp-below', pop.below);
  placePopup();
}
function placePopup() {
  const it = pop.it;
  if (it.sx == null) return;
  const el = pop.el;
  const w = el.offsetWidth, h = el.offsetHeight, W = container.clientWidth;
  let x = it.sx - w / 2;
  // Sin pasar bajo los paneles que flotan sobre el mapa (leyenda a la izquierda, pisos y misiones a la derecha).
  const box = container.getBoundingClientRect();
  for (const n of container.parentElement.querySelectorAll('.dock:has(> .panel), .legend, #m-sueltos > .panel')) {
    const b = n.getBoundingClientRect();
    if (!b.width) continue;
    const top = (pop.below ? it.sy + 20 : it.sy - h - 20) + box.top, bottom = top + h;
    if (bottom <= b.top || top >= b.bottom) continue;
    const l = x + box.left, r = l + w;
    if ((b.left + b.right) / 2 > (l + r) / 2 && r > b.left - 8) x -= r - (b.left - 8);
    else if ((b.left + b.right) / 2 <= (l + r) / 2 && l < b.right + 8) x += b.right + 8 - l;
  }
  x = Math.max(6, Math.min(W - w - 6, x));
  const y = pop.below ? it.sy + 22 : it.sy + (it.popY || -13) - h - 2;
  el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
}
function closePopup(force) {
  cancelClose();
  if (!pop || (!force && pop.pinned)) return;
  const it = pop.it;
  pop.el.remove();
  pop = null;
  hideZone(it);
}

// ---- ícono agrupado: muestra sus lugares mientras el mouse siga cerca (clic = fijos)
let spread = null; // {src, its, pinned, armed}
function expand(src, pin) {
  if (spread && spread.src === src) { spread.pinned = spread.pinned || pin; return; }
  collapse();
  closePopup(true);
  const m = src.rec;
  spread = { src, its: [], pinned: pin, armed: pin };
  for (const g of m.group) {
    const floor = floorFor(g.p);
    const ic = iconEl(T.icons.marker(g.kind || m.kind, { badge: markerBadge(g.p, floor), done: g.done != null ? g.done : m.done }), 'in-focus spread-in');
    const it = addItem(ic.el, worldOf(g.p), ic.ax, ic.ay, { rec: Object.assign({}, g, { kind: g.kind || m.kind }), floor, z: 3000, popY: ic.popY });
    it.el.style.zIndex = '4000';
    it.canHover = () => !spread || spread.armed;
    if (g.popup) {
      it.el.addEventListener('mouseenter', () => { cancelClose(); if (it.canHover()) openPopup(it, false); });
      it.el.addEventListener('mouseleave', closeLater);
      it.el.addEventListener('click', (e) => { e.stopPropagation(); if (spread) spread.pinned = true; if (floor !== currentFloor) setFloor(floor); openPopup(it, true); });
    }
    if (g.outline && g.outline.length > 2) { it.zone = zoneMesh(g.outline, it.w.y - 1); scene.add(it.zone); }
    spread.its.push(it);
  }
  src.el.classList.add('focus-src');
  container.classList.add('focusing');
  render();
}
function collapse() {
  if (!spread) return;
  for (const it of spread.its) hideZone(it);
  if (pop && spread.its.includes(pop.it)) closePopup(true);
  removeItems(spread.its);
  spread.src.el.classList.remove('focus-src');
  if (container) container.classList.remove('focusing');
  spread = null;
  render();
}
// Mientras no esté fijo: se cierra al alejar el mouse (más de 80 px de todos sus lugares).
function spreadMove(ev) {
  if (!spread) return;
  const r = container.getBoundingClientRect();
  const x = ev.clientX - r.left, y = ev.clientY - r.top;
  if (!spread.armed && Math.hypot(x - spread.src.sx, y - spread.src.sy) > 12) spread.armed = true;
  if (spread.pinned) return;
  if (ev.target.closest && ev.target.closest('.m3d-pop')) return;
  const pts = spread.its.concat([spread.src]).filter((it) => it.sx != null);
  if (!pts.some((it) => Math.hypot(x - it.sx, y - it.sy) < 80)) collapse();
}

function focusObjective(objId) {
  if (real && !real.lista()) { espera.push(() => focusObjective(objId)); return true; }
  const its = markerIndex[objId];
  if (!its || !its.length || !cfg) return false;
  const it = its[0], mio = token, sigue = () => (mio === token && markerIndex[objId] || [])[0]; // null si ya se abrió otro mapa
  if (it.rec.group) {
    framePoints(it.rec.group.map((g) => g.p));
    setTimeout(() => { const x = sigue(); if (x && x.rec.group) expand(x, true); }, 520);
    return true;
  }
  if (it.floor !== currentFloor) setFloor(it.floor);
  framePoints(its.map((x) => x.rec.p), 45);
  setTimeout(() => { if (!sigue()) return; render(); requestAnimationFrame(() => { const x = sigue(); if (x) openPopup(x, true); }); }, 540);
  return true;
}

// ---- palancas de una salida: numeradas y en orden, con línea hasta la salida (igual que en 2D)
let hl = null; // {id, its, line}
function clearHighlight() {
  if (!hl) return;
  removeItems(hl.its);
  if (hl.line) { scene.remove(hl.line); hl.line.geometry.dispose(); }
  if (pop && hl.its.includes(pop.it)) closePopup(true);
  hl = null;
  render();
}
function highlight(d) {
  if (!cfg) return false;
  if (real && !real.lista()) { espera.push(() => highlight(d)); return true; }
  const same = hl && hl.id === d.id;
  clearHighlight();
  if (same) return false;
  const its = [];
  const pts = [...d.steps.map((s) => s.p), d.exit.p];
  d.steps.forEach((s, i) => {
    const floor = floorFor(s.p);
    const badge = markerBadge(s.p, floor);
    const ic = iconEl(T.icons.marker('switch', { badge }), 'hl-lever');
    const it = addItem(ic.el, worldOf(s.p), ic.ax, ic.ay, { rec: { p: s.p, popup: s.popup || null }, floor, popY: ic.popY });
    it.el.style.zIndex = '5000';
    const lab = document.createElement('div');
    lab.className = 'leaflet-tooltip hl-tip m3d-label';
    lab.innerHTML = `<b>${d.steps.length > 1 ? `${i + 1}. ` : ''}${s.label}</b>${badge ? TX`<br>Piso: ${esc(TX(floor) || TX('Planta principal'))}` : ''}`;
    its.push(addItem(lab, it.w, 0, 0, { label: 'top' }));
    if (s.popup) {
      it.el.addEventListener('mouseenter', () => { cancelClose(); openPopup(it, false); });
      it.el.addEventListener('mouseleave', closeLater);
    }
    it.el.addEventListener('click', (e) => { e.stopPropagation(); if (floor !== currentFloor) setFloor(floor); if (s.popup) openPopup(it, true); });
    its.push(it);
  });
  const ex = document.createElement('div');
  ex.className = 'hl-exit';
  ex.style.width = ex.style.height = '40px';
  ex.style.pointerEvents = 'none';
  const exW = worldOf(d.exit.p);
  its.push(addItem(ex, exW, 20, 20));
  const exl = document.createElement('div');
  exl.className = 'leaflet-tooltip hl-tip m3d-label';
  exl.innerHTML = d.exit.label;
  its.push(addItem(exl, exW, 0, 0, { label: 'bottom' }));
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(worldOf)), new THREE.LineDashedMaterial({ color: '#6fe0ff', dashSize: 3, gapSize: 3, depthTest: false, transparent: true, opacity: 0.9 }));
  line.computeLineDistances();
  line.renderOrder = 40;
  scene.add(line);
  hl = { id: d.id, its, line };
  const first = floorFor(d.steps[0].p);
  if (first !== currentFloor) setFloor(first);
  framePoints(pts, 50);
  return true;
}

// ---------------------------------------------------------------- tu posición (capturas del juego)
let playerIt = null, playerArea = null;
function setPlayer(p, q, label, opts) {
  if (!cfg) return;
  ultimoYo = p ? [p, q, label, opts] : null;
  if (p && real && !real.lista()) return;
  if (playerIt) { removeItems([playerIt]); playerIt = null; }
  if (playerArea) { scene.remove(playerArea); playerArea.geometry.dispose(); playerArea = null; }
  if (!p) { render(); return; }
  const el = document.createElement('div');
  el.innerHTML = '<div class="mk-player"><div class="mk-player-arrow"></div></div>';
  el.title = label || TX('Tu posición');
  el.style.zIndex = '6000';
  el.style.pointerEvents = 'auto';
  const w = worldOf(p);
  let arrow = null;
  if (q && q.length === 4) {
    const [qx, qy, qz, qw] = q;
    const fx = 2 * (qx * qz + qw * qy), fz = 1 - 2 * (qx * qx + qy * qy);
    arrow = worldOf([p[0] + fx * 10, p[1], p[2] + fz * 10]);
  } else el.querySelector('.mk-player-arrow').style.display = 'none';
  playerIt = addItem(el, w, 18, 18, { arrow });
  const f = floorFor(p);
  if (f !== currentFloor) setFloor(f);
  const tanH = Math.tan((camera.fov * Math.PI) / 360);
  if (opts && opts.area) {
    const r = opts.area;
    const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 64 }, (_, i) => new THREE.Vector3(w.x + r * Math.cos((i / 64) * Math.PI * 2), w.y - 0.6, w.z + r * Math.sin((i / 64) * Math.PI * 2)))), new THREE.LineBasicMaterial({ color: '#c8d2dc', transparent: true, opacity: 0.5, depthTest: false }));
    ring.renderOrder = 35;
    scene.add(ring);
    playerArea = ring;
    flyTo(w, (r / tanH) * 1.2);
  } else {
    // Unos 150 m alrededor; si ya se acercó más a mano, se respeta y solo se centra.
    flyTo(w, Math.min(camera.position.distanceTo(controls.target), (150 / tanH) * 1.1));
  }
}

// ---------------------------------------------------------------- marcar a mano
let pickCb = null;
const onPickKey = (e) => { if (e.key === 'Escape') cancelPick(); };
function rayToFloor(x, y) {
  const r = container.getBoundingClientRect();
  return real ? real.tocar(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2) : null;
}
// Posición del juego [x, y, z] de un punto del mapa.
const gamePos = (pt) => [-pt.x, pt.y + 0.5, pt.z].map((v) => Math.round(v * 100) / 100);
function pick(cb) {
  if (!cfg) return false;
  cancelPick();
  pickCb = cb;
  container.classList.add('picking');
  document.addEventListener('keydown', onPickKey);
  return true;
}
function cancelPick() {
  if (container) container.classList.remove('picking');
  document.removeEventListener('keydown', onPickKey);
  if (pickCb) { pickCb = null; document.dispatchEvent(new Event('tt-marca-fin')); return true; }
  return false;
}
function pointToGame(x, y) {
  if (!cfg || !container) return null;
  const r = container.getBoundingClientRect();
  const pt = rayToFloor(x + r.left, y + r.top);
  return pt ? gamePos(pt) : null;
}

// ---------------------------------------------------------------- mouse sobre el 3D
function bindMouse(cv) {
  let downAt = null;
  cv.addEventListener('pointerdown', (ev) => { downAt = [ev.clientX, ev.clientY]; });
  cv.addEventListener('pointerup', (ev) => {
    if (!downAt || ev.button !== 0 || Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > 4) return;
    if (pickCb) {
      const pt = rayToFloor(ev.clientX, ev.clientY);
      if (!pt) return;                                 // clic fuera del mapa: se sigue esperando
      const cb = pickCb;
      cancelPick();
      cb(gamePos(pt));
      return;
    }
    // Clic en el mapa: cierra la ventana fija, los lugares desplegados y las palancas.
    closePopup(true);
    collapse();
    clearHighlight();
  });
  cv.addEventListener('dblclick', (ev) => {
    const p = real && !real.caminando() && rayToFloor(ev.clientX, ev.clientY);
    if (p) flyTo(p.clone(), Math.min(camera.position.distanceTo(controls.target), 70));
  });
}
function bindRoot() {
  root.addEventListener('pointermove', spreadMove);
  root.addEventListener('mouseleave', () => { if (spread && !spread.pinned) collapse(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !container) return;
    collapse();
    clearHighlight();
    closePopup(true);
  });
  // E sube y Q baja un piso. Caminando, las maneja el motor.
  document.addEventListener('keydown', (e) => {
    if (!real || !real.lista() || real.caminando() || !container || !container.offsetParent || e.ctrlKey || e.altKey || e.metaKey) return;
    if ((e.code !== 'KeyE' && e.code !== 'KeyQ') || /input|select|textarea/i.test(e.target.tagName)) return;
    const nums = T.mapas3d.de(realKey).pisos.map(T.mapas3d.numero).sort((a, b) => a - b), n = real.piso(), sube = e.code === 'KeyE';
    if (!n && sube) return setFloor('Piso 1');
    const L = [...nums, 0], i = Math.max(0, Math.min(L.length - 1, L.indexOf(n) + (sube ? 1 : -1)));
    setFloor(T.mapas3d.nombre(realKey, L[i]));
  });
}

// ---------------------------------------------------------------- interfaz (la misma de mapview.js)
function show(el, c) {
  destroy();
  c = T.mapview2d && T.mapview2d.fixConfig ? T.mapview2d.fixConfig(c) : c;
  container = el;
  initRoot();
  // Leaflet deja sus clases en el contenedor al quitarse (y con ellas estilos que no corresponden aquí).
  [...el.classList].filter((k) => k.startsWith('leaflet-')).forEach((k) => el.classList.remove(k));
  container.appendChild(root);
  if (!ro) ro = new ResizeObserver(() => size());
  ro.observe(container);
  token++;
  cfg = c;
  return abrirReal(c, T.mapas3d.de(c.key));
}
function abrirReal(c, info) {
  mapaListo = false; currentFloor = ''; realKey = c.key; ultimas = []; ultimoYo = null; espera = [];
  status(TX('Cargando el mapa…'));
  const my = token, mio = (f) => (...a) => { if (my === token) f(...a); };
  real = abrirMotor(info.carpeta, container.clientWidth || 800, container.clientHeight || 600, {
    cuadro: mio(syncOverlay),
    mueve: mio(() => { flyId++; }),                      // una tecla corta el vuelo en curso
    piso: mio((n) => setFloor(T.mapas3d.nombre(realKey, n))),
    caminar: mio((si) => { root.classList.toggle('caminando', si); status(si ? TX('W A S D caminar · Shift correr · arrastrar para mirar · E subir de piso · Q bajar · Esc salir') : ''); document.dispatchEvent(new Event('tt-mapa-modo')); }),
    lista: mio((etapa) => {
      mapaListo = true;
      ponerLugares();
      ponerZonas();
      setMarkers(ultimas);
      if (etapa === 1) return status('');
      document.dispatchEvent(new Event('tt-mapa-modo'));
      if (currentFloor) setFloor(currentFloor);
      if (ultimoYo) setPlayer(...ultimoYo);
      for (const f of espera.splice(0)) f();
    }),
    // Sin los datos del mapa (o si algo falla al abrirlo) queda el plano abstracto.
    error: mio((e) => { console.error(e); T.mapas3d.quitar(c.key); document.dispatchEvent(new Event('tt-mapa-cambio')); }),
  });
  usar(real);
  // La tarjeta de video se reinició: las formas ya no están en su memoria ni en la nuestra, así que el mapa se abre de nuevo.
  renderer.domElement.addEventListener('webglcontextrestored', mio(() => document.dispatchEvent(new Event('tt-mapa-cambio'))));
  planta = null;
  if (T.planos.de(c.key)) T.planos.abrir(c.key).then(mio((P) => { planta = P; if (ultimas.length) setMarkers(ultimas); }), () => {});
  bindMouse(renderer.domElement);
  document.dispatchEvent(new Event('tt-mapa-real'));
  return { style: '3d', floors: info.pisos };
}
function cerrarReal() {
  if (!real) return;
  const m = real;
  borrarZonas(); mapaListo = false;
  removeItems(lugares.concat(numeros)); lugares = []; numeros = [];
  real = null; realKey = ''; ultimoYo = null; espera = [];
  root.classList.remove('caminando');
  // Estos colores son de todos los mapas: si no se sueltan, cada uno retiene en la memoria cada mapa 3D en el que se usó.
  for (const c of [zoneFill, zoneWall, zoneLine, pvpLinea, minaFill, minaMuro, minaLinea, ...pvpFill, ...pvpMuro]) c.dispose();
  m.cerrar();
  renderer = scene = camera = controls = null;
  document.dispatchEvent(new Event('tt-mapa-real'));
}
// Lo que usa el panel de pisos y el de rutas.
const fachada = {
  lista: () => real.lista(), rutear: (q) => real.rutear(q), borrarRuta: () => real.borrarRuta(), numeros: ponerNumeros,
  irA: (p) => { const f = floorFor(p); if (f !== currentFloor) setFloor(f); flyTo(worldOf(p), 60); },
  caminar: () => { const si = !real.caminando(), w = si && playerIt ? playerIt.w.clone().setY(playerIt.w.y - 1) : null; real.caminar(si, w); },
  caminando: () => real.caminando(), dondeCamino: () => [-camera.position.x, real.pies() + 0.5, camera.position.z].map((v) => Math.round(v * 100) / 100),
  arriba: () => real.arriba(), liviano: () => real.liviano(), ponerLiviano: (si) => real.ponerLiviano(si), motor: () => real,
};
function destroy() {
  token++;
  cancelPick();
  collapse();
  clearHighlight();
  closePopup(true);
  if (tipEl) hideTip();
  if (playerArea) { scene.remove(playerArea); playerArea = null; }
  removeItems(items.slice());
  items = []; markerItems = []; markerIndex = {}; playerIt = null;
  if (ro && container) ro.unobserve(container);
  cerrarReal(); // antes de sacarlo de la página: después, los controles no encuentran el documento y no sueltan el teclado
  if (root && root.parentNode) root.parentNode.removeChild(root);
  if (container) container.classList.remove('focusing', 'picking');
  container = null;
  cfg = null;
}
function setFloor(name) {
  currentFloor = name || '';
  if (real) { real.ponerPiso(T.mapas3d.numero(currentFloor)); dimAll(); if (zonasPvp.length) ponerZonas(); render(); }
  document.dispatchEvent(new CustomEvent('tt-floor', { detail: currentFloor }));
}
function setLabels(on, talla) { showLabels = !!on; if (talla && cfg && real) ponerLugares(); render(); }
function invalidate() { size(); }
function fit() { if (real) real.verTodo(); }
const currentConfig = () => cfg;
const getFloor = () => currentFloor;

T.mapview3d = { show, setFloor, setMarkers, setLabels, setZonas, floorBadge, focusObjective, highlight, clearHighlight, setPlayer, invalidate, fit, floorFor, currentConfig, getFloor, pick, cancelPick, pointToGame, destroy, real: () => (real ? fachada : null) };
document.dispatchEvent(new Event('tt-3d-ready'));
