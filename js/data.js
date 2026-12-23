// Descarga los datos públicos de tarkov.dev (los mismos JSON que usa su web), los traduce,
// los reduce a lo necesario y los guarda en IndexedDB para no bajar ~30 MB cada vez.
window.TT = window.TT || {};

TT.data = (() => {
  const BASE = 'https://json.tarkov.dev/';
  const MAP_CONFIG_URL = 'https://raw.githubusercontent.com/the-hideout/tarkov-dev/main/src/data/maps.json';
  const LANG = TX.lang; // en español, los nombres en inglés quedan de respaldo
  const VERSION = 15;
  const MAX_AGE_MS = 12 * 60 * 60 * 1000;

  // Orden habitual de los comerciantes en el juego.
  const TRADER_ORDER = ['prapor', 'therapist', 'fence', 'skier', 'peacekeeper', 'mechanic', 'ragman', 'jaeger', 'ref', 'lightkeeper', 'btr-driver'];

  async function getJSON(url) {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(TX`${r.status} al descargar ${url}`);
    return r.json();
  }

  async function fetchTranslated(mode, name) {
    const [main, en, es] = await Promise.all([
      getJSON(`${BASE}${mode}/${name}`),
      getJSON(`${BASE}${mode}/${name}_en`).catch(() => ({ data: {} })),
      LANG === 'en' ? { data: {} } : getJSON(`${BASE}${mode}/${name}_${LANG}`).catch(() => ({ data: {} })),
    ]);
    const dict = Object.assign({}, en.data, es.data);
    const t = (k) => (typeof k === 'string' && Object.prototype.hasOwnProperty.call(dict, k) ? dict[k] : k);
    const tEn = (k) => (typeof k === 'string' && Object.prototype.hasOwnProperty.call(en.data, k) ? en.data[k] : k);
    return { data: main.data, t, tEn };
  }

  const p3 = (p) => (p ? [round(p.x), round(p.y), round(p.z)] : null);
  const round = (n) => Math.round(n * 100) / 100;

  function slimZone(z) {
    return {
      map: z.map,
      pos: p3(z.position),
      outline: (z.outline || []).map((o) => [round(o.x), round(o.z)]),
      top: z.top, bottom: z.bottom,
    };
  }

  // En temporada el juego tiene las misiones de "Zona PvP" (casi todas de Ref) con la etiqueta
  // "[Temporada PvP]", pero tarkov.dev no las trae en los datos de temporada. Las tomamos de PvP normal.
  const ZONE_TAG = /\[(ZONA PVP|PVP ZONE)\]/i;
  async function addZoneTasks(tasksRaw) {
    let reg;
    try {
      reg = await fetchTranslated('regular', 'tasks');
    } catch (e) {
      return;
    }
    const own = tasksRaw.data.tasks;
    const added = Object.values(reg.data.tasks).filter((t) => !own[t.id] && ZONE_TAG.test(reg.tEn(t.name)));
    if (!added.length) return;
    const addedIds = new Set(added.map((t) => t.id));
    for (const t of added) {
      own[t.id] = Object.assign({}, t, {
        name: reg.t(t.name).replace(ZONE_TAG, TX('[Temporada PvP]')),
        // Requisitos que no existen en temporada dejarían la misión bloqueada para siempre.
        taskRequirements: (t.taskRequirements || []).filter((r) => own[r.task] || addedIds.has(r.task)),
      });
    }
    tasksRaw.data.questItems = Object.assign({}, reg.data.questItems, tasksRaw.data.questItems);
    // Textos de objetivos de esas misiones: si temporada no los tiene, se buscan en PvP normal.
    const t0 = tasksRaw.t;
    tasksRaw.t = (k) => { const v = t0(k); return v === k ? reg.t(k) : v; };
  }

  // Lo que desbloquea una misión al aceptarla (start) o al terminarla (finish).
  function unlocksOf(task, useItem) {
    const out = [];
    for (const [when, r] of [['finish', task.finishRewards], ['start', task.startRewards]]) {
      if (!r) continue;
      for (const o of r.offerUnlock || []) if (o.item && o.trader) out.push({ kind: 'offer', when, item: useItem(o.item), trader: o.trader, level: o.level || 1 });
      for (const c of r.craftUnlock || []) if (c.item && c.station) out.push({ kind: 'craft', when, item: useItem(c.item), station: c.station, level: c.level || 1 });
      for (const tr of r.traderUnlock || []) if (tr) out.push({ kind: 'trader', when, trader: typeof tr === 'string' ? tr : tr.id });
    }
    return out;
  }

  async function download(mode, onStatus) {
    onStatus(TX('Descargando ítems (el archivo más pesado)…'));
    const itemsRaw = await fetchTranslated(mode, 'items');
    onStatus(TX('Descargando misiones…'));
    const tasksRaw = await fetchTranslated(mode, 'tasks');
    onStatus(TX('Descargando mapas, comerciantes y hideout…'));
    const [mapsRaw, tradersRaw, hideoutRaw, mapConfig] = await Promise.all([
      fetchTranslated(mode, 'maps'),
      fetchTranslated(mode, 'traders'),
      fetchTranslated(mode, 'hideout'),
      getJSON(MAP_CONFIG_URL),
    ]);
    if (mode === 'pvp-season') await addZoneTasks(tasksRaw);
    onStatus(TX('Procesando…'));
    const usedItems = new Set();
    const useItem = (id) => { if (id) usedItems.add(id); return id; };
    // Ítems del botín suelto: una lista compartida y cada punto guarda solo índices (pesa mucho menos).
    const lootIds = [];
    const lootPos = new Map();
    const lootIndex = (id) => {
      if (!lootPos.has(id)) { lootPos.set(id, lootIds.length); lootIds.push(useItem(id)); }
      return lootPos.get(id);
    };

    // Misiones
    const qItems = tasksRaw.data.questItems || {};
    const tasks = {};
    for (const task of Object.values(tasksRaw.data.tasks)) {
      const t = tasksRaw.t;
      tasks[task.id] = {
        id: task.id,
        name: t(task.name),
        nameEn: tasksRaw.tEn(task.name),
        trader: task.trader,
        map: task.map || null,
        minLevel: task.minPlayerLevel || 0,
        kappa: !!task.kappaRequired,
        lightkeeper: !!task.lightkeeperRequired,
        faction: task.factionName || 'Any',
        wiki: task.wikiLink,
        image: task.taskImageLink,
        exp: task.experience,
        unlocks: unlocksOf(task, useItem),
        prereqs: (task.taskRequirements || []).map((r) => ({ task: r.task, status: r.status || ['complete'] })),
        traderReqs: (task.traderRequirements || []).map((r) => ({ trader: r.trader, type: r.requirementType, value: r.value })),
        neededKeys: (task.neededKeys || []).map((nk) => ({ map: nk.map, keys: nk.keys.map(useItem) })),
        objectives: task.objectives.map((o) => {
          const obj = {
            id: o.id,
            type: o.type,
            desc: t(o.description),
            descEn: tasksRaw.tEn(o.description),
            optional: !!o.optional,
            count: o.count || 0,
            fir: !!o.foundInRaid,
            maps: o.maps || [],
          };
          if (o.items && o.items.length) obj.items = o.items.slice(0, 40).map(useItem);
          if (o.item) obj.items = [useItem(o.item)];
          if (o.markerItem) obj.markerItem = useItem(o.markerItem);
          if (o.useAny && o.useAny.length) obj.items = o.useAny.map(useItem);
          // Llaves del objetivo: hacen falta todos los grupos; dentro de un grupo sirve cualquiera.
          if (o.requiredKeys && o.requiredKeys.length) obj.keys = o.requiredKeys.map((g) => g.map(useItem));
          // Pide un arma, accesorio o ropa en especial (la descripción dice cuál).
          if ([o.usingWeapon, o.usingWeaponMods, o.wearing].some((x) => x && x.length)) obj.gear = true;
          if (o.zones && o.zones.length) obj.zones = o.zones.map(slimZone);
          if (o.questItem) {
            const qi = qItems[o.questItem] || {};
            obj.questItem = { id: o.questItem, name: t(qi.name), icon: qi.iconLink };
          }
          if (o.possibleLocations && o.possibleLocations.length) {
            obj.locs = o.possibleLocations.map((l) => ({ map: l.map, positions: l.positions.map(p3) }));
          }
          if (o.exitName) obj.exitName = t(o.exitName);
          return obj;
        }),
      };
    }

    // Comerciantes (solo los que dan misiones o piden algo)
    const traderIdsInUse = new Set(Object.values(tasks).map((x) => x.trader));
    const traders = {};
    for (const tr of Object.values(tradersRaw.data)) {
      traders[tr.id] = {
        id: tr.id,
        name: tradersRaw.t(tr.name),
        normalizedName: tr.normalizedName,
        image: tr.imageLink,
        hasTasks: traderIdsInUse.has(tr.id),
        order: TRADER_ORDER.indexOf(tr.normalizedName) === -1 ? 99 : TRADER_ORDER.indexOf(tr.normalizedName),
      };
    }

    // Mapas: extracciones, spawns, enemigos, contenedores, llaves, peligros…
    const itemsEnName = (id) => itemsRaw.tEn((itemsRaw.data.items[id] || {}).name) || '';
    const lootKind = (id) => {
      const n = itemsEnName(id);
      if (/\b(key|keycard)\b/i.test(n)) return 'key';
      return 'loot';
    };
    const mobName = (mob) => mapsRaw.t((mapsRaw.data.mobs[mob] || {}).name || mob);
    // Tipo de enemigo según el "mob" del juego.
    const npcCat = (mob) => {
      if (/sectant/i.test(mob)) return 'cultist';
      if (/blackdiv/i.test(mob)) return 'blackdiv';
      if (/exusec/i.test(mob)) return 'rogue';
      if (/pmcbot/i.test(mob)) return 'raider';
      if (/^boss/i.test(mob)) return 'boss';
      return null;
    };
    const containerTypes = mapsRaw.data.lootContainers || {};
    const stationaryTypes = mapsRaw.data.stationaryWeapons || {};
    const itemName = (id) => itemsRaw.t((itemsRaw.data.items[id] || {}).name) || id;
    const maps = {};
    for (const m of Object.values(mapsRaw.data.maps)) {
      const t = mapsRaw.t;
      const spawns = m.spawns || [];
      const npcs = [];
      for (const b of m.bosses || []) {
        const cat = npcCat(b.mob);
        if (!cat) continue;
        const locs = [];
        const missing = [];
        for (const l of b.spawnLocations || []) {
          let positions = (l.positions || []).map(p3);
          if (!positions.length) positions = spawns.filter((s) => s.zoneName === l.spawnKey && (s.categories || []).includes('boss')).map((s) => p3(s.position));
          if (positions.length) locs.push({ name: t(l.name), chance: l.chance, positions });
          else if (!missing.includes(t(l.name))) missing.push(t(l.name));
        }
        if (locs.length || missing.length) npcs.push({ cat, name: mobName(b.mob), chance: b.spawnChance, locs, missing });
      }
      maps[m.id] = {
        id: m.id,
        name: t(m.name),
        normalizedName: m.normalizedName,
        nameId: m.nameId,
        access: (m.accessKeys || []).map(useItem),
        extracts: (m.extracts || []).filter((e) => e.position).map((e) => ({ key: e.name, name: t(e.name), faction: e.faction || 'shared', pos: p3(e.position) })),
        transits: (m.transits || []).filter((e) => e.position).map((e) => ({ key: e.description, name: t(e.description), pos: p3(e.position) })),
        spawns: spawns.filter((s) => (s.categories || []).includes('player')).map((s) => ({
          side: (s.sides || []).some((x) => x === 'pmc' || x === 'all') ? 'pmc' : 'scav', pos: p3(s.position),
        })),
        npcs,
        loot: (m.lootLoose || []).filter((l) => l.items.length === 1 && l.position).map((l) => ({ item: useItem(l.items[0]), kind: lootKind(l.items[0]), pos: p3(l.position) })),
        // Todo el botín suelto, para "Ítems buscados": [x, y, z, i1, i2, …] con índices en lootIds.
        loose: (m.lootLoose || []).filter((l) => l.position && l.items.length).map((l) => p3(l.position).concat(l.items.map(lootIndex))),
        containers: (m.lootContainers || []).filter((c) => c.position).map((c) => {
          const ct = containerTypes[c.lootContainer] || {};
          return { type: ct.normalizedName || 'container', name: t(ct.name) || TX('Contenedor'), pos: p3(c.position) };
        }),
        locks: (m.locks || []).filter((l) => l.position).map((l) => ({ key: useItem(l.key), keyName: itemName(l.key), type: l.lockType, power: !!l.needsPower, pos: p3(l.position) })),
        switches: (m.switches || []).filter((s) => s.position).map((s) => ({ name: t(s.name), pos: p3(s.position) })),
        hazards: (m.hazards || []).filter((h) => h.position).map((h) => ({
          type: h.hazardType, name: t(h.name), pos: p3(h.position), outline: (h.outline || []).map((o) => [round(o.x), round(o.z)]),
        })),
        stationary: (m.stationaryWeapons || []).filter((w) => w.position).map((w) => ({
          name: itemsRaw.t((stationaryTypes[w.stationaryWeapon] || {}).name) || t((stationaryTypes[w.stationaryWeapon] || {}).name) || TX('Arma fija'), pos: p3(w.position),
        })),
        btr: (m.btrStops || []).filter((x) => typeof x.x === 'number').map((x) => ({ name: t(x.name), pos: [round(x.x), round(x.y), round(x.z)] })),
      };
    }

    // Hideout
    const hideout = Object.values(hideoutRaw.data).map((s) => ({
      id: s.id,
      name: hideoutRaw.t(s.name),
      normalizedName: s.normalizedName,
      image: s.imageLink,
      levels: s.levels.map((lv) => ({
        level: lv.level,
        time: lv.constructionTime,
        items: (lv.itemRequirements || []).map((r) => ({ item: useItem(r.item), count: r.count, fir: !!(r.attributes && r.attributes.foundInRaid) })),
        stations: (lv.stationLevelRequirements || []).map((r) => ({ station: r.station, level: r.level })),
        traders: (lv.traderRequirements || []).map((r) => ({ trader: r.trader, value: r.value })),
        skills: (lv.skillRequirements || []).map((r) => ({ name: hideoutRaw.t(r.skill) || r.name, level: r.level })),
        bonuses: (lv.bonuses || []).map((b) => ({ name: hideoutRaw.t(b.name), type: b.type, value: b.value, skill: b.skill ? hideoutRaw.t(b.skill) : '' })),
      })),
    })).sort((a, b) => a.name.localeCompare(b.name));

    // Catálogo para "Ítems buscados": todos los ítems (menos armas armadas de fábrica) con nombre,
    // nombre corto y página de la wiki, que dice en qué contenedores aparece.
    const catalog = {};
    for (const [id, it] of Object.entries(itemsRaw.data.items)) {
      if ((it.types || []).includes('preset')) continue;
      const wiki = it.wikiLink ? decodeURIComponent(String(it.wikiLink).split('/wiki/')[1] || '') : '';
      catalog[id] = [itemsRaw.t(it.name), itemsRaw.t(it.shortName), wiki];
    }

    // Ítems (solo los que aparecen en misiones/hideout)
    const items = {};
    const allItems = itemsRaw.data.items;
    for (const id of usedItems) {
      const it = allItems[id];
      if (!it) continue;
      items[id] = { n: itemsRaw.t(it.name), s: itemsRaw.t(it.shortName), i: it.iconLink, p: it.avg24hPrice || it.lastLowPrice || it.basePrice || 0 };
    }

    // Configuración de mapas interactivos (proyección, capas, imágenes)
    const mapConfigs = [];
    for (const group of mapConfig) {
      for (const m of group.maps) {
        if (m.projection !== 'interactive') continue;
        mapConfigs.push(Object.assign({ group: group.normalizedName }, m));
      }
    }

    return { version: VERSION, time: Date.now(), mode, tasks, traders, maps, hideout, items, mapConfigs, lootIds, catalog };
  }

  async function load({ mode, force = false, onStatus = () => {} }) {
    const key = `data-${mode}-${LANG}`;
    const cached = await TT.idb.get(key);
    const fresh = cached && cached.version === VERSION && Date.now() - cached.time < MAX_AGE_MS;
    if (cached && cached.version === VERSION && !force && fresh) return cached;
    try {
      const data = await download(mode, onStatus);
      await TT.idb.set(key, data);
      return data;
    } catch (e) {
      // Sin conexión o tarkov.dev caído: usar lo último que tengamos.
      if (cached && cached.version === VERSION) {
        console.warn(TX('Usando datos en caché'), e);
        cached.stale = true;
        return cached;
      }
      throw e;
    }
  }

  return { load };
})();
