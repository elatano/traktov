// Ventanas del mapa que se arrastran: Pisos, Ruta, Qué llevar y Misiones salen de la columna derecha y quedan
// donde las suelten; el cartel de posición también se mueve. La Leyenda tiene su propio arrastre en app.js.
// Todas cambian de tamaño desde sus bordes (doble clic en un borde: tamaño original).
// Posiciones y tamaños se guardan, y una ventana nunca queda fuera del área del mapa.
window.TT = window.TT || {};
TT.paneles = (() => {
  const $ = (s) => document.querySelector(s);
  const ORDEN = ['floors', 'ruta', 'pack', 'quests'];
  const MARGEN = 6, MINIMO = 270;
  let zona, columna, sueltos, cartel, arrastre = null, frente = 1, sinClic = false;
  const TIRADORES = ['o', 'e', 's', 'so', 'se'].map((l) => TX`<i class="pz pz-${l}" data-pz="${l}" title="Arrastra para cambiar el tamaño · doble clic: tamaño original"></i>`).join('');
  const ANCHO = 190, ALTO = 96;
  let estira = null;
  const tallas = () => (TT.settings.panelSize = TT.settings.panelSize || {});
  const guardado = () => (TT.settings.panelPos = TT.settings.panelPos || {});
  // En el celular las ventanas quedan en su lugar: ahí no sobra pantalla para moverlas.
  const movil = () => document.body.classList.contains('remote') || window.innerWidth <= 700;
  const panel = (k) => document.querySelector(`[data-panel="${k}"]`);
  const acotar = (v, tope) => Math.min(Math.max(MARGEN, v), Math.max(MARGEN, tope));

  const ventana = (k) => (k === 'legend' ? $('#m-legend') : k === 'cartel' ? cartel : panel(k));
  const enColumna = (el) => el.parentElement === columna;
  // Pone el ancho y el alto elegidos. En la columna el ancho es uno solo para todas; plegada, manda la cabecera.
  function talla(k) {
    const el = ventana(k), t = movil() ? {} : tallas()[k] || {};
    if (!el || !zona) return;
    const tope = Math.max(ANCHO, zona.clientWidth - 2 * MARGEN);
    el.style.width = t.w && !enColumna(el) ? Math.min(t.w, tope) + 'px' : '';
    if (k === 'cartel') el.style.maxWidth = t.w ? 'none' : '';
    el.classList.toggle('con-alto', !!t.h);
    if (t.h) el.style.setProperty('--alto', t.h + 'px'); else el.style.removeProperty('--alto');
  }
  function tallaColumna() {
    const w = !movil() && tallas().columna;
    columna.style.width = w ? Math.min(w, Math.max(ANCHO, zona.clientWidth - 20)) + 'px' : '';
    columna.classList.toggle('con-altos', !movil() && ORDEN.some((k) => (tallas()[k] || {}).h && enColumna(panel(k))));
  }
  function olvidar(k) { delete tallas()[k]; }

  // Cambiar de lugar en la página reinicia las listas: se conserva por dónde iban.
  function mudar(el, destino, antes) {
    const listas = [...el.querySelectorAll('*')].filter((n) => n.scrollTop).map((n) => [n, n.scrollTop]);
    destino.insertBefore(el, antes || null);
    for (const [n, t] of listas) n.scrollTop = t;
  }
  function aColumna(k) {
    const el = panel(k);
    if (!el || el.parentElement === columna) return;
    el.style.cssText = '';
    const siguiente = ORDEN.slice(ORDEN.indexOf(k) + 1).map(panel).find((n) => n && n.parentElement === columna);
    mudar(el, columna, siguiente);
    talla(k);
  }
  function soltar(k, pos) {
    const el = panel(k);
    if (!el || !zona.clientWidth) return;
    if (el.parentElement !== sueltos) { el.style.zIndex = ++frente; mudar(el, sueltos); }
    talla(k);
    const alto = zona.clientHeight, plegado = el.classList.contains('collapsed');
    const x = acotar(pos.x, zona.clientWidth - (el.offsetWidth || 300) - MARGEN);
    const y = acotar(pos.y, alto - (plegado ? 44 : Math.min(MINIMO, alto / 2)));
    el.style.left = x + 'px'; el.style.top = y + 'px';
    el.style.maxHeight = Math.max(80, alto - y - MARGEN) + 'px';
  }
  function ponerCartel() {
    // El aviso se escribe de nuevo con cada posición: vuelve a ponerle los bordes.
    if (cartel.childNodes.length && !cartel.querySelector('.pz')) cartel.insertAdjacentHTML('beforeend', TIRADORES);
    const p = !movil() && guardado().cartel;
    talla('cartel');
    cartel.classList.toggle('movido', !!p);
    cartel.style.left = p ? acotar(p.x, zona.clientWidth - cartel.offsetWidth - MARGEN) + 'px' : '';
    cartel.style.top = p ? acotar(p.y, zona.clientHeight - cartel.offsetHeight - MARGEN) + 'px' : '';
  }
  function colocar() {
    if (!zona || !zona.clientWidth) return;
    for (const k of ORDEN) { const p = guardado()[k]; if (p && !movil()) soltar(k, p); else { aColumna(k); talla(k); } }
    tallaColumna();
    ponerCartel();
  }
  function devolver(k) { delete guardado()[k]; olvidar(k); TT.saveSettings(); colocar(); }

  // ---- Cambiar el tamaño ----
  const claveDe = (el) => (el.id === 'm-legend' ? 'legend' : el === cartel ? 'cartel' : el.dataset.panel);
  function agarrar(e, tirador) {
    const el = tirador.closest('[data-panel], #m-legend, #map-player'), k = claveDe(el), r = el.getBoundingClientRect(), z = zona.getBoundingClientRect();
    const pos = { x: Math.round(r.left - z.left), y: Math.round(r.top - z.top) };
    estira = { id: e.pointerId, el, k, lado: tirador.dataset.pz, x: e.clientX, y: e.clientY, w: r.width, h: r.height, pos, fija: enColumna(el), movio: false };
    e.preventDefault(); e.stopPropagation();
  }
  function estirar(e) {
    const s = estira, dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.movio && Math.hypot(dx, dy) < 3) return;
    if (!s.movio) {
      s.movio = true; s.el.classList.add('estirando'); document.body.classList.add('moviendo-panel', 'estirando-' + s.lado);
      // La Leyenda y el aviso parten pegados a un borde del mapa: al estirarlos quedan donde están.
      if (s.k === 'legend' && !TT.settings.legendPos) TT.settings.legendPos = { ...s.pos };
      if (s.k === 'cartel' && !guardado().cartel) guardado().cartel = { ...s.pos };
    }
    const t = (tallas()[s.k] = tallas()[s.k] || {});
    if (/[oe]$/.test(s.lado)) {
      const izq = s.lado.endsWith('o'), tope = s.fija ? zona.clientWidth - 20 : izq ? s.pos.x + s.w - MARGEN : zona.clientWidth - s.pos.x - MARGEN;
      const w = Math.round(Math.min(Math.max(ANCHO, s.w + (izq ? -dx : dx)), Math.max(ANCHO, tope)));
      if (s.fija) tallas().columna = w; else t.w = w;
      if (izq && !s.fija) { const p = { x: Math.round(s.pos.x + s.w - w), y: s.pos.y }; if (s.k === 'legend') TT.settings.legendPos = p; else guardado()[s.k] = p; }
    }
    if (s.lado.startsWith('s')) t.h = Math.round(Math.min(Math.max(ALTO, s.h + dy), Math.max(ALTO, zona.clientHeight - (s.fija ? 20 : s.pos.y + MARGEN))));
    acomodar(s.k);
  }
  function acomodar(k) { if (k === 'legend') TT.paneles.leyenda(); else colocar(); }
  function original(k, lado) {
    const t = tallas()[k] || {};
    if (/[oe]$/.test(lado)) { delete t.w; if (k !== 'legend' && k !== 'cartel' && enColumna(panel(k))) delete tallas().columna; }
    if (lado.startsWith('s')) delete t.h;
    TT.saveSettings(); acomodar(k);
  }

  function iniciar() {
    zona = $('#view-map .map-wrap'); columna = $('#m-dock'); cartel = $('#map-player');
    sueltos = document.createElement('div'); sueltos.id = 'm-sueltos'; columna.after(sueltos);
    for (const k of ORDEN) {
      const cab = panel(k).querySelector('.panel-head');
      cab.title = TX('Arrastra para mover · clic para plegar');
      cab.insertAdjacentHTML('afterbegin', '<span class="lg-grip">⠿</span>');
      cab.insertAdjacentHTML('afterend', TX`<button class="panel-volver" data-volver="${k}" title="Devolver a la columna" aria-label="Devolver a la columna">↩</button>`);
      panel(k).insertAdjacentHTML('beforeend', TIRADORES);
    }
    cartel.title = TX('Arrastra para mover · doble clic para devolverlo');

    zona.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('#m-sueltos [data-panel]');
      if (el) el.style.zIndex = ++frente;
      if (movil() || e.button) return;
      const tirador = e.target.closest('[data-pz]');
      if (tirador) return agarrar(e, tirador);
      const cab = e.target.closest('.panel-head'), deCartel = !cab && e.target.closest('#map-player') && !e.target.closest('button, a, input');
      if (!cab && !deCartel) return;
      const caja = cab ? cab.closest('[data-panel]') : cartel, r = caja.getBoundingClientRect();
      arrastre = { id: e.pointerId, caja, k: cab ? caja.dataset.panel : 'cartel', x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, movio: false };
    });
    // En la ventana y no en el panel: al salir de la columna el panel cambia de lugar en la página.
    window.addEventListener('pointermove', (e) => {
      if (estira && e.pointerId === estira.id) return estirar(e);
      const a = arrastre;
      if (!a || e.pointerId !== a.id) return;
      if (!a.movio && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 6) return;
      if (!a.movio) { a.movio = true; a.caja.classList.add('dragging'); document.body.classList.add('moviendo-panel'); }
      const z = zona.getBoundingClientRect(), pos = { x: Math.round(e.clientX - z.left - a.dx), y: Math.round(e.clientY - z.top - a.dy) };
      guardado()[a.k] = pos;
      if (a.k === 'cartel') ponerCartel(); else soltar(a.k, pos);
    });
    const fin = (e) => {
      const s = estira;
      if (s && e.pointerId === s.id) {
        estira = null;
        if (!s.movio) return;
        s.el.classList.remove('estirando'); document.body.classList.remove('moviendo-panel', 'estirando-' + s.lado);
        TT.saveSettings();
        sinClic = true; setTimeout(() => { sinClic = false; }, 0);
        return;
      }
      const a = arrastre;
      if (!a || e.pointerId !== a.id) return;
      arrastre = null;
      if (!a.movio) return;
      a.caja.classList.remove('dragging'); document.body.classList.remove('moviendo-panel');
      // Se guarda donde quedó de verdad, no donde apuntaba el mouse fuera del mapa.
      guardado()[a.k] = { x: parseFloat(a.caja.style.left) || 0, y: parseFloat(a.caja.style.top) || 0 };
      TT.saveSettings();
      sinClic = true; setTimeout(() => { sinClic = false; }, 0);   // soltar no debe plegar la ventana
    };
    window.addEventListener('pointerup', fin);
    window.addEventListener('pointercancel', fin);
    window.addEventListener('click', (e) => { if (sinClic) { e.stopPropagation(); e.preventDefault(); } }, true);
    zona.addEventListener('click', (e) => { const b = e.target.closest('[data-volver]'); if (b) devolver(b.dataset.volver); });
    zona.addEventListener('dblclick', (e) => { const t = e.target.closest('[data-pz]'); if (t) { e.stopPropagation(); original(claveDe(t.closest('[data-panel], #m-legend, #map-player')), t.dataset.pz); } }, true);
    cartel.addEventListener('dblclick', () => devolver('cartel'));
    new MutationObserver(ponerCartel).observe(cartel, { childList: true });
    // Cambia el tamaño de la ventana, se abre la pestaña Mapa o aparece el cartel: todo sigue dentro.
    new ResizeObserver(colocar).observe(zona);
    new ResizeObserver(ponerCartel).observe(cartel);
    colocar();
  }
  return { iniciar, colocar, talla, olvidar, TIRADORES, leyenda: () => {} };
})();
