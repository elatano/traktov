// Obrero del mapa 3D: arma un sector (une sus objetos en una sola malla) fuera del hilo de la página,
// para que moverse no se trabe. Lo usa js/mapa3d-motor.js.
let B = null;
const topes = new Map();                              // sótano → hasta qué altura se dibuja cada celda de 2 m

onmessage = (e) => {
  const d = e.data;
  if (d.datos) { preparar(d.datos); return; }
  if (d.tope) { topes.set(d.piso, d); return; }
  const [nivel, piso] = d.nivel.split('@'), r = armar(d.sector, nivel, piso && topes.get(Number(piso)));
  postMessage({ id: d.id, sector: d.sector, nivel: d.nivel, ...r }, [r.pos.buffer, r.col.buffer, r.idx.buffer]);
};

function preparar(d) {
  const n = d.nobj;
  B = {
    libros: d.libros, area: d.area, x0: d.x0, z0: d.z0, w: d.w, h: d.h, minimo: d.minimo,
    ids: new Uint32Array(d.objetos, 0, n), tam: new Float32Array(d.objetos, n * 4, n), m: new Float32Array(d.objetos, n * 8, n * 12), gr: new Uint8Array(d.objetos, n * 56, n),
    sectores: new Map(d.sectores.map(([k, a, c]) => [k, [a, c]])),
  };
}

// ¿Queda algo del triángulo bajo el corte? Se mira su punto más bajo contra las celdas que toca.
function asoma(T, pos, A, C, D) {
  const y = Math.min(pos[A + 1], pos[C + 1], pos[D + 1]), c = (v) => Math.floor((v - B.x0) / 2), f = (v) => Math.floor((v - B.z0) / 2);
  const c1 = Math.min(T.w - 1, c(Math.max(pos[A], pos[C], pos[D]))), f1 = Math.min(T.h - 1, f(Math.max(pos[A + 2], pos[C + 2], pos[D + 2])));
  for (let j = Math.max(0, f(Math.min(pos[A + 2], pos[C + 2], pos[D + 2]))); j <= f1; j++) for (let i = Math.max(0, c(Math.min(pos[A], pos[C], pos[D]))); i <= c1; i++) if (y <= T.tope[j * T.w + i]) return true;
  return false;
}

function armar(sector, nivel, T) {
  const [ini, cuantos] = B.sectores.get(sector) || [0, 0];
  const { meta, buf } = B.libros[nivel];
  const min = B.minimo[nivel] || 0;
  let nv = 0, ni = 0;
  for (let k = ini; k < ini + cuantos; k++) if (B.tam[k] >= min) { const g = meta[B.ids[k]]; nv += g[6]; ni += g[7]; }
  let pos = new Float32Array(nv * 3), col = new Uint8Array(nv * 4); const idx = new Uint32Array(ni);
  const dentro = (x, z) => { const c = Math.floor(x - B.x0), r = Math.floor(z - B.z0); return c >= 0 && r >= 0 && c < B.w && r < B.h && B.area[r * B.w + c] > 127; };
  let v = 0, q = 0;
  const fin = [0, 0, 0];                              // hasta dónde llega cada grupo en los índices
  for (let k = ini; k < ini + cuantos; k++) {
    if (B.tam[k] < min) continue;
    const g = meta[B.ids[k]], n = g[6], t = g[7], o = g[8], M = B.m, a = k * 12;
    const P = new Uint16Array(buf, o, n * 3), oc = o + ((n * 6 + 3) & ~3), oi = oc + n * 4;
    const I = n < 65536 ? new Uint16Array(buf, oi, t) : new Uint32Array(buf, oi, t);
    const sx = g[3] / 65535, sy = g[4] / 65535, sz = g[5] / 65535;
    for (let i = 0; i < n; i++) {
      const x = g[0] + P[i * 3] * sx, y = g[1] + P[i * 3 + 1] * sy, z = g[2] + P[i * 3 + 2] * sz, j = (v + i) * 3;
      pos[j] = x * M[a] + y * M[a + 1] + z * M[a + 2] + M[a + 9];
      pos[j + 1] = x * M[a + 3] + y * M[a + 4] + z * M[a + 5] + M[a + 10];
      pos[j + 2] = x * M[a + 6] + y * M[a + 7] + z * M[a + 8] + M[a + 11];
    }
    col.set(new Uint8Array(buf, oc, n * 4), v * 4);
    for (let i = 0; i < t; i += 3) {
      const A = v + I[i], C = v + I[i + 1], D = v + I[i + 2];
      if (!dentro((pos[A * 3] + pos[C * 3] + pos[D * 3]) / 3, (pos[A * 3 + 2] + pos[C * 3 + 2] + pos[D * 3 + 2]) / 3)) continue;
      if (T && !asoma(T, pos, A * 3, C * 3, D * 3)) continue;
      idx[q++] = A; idx[q++] = C; idx[q++] = D;
    }
    v += n;
    for (let h = B.gr[k]; h < 3; h++) fin[h] = q;
  }
  fin[1] = Math.max(fin[0], fin[1]); fin[2] = q;
  if (T) {                                             // bajo tierra queda muy poco: se guardan solo los puntos que se usan
    const nuevo = new Int32Array(nv).fill(-1), p2 = [], c2 = []; let m = 0;
    for (let i = 0; i < q; i++) { const o = idx[i]; if (nuevo[o] < 0) { nuevo[o] = m++; p2.push(pos[o * 3], pos[o * 3 + 1], pos[o * 3 + 2]); c2.push(col[o * 4], col[o * 4 + 1], col[o * 4 + 2], col[o * 4 + 3]); } idx[i] = nuevo[o]; }
    pos = new Float32Array(p2); col = new Uint8Array(c2); nv = m;
  }
  // 16 bits por coordenada dentro de la caja del sector: precisión de milímetros y la mitad de memoria.
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], q16 = new Uint16Array(nv * 4);
  for (let i = 0; i < nv * 3; i++) { const e = i % 3, x = pos[i]; if (x < lo[e]) lo[e] = x; if (x > hi[e]) hi[e] = x; }
  const sc = lo.map((l, e) => Math.max(0.001, hi[e] - l));
  for (let i = 0; i < nv; i++) for (let e = 0; e < 3; e++) q16[i * 4 + e] = Math.round((pos[i * 3 + e] - lo[e]) / sc[e] * 65535);
  return { pos: q16, col, idx: nv < 65536 ? new Uint16Array(idx.subarray(0, q)) : idx.slice(0, q), lo, sc, fin };
}
