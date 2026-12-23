// Correcciones a los datos de tarkov.dev, revisadas contra la wiki oficial el 23-12-2026:
// salidas que el juego ya no usa, misiones que llegan sin ubicación o en inglés, y nombres repetidos.
// Se aplica cada vez que se cargan los datos. Si tarkov.dev corrige algo, manda lo suyo.
window.TT = window.TT || {};

TT.aldia = (() => {
  // Salidas que siguen en los archivos del juego, pero ya no funcionan (la wiki las retiró de sus tablas).
  // Las tres de Ground Zero son restos de otros mapas: dos caen a cientos de metros del plano.
  const RETIRADAS = {
    'ground-zero': ['Exit_E10_coop', 'UN Roadblock', 'East Gate'],
    'customs': ['Old Road Gate', 'RUAF Roadblock', 'RUAF Roadblock_scav', 'Factory Shacks', 'Warehouse 4', 'Beyond Fuel Tank'],
    'streets-of-tarkov': ['E6', 'scav_e6'],
    'factory': ['Gate 2'],
    'interchange': ['Hole Exfill'],
    'shoreline': ['Rock Passage', 'Svetliy Dead End', 'CCP Temporary', 'Ruined House Fence', 'Alpinist'],
  };
  // Salidas que tarkov.dev no trae. Posición aproximada, sacada del mapa de la wiki.
  const NUEVAS = {
    'lighthouse': [{ key: 'lh_vex_base_militar', name: TX('Carretera a la Base Militar (V-Ex)'), faction: 'pmc', pos: [-314, 16, -787] }],
  };

  // Objetivos sin ubicación o en inglés, por su identificador. es: texto; at: [mapa, [x, y, z]].
  const OBJETIVOS = {
    '6a763e19bd8de85aeadb9ae9': { es: 'Extrae de Lighthouse por el Tren Blindado llevando puesto un chaleco Kirasa-N o NFM THOR CRV', at: ['lighthouse', [6.27, 13.34, -869.48]] },
    '6a82cd4e1b6419afe449763a': { es: 'No mates Rogues ni a The Goons en Lighthouse mientras la misión esté activa' },
    '683db86c1090d855fb0f2c23': { es: 'Encuentra el objeto: Batería militar 6-STEN-140-M' },
    '69ce213a298a6529b30d7136': { es: 'Entrega el objeto encontrado en incursión: analizador bioquímico semiautomático Aceso Xpress' },
    '69ce1f84ebbdbf36a200627e': { es: 'Localiza y obtén el registro de control de la central nuclear en Icebreaker' },
    '69ce1f84ebbdbf36a200627f': { es: 'Entrega el objeto encontrado' },
    '69e5593e3f425636f1d762d9': { es: 'Repara el equipo de la sala de automatización que lleva a la sala de máquinas en Icebreaker (con un Set de herramientas, que no se gasta)', at: ['icebreaker', [-12, 16.8, 8]] },
    '69e5594c6dd4d9e12fa3de0d': { es: 'Repara el equipo de la sala de automatización que está bajo la sala de máquinas en Icebreaker. Pide un código: está en el panel de corcho de la cabina de control de al lado. El juego tiene este objetivo cruzado con el del almacén: repara los dos', at: ['icebreaker', [1, 8.6, -19]] },
    '69e559525afcf4e746e98e33': { es: 'Repara el equipo de la sala de automatización junto al almacén en Icebreaker (el juego tiene este objetivo cruzado con el de la sala de máquinas: repara los dos)', at: ['icebreaker', [12.5, 16.8, 7]] },
    '69e559bf4b53b554a2779130': { es: 'Instala el Dispositivo de hackeo de redes locales en la sala central de control en Icebreaker (aparece al terminar las tres reparaciones)', at: ['icebreaker', [1, 16.8, 27]] },
  };

  // Textos sueltos que llegan en inglés en algún modo.
  const TEXTOS = {
    'Hand over the item: Lega Medal': 'Entrega el objeto: Medalla Lega',
    'Eliminate PMC operatives': 'Elimina operadores PMC',
  };

  function apply(D) {
    const mapa = (key) => Object.values(D.maps).filter((m) => m.normalizedName === key);
    for (const [key, malas] of Object.entries(RETIRADAS)) for (const m of mapa(key)) m.extracts = m.extracts.filter((e) => !malas.includes(e.key));
    for (const [key, L] of Object.entries(NUEVAS)) {
      // Si tarkov.dev ya trae una salida a menos de 60 m, se usa la suya.
      for (const m of mapa(key)) for (const s of L) if (!m.extracts.some((e) => Math.hypot(e.pos[0] - s.pos[0], e.pos[2] - s.pos[2]) < 60)) m.extracts.push(Object.assign({}, s));
    }
    const comienzos = [];
    for (const t of Object.values(D.tasks)) {
      for (const o of t.objectives) {
        if (!TX.en && o.desc === o.descEn && TEXTOS[o.desc]) o.desc = TEXTOS[o.desc];
        const c = OBJETIVOS[o.id];
        if (!c) continue;
        if (!TX.en && o.desc === o.descEn) o.desc = c.es;
        if (c.at && !(o.zones && o.zones.length) && !(o.locs && o.locs.length)) o.zones = mapa(c.at[0]).map((m) => ({ map: m.id, pos: c.at[1], outline: [] }));
      }
      const n = /New_Beginning_\(Prestige_(\d)\)/.exec(decodeURIComponent(t.wiki || ''));
      if (n) comienzos[+n[1]] = t;
    }
    // «Nuevo Comienzo»: una por prestigio y todas con el mismo nombre. Cada una se abre al terminar la anterior.
    comienzos.forEach((t, n) => {
      t.prestigio = n;
      if (!/\(/.test(t.name)) t.name += ` (${TX.en ? 'Prestige' : 'Prestigio'} ${n})`;
      const antes = comienzos[n - 1];
      if (antes && (!t.prereqs.length || t.extra)) t.prereqs = [{ task: antes.id, status: ['complete'] }];
    });
  }

  // Misiones que antes agregábamos a mano y ahora trae tarkov.dev: lo que ya estaba marcado pasa a la oficial.
  function relevar(D, progreso) {
    let n = 0;
    for (const r of D.relevos || []) {
      const st = progreso.tasks[r.de];
      if (st && !progreso.tasks[r.a]) { progreso.tasks[r.a] = st; n++; }
      if (st) delete progreso.tasks[r.de];
      for (const [de, a] of r.objetivos) if (progreso.objectives[de]) { progreso.objectives[a] = true; delete progreso.objectives[de]; n++; }
    }
    return n;
  }

  return { apply, relevar };
})();
