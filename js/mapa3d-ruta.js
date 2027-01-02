// Obrero de rutas: recibe dónde estás y varios destinos, decide en qué orden conviene visitarlos y
// devuelve el camino de cada tramo. «cubierta» evita los puntos que se ven de lejos (exposición horneada
// con las formas del mapa: muros, autos, arbustos) y las zonas peligrosas; «rapida» busca lo más corto.
// Cada nodo es una celda de 0,5 m a una altura: hay varios por celda donde hay pisos, y las escaleras los unen.
let N = null;
// Escaleras empinadas y subidas por escombros que la grilla corta, revisadas en el mapa 3D: peldaños seguidos [x, y, z].
const ESCALERAS = {
  reserve: [                                           // búnker de la D-2
    [[89.8, -19.9, 120.3], [88.8, -18.7, 120.3], [88.3, -17.6, 121.3], [87.8, -17, 121.8], [87.3, -16, 122.8]],      // túnel derrumbado → puerta del pasillo
    [[88.8, -16, 124.8], [88.8, -16, 125.8], [88.3, -15.9, 126.3]],
    [[76.3, -18.4, 142.8], [77.8, -17.3, 143.3], [78.8, -16.4, 143.8], [79.8, -15.9, 143.8]],  // andén → plataforma del pasillo
    [[72.3, -17.9, 146.8], [71.8, -17.3, 147.3], [71.3, -16.4, 148.3], [70.8, -15.9, 149.3]],  // andén → plataforma del otro lado
    [[71.3, -15.9, 149.8], [71.8, -15.9, 150.3]], [[74.3, -15.8, 152.3], [73.8, -15.9, 153.3]],
    [[70.3, -15.8, 149.3], [69.8, -15.5, 148.8], [68.8, -15.1, 148.3], [68.3, -14.8, 147.8]],  // plataforma → oficinas de arriba
  ],
};
const DR = [-1, 1, 0, 0, -1, -1, 1, 1], DC = [0, 0, -1, 1, -1, 1, -1, 1], PASO = 16;      // 16 × 5 cm: lo que se sube de una celda a otra

onmessage = (e) => {
  const d = e.data;
  if (d.datos) {
    const { w, h, n } = d.datos, g = w * h, o = g + (g % 2), cnt = new Uint8Array(d.datos.caminos, 0, g), ini = new Uint32Array(g + 1), cel = new Uint32Array(n);
    for (let i = 0; i < g; i++) { ini[i + 1] = ini[i] + cnt[i]; for (let k = ini[i]; k < ini[i + 1]; k++) cel[k] = i; }
    N = { ...d.datos, ini, cel, q: new Uint16Array(d.datos.caminos, o, n), hol: new Uint8Array(d.datos.caminos, o + n * 2, n), exp: new Uint8Array(d.datos.exposicion) };
    N.zona = principal();
    return;
  }
  if (d.suelo) { const r = pisar(d); postMessage(r, [r.pos.buffer, r.idx.buffer]); return; }
  const t0 = performance.now();
  try { postMessage({ id: d.id, ...calcular(d), ms: performance.now() - t0 }); } catch (err) { postMessage({ id: d.id, error: String(err.message || err) }); }
};

const X = (k) => N.x0 + ((N.cel[k] % N.w) + 0.5) * N.c, Z = (k) => N.z0 + (((N.cel[k] / N.w) | 0) + 0.5) * N.c, Y = (k) => N.y0 + N.q[k] * N.p;
// La exposición se horneó a nivel de calle: lo que tiene otro piso encima está casi a cubierto.
const expo = (k) => { const c = N.cel[k], e = N.exp[((c / N.w) >> 1) * N.ew + ((c % N.w) >> 1)] / 255; return k + 1 < N.ini[c + 1] ? e * 0.25 : e; };
function nodoEn(r, c, q) {                             // el nodo de esa celda al que se llega desde la altura q
  if (r < 0 || c < 0 || r >= N.h || c >= N.w) return -1;
  const t = r * N.w + c; let m = -1, b = PASO;
  for (let k = N.ini[t]; k < N.ini[t + 1]; k++) { const d = Math.abs(N.q[k] - q); if (d < b) { b = d; m = k; } }
  return m;
}

// Las piezas sueltas del mapa (cuartos tras una puerta cerrada, búnkeres) se unen a su vecina por el hueco más
// angosto, hasta 2,5 m y casi a la misma altura: ese paso cuesta caro y se avisa. Lo que aun así queda aparte
// (una isla) sigue siendo su propia zona.
function principal() {
  const z = new Int32Array(N.n), pila = new Int32Array(N.n), tam = [0];
  for (let s = 0; s < N.n; s++) {
    if (z[s]) continue;
    const id = tam.length; let t = 0, p = 0; z[s] = id; pila[p++] = s;
    while (p) {
      const k = pila[--p], r = (N.cel[k] / N.w) | 0, c = N.cel[k] % N.w; t++;
      for (let d = 0; d < 4; d++) { const j = nodoEn(r + DR[d], c + DC[d], N.q[k]); if (j >= 0 && !z[j]) { z[j] = id; pila[p++] = j; } }
    }
    tam.push(t);
  }
  let mayor = 1; for (let i = 2; i < tam.length; i++) if (tam[i] > tam[mayor]) mayor = i;
  const par = new Map();
  for (let k = 0; k < N.n; k++) {
    const a = z[k]; if (a === mayor || N.hol[k] || tam[a] < 12) continue;
    const r = (N.cel[k] / N.w) | 0, c = N.cel[k] % N.w;
    for (let dr = -5; dr <= 5; dr++) for (let dc = -5; dc <= 5; dc++) {
      const h = dr * dr + dc * dc, rr = r + dr, cc = c + dc; if (h > 25 || rr < 0 || cc < 0 || rr >= N.h || cc >= N.w) continue;
      const t = rr * N.w + cc;
      for (let j = N.ini[t]; j < N.ini[t + 1]; j++) {
        const b = z[j], dq = Math.abs(N.q[j] - N.q[k]); if (b === a || tam[b] < 12 || dq > 24) continue;
        const key = a < b ? a * 1e6 + b : b * 1e6 + a, v = h + dq * dq / 16, m = par.get(key); if (!m || v < m[0]) par.set(key, [v, k, j]);
      }
    }
  }
  const jefe = tam.map((_, i) => i), raiz = (i) => { while (jefe[i] !== i) i = jefe[i] = jefe[jefe[i]]; return i; };
  N.puente = new Map();
  for (const [, k, j] of [...par.values()].sort((a, b) => a[0] - b[0])) {
    jefe[raiz(z[k])] = raiz(z[j]);
    for (const [a, b] of [[k, j], [j, k]]) { if (!N.puente.has(a)) N.puente.set(a, []); N.puente.get(a).push(b); }
  }
  N.escala = new Map();
  for (const E of ESCALERAS[N.mapa] || []) for (let i = 1; i < E.length; i++) {
    const a = peldano(E[i - 1]), b = peldano(E[i]); if (a < 0 || b < 0 || a === b) continue;
    jefe[raiz(z[a])] = raiz(z[b]);
    for (const [p, q] of [[a, b], [b, a]]) { if (!N.escala.has(p)) N.escala.set(p, []); N.escala.get(p).push(q); }
  }
  const suma = new Map(); for (let i = 1; i < tam.length; i++) suma.set(raiz(i), (suma.get(raiz(i)) || 0) + tam[i]);
  N.grande = raiz(mayor);
  const b = new Int32Array(N.n); for (let k = 0; k < N.n; k++) { const q = raiz(z[k]); b[k] = suma.get(q) > 1500 || q === N.grande ? q : 0; }
  return b;
}

// El nodo que está en un peldaño (a menos de 1 m).
function peldano([x, y, z]) {
  const c0 = Math.floor((x - N.x0) / N.c), r0 = Math.floor((z - N.z0) / N.c); let m = -1, b = 1;
  for (let r = r0 - 2; r <= r0 + 2; r++) for (let c = c0 - 2; c <= c0 + 2; c++) { if (r < 0 || c < 0 || r >= N.h || c >= N.w) continue; const t = r * N.w + c; for (let k = N.ini[t]; k < N.ini[t + 1]; k++) { const d = Math.hypot(X(k) - x, Y(k) - y, Z(k) - z); if (d < b) { b = d; m = k; } } }
  return m;
}

// Piso de un sótano, hecho con la misma grilla de 0,5 m de los caminos: sigue los muros y tapa los huecos chicos.
function pisar({ suelo, hondo, w, h }) {
  const L = Math.round(2 / N.c); let y = new Float32Array(N.w * N.h).fill(NaN), hay = [];
  for (let k = 0; k < N.n; k++) {
    const t = N.cel[k], c = Math.floor((t % N.w) / L), f = Math.floor(((t / N.w) | 0) / L), v = Y(k); if (c >= w || f >= h) continue;
    for (const q of [f * w + c, f * w + c - 1, f * w + c + 1, (f - 1) * w + c, (f + 1) * w + c]) if (Math.abs(hondo[q] - v) < 1.4) { if (Number.isNaN(y[t])) hay.push(t); if (!(y[t] > v)) y[t] = v; break; }
  }
  // Se ensancha 1,5 m y se devuelve 1 m: queda medio metro bajo los muros y los hoyos interiores tapados.
  const LADO = [1, -1, N.w, -N.w], puesto = []; let orilla = hay;
  for (let r = 0; r < 3; r++) { const sig = [], alt = []; for (const t of orilla) for (const d of LADO) { const q = t + d; if (q < 0 || q >= y.length || !Number.isNaN(y[q])) continue; let s = 0, m = 0; for (const e of LADO) { const v = y[q + e]; if (v === v) { s += v; m++; } } sig.push(q); alt.push(s / m); } sig.forEach((q, i) => { y[q] = alt[i]; }); orilla = sig; puesto.push(...sig); }
  for (let r = 0; r < 2; r++) { const fuera = puesto.filter((t) => y[t] === y[t] && LADO.some((d) => !(y[t + d] === y[t + d]))); for (const t of fuera) y[t] = NaN; }
  // Tramos planos por fila en una sola pieza.
  const pos = [], idx = [], esq = (r, c) => { let s = 0, m = 0; for (const t of [(r - 1) * N.w + c - 1, (r - 1) * N.w + c, r * N.w + c - 1, r * N.w + c]) if (y[t] === y[t]) { s += y[t]; m++; } return s / m; };
  for (let r = 1; r < N.h - 1; r++) for (let c = 1; c < N.w - 1; c++) {
    if (y[r * N.w + c] !== y[r * N.w + c]) continue;
    const c0 = c, a = esq(r, c), b = esq(r + 1, c); let p = esq(r, c + 1), q = esq(r + 1, c + 1);
    if (Math.abs(a - p) < 0.03 && Math.abs(b - q) < 0.03) while (c + 1 < N.w - 1 && y[r * N.w + c + 1] === y[r * N.w + c + 1]) { const p2 = esq(r, c + 2), q2 = esq(r + 1, c + 2); if (Math.abs(p2 - a) > 0.03 || Math.abs(q2 - b) > 0.03) break; p = p2; q = q2; c++; }
    const i = pos.length / 3, x0 = N.x0 + c0 * N.c, x1 = N.x0 + (c + 1) * N.c, z0 = N.z0 + r * N.c, z1 = z0 + N.c, e = 0.3;
    pos.push(x0, a - e, z0, x1, p - e, z0, x0, b - e, z1, x1, q - e, z1); idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
  }
  return { suelo, pos: new Float32Array(pos), idx: new Uint32Array(idx) };
}

// Punto caminable más cercano, cuidando el piso: un metro de altura pesa como dos de distancia.
function acercar(p, tope, zona) {
  const c0 = Math.floor((p.x - N.x0) / N.c), r0 = Math.floor((p.z - N.z0) / N.c), qy = (p.y - 0.5 - N.y0) / N.p; let mejor = -1, bd = Infinity;
  for (let R = 0; R < tope / N.c && R * R < bd; R++) for (let dr = -R; dr <= R; dr++) {
    const r = r0 + dr; if (r < 0 || r >= N.h) continue;
    for (let dc = -R; dc <= R; dc += Math.abs(dr) === R ? 1 : 2 * R || 1) {
      const c = c0 + dc; if (c < 0 || c >= N.w) continue;
      const t = r * N.w + c;
      for (let k = N.ini[t]; k < N.ini[t + 1]; k++) { if (zona ? N.zona[k] !== zona : !N.zona[k]) continue; const a = (N.q[k] - qy) * N.p * 4, q = dr * dr + dc * dc + a * a + (N.hol[k] ? 0 : 1); if (q < bd) { bd = q; mejor = k; } }
    }
  }
  return mejor;
}

// Costo de pisar cada nodo, en enteros (1 paso recto por terreno limpio = 10).
function costos(modo, peligros) {
  const cubierta = modo === 'cubierta', K = new Uint8Array(N.n), pel = new Float32Array(N.ew * N.eh);
  if (cubierta) for (const p of peligros || []) {
    const c0 = p.x - N.x0, r0 = p.z - N.z0, R = p.r;
    for (let r = Math.max(0, Math.floor(r0 - R)); r < Math.min(N.eh, r0 + R); r++) for (let c = Math.max(0, Math.floor(c0 - R)); c < Math.min(N.ew, c0 + R); c++) {
      const q = 1 - Math.hypot(r - r0, c - c0) / R;
      if (q > 0) { const i = r * N.ew + c; pel[i] = Math.max(pel[i], (0.6 + 0.4 * q) * p.peso); }
    }
  }
  for (let k = 0; k < N.n; k++) {
    let v = 1 + (N.hol[k] === 0 ? 0.8 : N.hol[k] === 1 ? 0.25 : 0);
    if (cubierta) v += 4 * Math.min(1, expo(k) / 0.35) + pel[((N.cel[k] / N.w) >> 1) * N.ew + ((N.cel[k] % N.w) >> 1)];
    K[k] = Math.min(250, Math.round(v * 10));
  }
  return K;
}

// Dijkstra con cubetas desde un punto; corta cuando ya llegó a todos los destinos.
function desde(s, metas, K) {
  const G = new Int32Array(N.n).fill(2147483647), de = new Int32Array(N.n).fill(-1), listo = new Uint8Array(N.n);
  const NB = 512, cub = Array.from({ length: NB }, () => []), falta = new Set(metas), lado = [0, 0, 0, 0];
  falta.delete(s);
  G[s] = 0; cub[0].push(s);
  let vivos = 1;
  for (let g = 0; vivos > 0 && falta.size; g++) {
    const b = cub[g % NB];
    while (b.length) {
      const k = b.pop(); vivos--;
      if (listo[k] || G[k] !== g) continue;
      listo[k] = 1;
      if (falta.delete(k) && !falta.size) break;
      const r = (N.cel[k] / N.w) | 0, c = N.cel[k] % N.w, q = N.q[k];
      for (let d = 0; d < 8; d++) {
        if (d >= 4 && (lado[DR[d] < 0 ? 0 : 1] < 0 || lado[DC[d] < 0 ? 2 : 3] < 0)) continue;      // en diagonal no se cortan esquinas
        const n = nodoEn(r + DR[d], c + DC[d], q);
        if (d < 4) lado[d] = n;
        if (n < 0 || listo[n]) continue;
        const ng = g + (d >= 4 ? (K[n] * 1.4142 + 0.5) | 0 : K[n]);
        if (ng < G[n]) { G[n] = ng; de[n] = k; cub[ng % NB].push(n); vivos++; }
      }
      if (N.puente.has(k)) for (const n of N.puente.get(k)) if (!listo[n] && g + 400 < G[n]) { G[n] = g + 400; de[n] = k; cub[(g + 400) % NB].push(n); vivos++; }
      if (N.escala.has(k)) for (const n of N.escala.get(k)) if (!listo[n] && g + 40 < G[n]) { G[n] = g + 40; de[n] = k; cub[(g + 40) % NB].push(n); vivos++; }
    }
  }
  return { G, de };
}

// Nodos que pisa la línea recta entre dos puntos, o nada si no es terreno limpio.
function recta(a, b) {
  let r0 = (N.cel[a] / N.w) | 0, c0 = N.cel[a] % N.w, k = a; const r1 = (N.cel[b] / N.w) | 0, c1 = N.cel[b] % N.w, dr = Math.abs(r1 - r0), dc = Math.abs(c1 - c0), sr = r0 < r1 ? 1 : -1, sc = c0 < c1 ? 1 : -1, L = [a];
  let e = dc - dr;
  while (r0 !== r1 || c0 !== c1) {
    const e2 = 2 * e;
    if (e2 > -dr) { e -= dr; c0 += sc; }
    if (e2 < dc) { e += dc; r0 += sr; }
    k = nodoEn(r0, c0, N.q[k]);
    if (k < 0 || (N.hol[k] < 1 && k !== b)) return null;
    L.push(k);
  }
  return k === b ? L : null;
}
// Quita el zigzag de la grilla: tramos rectos, cada uno con los nodos que pisa.
function alisar(p, tope) {
  const out = [];
  for (let i = 0; i < p.length - 1;) {
    let j = Math.min(p.length - 1, i + tope), L = null;
    for (; j > i + 1 && !(L = recta(p[i], p[j])); j--);
    out.push(L || [p[i], p[j]]); i = j;
  }
  return out;
}

// Al moverte cambia solo tu punto: lo ya calculado entre paradas se guarda mientras las paradas y el modo sean los mismos.
let guardado = { llave: '', K: null, filas: new Map() };

function calcular({ inicio, destinos, salida, modo, peligros }) {
  const pts = [inicio, ...destinos, ...(salida ? [salida] : [])], celdas = [acercar(inicio, 100)];
  if (celdas[0] < 0) throw new Error('Tu posición queda fuera del área caminable.');
  for (let i = 1; i < pts.length; i++) celdas.push(acercar(pts[i], salida && i === pts.length - 1 ? 300 : 100, N.zona[celdas[0]]));
  const fuera = [], uso = [0];
  for (let i = 1; i < pts.length; i++) if (celdas[i] < 0) fuera.push(i - 1); else uso.push(i);
  const m = uso.length, D = [], A = [];
  const metas = uso.map((i) => celdas[i]), iSal = salida && celdas[pts.length - 1] >= 0 ? m - 1 : -1;
  const clase = modo + JSON.stringify(peligros || []) + '|', llave = clase + metas.slice(1).join();
  if (guardado.llave !== llave) guardado = { llave, K: guardado.llave.startsWith(clase) ? guardado.K : costos(modo, peligros), filas: new Map() };
  const K = guardado.K, hacia = metas.slice(1);
  // El mismo árbol sirve para todos los destinos que salen de ese punto; se guarda solo el camino.
  for (let i = 0; i < m; i++) {
    if (i === iSal) { D.push(new Array(m).fill(Infinity)); A.push([]); continue; }
    const ya = i && guardado.filas.get(metas[i]);
    if (ya) { D.push(ya.d); A.push(ya.a); continue; }
    const { G, de } = desde(metas[i], hacia, K);
    D.push(metas.map((g) => (G[g] === 2147483647 ? Infinity : G[g])));
    A.push(metas.map((g, j) => { if (j === i || G[g] === 2147483647) return null; const p = []; for (let k = g; k >= 0; k = de[k]) p.push(k); return p.reverse(); }));
    if (i) guardado.filas.set(metas[i], { d: D[i], a: A[i] });
  }
  // Un destino al que no se puede llegar caminando se avisa y se deja fuera del orden.
  const ok = [];
  for (let j = 1; j < m; j++) { if (j === iSal) continue; if (D[0][j] < Infinity) ok.push(j); else fuera.push(uso[j] - 1); }
  const orden = mejorOrden(D, ok, iSal >= 0 && D[0][iSal] < Infinity ? iSal : -1);
  const tramos = [];
  let a = 0;
  for (const b of orden) {
    const cam = A[a][b] || [metas[a]], xyz = [X(cam[0]), Y(cam[0]), Z(cam[0]), expo(cam[0])];
    let largo = 0, visto = 0;
    for (const L of alisar(cam, modo === 'cubierta' ? 14 : 80)) {
      const f = L.length - 1, x0 = X(L[0]), z0 = Z(L[0]), x1 = X(L[f]), z1 = Z(L[f]), q = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(q / 1.5));
      largo += q;
      for (let i = 1; i <= n; i++) { const k = L[Math.round(f * i / n)], ex = expo(k); if (ex > 0.25) visto += q / n; xyz.push(x0 + (x1 - x0) * i / n, Y(k), z0 + (z1 - z0) * i / n, ex); }
    }
    const p = pts[uso[b]], g = metas[b];
    let puertas = 0; for (let i = 1; i < cam.length; i++) { const L = N.puente.get(cam[i - 1]); if (L && L.includes(cam[i])) puertas++; }
    tramos.push({ puertas, a: uso[b] - 1, salida: b === iSal, largo, visto, falta: Math.hypot(p.x - X(g), p.z - Z(g)), sube: p.y - 0.5 - Y(g), xyz: new Float32Array(xyz) });
    a = b;
  }
  return { tramos, fuera, sinSalida: !!salida && (iSal < 0 || !tramos.some((t) => t.salida)), largo: tramos.reduce((s, t) => s + t.largo, 0), visto: tramos.reduce((s, t) => s + t.visto, 0) };
}

// Orden con menor costo total, probando todas las combinaciones (programación dinámica; hasta 12 destinos).
function mejorOrden(D, ok, fin) {
  const n = ok.length;
  if (!n) return fin >= 0 ? [fin] : [];
  if (n > 12) throw new Error('Son muchos destinos: deja 12 o menos.');
  const T = 1 << n, C = new Float64Array(T * n).fill(Infinity), P = new Int8Array(T * n).fill(-1);
  for (let i = 0; i < n; i++) C[(1 << i) * n + i] = D[0][ok[i]];
  for (let s = 1; s < T; s++) for (let i = 0; i < n; i++) {
    const v = C[s * n + i];
    if (v === Infinity) continue;
    for (let j = 0; j < n; j++) { if (s & (1 << j)) continue; const q = (s | (1 << j)) * n + j, w = v + D[ok[i]][ok[j]]; if (w < C[q]) { C[q] = w; P[q] = i; } }
  }
  let mejor = -1, mv = Infinity;
  for (let i = 0; i < n; i++) { const v = C[(T - 1) * n + i] + (fin >= 0 ? D[ok[i]][fin] : 0); if (v < mv) { mv = v; mejor = i; } }
  if (mejor < 0) throw new Error('No encontré un camino que una todos los destinos.');
  const out = [];
  for (let s = T - 1, i = mejor; i >= 0;) { out.push(ok[i]); const p = P[s * n + i]; s &= ~(1 << i); i = p; }
  out.reverse();
  if (fin >= 0) out.push(fin);
  return out;
}
