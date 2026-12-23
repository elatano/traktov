// Pone TX`…` / TX('…') a los textos del código que tienen traducción en js/en.js y todavía no lo llevan.
// Uso: node --expose-internals idioma/envolver.js [--ver] archivo.js…
const { trozos, literales, RAIZ, fs, path } = require('./extraer.js');
global.window = global; global.TT = {}; eval(fs.readFileSync(path.join(RAIZ, 'js/en.js'), 'utf8'));
const clave = (s) => { const h = []; return s.replace(/⟦\d+⟧/g, (x) => { let i = h.indexOf(x); if (i < 0) i = h.push(x) - 1; return `{${i}}`; }).replace(/\s+/g, ' '); };
// Se usan también como nombres internos o para comparar: se traducen recién al mostrarlos, con TX(variable).
const NO = /^(o|Piso (\d|\{0\})|Sótano( \{0\})?|cubierta|Sin conectar|Conectado.*|Necesita permiso.*|Permiso denegado|es-CL)$/;
const ver = process.argv.includes('--ver');
for (const f of process.argv.slice(2).filter((x) => x !== '--ver')) {
  const ruta = path.join(RAIZ, f);
  let src = fs.readFileSync(ruta, 'utf8');
  const cambios = [];
  for (const l of literales(src, /^\s*import /m.test(src))) {
    if (l.tipo === 'r') continue;
    const ks = trozos(l.texto).map(([a, b]) => clave(l.texto.slice(a, b))).filter((k) => Object.prototype.hasOwnProperty.call(TT.en, k) && !NO.test(k));
    if (!ks.length) continue;
    const p = l.padre || {};
    if (p.type === 'TaggedTemplateExpression' || (p.type === 'CallExpression' && p.callee.name === 'TX')) continue;
    const mal = (p.type === 'Property' && l.campo === 'key') || (p.type === 'BinaryExpression' && /==/.test(p.operator)) || p.type === 'SwitchCase' || p.type === 'MemberExpression' || p.type === 'ImportDeclaration';
    if (mal || (ver && /^[a-z]+$/.test(l.texto))) console.log(mal ? 'NO ' : '   ', f + ':' + l.n.loc.start.line, src.slice(Math.max(0, l.n.start - 40), l.n.end + 15).replace(/\s+/g, ' '));
    if (mal) continue;
    if (l.tipo === 't') cambios.push([l.n.start, 'TX']);
    else cambios.push([l.n.start, 'TX('], [l.n.end, ')']);
  }
  if (ver) { console.log(f, cambios.length); continue; }
  for (const [i, t] of cambios.sort((a, b) => b[0] - a[0])) src = src.slice(0, i) + t + src.slice(i);
  fs.writeFileSync(ruta, src);
  console.log(f, cambios.length);
}
