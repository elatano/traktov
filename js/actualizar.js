// Aviso de versión nueva: aparece un botón arriba y, con un clic, el programa se baja, se reemplaza y se
// vuelve a abrir (backend/update.py). Nunca se actualiza sin que el usuario lo pida.
window.TT = window.TT || {};
TT.actualizar = (() => {
  const $ = (s) => document.querySelector(s);
  let st = null, reloj = 0;

  async function revisar() {
    st = await TT.remote.getJSON('/api/update').catch(() => null);
    const b = $('#b-actualizar');
    b.classList.toggle('hidden', !(st && st.newer));
    if (st && st.newer) b.textContent = `⬆ v${st.latest}`;
    if ($('#act-caja')) pintar();
  }
  function pintar() {
    const s = st, caja = $('#act-caja');
    if (!caja || !s) return;
    const ocupado = !!s.phase;
    const estado = s.phase === 'bajando' ? TX`Bajando… ${s.pct} %` : s.phase === 'instalando' ? TX('Instalando…') : s.phase === 'listo' ? TX('Listo. Traktov se cierra y se vuelve a abrir.') : s.error || '';
    $('#act-estado').textContent = estado;
    $('#act-estado').classList.toggle('mal', !!s.error);
    $('#act-barra').classList.toggle('hidden', !ocupado);
    $('#act-barra').value = s.phase === 'bajando' ? s.pct : 100;
    $('#act-ok').classList.toggle('hidden', !s.can);
    $('#act-ok').disabled = ocupado;
  }
  function abrir() {
    if (!st) return;
    $('#modal-body').innerHTML = TX`<div id="act-caja" class="sug"><h3>Hay una versión nueva: v${st.latest}</h3>
      <p>Tienes la v${st.current}. Se bajan ${st.mb} MB, Traktov se cierra y se vuelve a abrir solo. Tu progreso no se pierde.</p>
      <progress id="act-barra" class="hidden" max="100" value="0"></progress>
      <p id="act-estado" class="status" aria-live="polite"></p>
      <div class="row"><button id="act-ok" class="btn primary">Actualizar ahora</button><a class="btn" href="${st.page}" target="_blank" rel="noopener">Ver qué cambió</a></div></div>`;
    $('#modal').classList.remove('hidden');
    pintar();
  }
  async function empezar() {
    clearInterval(reloj);
    st = await TT.remote.postJSON('/api/update', {}).catch(() => st);
    pintar();
    reloj = setInterval(async () => {
      const s = await TT.remote.getJSON('/api/update').catch(() => null);
      if (!s) return;   // ya se está cerrando
      st = s; pintar();
      if (!s.phase) clearInterval(reloj);
    }, 500);
  }
  document.addEventListener('click', (e) => {
    if (!e.target.closest) return;
    if (e.target.closest('#b-actualizar')) abrir();
    else if (e.target.closest('#act-ok')) empezar();
  });
  // Al abrir y luego cada 3 horas, por si Traktov queda abierto todo el día.
  function iniciar() { revisar(); setInterval(revisar, 3 * 3600 * 1000); }
  return { iniciar, revisar, abrir };
})();
