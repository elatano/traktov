// Objetivos: el jugador elige algo que quiere conseguir (un final, Kappa, el acceso a Lightkeeper, comprar o
// fabricar un ítem, desbloquear un comerciante o un módulo del Hideout, o una misión) y Traktov calcula
// qué misiones le faltan para llegar, cuáles puede hacer ya y qué más le falta (nivel, lealtad, Hideout).
// Los finales salen del capítulo de Historia «The Ticket» de la wiki oficial (escapefromtarkov.fandom.com,
// CC BY-SA): pasos resumidos y traducidos, con los requisitos que la app puede comprobar.
window.TT = window.TT || {};

TT.goals = (() => {
  const L = () => TT.logic;

  // case: qué hizo el jugador con el maletín blindado en «Falling Skies» ('' = todavía no decide).
  // Cada paso puede depender de esa decisión (if: 'kept' | 'gave').
  const COMMON_PRE = [
    { t: 'Termina el capítulo «Tour». Durante Tour, pregúntale a Mechanic por el avión caído: eso abre «Falling Skies».' },
    { t: '«Falling Skies» pide Prapor LL2. Al final decides si te quedas el maletín blindado o se lo das a Prapor. Es definitivo y cambia lo que piden los finales (elígelo arriba, en esta tarjeta).' },
    { t: 'Centro de Inteligencia nivel 1 para empezar «The Ticket».' },
    { if: 'gave', t: 'Como le diste el maletín a Prapor: busca el campamento de su gente en Lighthouse, gánate el acceso a Lightkeeper (cadena «Hacia la Luz») y mantén buena relación con él, entrégale 3 materiales «Carpetas Azules» de TerraGroup, lanza una bengala amarilla frente a la entrada principal de ULTRA y elimina 15 objetivos en una sola incursión en Interchange.' },
    { t: 'Abre el maletín: consigue el «boleto» (la tarjeta RFID de Kruglov), pídele ayuda a Mechanic y consigue el inhibidor de señales experimental (el acceso a The Lab es opcional).' },
  ];
  const ACCEPT = [
    { t: 'Acepta la oferta de Kerman.' },
    { t: 'Activa la tarjeta RFID: consigue la tarjeta maestra del laboratorio y el dispositivo de cifrado RFID, y entrégale 40 Bitcoins físicos a Mechanic (la Granja de Bitcoins y la Energía Solar son opcionales en esta parte).' },
    { t: 'Ve a la entrada del puerto de Terminal y pasa la tarjeta por el lector del intercomunicador.' },
  ];
  const EVIDENCE = [
    { t: 'Acepta buscar pruebas contra TerraGroup para Kerman y sube el Centro de Inteligencia a nivel 3.' },
  ];
  const TERMINAL = { t: 'Final común: en Terminal, entre las 21:00 y las 06:00, usa el intercomunicador con lo que corresponda a tu final, sigue el camino de la izquierda, pasa el control de seguridad y escapa.' };

  const ENDINGS = [
    {
      id: 'savior', name: 'Savior', es: 'Por la humanidad', icon: '🕊',
      blurb: 'Confías en Kerman y le entregas las pruebas contra TerraGroup.',
      // Las 9 pruebas mayores (bastan 8) salen de estos capítulos; la de Batya está en la zona cerrada de Lightkeeper.
      story: ['Tour', 'Falling Skies', 'They Are Already Here', 'The Unheard', 'Accidental Witness', 'Blue Fire', 'Boreas', 'The Labyrinth', 'Batya', 'The Ticket'],
      hideout: [['intelligence-center', 1], ['intelligence-center', 3], ['solar-power', 1]],
      optHideout: [['bitcoin-farm', 1]],
      traders: [['prapor', 2]],
      lkIfGave: true,
      steps: [...COMMON_PRE, ...ACCEPT, ...EVIDENCE,
        { t: 'Entrégale a Kerman 8 de las 9 pruebas mayores de TerraGroup (las 36 menores son opcionales). Salen de: «Accidental Witness» (cinta en un macetero del escondite de Kozlov, Shoreline), «Batya» (zona cerrada de Lightkeeper, Lighthouse), «Blue Fire» (especificación del Ítem #1156, Streets, con la llave del auto de Rus Post), «Boreas» (datos del archivo del Icebreaker, por correo tras ayudar a Mechanic), «The Labyrinth» (informe en la orilla junto al muelle, Shoreline), «The Unheard» (dos: documento del Alcaide en Streets y el informe del catalizador en Factory), «They Are Already Here» (especificaciones ARRS, por correo al terminar el capítulo) y la transcripción con la Sra. A. (caja fuerte del departamento Cardinal en Streets, con la tarjeta negra del Lab). Pide Centro de Inteligencia 3 para entregarlas.' },
        { t: 'Fence: llega a 4.0 de reputación, cumple sus encargos y no bajes de 4.0. Extrae por Friendship Bridge (Co-Op) en Woods y por Scav Lands (Co-Op) en Reserve (en PvE: elimina 5 PMC sin matar Scavs, en Interchange y en Shoreline).' },
        { t: 'Llega a 0.4 de reputación con el conductor del BTR.' },
        { t: 'Energía Solar nivel 1.' },
        { t: 'En Terminal tienes que llevar el contenedor Alpha-1 con las pruebas de TerraGroup.' },
        TERMINAL],
    },
    {
      id: 'debtor', name: 'Debtor', es: 'Escapaste, pero no de ti mismo', icon: '⚓',
      blurb: 'Aceptas la oferta de Kerman pero no le entregas las pruebas: terminas en deuda con Lightkeeper.',
      story: ['Tour', 'Falling Skies', 'The Ticket'],
      hideout: [['intelligence-center', 1], ['intelligence-center', 3]],
      optHideout: [['bitcoin-farm', 1]],
      traders: [['prapor', 2]],
      lk: true,
      steps: [...COMMON_PRE, ...ACCEPT, ...EVIDENCE,
        { t: 'No le entregues más de 2 pruebas mayores a Kerman y pregúntales a los comerciantes cómo salir de Tarkov.' },
        { t: 'Lightkeeper (necesitas acceso a él): entrégale un pendrive militar con los datos topográficos (documentos en Lighthouse, Woods, Customs, Ground Zero y Factory), elimina 30 PMC en Woods y entrégale 100 placas de PMC.' },
        { t: 'Esconde 6 amuletos en el cuarto de su escondite en Lighthouse: salen del cuarto 314 de Customs, de los dos cuartos marcados de Streets y de los tres de Reserve (RB-VO, RB-PKPM y RB-BK).' },
        TERMINAL],
    },
    {
      id: 'fallen', name: 'Fallen', es: 'Caer en la oscuridad', icon: '🌑',
      blurb: 'Aceptas la oferta de Kerman pero te niegas a buscar pruebas: terminas con Prapor.',
      story: ['Tour', 'Falling Skies', 'The Ticket'],
      hideout: [['intelligence-center', 1], ['solar-power', 1]],
      optHideout: [['bitcoin-farm', 1]],
      traders: [['prapor', 2]],
      lkIfGave: true,
      kappaOpt: 'kept',
      steps: [...COMMON_PRE, ...ACCEPT,
        { t: 'Niégate a buscar pruebas contra TerraGroup y pregúntales a los comerciantes cómo salir de Tarkov.' },
        { if: 'kept', t: 'Como te quedaste el maletín, Prapor te pide antes: 50 electrónicos militares o avanzados, un contenedor seguro Theta, Epsilon o Kappa, y 40 kits de reparación de armas y armaduras con la durabilidad completa.' },
        { t: 'Entrégale a Prapor el maletín con carga peligrosa y 1.000.000 de dólares, espera su información y recoge el pendrive con sus códigos hash.' },
        { t: 'Energía Solar nivel 1.' },
        TERMINAL],
    },
    {
      id: 'survivor', name: 'Survivor', es: 'Y sobreviviste', icon: '🏃',
      blurb: 'Rechazas la oferta de Kerman y escapas solo, con ayuda de Prapor.',
      story: ['Tour', 'Falling Skies', 'The Ticket'],
      hideout: [['intelligence-center', 1]],
      optHideout: [],
      traders: [['prapor', 2]],
      lkIfGave: true,
      kappaOpt: 'kept',
      steps: [...COMMON_PRE,
        { t: 'Rechaza la oferta de Kerman. Ve a la entrada del puerto de Terminal, pasa la tarjeta activada por el intercomunicador y habla con Prapor.' },
        { if: 'gave', t: 'Como le diste el maletín a Prapor: entrégale 300.000.000 de rublos.' },
        { if: 'kept', t: 'Como te quedaste el maletín: entrégale 500.000.000 de rublos y cumple a tiempo sus tareas (guardar en un SSD las 4 carpetas de pruebas de TerraGroup, eliminar 50 objetivos en Streets y 4 PMC en una sola incursión). Si no alcanzas, te pide un contenedor seguro Kappa.' },
        TERMINAL],
    },
  ];

  const LK_QUEST = 'To the Light - Getting Acquainted';

  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const task = (id) => TT.D.tasks[id];
  const byEn = (en) => Object.values(TT.D.tasks).find((t) => (t.nameEn || '').toLowerCase() === en.toLowerCase());
  const traderBy = (norm) => Object.values(TT.D.traders).find((t) => t.normalizedName === norm);
  const stationBy = (norm) => TT.D.hideout.find((s) => s.normalizedName === norm);
  const itemName = (id) => (TT.D.items[id] ? TT.D.items[id].n : id);
  const traderName = (id) => (TT.D.traders[id] || {}).name || '?';
  const stationName = (id) => (TT.D.hideout.find((s) => s.id === id) || {}).name || '?';

  function choice() {
    return (TT.progress.goalChoice || {}).case || '';
  }
  function setChoice(v) {
    TT.progress.goalChoice = Object.assign({}, TT.progress.goalChoice, { case: v });
    TT.saveProgress();
  }

  function list() {
    return (TT.progress.goals || []).filter((k) => resolve(k));
  }
  function add(key) {
    const g = TT.progress.goals || [];
    if (!g.includes(key)) TT.progress.goals = [...g, key];
    TT.saveProgress();
  }
  function remove(key) {
    TT.progress.goals = (TT.progress.goals || []).filter((k) => k !== key);
    TT.saveProgress();
  }

  // Misión que desbloquea a un comerciante (por ejemplo, Jaeger), si hay una.
  function traderUnlockQuest(traderId) {
    return Object.values(TT.D.tasks).find((t) => (t.unlocks || []).some((u) => u.kind === 'trader' && u.trader === traderId));
  }

  // Qué pide cada objetivo: misiones a terminar, módulos del Hideout, lealtad y capítulos de Historia.
  function resolve(key) {
    const [kind, a, b] = key.split(':');
    if (kind === 'end') {
      const e = ENDINGS.find((x) => x.id === a);
      if (!e) return null;
      const c = choice();
      const lk = byEn(LK_QUEST);
      const targets = [];
      const optTargets = [];
      if (lk && (e.lk || (e.lkIfGave && c === 'gave'))) targets.push(lk.id);
      else if (lk && e.lkIfGave && !c) optTargets.push({ id: lk.id, why: 'solo si le das el maletín a Prapor' });
      const collector = byEn('Collector') || byEn('The Collector');
      if (collector && e.kappaOpt && (c === e.kappaOpt || !c)) optTargets.push({ id: collector.id, why: e.id === 'survivor' ? 'solo si te quedas el maletín y no alcanzas las tareas de Prapor' : 'una de las opciones de contenedor si te quedas el maletín' });
      const st = (list) => list.map(([n, lv]) => { const s = stationBy(n); return s && [s.id, lv]; }).filter(Boolean);
      return {
        key, kind, icon: e.icon, title: `Final ${e.name}`, sub: `«${e.es}» · ${e.blurb}`, ending: e,
        targets, optTargets,
        hideout: st(e.hideout), optHideout: st(e.optHideout),
        traders: e.traders.map(([n, lv]) => { const t = traderBy(n); return t && [t.id, lv]; }).filter(Boolean),
        story: e.story,
        steps: e.steps.filter((s) => !s.if || !c || s.if === c).map((s) => ({ t: s.t, cond: s.if && !c ? s.if : '' })),
      };
    }
    if (kind === 'kappa') {
      return { key, kind, icon: '🟦', title: 'Contenedor Kappa', sub: 'La misión «Collector» de Fence y todo lo que pide.', targets: Object.values(TT.D.tasks).filter((t) => t.kappa && L().factionOk(t)).map((t) => t.id),
        notes: [{ t: 'Además de las misiones y la lealtad, «Collector» pide karma Scav (reputación con Fence) de al menos +3.' }] };
    }
    if (kind === 'lk') {
      if (!Object.values(TT.D.tasks).some((t) => t.lightkeeper)) return null;
      return { key, kind, icon: '🗼', title: 'Misiones de Lightkeeper', sub: 'Todas las misiones que cuentan para Lightkeeper.', targets: Object.values(TT.D.tasks).filter((t) => t.lightkeeper && L().factionOk(t)).map((t) => t.id) };
    }
    if (kind === 'lkaccess') {
      const t = byEn(LK_QUEST);
      return t && { key, kind, icon: '🗼', title: 'Acceso a Lightkeeper', sub: 'Cadena «Hacia la Luz» de Mechanic: termina con el transmisor de radio decodificado para cruzar el puente.', targets: [t.id] };
    }
    if (kind === 'q') {
      const t = task(a);
      return t && { key, kind, icon: '📜', title: t.name, sub: `Misión de ${traderName(t.trader)}`, targets: [t.id] };
    }
    if (kind === 'offer' || kind === 'craft') {
      const t = task(a);
      const u = t && (t.unlocks || [])[Number(b)];
      if (!u) return null;
      const start = u.when === 'start';
      if (kind === 'offer') {
        return { key, kind, icon: '🛒', title: `Comprar ${itemName(u.item)}`, sub: `Con ${traderName(u.trader)} LL${u.level} · se desbloquea al ${start ? 'aceptar' : 'terminar'} «${t.name}»`, item: u.item,
          targets: [t.id], acceptOnly: start ? t.id : null, traders: [[u.trader, u.level]] };
      }
      return { key, kind, icon: '🛠', title: `Fabricar ${itemName(u.item)}`, sub: `En ${stationName(u.station)} nivel ${u.level} · se desbloquea al ${start ? 'aceptar' : 'terminar'} «${t.name}»`, item: u.item,
        targets: [t.id], acceptOnly: start ? t.id : null, hideout: [[u.station, u.level]] };
    }
    if (kind === 'trader') {
      const t = traderUnlockQuest(a);
      return t && { key, kind, icon: '🤝', title: `Desbloquear a ${traderName(a)}`, sub: `Se desbloquea al terminar «${t.name}»`, targets: [t.id] };
    }
    if (kind === 'hideout') {
      const s = TT.D.hideout.find((x) => x.id === a);
      return s && { key, kind, icon: '🏠', title: `${s.name} nivel ${b}`, sub: 'Módulo del Hideout', targets: [], hideout: [[s.id, Number(b)]] };
    }
    return null;
  }

  // Lo que ya está hecho aunque no esté marcado: las misiones que piden las activas o terminadas
  // (en el juego no se puede tener una misión sin haber hecho las anteriores).
  function impliedDone() {
    const out = new Set();
    const stack = [];
    for (const [id, s] of Object.entries(TT.progress.tasks)) {
      if (s === 'completed') out.add(id);
      if (s === 'completed' || s === 'active') stack.push(id);
    }
    while (stack.length) {
      const t = task(stack.pop());
      if (!t) continue;
      for (const r of t.prereqs) {
        if (r.anyOf || !r.status.includes('complete') || out.has(r.task)) continue;
        out.add(r.task);
        stack.push(r.task);
      }
    }
    return out;
  }

  // Misiones que faltan para llegar a las misiones objetivo (incluidas), con cuántas otras del camino
  // destraba cada una: las que más destraban son las más urgentes.
  function questPath(targets, acceptOnly) {
    const need = new Map(); // id -> ids de las misiones del camino que la piden
    const seen = new Set();
    const doneSet = impliedDone();
    const visit = (id, from) => {
      const t = task(id);
      if (!t || !L().factionOk(t)) return;
      const stored = TT.progress.tasks[id];
      if (doneSet.has(id)) return;
      if (stored === 'active' && id === acceptOnly) return;
      if (!need.has(id)) need.set(id, new Set());
      if (from) need.get(id).add(from);
      if (seen.has(id)) return;
      seen.add(id);
      if (stored === 'failed' || stored === 'active') return; // activa: lo anterior ya está hecho
      for (const r of t.prereqs) {
        if (r.anyOf) {
          const opts = r.anyOf.map((x) => task(x.task)).filter((x) => x && L().factionOk(x));
          if (opts.some((x) => doneSet.has(x.id))) continue;
          if (opts.length) visit(opts[0].id, id);
          continue;
        }
        if (r.status.includes('complete') || r.status.includes('active')) visit(r.task, id);
      }
      for (const tr of t.traderReqs) {
        // Comerciante que hay que desbloquear con una misión (Jaeger), si no se sabe que ya lo tiene.
        if (tr.type !== 'level' || TT.progress.traders[tr.trader] != null) continue;
        const uq = traderUnlockQuest(tr.trader);
        if (uq) visit(uq.id, id);
      }
    };
    for (const id of targets) visit(id, null);
    const unblocks = (id) => {
      const out = new Set();
      const stack = [...need.get(id)];
      while (stack.length) {
        const x = stack.pop();
        if (out.has(x)) continue;
        out.add(x);
        stack.push(...(need.get(x) || []));
      }
      return out.size;
    };
    return [...need.keys()].map((id) => ({ id, unblocks: unblocks(id) }));
  }

  // Niveles del Hideout que faltan, con los módulos que piden antes (en orden de construcción).
  function hideoutPath(reqs, optional) {
    const out = new Map();
    const add = (sid, lv, opt) => {
      const s = TT.D.hideout.find((x) => x.id === sid);
      if (!s) return;
      const cur = TT.progress.hideout[sid] || 0;
      for (let l = cur + 1; l <= lv; l++) {
        const k = sid + ':' + l;
        if (out.has(k)) { if (!opt) out.get(k).optional = false; continue; }
        const def = s.levels.find((x) => x.level === l);
        for (const r of (def ? def.stations : [])) add(r.station, r.level, opt);
        const ready = !def || def.stations.every((r) => (TT.progress.hideout[r.station] || 0) >= r.level);
        out.set(k, { station: s, level: l, optional: opt, ready: ready && l === cur + 1, skills: def ? def.skills : [] });
      }
    };
    for (const [sid, lv] of reqs || []) add(sid, lv, optional);
    return [...out.values()];
  }

  // Estado completo de un objetivo.
  function compute(key) {
    const g = resolve(key);
    if (!g) return null;
    const path = questPath(g.targets || [], g.acceptOnly);
    const ids = new Set(path.map((p) => p.id));
    const now = path.filter((p) => { const st = L().taskStatus(task(p.id)); return st === 'available' || st === 'active'; })
      .sort((x, y) => (TT.progress.tasks[y.id] === 'active') - (TT.progress.tasks[x.id] === 'active') || y.unblocks - x.unblocks || task(x.id).minLevel - task(y.id).minLevel);
    // Lo que no son misiones: nivel y lealtad que pide el camino.
    let level = 0;
    const ll = new Map();
    for (const [tr, lv] of g.traders || []) ll.set(tr, Math.max(ll.get(tr) || 0, lv));
    for (const id of ids) {
      const t = task(id);
      level = Math.max(level, t.minLevel || 0);
      for (const r of t.traderReqs) if (r.type === 'level') ll.set(r.trader, Math.max(ll.get(r.trader) || 0, r.value));
    }
    const traders = [...ll.entries()].map(([id, lv]) => ({ id, need: lv, have: L().traderLevel(id) })).filter((x) => TT.D.traders[x.id]);
    // Total del camino (también lo ya hecho) para la barra de avance.
    const allIds = new Set();
    const walk = (id) => {
      const t = task(id);
      if (!t || allIds.has(id) || !L().factionOk(t)) return;
      allIds.add(id);
      for (const r of t.prereqs) {
        if (r.anyOf) { const o = r.anyOf.find((x) => TT.progress.tasks[x.task] === 'completed') || r.anyOf[0]; if (o) walk(o.task); continue; }
        if (r.status.includes('complete') || r.status.includes('active')) walk(r.task);
      }
    };
    for (const id of g.targets || []) walk(id);
    for (const id of ids) allIds.add(id);
    return Object.assign({}, g, {
      path, ids, now,
      total: allIds.size, done: allIds.size - ids.size,
      level: { need: level, have: TT.progress.level },
      traders,
      build: hideoutPath(g.hideout, false).concat(hideoutPath(g.optHideout, true)).filter((x, i, arr) => arr.findIndex((y) => y.station.id === x.station.id && y.level === x.level) === i),
    });
  }

  // Todas las misiones que piden los objetivos elegidos: id -> nombres de los objetivos.
  function prioritySet() {
    const out = new Map();
    for (const key of list()) {
      const c = compute(key);
      if (!c) continue;
      for (const id of c.ids) {
        if (!out.has(id)) out.set(id, []);
        out.get(id).push(c.title);
      }
    }
    return out;
  }

  // Opciones para el buscador de objetivos.
  function catalog() {
    const out = [];
    for (const e of ENDINGS) out.push({ key: 'end:' + e.id, kind: 'Final', icon: e.icon, title: `Final ${e.name}`, sub: `«${e.es}» · ${e.blurb}` });
    out.push({ key: 'kappa', kind: 'Meta', icon: '🟦', title: 'Contenedor Kappa', sub: 'Todas las misiones de Kappa', alias: 'collector coleccionista fence' });
    if (byEn(LK_QUEST)) out.push({ key: 'lkaccess', kind: 'Meta', icon: '🗼', title: 'Acceso a Lightkeeper', sub: 'Cadena «Hacia la Luz»' });
    if (Object.values(TT.D.tasks).some((t) => t.lightkeeper)) out.push({ key: 'lk', kind: 'Meta', icon: '🗼', title: 'Misiones de Lightkeeper', sub: 'Todas las que cuentan para Lightkeeper' });
    const seenTr = new Set();
    for (const t of Object.values(TT.D.tasks)) {
      if (!L().factionOk(t)) continue;
      (t.unlocks || []).forEach((u, i) => {
        if (u.kind === 'trader' && !seenTr.has(u.trader) && TT.D.traders[u.trader]) {
          seenTr.add(u.trader);
          out.push({ key: 'trader:' + u.trader, kind: 'Comerciante', icon: '🤝', title: `Desbloquear a ${traderName(u.trader)}`, sub: `Al terminar «${t.name}»` });
        }
        if (u.kind === 'offer') out.push({ key: `offer:${t.id}:${i}`, kind: 'Compra', icon: '🛒', title: `Comprar ${itemName(u.item)}`, sub: `${traderName(u.trader)} LL${u.level} · «${t.name}»`, item: u.item });
        if (u.kind === 'craft') out.push({ key: `craft:${t.id}:${i}`, kind: 'Fabricación', icon: '🛠', title: `Fabricar ${itemName(u.item)}`, sub: `${stationName(u.station)} ${u.level} · «${t.name}»`, item: u.item });
      });
    }
    for (const s of TT.D.hideout) for (const lv of s.levels) out.push({ key: `hideout:${s.id}:${lv.level}`, kind: 'Hideout', icon: '🏠', title: `${s.name} nivel ${lv.level}`, sub: 'Módulo del Hideout', alias: s.normalizedName.replace(/-/g, ' ') });
    for (const t of Object.values(TT.D.tasks)) if (L().factionOk(t)) out.push({ key: 'q:' + t.id, kind: 'Misión', icon: '📜', title: t.name, sub: traderName(t.trader), alias: t.nameEn });
    return out;
  }

  const KIND_ORDER = ['Final', 'Meta', 'Comerciante', 'Hideout', 'Compra', 'Fabricación', 'Misión'];
  function search(q) {
    const all = catalog();
    const nq = fold(q).trim();
    if (!nq) return all.filter((x) => x.kind === 'Final' || x.kind === 'Meta');
    const words = nq.split(/\s+/);
    return all.filter((x) => { const h = fold(x.title + ' ' + x.sub + ' ' + x.kind + ' ' + (x.alias || '')); return words.every((w) => h.includes(w)); })
      .sort((x, y) => fold(y.title).startsWith(nq) - fold(x.title).startsWith(nq) || KIND_ORDER.indexOf(x.kind) - KIND_ORDER.indexOf(y.kind) || x.title.localeCompare(y.title))
      .slice(0, 14);
  }

  return { ENDINGS, list, add, remove, resolve, compute, prioritySet, search, choice, setChoice };
})();
