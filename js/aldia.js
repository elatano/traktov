// Correcciones a los datos de tarkov.dev, revisadas contra la wiki oficial el 23-12-2026:
// salidas que el juego ya no usa, misiones que llegan sin ubicación o en inglés, y nombres repetidos.
// Se aplica cada vez que se cargan los datos. Si tarkov.dev corrige algo, manda lo suyo.
window.TT = window.TT || {};

TT.aldia = (() => {
  // Salidas que siguen en los archivos del juego, pero ya no funcionan (la wiki las retiró de sus tablas).
  // Las tres de Ground Zero son restos de otros mapas: dos caen a cientos de metros del plano.
  const RETIRADAS = {
    'ground-zero': ['Exit_E10_coop', 'UN Roadblock', 'East Gate'],
    'ground-zero-21': ['Exit_E10_coop', 'UN Roadblock', 'East Gate'],
    'customs': ['Old Road Gate', 'RUAF Roadblock', 'RUAF Roadblock_scav', 'Factory Shacks', 'Warehouse 4', 'Beyond Fuel Tank'],
    'streets-of-tarkov': ['E6', 'scav_e6'],
    'factory': ['Gate 2'],
    'interchange': ['Hole Exfill'],
    'shoreline': ['Rock Passage', 'Svetliy Dead End', 'CCP Temporary', 'Ruined House Fence', 'Alpinist'],
  };
  // Misiones que el juego ya no tiene (la wiki las marca «Historical content») y que tarkov.dev sigue trayendo. Revisado el 31-12-2026.
  const QUITADAS = [
    '5bc4826c86f774106d22d88b', // The Tarkov Shooter - Part 5 (la vieja: Scavs de noche en Customs)
    '596a204686f774576d4c95de', // Sanitary Standards - Part 2
    '5a27d2af86f7744e1115b323', // Friend From the West - Part 2
    '59c93e8e86f7742a406989c4', // Loyalty Buyout
    '5a27ba9586f7741b543d8e85', // Spa Tour - Part 6
    '5ac3460c86f7742880308185', // Farming - Part 2
    '5ac3479086f7742880308199', // Insider
    '5a03173786f77451cb427172', // Spa Tour - Part 2
    '5ae448a386f7744d3730fff0', // Only Business
    '63ab180c87413d64ae0ac20a', // Dangerous Road
    '5ac346cf86f7741d63233a02', // Signal - Part 3
    '5ac346e886f7741d6118b99b', // Signal - Part 4
    '639135b04ed9512be67647d7', // Glory to CPSU - Part 1
    '5d25e2a986f77409dd5cdf2a', // The Survivalist Path - Combat Medic
    '5d6fb2c086f77449da599c24', // An Apple a Day Keeps the Doctor Away
    '5a27bb5986f7741dfb660900', // Cargo X - Part 3
    '5d25e48d86f77408251c4bfb', // Shady Business
    '5ede567cfa6dc072ce15d6e3', // The Bunker - Part 2
    '6179acbdc760af5ad2053585', // Easy Job - Part 2
    '5b47876e86f7744d1c353205', // The Blood of War - Part 2
    '5c0d0d5086f774363760aef2', // Athlete
    '639135cd8ba6894d155e77cb', // House Arrest - Part 2
    '5c12452c86f7744b83469073', // Perfect Mediator
    '5c0bdb5286f774166e38eed4', // Flint
    '5c0be5fc86f774467a116593', // Private Clinic
    '64e7b99017ab941a6f7bf9d7', // Gendarmerie - Mall Cop
    '64e7b9a4aac4cd0a726562cb', // Gendarmerie - Tickets, Please
    '5d6fbc2886f77449d825f9d3', // Mentor
    '596a101f86f7741ddb481582', // Kind of Sabotage
    '5ae4499a86f77449783815db', // Charisma Brings Success
    '5ae449a586f7744bde357696', // No Fuss Needed
    '6573387d0b26ed4fde798de3', // Pets Won't Need It - Part 2
    '675c04f4db8807b75d0f38e8', // Closer to the People
    '675c1ec7a46173572a0bf20a', // Rite of Passage
  ];
  // Salidas que tarkov.dev no trae. Posición aproximada, sacada del mapa de la wiki.
  const NUEVAS = {
    'lighthouse': [{ key: 'lh_vex_base_militar', name: TX('Carretera a la Base Militar (V-Ex)'), faction: 'pmc', pos: [-328.95, 16.73, -784.36] }],
  };

  // Salidas que el parche 1.4.0.0 agregó solo para la temporada 2 (notas del parche, 26-12-2026). tarkov.dev las trae en
  // todos los modos. de: la salida normal que está en ese mismo punto; euros: precio del auto por persona.
  const DE_TEMPORADA = {
    'ground-zero': { Sandbox_VExit_UN: { de: 'Sandbox_VExit', euros: 100 }, ex_groundzero_pmc_underground_vent: {} },
    'ground-zero-21': { Sandbox_VExit_UN: { de: 'Sandbox_VExit', euros: 100 }, ex_groundzero_pmc_underground_vent: {} },
    'customs': { ex_customs_pmc_auto_UN: { de: 'ex_customs_pmc_auto', euros: 150 } },
    'woods': { 'South V-Ex_UN': { de: 'South V-Ex', euros: 150 }, 'un-sec_vent': { de: 'un-sec' }, woods_swimmer_exit: {} },
    'lighthouse': { 'V-Ex_light_UN': { de: 'lh_vex_base_militar', euros: true }, Shorl_free_vent: { de: 'Shorl_free' } },
    'shoreline': { 'Shorl_V-Ex_UN': { de: 'Shorl_V-Ex', euros: 200 } },
    'interchange': { ex_interchange_pmc_auto_UN: { de: 'ex_interchange_pmc_auto', euros: 150 }, ex_interchange_scav_powerstation: {}, ex_interchange_pmc_southwest: {}, ex_interchange_pmc_north_vent: {} },
    'streets-of-tarkov': { E7_car_UN: { de: 'E7_car', euros: 200 }, E2_vent: { de: 'E2' } },
  };
  // Tránsitos nuevos que llegan sin nombre.
  const TRANSITOS = { tr_woods_eol_01_DESC: 'Transitar a End of the Line (1)', tr_woods_eol_02_DESC: 'Transitar a End of the Line (2)', tr_eol_woods_DESC: 'Transitar a Woods' };

  // Qué pide cada salida en la temporada 2 (guía de outputlag.com del 26-12-2026, hecha con las listas de salidas del juego;
  // las «vent» son todas sin mochila). «?» = la guía no está segura. La que no está aquí no tiene condición conocida.
  const PIDE = {
    gps: TX('lleva 1 navegador GPS'), solo: TX('solo si juegas sin escuadrón'), mochila: TX('sin mochila'), un: TX('no ser enemigo de la UNTAR'), tarde: TX('abre más tarde en la incursión'),
    m10: TX('abre a los 10 minutos'), m15: TX('abre a los 15 minutos'), luz: TX('con la electricidad encendida'), llave: TX('con la llave ZB-1013'), puerta: TX('cierra la puerta al entrar'),
    res: TX('Resistencia nivel 5'), int: TX('Intelecto nivel 7'), nose: TX('condiciones todavía sin confirmar'),
  };
  const gz = { ex_groundzero_pmc_underground_vent: ['mochila', 'solo?'], Nakatani_stairs_free_exit: ['res'], Unity_free_exit: ['m15'], Sandbox_VExit: ['un'] };
  const CONDICIONES = {
    'ground-zero': gz, 'ground-zero-21': gz,
    'customs': { ex_customs_pmc_trailerpark: ['gps'], ex_customs_pmc_zb1011: ['tarde?'], ex_customs_pmc_zb1013: ['luz', 'llave?'], ex_customs_pmc_rail_milbase: ['solo', 'm10'], ex_customs_pmc_crossroads: ['un'], ex_customs_pmc_auto: ['un'] },
    'woods': { Outskirts: ['gps'], 'UN Roadblock': ['un'], 'South V-Ex': ['un'], 'ZB-016': ['tarde'], 'RUAF Gate': ['solo?', 'tarde'], woods_swimmer_exit: ['nose'], 'un-sec': ['mochila?'] },
    'interchange': { ex_interchange_pmc_north_vent: ['solo', 'mochila'], ex_interchange_pmc_railway: ['m15'], ex_interchange_pmc_saferoom: ['puerta'], ex_interchange_pmc_emercom: ['un'], ex_interchange_pmc_auto: ['un'], ex_interchange_pmc_southwest: ['nose'], ex_interchange_scav_powerstation: ['nose'] },
    'shoreline': { Tunnel: ['int'], Road_at_railbridge: ['solo?', 'm10'], 'Pier Boat': ['tarde'], 'Road to Customs': ['un'], 'Shorl_V-Ex': ['un'] },
    'streets-of-tarkov': { E2: ['mochila'], E1: ['tarde'], E4: ['tarde'], E7: ['un'], E7_car: ['un'] },
    'lighthouse': { Shorl_free: ['mochila'], Coastal_South_Road: ['tarde'], Nothern_Checkpoint: ['un'], lh_vex_base_militar: ['un'] },
  };
  // Lugares que la UNTAR tiene cerrados en la temporada 2 (zonas «un_zone_hostile» de las escenas del juego, 1.4.0.0).
  const CERRADAS = {
    'streets-of-tarkov': [[-51, 2.7, 455], [-123, 10.0, 72], [-149, 5.1, 255], [-211, 4.7, 297], [204, 2.5, 112], [275, 8.5, 379], [136, 3.6, -56], [145, 8.2, 453]],
    'ground-zero': [[103, 12.8, 51], [53, 30.9, 142]],
    'customs': [[192, 3.1, 173], [581, 0.8, 4], [80, 4.7, -159], [269, 13.2, -69], [238, -0.1, 161]],
    'interchange': [[68, 36.6, 38], [60, 36.6, -142], [-15, 27.0, -33], [69, 21.4, -259], [-56, 21.5, -292], [142, 24.1, 270]],
    'lighthouse': [[-162, 5.7, 419], [-57, 6.4, 353]],
    'shoreline': [[-238, 1.1, -146], [-264, 1.4, -144], [-155, -15.2, -295]],
    'woods': [[-171, -3.3, 311], [112, 14.0, -826]],
  };

  function salidasDeTemporada(D, quitadas) {
    for (const [m, suyas] of quitadas) {
      const reglas = DE_TEMPORADA[m.normalizedName], pide = CONDICIONES[m.normalizedName] || {};
      const costo = new Map();
      for (const e of suyas) {
        const r = reglas[e.key], base = r.de && m.extracts.find((x) => x.key === r.de);
        if (base && base.name !== e.name) base.name += ` · ${e.name}`;      // mismo punto: un solo ícono con los dos nombres
        if (!base) m.extracts.push(e);
        if (r.euros) costo.set(base || e, r.euros === true ? TX('se paga en euros') : TX`${r.euros} euros por persona`);
      }
      for (const e of m.extracts) {
        // Las condiciones son de las salidas de PMC: la de Scav que comparte el nombre (Outskirts, UN Roadblock) no las lleva.
        const q = [...(e.faction === 'scav' && !reglas[e.key] ? [] : pide[e.key] || []).map((k) => (k.endsWith('?') ? TX`${PIDE[k.slice(0, -1)]} (por confirmar)` : PIDE[k])), costo.get(e)].filter(Boolean);
        if (q.length) e.nota = TX`Temporada 2: ${q.join(' · ')}. Confírmalo en la lista de salidas del juego.`;
      }
      m.cerradas = CERRADAS[m.normalizedName] || (m.normalizedName === 'ground-zero-21' ? CERRADAS['ground-zero'] : []);
    }
  }

  // Objetivos sin ubicación o en inglés, por su identificador. es: texto; at: [mapa, [x, y, z]].
  // Donde tarkov.dev y la wiki no dicen lo mismo, se muestran los dos.
  const SEGUN_WIKI = {
    '5a0328cb86f77456b91543b8': ['la wiki dice 5', 'the wiki says 5'],
    '6397ac912e519e69d2139b26': ['la wiki dice más de 200 m', 'the wiki says over 200 m'],
    '64f5deac39e45b527a7c4235': ['la wiki dice 10, en Streets, Shoreline o Ground Zero', 'the wiki says 10, on Streets, Shoreline or Ground Zero'],
    '67d03be712fb5f8fd2096334': ['la wiki dice 24 PMC en PvP y 36 en PvE', 'the wiki says 24 PMCs in PvP, 36 in PvE'],
    '6397ae22e301557ae24cbfe7': ['la wiki dice: Glukhar o sus guardias, 4 bajas en total', 'the wiki says: Glukhar or his guards, 4 kills in total'],
    '639ae7423174277743234bb7': ['la wiki dice 10 PMC y 20 jefes o guardias', 'the wiki says 10 PMCs and 20 bosses or guards'],
    '63a7cee004d3dc28a52a20f8': ['la llave Backup hideout sale en el primer escondite: bolsa de deporte en el cuarto eléctrico detrás del cine pequeño', 'the Backup hideout key is in the first hideout: sports bag in the electrical room behind the small cinema'],
  };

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

  // Lugares posibles de un objeto que tarkov.dev no trae: [mapa, puntos]. Paramedic: el celular sale en una de 8 ambulancias
  // (wiki) y solo venían 3. Las otras 5 son el mismo vehículo en la escena de Streets, cruzado con el mapa numerado de la wiki.
  const LUGARES = {
    '64f3176921045e77405d63ba': ['streets-of-tarkov', [[83.31, 0.36, -10.5], [104.72, -1.58, 54.65], [-54.75, 2.21, 199.35], [131.6, 3.78, 239.37], [-9.22, 2.75, 340.89]]],
  };

  // Zonas cuyo centro queda en el aire: se apunta a un lugar de la zona al que se puede llegar. Reconnaissance: el techo de la
  // oficina 2 de la planta de agua, donde termina la escalera de afuera (sirve cualquiera de las tres, wiki).
  const PUNTOS = { '63ac1b741b5c95746621ddb4': [-107.3, 14.1, -729.3] };

  // «Extrae de Reserve por el Descenso» o «usa el tránsito de Woods a Lighthouse»: tarkov.dev no trae el lugar, así que se usa el
  // de esa salida. Devuelve [{map, pos}] o nada si el objetivo no nombra ninguna.
  const LUGAR = { 'streets-of-tarkov': /streets/i, 'the-lab': /the lab\b/i, 'end-of-the-line': /end of the line/i, 'ground-zero': /ground zero/i };
  // Nombres que la misión escribe distinto, y la salida secreta de Reserve (Back Door, wiki: la D-2).
  const ALIAS = { 'klimov street': 'klimov street (flare)', 'railroad passage': 'railroad passage (flare)', 'secret exit': 'd-2' };
  function salidaDe(D, o) {
    const t = o.descEn || '', llano = (s) => String(s || '').toLowerCase().trim(), M = Object.values(D.maps), sale = (m) => { const q = m.normalizedName.replace(/-21$|^night-/, ''); return LUGAR[q] || new RegExp(q.replace(/-/g, ' '), 'i'); };
    const tr = /transit from (.+?) to (.+?)(?: \(|$)/i.exec(t);
    if (tr) return M.filter((m) => sale(m).test(tr[1])).flatMap((m) => (m.transits || []).filter((x) => x.pos && M.some((n) => sale(n).test(tr[2]) && sale(n).test((x.nameEn || x.name).replace(/^.*? (?:to|a) /i, '')))).map((x) => ({ map: m.id, pos: x.pos, outline: [] })));
    const por = llano(/ through (?:the )?(.+?)(?: \(In one raid\)| to complete|$)/i.exec(t) && RegExp.$1), q = [llano(o.exitName), por, ALIAS[por]].filter(Boolean), clave = o.exitKey;
    if (!q.length) return [];
    return M.filter((m) => (o.maps || []).includes(m.id)).flatMap((m) => (m.extracts || []).filter((x) => x.pos && x.faction !== 'scav' && (x.key === clave || q.some((n) => llano(x.nameEn || x.name).split(' · ').includes(n)))).map((x) => ({ map: m.id, pos: x.pos, outline: [] })));
  }

  // Textos sueltos que llegan en inglés en algún modo.
  const TEXTOS = {
    'Hand over the item: Lega Medal': 'Entrega el objeto: Medalla Lega',
    'Eliminate PMC operatives': 'Elimina operadores PMC',
  };

  // Piden algo de Historia, o una misión anterior, que tarkov.dev no trae: salían disponibles desde el nivel 1.
  const BOREAS = ['69ce204c8702b378f9091e4b', '69ce1de03e15cd80bd06f6c9', '69ce21e990144e437802b1e0', '69ce1cfb298a6529b30d712b', '69c26c07683c9831020018c7'];
  const LUZ = 'kb-to-the-light-getting-acquainted';
  const ANTES = { '63966faeea19ac7ed845db2c': LUZ, 'kb-make-amends-buyout': LUZ, 'kb-make-amends-security': LUZ, 'kb-make-amends-software': LUZ, 'kb-make-amends': LUZ };

  function apply(D) {
    for (const id of QUITADAS) delete D.tasks[id];
    const mapa = (key) => Object.values(D.maps).filter((m) => m.normalizedName === key);
    for (const m of mapa('end-of-the-line')) { if (/ Name$/.test(m.name)) m.name = 'End of the Line'; }
    const quitadas = [];
    for (const [key, reglas] of Object.entries(DE_TEMPORADA)) for (const m of mapa(key)) {
      quitadas.push([m, m.extracts.filter((e) => reglas[e.key])]);
      m.extracts = m.extracts.filter((e) => !reglas[e.key]);
    }
    for (const m of Object.values(D.maps)) for (const t of m.transits || []) if (TRANSITOS[t.key]) t.name = TX(TRANSITOS[t.key]);
    for (const [key, malas] of Object.entries(RETIRADAS)) for (const m of mapa(key)) m.extracts = m.extracts.filter((e) => !malas.includes(e.key));
    for (const [key, L] of Object.entries(NUEVAS)) {
      // Si tarkov.dev ya trae una salida a menos de 60 m, se usa la suya.
      for (const m of mapa(key)) for (const s of L) if (!m.extracts.some((e) => Math.hypot(e.pos[0] - s.pos[0], e.pos[2] - s.pos[2]) < 60)) m.extracts.push(Object.assign({}, s));
    }
    if (D.mode === 'pvp-season' && TT.temporada.n === 2) {
      // Ground Zero 21+ llega sin las salidas de temporada: es el mismo lugar, se toman las de Ground Zero.
      const base = quitadas.find(([m]) => m.normalizedName === 'ground-zero');
      for (const q of quitadas) if (base && q[0].normalizedName === 'ground-zero-21' && !q[1].length) q[1] = base[1].map((e) => Object.assign({}, e));
      salidasDeTemporada(D, quitadas);
    }
    // Requisitos que faltan en tarkov.dev (wiki, 26-12-2026).
    for (const id of BOREAS) if (D.tasks[id]) D.tasks[id].historia = 'Boreas';
    for (const [id, antes] of Object.entries(ANTES)) if (D.tasks[id] && D.tasks[antes] && !D.tasks[id].prereqs.length) D.tasks[id].prereqs = [{ task: antes, status: ['complete'] }];
    const comienzos = [];
    for (const t of Object.values(D.tasks)) {
      for (const o of t.objectives) {
        if (!TX.en && o.desc === o.descEn && TEXTOS[o.desc]) o.desc = TEXTOS[o.desc];
        // «Localiza la extracción secreta en X»: tarkov.dev le pone además las salidas secretas de mapas que no son X.
        const secreta = /^Locate the secret exfil on (.+)$/.exec(o.descEn || '');
        if (secreta) {
          const suyos = Object.values(D.maps).filter((m) => m.normalizedName === secreta[1].toLowerCase().replace(/ /g, '-')).map((m) => m.id);
          if (suyos.length) { o.maps = (o.maps || []).filter((id) => suyos.includes(id)); o.zones = (o.zones || []).filter((z) => suyos.includes(z.map)); }
        }
        // «… on Shoreline», pero los datos lo ponen solo en otro mapa o en ninguno: se agrega el que dice el texto.
        const dice = /^(?:Locate|Find|Obtain)\b.* on ([A-Z][a-z]+(?: of Tarkov| Zero)?)\b/.exec(o.descEn || '');
        if (dice) {
          const suyos = Object.values(D.maps).filter((m) => m.normalizedName.replace(/-21$/, '') === dice[1].toLowerCase().replace(/ /g, '-')).map((m) => m.id);
          const tiene = [...(o.maps || []), ...(o.zones || []).map((z) => z.map), ...(o.locs || []).map((l) => l.map)];
          if (suyos.length && !suyos.some((id) => tiene.includes(id))) o.maps = (o.maps || []).concat(suyos);
        }
        const faltan = LUGARES[o.id];
        if (faltan) for (const l of o.locs || []) if (mapa(faltan[0]).some((m) => m.id === l.map)) {
          l.positions = l.positions.concat(faltan[1].filter((p) => !l.positions.some((q) => Math.hypot(p[0] - q[0], p[2] - q[2]) < 8)));
          const num = (p) => (((TT.spotphotos || {})[o.id] || {})[p.join(',')] || { n: 99 }).n;
          l.positions.sort((p, q) => num(p) - num(q));   // mismo número que en la wiki, para que calce con sus fotos
        }
        if (PUNTOS[o.id] && (o.zones || []).length === 1) o.zones[0].pos = PUNTOS[o.id].slice();
        if (o.type === 'extract' && !(o.zones && o.zones.length) && !(o.locs && o.locs.length)) { const Z = salidaDe(D, o); if (Z.length) { o.zones = Z; o.maps = [...new Set((o.maps || []).filter((id) => Z.some((z) => z.map === id)).concat(Z.map((z) => z.map)))]; } }
        const w = SEGUN_WIKI[o.id];
        if (w) o.desc += ` (${w[TX.en ? 1 : 0]})`;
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
    for (const id of QUITADAS) if (progreso.tasks[id]) { delete progreso.tasks[id]; n++; }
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
