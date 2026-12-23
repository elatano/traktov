// Documentos de temporada de tarkovdocsmap.com (con foto de cada ubicación).
// Sus posiciones están en píxeles de sus imágenes; las pasamos a coordenadas del juego con una
// alineación calculada emparejando sus documentos con los de tarkov.dev (solo mapas donde coinciden bien).
// Los datos los descarga server.py (/api/docsmap) porque su web no permite leerlos desde otro sitio.
window.TT = window.TT || {};

TT.docsmap = (() => {
  const SITE = 'https://tarkovdocsmap.com/';
  // juego -> píxel: (x, z) espejo/giro -> escala por eje -> traslación
  const FIT = {
    'streets-of-tarkov': { id: 'streets', refl: true, c: -1, s: 0, kx: 6.151257, ky: 6.131364, tx: 4197.709, ty: 2085.394 },
    interchange: { id: 'interchange', refl: true, c: -1, s: 0, kx: 2.561176, ky: 2.559988, tx: 3771.139, ty: 1517.853 },
    factory: { id: 'factory', refl: true, c: 0, s: -1, kx: 18.848237, ky: 18.341011, tx: 6170.829, ty: 2010.601 },
    'the-labyrinth': { id: 'labyrinth', refl: true, c: 0, s: 1, kx: 33.006145, ky: 33.995384, tx: 2236.488, ty: 2038.274 },
    'the-lab': { id: 'lab', refl: true, c: 0, s: 1, kx: 5.748025, ky: 5.735103, tx: 5368.41, ty: 2362.754 },
    'ground-zero': { id: 'ground-zero', refl: true, c: -1, s: 0, kx: 10.94012, ky: 10.75402, tx: 3540.852, ty: 1809.63 },
    // trust: su imagen no tiene recuadros aparte (pisos o interiores dibujados al costado), así que todos
    // sus puntos están en su lugar real; se muestran aunque tarkov.dev no tenga ese documento.
    lighthouse: { id: 'lighthouse', trust: true, refl: true, c: -1, s: 0, kx: 2.064429, ky: 2.067025, tx: 1090.984, ty: 2458.466 },
    shoreline: { id: 'shoreline', refl: true, c: -1, s: 0, kx: 3.389049, ky: 3.259993, tx: 1816.542, ty: 2516.424 },
    woods: { id: 'woods', refl: true, c: -1, s: 0, kx: 4.788614, ky: 4.79981, tx: 3259.012, ty: 4535.89 },
    // Calculada emparejando 6 documentos con tarkov.dev (error de 1 a 4 m): x = (px - bx) / kx, z = (py - by) / ky.
    customs: { id: 'customs', lin: { kx: 3.603661, bx: 1311.097, ky: -3.779943, by: 969.617 } },
    // Icebreaker: su imagen muestra las 14 cubiertas una al lado de la otra (de la 10, techo del puente, a
    // la -3), cada una vista desde arriba con la proa hacia abajo. tarkov.dev no tiene sus documentos, así
    // que los puntos se llevan al barco que dibuja tarkov.dev: medido con 8 detalles de la cubierta 1 que se
    // ven en ambas imágenes (borde de popa, escotillas, enfermería, laboratorio, cuarto de la bengala),
    // error menor a 0,5 m, y comprobado en las cubiertas 2 y 4. En px del zoom 0 de tarkov.dev:
    // x = cx + (px - centro de la cubierta) · sx, y = py · sy + oy; y de ahí a coordenadas con la
    // transformación corregida de mapview.js (FIX, t). La altura de cada cubierta cae en su piso de FIX.
    icebreaker: { id: 'icebreaker', trust: true, decks: { x0: 304, step: 545.6, top: 10,
      tile: { cx: 128.96, sx: 0.0988, sy: 0.09884, oy: -11.775, t: [1.84, 128.6, 1.39, 136] },
      h: { 10: 45, 9: 41.5, 8: 38.5, 7: 35.5, 6: 33, 5: 30.5, 4: 27.5, 3: 24, 2: 21.5, 1: 19, 0: 16.5, '-1': 13.4, '-2': 7.2, '-3': 2 } } },
  };
  const CAT_ES = {
    'PMC Files': 'Expedientes de personal PMC', 'Technical Doc': 'Documentación técnica', 'Financial Doc': 'Documentos financieros',
    'Blueprints Doc': 'Planos y documentación técnica', 'Medical Doc': 'Documentos médicos', 'User Doc': 'Documentación de usuario',
    'Test Doc': 'Documentación de pruebas', 'Project Doc': 'Documentación del proyecto',
  };
  // Color del punto en el mapa según el tipo, como en tarkovdocsmap.
  const CAT_COLOR = {
    'PMC Files': '#4cbb5a', 'Technical Doc': '#f0913a', 'Financial Doc': '#2ec4d6', 'Blueprints Doc': '#e6cf5c',
    'Medical Doc': '#f06fa8', 'User Doc': '#e5534b', 'Test Doc': '#c9c9c9', 'Project Doc': '#a77bff',
  };
  let byMap = null;

  function toGame(f, px, py) {
    if (f.decks) {
      const d = f.decks;
      const i = Math.round((px - d.x0) / d.step);
      const r = (n) => Math.round(n * 100) / 100;
      // Punto en la imagen de tarkov.dev (zoom 0) y de ahí a coordenadas de su mapa (giro de 180°).
      const tx = d.tile.cx + (px - (d.x0 + d.step * i)) * d.tile.sx;
      const ty = py * d.tile.sy + d.tile.oy;
      const t = d.tile.t;
      return [r((t[1] - tx) / t[0]), d.h[d.top - i] != null ? d.h[d.top - i] : null, r((ty - t[3]) / t[2])];
    }
    if (f.lin) return [Math.round(((px - f.lin.bx) / f.lin.kx) * 100) / 100, null, Math.round(((py - f.lin.by) / f.lin.ky) * 100) / 100];
    const rx = (px - f.tx) / f.kx, ry = (py - f.ty) / f.ky;
    const x = f.c * rx + f.s * ry;
    let z = -f.s * rx + f.c * ry;
    if (f.refl) z = -z;
    return [Math.round(x * 100) / 100, null, Math.round(z * 100) / 100];
  }

  async function load() {
    if (byMap) return true;
    try {
      const r = await fetch('/api/docsmap', { cache: 'no-store' });
      if (!r.ok) return false;
      const data = await r.json();
      byMap = {};
      for (const [key, f] of Object.entries(FIT)) {
        const mp = (data.maps || []).find((m) => m.id === f.id);
        if (!mp) continue;
        byMap[key] = mp.markers.filter((m) => CAT_ES[m.category]).map((m) => ({
          title: m.title, desc: m.description, requires: m.requires || '', category: m.category, catName: CAT_ES[m.category], color: CAT_COLOR[m.category],
          image: m.image ? SITE + encodeURI(m.image) : '', preview: m.image ? SITE + 'map-previews/' + encodeURI(m.image) : '',
          pos: toGame(f, m.x, m.y),
        }));
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  const forMap = (key) => (byMap && byMap[key]) || null;
  const trusted = (key) => !!(FIT[key] && FIT[key].trust);
  const pageUrl = (key) => SITE + 'maps/' + ((FIT[key] && FIT[key].id) || key);

  // Tipo de documento a partir del nombre del objeto en español (documentos que vienen de tarkov.dev).
  function typeByName(nameEs) {
    const category = Object.keys(CAT_ES).find((c) => CAT_ES[c] === nameEs);
    return category ? { category, catName: CAT_ES[category], color: CAT_COLOR[category] } : null;
  }

  return { load, forMap, pageUrl, typeByName, trusted };
})();
