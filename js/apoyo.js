// Apariencia, apoyo al proyecto y avisos (tarjetas de la pestaña Sincronizar). Donar es opcional: todas las
// funciones son gratis y lo único que desbloquea un código de donante son colores y el nombre junto al título.
window.TT = window.TT || {};
TT.apoyo = (() => {
  const ENLACE = '';   // página para donar; vacío = todavía no se ofrece
  const CLAVE = {"kty":"EC","crv":"P-256","x":"A08F6AuliJUZhyvzSv05yVKqq4bZiHUYV5nsp8tfJwI","y":"ifdQ6bmuMTwKyQGq2o7H9iMLOJpR17xHE0lvRe0bj_M"};
  // [nombre, color claro, medio y oscuro]
  const TEMAS = {
    acero: [TX('Acero')],
    cobre: [TX('Cobre'), '#f2cdb0', '#d08a5a', '#8f532d'],
    oliva: [TX('Oliva'), '#dfe6bd', '#a3b169', '#66733a'],
    hielo: [TX('Hielo'), '#d2eefa', '#7dbfdc', '#3f7f9d'],
    carmesi: [TX('Carmesí'), '#f6c9c6', '#d0706a', '#8c3833'],
  };
  const $ = (s) => document.querySelector(s);
  let donante = '';

  function aplicar() {
    const id = donante && TEMAS[TT.settings.tema] ? TT.settings.tema : 'acero', [, a, b, c] = TEMAS[id], r = document.documentElement.style;
    for (const k of ['--accent', '--accent2', '--chrome']) r.removeProperty(k);
    if (a) {
      r.setProperty('--accent', b); r.setProperty('--accent2', c);
      r.setProperty('--chrome', `linear-gradient(180deg, ${a} 0%, ${b} 45%, ${b} 60%, ${a} 100%)`);
    }
    const t = $('#marca-donante');
    if (t) { t.textContent = donante; t.classList.toggle('hidden', !donante); }
  }
  const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (x) => x.charCodeAt(0));
  async function leer(codigo) {
    try {
      const [n, f] = String(codigo || '').trim().split('.');
      if (!n || !f || !crypto.subtle) return '';
      const k = await crypto.subtle.importKey('jwk', CLAVE, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      return (await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, bytes(f), bytes(n))) ? new TextDecoder().decode(bytes(n)) : '';
    } catch (e) { return ''; }
  }
  function pintar() {
    const caja = $('#s-apoyo');
    if (!caja) return;
    caja.classList.toggle('hidden', !ENLACE && !donante);
    const id = TT.settings.tema || 'acero';
    $('#s-temas').innerHTML = Object.entries(TEMAS).map(([k, [n, , b]]) => `<button data-tema="${k}" class="${k === (donante ? id : 'acero') ? 'active' : ''}" ${k !== 'acero' && !donante ? 'disabled' : ''}><i style="background:${b || '#c8d2dc'}"></i>${n}</button>`).join('');
    $('#s-donar').classList.toggle('hidden', !ENLACE);
    if (ENLACE) $('#s-donar').href = ENLACE;
    $('#s-codigo-fila').classList.toggle('hidden', !!donante);
    $('#s-codigo-res').textContent = donante ? TX`Gracias por apoyar el proyecto, ${donante}.` : '';
  }
  async function probar(codigo) {
    const n = await leer(codigo);
    if (n) { donante = n; TT.settings.codigoDonante = codigo.trim(); TT.saveSettings(); }
    aplicar(); pintar();
    return !!n;
  }
  document.addEventListener('click', async (e) => {
    if (e.target.closest && e.target.closest('[data-recargar]')) return location.reload();
    const b = e.target.closest && e.target.closest('[data-tema]');
    if (b) { TT.settings.tema = b.dataset.tema; TT.saveSettings(); aplicar(); pintar(); return; }
    if (e.target.id === 's-codigo-ok' && !(await probar($('#s-codigo').value))) $('#s-codigo-res').textContent = TX('Ese código no es válido. Revisa que esté completo.');
  });
  document.addEventListener('DOMContentLoaded', () => probar(TT.settings.codigoDonante));
  return { probar, aplicar };
})();
