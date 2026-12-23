// Vista 3D del mapa: la opción «3D» junto a Abstracto y Satélite. Si el mapa tiene formas reales
// (mapas3d.js) las dibuja el motor de mapa3d-motor.js; si no, se arma la versión simple de aquí. Tiene la misma interfaz que
// TT.mapview (mapview.js), así que la pestaña Mapa la usa igual: mismos íconos, ventanas al pasar el
// mouse, zonas de objetivos, íconos agrupados, palancas, tu posición y marcar puntos a mano.
// Levanta en 3D el mismo SVG de tarkov.dev: edificios como bloques, cada piso como losa con muros
// bajos a su altura real, escaleras en amarillo y la imagen satelital en el suelo.
// Los íconos son los mismos elementos HTML del mapa 2D, puestos encima del 3D en su (x, y, z).
// Solo dibuja cuando algo cambia (mover la vista, cambiar de piso): quieto no gasta GPU.
import * as THREE from 'three';
import { SVGLoader } from './vendor/three/SVGLoader.js';
import { MapControls } from './vendor/three/MapControls.js';
import { abrirMotor } from './mapa3d-motor.js';

const T = window.TT;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const touchOnly = window.matchMedia && matchMedia('(hover: none)').matches;

// ---------------------------------------------------------------- escena (una sola, se reutiliza)
let renderer = null, scene, camera, controls, sun, world, root, pane, statusEl, tipEl, ro = null, container = null;
let simple = null;                  // escena de la versión simple (una sola)
let real = null, realKey = '';      // motor de formas reales del mapa abierto
const SUN_DIR = new THREE.Vector3(-0.5, 1, 0.35).normalize();

// Pone a la vista la escena de la versión simple o la del motor de formas reales.
function usar(e) {
  ({ renderer, scene, camera, controls } = e);
  const cv = root.querySelector(':scope > canvas');
  if (cv !== renderer.domElement) { if (cv) cv.remove(); root.prepend(renderer.domElement); }
}
function initGL() {
  initRoot();
  if (simple) return usar(simple);
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#1e2a31');
  camera = new THREE.PerspectiveCamera(32, 1, 1, 20000);
  scene.add(new THREE.HemisphereLight('#f2f6fa', '#4a5248', 1.55));
  sun = new THREE.DirectionalLight('#fff4e2', 2.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.6;
  scene.add(sun, sun.target);
  world = new THREE.Group();
  scene.add(world);
  controls = new MapControls(camera, renderer.domElement);
  controls.maxPolarAngle = Math.PI * 0.46;
  controls.zoomToCursor = true;
  controls.screenSpacePanning = false;
  controls.addEventListener('change', () => { labelsByDistance(); render(); });
  simple = { renderer, scene, camera, controls };
  usar(simple);
  bindMouse(renderer.domElement);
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

let pending = false;
function render() {
  if (real) return real.dibujar();
  if (pending || !renderer || !container) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; if (!container) return; renderer.render(scene, camera); syncOverlay(); });
}
function size() {
  if (!container) return;
  const w = container.clientWidth || 800, h = container.clientHeight || 600;
  if (real) return real.medir(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  render();
}

// ---------------------------------------------------------------- proyección (igual que mapview.js)
// juego (x, z) -> rotación -> transformación -> píxel del mapa 2D -> metros (dividiendo por la escala).
function makeProjector(c) {
  const t = c.transform || [1, 0, 1, 0];
  const a = ((c.coordinateRotation || 0) * Math.PI) / 180;
  const co = Math.cos(a), si = Math.sin(a);
  const toPx = (x, z) => {
    let lng = x, lat = z;
    if (a && (lng || lat)) { const nl = lng * si + lat * co; lng = lng * co - lat * si; lat = nl; }
    return [t[0] * lng + t[1], -t[2] * lat + t[3]];
  };
  const toWorld = (x, z) => { const p = toPx(x, z); return [p[0] / t[0], p[1] / t[2]]; };
  // Al revés: metros del mundo -> (x, z) del juego.
  const toGame = (wx, wz) => {
    const lng = (wx * t[0] - t[1]) / t[0], lat = (t[3] - wz * t[2]) / t[2];
    if (!a) return [lng, lat];
    return [co * lng + si * lat, -si * lng + co * lat];
  };
  // El SVG se estira sobre el rectángulo de sus límites (como L.svgOverlay, con preserveAspectRatio "meet").
  function svgMapper(vb) {
    const b = c.svgBounds || c.bounds;
    const p1 = toPx(b[0][0], b[0][1]), p2 = toPx(b[1][0], b[1][1]);
    const x0 = Math.min(p1[0], p2[0]), y0 = Math.min(p1[1], p2[1]);
    const W = Math.abs(p2[0] - p1[0]), H = Math.abs(p2[1] - p1[1]);
    const s = Math.min(W / vb[2], H / vb[3]);
    const ox = x0 + (W - vb[2] * s) / 2, oy = y0 + (H - vb[3] * s) / 2;
    return (sx, sy) => [(ox + (sx - vb[0]) * s) / t[0], (oy + (sy - vb[1]) * s) / t[2]];
  }
  return { toWorld, toGame, svgMapper };
}

// ---------------------------------------------------------------- colores y materiales
const PAL = {
  land: '#6f8f6a', trees: '#4c7050', water: '#5f9ad0', cement: '#cdc9c0', tarmac: '#868d95', gravel: '#b08d60',
  rock: '#cbc4a8', wood: '#8a6236', roof: '#7d8a99', wall: '#f1ebdf', floor: '#e3e6e8', structure: '#e2dacb',
  structureTop: '#f5f1e9', slab: '#a7afb7', danger: '#ff3b3b', fence: '#e9f5e8', rail: '#9b5f47', power: '#ffce00', edge: '#33404a',
};
const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial(Object.assign({ color }, opts)));
  return matCache.get(key);
}
const edgeMat = new THREE.LineBasicMaterial({ color: PAL.edge, transparent: true, opacity: 0.4 });
const photoMat = new THREE.MeshLambertMaterial({ color: '#ffffff' }); // recibe la imagen satelital al cargarla
let photoReady = false;
// Los pisos de abajo del piso abierto quedan como "fantasma": se ven, pero no compiten con él.
const ghostMat = new THREE.MeshLambertMaterial({ color: '#c9d3dc', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
const ghostEdge = new THREE.LineBasicMaterial({ color: '#c9d3dc', transparent: true, opacity: 0.12 });
const zoneFill = new THREE.MeshBasicMaterial({ color: '#e5c100', transparent: true, opacity: 0.16, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
const zoneWall = new THREE.MeshBasicMaterial({ color: '#e5c100', transparent: true, opacity: 0.22, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
const zoneLine = new THREE.LineBasicMaterial({ color: '#ffd84a', transparent: true, opacity: 0.95, depthTest: false });

function fillColor(classes, style) {
  for (const k of ['water', 'trees', 'land', 'cement', 'rock', 'gravel', 'tarmac', 'wood', 'floor']) if (classes.has(k)) return PAL[k];
  const c = new THREE.Color(style.fill || '#888');
  return '#' + c.lerp(new THREE.Color('#ffffff'), 0.25).getHexString();
}

// ---------------------------------------------------------------- geometría
function worldShapes(path, map) {
  const out = [];
  for (const sh of SVGLoader.createShapes(path)) {
    const ex = sh.extractPoints(6);
    const conv = (pts) => pts.map((p) => { const w = map(p.x, p.y); return new THREE.Vector2(w[0], -w[1]); });
    const s = new THREE.Shape(conv(ex.shape));
    s.holes = ex.holes.map((h) => new THREE.Path(conv(h)));
    out.push(s);
  }
  return out;
}
// UV de la imagen satelital: los techos toman la parte de la foto que tienen justo encima.
let texRect = null; // {x0, z0, w, h} en metros del mundo
const worldUV = {
  generateTopUV(geo, v, a, b, c) {
    const uv = (i) => (texRect ? new THREE.Vector2((v[i * 3] - texRect.x0) / texRect.w, 1 - (-v[i * 3 + 1] - texRect.z0) / texRect.h) : new THREE.Vector2());
    return [uv(a), uv(b), uv(c)];
  },
  generateSideWallUV() { return [new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2(), new THREE.Vector2()]; },
};
// Forma acostada sobre el suelo: x -> X, y -> -Z, profundidad -> Y.
function extrude(shapes, base, height) {
  const g = height > 0.01
    ? new THREE.ExtrudeGeometry(shapes, { depth: height, bevelEnabled: false, curveSegments: 4, UVGenerator: worldUV })
    : new THREE.ShapeGeometry(shapes, 4);
  g.rotateX(-Math.PI / 2);
  g.translate(0, base, 0);
  return g;
}
function strokeGeo(path, map, base) {
  const st = path.userData.style;
  const geos = [];
  for (const sp of path.subPaths) {
    const pts = sp.getPoints();
    if (pts.length < 2) continue;
    const g = SVGLoader.pointsToStroke(pts, st);
    if (!g) continue;
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const w = map(pos.getX(i), pos.getY(i));
      pos.setXYZ(i, w[0], base, w[1]);
    }
    g.deleteAttribute('normal');
    g.computeVertexNormals();
    geos.push(g);
  }
  return geos;
}
// Cinta vertical (muro sin grosor) siguiendo contornos cerrados en el plano (x, -z).
function wallRibbon(contours, base, h) {
  const pos = [];
  for (const pts of contours) {
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      if (p.distanceTo(q) < 0.05) continue;
      pos.push(p.x, base, -p.y, q.x, base, -q.y, q.x, base + h, -q.y, p.x, base, -p.y, q.x, base + h, -q.y, p.x, base + h, -p.y);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
function wallTops(contours, y) {
  const pos = [];
  for (const pts of contours) for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; pos.push(p.x, y, -p.y, q.x, y, -q.y); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}
function areaOf(shapes) { let a = 0; for (const s of shapes) a += Math.abs(THREE.ShapeUtils.area(s.getPoints())); return a; }
function buildingHeight(area) { return area < 40 ? 3.5 : area < 250 ? 6 : area < 1200 ? 9 : 12; }

// Escaleras: rampa amarilla con escalones (sube) o franja con flechas en V en el suelo (baja).
function stripeTex(draw) {
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 64;
  draw(cv.getContext('2d'));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const stairMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, map: stripeTex((x) => {
  x.fillStyle = '#f4b73a'; x.fillRect(0, 0, 64, 64);
  x.fillStyle = '#7a5310'; x.fillRect(0, 0, 64, 14);
  x.fillStyle = '#2b2f33'; x.fillRect(0, 0, 6, 64); x.fillRect(58, 0, 6, 64);
}) });
const stairDownMat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, map: stripeTex((x) => {
  x.fillStyle = '#f4b73a'; x.fillRect(0, 0, 64, 64);
  x.strokeStyle = '#3a2a08'; x.lineWidth = 7; x.lineJoin = 'round';
  x.beginPath(); x.moveTo(12, 18); x.lineTo(32, 44); x.lineTo(52, 18); x.stroke();
  x.fillStyle = '#2b2f33'; x.fillRect(0, 0, 5, 64); x.fillRect(59, 0, 5, 64);
}) });
function rampGeo(wh, yHi, wl, yLo, width) {
  const dx = wl[0] - wh[0], dz = wl[1] - wh[1];
  const len = Math.hypot(dx, dz) || 1;
  const nx = (-dz / len) * (width / 2), nz = (dx / len) * (width / 2);
  const P = [[wh[0] + nx, yHi + 0.05, wh[1] + nz], [wh[0] - nx, yHi + 0.05, wh[1] - nz], [wl[0] - nx, yLo + 0.05, wl[1] - nz], [wl[0] + nx, yLo + 0.05, wl[1] + nz]];
  const steps = Math.max(2, Math.round(Math.hypot(len, yHi - yLo) / 0.6));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...P[0], ...P[1], ...P[2], ...P[0], ...P[2], ...P[3]], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, steps, 0, 0, 1, steps, 0, steps], 2));
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- imagen satelital (teselas del mapa 2D)
function tileGrid(c) {
  if (!c.tilePath || !/^https:\/\/assets\.tarkov\.dev\/maps\//.test(c.tilePath)) return null;
  const ts = c.tileSize || 256;
  const t = c.transform || [1, 0, 1, 0];
  const pr = makeProjector(c);
  const a = pr.toWorld(c.bounds[0][0], c.bounds[0][1]), b = pr.toWorld(c.bounds[1][0], c.bounds[1][1]);
  const px = [Math.min(a[0], b[0]) * t[0], Math.max(a[0], b[0]) * t[0]], py = [Math.min(a[1], b[1]) * t[2], Math.max(a[1], b[1]) * t[2]];
  let z = Math.min(c.maxZoom || 4, 4);
  for (; z > 1; z--) {
    const n = 2 ** z;
    const w = (Math.floor((px[1] * n) / ts) - Math.floor((px[0] * n) / ts) + 1) * ts;
    const h = (Math.floor((py[1] * n) / ts) - Math.floor((py[0] * n) / ts) + 1) * ts;
    if (w <= 6144 && h <= 6144) break;
  }
  const n = 2 ** z;
  const x0 = Math.floor((px[0] * n) / ts), x1 = Math.floor((px[1] * n) / ts);
  const y0 = Math.floor((py[0] * n) / ts), y1 = Math.floor((py[1] * n) / ts);
  const rect = { x0: (x0 * ts) / n / t[0], z0: (y0 * ts) / n / t[2], w: ((x1 - x0 + 1) * ts) / n / t[0], h: ((y1 - y0 + 1) * ts) / n / t[2] };
  return { z, ts, x0, x1, y0, y1, rect, rel: c.tilePath.replace('https://assets.tarkov.dev/maps/', '') };
}
let token = 0; // cambia con cada mapa: lo que llegue tarde de un mapa anterior se descarta
async function loadPhoto(tg, my) {
  photoReady = false;
  const cv = document.createElement('canvas');
  cv.width = (tg.x1 - tg.x0 + 1) * tg.ts;
  cv.height = (tg.y1 - tg.y0 + 1) * tg.ts;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#3d4449'; // donde no hay imagen (p. ej. bajo el mall): gris asfalto
  ctx.fillRect(0, 0, cv.width, cv.height);
  const jobs = [];
  const n = 2 ** tg.z;
  for (let x = tg.x0; x <= tg.x1; x++) for (let y = tg.y0; y <= tg.y1; y++) if (x >= 0 && y >= 0 && x < n && y < n) jobs.push([x, y]);
  let done = 0;
  const one = async ([x, y]) => {
    const rel = tg.rel.replace('{z}', tg.z).replace('{x}', x).replace('{y}', y);
    try {
      const r = await fetch('/api/tile?p=' + encodeURIComponent(rel));
      if (r.ok) ctx.drawImage(await createImageBitmap(await r.blob()), (x - tg.x0) * tg.ts, (y - tg.y0) * tg.ts);
    } catch (e) { /* tesela que no existe: queda el color de fondo */ }
    done++;
    if (my === token && done % 12 === 0) status(`Bajando la imagen satelital… ${Math.round((done / jobs.length) * 100)} %`);
  };
  const queue = jobs.slice();
  await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length && my === token) await one(queue.shift()); }));
  if (my !== token) return;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (photoMat.map) photoMat.map.dispose();
  photoMat.map = tex;
  photoMat.needsUpdate = true;
  photoReady = true;
  status('');
  applyView();
}

// ---------------------------------------------------------------- estado del mapa
let cfg = null, proj = null, levels = [], groundLv = null, meshes = [], labels = [], stairMeshes = [];
let ground = 0, currentFloor = '', showLabels = true, building = false;

const inRect = (b, x, z) => x >= Math.min(b[0][0], b[1][0]) && x <= Math.max(b[0][0], b[1][0]) && z >= Math.min(b[0][1], b[1][1]) && z <= Math.max(b[0][1], b[1][1]);

// Piso (nombre de capa) en el que cae una posición del juego; '' = planta principal. Igual que en 2D.
function floorFor(p) {
  if (real) return T.mapas3d.nombre(realKey, real.pisoDe(p));
  if (!cfg || !cfg.layers || !p || p[1] == null) return '';
  for (const layer of cfg.layers) {
    for (const ext of layer.extents || []) {
      if (!ext.height || p[1] < ext.height[0] || p[1] >= ext.height[1]) continue;
      if (!ext.bounds) return layer.name;
      if (ext.bounds.some((b) => inRect(b, p[0], p[2]))) return layer.name;
    }
  }
  return '';
}
function floorBadge(name) {
  if (!name) return '';
  if (real) return String(T.mapas3d.numero(name));
  if (cfg && cfg.badges && cfg.badges[name] != null) return cfg.badges[name];
  const d = /(\d)/.exec(name);
  if (d) return d[1];
  if (/under|tunnel|basement|bunker|technical|garage|engine|fuel/i.test(name)) return '-1';
  return name.slice(0, 2);
}
function markerBadge(p, floor) {
  if (real) return floor && floor !== 'Piso 1' ? floorBadge(floor) : '';
  if (floor) return floorBadge(floor);
  const layers = (cfg && cfg.layers) || [];
  if (!layers.length || !p) return '';
  for (const layer of layers) for (const ext of layer.extents || []) {
    if (!ext.bounds) return '1';
    if (ext.bounds.some((b) => inRect(b, p[0], p[2]))) return '1';
  }
  return '';
}
const levelOfFloor = (name) => levels.find((l) => l.layerName === (name || '')) || groundLv;

// Niveles: la planta principal y cada capa del mapa, a la altura de su suelo (metros del juego).
function makeLevels(c) {
  const ys = [];
  for (const id of (T.logic && T.logic.mapIdsForConfig ? T.logic.mapIdsForConfig(c) : [])) {
    for (const e of ((T.D && T.D.maps && T.D.maps[id]) || {}).extracts || []) if (e.pos && e.pos[1] != null) ys.push(e.pos[1]);
  }
  ys.sort((a, b) => a - b);
  // Suelo: la altura más común de las salidas (casi siempre están a nivel de calle).
  ground = ys.length ? ys[Math.floor(ys.length / 2)] : c.heightRange ? c.heightRange[0] : 0;
  const out = [{ id: c.svgLayer, layerName: '', name: 'Planta principal', base: ground, under: false }];
  for (const l of c.layers || []) {
    const hs = (l.extents || []).filter((e) => e.height).map((e) => e.height);
    if (!hs.length) continue;
    const h0 = Math.min(...hs.map((h) => h[0])), h1 = Math.max(...hs.map((h) => h[1]));
    const base = h0 > -500 ? h0 + 2 : Math.min(h1, ground) - 5;
    out.push({ id: l.svgLayer || 'capa:' + l.name, layerName: l.name, name: l.name, base, under: base < ground - 1 });
  }
  out.sort((a, b) => a.base - b.base);
  for (const lv of out) { lv.group = new THREE.Group(); world.add(lv.group); }
  return out;
}

function clearWorld() {
  world.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  world.clear();
  levels = []; meshes = []; labels = []; stairMeshes = [];
}

function chain(node) {
  const ids = [], classes = new Set();
  for (let n = node; n && n.nodeName && n.nodeName.toLowerCase() !== 'svg'; n = n.parentNode) {
    if (n.getAttribute) {
      (n.getAttribute('class') || '').split(/\s+/).filter(Boolean).forEach((x) => classes.add(x));
      if (n.nodeName.toLowerCase() === 'g' && n.id) ids.unshift(n.id);
    }
  }
  return { top: ids[0] || '', sub: ids[1] || ids[0] || '', classes };
}

async function buildGeometry(c, my) {
  status('Armando el mapa 3D…');
  const text = await (await fetch(c.svgPath)).text();
  if (my !== token) return;
  const data = new SVGLoader().parse(text);
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const vb = (doc.documentElement.getAttribute('viewBox') || '0 0 100 100').split(/[\s,]+/).map(Number);
  const map = proj.svgMapper(vb);
  const gradients = {};
  for (const lg of doc.querySelectorAll('linearGradient')) {
    const href = (lg.getAttribute('xlink:href') || lg.getAttribute('href') || '').replace('#', '');
    const m = href.match(/^ramp(Up|Down)_(l2r|r2l)$/);
    if (!m || lg.getAttribute('x1') == null) continue;
    gradients[lg.id] = { up: m[1] === 'Up', l2r: m[2] === 'l2r', p1: [Number(lg.getAttribute('x1')), Number(lg.getAttribute('y1'))], p2: [Number(lg.getAttribute('x2')), Number(lg.getAttribute('y2'))] };
  }
  const svgScale = Math.hypot(map(1, 0)[0] - map(0, 0)[0], map(1, 0)[1] - map(0, 0)[1]);
  const tiles = tileGrid(c);
  texRect = tiles && tiles.rect;
  const levelOf = (top) => levels.find((l) => l.id === top);
  const floorBounds = (c.layers || []).flatMap((l) => (l.extents || []).flatMap((e) => e.bounds || []));
  const insideFloorArea = (wx, wz) => floorBounds.some((b) => {
    const p1 = proj.toWorld(b[0][0], b[0][1]), p2 = proj.toWorld(b[1][0], b[1][1]);
    return wx >= Math.min(p1[0], p2[0]) && wx <= Math.max(p1[0], p2[0]) && wz >= Math.min(p1[1], p2[1]) && wz <= Math.max(p1[1], p2[1]);
  });
  const addTo = (lv, geo, material, edges, solid, isGround, flat) => {
    const m = new THREE.Mesh(geo, material);
    m.userData.level = lv;
    m.userData.matSchem = material;
    // Con la imagen satelital, los techos del nivel de calle llevan la foto y los planos del suelo se ocultan.
    if (isGround && solid && Array.isArray(material)) m.userData.matPhoto = [photoMat, material[1]];
    if (isGround && flat) m.userData.flatGround = true;
    m.receiveShadow = true;
    m.castShadow = !!solid;
    lv.group.add(m);
    meshes.push(m);
    if (edges) { const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), edgeMat); m.userData.edge = e; lv.group.add(e); }
    return m;
  };

  let order = 0;
  for (const path of data.paths) {
    const node = path.userData.node;
    const { top, sub, classes } = chain(node);
    const lv = levelOf(top);
    if (!lv) continue;
    const st = path.userData.style;
    const isGround = lv === groundLv;
    const b = lv.base;
    const s = sub.toLowerCase();
    order++;
    const add = (geo, material, edges, solid, flat) => addTo(lv, geo, material, edges, solid, isGround, flat);
    const hasFill = st.fill && st.fill !== 'none' && st.fillOpacity !== 0;
    const hasStroke = st.stroke && st.stroke !== 'none';
    if (hasFill) {
      const shapes = worldShapes(path, map);
      if (!shapes.length) continue;
      const tiny = order * 0.0005; // evita que dos capas planas parpadeen a la misma altura
      if (classes.has('danger')) { add(extrude(shapes, b + 0.3, 0), mat(PAL.danger, { transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide })); continue; }
      if (s.startsWith('building') || s.includes('powerline_tower') || (isGround && classes.has('building') && !s.startsWith('structure'))) {
        const area = areaOf(shapes);
        const pt = shapes[0].getPoints()[0];
        if (insideFloorArea(pt.x, -pt.y) && area > 2000) continue; // el edificio con pisos se dibuja por pisos
        add(extrude(shapes, b, s.includes('powerline') ? 14 : buildingHeight(area)), [mat(PAL.roof), mat(PAL.wall)], true, true);
        continue;
      }
      // Pisos de arriba: "Structure" es la planta completa y "Floor" lo caminable; se arman después.
      if (!isGround && s.startsWith('structure')) { (lv.struct = lv.struct || []).push(...shapes); continue; }
      if (!isGround && s.startsWith('floor')) { (lv.walk = lv.walk || []).push(...shapes); continue; }
      if (s.startsWith('structure')) {
        // Planta baja del edificio con pisos: bloque macizo hasta el piso de arriba (se quita al mirar esa planta).
        const above = levels.filter((l) => l.base > b + 1).map((l) => l.base);
        const h = above.length ? Math.min(...above) - 0.6 - b : 4;
        add(extrude(shapes, b, h), [mat(PAL.structureTop), mat(PAL.structure)], true, true).userData.floored = true;
        continue;
      }
      if (classes.has('rock') || s.startsWith('rock')) { add(extrude(shapes, b, 2.2), [mat(PAL.rock), mat('#a39b7e')], false, true); continue; }
      if (classes.has('trees')) { add(extrude(shapes, b, 7), [mat(PAL.trees), mat('#3b5a40')], false, true); continue; }
      if (s.includes('terrain') || classes.has('land')) { add(extrude(shapes, b - 0.4 + tiny, 0), mat(PAL.land), false, false, true); continue; }
      add(extrude(shapes, b + 0.02 + tiny, 0), mat(fillColor(classes, st)), false, false, true);
    }
    // Escaleras mecánicas y rampas: el degradado del SVG dice qué extremo sube y cuál baja.
    if (hasStroke && /^(big_)?ramps/.test(s)) {
      const g = gradients[(String(node.getAttribute('style') || '').match(/url\(#([^)]+)\)/) || [])[1]];
      const pts = path.subPaths[0] && path.subPaths[0].getPoints();
      if (g && pts && pts.length >= 2) (lv.ramps = lv.ramps || []).push({ a: pts[0], b: pts[pts.length - 1], g, w: st.strokeWidth });
      continue;
    }
    if (hasStroke && st.strokeWidth > 0) {
      let color = PAL.tarmac, y = b + 0.15;
      if (classes.has('road_gravel')) color = PAL.gravel;
      if (classes.has('railroad')) { color = PAL.rail; y = b + 0.2; }
      if (classes.has('fence')) { color = PAL.fence; y = b + 0.3; }
      if (classes.has('powerline')) { color = PAL.power; y = b + 13; }
      if (classes.has('map_border')) { color = '#000000'; y = b + 0.3; }
      if (classes.has('stairs')) { color = '#f4b73a'; y = b + 0.25; }
      if (classes.has('danger')) color = PAL.danger;
      for (const g of strokeGeo(path, map, y + order * 0.0005)) add(g, mat(color, { side: THREE.DoubleSide }), false, false, !classes.has('stairs') && !classes.has('powerline'));
    }
  }

  // Suelo con la imagen satelital (oculto hasta que cargue).
  if (tiles) {
    const g = new THREE.PlaneGeometry(texRect.w, texRect.h);
    g.rotateX(-Math.PI / 2);
    g.translate(texRect.x0 + texRect.w / 2, ground - 0.35, texRect.z0 + texRect.h / 2);
    const plane = new THREE.Mesh(g, photoMat);
    plane.receiveShadow = true;
    plane.visible = false;
    plane.userData.photoPlane = true;
    groundLv.group.add(plane);
    meshes.push(plane);
    loadPhoto(tiles, my);
  }

  // Pisos de arriba al estilo "muros bajos": losa, suelo caminable y muros de 2,4 m donde no se camina.
  for (const lv of levels) {
    if (!lv.struct && !lv.walk) continue;
    const b = lv.base, walk = lv.walk || [], struct = lv.struct || [];
    if (struct.length) addTo(lv, extrude(struct, b - 0.85, 0.6), [mat(PAL.slab), mat('#8e969e')], true, true);
    if (walk.length) addTo(lv, extrude(walk, b, 0), mat(PAL.floor, { side: THREE.DoubleSide }));
    const contours = walk.flatMap((f) => [f.getPoints()].concat(f.holes.map((h) => h.getPoints())));
    if (contours.length) {
      const m = addTo(lv, wallRibbon(contours, b, 2.4), mat(PAL.wall, { side: THREE.DoubleSide }), false, true);
      m.userData.edge = new THREE.LineSegments(wallTops(contours, b + 2.4), edgeMat);
      lv.group.add(m.userData.edge);
    }
    const box = new THREE.Box3().setFromObject(lv.group);
    lv.box = box;
    const tag = textSprite(lv.name, '#ffffff', 'rgba(43,84,104,.92)');
    tag.scale.multiplyScalar(1.15);
    tag.position.set(box.min.x, b + 5, box.max.z);
    lv.tag = tag;
    lv.group.add(tag);
  }

  // Escaleras y rampas: desde este piso al de abajo o al de arriba.
  const solid = levels.filter((l) => !l.under && (l === groundLv || l.walk || l.struct));
  for (const lv of levels) {
    for (const r of lv.ramps || []) {
      const i = solid.indexOf(lv);
      const lower = solid[i - 1], upper = solid[i + 1];
      const mark = r.g.l2r ? r.g.p2 : r.g.p1; // extremo marcado por el degradado: oscuro = abajo, blanco = arriba
      const d = (pt) => Math.hypot(pt.x - mark[0], pt.y - mark[1]);
      const markEnd = d(r.a) < d(r.b) ? r.a : r.b, other = markEnd === r.a ? r.b : r.a;
      let hi, lo, yHi, yLo, to;
      if (r.g.up) { hi = markEnd; lo = other; yLo = lv.base; yHi = upper ? upper.base : lv.base + 4; to = upper; }
      else { lo = markEnd; hi = other; yHi = lv.base; yLo = lower ? lower.base : lv.base - 4; to = lower; }
      const wh = map(hi.x, hi.y), wl = map(lo.x, lo.y);
      const width = Math.max(2.4, r.w * svgScale * 0.9);
      // Las que bajan quedarían tapadas por el propio piso: se marcan en el suelo con flechas.
      const geo = r.g.up ? rampGeo(wh, yHi, wl, yLo, width) : rampGeo(wh, lv.base + 0.07, wl, lv.base + 0.07, width);
      const m = addTo(lv, geo, r.g.up ? stairMat : stairDownMat, false, true);
      m.userData.tip = (r.g.up ? 'Escalera · sube' : 'Escalera · baja') + (to ? ` a ${to.name}` : '');
      stairMeshes.push(m);
    }
  }

  // Nombres de zonas: cada uno en su piso (por su rango de altura); los de afuera, en la planta principal.
  for (const lb of c.labels || []) {
    if (!lb.position) continue;
    const inRange = levels.filter((lv) => lb.bottom != null && lv.base >= lb.bottom - 1 && lv.base < lb.top + 1);
    const lv = inRange.length ? inRange[inRange.length - 1] : groundLv;
    addLabel(lb, lv, !inRange.length || (lv === groundLv && lb.top <= 10));
  }
  fitShadows();
  applyView();
  status(tiles ? 'Bajando la imagen satelital…' : '');
}

function textSprite(text, color, bg) {
  const cv = document.createElement('canvas');
  const x = cv.getContext('2d');
  const fs = 56;
  x.font = `600 ${fs}px Segoe UI`;
  const tw = Math.ceil(x.measureText(text).width) + 40;
  cv.width = tw; cv.height = fs + 30;
  x.font = `600 ${fs}px Segoe UI`;
  x.fillStyle = bg;
  x.beginPath(); x.roundRect(0, 0, tw, cv.height, 18); x.fill();
  x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, tw / 2, cv.height / 2 + 2);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false }));
  const h = 0.024;
  sp.scale.set(h * (cv.width / cv.height), h, 1);
  sp.renderOrder = 12;
  return sp;
}
function addLabel(lb, level, outdoor) {
  const cv = document.createElement('canvas');
  const x = cv.getContext('2d');
  const fs = 64;
  x.font = `600 ${fs}px Segoe UI`;
  const tw = Math.ceil(x.measureText(lb.text).width) + 24;
  cv.width = tw; cv.height = fs + 24;
  x.font = `600 ${fs}px Segoe UI`;
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 10; x.strokeStyle = 'rgba(8,12,15,.85)'; x.strokeText(lb.text, tw / 2, cv.height / 2);
  x.fillStyle = '#f2f4f5'; x.fillText(lb.text, tw / 2, cv.height / 2);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, sizeAttenuation: false }));
  const h = 0.0115 * Math.max(0.8, (lb.size || 100) / 100);
  sp.scale.set(h * (cv.width / cv.height), h, 1);
  const w = proj.toWorld(lb.position[0], lb.position[1]);
  sp.position.set(w[0], outdoor ? ground + 6 : level.base + 2.5, w[1]);
  sp.renderOrder = 5;
  Object.assign(sp.userData, { size: lb.size || 100, level, outdoor });
  level.group.add(sp);
  labels.push(sp);
}

// ---------------------------------------------------------------- pisos
function setGhost(o, on) {
  if (!o.isMesh || !o.userData.matSchem) return;
  o.material = on ? ghostMat : (photoReady && o.userData.matPhoto) || o.userData.matSchem;
  if (o.userData.flatGround) o.visible = !photoReady;
  if (o.userData.edge) o.userData.edge.material = on ? ghostEdge : edgeMat;
}
const effIndex = () => Math.max(0, levels.indexOf(levelOfFloor(currentFloor)));
// El piso abierto se ve entero; los de arriba se ocultan y los de abajo quedan como fantasma.
function applyView() {
  if (!cfg || !levels.length) return;
  const eff = effIndex();
  levels.forEach((lv, i) => {
    lv.group.visible = lv.under ? i === eff : i <= eff;
    const below = i < eff && !lv.under;
    for (const o of lv.group.children) {
      setGhost(o, lv === groundLv ? below && o.userData.floored : below);
      // En la planta principal se ve lo de adentro del edificio con pisos (estacionamiento en Interchange).
      if (o.userData.floored) { o.visible = eff !== i; if (o.userData.edge) o.userData.edge.visible = o.visible; }
      if (o.userData.photoPlane) o.visible = photoReady;
    }
    if (lv.tag) lv.tag.visible = i === eff;
  });
  labelsByDistance();
  sun.shadow.needsUpdate = true;
  dimAll();
  render();
}
// Los nombres chicos (locales, rincones) solo aparecen al acercarse, para no amontonarse.
function labelsByDistance() {
  if (!cfg || !camera || real) return;
  const d = camera.position.distanceTo(controls.target);
  const eff = levels[effIndex()];
  for (const l of labels) l.visible = showLabels && (l.userData.outdoor || l.userData.level === eff) && (l.userData.size >= 90 || d < 380);
}
function fitShadows() {
  const box = new THREE.Box3();
  for (const m of meshes) box.expandByObject(m);
  if (box.isEmpty()) return;
  const c = box.getCenter(new THREE.Vector3());
  const r = box.getSize(new THREE.Vector3()).length() / 2;
  sun.target.position.copy(c);
  sun.position.copy(c).addScaledVector(SUN_DIR, r * 2);
  const cam = sun.shadow.camera;
  cam.left = cam.bottom = -r; cam.right = cam.top = r;
  cam.near = 1; cam.far = r * 4;
  cam.updateProjectionMatrix();
  sun.shadow.needsUpdate = true;
}

// ---------------------------------------------------------------- cámara
function boundsBox() {
  const a = proj.toWorld(cfg.bounds[0][0], cfg.bounds[0][1]), b = proj.toWorld(cfg.bounds[1][0], cfg.bounds[1][1]);
  return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) };
}
function frameAll() {
  if (real) return real.verTodo();
  const bb = boundsBox();
  const c = new THREE.Vector3((bb.x0 + bb.x1) / 2, ground, (bb.z0 + bb.z1) / 2);
  const d = Math.max(bb.x1 - bb.x0, (bb.z1 - bb.z0) * camera.aspect * 0.8) * 1.15;
  controls.target.copy(c);
  camera.position.set(c.x + d * 0.3, c.y + d * 0.85, c.z + d * 0.55);
  camera.lookAt(c);
  controls.update();
  render();
}
let flyId = 0;
function flyTo(point, dist, dirOverride) {
  const id = ++flyId;
  if (real) real.caminar(false);
  const from = controls.target.clone(), camFrom = camera.position.clone();
  const dir = dirOverride ? dirOverride.clone().normalize() : camFrom.clone().sub(from).normalize();
  const camTo = point.clone().add(dir.multiplyScalar(dist));
  const t0 = performance.now();
  const step = (now) => {
    if (id !== flyId || !container) return;
    const k = Math.min(1, (now - t0) / 500), e = k * (2 - k);
    controls.target.lerpVectors(from, point, e);
    camera.position.lerpVectors(camFrom, camTo, e);
    controls.update();
    if (!real) { labelsByDistance(); renderer.render(scene, camera); syncOverlay(); }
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
function worldOf(p) {
  if (real) return new THREE.Vector3(-p[0], (p[1] != null ? p[1] : real.suelo(-p[0], p[2])) + 1, p[2]);
  const w = proj.toWorld(p[0], p[2]);
  const y = p[1] != null ? p[1] : levelOfFloor(floorFor(p)).base;
  return new THREE.Vector3(w[0], y + 1, w[1]);
}
function screenOf(w) {
  V.copy(w).project(camera);
  if (V.z > 1 || V.z < -1) return null;
  return [((V.x + 1) / 2) * container.clientWidth, ((1 - V.y) / 2) * container.clientHeight];
}
function syncOverlay() {
  if (!container || !cfg) return;
  const W = container.clientWidth, H = container.clientHeight, lejos = real ? camera.position.distanceTo(controls.target) : 0, puestos = [];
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
// Nombres de lugares del mapa real: los chicos salen al acercarse, y si dos se enciman queda el más grande.
function lugarVisible(it, lejos) {
  if (!showLabels || (currentFloor && it.piso && it.piso !== currentFloor)) return false;
  return it.talla >= 90 || lejos < 380;
}
function choca(puestos, s, it) {
  const w = it.ancho, x = s[0] - w / 2;
  for (const o of puestos) if (Math.abs(o[1] - s[1]) < 18 && x < o[0] + o[2] && o[0] < x + w) return true;
  puestos.push([x, s[1], w]);
  return false;
}
let lugares = [], numeros = [];
function ponerLugares() {
  removeItems(lugares); lugares = [];
  const L = (cfg.labels || []).filter((l) => l.text && l.position).sort((a, b) => (b.size || 100) - (a.size || 100));
  for (const l of L) {
    const alto = l.bottom != null && l.top != null && l.bottom > -100 && l.top < 500 ? (l.bottom + l.top) / 2 : null, p = [l.position[0], alto, l.position[1]];
    const el = document.createElement('div');
    el.className = 'm3d-lugar'; el.textContent = l.text;
    const ancho = l.text.length * 7.2 + 8, it = addItem(el, worldOf(p), ancho / 2, 10, { lugar: true, talla: l.size || 100, ancho, piso: alto == null ? '' : floorFor(p) });
    el.style.width = ancho + 'px';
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

// Nivel de un piso para saber si otro queda arriba o abajo (igual que en 2D).
function floorLevel(name) {
  if (real) return T.mapas3d.numero(name);
  if (!name) return 1;
  const n = Number(floorBadge(name));
  if (!Number.isNaN(n)) return n;
  const layer = (cfg.layers || []).find((l) => l.name === name);
  const ext = layer && (layer.extents || []).find((e) => e.height);
  return ext && ext.height[1] <= 0 ? -1 : 2;
}
function dimMarker(it) {
  const targets = it.floors || [it.floor];
  // Mapa real: con el edificio completo se ve todo, y lo que está al aire libre se ve en cualquier piso.
  const off = !targets.includes(currentFloor) && !(real && (!currentFloor || targets.includes('')));
  it.el.classList.toggle('off-floor', off);
  if (!off) delete it.el.dataset.dir;
  else {
    const cur = floorLevel(currentFloor);
    const avg = targets.reduce((a, f) => a + floorLevel(f), 0) / targets.length;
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
  const w = outline.map((o) => (real ? [-o[0], o[1]] : proj.toWorld(o[0], o[1])));
  const g = new THREE.Group();
  const shape = new THREE.Shape(w.map((p) => new THREE.Vector2(p[0], -p[1])));
  const fill = new THREE.Mesh(extrude([shape], y + 0.1, 0), zoneFill);
  const wall = new THREE.Mesh(wallRibbon([w.map((p) => new THREE.Vector2(p[0], -p[1]))], y, 3), zoneWall);
  const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(w.map((p) => new THREE.Vector3(p[0], y + 0.12, p[1]))), zoneLine);
  for (const o of [fill, wall, line]) { o.renderOrder = 30; g.add(o); }
  return g;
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
  el.innerHTML = '<a class="leaflet-popup-close-button" role="button" aria-label="Cerrar" href="#">×</a><div class="leaflet-popup-content-wrapper"><div class="leaflet-popup-content"></div></div><div class="leaflet-popup-tip-container"><div class="leaflet-popup-tip"></div></div>';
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
  const it = its[0];
  if (it.rec.group) {
    framePoints(it.rec.group.map((g) => g.p));
    setTimeout(() => expand(it, true), 520);
    return true;
  }
  if (it.floor !== currentFloor) setFloor(it.floor);
  framePoints(its.map((x) => x.rec.p), 45);
  setTimeout(() => { render(); requestAnimationFrame(() => openPopup(it, true)); }, 540);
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
    const it = addItem(ic.el, worldOf(s.p), ic.ax, ic.ay, { rec: { p: s.p, popup: s.popup ? () => s.popup : null }, floor, popY: ic.popY });
    it.el.style.zIndex = '5000';
    const lab = document.createElement('div');
    lab.className = 'leaflet-tooltip hl-tip m3d-label';
    lab.innerHTML = `<b>${d.steps.length > 1 ? `${i + 1}. ` : ''}${s.label}</b>${badge ? `<br>Piso: ${esc(floor || 'Planta principal')}` : ''}`;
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
  el.title = label || 'Tu posición';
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
  if (real) return real.tocar(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2);
  const ndc = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(ndc, camera);
  const lv = levels[effIndex()];
  const pt = new THREE.Vector3();
  return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -lv.base), pt) ? pt : null;
}
// Posición del juego [x, y, z] para un punto del piso abierto (la altura, a mitad del rango del piso).
function gamePos(pt) {
  if (real) return [-pt.x, pt.y + 0.5, pt.z].map((v) => Math.round(v * 100) / 100);
  const g = proj.toGame(pt.x, pt.z);
  let y = null;
  const layer = currentFloor && (cfg.layers || []).find((l) => l.name === currentFloor);
  const ext = layer && (layer.extents || []).find((e) => e.height);
  if (ext) y = Math.round(((ext.height[0] + ext.height[1]) / 2) * 100) / 100;
  return [Math.round(g[0] * 100) / 100, y, Math.round(g[1] * 100) / 100];
}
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
  if (pickCb) { pickCb = null; return true; }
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
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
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
  // Escaleras: al pasar el mouse dicen a qué piso van.
  cv.addEventListener('pointermove', (ev) => {
    if (ev.buttons || !cfg) return;
    const r = container.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const list = stairMeshes.filter((m) => m.parent && m.parent.visible && m.material !== ghostMat);
    const h = list.length ? ray.intersectObjects(list, false)[0] : null;
    if (h) { const free = { free: true, sx: ev.clientX - r.left, sy: ev.clientY - r.top }; showTip(free, esc(h.object.userData.tip)); }
    else if (tipFor && tipFor.free) hideTip();
  });
  cv.addEventListener('dblclick', (ev) => {
    if (real) { const p = !real.caminando() && rayToFloor(ev.clientX, ev.clientY); if (p) flyTo(p.clone(), Math.min(camera.position.distanceTo(controls.target), 70)); return; }
    const r = container.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const h = ray.intersectObjects(meshes.filter((m) => m.visible && m.parent && m.parent.visible), false)[0];
    if (h) flyTo(h.point, Math.min(camera.position.distanceTo(controls.target), 140));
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
  // E sube y Q baja un piso en el mapa real. Caminando, las maneja el motor.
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
  const info = T.mapas3d.de(c.key);
  if (info) initRoot(); else initGL();
  // Leaflet deja sus clases en el contenedor al quitarse (y con ellas estilos que no corresponden aquí).
  [...el.classList].filter((k) => k.startsWith('leaflet-')).forEach((k) => el.classList.remove(k));
  container.appendChild(root);
  if (!ro) ro = new ResizeObserver(() => size());
  ro.observe(container);
  token++;
  cfg = c;
  if (info) return abrirReal(c, info);
  proj = makeProjector(c);
  currentFloor = '';
  photoReady = false;
  texRect = null;
  levels = makeLevels(c);
  groundLv = levels.find((l) => l.layerName === '');
  size();
  frameAll();
  building = true;
  const my = token;
  buildGeometry(c, my).catch((e) => { if (my === token) status('No pude armar el mapa 3D: ' + e.message); }).finally(() => { if (my === token) building = false; });
  return { style: '3d', floors: (c.layers || []).map((l) => l.name) };
}
function abrirReal(c, info) {
  currentFloor = ''; realKey = c.key; ultimas = []; ultimoYo = null; espera = [];
  status('Cargando el mapa…');
  const my = token, mio = (f) => (...a) => { if (my === token) f(...a); };
  real = abrirMotor(info.carpeta, container.clientWidth || 800, container.clientHeight || 600, {
    cuadro: mio(syncOverlay),
    piso: mio((n) => setFloor(T.mapas3d.nombre(realKey, n))),
    caminar: mio((si) => { root.classList.toggle('caminando', si); status(si ? 'W A S D caminar · Shift correr · arrastrar para mirar · E subir de piso · Q bajar · Esc salir' : ''); document.dispatchEvent(new Event('tt-mapa-modo')); }),
    lista: mio((etapa) => {
      ponerLugares();
      setMarkers(ultimas);
      if (etapa === 1) return status('');
      document.dispatchEvent(new Event('tt-mapa-modo'));
      if (currentFloor) setFloor(currentFloor);
      if (ultimoYo) setPlayer(...ultimoYo);
      for (const f of espera.splice(0)) f();
    }),
    // Sin los datos del mapa (o si algo falla al abrirlo) queda la vista de siempre.
    error: mio((e) => { console.error(e); T.mapas3d.quitar(c.key); document.dispatchEvent(new Event('tt-mapa-cambio')); }),
  });
  usar(real);
  bindMouse(renderer.domElement);
  document.dispatchEvent(new Event('tt-mapa-real'));
  return { style: '3d', floors: info.pisos };
}
function cerrarReal() {
  if (!real) return;
  const m = real;
  removeItems(lugares.concat(numeros)); lugares = []; numeros = [];
  real = null; realKey = ''; ultimoYo = null; espera = [];
  root.classList.remove('caminando');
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
  if (root && root.parentNode) root.parentNode.removeChild(root);
  if (container) container.classList.remove('focusing', 'picking');
  cerrarReal();
  if (simple) clearWorld();
  container = null;
  cfg = null;
}
function setFloor(name) {
  currentFloor = name || '';
  if (real) { real.ponerPiso(T.mapas3d.numero(currentFloor)); dimAll(); render(); } else applyView();
  document.dispatchEvent(new CustomEvent('tt-floor', { detail: currentFloor }));
}
function setLabels(on) { showLabels = !!on; labelsByDistance(); render(); }
function invalidate() { size(); }
function fit() { if (cfg) frameAll(); }
const currentConfig = () => cfg;
const getFloor = () => currentFloor;

T.mapview3d = { show, setFloor, setMarkers, setLabels, floorBadge, focusObjective, highlight, clearHighlight, setPlayer, invalidate, fit, floorFor, currentConfig, getFloor, pick, cancelPick, pointToGame, destroy, real: () => (real ? fachada : null) };
document.dispatchEvent(new Event('tt-3d-ready'));
