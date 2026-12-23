// Mapas con formas reales para la vista 3D: carpeta de datos, pisos y sótanos de cada uno.
// En el celular y en pantallas táctiles se usa el plano abstracto, que pesa mucho menos.
window.TT = window.TT || {};
TT.mapas3d = (() => {
  const M = {
    customs: ['customs', 4, 2], factory: ['factory', 5, 1], 'ground-zero': ['ground-zero', 4, 2], icebreaker: ['icebreaker', 7, 2],
    interchange: ['interchange', 3, 2], 'the-lab': ['lab', 3, 1], 'the-labyrinth': ['labyrinth', 1, 0], lighthouse: ['lighthouse', 4, 2],
    reserve: ['reserve', 5, 2], shoreline: ['shoreline', 3, 2], 'streets-of-tarkov': ['streets', 6, 1], terminal: ['terminal', 2, 0], woods: ['woods', 4, 2],
  };
  const pc = !new URLSearchParams(location.search).has('remoto') && !(window.matchMedia && matchMedia('(hover: none)').matches)
    && typeof DecompressionStream === 'function';
  const sinBajar = new Set();
  const de = (key) => {
    const m = pc && M[key];
    if (!m) return null;
    const pisos = [];
    for (let n = 1; n <= m[1]; n++) pisos.push(`Piso ${n}`);
    for (let n = m[2]; n > 0; n--) pisos.push(m[2] > 1 ? `Sótano ${n}` : 'Sótano');
    return { carpeta: m[0], pisos };
  };
  // Nombre de piso <-> número (0 = edificio completo).
  const numero = (nombre) => (nombre ? (/^Sótano/.test(nombre) ? -(Number(nombre.slice(7)) || 1) : Number(nombre.slice(5))) : 0);
  const nombre = (key, n) => (n > 0 ? `Piso ${n}` : n < 0 ? (M[key][2] > 1 ? `Sótano ${-n}` : 'Sótano') : '');
  // Los mapas 3D son una pieza aparte (carpeta mapa3d/datos junto al programa): si falta la carpeta de
  // uno, o todas, ese mapa queda con el plano abstracto y lo demás sigue igual.
  if (pc && location.protocol !== 'file:') fetch('mapa3d/datos/indice.json').then((r) => (r.ok ? r.json() : [])).then((hay) => {
    const faltan = Object.keys(M).filter((k) => !hay.includes(M[k][0]));
    for (const k of faltan) { sinBajar.add(k); delete M[k]; }
    if (faltan.length) document.dispatchEvent(new Event('tt-mapa-cambio'));
  }).catch(() => {});
  return { de, numero, nombre, falta: (key) => sinBajar.has(key), quitar: (key) => { delete M[key]; } };
})();
