// tarkov.dev a veces trae misiones con objetivos que ya no existen o que el juego no muestra (pasos
// internos como "localiza la primera caja…" de una misión que solo pide "marca cualquiera de las cajas").
// Se comparan con la wiki oficial (lo que ve el jugador) y, solo cuando la wiki tiene MENOS objetivos:
// - los que la wiki junta en uno de "cualquiera" se funden en uno solo, con todos sus puntos en el mapa;
// - los que no aparecen en la wiki se ocultan.
// La lista de objetivos de la wiki se guarda un día. Las misiones agregadas a mano (extra) no se tocan.
window.TT = window.TT || {};

TT.questfix = (() => {
  const API = 'https://escapefromtarkov.fandom.com/api.php';
  const CACHE_KEY = 'wiki-objectives-3';
  const MAX_AGE_MS = 24 * 60 * 60 * 1000;

  const clean = (l) => l.replace(/<[^>]+>/g, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, '$1').replace(/\{\{[^}]*\}\}/g, '')
    .replace(/'''?/g, '').replace(/^\*+\s*/, '').trim();
  const STOP = new Set('the a an and with on in at of to by any from for your all'.split(' '));
  const tok = (s) => new Set(String(s || '').toLowerCase().replace(/wi-fi/g, 'wifi').replace(/withan/g, 'with an')
    .split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w)));
  const sim = (a, b) => {
    const A = tok(a), B = tok(b);
    let n = 0;
    for (const w of A) if (B.has(w)) n++;
    return n / Math.max(1, Math.min(A.size, B.size));
  };

  function objectivesFrom(wikitext) {
    const sec = (wikitext.split(/==\s*Objectives\s*==/i)[1] || '').split(/\n==[^=]/)[0];
    const main = sec.split('\n').filter((l) => /^\*[^*]/.test(l)).map(clean).filter(Boolean);
    // Los opcionales van en renglones "** (Optional)": el juego también los muestra. Se guardan con "?" delante.
    return main.length ? main.concat(sec.split('\n').map(clean).filter((l) => /^\(optional\)/i.test(l)).map((l) => '?' + l.replace(/^\(optional\)\s*/i, ''))) : main;
  }

  // Objetivos de la wiki para cada misión (por nombre en inglés), de 50 páginas por consulta.
  async function download(titles) {
    const out = {};
    for (let i = 0; i < titles.length; i += 50) {
      const batch = titles.slice(i, i + 50);
      const url = `${API}?action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1&format=json&origin=*&titles=${encodeURIComponent(batch.join('|'))}`;
      const r = await fetch(url);
      if (!r.ok) throw new Error(TX`La wiki respondió ${r.status}`);
      const q = (await r.json()).query || {};
      const back = {};
      for (const n of q.redirects || []) back[n.to] = n.from;
      for (const n of q.normalized || []) back[n.to] = back[n.to] || n.from;
      for (const p of Object.values(q.pages || {})) {
        if (!p.revisions) continue;
        let title = p.title;
        while (back[title] && !batch.includes(title)) title = back[title];
        const texto = p.revisions[0].slots.main['*'];
        if (/^\s*\{\{\s*historical/i.test(texto)) { (out['*retiradas'] = out['*retiradas'] || []).push(title); continue; }
        const objs = objectivesFrom(texto);
        if (objs.length) out[title] = objs;
      }
    }
    return out;
  }

  // "el primer BRDM" -> "cualquier BRDM" (para objetivos fundidos).
  const anyEs = (s) => s.replace(/\b(?:(?:el|la)\s+)?(?:primer|primera|primero|segundo|segunda|tercer|tercera|tercero|cuarto|cuarta|quinto|quinta|sexto|sexta|séptimo|séptima)\b/i, 'cualquier');

  function fixTask(t, wiki) {
    const objs = t.objectives;
    if (!wiki) return false;
    const opcionales = wiki.filter((w) => w[0] === '?');
    wiki = wiki.filter((w) => w[0] !== '?');
    if (wiki.length >= objs.length) return false;
    // Emparejamiento uno a uno por parecido; lo que sobra se funde (si la wiki dice "any") o se oculta.
    const pairs = [];
    objs.forEach((o, i) => wiki.forEach((w, j) => pairs.push({ i, j, s: sim(o.descEn, w) })));
    pairs.sort((a, b) => b.s - a.s);
    const byObj = {}, byWiki = {};
    for (const p of pairs) {
      if (p.s < 0.6 || p.i in byObj || p.j in byWiki) continue;
      byObj[p.i] = p.j;
      byWiki[p.j] = p.i;
    }
    for (const p of pairs) {
      if (p.s < 0.3 || p.i in byObj || p.j in byWiki) continue;
      byObj[p.i] = p.j;
      byWiki[p.j] = p.i;
    }
    const keep = [];
    objs.forEach((o, i) => {
      if (i in byObj) { keep.push(o); return; }
      let best = -1, bs = 0;
      wiki.forEach((w, j) => { const s = sim(o.descEn, w); if (s > bs) { bs = s; best = j; } });
      if (bs < 0.6 || !(best in byWiki) || !/\bany\b/i.test(wiki[best])) {
        if (opcionales.some((w) => sim(o.descEn, w) >= 0.6)) keep.push(o); // la wiki lo trae como opcional: se queda
        return; // no está en la wiki: se oculta
      }
      const main = objs[byWiki[best]];
      main.zones = [...(main.zones || []), ...(o.zones || [])];
      main.locs = [...(main.locs || []), ...(o.locs || [])];
      if (!/\bany\b/i.test(main.descEn || '')) main.desc = anyEs(main.desc);
      main.merged = true;
    });
    if (keep.length === objs.length) return false;
    t.objectives = keep;
    t.fixedFromWiki = true;
    return true;
  }

  function applyAll(D, wiki) {
    let n = 0;
    const fuera = new Set(wiki['*retiradas'] || []);   // ya no están en el juego; si algo vigente las pide, se quedan
    for (const t of Object.values(D.tasks)) if (!t.extra && fuera.has(t.nameEn) && !Object.values(D.tasks).some((x) => !fuera.has(x.nameEn) && x.prereqs.some((r) => r.task === t.id))) { delete D.tasks[t.id]; n++; }
    for (const t of Object.values(D.tasks)) if (!t.extra && fixTask(t, wiki[t.nameEn])) n++;
    return n;
  }

  // Aplica lo guardado al instante y, si tiene más de un día, lo vuelve a pedir a la wiki.
  // onUpdate se llama si la descarga nueva cambió algo.
  async function run(D, onUpdate) {
    const cached = TT.ls.get(CACHE_KEY, null);
    let n = cached ? applyAll(D, cached.data) : 0;
    if (cached && Date.now() - cached.time < MAX_AGE_MS) return n;
    try {
      const titles = [...new Set(Object.values(D.tasks).filter((t) => !t.extra && t.nameEn).map((t) => t.nameEn))];
      const data = await download(titles);
      TT.ls.set(CACHE_KEY, { time: Date.now(), data });
      const m = applyAll(D, data);
      if (m && onUpdate) onUpdate(m);
      n += m;
    } catch (e) {
      console.warn(TX('No pude revisar las misiones en la wiki'), e);
    }
    return n;
  }

  return { run };
})();
