// Plano abstracto propio: suelo, relieve, edificios por dentro y cada piso, sacados de las formas del mapa 3D
// (los arma mapa3d/plano.sh). Son líneas y zonas, así que se ven nítidos a cualquier acercamiento y pesan poco.
window.TT = window.TT || {};
TT.planos = (() => {
  // mapa: [archivo, niveles con plano]. El 1 es la planta principal, con el exterior.
  const M = {
    'customs': ['customs', [-1, 1, 2, 3, 4]], 'end-of-the-line': ['end-of-the-line', [1, 2, 3, 4, 5, 6]],
    'factory': ['factory', [-1, 1, 2, 3, 4, 5]], 'ground-zero': ['ground-zero', [-2, -1, 1, 2, 3, 4]],
    'icebreaker': ['icebreaker', [-2, -1, 1, 2, 3, 4, 5, 6, 7]], 'interchange': ['interchange', [-2, -1, 1, 2, 3]],
    'the-lab': ['lab', [-1, 1, 2, 3]], 'the-labyrinth': ['labyrinth', [1]],
    'lighthouse': ['lighthouse', [-1, 1, 2, 3, 4]], 'reserve': ['reserve', [-2, -1, 1, 2, 3, 4, 5]],
    'shoreline': ['shoreline', [-1, 1, 2, 3]], 'streets-of-tarkov': ['streets', [-1, 1, 2, 3, 4, 5, 6]],
    'terminal': ['terminal', [1, 2]], 'woods': ['woods', [-1, 1, 2, 3, 4]],
  };
  const version = (/\?v=\d+/.exec((document.currentScript || {}).src || '') || [''])[0];
  const puede = typeof DecompressionStream === 'function' && typeof Path2D === 'function';
  const guardados = new Map();
  const nombre = (key, n) => (!M[key] || !M[key][1].includes(n) ? '' : n > 1 ? `Piso ${n}` : n < 0 ? (M[key][1].includes(-2) ? `Sótano ${-n}` : 'Sótano') : '');
  const numero = (s) => (!s ? 1 : /^Sótano/.test(s) ? -(Number(s.slice(7)) || 1) : Number(s.slice(5)) || 1);
  const de = (key) => {
    const m = puede && M[key];
    if (!m) return null;
    const pisos = [...m[1].filter((n) => n > 1), ...m[1].filter((n) => n < 0).sort((a, b) => b - a)].map((n) => nombre(key, n));
    return { key, pisos };
  };

  async function bajar(key) {
    const r = await fetch(`planos/${M[key][0]}.bin.gz${version}`);
    if (!r.ok) throw new Error(TX`Falta el plano (${r.status})`);
    let b = await r.arrayBuffer();
    const u = new Uint8Array(b);
    if (u[0] === 31 && u[1] === 139) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const n = new DataView(b).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n;
    const P = { key, marco: J.marco, u: J.u, verde: J.verde, capas: {}, o, b, ix: J.capas, luz: null };
    for (const [k, v] of Object.entries(J.capas)) {
      if (Array.isArray(v)) P.luz = await createImageBitmap(new Blob([new Uint8Array(b, o + v[0], v[1])], { type: 'image/webp' }));
      else (P.color = P.color || {})[k] = v.color, P.capas[k] = v.z.map((q) => ({ q, caja: q.slice(4).map((x) => x / J.u), trazo: null }));
    }
    const p = J.pisos, a = new Uint16Array(b, o + p.b[0], p.w * p.h * (1 + p.s + p.n)), N = p.w * p.h;
    P.pisos = Object.assign(p, { calle: a.subarray(0, N), sot: Array.from({ length: p.s }, (_, i) => a.subarray(N * (1 + i), N * (2 + i))), cor: Array.from({ length: p.n }, (_, i) => a.subarray(N * (1 + p.s + i), N * (2 + p.s + i))) });
    return P;
  }
  const abrir = (key) => {
    if (!guardados.has(key)) { const p = bajar(key); p.catch(() => guardados.delete(key)); guardados.set(key, p); }
    return guardados.get(key);
  };

  // Trazo de un cuadro (se arma la primera vez que se ve).
  function trazo(P, c) {
    if (c.trazo) return c.trazo;
    const [nc, np, o] = c.q, cab = new Uint16Array(P.b, P.o + o, nc), pts = new Int16Array(P.b, P.o + o + nc * 2 + (nc % 2) * 2, np * 2), T = new Path2D(), u = 1 / P.u;
    let i = 0, k = 0;
    while (i < nc) {
      const anillos = cab[i++];
      for (let r = 0; r < anillos; r++) {
        let x = pts[k++], y = pts[k++];
        T.moveTo(x * u, y * u);
        for (let n = cab[i + r]; n > 1; n--) { x += pts[k++]; y += pts[k++]; T.lineTo(x * u, y * u); }
        T.closePath();
      }
      i += anillos;
    }
    return (c.trazo = T);
  }

  // Piso de un punto del juego: número de piso (1 = planta principal, 0 = al aire libre). Misma regla que la vista 3D.
  function pisoCrudo(P, p) {
    if (!p || p[1] == null) return 0;
    const D = P.pisos, c = Math.floor((-p[0] - P.marco[0]) / 2), f = Math.floor((p[2] - P.marco[1]) / 2);
    if (c < 0 || f < 0 || c >= D.w || f >= D.h) return 0;
    const alto = (a, k) => (a[k] === 65535 ? null : D.y0 + a[k] / 20), k = f * D.w + c;
    if (p[1] < alto(D.calle, k) - 1.2) for (let r = 0; r <= 3; r++) {
      let mejor = 0, dif = 9;
      D.sot.forEach((H, s) => {
        for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
          if (c + i < 0 || c + i >= D.w || f + j < 0 || f + j >= D.h) continue;
          const h = alto(H, (f + j) * D.w + c + i);
          if (h == null) continue;
          const d = Math.abs(h - p[1]);
          if (h > p[1] - 2.6 && h < p[1] + 1 && d < dif - 0.1) { mejor = -1 - s; dif = d; }
        }
      });
      if (mejor) return mejor;
    }
    for (let n = 1; n <= D.n; n++) { const h = alto(D.cor[n - 1], k); if (h != null && h > p[1] + 0.1) return n; }
    return 0;
  }
  // Una salida en una loma o una zona alta no es «Piso 3»: si no hay edificio ni losa cerca, está al aire libre.
  // n: piso calculado; crudo: la función que lo calcula (la del plano o la del 3D).
  const fondo = new WeakMap(), lapiz = document.createElement('canvas').getContext('2d'), vistos = new WeakMap();
  function cerca(P, capas, x, z, r) {
    lapiz.lineWidth = 2 * r;
    return capas.some((k) => (P.capas[k] || []).some((c) => {
      const b = c.caja;
      if (b && (x < b[0] - r || z < b[1] - r || x > b[2] + r || z > b[3] + r)) return false;
      const T = trazo(P, c);
      return lapiz.isPointInPath(T, x, z, 'evenodd') || lapiz.isPointInStroke(T, x, z);
    }));
  }
  function corregir(P, p, crudo) {
    let n = crudo(p);
    if (!(n > 1) || !P) return n;
    const b = fondo.get(p);
    if (b != null) { const m = crudo([p[0], b + 1.5, p[2]]); if (m >= 0 && m < n) n = m; }
    if (!(n > 1)) return n;
    let V = vistos.get(P);
    if (!V) vistos.set(P, (V = new Map()));
    const k = p[0] + ',' + p[2] + ',' + n;
    if (!V.has(k)) { const x = -p[0] - P.marco[0], z = p[2] - P.marco[1]; V.set(k, cerca(P, ['edificio', 'dentro', 'p1.losa'], x, z, 3) || cerca(P, [`p${n}.losa`, `p${n}.escal`], x, z, 6)); }
    return V.get(k) ? n : 0;
  }
  const pisoDe = (P, p) => corregir(P, p, (q) => pisoCrudo(P, q));
  // Altura del piso elegido en un punto (para marcar a mano), o null.
  function alturaDe(P, x, z, n) {
    const D = P.pisos, c = Math.floor((-x - P.marco[0]) / 2), f = Math.floor((z - P.marco[1]) / 2);
    if (c < 0 || f < 0 || c >= D.w || f >= D.h) return null;
    const a = n < 0 ? D.sot[-1 - n] : D.cor[n - 1], v = a && a[f * D.w + c];
    return !a || v === 65535 ? null : D.y0 + v / 20 + (n < 0 ? 0.5 : -1.5);
  }

  // Colores y orden de cada capa. b: borde [color, ancho en metros, mínimo en píxeles] · min / max: entre cuántos píxeles por metro se ve.
  // El terreno va apagado y parejo; lo construido (calles, patios, muros, edificios) va claro y con borde, para que se lea primero.
  const SUELO = [
    ['anda', { f: '#3a4047' }], ['roca', { f: '#66625a' }],
    ['camina', { b: ['#101316', 1.2, 4] }], ['camina', { f: '#5a7340' }], ['tierra', { f: '#8f7850' }], ['asfalto', { f: '#85888d' }], ['LUZ'], ['curvas', { b: ['rgba(245,240,205,.2)', 0.12, 0.8], min: 1 }],
    ['agua', { f: '#24617f', b: ['#5fb0d0', 0.3, 1] }],
    ['arbol', { f: 'rgba(44,84,28,.5)' }],
    ['via', { f: '#8a6238' }], ['calle', { f: '#94979d', b: ['#55564f', 0.2, 0.8] }], ['puente', { f: '#a8936a', b: ['#4a3f2a', 0.2, 0.8] }],
    ['pav', { f: '#b9b6ae', b: ['#55564f', 0.2, 0.8] }], ['PAV'], ['linea', { f: '#f4f1e8' }],
    ['caida', { f: '#2b2d2f' }],
    ['cosa', { f: '#8b8168', b: ['#4a4436', 0.08, 0.4], min: 2.2 }],
    ['conten', { f: '#c8733a', b: ['#2f1c10', 0.12, 0.7] }], ['vehiculo', { f: '#6d9cc0', b: ['#1f2a33', 0.1, 0.6], min: 1.2 }],
    ['escalera', { f: '#f5c02e', b: ['#3a2c00', 0.3, 1.6] }], ['peldano', { f: '#6b5200', min: 3 }],
    ['reja', { b: ['#3a3222', 0.12, 1.2], f: '#3a3222' }], ['tapia', { b: ['#15181b', 0.3, 1.8], f: '#15181b' }],
    ['SOMBRA'], ['edificio', { f: '#56687f', b: ['#0d1013', 0.5, 2] }], ['dentro', { f: '#eadfc4' }],
  ];
  const PLANTA = [
    ['losa', { f: '#eadfc4', b: ['#0d1013', 0.4, 1.6] }], ['escal', { f: 'rgba(238,186,40,.9)', b: ['#8a6a10', 0.08, 0.5] }],
    ['mueble', { f: 'rgba(120,106,80,.45)', min: 4 }], ['ventana', { f: '#2f97d4', b: ['#2f97d4', 0.1, 0.6], min: 2 }],
    ['muro', { f: '#15181c', b: ['#15181c', 0.08, 0.4] }], ['puerta', { f: '#e0761a', b: ['#e0761a', 0.14, 0.8], min: 2 }],
  ];
  const tono = (c) => { const g = (c[0] + c[1] + c[2]) / 3; return `rgb(${c.map((v) => Math.round(Math.min(235, 20 + (g + (v - g) * 1.35) * 1.15))).join()})`; };

  function pintar(x, P, capa, est, esc, v) {
    const L = P.capas[capa];
    if (!L || (est.min && esc < est.min)) return;
    for (const c of L) {
      const b = c.caja;
      if (b[2] < v[0] || b[0] > v[2] || b[3] < v[1] || b[1] > v[3]) continue;
      const T = trazo(P, c);
      if (est.f) { x.fillStyle = est.f; x.fill(T, 'evenodd'); }
      if (est.b) { x.strokeStyle = est.b[0]; x.lineWidth = Math.max(est.b[1], est.b[2] / esc); x.stroke(T); }
    }
  }
  // Dibuja el plano en un lienzo ya puesto en metros. v: zona visible [x0, z0, x1, z1] medida desde la esquina del marco; esc: píxeles por metro.
  function dibujar(x, P, n, v, esc) {
    const [, , w, h] = P.marco;
    x.lineJoin = 'round';
    x.fillStyle = P.verde ? '#4a463f' : '#2a2e33'; x.fillRect(v[0], v[1], v[2] - v[0], v[3] - v[1]);
    for (const [capa, est] of SUELO) {
      if (capa === 'LUZ') { if (P.luz) { x.globalCompositeOperation = 'soft-light'; x.drawImage(P.luz, 0, 0, w, h); x.globalCompositeOperation = 'source-over'; } }
      else if (capa === 'PAV') { for (const k in P.color) if (P.color[k]) pintar(x, P, k, { f: tono(P.color[k]) }, esc, v); }
      else if (capa === 'SOMBRA') { x.save(); x.translate(1.1, 1.1); pintar(x, P, 'edificio', { f: 'rgba(0,0,0,.4)' }, esc, v); x.restore(); }
      else pintar(x, P, capa, est, esc, v);
    }
    if (n === 1) for (const [capa, est] of PLANTA) pintar(x, P, 'p1.' + capa, est, esc, v);
    if (n !== 1) {
      x.fillStyle = n < 0 ? 'rgba(9,11,14,.78)' : 'rgba(9,11,14,.6)'; x.fillRect(v[0], v[1], v[2] - v[0], v[3] - v[1]);
      pintar(x, P, 'edificio', { b: ['rgba(150,160,172,.45)', 0.15, 0.8] }, esc, v);
      for (const [capa, est] of PLANTA) pintar(x, P, (n < 0 ? 's' + -n : 'p' + n) + '.' + capa, est, esc, v);
    }
    // Fuera de la zona de juego, más oscuro.
    const A = P.capas.area;
    if (A) { const T = new Path2D(); T.rect(-9999, -9999, 29999, 29999); for (const c of A) T.addPath(trazo(P, c)); x.fillStyle = 'rgba(8,10,12,.62)'; x.fill(T, 'evenodd'); }
  }

  // Capa de Leaflet: cuadros dibujados al momento. Al cambiar de piso se repintan en su lugar, sin parpadeo.
  function capa(P, opciones) {
    let piso = 1;
    const pinta = (m, t, co, lado) => {
      const q = t.width / lado, pr = (gx, gz) => m.project(L.latLng(gz, gx), co.z), o = pr(-P.marco[0], P.marco[1]), a = pr(-P.marco[0] - 100, P.marco[1]), b = pr(-P.marco[0], P.marco[1] + 100);
      const A = (a.x - o.x) / 100, B = (a.y - o.y) / 100, C = (b.x - o.x) / 100, D = (b.y - o.y) / 100, ex = o.x - co.x * lado, ey = o.y - co.y * lado, det = A * D - B * C;
      const es = [[0, 0], [lado, 0], [0, lado], [lado, lado]].map(([px, py]) => [((px - ex) * D - (py - ey) * C) / det, ((py - ey) * A - (px - ex) * B) / det]), xs = es.map((e) => e[0]), zs = es.map((e) => e[1]);
      const x = t.getContext('2d');
      x.setTransform(A * q, B * q, C * q, D * q, ex * q, ey * q);
      dibujar(x, P, piso, [Math.min(...xs) - 1, Math.min(...zs) - 1, Math.max(...xs) + 1, Math.max(...zs) + 1], Math.hypot(A, B));
    };
    const Capa = L.GridLayer.extend({
      createTile(co) {
        const t = document.createElement('canvas'), lado = this.getTileSize().x;
        t.width = t.height = lado * Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
        pinta(this._map, t, co, lado);
        return t;
      },
      piso: () => piso,
      poner(n) {
        if (piso === n) return;
        piso = n;
        if (this._map) for (const { el, coords } of Object.values(this._tiles)) pinta(this._map, el, coords, this.getTileSize().x);
      },
    });
    return new Capa(Object.assign({ tileSize: 512, keepBuffer: 1, className: 'plano' }, opciones));
  }
  // Pisos en que va un nombre de zona según su rango de altura (los datos usan ±10000 como «sin límite»).
  // null: sin rango útil, se ve en todos.
  function pisosDeNombre(lb, floorFor) {
    if (lb.bottom == null || lb.top == null || (lb.bottom <= -100 && lb.top >= 500)) return null;
    const abajo = lb.bottom <= -100, de = abajo ? lb.top - 3 : Math.min(lb.bottom + 1.2, (lb.bottom + lb.top) / 2), hasta = lb.top >= 500 ? lb.bottom + 25 : lb.top, s = new Set();
    for (let y = de; y < hasta || !s.size; y += 1) {   // un rango sin alto (28 a 28) también tiene su piso
      const f = floorFor([lb.position[0], y, lb.position[1]]);
      if (!f && !abajo && s.size && !s.has('')) break; // ya pasó el techo del edificio
      s.add(f);
    }
    if (abajo && s.size > 1) s.delete(''); // más abajo que el último sótano, el mapa responde «planta principal»
    return s;
  }

  return { de, abrir, capa, dibujar, pisosDeNombre, pisoDe, corregir, fondo, alturaDe, nombre, numero, quitar: (key) => { delete M[key]; } };
})();
