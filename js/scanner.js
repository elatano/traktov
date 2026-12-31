// Lee una captura de la pantalla de Tareas del juego (OCR con Tesseract.js, todo en tu PC)
// y reconoce qué misiones aparecen. Trabaja sobre una imagen: no toca el juego.
window.TT = window.TT || {};

TT.scanner = (() => {
  const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  let workerPromise = null;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error(TX('No pude cargar el motor de OCR')));
      document.head.appendChild(s);
    });
  }

  async function worker(onStatus) {
    if (!workerPromise) {
      workerPromise = (async () => {
        if (!window.Tesseract) await loadScript(TESSERACT_URL);
        onStatus(TX('Preparando el lector de texto (la primera vez descarga ~15 MB)…'));
        return Tesseract.createWorker(['eng', 'spa']);
      })();
      workerPromise.catch(() => { workerPromise = null; });
    }
    return workerPromise;
  }

  // El texto del juego es claro sobre fondo oscuro: lo invertimos, pasamos a gris y ampliamos.
  async function prepare(blob) {
    const bmp = await createImageBitmap(blob);
    const scale = bmp.width < 2200 ? 2 : 1;
    const c = document.createElement('canvas');
    c.width = bmp.width * scale;
    c.height = bmp.height * scale;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, c.width, c.height);
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const v = g > 110 ? 0 : 255;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  function similarity(a, b) {
    if (a === b) return 1;
    const m = a.length, n = b.length;
    if (!m || !n) return 0;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return 1 - prev[n] / Math.max(m, n);
  }

  // Cada fila de la pantalla de Tareas empieza por el nombre de la misión.
  function matchTasks(text) {
    const names = [];
    // Misiones repetidas con el mismo nombre (una por facción, o dos versiones): primero la de la facción del jugador y la que tiene marcada.
    const orden = { active: 0, completed: 1, available: 2 };
    const puesto = (t) => (TT.logic.factionOk(t) ? orden[TT.logic.taskStatus(t)] ?? 3 : 9);
    for (const t of Object.values(TT.D.tasks).map((x) => [puesto(x), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1])) {
      // En el juego todas las «Nuevo Comienzo» se llaman igual: vale la del prestigio en que va el jugador.
      if (t.prestigio && (TT.progress.tasks[t.id] === 'completed' || !t.prereqs.every(TT.logic.prereqMet))) continue;
      for (const raw of [t.name, t.nameEn]) {
        const n = norm(t.prestigio ? raw.replace(/\s*\(.*$/, '') : raw);
        if (n.length >= 4 && !names.some((x) => x.n === n && x.id === t.id)) names.push({ id: t.id, n });
      }
    }
    const found = new Map(); // taskId -> score
    for (const line of text.split('\n').map(norm).filter((l) => l.length >= 4)) {
      // El ícono de la izquierda de cada fila a veces se lee como letras sueltas ("-A Gloria al PCUS",
      // "@ EI Poder…"): se prueba también la línea sin esas palabras cortas del comienzo.
      const starts = [line];
      const words = line.split(' ');
      for (let k = 1; k <= 2 && k < words.length && words[k - 1].length <= 2; k++) starts.push(words.slice(k).join(' '));
      let best = null;
      for (const { id, n } of names) {
        // Una fila de la lista es solo el nombre (más algún resto del ícono): no vale un nombre que
        // aparece dentro de una frase larga, como "un poco de reconocimiento" en la descripción.
        const fits = starts.filter((s) => s.length <= n.length + 6);
        if (!fits.length) continue;
        let score = 0;
        if (fits.some((s) => (' ' + s + ' ').includes(' ' + n + ' '))) score = 1;
        else if (n.length >= 7) score = Math.max(...fits.map((s) => similarity(n, s.slice(0, n.length))));
        if (score >= 0.84 && (!best || score > best.score || (score === best.score && n.length > best.len))) best = { id, score, len: n.length };
      }
      if (best && (!found.has(best.id) || found.get(best.id) < best.score)) found.set(best.id, best.score);
    }
    return [...found.entries()].map(([id, score]) => ({ id, score }));
  }

  // Con el programa Traktov abierto se usa el lector de texto de Windows, que lee mucho mejor
  // la letra del juego; si no, Tesseract.js en el navegador.
  async function readText(blob, onStatus) {
    if (TT.remote && TT.remote.hasBackend() && !TT.remote.isRemote) {
      try {
        const r = await fetch('/api/ocr', { method: 'POST', body: blob });
        if (r.ok) return (await r.json()).lines.join('\n');
      } catch (e) { /* se avisa abajo */ }
      // Con el programa no se baja otro lector de internet.
      throw new Error(TX('el lector de texto de Windows no pudo leerla. Revisa que tu idioma tenga «Reconocimiento óptico de caracteres» en Configuración → Idioma'));
    }
    const w = await worker(onStatus);
    const { data } = await w.recognize(await prepare(blob));
    return data.text;
  }

  async function scan(blobs, onStatus = () => {}) {
    const all = new Map();
    let i = 0;
    for (const blob of blobs) {
      i++;
      onStatus(TX`Leyendo imagen ${i} de ${blobs.length}…`);
      const text = await readText(blob, onStatus);
      for (const m of matchTasks(text)) {
        if (!all.has(m.id) || all.get(m.id).score < m.score) all.set(m.id, m);
      }
    }
    return [...all.values()];
  }

  return { scan, matchTasks };
})();
