// Motor del mapa 3D con las formas reales de cada mapa. Lo usa js/mapview3d.js, que pone encima los
// íconos, ventanas y pisos de la pestaña Mapa. Claves para que sea liviano:
//  - solo dibuja cuando algo cambia: quieto no usa la GPU;
//  - 3 niveles de detalle por sector de 64 m (lejos ya unido; medio y cerca se arman en un obrero al acercarse);
//  - cada sector es una sola malla, en vez de decenas de miles de piezas sueltas;
//  - las sombras se calculan al detenerse, no en cada cuadro.
// Marco: x del mundo = -x del juego; y, z iguales. Los datos los hornea la carpeta mapa3d/.
import * as THREE from 'three';
import { MapControls } from './vendor/three/MapControls.js';

// avisos: cuadro() tras cada dibujo · lista(1) ya se ve, lista(2) con detalle, pisos y rutas · piso(n) · caminar(si) · error(e)
export function abrirMotor(mapa, ancho, alto, avisos) {
  let vivo = true;
  const fin = new AbortController();
  const BASE = `mapa3d/datos/${mapa}/`;
  const cercaM = () => (liviano ? 35 : 75), medioM = () => (mapa === 'end-of-the-line' ? 1e6 : liviano ? 120 : 210);                       // metros desde la cámara al sector
  // Un corte pasajero al leer un archivo no debe dejar sin mapa 3D: se intenta hasta 4 veces.
  const porfia = async (leer) => {
    for (let i = 0; ; i++) {
      try { return await leer(); } catch (e) { if (i >= 3 || !vivo || e.definitivo) throw e; await new Promise((r) => setTimeout(r, 400 * (i + 1))); }
    }
  };
  const bin = (f) => porfia(async () => {
    const r = await fetch(BASE + f + '.gz');
    if (!r.ok) throw Object.assign(new Error(f + ' ' + r.status), { definitivo: true });
    return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  });
  const soltar = function () { this.array = null; };     // ya está en la tarjeta de video: no guardar otra copia en la memoria

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  let liviano = localStorage.getItem('m3liviano') === '1', escala = 1, razon = 0;
  function nitidez(e) { const q = Math.min(window.devicePixelRatio, liviano ? 1 : 1.5) * e; if (q !== razon) { razon = q; renderer.setPixelRatio(q); } }
  nitidez(1);
  renderer.setSize(ancho, alto);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;

  const scene = new THREE.Scene();
  const CIELO = new THREE.Color('#10161a'), DIA = new THREE.Color('#9fb0ba');
  scene.background = CIELO;
  scene.fog = new THREE.Fog(CIELO, 900, 2400);
  const camera = new THREE.PerspectiveCamera(42, ancho / alto, 1, 3500);
  scene.add(new THREE.HemisphereLight('#e6eeff', '#4a4232', 1.5));
  const sol = new THREE.DirectionalLight('#fff1dc', 2.6);
  sol.castShadow = !liviano;
  sol.shadow.mapSize.set(4096, 4096);
  sol.shadow.bias = -0.0005;
  scene.add(sol, sol.target);
  const SOL = new THREE.Vector3(-0.55, 1, 0.4).normalize();
  const controls = new MapControls(camera, canvas);
  controls.maxPolarAngle = 1.48; controls.minDistance = 4; controls.maxDistance = 1700; controls.zoomToCursor = true;

  // ---------------------------------------------------------------- dibujar solo cuando hace falta
  let pedido = false, quieto = 0, cuadros = 0, listo = false;
  let caminando = false, guino = 0, cabeceo = 0;
  function dibujar() {
    pxRuta.value = 2 * Math.tan(camera.fov * Math.PI / 360) / alto;
    if (pedido || !vivo) return;
    pedido = true;
    requestAnimationFrame(cuadro);
  }
  let ultT = 0, media = 0, lentos = 0;
  function cuadro(t) {
    if (!vivo) return;
    if (liviano && t - ultT < 30) { requestAnimationFrame(cuadro); return; }   // modo liviano: tope de 30 por segundo
    pedido = false; cuadros++;
    // Si al moverse el equipo no da abasto (por ejemplo, con el juego abierto), baja la nitidez y la recupera al detenerse.
    const dt = t - ultT; ultT = t;
    if (dt > 0 && dt < 250 && !parado) {
      media = media ? media * 0.85 + dt * 0.15 : dt; lentos++;
      if (lentos > 8 && media > (liviano ? 45 : 24) && escala > 0.6) { escala = Math.max(0.6, escala * 0.85); lentos = 0; media = 0; }
    }
    nitidez(parado ? 1 : escala);
    const d = caminando ? 3 : camera.position.distanceTo(controls.target);
    const near = Math.min(12, Math.max(0.15, d * 0.02));
    if (Math.abs(near - camera.near) > near * 0.2) { camera.near = near; camera.updateProjectionMatrix(); }
    renderer.render(scene, camera);
    avisos.cuadro();
  }
  let parado = true;
  function movio() {
    if (parado) { parado = false; media = 0; lentos = 0; }
    dibujar();
    clearTimeout(quieto);
    quieto = setTimeout(() => { if (!listo || !vivo) return; parado = true; niveles(); sombras(); dibujar(); }, 160);
  }
  controls.addEventListener('change', movio);

  let sombraDe = null, sombrasPend = false;
  function sombras(forzar) {
    if (liviano) return;
    const c = caminando ? camera.position : controls.target, d = caminando ? 60 : camera.position.distanceTo(controls.target);
    const r = Math.min(820, Math.max(45, d * 0.95));
    if (!forzar && sombraDe && sombraDe.c.distanceTo(c) < r * 0.25 && Math.abs(sombraDe.r - r) < r * 0.3) return;
    sombraDe = { c: c.clone(), r };
    sol.target.position.copy(c); sol.position.copy(c).addScaledVector(SOL, 900);
    Object.assign(sol.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 200, far: 1700 });
    sol.shadow.normalBias = r / 900;
    sol.shadow.camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
  }

  // ---------------------------------------------------------------- materiales
  // Los colores vienen en sRGB de 8 bits: se pasan a lineal en la tarjeta de video.
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  // Vista por pisos: en todo el mapa a la vez, cada edificio se corta bajo el techo del piso elegido.
  // La altura de corte de cada celda de 2 m viene en una textura (la arma mapa3d/cortes.py).
  const corte = { value: null }, marcoCorte = { value: new THREE.Vector4(0, 0, 1, 1) };
  function conCorte(s) {
    s.uniforms.corte = corte; s.uniforms.marcoCorte = marcoCorte;
    s.vertexShader = '#define CORTE\nvarying vec3 vMun;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vMun = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = 'varying vec3 vMun;\nuniform highp sampler2D corte;\nuniform vec4 marcoCorte;\n' + s.fragmentShader.replace('void main() {', 'void main() {\n float celda = texture2D(corte, (vMun.xz - marcoCorte.xy) / marcoCorte.zw).r;\n if (vMun.y > celda) discard;');
  }
  const aLineal = (s) => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = pow(vColor.rgb, vec3(2.2));'); };
  mat.onBeforeCompile = aLineal;
  // Solo los sectores que toca el corte usan el material con corte: descartar píxeles impide que la tarjeta se salte lo tapado.
  const matCorte = mat.clone();
  matCorte.onBeforeCompile = (s) => { aLineal(s); conCorte(s); };
  // Bajo tierra se dibuja solo la cara que mira hacia adentro (el modelo está en espejo, por eso BackSide): las bóvedas y los techos no tapan lo que hay adentro.
  const matSotano = matCorte.clone(); matSotano.side = THREE.BackSide; matSotano.onBeforeCompile = matCorte.onBeforeCompile;
  const matSombra = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  matSombra.onBeforeCompile = conCorte;

  // ---------------------------------------------------------------- datos
  let D, area;
  const sectores = new Map();
  const obrero = new Worker('js/mapa3d-sector.js'), rutas = new Worker('js/mapa3d-ruta.js');

  // La tabla de alturas sin textura solo vale dentro del recorte original: en lo que se abrió después manda el terreno del juego.
  let recorte = null;
  const original = (x, z) => { const c = Math.floor(x - D.x0), r = Math.floor(z - D.z0); return c >= 0 && r >= 0 && c < D.w && r < D.h && recorte[r * D.w + c] > 127; };
  function suelo(x, z) {
    if (!D) return 0;
    const abierto = recorte && D.terreno.some((t) => t.tex && t.h) && !original(x, z), y = abierto ? altura(x, z, true) : null;
    return y == null ? altura(x, z, false) || 0 : y;
  }
  function altura(x, z, conTextura) {
    for (const t of D.terreno) {
      if (!t.h || (conTextura && !t.tex)) continue;      // todavía cargando
      const d = t.size / (t.n - 1), u = (-x - t.x0) / d, v = (z - t.z0) / d;
      if (u < 0 || v < 0 || u > t.n - 1 || v > t.n - 1) continue;
      const i = Math.min(t.n - 2, Math.floor(u)), j = Math.min(t.n - 2, Math.floor(v)), fx = u - i, fy = v - j, h = t.h, n = t.n;
      return t.y0 + ((h[j * n + i] * (1 - fx) + h[j * n + i + 1] * fx) * (1 - fy) + (h[(j + 1) * n + i] * (1 - fx) + h[(j + 1) * n + i + 1] * fx) * fy) / 65535 * t.hmax;
    }
    return null;
  }
  let abiertos = [];                                      // terreno pasado el borde del mapa, debajo de los campos minados
  const enArea = (x, z) => { const c = Math.floor(x - D.x0), r = Math.floor(z - D.z0); if (c >= D.w || c < 0 || r < 0 || r >= D.h) return abiertos.some((q) => x > q[0] && x < q[1] && z > q[2] && z < q[3]); return c >= 0 && r >= 0 && c < D.w && r < D.h && area[r * D.w + c] > 127; };
  const suelos = [], aguas = [];
  async function armarTerreno(buf) {
    for (const t of D.terreno) {
      t.h = new Uint16Array(buf, t.o, t.n * t.n);
      if (!t.tex) continue;                              // solo alturas: las calles ya son modelos
      const P = 2, n = (t.n - 1) / P + 1, d = t.size / (n - 1), pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), dentro = new Uint8Array(n * n), idx = [];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const k = j * n + i;
        pos[k * 3] = -(t.x0 + i * d); pos[k * 3 + 1] = t.y0 + t.h[j * P * t.n + i * P] / 65535 * t.hmax; pos[k * 3 + 2] = t.z0 + j * d;
        uv[k * 2] = i / (n - 1); uv[k * 2 + 1] = j / (n - 1); dentro[k] = enArea(pos[k * 3], pos[k * 3 + 2]) ? 1 : 0;
      }
      const hb = t.hoyos ? new Uint8Array(buf, t.hoyos, (t.n - 1) * (t.n - 1) / 8) : null, hueco = (i, j) => { const k = j * (t.n - 1) + i; return hb && (hb[k >> 3] >> (7 - (k & 7))) & 1; };   // bocas de túneles y sótanos
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; if (hueco(i * P, j * P) || hueco(i * P + 1, j * P) || hueco(i * P, j * P + 1) || hueco(i * P + 1, j * P + 1)) continue; if (dentro[a] | dentro[a + 1] | dentro[a + n] | dentro[a + n + 1]) idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      const tex = await porfia(() => new THREE.TextureLoader().loadAsync(BASE + t.tex));
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const op = { map: tex, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 }, m = new THREE.Mesh(g, new THREE.MeshLambertMaterial(op));
      m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); suelos.push(m);
    }
    for (const w of D.agua) {
      const c = new THREE.Vector3(w[0], w[1], w[2]), a = new THREE.Vector3(w[3], w[4], w[5]), b = new THREE.Vector3(w[6], w[7], w[8]), pts = [];
      const na = Math.ceil(a.length() / 2), nb = Math.ceil(b.length() / 2), P = (u, v) => c.clone().addScaledVector(a, u).addScaledVector(b, v);
      for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
        const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => P(-1 + 2 * (i + x) / na, -1 + 2 * (j + y) / nb));
        if (q.every((p) => enArea(p.x, p.z))) pts.push(q[0], q[1], q[2], q[0], q[2], q[3]);
      }
      if (pts.length) { const g = new THREE.BufferGeometry().setFromPoints(pts); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: '#4a7f7c', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })); scene.add(m); aguas.push(m); }
    }
  }

  function malla(g) {
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false;
    // Lo que está bajo techo no cambia la sombra de afuera: en esa pasada no se dibuja.
    m.onBeforeShadow = () => { const f = m.userData.fin; if (f && !m.userData.corta) { m.userData.n = g.drawRange.count; g.setDrawRange(0, f[0]); } };
    m.onAfterShadow = () => { if (m.userData.n != null) { g.setDrawRange(0, m.userData.n); m.userData.n = null; } };
    return m;
  }
  function ubicar(g, lo, sc) {                          // posiciones de 16 bits dentro de una caja
    g.boundingBox = new THREE.Box3(new THREE.Vector3(), new THREE.Vector3(1, 1, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.5, 0.5, 0.5), 0.87);
    g.attributes.position.data.onUpload(soltar); g.attributes.color.onUpload(soltar); g.index.onUpload(soltar);
    const m = malla(g);
    m.position.fromArray(lo); m.scale.fromArray(sc); m.updateMatrix(); m.updateMatrixWorld(true);
    scene.add(m); return m;
  }
  function armarLejos(buf) {
    for (const s of D.lejos) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Uint16Array(buf, s.o, s.nv * 4), 4), 3, 0, true));
      g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(buf, s.o + s.nv * 8, s.nv * 4), 4, true));
      g.setIndex(new THREE.BufferAttribute(s.nv < 65536 ? new Uint16Array(buf, s.o + s.nv * 12, s.ni) : new Uint32Array(buf, s.o + s.nv * 12, s.ni), 1));
      const m = ubicar(g, s.lo, s.sc);
      sectores.set(s.k, { k: s.k, caja: new THREE.Box3(new THREE.Vector3(...s.lo), new THREE.Vector3(s.lo[0] + s.sc[0], s.lo[1] + s.sc[1], s.lo[2] + s.sc[2])), mallas: { lejos: m }, ve: 'lejos', quiere: 'lejos', uso: 0 });
    }
  }

  // ---------------------------------------------------------------- nivel de detalle
  let nPed = 0, enVuelo = 0;
  const cola = [];
  function niveles() {
    const p = camera.position, C = cercaM(), MM = medioM();
    for (const s of sectores.values()) {
      s.corta = nPiso !== 0;
      const nada = nPiso < 0 && !sotanos.get(nPiso).sectores.has(s.k);          // bajo tierra solo se dibuja lo que tiene un nivel abajo
      if (nada !== !!s.oculto) { s.oculto = nada; for (const k in s.mallas) s.mallas[k].visible = !nada && k === s.ve; dibujar(); }
      const d = s.caja.distanceToPoint(p), q = nada ? 'lejos' : nPiso < 0 ? (d < C ? 'cerca@' : 'medio@') + nPiso : d < C ? 'cerca' : d < MM ? 'medio' : 'lejos';
      // Lo armado para otro sótano ya no sirve.
      for (const k in s.mallas) if (k.includes('@') && !k.endsWith('@' + nPiso)) { if (s.ve === k) ver(s, s.mallas.medio ? 'medio' : 'lejos'); scene.remove(s.mallas[k]); s.mallas[k].geometry.dispose(); delete s.mallas[k]; }
      s.d = d; s.quiere = q;
      if (q !== 'lejos') s.uso = performance.now();
      ajustar(s);
      if (s.mallas[q]) ver(s, q); else if (!s['pide_' + q]) { s['pide_' + q] = true; cola.push([s, q]); }
    }
    cola.sort((a, b) => a[0].d - b[0].d);
    // Lo que ya no se usa se suelta para no llenar la memoria.
    for (const [n, tope] of [['cerca', 14], ['medio', 46], ['cerca@' + nPiso, 24]]) {
      const L = [...sectores.values()].filter((s) => s.mallas[n] && s.ve !== n).sort((a, b) => a.uso - b.uso);
      const van = [...sectores.values()].filter((s) => s.mallas[n]).length;
      for (const s of L.slice(0, Math.max(0, van - tope))) { scene.remove(s.mallas[n]); s.mallas[n].geometry.dispose(); delete s.mallas[n]; }
    }
    sigue();
  }
  // Qué parte de cada sector se dibuja: lo de bajo techo y lo chico, solo cerca o con un piso abierto.
  function ajustar(s) {
    const n = nPiso < 0 || s.d < 45 || (s.corta && s.d < 150) ? 2 : s.d < 120 || s.corta ? 1 : 0;
    for (const k in s.mallas) {
      const m = s.mallas[k], f = m.userData.fin;
      m.userData.corta = s.corta;
      m.material = nPiso < 0 ? matSotano : s.corta ? matCorte : mat; m.customDepthMaterial = s.corta ? matSombra : undefined;
      if (f && m.geometry.drawRange.count !== f[n]) { m.geometry.setDrawRange(0, f[n]); dibujar(); }
    }
  }
  function ver(s, n) {
    if (s.ve === n) return;
    for (const k in s.mallas) s.mallas[k].visible = k === n && !s.oculto;
    s.ve = n; dibujar();
  }
  function sigue() {
    while (enVuelo < 2 && cola.length) {
      const [s, n] = cola.shift();
      if (s.quiere !== n) { s['pide_' + n] = false; continue; }
      enVuelo++; obrero.postMessage({ id: ++nPed, sector: s.k, nivel: n });
    }
    if (!enVuelo && !cola.length && sombrasPend) { sombrasPend = false; sombras(true); dibujar(); }
  }
  obrero.onmessage = ({ data: r }) => {
    if (!vivo) return;
    enVuelo--;
    const s = sectores.get(r.sector), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(r.pos, 4), 3, 0, true));
    g.setAttribute('color', new THREE.BufferAttribute(r.col, 4, true));
    g.setIndex(new THREE.BufferAttribute(r.idx, 1));
    const m = ubicar(g, r.lo, r.sc); m.visible = false; m.userData.fin = r.fin;
    s.mallas[r.nivel] = m; ajustar(s); s['pide_' + r.nivel] = false;
    if (s.quiere === r.nivel) { ver(s, r.nivel); sombrasPend = true; }
    sigue();
  };

  // ---------------------------------------------------------------- pisos
  let nPiso = 0, capas = null, cortes = null;
  const texturas = new Map();
  const ordenPisos = () => { const L = []; for (let n = -D.cortes.sotanos; n <= D.cortes.pisos; n++) if (n) L.push(n); return L; };
  const alturaCorte = (n, k) => { const v = cortes[((n < 0 ? n + 2 : n + 1) * D.cortes.w * D.cortes.h) + k]; return v === 65535 ? 1e6 : D.cortes.y0 + v / 20; };
  function texturaPiso(n) {
    let t = texturas.get(n);
    if (!t) {
      const C = D.cortes, a = new Float32Array(C.w * C.h);
      if (n < 0) cortarSotano(n, a); else for (let i = 0; i < a.length; i++) a[i] = alturaCorte(n, i);
      t = new THREE.DataTexture(a, C.w, C.h, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; texturas.set(n, t);
    }
    return t;
  }
  // Bajo tierra se quita todo lo de arriba, en el mapa entero: quedan los túneles y sótanos cortados bajo su techo y, detrás,
  // la huella oscura de la superficie para ubicarse. Va siempre más abajo que ellos, así ningún cerro ni edificio los tapa.
  const sotanos = new Map();                             // piso → { sectores con algo abajo, fondo }
  const bajoTierra = (k, s) => { const P = D.pisos, L = []; for (let j = 0; j < P.n; j++) { const v = capas[k * P.n + j], h = P.y0 + v * P.p; if (v === 255 || h > s - 1.9) break; L.push(h); } return L; };
  // En estos dos mapas la altura de la calle trae pisos altos metidos (el 2.º del mall, las torres): la calle real no pasa de aquí.
  const TOPE_CALLE = { interchange: 27.1, 'ground-zero': 23.5 }[mapa] ?? 1e6;
  const calleEn = (x, z) => Math.min(TOPE_CALLE, D.pisos.y1 ?? suelo(x, z)), calle = (c, f) => calleEn(D.x0 + c * 2 + 1, D.z0 + f * 2 + 1);
  // Por lo mismo, en medio mall los pisos venían corridos en uno: la planta baja figuraba como sótano 1 y el segundo piso como piso 1.
  function enderezarMall() {
    const C = D.cortes, N = C.w * C.h, v = (m) => Math.round((m - C.y0) * 20);
    for (let k = 0; k < N; k++) {
      if (cortes[N + k] < v(29) || cortes[N + k] > v(31.5) || cortes[2 * N + k] < v(33) || cortes[2 * N + k] === 65535) continue;
      const hondo = cortes[k];
      for (let i = 1 + C.pisos; i > 1; i--) cortes[i * N + k] = cortes[(i - 1) * N + k];
      cortes[N + k] = hondo < v(26) ? hondo : v(27.6); cortes[k] = v(27.6);
    }
  }
  // Edificios donde un piso queda tras puertas con llave y los cortes se lo saltaban: sus piezas figuraban un piso más abajo.
  // [x desde, x hasta, z desde, z hasta, solo donde el corte del piso 2 pasa de esto, alturas de corte del piso 1 en adelante (null = queda igual)]. También la lee mapa3d/plano.py.
  const ENMIENDAS = {
    "shoreline": [[126, 378, -104, -68, -99, [-1.4, 1.6, 4.6]]],
    "streets": [[-260, -205, 374, 420, 11, [null, 9, 11.8, 15]], [-150, -85, 212, 243, 20, [null, 9, 12]]]
  };
  function enmendar(L) {
    const C = D.cortes, N = C.w * C.h, v = (m) => Math.round((m - C.y0) * 20);
    for (const [x0, x1, z0, z1, desde, alturas] of L) for (let k = 0; k < N; k++) {
      const x = D.x0 + (k % C.w) * 2 + 1, z = D.z0 + Math.floor(k / C.w) * 2 + 1;
      if (x < x0 || x > x1 || z < z0 || z > z1 || cortes[2 * N + k] === 65535 || cortes[3 * N + k] <= v(desde)) continue;
      alturas.forEach((m, i) => { if (m != null) cortes[(2 + i) * N + k] = v(m); });
    }
  }
  const pisosBajos = new Map();                          // sótano → altura del piso en cada celda (NaN = ahí no hay)
  function pisoBajo(n) {
    if (pisosBajos.has(n)) return pisosBajos.get(n);
    const C = D.cortes, P = D.pisos, W = C.w, H = C.h, K = P.n, alto = new Float32Array(W * H * K).fill(NaN), hondo = new Float32Array(W * H).fill(NaN);
    if (capas) for (let f = 0; f < H; f++) for (let c = 0; c < W; c++) bajoTierra(f * W + c, calle(c, f)).forEach((h, j) => { alto[(f * W + c) * K + j] = h; });
    // Cada nivel se une con los de al lado que quedan casi a la misma altura (también en diagonal: hay túneles de una celda).
    // Un hueco bajo una roca o una quebrada también queda «bajo el suelo»: es sótano solo si arriba de él se puede pisar.
    const visto = new Uint8Array(W * H * K);
    for (let s0 = 0; s0 < alto.length; s0++) {
      if (visto[s0] || Number.isNaN(alto[s0])) continue;
      const zona = [s0]; let techo = 0; visto[s0] = 1;
      for (let i = 0; i < zona.length; i++) {
        const s = zona[i], k = Math.floor(s / K), c = k % W, y = alto[s];
        for (let j = K - 1; j > 0; j--) { const v = capas[k * K + j]; if (v !== 255) { if (P.y0 + v * P.p > y + 1.9) techo++; break; } }
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = k + j * W + i; if (c + i < 0 || c + i >= W || q < 0 || q >= W * H) continue; for (let e = 0; e < K; e++) { const t = q * K + e; if (!visto[t] && Math.abs(alto[t] - y) < 1.8) { visto[t] = 1; zona.push(t); } } }
      }
      if (techo < zona.length * 0.2) for (const s of zona) alto[s] = NaN;
    }
    for (let k = 0; k < W * H; k++) for (let j = 0; j < K; j++) { const h = alto[k * K + j]; if (!Number.isNaN(h) && (n === -1 || Number.isNaN(hondo[k]))) hondo[k] = h; }
    pisosBajos.set(n, hondo); return hondo;
  }
  function cortarSotano(n, a) {
    const C = D.cortes, P = D.pisos, W = C.w, H = C.h, hondo = pisoBajo(n);
    // Cada celda con sótano y su borde (los muros) se cortan parejos a 2 m del piso; el resto desaparece.
    const caja = new THREE.Box3(), cajas = [];
    for (let f = 0; f < H; f++) for (let c = 0; c < W; c++) {
      const k = f * W + c; let y = hondo[k];
      if (Number.isNaN(y)) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = c + i < 0 || c + i >= W || f + j < 0 || f + j >= H ? NaN : hondo[k + j * W + i]; if (!Number.isNaN(q) && !(y <= q)) y = q; }
      a[k] = Number.isNaN(y) ? -1e6 : y + 2;
      if (!Number.isNaN(y)) cajas.push(D.x0 + c * 2, y, D.z0 + f * 2);
    }
    const quedan = new Set();
    for (const s of sectores.values()) for (let i = 0; i < cajas.length; i += 3) {
      caja.min.set(cajas[i], cajas[i + 1] - 1, cajas[i + 2]); caja.max.set(cajas[i] + 2, cajas[i + 1] + 2.5, cajas[i + 2] + 2);
      if (s.caja.intersectsBox(caja)) { quedan.add(s.k); break; }
    }
    obrero.postMessage({ piso: n, tope: a, w: W, h: H });
    rutas.postMessage({ suelo: n, hondo, w: W, h: H });
    sotanos.set(n, { sectores: quedan, fondo: armarFondo(hondo) });
  }
  // Piso de lo que se puede pisar: tapa los suelos que el modelo no trae y en las cuevas marca por dónde se camina.
  function ponerSuelo({ suelo: n, pos, idx }) {
    const S = sotanos.get(n); if (!S || !S.fondo) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: '#5d594e' })); m.receiveShadow = true; m.matrixAutoUpdate = false; S.fondo.add(m); dibujar();
  }
  // La superficie vista desde arriba, a media luz, puesta como suelo bajo los sótanos.
  let huella = null;
  function fotoSuperficie() {
    if (huella) return huella;
    const C = D.cortes, an = C.w * 2, al = C.h * 2, e = Math.min(liviano ? 1 : 2.5, 2048 / Math.max(an, al)), cam = new THREE.OrthographicCamera(-an / 2, an / 2, al / 2, -al / 2, 1, 4000);
    cam.position.set(D.x0 + an / 2, 2000, D.z0 + al / 2); cam.up.set(0, 0, -1); cam.lookAt(D.x0 + an / 2, 0, D.z0 + al / 2);
    huella = new THREE.WebGLRenderTarget(Math.round(an * e), Math.round(al * e), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
    // Se saca con todo a la vista y sin líneas ni marcas; en los mapas bajo techo, con el techo abierto.
    const de = new Map([...sectores.values()].flatMap((s) => Object.entries(s.mallas).map(([k, m]) => [m, k === s.ve]))), abierto = D.pisos.y1 != null, antes = corte.value, niebla0 = scene.fog, estado = [];
    if (abierto) corte.value = texturaPiso(1);
    for (const o of scene.children) if (!o.isLight) { estado.push([o, o.visible, o.material]); o.visible = de.has(o) ? de.get(o) : suelos.includes(o) || aguas.includes(o); if (de.has(o)) o.material = abierto ? matCorte : mat; }
    scene.fog = null;
    renderer.setRenderTarget(huella); renderer.render(scene, cam); renderer.setRenderTarget(null);
    scene.fog = niebla0; corte.value = antes; for (const [o, v, m] of estado) { o.visible = v; if (m) o.material = m; }
    return huella;
  }
  function armarFondo(hondo) {
    const C = D.cortes, W = C.w, H = C.h, E = 4, w = Math.ceil(W / E) + 1, h = Math.ceil(H / E) + 1; let y = new Float32Array(w * h).fill(NaN);
    // Altura de cada vértice: bajo el sótano más hondo de su alrededor; lejos de todo, la del más cercano.
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let f = Math.max(0, (j - 1) * E - 1); f <= Math.min(H - 1, (j + 1) * E + 1); f++) for (let c = Math.max(0, (i - 1) * E - 1); c <= Math.min(W - 1, (i + 1) * E + 1); c++) { const v = hondo[f * W + c]; if (!Number.isNaN(v) && !(y[j * w + i] <= v - 0.6)) y[j * w + i] = v - 0.6; }
    const fijo = y.map((v) => (Number.isNaN(v) ? 0 : 1)); let cola2 = []; for (let k = 0; k < y.length; k++) if (fijo[k]) cola2.push(k);
    if (!cola2.length) return null;
    while (cola2.length) { const sig = []; for (const k of cola2) { const c = k % w; for (const [q, ok] of [[k - 1, c > 0], [k + 1, c < w - 1], [k - w, k >= w], [k + w, k < w * (h - 1)]]) if (ok && Number.isNaN(y[q])) { y[q] = y[k]; sig.push(q); } } cola2 = sig; }
    for (let r = 0; r < 40; r++) { const z = y.slice(); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const k = j * w + i; if (!fijo[k]) z[k] = (y[k - 1] + y[k + 1] + y[k - w] + y[k + w]) / 4; } y = z; }
    const pos = [], uv = [], idx = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { pos.push(D.x0 + i * E * 2, y[j * w + i], D.z0 + j * E * 2); uv.push(i * E / W, 1 - j * E / H); }
    for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const x = D.x0 + (i + .5) * E * 2, z = D.z0 + (j + .5) * E * 2, a = j * w + i; if (enArea(x, z) || fijo[a]) idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: fotoSuperficie().texture, color: new THREE.Color(0.16, 0.17, 0.19) })); m.matrixAutoUpdate = false; m.visible = false; scene.add(m);
    return m;
  }
  function verSuperficie() {
    for (const [k, s] of sotanos) if (s.fondo) s.fondo.visible = k === nPiso;
    for (const m of suelos) m.visible = nPiso >= 0;
    for (const m of aguas) m.visible = nPiso >= 0;
  }
  function ponerPiso(n) {
    if (!cortes || n === nPiso) return;
    if (caminando) caminar(false);
    const t = n && texturaPiso(n); nPiso = n; if (n) corte.value = t;
    verSuperficie();
    niveles(); sombras(true); dibujar();
  }
  // Piso donde está un punto del juego: número de piso, o 0 si está al aire libre.
  function pisoDe(p) {
    if (!cortes || !p || p[1] == null) return 0;
    const C = D.cortes, x = -p[0], z = p[2], c = Math.floor((x - D.x0) / 2), f = Math.floor((z - D.z0) / 2);
    if (c < 0 || f < 0 || c >= C.w || f >= C.h) return 0;
    const bajo = p[1] < calleEn(x, z) - 1.2;
    // Bajo tierra manda el sótano que de verdad hay ahí o a pocos pasos; una zanja al aire libre no es sótano.
    if (bajo && capas) for (let r = 0; r <= 3; r++) {
      let mejor = 0, dif = 9;
      for (let s = -1; s >= -C.sotanos; s--) { const H = pisoBajo(s);
        for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const h = c + i < 0 || c + i >= C.w || f + j < 0 || f + j >= C.h ? NaN : H[(f + j) * C.w + c + i], d = Math.abs(h - p[1]); if (h > p[1] - 2.6 && h < p[1] + 1 && d < dif - 0.1) { mejor = s; dif = d; } } }
      if (mejor) return mejor;
    }
    return ordenPisos().find((n) => { if (n < 0) return false; const h = alturaCorte(n, f * C.w + c); return h < 1e5 && h > p[1] + 0.1; }) || 0;
  }
  // Niveles donde se puede pisar en un punto (de menor a mayor altura).
  function nivelesEn(x, z) {
    const P = D.pisos, c = Math.floor((x - D.x0) / 2), f = Math.floor((z - D.z0) / 2), L = [];
    if (!capas || c < 0 || f < 0 || c >= P.w || f >= P.h) return L;
    const s = suelo(x, z);
    for (let k = 0; k < P.n; k++) { const v = capas[(f * P.w + c) * P.n + k]; if (v === 255) break; const h = P.y0 + v * P.p; L.push(Math.abs(h - s) < 0.9 ? s : h); }
    return L;
  }
  // Con un piso abierto, el clic cae en el nivel que se ve en ese punto y no en la calle de abajo.
  function enPisoAbierto({ origin: o, direction: d }) {
    if (d.y > -0.01) return null;
    const C = D.cortes, fin = Math.min(3000, (o.y - D.pisos.y0 + 5) / -d.y);
    for (let t = Math.max(0, (o.y - D.pisos.y0 - 255 * D.pisos.p) / -d.y); t < fin; t += 0.25) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, c = Math.floor((x - D.x0) / 2), f = Math.floor((z - D.z0) / 2);
      if (c < 0 || f < 0 || c >= C.w || f >= C.h) continue;
      const tope = corte.value.image.data[f * C.w + c], L = nivelesEn(x, z).filter((h) => h < tope), s = suelo(x, z);
      const h = L.length ? L[L.length - 1] : s < tope ? s : null;
      if (h != null && y <= h) return y > h - 2.2 ? new THREE.Vector3(x, h, z) : null;      // muy por debajo de la losa: manda el terreno
    }
    return null;
  }
  // ---------------------------------------------------------------- vistas y caminar
  const teclas = new Set();
  let niebla = 900;
  function mirar(pos, obj) { if (caminando) caminar(false); camera.position.copy(pos); controls.target.copy(obj); controls.update(); movio(); }
  function verTodo() {                                   // encuadra la zona jugable completa
    if (!D) return;
    let a = D.w, b = 0, c = D.h, e = 0;
    for (let i = 0; i < area.length; i += 7) if (area[i] > 127) { const x = i % D.w, z = (i / D.w) | 0; if (x < a) a = x; if (x > b) b = x; if (z < c) c = z; if (z > e) e = z; }
    const t = new THREE.Vector3(D.x0 + (a + b) / 2, 0, D.z0 + (c + e) / 2), l = Math.max((b - a) / Math.max(1, camera.aspect * 0.8), e - c);
    t.y = suelo(t.x, t.z); mirar(new THREE.Vector3(t.x - l * 0.15, t.y + l * 0.85, t.z + l * 0.95), t);
  }
  function arriba() { const t = (caminando ? camera.position : controls.target).clone(), d = caminando ? 200 : Math.max(200, camera.position.distanceTo(controls.target)); mirar(new THREE.Vector3(t.x, t.y + d, t.z + 1), t); }
  function ponerLiviano(si) {
    liviano = si; localStorage.setItem('m3liviano', si ? '1' : '0');
    sol.castShadow = !si; escala = 1; nitidez(1); if (listo) niveles(); sombras(true); dibujar();
  }
  let pies = 0;                                          // altura del nivel que se pisa: subir una escalera cambia de piso solo
  function alturaOjos(salto) {
    const x = camera.position.x, z = camera.position.z, L = nivelesEn(x, z);
    if (salto) { const q = salto > 0 ? L.find((h) => h > pies + 1.6) : L.filter((h) => h < pies - 1.6).pop(); if (q != null) pies = q; }
    else if (L.length) { const q = L.reduce((a, h) => (Math.abs(h - pies) < Math.abs(a - pies) ? h : a)); if (Math.abs(q - pies) < 1.5 || L.length === 1) pies = q; }
    else if (!capas) pies = suelo(x, z);
    return pies + 1.7;
  }
  function ponerCompleto() { if (!nPiso) return; nPiso = 0; verSuperficie(); niveles(); sombras(true); avisos.piso(0); }
  function caminar(si, en) {
    if (si === caminando || (si && !listo)) return;
    caminando = si; controls.enabled = !si; teclas.clear();
    if (si) {
      const t = en || controls.target, dir = camera.getWorldDirection(new THREE.Vector3());
      guino = Math.atan2(-dir.x, -dir.z); cabeceo = -0.05; ponerCompleto();
      pies = en ? t.y : suelo(t.x, t.z);
      camera.position.set(t.x, 0, t.z); camera.position.y = alturaOjos(); camera.fov = 65;
      camera.rotation.set(cabeceo, guino, 0, 'YXZ'); canvas.focus();
    } else {
      camera.fov = 42;
      const d = camera.getWorldDirection(new THREE.Vector3());
      controls.target.copy(camera.position).addScaledVector(d, 25); camera.position.y += 25; controls.update();
    }
    scene.background = scene.fog.color = si ? DIA : CIELO; scene.fog.near = si ? 120 : niebla; scene.fog.far = si ? 700 : niebla * 3;
    camera.updateProjectionMatrix(); movio(); avisos.caminar(si);
  }
  addEventListener('keydown', (e) => {
    if (!canvas.offsetParent || e.ctrlKey || e.altKey || e.metaKey) return;
    if (!caminando) {                                    // desde arriba, W A S D mueven la vista
      if (!listo || !/^(Key[WASD]|Shift)/.test(e.code) || e.target.closest?.('select, textarea, [contenteditable], input:not([type=checkbox], [type=radio], [type=range])')) return;
      if (!e.code.startsWith('Shift')) avisos.mueve?.();
    } else if (/input|select|textarea/i.test(e.target.tagName)) return;
    if (e.code === 'Escape') { caminar(false); return; }
    if (e.code === 'KeyE' || e.code === 'KeyQ') { camera.position.y = alturaOjos(e.code === 'KeyE' ? 1 : -1); movio(); return; }
    if (/^(Key[WASD]|Arrow|Shift)/.test(e.code)) { e.preventDefault(); teclas.add(e.code); if (!andando) { andando = true; antes = performance.now(); requestAnimationFrame(paso); } }
  }, { signal: fin.signal });
  addEventListener('keyup', (e) => teclas.delete(e.code), { signal: fin.signal });
  addEventListener('blur', () => teclas.clear(), { signal: fin.signal });
  let antes = 0, andando = false, ultNiv = 0;
  // Mueve la cámara y el punto que mira a la vez, a ras del suelo: no cambia ni el giro ni la distancia.
  function sobrevolar(f, l, dt) {
    if (!f && !l) return;
    const o = controls.target, p = camera.position, der = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0).setY(0).normalize();
    const v = p.distanceTo(o) * (teclas.has('ShiftLeft') || teclas.has('ShiftRight') ? 2 : 0.8) * dt / Math.hypot(f, l);
    const entre = (a, d, x0, n) => Math.max(Math.min(a, x0), Math.min(Math.max(a, x0 + n), a + d));   // sin salirse del mapa
    const dx = entre(o.x, (der.x * l + der.z * f) * v, D.x0, D.w) - o.x, dz = entre(o.z, (der.z * l - der.x * f) * v, D.z0, D.h) - o.z;
    const libre = p.y - suelo(p.x, p.z), sube = nPiso < 0 ? 0 : Math.max(0, Math.min(2, libre) + suelo(p.x + dx, p.z + dz) - p.y);   // sin meterse en un cerro
    o.x += dx; o.z += dz; p.x += dx; p.z += dz; o.y += sube; p.y += sube;
    controls.update();
  }
  function paso(t) {
    if (!vivo || ![...teclas].some((k) => !k.startsWith('Shift'))) { andando = false; return; }
    const dt = Math.max(0, Math.min(0.1, (t - antes) / 1000)); antes = t;
    const T = (a, b) => teclas.has(a) || teclas.has(b), f = (T('KeyW', 'ArrowUp') ? 1 : 0) - (T('KeyS', 'ArrowDown') ? 1 : 0), l = (T('KeyD', 'ArrowRight') ? 1 : 0) - (T('KeyA', 'ArrowLeft') ? 1 : 0);
    if (!caminando) { sobrevolar(f, l, dt); if (t - ultNiv > 400) { ultNiv = t; niveles(); } requestAnimationFrame(paso); return; }
    const v = (teclas.has('ShiftLeft') ? 11 : 4.5) * dt / (Math.hypot(f, l) || 1), x = camera.position.x - (Math.sin(guino) * f - Math.cos(guino) * l) * v, z = camera.position.z - (Math.cos(guino) * f + Math.sin(guino) * l) * v;
    if (enArea(x, z)) { camera.position.x = x; camera.position.z = z; camera.position.y += (alturaOjos() - camera.position.y) * Math.min(1, dt * 12); }
    movio();
    if (t - ultNiv > 400) { ultNiv = t; niveles(); }
    requestAnimationFrame(paso);
  }
  let agarre = null;
  canvas.addEventListener('pointerdown', (e) => { agarre = [e.clientX, e.clientY, e.clientX, e.clientY]; if (caminando) canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!caminando || !agarre || !e.buttons) return;
    guino += (e.clientX - agarre[2]) * 0.004; cabeceo = Math.max(-1.4, Math.min(1.4, cabeceo + (e.clientY - agarre[3]) * 0.004)); agarre[2] = e.clientX; agarre[3] = e.clientY;
    camera.rotation.set(cabeceo, guino, 0, 'YXZ'); movio();
  });
  const rayo = new THREE.Raycaster();
  // Punto del mapa bajo el mouse (x, y de la pantalla entre -1 y 1), en el piso abierto o en el terreno.
  function tocar(x, y) {
    if (!D) return null;
    camera.updateMatrixWorld();
    rayo.setFromCamera(new THREE.Vector2(x, y), camera);
    let h = (nPiso && D.pisos && enPisoAbierto(rayo.ray)) || null;
    const fondo = nPiso < 0 && sotanos.get(nPiso)?.fondo;
    if (!h && fondo) { h = rayo.intersectObject(fondo, false)[0]?.point || null; if (h) h.y = suelo(h.x, h.z); return h; }   // sobre la huella de la superficie
    h = h || rayo.intersectObjects(suelos, false)[0]?.point;
    if (h || suelos.length) return h || null;            // fuera del mapa no hay nada que marcar
    const v = new THREE.Vector3();                       // mapas bajo techo: sin terreno dibujado, manda el nivel del suelo
    return rayo.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -suelo(controls.target.x, controls.target.z)), v) ? v : null;
  }

  // ---------------------------------------------------------------- rutas
  let nRuta = 0, espera = null, calientes = [];
  // Dentro de una zona de PvP la línea nunca sale verde, aunque el tramo esté a cubierto.
  const calor = (x, z, e) => calientes.reduce((m, q) => (Math.hypot(-x - q.x, z - q.z) < q.r ? Math.max(m, q.nivel > 1 ? 0.35 : 0.22) : m), e);
  const grupo = new THREE.Group(); scene.add(grupo);
  const VERDE = new THREE.Color('#35c77f'), AMAR = new THREE.Color('#f0c23c'), ROJO = new THREE.Color('#ee5340');
  const colorExp = (e) => (e < 0.2 ? VERDE.clone().lerp(AMAR, e / 0.2) : AMAR.clone().lerp(ROJO, Math.min(1, (e - 0.2) / 0.15)));
  // La línea crece con la distancia: de cerca mide lo que un sendero y de lejos no baja de unos pixeles.
  const pxRuta = { value: 0 };
  function tinta(extra, ancho, px) {
    const m = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false, fog: false, ...extra });
    m.onBeforeCompile = (s) => {
      s.uniforms.pxRuta = pxRuta;
      s.vertexShader = 'attribute vec2 lado; uniform float pxRuta;\n' + s.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>\n  transformed.xz += lado * max(${ancho.toFixed(2)}, -(modelViewMatrix * vec4(position, 1.0)).z * pxRuta * ${px.toFixed(2)});`);
    };
    m.customProgramCacheKey = () => `ruta${ancho}-${px}`;
    return m;
  }
  function cinta(xyz) {
    const n = xyz.length / 4, pos = [], col = [], idx = [], lado = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 1) * 4, b = Math.min(n - 1, i + 1) * 4, k = i * 4;
      let dx = xyz[b] - xyz[a], dz = xyz[b + 2] - xyz[a + 2];
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const x = xyz[k], z = xyz[k + 2], y = xyz[k + 1] + 0.35, c = xyz[k + 3] < 0 ? { r: 0.3, g: 0.75, b: 1 } : colorExp(calor(x, z, xyz[k + 3]));
      pos.push(x, y, z, x, y, z); lado.push(-dz, dx, dz, -dx); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (i) idx.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('lado', new THREE.Float32BufferAttribute(lado, 2)); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    // Borde oscuro, la línea a media tinta (se ve a través de árboles y techos) y encima la parte a la vista.
    const capa = (m, orden) => { const o = new THREE.Mesh(g, m); o.renderOrder = orden; o.frustumCulled = false; grupo.add(o); };
    capa(tinta({ color: 0x07090b, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false }, 1.7, 5), 10);
    capa(tinta({ vertexColors: true, transparent: true, opacity: 0.72, depthTest: false, depthWrite: false }, 1.1, 3.2), 11);
    capa(tinta({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }, 1.1, 3.2), 12);
  }
  // Tramo sin datos del suelo: rayas celestes en línea recta, para que no se confunda con el camino.
  function rayas([x0, y0, z0, x1, y1, z1]) {
    const l = Math.hypot(x1 - x0, y1 - y0, z1 - z0), n = Math.max(1, Math.round(l / 3)), q = (f) => [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, z0 + (z1 - z0) * f, -1];
    for (let i = 0; i < n; i++) cinta(new Float32Array([...q((i + 0.2) / n), ...q((i + 0.8) / n)]));
  }
  function borrarRuta() { nRuta++; if (espera) { espera(null); espera = null; } for (const o of grupo.children) { o.geometry.dispose(); o.material.dispose(); } grupo.clear(); dibujar(); }
  // Pide el camino (puntos del juego) y lo dibuja. Devuelve null si llegó otro pedido mientras tanto.
  function rutear({ inicio, destinos, salida, pasos, salidas, cadenas, valen, modo, zonas, evitar, minas }) {
    const P = (p) => ({ x: -p[0], y: p[1] == null ? suelo(-p[0], p[2]) + 0.5 : p[1], z: p[2] });
    if (espera) espera(null);
    calientes = zonas || [];
    rutas.postMessage({ id: ++nRuta, inicio: P(inicio), destinos: destinos.map(P), salida: salida ? P(salida) : null, pasos: pasos ? pasos.map(P) : null, salidas: salidas ? salidas.map(P) : null, cadenas: cadenas ? cadenas.map((L) => L && L.map(P)) : null, valen, modo, minas: (minas || []).map((m) => ({ o: m.o.map(([x, z]) => [-x, z]), y: m.y, alto: m.alto })), peligros: evitar ? calientes.map((z) => ({ x: -z.x, z: z.z, r: z.r + 4, peso: z.nivel > 1 ? 14 : 7 })) : [] });
    return new Promise((ok) => { espera = ok; });
  }
  rutas.onmessage = ({ data: r }) => {
    if (r.suelo) { if (vivo) ponerSuelo(r); return; }
    if (r.id !== nRuta || !espera) return;
    const ok = espera; espera = null;
    for (const o of grupo.children) { o.geometry.dispose(); o.material.dispose(); }
    grupo.clear();
    for (const t of r.tramos || []) { cinta(t.xyz); for (const q of t.recto || []) rayas(q); }
    dibujar(); ok(r);
  };

  // El puente del faro con todo lo que tiene encima y sus minas: de cerca completo, de lejos simplificado, y el suelo para trazar rutas.
  let agua = null;
  async function ponerPuente(que) {
    const r = await porfia(() => fetch(`js/mapa3d-${que}.bin.gz`)), buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    if (!vivo) return null;
    const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let o = 4 + n;
    for (const z of h.piezas || [h]) { const lod = new THREE.LOD();
    for (const [q, d] of [['cerca', 0], ['lejos', 260]]) {
      const [nv, ni] = z[q], g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int16Array(buf, o, nv * 4), 4), 3, 0, false)); o += nv * 8;
      g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(buf, o, nv * 4), 4, true)); o += nv * 4;
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf, o, ni), 1)); o += ni * 4;
      const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.scale.setScalar(0.01); lod.addLevel(m, d);
    }
    lod.position.fromArray(z.c); scene.add(lod); lod.updateMatrixWorld(true); }
    if (h.mar) {                                         // el agua que faltaba, y la altura de toda el agua del mapa para que las rutas la esquiven
      const [nv, ni] = h.mar, g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(buf.slice(o, o + nv * 8)), 4)); o += nv * 8; g.setIndex(new THREE.BufferAttribute(new Uint32Array(buf.slice(o, o + ni * 4)), 1)); o += ni * 4;
      if (nv) { const c = new Uint8Array(nv * 4); for (let i = 0; i < c.length; i += 4) c.set([32, 64, 72, 255], i); g.setAttribute('color', new THREE.BufferAttribute(c, 4, true)); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.frustumCulled = false; m.scale.set(1 / 30, 0.01, 1 / 30); m.position.fromArray(h.m); scene.add(m); m.updateMatrixWorld(true); }
      agua = new Int16Array(buf.slice(o, o + h.agua[0] * h.agua[1] * 2));
    }
    dibujar();
    return new Uint32Array(buf, o, h.nodos * 3).slice();
  }

  // ---------------------------------------------------------------- arranque
  (async () => {
    D = JSON.parse(new TextDecoder().decode(await bin('mapa.json')));
    const bmp = await createImageBitmap(await porfia(() => fetch(BASE + 'area.png').then((r) => r.blob())), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const cx = new OffscreenCanvas(D.w, D.h).getContext('2d'); cx.drawImage(bmp, 0, 0);
    const px = cx.getImageData(0, 0, D.w, D.h).data;
    area = new Uint8Array(D.w * D.h); for (let i = 0; i < area.length; i++) area[i] = mapa === 'end-of-the-line' ? 255 : px[i * 4];
    // Faro: el mapa estaba recortado a lo largo del puente a la isla. Aquí se abre esa franja y más abajo se pone la mitad que faltaba.
    // Lo mismo en la cornisa de los Rogues y en la playa del Stryker, que tienen misiones y quedaban fuera del recorte.
    // Y en los demás mapas: la aldea del pantano (Shoreline), la zona al sur del centro comercial (Interchange), el borde de los termógrafos (Woods).
    const CON_AGUA = ['shoreline', 'interchange', 'woods', 'streets', 'lighthouse', 'customs', 'terminal', 'ground-zero', 'reserve'];
    const ABRIR = {
      'shoreline': [[-455, -180, -142, -20], [448, 473, -411, -387], [311, 336, -410, -385], [-532, -455, -160, 15], [-200, -10, -461, -350], [473, 650, -461, -360]],
      'interchange': [[-255, 60, 165, 350], [-185, -140, 80, 165], [-359, -333, 376, 409], [-368, -345, -196, -168], [-650, -530, -435, 70], [-345, -285, -560, -500], [-625, -555, 355, 402], [-530, -330, -270, -15], [262, 471, -325, 128]],
      'woods': [[-450, -300, -680, -420], [-38, -9, 471, 508], [-560, -532, -156, -126], [-30, -5, 547, 572], [631, 654, 43, 68], [-545, -450, -830, -300], [-450, -375, -830, -680], [-595, -450, -300, -50], [620, 665, -190, -115], [-450, -345, -420, -262], [-375, -298, -830, -680]],
      'streets': [[-345, -285, 330, 470], [202, 232, -70, -43]],
      'terminal': [[195, 420, -60, 440], [-110, -40, 170, 300], [-190, -85, -525, -435], [-236, -198, -140, -104], [-86, -63, -405, -382]],
      'customs': [[-123, -80, -239, -206], [-10, 15, -202, -179], [-464, -440, -209, -184], [-80, 62, 125, 368]],
      'ground-zero': [[28, 50, 165, 189], [-216, -191, 195, 218]],
      'lighthouse': [[-300, -40, 490, 556], [345, 458, -345, -185], [-205, -120, -735, -665], [192, 236, -131, -99], [-296, -262, 228, 255], [-6, 20, 640, 672], [274, 340, -752, -590], [340, 612, -920, -590], [340, 612, -590, -345], [458, 612, -345, -275], [262, 340, -590, -484], [262, 274, -604, -590], [245, 340, -920, -832], [262, 340, -484, -478]],
      'reserve': [[-212, 47, -388, -208]],
    };
    // Las piezas que faltaban van en js/mapa3d-extra-<mapa>.bin.gz. Si el archivo no está, el mapa queda con su recorte de siempre.
    const extra = CON_AGUA.includes(mapa) && (await fetch(`js/mapa3d-extra-${mapa}.bin.gz`, { method: 'HEAD' }).catch(() => ({}))).ok;
    if (!vivo) return;
    abiertos = (extra && ABRIR[mapa]) || [];
    if (abiertos.length) recorte = area.slice();
    for (const [x0, x1, z0, z1] of abiertos)
      for (let z = Math.max(z0, D.z0); z < Math.min(z1, D.z0 + D.h); z++) for (let x = Math.max(x0, D.x0); x < Math.min(x1, D.x0 + D.w); x++) area[(Math.floor(z - D.z0)) * D.w + Math.floor(x - D.x0)] = 255;
    const [ter, lej] = await Promise.all([bin('terreno.bin'), bin('lejos.bin')]);
    if (!vivo) return;
    await armarTerreno(ter); if (!vivo) return;
    armarLejos(lej);
    niebla = Math.max(900, Math.hypot(D.w, D.h) * 1.15); scene.fog.near = niebla; scene.fog.far = niebla * 3; controls.maxDistance = Math.max(1700, niebla * 1.6); camera.far = Math.max(camera.far, niebla * 3.2);
    verTodo(); sombras(true); dibujar();
    avisos.lista(1);
    // El detalle de cerca y la grilla de caminos llegan después: el mapa ya se puede mover.
    const nodos = mapa === 'lighthouse' ? await ponerPuente('faro').catch(() => null) : null; if (!vivo) return;
    if (extra) await ponerPuente('extra-' + mapa).catch(() => null); if (!vivo) return;   // sin ese archivo el mapa se abre igual
    const [cer, med, obj, cam, expo] = await Promise.all(['cerca.bin', 'medio.bin', 'objetos.bin', 'caminos.bin', 'exposicion.bin'].map(bin));
    if (D.pisos) capas = new Uint8Array(await bin('pisos.bin'));
    const cor = D.cortes ? await bin('cortes.bin') : null;
    if (!vivo) return;
    if (cor) { cortes = new Uint16Array(cor); marcoCorte.value.set(D.x0, D.z0, D.cortes.w * 2, D.cortes.h * 2); if (mapa === 'interchange') enderezarMall(); if (ENMIENDAS[mapa]) enmendar(ENMIENDAS[mapa]); }
    obrero.postMessage({ datos: { nobj: D.nobj, sectores: D.sectores, libros: { cerca: { meta: D.cerca, buf: cer }, medio: { meta: D.medio, buf: med } }, objetos: obj, area, x0: D.x0, z0: D.z0, w: D.w, h: D.h, minimo: { medio: 0.5 } } }, [cer, med, obj]);
    rutas.postMessage({ datos: { mapa, extra, nodos, agua, caminos: cam, exposicion: expo, w: D.nav.w, h: D.nav.h, c: D.nav.c, n: D.nav.n, y0: D.nav.y0, p: D.nav.p, x0: D.x0, z0: D.z0, ew: D.w, eh: D.h } }, [cam, expo]);
    listo = true; niveles(); avisos.lista(2);
  })().catch((e) => { if (vivo) avisos.error(e); });
  function medir(w, h) { ancho = w; alto = h; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setSize(w, h); dibujar(); }
  function cerrar() {                                    // suelta la tarjeta de video, la memoria y los obreros
    if (!vivo) return;
    vivo = false; fin.abort(); clearTimeout(quieto); obrero.terminate(); rutas.terminate(); if (espera) espera(null);
    scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) o.material.map.dispose(); });
    for (const t of texturas.values()) t.dispose();
    if (huella) huella.dispose();
    controls.dispose(); sol.shadow.dispose(); renderer.dispose(); renderer.forceContextLoss(); canvas.remove();
  }
  return {
    renderer, scene, camera, controls, suelo, encima: (x, z) => Math.max(altura(x, z, false) ?? -999, altura(x, z, true) ?? -999), dibujar, medir, verTodo, arriba, caminar, ponerLiviano, ponerPiso, pisoDe, tocar, rutear, borrarRuta, cerrar,
    lista: () => listo, piso: () => nPiso, caminando: () => caminando, liviano: () => liviano, pies: () => pies, niveles, libre: () => !enVuelo && !cola.length,
  };
}
