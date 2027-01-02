// Avisa qué textos visibles en español quedaron sin TX o sin traducción en js/en.js.
// Uso (desde la carpeta del proyecto): node --expose-internals idioma/revisar.js
const { trozos, literales, RAIZ, fs, path } = require('./extraer.js');
global.window = global; global.TT = {}; eval(fs.readFileSync(path.join(RAIZ, 'js/en.js'), 'utf8'));
const tiene = (k) => Object.prototype.hasOwnProperty.call(TT.en, k);
const clave = (s) => { const h = []; return s.replace(/⟦\d+⟧/g, (x) => { let i = h.indexOf(x); if (i < 0) i = h.push(x) - 1; return `{${i}}`; }).replace(/\s+/g, ' '); };
const ESP = /[áéíóúñ¿¡«»]|\b(de|del|la|las|el|los|un|una|en|con|sin|para|por|que|se|no|tu|tus|este|esta|hay|más|ya|al|si|nivel|misiones|ítems|puntos|pasos|mapa)\b/i;
const FUERA = new Set(['mapa3d-ruta.js', 'idioma.js', 'en.js', 'storyes.js', 'storyspots.js', 'extraquests.js', 'salidas.js', 'aldia.js', 'llevar.js']);
// Nombres internos y estados: se traducen al mostrarlos, con TX(variable).
const INTERNO = /^(o|se|Piso (\d|\{0\})|Sótano( \{0\})?|Sin conectar|Conectado.*|Necesita permiso.*|Permiso denegado|séptim)$|^[a-z\d.:[\]-]+$/;
let n = 0;
const di = (f, l, que, t) => { n++; console.log(`${f}:${l} ${que} ${JSON.stringify(t.slice(0, 160))}`); };
for (const f of ['index.html', ...fs.readdirSync(path.join(RAIZ, 'js')).filter((x) => x.endsWith('.js') && !FUERA.has(x)).map((x) => 'js/' + x)]) {
  const src = fs.readFileSync(path.join(RAIZ, f), 'utf8');
  if (f.endsWith('.html')) {
    const s = src.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)[\s\S]*?<\/\1>/g, '');
    for (const [a, b] of trozos(s)) { const k = clave(s.slice(a, b)); if (!tiene(k) && k !== 'Español' && ESP.test(k)) di(f, 0, 'sin traducir', k); }
    continue;
  }
  for (const l of literales(src, /^\s*import /m.test(src))) {
    if (l.tipo === 'r') continue;
    const p = l.padre || {}, conTX = p.type === 'TaggedTemplateExpression' ? p.tag.name === 'TX' : p.type === 'CallExpression' && p.callee.name === 'TX';
    for (const [a, b] of trozos(l.texto)) {
      const k = clave(l.texto.slice(a, b));
      if (conTX && !tiene(k)) { if (/\p{L}{2}/u.test(k) && ESP.test(k)) di(f, l.n.loc.start.line, 'sin traducir', k); }
      else if (!conTX && !INTERNO.test(k) && !(f.endsWith('palancas.js') && p.type === 'Property' && p.key.type === 'Literal') && (ESP.test(k) || tiene(k))) di(f, l.n.loc.start.line, 'sin TX', k);
    }
  }
}
const { spots } = (eval(fs.readFileSync(path.join(RAIZ, 'js/storyspots.js'), 'utf8')), TT.storySpots);
for (const s of new Set(Object.values(spots).flat().flatMap((x) => [x.name, x.where, x.note]).filter(Boolean).flatMap((x) => x.split(' | ')))) if (!tiene(s)) di('js/storyspots.js', 0, 'sin traducir', s);
console.log(n ? `${n} por revisar` : 'Todo traducido');
