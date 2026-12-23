// Misiones de Historia (capítulos de la trama). tarkov.dev todavía no las publica, así que se leen
// de la wiki comunitaria de Escape from Tarkov (contenido CC BY-SA): objetivos con subpasos y la guía
// de cada paso con sus imágenes (mapas y fotos de ubicación). Se guardan 12 h en el navegador.
window.TT = window.TT || {};

TT.story = (() => {
  const API = 'https://escapefromtarkov.fandom.com/api.php';
  const WIKI = 'https://escapefromtarkov.fandom.com/wiki/';
  const CACHE_KEY = 'story-v2';
  const MAX_AGE = 12 * 3600 * 1000;
  // Orden de la trama; los capítulos nuevos que aparezcan en la wiki van al final.
  const ORDER = ['Tour', 'Falling Skies', 'Batya', 'The Ticket', 'The Unheard', 'Blue Fire', 'They Are Already Here', 'Accidental Witness', 'The Labyrinth (story chapter)', 'Boreas'];

  async function api(params) {
    const url = `${API}?${new URLSearchParams(Object.assign({ format: 'json', origin: '*' }, params))}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error(TX`La wiki respondió ${r.status}`);
    return r.json();
  }

  const imgSrc = (img) => {
    const src = img.getAttribute('data-src') || img.getAttribute('src') || '';
    return src.startsWith('http') ? src : '';
  };
  const bigger = (src) => src.replace(/\/scale-to-width-down\/\d+/, '/scale-to-width-down/900');

  function images(nodes) {
    const out = [];
    for (const n of nodes) {
      for (const img of n.querySelectorAll ? n.querySelectorAll('img') : []) {
        const src = imgSrc(img);
        const w = Number(img.getAttribute('width') || 0);
        if (!src || (w && w < 100)) continue;
        const box = img.closest('.gallerybox, figure, .thumb');
        const cap = box && (box.querySelector('.gallerytext, figcaption, .lightbox-caption, .thumbcaption'));
        const caption = (cap ? cap.textContent : img.getAttribute('alt') || '').trim();
        if (!out.some((x) => x.src === bigger(src))) out.push({ src: bigger(src), caption });
      }
    }
    return out;
  }

  // Lista de objetivos (con subpasos) a partir de un <ul> anidado.
  function objectives(ul, prefix = '') {
    const list = [];
    [...ul.children].filter((li) => li.tagName === 'LI').forEach((li, i) => {
      const clone = li.cloneNode(true);
      clone.querySelectorAll('ul').forEach((u) => u.remove());
      const text = clone.textContent.replace(/\s+/g, ' ').trim();
      const key = prefix + i;
      const sub = li.querySelector(':scope > ul');
      list.push({ key, text, optional: /^\(?optional\)?/i.test(text), sub: sub ? objectives(sub, key + '.') : [] });
    });
    return list;
  }

  // Cambia la clave de un objetivo (y de sus subpasos) para que siga la numeración de la lista.
  function renumber(o, key) {
    return Object.assign({}, o, { key, sub: o.sub.map((s, i) => renumber(s, `${key}.${i}`)) });
  }

  const headingId = (el) => { const h = el.querySelector && el.querySelector('.mw-headline'); return h ? h.id : ''; };
  const headingText = (el) => { const h = el.querySelector && el.querySelector('.mw-headline'); return h ? h.textContent.trim() : ''; };

  function parseChapter(title, html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const root = doc.querySelector('.mw-parser-output') || doc.body;
    // En algunas páginas (The Ticket) un <div> sin cerrar envuelve las secciones: se abre todo <div>
    // que contenga títulos de sección (h2) para leerlas en orden.
    const flat = (el) => [...el.children].flatMap((c) => (c.tagName === 'DIV' && c.querySelector('h2') && !c.classList.contains('wds-tabber') ? flat(c) : [c]));
    const blocks = flat(root);
    // Objetivos con rutas: los títulos "If you…" (h3 o párrafo en negrita) abren una ruta nueva.
    let objLabel = { h3: '', p: '' };
    let objFresh = false;
    const banner = (() => { const img = root.querySelector('.va-infobox img'); return img ? bigger(imgSrc(img)) : ''; })();
    const ch = { title, name: title.replace(/ \(story chapter\)$/i, ''), url: WIKI + encodeURIComponent(title.replace(/ /g, '_')), banner, description: '', requirements: '', objectives: [], guide: [] };
    let section = '';
    let step = null;
    let inRewards = false;
    for (const b of blocks) {
      if (b.tagName === 'H2') { section = headingId(b); step = null; continue; }
      if (section === 'Guide' && b.tagName === 'H3') {
        step = { title: headingText(b), text: [], images: [] };
        ch.guide.push(step);
        inRewards = false;
        continue;
      }
      if (section === 'Guide' && b.tagName === 'H4') { inRewards = /reward/i.test(headingText(b)); continue; }
      if (section === 'Description' && !ch.description) {
        const t = b.textContent.replace(/\s+/g, ' ').trim();
        if (t) ch.description = t;
      } else if (section === 'Requirements' && b.tagName === 'P') {
        ch.requirements += (ch.requirements ? ' ' : '') + b.textContent.replace(/\s+/g, ' ').trim();
      } else if (section === 'Objectives' && (b.tagName === 'H3' || b.tagName === 'H4')) {
        objLabel = { h3: headingText(b) || b.textContent.replace(/\[\]$/, '').trim(), p: '' };
        objFresh = true;
      } else if (section === 'Objectives' && b.tagName === 'P') {
        const t = b.textContent.replace(/\s+/g, ' ').trim();
        if (t) { objLabel = { h3: objLabel.h3, p: t }; objFresh = true; }
      } else if (section === 'Objectives' && b.tagName === 'UL') {
        const label = [objLabel.h3, objLabel.p].filter(Boolean).join(' — ');
        if (!label) {
          ch.objectives.push(...objectives(b, '').map((o, i) => renumber(o, String(ch.objectives.length + i))));
        } else if (objFresh || !ch.objectives.length || !ch.objectives[ch.objectives.length - 1].label) {
          const key = 's' + ch.objectives.length;
          // Ruta condicional: depende de una decisión ("If …", "Only if …"); las demás son comunes.
          const cond = /^(if|only if)\b/i.test(objLabel.h3) || /^(if|only if)\b/i.test(objLabel.p);
          ch.objectives.push({ key, text: label, label: true, cond, optional: false, sub: objectives(b, key + '.') });
          objFresh = false;
        } else {
          const g = ch.objectives[ch.objectives.length - 1];
          g.sub.push(...objectives(b, g.key + '.').map((o, i) => renumber(o, `${g.key}.${g.sub.length + i}`)));
        }
      } else if (section === 'Guide' && step && !inRewards) {
        if (b.tagName === 'P') {
          const t = b.textContent.replace(/\s+/g, ' ').trim();
          if (t) step.text.push(t);
        }
        step.images.push(...images([b]).filter((im) => !step.images.some((x) => x.src === im.src)));
      }
    }
    return ch;
  }

  async function fetchAll(onStatus) {
    const cat = await api({ action: 'query', list: 'categorymembers', cmtitle: 'Category:Story_chapters', cmlimit: '100' });
    const titles = cat.query.categorymembers.map((m) => m.title).filter((t) => t !== 'Story chapters');
    titles.sort((a, b) => (ORDER.indexOf(a) === -1 ? 99 : ORDER.indexOf(a)) - (ORDER.indexOf(b) === -1 ? 99 : ORDER.indexOf(b)));
    const chapters = [];
    for (const [i, t] of titles.entries()) {
      onStatus(TX`Leyendo capítulo ${i + 1} de ${titles.length}: ${t}…`);
      const d = await api({ action: 'parse', page: t, prop: 'text', redirects: '1' });
      if (d.parse && d.parse.text) chapters.push(parseChapter(t, d.parse.text['*']));
    }
    return chapters;
  }

  async function load({ force = false, onStatus = () => {} } = {}) {
    const cached = await TT.idb.get(CACHE_KEY);
    if (cached && !force && Date.now() - cached.time < MAX_AGE) return cached.chapters;
    try {
      const chapters = await fetchAll(onStatus);
      await TT.idb.set(CACHE_KEY, { time: Date.now(), chapters });
      return chapters;
    } catch (e) {
      if (cached) return cached.chapters;
      throw e;
    }
  }

  // Cuenta pasos (incluye subpasos, sin los opcionales).
  function countSteps(list) {
    let n = 0;
    for (const o of list) { if (!o.optional && !o.label) n++; n += countSteps(o.sub); }
    return n;
  }

  return { load, countSteps };
})();
