// Botón «Sugerencias» de la barra de arriba: el usuario escribe una idea o un error y se abre GitHub con el
// mensaje armado. Nada se envía solo; a quien mantiene el proyecto le llega el aviso de GitHub a su correo.
window.TT = window.TT || {};
TT.sugerencias = (() => {
  const REPO = 'https://github.com/elatano/traktov';
  const LARGO = 1500;   // más texto no cabe en la dirección que recibe GitHub
  const $ = (s) => document.querySelector(s);
  let tipo = 'error', texto = '';   // se guardan por si cierra la ventana sin enviar

  function armar() {
    const t = texto.trim(), linea = t.split('\n')[0];
    const titulo = `[${tipo === 'error' ? TX('Error') : TX('Sugerencia')}] ${linea.length > 80 ? linea.slice(0, 79).trimEnd() + '…' : linea}`;
    const cuerpo = `${t}\n\n---\nTraktov v${TT.version || '?'} · ${TX.lang}`;
    return { titulo, cuerpo, url: `${REPO}/issues/new?title=${encodeURIComponent(titulo)}&body=${encodeURIComponent(cuerpo)}` };
  }
  function refrescar() {
    const vacio = !texto.trim(), a = $('#sug-enviar');
    document.querySelectorAll('[data-sug]').forEach((b) => { b.classList.toggle('active', b.dataset.sug === tipo); b.setAttribute('aria-pressed', b.dataset.sug === tipo); });
    $('#sug-texto').placeholder = tipo === 'error'
      ? TX('Qué pasó, en qué pestaña o mapa, y qué esperabas ver')
      : TX('Qué te gustaría que hiciera o que cambiara');
    a.classList.toggle('off', vacio);
    a.setAttribute('aria-disabled', vacio);
    if (vacio) a.removeAttribute('href'); else a.href = armar().url;
  }
  function abrir() {
    $('#modal-body').innerHTML = TX`<div class="sug"><h3>Sugerencias y errores</h3>
      <div class="seg"><button data-sug="error">Encontré un error</button><button data-sug="idea">Tengo una idea</button></div>
      <textarea id="sug-texto" rows="7" maxlength="${LARGO}" aria-label="Tu mensaje"></textarea>
      <p class="muted small">Se abre GitHub con tu mensaje listo y ahí lo confirmas. Necesitas una cuenta de GitHub, que es gratis. El mensaje es público: no pongas datos personales.</p>
      <div class="row"><a id="sug-enviar" class="btn primary" target="_blank" rel="noopener">Continuar en GitHub</a><a class="btn" href="${REPO}/issues" target="_blank" rel="noopener">Ver lo que ya reportaron</a></div></div>`;
    $('#modal').classList.remove('hidden');
    $('#sug-texto').value = texto;
    refrescar();
    $('#sug-texto').focus();
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest) return;
    if (e.target.closest('#b-sugerencias')) return abrir();
    const b = e.target.closest('[data-sug]');
    if (b) { tipo = b.dataset.sug; refrescar(); }
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'sug-texto') { texto = e.target.value; refrescar(); } });
  return { abrir, armar };
})();
