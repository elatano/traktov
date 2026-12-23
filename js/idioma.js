// Idioma de la interfaz: español (original) o inglés. Los textos se escriben en español en el código,
// dentro de TX`…` o TX('…'); en inglés se buscan en js/en.js y, si falta uno, se ve en español.
//   TX`Faltan ${n} misiones`  -> clave «Faltan {0} misiones»
//   TX(texto)                 -> para textos que llegan armados (estados del programa, nombres de piso…)
// El HTML de las plantillas no va en las claves: se traduce lo que queda entre etiquetas y los atributos
// que se leen (title, placeholder…). Para revisar que no falte nada: node --expose-internals idioma/revisar.js
window.TT = window.TT || {};

window.TX = (() => {
  const remoto = new URLSearchParams(location.search);
  const guardado = (() => { try { return JSON.parse(localStorage.getItem('tt-settings')); } catch (e) { return null; } })();
  // Sin elegir: quien ya usaba Traktov sigue en español; la primera vez se toma el idioma de Windows.
  const elegido = remoto.get('lang') || (guardado ? guardado.lang || 'es' : null);
  const LANG = elegido === 'en' || (!elegido && !/^es/i.test(navigator.language || 'es')) ? 'en' : 'es';
  const EN = LANG === 'en' ? TT.en : null;
  document.documentElement.lang = LANG;

  const ATR = /\b(title|placeholder|aria-label|alt|data-tip|label)="([^"]*)"/g;
  const LETRA = /\p{L}/u;
  const lee = (k) => (Object.prototype.hasOwnProperty.call(EN, k) ? EN[k] : null);

  // Traduce un trozo (sin etiquetas). ⟦n⟧ = hueco de la plantilla; en la clave se numeran desde 0.
  function trozo(s) {
    if (!LETRA.test(s)) return s;
    const [, antes, medio, despues] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
    const huecos = [];
    const clave = medio.replace(/⟦\d+⟧/g, (h) => { let i = huecos.indexOf(h); if (i < 0) i = huecos.push(h) - 1; return `{${i}}`; }).replace(/\s+/g, ' ');
    const en = lee(clave);
    return en === null ? s : antes + en.replace(/\{(\d+)\}/g, (_, i) => huecos[i] || '') + despues;
  }
  function html(s) {
    let out = '', i = 0;
    for (const m of s.matchAll(/<\/?[a-zA-Z!][^<>]*>/g)) {
      out += trozo(s.slice(i, m.index)) + m[0].replace(ATR, (_, a, v) => `${a}="${trozo(v)}"`);
      i = m.index + m[0].length;
    }
    return out + trozo(s.slice(i));
  }

  // Textos que llegan ya armados («Piso 2», «Conectado · 5 archivos…»): se comparan con las claves con huecos.
  let moldes = null;
  const vistos = new Map();
  function armado(s) {
    if (vistos.has(s)) return vistos.get(s);
    if (!moldes) {
      moldes = Object.keys(EN).filter((k) => /\{\d\}/.test(k) && k.replace(/\{\d\}/g, '').replace(/[^\p{L}]/gu, '').length > 3)
        .sort((a, b) => b.length - a.length)
        .map((k) => [new RegExp('^' + k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\d\}/g, '([\\s\\S]+?)') + '$'), [...k.matchAll(/\{(\d)\}/g)].map((m) => m[1]), EN[k]]);
    }
    let r = s;
    for (const [re, orden, en] of moldes) {
      const m = re.exec(s);
      if (!m) continue;
      const v = {};
      orden.forEach((n, i) => { v[n] = m[i + 1]; });
      r = en.replace(/\{(\d)\}/g, (_, n) => (v[n] === undefined ? '' : v[n]));
      break;
    }
    if (vistos.size > 5000) vistos.clear();
    vistos.set(s, r);
    return r;
  }

  const partes = new WeakMap();
  function TX(s, ...v) {
    if (!Array.isArray(s) || !s.raw) {
      if (!EN || typeof s !== 'string' || !s) return s;
      const r = html(s);
      return r === s ? armado(s) : r;
    }
    if (!EN) return s.reduce((a, x, i) => a + v[i - 1] + x);
    let p = partes.get(s);
    if (!p) { p = html(s.reduce((a, x, i) => `${a}⟦${i - 1}⟧${x}`)).split(/⟦(\d+)⟧/); partes.set(s, p); }
    return p.reduce((a, x, i) => a + (i % 2 ? v[x] : x));
  }
  TX.lang = LANG;
  TX.en = !!EN;
  TX.local = EN ? 'en-GB' : 'es-CL';

  // Textos fijos de la página (index.html y hud.html).
  TX.pagina = (raiz) => {
    if (!EN) return;
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    const nodos = [];
    while (w.nextNode()) if (!/^(SCRIPT|STYLE)$/.test(w.currentNode.parentNode.nodeName)) nodos.push(w.currentNode);
    for (const n of nodos) { const t = trozo(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
    for (const el of raiz.querySelectorAll('[title],[placeholder],[aria-label],[alt]')) {
      for (const a of ['title', 'placeholder', 'aria-label', 'alt']) if (el.hasAttribute(a)) el.setAttribute(a, trozo(el.getAttribute(a)));
    }
  };
  // Datos propios que solo están en español: lugares de la Historia.
  TX.datos = () => {
    if (!EN || !TT.storySpots || TX.datos.hecho) return;
    TX.datos.hecho = true;
    for (const lista of Object.values(TT.storySpots.spots)) for (const sp of lista) {
      for (const k of ['name', 'where', 'note']) if (sp[k]) sp[k] = sp[k].split(' | ').map((x) => TX(x)).join(' | ');
    }
  };
  TX.pagina(document.body || document.documentElement);
  return TX;
})();
