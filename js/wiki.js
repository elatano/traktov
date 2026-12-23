// Imágenes de referencia de cada misión, sacadas de la wiki comunitaria de Escape from Tarkov
// (contenido CC BY-SA). Se usa la API pública de la wiki, que permite peticiones desde el navegador.
window.TT = window.TT || {};

TT.wiki = (() => {
  const API = 'https://escapefromtarkov.fandom.com/api.php';
  const cache = {};

  function pageTitle(url) {
    const m = /\/wiki\/([^?#]+)/.exec(url || '');
    return m ? decodeURIComponent(m[1]) : null;
  }

  function bigger(src) {
    return src.replace(/\/scale-to-width-down\/\d+/, '/scale-to-width-down/900');
  }

  function imagesFrom(root) {
    const out = [];
    for (const img of root.querySelectorAll('img')) {
      let src = img.getAttribute('data-src') || img.getAttribute('src') || '';
      if (!src.startsWith('http') || src.includes('data:image')) continue;
      const w = Number(img.getAttribute('width') || img.getAttribute('data-width') || 0);
      if (w && w < 120) continue; // iconos
      if (img.closest('.va-infobox, .navbox, table.wikitable')) continue;
      const fig = img.closest('figure, .wikia-gallery-item, .gallerybox, .thumb');
      const capEl = fig && fig.querySelector('figcaption, .lightbox-caption, .gallerytext, .thumbcaption');
      const caption = (capEl ? capEl.textContent : img.getAttribute('alt') || '').trim();
      const name = img.getAttribute('data-image-name') || '';
      src = bigger(src);
      if (!out.some((x) => x.src === src)) out.push({ src, caption, name });
    }
    return out;
  }

  async function images(task) {
    const title = pageTitle(task.wiki);
    if (!title) return { images: [], url: task.wiki };
    if (!cache[title]) {
      cache[title] = load(title, task.wiki);
      cache[title].catch(() => { delete cache[title]; });
    }
    return cache[title];
  }

  async function load(title, wikiUrl) {
    const url = `${API}?action=parse&page=${encodeURIComponent(title)}&prop=text&redirects=1&format=json&origin=*`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(TX`La wiki respondió ${res.status}`);
    const json = await res.json();
    const html = json.parse && json.parse.text && json.parse.text['*'];
    if (!html) return { images: [], url: wikiUrl };
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const root = doc.querySelector('.mw-parser-output') || doc.body;
    // Preferimos la sección "Guide"; si no hay, todas las imágenes de la página.
    let imgs = [];
    let blocks = [];
    const guide = root.querySelector('#Guide');
    if (guide) {
      const holder = document.createElement('div');
      let node = guide.closest('h2') ? guide.closest('h2').nextElementSibling : null;
      while (node && node.tagName !== 'H2') { holder.appendChild(node.cloneNode(true)); node = node.nextElementSibling; }
      imgs = imagesFrom(holder);
      blocks = guideBlocks(holder);
    }
    if (!imgs.length) imgs = imagesFrom(root);
    return { images: imgs, blocks, url: wikiUrl };
  }

  const slug = (s) => String(s || '').toLowerCase().replace(/\[.*?\]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  // Las guías con varios lugares van por mapa (títulos h3/h4) y, dentro, por lugar: un párrafo con
  // el nombre en negrita, una descripción y sus fotos. Cada lugar queda como un bloque.
  function guideBlocks(holder) {
    const blocks = [];
    let map = '';
    let cur = null;
    for (const node of holder.children) {
      if (/^H[3-6]$/.test(node.tagName)) { map = slug(node.textContent); cur = null; continue; }
      const bold = node.tagName === 'P' && node.querySelector('b');
      if (bold && bold.textContent.trim() === node.textContent.trim()) {
        cur = { map, title: bold.textContent.trim(), text: '', images: [] };
        blocks.push(cur);
        continue;
      }
      if (!cur) continue;
      if (node.tagName === 'P') cur.text += ' ' + node.textContent;
      cur.images.push(...imagesFrom(node));
    }
    return blocks.filter((b) => b.images.length);
  }

  const isMap = (im) => /\bmap\b|mapa|map\.(png|jpg|webp)|map\d*\.|map$/i.test(`${im.caption} ${im.name}`) || /map\.(png|jpg|webp)/i.test(im.src);
  const STOP = new Set('the and with your every where that this from into near next install place plant stash locate mark camera wifi marker inside room floor raid one any'.split(' '));
  const words = (s) => new Set(String(s || '').toLowerCase().replace(/wi-fi/g, 'wifi').split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)));

  // Mapa (como en objMaps) y cómo aparece escrito en nombres y pies de foto, sin espacios.
  const MAP_KEYS = [['customs', 'customs'], ['woods', 'woods'], ['shoreline', 'shoreline'], ['interchange', 'interchange'],
    ['reserve', 'reserve'], ['lighthouse', 'lighthouse'], ['factory', 'factory'], ['streets-of-tarkov', 'streets'],
    ['ground-zero', 'groundzero'], ['the-labyrinth', 'labyrinth'], ['icebreaker', 'icebreaker'], ['terminal', 'terminal']];
  const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'];
  const ordinal = (s) => {
    const m = /\b(first|second|third|fourth|fifth|sixth|seventh)\b/i.exec(s || '');
    return m ? ORDINALS.indexOf(m[1].toLowerCase()) + 1 : 0;
  };

  // Mapas del objetivo en el formato de los títulos de la wiki ("streets-of-tarkov", "ground-zero"…).
  function objMaps(o) {
    const ids = [...(o.maps || []), ...(o.zones || []).map((z) => z.map), ...(o.locs || []).map((l) => l.map)];
    const all = Object.values((TT.D && TT.D.maps) || {});
    return [...new Set(ids.map((id) => (all.find((m) => m.id === id) || {}).normalizedName).filter(Boolean).map((n) => n.replace(/-21$/, '').replace(/^night-/, '')))];
  }

  // Nombres de zona del mapa más cercanos al punto ("Dorms", "Health Resort"…), a menos de 150 m: el
  // más cercano pesa más. Solo desempatan: el texto del objetivo manda (las fotos del camino suelen
  // nombrar zonas vecinas).
  function placeWords(at) {
    if (!at || !at.cfg || !at.p) return [];
    return (at.cfg.labels || []).filter((l) => l.position && l.text)
      .map((l) => ({ l, d: Math.hypot(l.position[0] - at.p[0], l.position[1] - at.p[2]) }))
      .filter((x) => x.d < 150).sort((a, b) => a.d - b.d).slice(0, 3)
      .map((x, i) => ({ w: words(x.l.text), wt: i === 0 ? 0.4 : 0.2 }));
  }
  const placeScore = (pw, has) => pw.reduce((s, { w, wt }) => s + [...w].reduce((a, x) => a + (has(x) ? wt : 0), 0), 0);

  // Bloque de la guía que corresponde al objetivo: mismo mapa y el que más palabras comparte con el
  // texto en inglés del objetivo (y con la zona del mapa donde está el punto); si ninguno coincide, el
  // que ocupa su mismo lugar entre los del mapa.
  function blockFor(task, objective, blocks, at) {
    const maps = at && at.map ? [at.map] : objMaps(objective);
    const pw = placeWords(at);
    const sameMap = (b) => !b.map || !maps.length || maps.includes(b.map);
    const cands = blocks.filter(sameMap);
    if (!cands.length) return null;
    const ow = words(objective.descEn);
    let best = null;
    for (const b of cands) {
      const bw = words(b.title + ' ' + b.text + ' ' + b.images.map((im) => `${im.caption} ${im.name.replace(/\.\w+$/, '')}`).join(' '));
      let score = 0;
      for (const w of ow) if (bw.has(w)) score++;
      score += placeScore(pw, (w) => bw.has(w));
      if (!best || score > best.score) best = { b, score };
    }
    if (best && best.score >= 2) return best.b;
    const siblings = task.objectives.filter((o) => objMaps(o).some((m) => !maps.length || maps.includes(m)));
    const i = siblings.findIndex((o) => o.id === objective.id);
    return cands[Math.max(0, Math.min(i, cands.length - 1))];
  }

  // Elige la foto de la wiki que mejor corresponde a un objetivo: salta el mapa general y,
  // si la guía numera las ubicaciones ("1:", "2:"…), usa el número según el orden del objetivo.
  // `at` (opcional): el punto del mapa que se está mirando ({ cfg, map, p }); con él, en misiones de
  // varios mapas o zonas cada punto busca su propia foto.
  async function refFor(task, objective, at) {
    const r = await images(task);
    const light = (im) => im && Object.assign({}, im, { src: im.src.replace(/scale-to-width-down\/\d+/, 'scale-to-width-down/560') });
    // Guía por lugares: la última foto del bloque suele ser el punto exacto (las anteriores, el camino).
    const block = (r.blocks || []).length > 1 ? blockFor(task, objective, r.blocks, at) : null;
    if (block) {
      const shots = block.images.filter((im) => !isMap(im));
      return light(shots.length ? shots[shots.length - 1] : block.images[0]);
    }
    const photos = r.images.filter((im) => !isMap(im));
    const list = photos.length ? photos : r.images;
    if (!list.length) return null;
    // Foto cuyo pie (o nombre de archivo) comparte más palabras con el objetivo, sin contar el mapa.
    const mine = at && at.map ? [at.map] : objMaps(objective);
    const taskMaps = new Set(task.objectives.flatMap(objMaps));
    const pw = placeWords(at);
    const mapWords = new Set(objMaps(objective).flatMap((m) => m.split('-')));
    const ow = [...words(objective.descEn)].filter((w) => !mapWords.has(w));
    const allMapWords = new Set(MAP_KEYS.flatMap(([s]) => s.split('-')));
    const otherWords = [...new Set(task.objectives.filter((o) => o.id !== objective.id && ((o.zones && o.zones.length) || (o.locs && o.locs.length))).flatMap((o) => [...words(o.descEn)]))]
      // (sin el nombre del lugar donde están los dos: "Resort" lo dicen las fotos de ambos)
      .filter((w) => !ow.includes(w) && !mapWords.has(w) && !allMapWords.has(w) && !/\d/.test(w) && !ORDINALS.includes(w) && !pw.some((x) => x.w.has(w)));
    // Las fotos de "esconder" suelen llamarse "Stashing" y las de "obtener", "Spawn".
    if (/\bstash/i.test(objective.descEn)) ow.push('stashing');
    if (/\b(obtain|find)\b/i.test(objective.descEn)) ow.push('spawn');
    // "primer/segundo…" del objetivo contra el de la foto (en el pie, o el número del archivo: Minibus2.png).
    const want = ordinal(objective.descEn);
    const objText = String(objective.descEn || '').toLowerCase().replace(/[^a-z]/g, '');
    const scored = list.map((im, pos) => {
      const nw = words(im.name.replace(/\.\w+$/, '').replace(/([a-z])([A-Z])/g, '$1 $2'));
      const cw = words(im.caption);
      // El nombre del archivo describe la foto mejor que el pie: pesa más.
      let score = ow.reduce((s, w) => s + (nw.has(w) ? 1.5 : cw.has(w) ? 1 : 0), 0);
      score += placeScore(pw, (w) => nw.has(w) || cw.has(w));
      // Foto que nombra lo propio de otro objetivo de la misión ("Kiba" en la foto, cuando este es el
      // del aserradero) y nada de este: es la de ese otro objetivo.
      const own = ow.some((w) => nw.has(w) || cw.has(w));
      const other = !own && otherWords.some((w) => nw.has(w) || cw.has(w));
      // La foto que nombra el mapa del objetivo suma; la que nombra otro mapa resta (salvo que el
      // objetivo lo mencione: "chimenea de la fábrica" en Customs).
      const flat = `${im.name} ${im.caption}`.toLowerCase().replace(/[^a-z]/g, '');
      for (const [slugName, key] of MAP_KEYS) {
        if (!flat.includes(key)) continue;
        if (mine.includes(slugName)) score += 0.5;
        // Otro mapa de la misma misión (misiones en varios mapas): es la foto de otro punto.
        else if (at && at.map && taskMaps.has(slugName)) score -= 3;
        else if (!objText.includes(key)) score -= 2;
      }
      if (want) {
        const digit = /(\d+)\D*$/.exec(im.name.replace(/\.\w+$/, ''));
        const have = ordinal(im.caption) || (digit ? Number(digit[1]) : 0);
        if (have) score += have === want ? 1 : -2;
      }
      return { im, pos, base: score, score: score - (other ? 1.5 : 0), other };
    }).sort((a, b) => b.score - a.score || b.pos - a.pos);
    // Con empate gana la que va más abajo en la guía: primero muestran el camino y al final el punto.
    if (scored[0].score >= 1) return light(scored[0].im);
    // Solo la nombra por el mapa (ViewerFactoryLocation en el punto de Factory) y ninguna otra empata.
    if (scored[0].score > 0 && !(scored[1] && scored[1].score >= scored[0].score)) return light(scored[0].im);
    // Para elegir por orden no se usan las fotos de otro mapa ni las de otro número; si solo quedan
    // fotos de otro mapa de la misma misión, mejor ninguna que la de otro punto.
    // (El orden se cuenta con las fotos de la guía tal como vienen; las de otro objetivo no se eligen.)
    const info = (im) => scored.find((x) => x.im === im);
    const okList = list.filter((im) => info(im).base >= 0);
    const pool = okList.length ? okList : list.filter((im) => info(im).base > -3);
    if (!pool.length) return null;
    const located = task.objectives.filter((o) => (o.zones && o.zones.length) || (o.locs && o.locs.length));
    const idx = Math.max(0, located.findIndex((o) => o.id === objective.id));
    // "la segunda cámara" -> 2; si no hay ordinal, el orden del objetivo dentro de la misión.
    const ORD = { primer: 1, segund: 2, tercer: 3, cuart: 4, quint: 5, sext: 6, 'séptim': 7, septim: 7 };
    const om = /(primer|segund|tercer|cuart|quint|sext|séptim|septim)/i.exec(objective.desc || '');
    const n = om ? ORD[om[1].toLowerCase()] : idx + 1;
    const numbered = pool.find((im) => new RegExp('(^|\\s)' + n + '\\s*[:.)]').test(im.caption));
    let pick = numbered || pool[Math.min(idx, pool.length - 1)];
    if (pick && info(pick).other) pick = pool.find((im) => !info(im).other) || pick;
    // Versión más liviana para el hover y el popup.
    return pick && Object.assign({}, pick, { src: pick.src.replace(/scale-to-width-down\/\d+/, 'scale-to-width-down/560') });
  }

  // Fotos de la guía sin los mapas generales (para recorrerlas en los lugares posibles de un objeto).
  async function photos(task) {
    const r = await images(task);
    let list = r.images.filter((im) => !isMap(im));
    // Si la guía tiene fotos de cada lugar ("Spawn 3", "Ambulances Again 3"…), solo esas y en orden.
    const base = (im) => im.name.replace(/\.\w+$/, '');
    const spawnish = list.filter((im) => /spawn/i.test(base(im)));
    const numbered = list.filter((im) => /\d+(\.\d+)?(\s*location)?$/i.test(base(im)));
    const pick = spawnish.length > 1 ? spawnish : numbered.length > 1 ? numbered : null;
    if (pick) {
      const num = (im) => Number((/(\d+)(?:\.\d+)?(?:\s*location)?$/i.exec(base(im)) || [])[1] || 0);
      list = pick.slice().sort((a, b) => num(a) - num(b));
    }
    return list.map((im) => Object.assign({}, im, { src: im.src.replace(/scale-to-width-down\/\d+/, 'scale-to-width-down/560') }));
  }

  return { images, refFor, photos };
})();
