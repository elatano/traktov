// Saca los textos visibles de los .js y .html. Uso: node --expose-internals idioma/extraer.js [archivo…]
const fs = require('fs'), path = require('path');
const acorn = require('internal/deps/acorn/acorn/dist/acorn');
const RAIZ = path.join(__dirname, '..');
// Un texto se parte en trozos: lo que va entre etiquetas y los atributos que se ven o se leen.
const ATR = /\b(title|placeholder|aria-label|alt|data-tip|label)="([^"]*)"/g;
function trozos(s) {
  const r = [];
  let i = 0;
  const texto = (a, b) => { const t = s.slice(a, b); if (/\p{L}/u.test(t.replace(/⟦\d+⟧/g, '').replace(/&\w+;/g, ''))) { const m = /^\s*/.exec(t)[0].length, n = /\s*$/.exec(t)[0].length; r.push([a + m, b - n]); } };
  const re = /<\/?[a-zA-Z!][^<>]*>/g;
  let m;
  while ((m = re.exec(s))) {
    texto(i, m.index);
    let q; ATR.lastIndex = 0;
    while ((q = ATR.exec(m[0]))) { const a = m.index + q.index + q[1].length + 2; if (/\p{L}/u.test(q[2].replace(/⟦\d+⟧/g, ''))) r.push([a, a + q[2].length]); }
    i = re.lastIndex;
  }
  texto(i, s.length);
  return r;
}
// Recorre el árbol y entrega cada literal y plantilla (con ⟦n⟧ donde va cada expresión).
function literales(src, modulo) {
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: modulo ? 'module' : 'script', locations: true, allowAwaitOutsideFunction: true });
  const out = [];
  (function ver(n, padre, campo) {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) return n.forEach((x) => ver(x, padre, campo));
    if (typeof n.type !== 'string') return;
    if (n.type === 'Literal' && typeof n.value === 'string') out.push({ n, tipo: 's', texto: n.value, padre, campo });
    if (n.type === 'Literal' && n.regex) out.push({ n, tipo: 'r', texto: n.raw, padre, campo });
    if (n.type === 'TemplateLiteral') out.push({ n, tipo: 't', texto: n.quasis.map((q, i) => q.value.cooked + (i < n.expressions.length ? `⟦${i}⟧` : '')).join(''), padre, campo });
    for (const k of Object.keys(n)) if (k !== 'loc' && k !== 'quasis') ver(n[k], n, k);
  })(ast, null, '');
  return out;
}
module.exports = { trozos, literales, RAIZ, fs, path };
if (require.main === module) {
  const COD = /^[\w$.:#\/\-\[\]=()>,*+@%!?&;|~^ ]*$/;
  const fichas = process.argv.slice(2);
  const todo = new Map();
  for (const f of fichas) {
    const src = fs.readFileSync(path.join(RAIZ, f), 'utf8');
    const L = f.endsWith('.html') ? [{ tipo: 's', texto: src.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)[\s\S]*?<\/\1>/g, ''), n: { loc: { start: { line: 0 } } } }] : literales(src, /^\s*import /m.test(src));
    for (const l of L) {
      if (l.tipo === 'r') { if (/[a-záéíóúñ]{5,}/i.test(l.texto)) console.error('REGEX', f, l.n.loc.start.line, l.texto.slice(0, 120)); continue; }
      if (l.padre && ['ImportDeclaration'].includes(l.padre.type)) continue;
      for (const [a, b] of trozos(l.texto)) {
        const t = l.texto.slice(a, b);
        const vis = /[áéíóúñü¿¡«»…·]/i.test(t) || / /.test(t.replace(/⟦\d+⟧/g, '').trim()) || /^[A-ZÁÉÍÓÚ][a-záéíóúñ]+/.test(t) || f.endsWith('.html');
        const k = (vis ? 'V' : 'c') + '|' + t;
        if (!todo.has(k)) todo.set(k, []);
        todo.get(k).push(f.replace('js/', '') + ':' + l.n.loc.start.line);
      }
    }
  }
  for (const [k, v] of todo) console.log(k[0], v[0] + (v.length > 1 ? '+' + (v.length - 1) : ''), JSON.stringify(k.slice(2)));
}
