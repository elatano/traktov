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
  customs: [
    [[-172.8, 5.7, 160.3], [-171.8, 5.5, 160.8]], [[-170.8, 5, 160.8], [-170.8, 4, 159.3]],    // dormitorios de 3 pisos: escalera al último piso
    [[-582.8, 3, 9.8], [-583.3, 3, 10.3]], [[-584.3, 2.7, 9.8], [-584.8, 2.1, 9.3], [-585.3, 1.5, 8.8], [-585.8, 0.9, 8.3]],   // caseta del este
    [[-197.3, 1.8, 11.8], [-197.3, 1.1, 10.8]],                                                // barraca de los camioneros
  ],
  shoreline: [                                         // torre del muelle
    [[458.3, -48.8, 565.8], [457.8, -48.8, 566.3]], [[457.8, -48.9, 566.8], [458.3, -49.2, 567.3]], [[458.3, -49.2, 567.3], [458.8, -49.8, 567.8]],
    [[459.8, -50.3, 568.3], [460.3, -50.7, 567.8]], [[460.3, -50.7, 567.8], [460.8, -51.3, 567.3]], [[460.8, -51.5, 566.8], [460.3, -51.6, 566.3]],
    [[458.8, -51.6, 566.3], [457.8, -51.6, 566.3]], [[457.8, -51.8, 566.8], [458.3, -52.2, 567.3]], [[458.3, -52.2, 567.3], [458.8, -52.8, 568.3]],
    [[459.8, -53.2, 568.3], [460.3, -53.6, 567.8]], [[460.3, -53.6, 567.8], [460.8, -54.1, 567.3]], [[460.8, -54.3, 566.8], [460.3, -54.4, 566.3]],
    [[458.8, -54.4, 566.3], [457.8, -54.4, 566.3]], [[457.8, -54.6, 566.8], [458.3, -55, 567.3]], [[458.3, -55, 567.3], [458.8, -55.6, 568.3]],
    [[459.8, -56, 568.3], [460.3, -56.4, 567.8]], [[460.3, -56.4, 567.8], [460.8, -56.9, 567.3]], [[460.8, -57.2, 566.8], [460.3, -57.2, 566.3]],
    [[460.3, -57.3, 565.8], [459.8, -57.3, 565.3]], [[459.3, -57.3, 565.3], [458.8, -57.3, 565.8]], [[458.8, -57.3, 565.8], [457.8, -57.3, 566.3]],
    [[457.8, -57.4, 566.8], [458.3, -57.6, 567.3]], [[458.3, -57.6, 567.3], [458.8, -58.2, 567.8]], [[459.8, -58.8, 568.3], [460.3, -59.2, 567.8]],
    [[460.3, -59.2, 567.8], [460.8, -59.7, 567.3]],
  ],
};
// Puertas que la grilla dejó tapadas y que separan un lugar de misión del resto. Se avisan como las demás puertas.
const PUERTAS = {
  terminal: [[[258.2, -60.4, 336.8], [257.8, -60.2, 339.2]]],          // la puerta del muelle del Zubr
  customs: [[[-180.8, 5.9, 149.3], [-179.3, 5.9, 149.3]], [[-176.8, 5.9, 149.8], [-175.3, 5.9, 149.8]], [[-200.3, 3.9, 12.8], [-199.3, 3.7, 11.8]], [[-47.8, 4.5, -59.3], [-46.8, 4.5, -59.3]]],
  shoreline: [[[317.3, 2.1, -74.8], [317.3, 2.1, -73.3]], [[313.8, 2.1, -73.3], [313.8, 2.1, -74.8]], [[313.8, 2.1, -74.8], [313.3, 2.3, -75.3]], [[313.3, 2.3, -75.3], [312.8, 2.1, -75.8]]],
  woods: [[[277.8, 7.5, -411.3], [278.8, 7.5, -411.3]], [[279.8, 7.5, -411.3], [280.8, 7.5, -411.3]]],
};
// Senderos trazados a mano donde la grilla no llega a un lugar de misión: por dónde se pasa sale de los mapas de la wiki y la altura, del terreno.
const SENDEROS = {
  interchange: [ // 
    // El puesto Gnezdo y el bosque al este del centro comercial: el mapa estaba recortado ahí
    [[212, 21.3, -68], [220, 21.6, -69], [228, 21.8, -70], [238, 21.8, -69], [247, 23.4, -66], [256, 23.0, -62], [258, 22.6, -54], [260, 22.8, -45], [266, 21.9, -40.5], [273, 20.1, -39.5], [277, 20.5, -35.5], [281, 20.5, -36], [285.5, 20.0, -38.5], [289, 20.3, -42], [296, 20.5, -46.5], [302, 20.7, -50], [307, 20.6, -55], [309.5, 21.0, -61], [311.5, 22.0, -66], [316, 23.6, -67.5], [321, 25.2, -67], [327, 27.0, -65.5], [333, 27.5, -63], [339, 26.8, -60.5], [344, 24.8, -58.5], [347, 24.0, -56.5], [347.3, 23.5, -55], [346.6, 22.9, -53], [346.3, 22.9, -52]],
    [[256, 23.0, -62], [256.5, 22.9, -75], [257, 23.6, -82], [262, 23.9, -92], [262, 23.6, -104], [261, 23.2, -116], [260, 23.5, -130], [259, 21.9, -145], [258, 22.3, -160], [256, 22.9, -175]],
    [[260, 22.8, -45], [257, 22.2, -36], [256.5, 22.5, -25], [256.5, 21.7, -14], [256.5, 21.9, -3], [257, 21.5, 8], [257.5, 21.0, 20], [258, 21.6, 32], [258.5, 21.5, 45], [259, 21.5, 58], [259, 21.6, 70]],
    [[-34, 21.4, 212], [-38, 21.4, 218], [-46, 21.3, 222.5], [-60, 21.3, 223.5], [-80, 21.3, 224.5], [-100, 21.3, 225], [-120, 21.3, 225], [-135, 21.3, 224.5], [-143, 21.3, 225], [-143.5, 21.4, 229], [-143.6, 21.4, 232], [-143.7, 21.4, 236], [-144.5, 21.4, 240]],
    [[-144.5, 21.4, 240], [-146, 21.4, 244], [-146.5, 21.4, 250], [-146.5, 21.4, 258], [-145.5, 21.4, 264], [-144.5, 21.4, 268]],
    [[-144.5, 21.4, 240], [-136, 21.4, 243], [-128, 21.4, 245], [-125.5, 21.4, 254], [-124.5, 21.4, 268], [-124.5, 21.4, 280], [-120, 21.4, 286.3], [-113.5, 21.4, 287]],
    [[-46, 21.3, 222.5], [-47.5, 21.4, 229], [-47.5, 21.4, 236], [-49, 21.4, 243], [-47, 21.4, 254], [-36, 21.4, 262], [-24, 21.4, 263.5], [-14, 21.4, 264], [-6, 21.4, 264], [-1.4, 21.4, 267], [-1.6, 21.3, 270.6], [-0.6, 21.5, 272.5], [-1, 21.4, 276], [-2, 21.3, 281], [-8, 21.3, 285], [-20, 21.3, 292.5], [-32, 21.3, 299.5], [-38.5, 21.3, 304]],
    [[-283, 21.3, 346], [-283, 21.3, 354], [-284.5, 21.3, 359], [-284.6, 21.3, 365], [-283.8, 21.3, 374], [-283.3, 21.3, 385], [-283, 21.3, 391], [-281, 21.3, 395.5], [-280.4, 21.3, 401], [-280.2, 21.3, 405], [-279.8, 21.3, 408.6], [-280.8, 21.3, 411.5], [-283, 21.3, 413.5], [-283.6, 21.3, 418], [-283, 21.3, 424], [-282.5, 21.3, 429]],
  ],
  shoreline: [ // aldea del pantano: camino principal, pasarelas y las casas de las misiones
    // Torre Sordi: del camino de tierra, entre las dos rocas, a la abertura de la reja
    [[740, -37.6, 96], [735, -36.1, 96.5], [730, -34.3, 95.5], [726, -31.7, 93.5], [722, -30.4, 91], [718, -28.6, 89.3], [714.3, -27.6, 88.8], [713, -27.6, 89.3], [713, -27.6, 92], [711.5, -27.6, 95.5], [710.5, -27.6, 97.5]],
    [[-381, -53.6, 24], [-379.5, -54.1, 14], [-383, -53.8, 5], [-385.5, -54.3, -3], [-385, -54.2, -14], [-383.5, -54.3, -26], [-381, -54.3, -37], [-379, -53.8, -46], [-378, -54.2, -53], [-376.5, -54.3, -60], [-379, -54.4, -66], [-382, -54.5, -71], [-383.5, -54.6, -79], [-382.5, -54.6, -87], [-380.5, -54.6, -93], [-378, -54.8, -101], [-378.5, -54.7, -107], [-379, -54.7, -113], [-378.3, -55.2, -119], [-377.3, -54.7, -126], [-376, -54.5, -131], [-374, -54.7, -137], [-371, -55.2, -142]],
    [[-377.8, -54.8, -122], [-380, -54.7, -122.5], [-382.5, -54.7, -125.5]],
    [[-377.3, -54.7, -126], [-371, -54.6, -126.5], [-366, -54.6, -124], [-355, -54.6, -122.3], [-343, -54.6, -124.5], [-333, -54.6, -122], [-322, -54.6, -117], [-314, -54.6, -113], [-312, -54.6, -109.5], [-306, -54.6, -109.3], [-297, -54.6, -110], [-285, -54.6, -107.5], [-276, -54.6, -105.5], [-268, -54.4, -104.7], [-261, -54.6, -104.7], [-256, -54.9, -105]],
    [[-343, -54.6, -124.5], [-343, -54.6, -133], [-345, -54.6, -137.5], [-351, -54.6, -140], [-355, -54.6, -144]],
    [[-284, -54.6, -107.8], [-284.3, -54.6, -115], [-285.3, -54.6, -125], [-285.3, -54.6, -131], [-283, -54.6, -138], [-283, -54.6, -142], [-286, -54.6, -150]],
    [[-358.5, -54.6, -122.5], [-359.3, -54.6, -119], [-357.5, -54.6, -117.2], [-355, -54.6, -116.5], [-355, -54.6, -111], [-356, -54.6, -107]],
    [[-308.5, -54.6, -109.3], [-307.3, -54.6, -104], [-307.5, -54.6, -99], [-309.5, -54.6, -92.5], [-313, -54.6, -88], [-316, -54.6, -83.5], [-319.5, -54.5, -83], [-323.5, -54.6, -82.7]],
    [[-379, -53.8, -46], [-384, -53.9, -43.8], [-389, -53.7, -42.6], [-394, -53.8, -44.8], [-398.5, -53.6, -47.3], [-402, -53.3, -47.5], [-404.5, -53.3, -46]],
    [[-379, -53.8, -46], [-365, -53.5, -48.5], [-350, -53.4, -48.5], [-335, -52.5, -46.8], [-320, -51.3, -46.3], [-308, -51.5, -46], [-300, -51.1, -47.5], [-296, -50.8, -48.8], [-292, -50.6, -48.8], [-288.5, -50.5, -45]],
    [[-253, -55.2, -166], [-246, -55.2, -164.5], [-238, -55.2, -162.5], [-230.5, -55.2, -161]],
  ],
  streets: [ // 
    [[-289, 3.5, 424], [-289.5, 3.5, 420], [-291.5, 3.5, 416], [-295, 3.5, 411.8], [-299, 3.5, 410], [-303, 3.5, 409.6]],
    [[-290, 3.5, 394], [-294.5, 3.5, 397.5], [-297.5, 3.5, 402.8], [-302.3, 3.5, 403.2]],
  ],
  woods: [ // 
    [[-312, 13.6, -572], [-325, 14.8, -570.5], [-340, 15.1, -569], [-355, 14.8, -566], [-370, 13.3, -562], [-385, 11.6, -560], [-400, 10.5, -561], [-410, 9.8, -566], [-417, 10.0, -575], [-419, 11.0, -587], [-418, 11.5, -598], [-414.5, 11.8, -605]],
    [[-314, 22.9, -508], [-322, 22.9, -507], [-330, 22.9, -504], [-335, 22.8, -498], [-337, 21.6, -492]],
  ],
  lighthouse: [
    // cornisa de los Rogues, al este del pueblo (Ease the Move): se sube por el sur
    [[355, 8.5, -206], [361, 8.9, -208], [366, 8.2, -209], [372, 8.1, -208.7], [378, 8.1, -208.7], [384, 8.8, -210], [388, 10.6, -211], [395, 12.4, -212], [399, 13.8, -215], [400, 14.4, -221], [402, 15.6, -227], [405, 17.4, -232], [412, 19.8, -232], [420, 22.1, -232], [429, 24.3, -237], [432.5, 23.7, -243], [434, 22.8, -252], [434, 23.2, -262], [432, 23.3, -269], [426, 22.6, -272], [421, 21.5, -272.5], [417, 21.7, -275], [415, 21.9, -277]],
    [[432, 23.3, -269], [436, 23.3, -279], [440, 24, -286], [441.5, 24.7, -292], [441.5, 24.8, -302], [439, 24.9, -309], [434, 25.7, -317], [431, 25.2, -326]],
    // sendero del acantilado, sobre el chalé del norte (Ask for Directions)
    [[143, 28.6, -8], [149, 29.3, -15], [154, 31.2, -23], [158, 31.2, -33], [163, 31.5, -38], [167, 32, -43], [170, 32.1, -50], [171, 31.4, -55], [170.5, 30.6, -62], [171.5, 30.4, -67], [176, 31.1, -75], [176.3, 31.4, -79.6], [176.7, 32, -83.5], [175, 31.9, -86.5], [174.3, 32.8, -91], [174, 33.8, -99], [176, 34.7, -106], [179, 35.6, -110], [179.3, 35.9, -112.6], [180, 35.9, -116], [180, 35.6, -122], [179.3, 34.7, -126], [180.4, 33.9, -131], [178.8, 33.1, -134.5], [178.8, 32.1, -139.4], [178.5, 31.4, -143], [177.2, 29.8, -150], [175.5, 27.5, -158], [176.5, 25.7, -165], [177, 24.7, -171], [179.5, 22.4, -174.5], [183, 22.3, -177]],
    // playa al noroeste de la planta de agua: el Stryker de la orilla (Revision)
    [[-128, 3.5, -694], [-135, 2.5, -697], [-142, 2.3, -701], [-150, 2.4, -705], [-160, 2, -708], [-170, 2.6, -709], [-180, 1.3, -710], [-187, 0, -710]],
  ],
};
// Cada sendero es una franja de 2 m de nodos, sumada a los que ya vengan en E.
function senderos(E) {
  const M = new Map(); for (let e = 0; e < E.length; e += 3) { if (!M.has(E[e])) M.set(E[e], []); M.get(E[e]).push([E[e + 1], E[e + 2]]); }
  // Los senderos por terreno recortado solo sirven con la pieza extra del mapa; la torre Sordi (x > 700) y estos dos mapas, siempre.
  const van = (SENDEROS[N.mapa] || []).filter((L) => N.extra || N.mapa === 'lighthouse' || N.mapa === 'streets' || L[0][0] > 700);
  for (const L of van) for (let i = 1; i < L.length; i++) {
    const [a, b] = [L[i - 1], L[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) * 4);
    for (let s = 0; s <= n; s++) for (let dz = -1; dz <= 1; dz += 0.5) for (let dx = -1; dx <= 1; dx += 0.5) {
      const f = s / n, c = Math.floor((a[0] + (b[0] - a[0]) * f + dx - N.x0) / N.c), r = Math.floor((a[2] + (b[2] - a[2]) * f + dz - N.z0) / N.c), q = Math.round((a[1] + (b[1] - a[1]) * f - N.y0) / N.p);
      if (r < 0 || c < 0 || r >= N.h || c >= N.w || q < 0) continue;
      const t = r * N.w + c; if (!M.has(t)) M.set(t, []); if (!M.get(t).some((v) => Math.abs(v[0] - q) < 30)) M.get(t).push([q, 2]);
    }
  }
  return [...M.keys()].sort((a, b) => a - b).flatMap((t) => M.get(t).sort((a, b) => a[0] - b[0]).flatMap((v) => [t, v[0], v[1]]));
}
const DR = [-1, 1, 0, 0, -1, -1, 1, 1], DC = [0, 0, -1, 1, -1, 1, -1, 1], PASO = 16;      // 16 × 5 cm: lo que se sube de una celda a otra

onmessage = (e) => {
  const d = e.data;
  if (d.datos) {
    const { w, h, n } = d.datos, g = w * h, o = g + (g % 2), cnt = new Uint8Array(d.datos.caminos, 0, g), ini = new Uint32Array(g + 1), cel = new Uint32Array(n);
    for (let i = 0; i < g; i++) { ini[i + 1] = ini[i] + cnt[i]; for (let k = ini[i]; k < ini[i + 1]; k++) cel[k] = i; }
    N = { ...d.datos, ini, cel, q: new Uint16Array(d.datos.caminos, o, n), hol: new Uint8Array(d.datos.caminos, o + n * 2, n), exp: new Uint8Array(d.datos.exposicion) };
    if (d.datos.nodos || SENDEROS[N.mapa]) sumar(senderos(d.datos.nodos || []));
    if (d.datos.agua) {                                  // con el agua por encima del tobillo se camina lento (pantano, orilla, río)
      N.moja = new Uint8Array(N.n);
      for (let k = 0; k < N.n; k++) { const t = N.cel[k], y = d.datos.agua[((t / N.w) >> 1) * N.ew + ((t % N.w) >> 1)]; if (y > -32000 && y / 100 - Y(k) > 0.12) N.moja[k] = 1; }
    }
    N.zona = principal();
    return;
  }
  if (d.suelo) { const r = pisar(d); postMessage(r, [r.pos.buffer, r.idx.buffer]); return; }
  if (d.minas && d.minas.length && !N.mina) { minar(d.minas); guardado = { llave: '', K: null, filas: new Map() }; }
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

// Suelo que la grilla no traía (el puente del faro): nodos [celda, altura, holgura] en orden de celda. Lo que ya estaba se respeta.
function sumar(E) {
  const q = [], hol = [], cel = [], ini = new Uint32Array(N.ini.length); let e = 0;
  for (let t = 0; t + 1 < N.ini.length; t++) {
    const L = []; for (let k = N.ini[t]; k < N.ini[t + 1]; k++) L.push([N.q[k], N.hol[k]]);
    for (const ya = L.slice(); e < E.length && E[e] === t; e += 3) if (!ya.some((a) => Math.abs(a[0] - E[e + 1]) < 12)) {
      L.push([E[e + 1], E[e + 2]]);
      const i = ((t / N.w) >> 1) * N.ew + ((t % N.w) >> 1); N.exp[i] = N.exp[i] || 200;   // sin dato: se toma como a la vista
    }
    L.sort((a, b) => a[0] - b[0]); for (const [a, b] of L) { q.push(a); hol.push(b); cel.push(t); }
    ini[t + 1] = q.length;
  }
  N.n = q.length; N.ini = ini; N.q = Uint16Array.from(q); N.hol = Uint8Array.from(hol); N.cel = Uint32Array.from(cel);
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
  for (const [p, q] of PUERTAS[N.mapa] || []) {
    const a = peldano(p), b = peldano(q); if (a < 0 || b < 0 || a === b) continue;
    jefe[raiz(z[a])] = raiz(z[b]);
    for (const [k, j] of [[a, b], [b, a]]) { if (!N.puente.has(k)) N.puente.set(k, []); N.puente.get(k).push(j); }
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

// Celdas dentro de un campo minado. «alto»: solo el suelo a esa distancia de la mina (las de Streets no tapan el piso de arriba).
function minar(minas) {
  N.mina = new Uint8Array(N.n);
  for (const { o, y, alto } of minas) {
    const xs = o.map((p) => p[0]), zs = o.map((p) => p[1]), m = 0.5, c0 = Math.max(0, Math.floor((Math.min(...xs) - m - N.x0) * 2)), c1 = Math.min(N.w - 1, Math.ceil((Math.max(...xs) + m - N.x0) * 2)), r0 = Math.max(0, Math.floor((Math.min(...zs) - m - N.z0) * 2)), r1 = Math.min(N.h - 1, Math.ceil((Math.max(...zs) + m - N.z0) * 2));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const t = r * N.w + c, x = N.x0 + (c + 0.5) / 2, z = N.z0 + (r + 0.5) / 2; let si = false;
      if (N.ini[t] === N.ini[t + 1]) continue;
      for (let i = 0, j = o.length - 1; i < o.length; j = i++) if (o[i][1] > z !== o[j][1] > z && x < ((o[j][0] - o[i][0]) * (z - o[i][1])) / (o[j][1] - o[i][1]) + o[i][0]) si = !si;
      if (si) for (let k = N.ini[t]; k < N.ini[t + 1]; k++) if (!alto || Math.abs(Y(k) - y) < alto) N.mina[k] = 1;
    }
  }
}

// Costo de pisar cada nodo, en enteros (1 paso recto por terreno limpio = 10).
function costos(modo, peligros) {
  const cubierta = modo === 'cubierta', K = new Uint16Array(N.n), pel = new Float32Array(N.ew * N.eh);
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
    if (N.moja && N.moja[k]) v = v * 6 + 6;              // se rodea: solo se entra al agua si el lugar está dentro
    K[k] = N.mina && N.mina[k] ? 5000 : Math.min(250, Math.round(v * 10));   // por las minas no se pasa, salvo que no exista otro camino
  }
  return K;
}

// Dijkstra con cubetas desde un punto; corta cuando ya llegó a todos los destinos.
function desde(s, metas, K) {
  const G = new Int32Array(N.n).fill(2147483647), de = new Int32Array(N.n).fill(-1), listo = new Uint8Array(N.n);
  const NB = 8192, cub = Array.from({ length: NB }, () => []), falta = new Set(metas), lado = [0, 0, 0, 0];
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
    if (k < 0 || (N.hol[k] < 1 && k !== b) || (N.mina && N.mina[k] && !N.mina[a])) return null;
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

// Nodo donde termina el camino a un lugar, o -1. Si el lugar está en otro terreno (una isla, el depósito tras la reja) no se manda
// al borde más cercano: se avisa que a pie no se llega.
function llegada(p, base) {
  const k = acercar(p, 300, N.zona[base]), s = acercar(p, 12), lejos = (n) => Math.hypot(p.x - X(n), p.z - Z(n));
  return k >= 0 && s >= 0 && N.zona[s] !== N.zona[k] && lejos(k) > lejos(s) + 15 ? -1 : k;
}

// Salida que hay que activar: primero sus palancas, en orden, y después la salida.
function conPalancas(d) {
  const L = [...d.pasos, d.salida], r = calcular({ ...d, pasos: null, salida: L[0] });
  for (let i = 1; i < L.length && !r.sinSalida; i++) {
    const t = r.tramos[r.tramos.length - 1]; t.salida = false; t.palanca = i - 1;
    const q = calcular({ inicio: L[i - 1], destinos: [], salida: L[i], modo: d.modo, peligros: d.peligros });
    r.tramos.push(...q.tramos); r.sinSalida = q.sinSalida; r.largo += q.largo; r.visto += q.visto;
  }
  return r;
}

// Solo salida: metros a pie hasta cada una, y el camino a la más corta de las que valen.
function aSalida(d) {
  const a = acercar(d.inicio, 300);
  if (a < 0) throw new Error('Tu posición queda fuera del área caminable.');
  const C = d.salidas.map((p) => llegada(p, a)), clase = d.modo + JSON.stringify(d.peligros || []) + '|';
  if (!guardado.llave.startsWith(clase)) guardado = { llave: clase, K: costos(d.modo, d.peligros), filas: new Map() };
  const { G, de } = desde(a, C.filter((k) => k >= 0), guardado.K);
  const metros = C.map((k, i) => {
    if (d.cadenas && d.cadenas[i]) { const r = conPalancas({ ...d, salidas: null, destinos: [], pasos: d.cadenas[i], salida: d.salidas[i] }); return r.sinSalida ? null : r.largo; }
    if (k < 0 || G[k] === 2147483647) return null;
    const p = []; for (let q = k; q >= 0; q = de[q]) p.push(q);
    return alisar(p.reverse(), d.modo === 'cubierta' ? 14 : 80).reduce((t, L) => t + Math.hypot(X(L[0]) - X(L[L.length - 1]), Z(L[0]) - Z(L[L.length - 1])), 0) + Math.hypot(d.salidas[i].x - X(k), d.salidas[i].z - Z(k));
  });
  let cual = -1; metros.forEach((m, i) => { if (m != null && d.valen[i] && (cual < 0 || m < metros[cual])) cual = i; });
  if (cual < 0) return { tramos: [], fuera: [], sinSalida: true, largo: 0, visto: 0, metros, cual };
  return { ...calcular({ ...d, salidas: null, pasos: d.cadenas && d.cadenas[cual], salida: d.salidas[cual] }), metros, cual };
}

function calcular(d) {
  if (d.salidas) return aSalida(d);
  if (d.salida && d.pasos && d.pasos.length) return conPalancas(d);
  const { inicio, destinos, salida, modo, peligros } = d, pts = [inicio, ...destinos, ...(salida ? [salida] : [])], celdas = [acercar(inicio, 300)];
  if (celdas[0] < 0) throw new Error('Tu posición queda fuera del área caminable.');
  for (let i = 1; i < pts.length; i++) celdas.push(llegada(pts[i], celdas[0]));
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
    // Donde la grilla no tiene piso (agua baja, un cuarto sin datos) lo que queda se dibuja aparte, en línea recta hasta el lugar.
    const recto = [];
    if (!tramos.length && Math.hypot(pts[0].x - X(metas[0]), pts[0].z - Z(metas[0])) > 4) recto.push([pts[0].x, pts[0].y - 0.5, pts[0].z, X(metas[0]), Y(metas[0]), Z(metas[0])]);
    if (Math.hypot(p.x - X(g), p.z - Z(g)) > 4) recto.push([X(g), Y(g), Z(g), p.x, p.y - 0.5, p.z]);
    tramos.push({ recto, puertas, minas: !!N.mina && cam.some((k) => N.mina[k]), a: uso[b] - 1, salida: b === iSal, largo, visto, falta: Math.hypot(p.x - X(g), p.z - Z(g)), sube: p.y - 0.5 - Y(g), xyz: new Float32Array(xyz) });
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
