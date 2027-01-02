// Reglas de progreso: estado de cada misión, completar en cascada, ítems necesarios.
window.TT = window.TT || {};

TT.logic = (() => {
  const STATUS_LABEL = {
    available: TX('Disponible'),
    active: TX('Activa'),
    locked: TX('Bloqueada'),
    completed: TX('Completada'),
    failed: TX('Fallida'),
    unavailable: TX('Otra facción'),
  };

  function factionOk(task) {
    return task.faction === 'Any' || task.faction === TT.progress.faction;
  }

  function prereqMet(req) {
    if (req.anyOf) return req.anyOf.some(prereqMet);   // basta con una de varias
    const st = TT.progress.tasks[req.task] || (cerrada(TT.D.tasks[req.task]) ? 'failed' : undefined);
    return req.status.some((s) => {
      if (s === 'complete') return st === 'completed';
      if (s === 'active') return st === 'active' || st === 'completed';
      if (s === 'failed') return st === 'failed';
      return false;
    });
  }

  // Se pierde al completar su alternativa (p. ej. Chemical - Part 4, Big Customer u Out of Curiosity: solo una).
  const cerrada = (task) => !!task && (task.fails || []).some((id) => TT.progress.tasks[id] === 'completed');

  // Quien la da todavía no está desbloqueado (Jaeger, Ref): no hay nada suyo marcado ni su nivel puesto.
  function faltaComerciante(task) {
    if (TT.progress.traders[task.trader] != null) return null;
    if (abreDe !== TT.D) { abreDe = TT.D; abre = {}; for (const t of Object.values(TT.D.tasks)) for (const u of t.unlocks || []) if (u.kind === 'trader') abre[u.trader] = t; }
    const q = abre[task.trader];
    if (!q || q.id === task.id || TT.progress.tasks[q.id] === 'completed') return null;
    return Object.keys(TT.progress.tasks).some((id) => (TT.D.tasks[id] || {}).trader === task.trader) ? null : q;
  }
  let abre = null, abreDe = null;

  function taskStatus(task) {
    const stored = TT.progress.tasks[task.id];
    if (stored === 'completed' || stored === 'failed' || stored === 'active') return stored;
    if (!factionOk(task)) return 'unavailable';
    if (cerrada(task)) return 'failed';
    if (faltaComerciante(task) || task.traderReqs.some((r) => r.type === 'reputation')) return 'locked';   // la reputación no se puede saber: se dice cuál pide
    if (task.minLevel > TT.progress.level) return 'locked';
    if (!traderOk(task)) return 'locked';
    if (!task.prereqs.every(prereqMet)) return 'locked';
    if (faltaCapitulo(task)) return 'locked';
    if (TT.lealtad.falta(task)) return 'locked';   // el juego aún no la ofrece: pide más misiones de ese nivel
    return 'available';
  }

  // Misión que sale de un capítulo de Historia: hasta que no haya un paso marcado de ese capítulo, sigue bloqueada.
  function faltaCapitulo(task) {
    return !!task.historia && !Object.keys((TT.progress.story || {})[task.historia] || {}).length;
  }

  function traderLevel(traderId) {
    return TT.progress.traders[traderId] || 1;
  }

  function traderOk(task) {
    return task.traderReqs.every((r) => r.type !== 'level' || traderLevel(r.trader) >= r.value);
  }

  function lockReasons(task) {
    const reasons = [];
    if (task.minLevel > TT.progress.level) reasons.push(TX`Nivel ${task.minLevel}`);
    for (const r of task.traderReqs) {
      if (r.type === 'level' && traderLevel(r.trader) < r.value) reasons.push(`${(TT.D.traders[r.trader] || {}).name} LL${r.value}`);
    }
    const uq = faltaComerciante(task);
    if (uq) reasons.push(uq.name);
    for (const r of task.traderReqs) if (r.type === 'reputation') reasons.push(r.value < 0 ? TX`reputación ${r.value} o menos con ${(TT.D.traders[r.trader] || {}).name}` : TX`reputación ${r.value} con ${(TT.D.traders[r.trader] || {}).name}`);
    if (faltaCapitulo(task)) reasons.push(TX`Capítulo «${task.historia}» de Historia`);
    const f = TT.lealtad.falta(task);
    if (f) reasons.push(TX`${f.need} misiones de lealtad ${f.ll} completadas (llevas ${f.have})`);
    for (const req of task.prereqs) {
      if (!prereqMet(req)) {
        if (req.anyOf) {
          reasons.push(req.anyOf.map((a) => (TT.D.tasks[a.task] || {}).name).filter(Boolean).join(TX.en ? ' or ' : ' o '));
          continue;
        }
        const t = TT.D.tasks[req.task];
        if (t) reasons.push(t.name);
      }
    }
    return reasons;
  }

  // Marca la misión. Si queda activa o completada, las anteriores que exige ya se hicieron:
  // se marcan como completadas en cascada.
  function setTaskStatus(taskId, status) {
    let cascaded = 0;
    // Lo que había antes de completarla o fallarla, con las previas que se marquen: «Deshacer» lo repone.
    const D = TT.progress.deshacer = TT.progress.deshacer || {}, habia = TT.progress.tasks[taskId] || null, antes = { [taskId]: habia };
    if (!status && D[taskId] && (habia === 'completed' || habia === 'failed')) {
      for (const [id, st] of Object.entries(D[taskId])) {
        if (id !== taskId && TT.progress.tasks[id] !== 'completed') continue; // ya se cambió aparte
        if (st) TT.progress.tasks[id] = st; else delete TT.progress.tasks[id];
        delete D[id];
        if (id !== taskId) cascaded--;
      }
      delete D[taskId];
      TT.saveProgress();
      return cascaded;
    }
    for (const k in D) if (k !== taskId) delete D[k][taskId]; // puesta a propósito: deshacer otra no la toca
    if (status === 'completed' || status === 'active') {
      const stack = [taskId];
      const seen = new Set();
      while (stack.length) {
        const id = stack.pop();
        if (seen.has(id)) continue;
        seen.add(id);
        const t = TT.D.tasks[id];
        if (!t) continue;
        if (id !== taskId || status === 'completed') for (const otra of t.incluye || []) {
          if (TT.D.tasks[otra] && TT.progress.tasks[otra] !== 'completed') { antes[otra] = TT.progress.tasks[otra] || null; TT.progress.tasks[otra] = 'completed'; cascaded++; }
        }
        for (const req of t.prereqs) {
          if (req.status.includes('complete') && TT.progress.tasks[req.task] !== 'completed' && !(req.status.length > 1 && prereqMet(req))) {
            antes[req.task] = TT.progress.tasks[req.task] || null;
            TT.progress.tasks[req.task] = 'completed';
            cascaded++;
            stack.push(req.task);
          }
        }
      }
    }
    if (status) TT.progress.tasks[taskId] = status;
    else delete TT.progress.tasks[taskId];
    if (status !== 'completed' && status !== 'failed') delete D[taskId];
    else if (status !== habia) D[taskId] = antes;
    TT.saveProgress();
    return cascaded;
  }

  function objectiveDone(objId) {
    return !!TT.progress.objectives[objId];
  }

  function toggleObjective(objId, value) {
    if (value) TT.progress.objectives[objId] = true;
    else delete TT.progress.objectives[objId];
    TT.saveProgress();
  }

  // Misiones que cuentan como "pendientes" en el mapa.
  function isWorkingTask(task, onlyActive) {
    const st = taskStatus(task);
    return onlyActive ? st === 'active' : st === 'active' || st === 'available';
  }

  // Grupo de mapa (factory incluye night-factory, etc.) -> ids de mapa de la API.
  function mapIdsForConfig(cfg) {
    const names = [cfg.key, ...(cfg.altMaps || [])];
    if (cfg.key === 'ground-zero') names.push('ground-zero-21', 'ground-zero-tutorial');
    if (cfg.key === 'factory') names.push('night-factory');
    return Object.values(TT.D.maps).filter((m) => names.includes(m.normalizedName)).map((m) => m.id);
  }

  function configForMapId(mapId) {
    const m = TT.D.maps[mapId];
    if (!m) return null;
    return TT.D.mapConfigs.find((c) => mapIdsForConfig(c).includes(mapId)) || null;
  }

  // Ítems necesarios para misiones pendientes y para mejorar el hideout.
  function neededItems() {
    const need = {}; // id -> {quest, questFir, hideout, hideoutFir, uses: []}
    const add = (id, count, fir, source, label) => {
      if (!need[id]) need[id] = { id, quest: 0, questFir: 0, hideout: 0, hideoutFir: 0, uses: [] };
      const n = need[id];
      if (source === 'quest') { if (fir) n.questFir += count; else n.quest += count; }
      else { if (fir) n.hideoutFir += count; else n.hideout += count; }
      n.uses.push(label);
    };
    for (const task of Object.values(TT.D.tasks)) {
      const st = taskStatus(task);
      if (st === 'completed' || st === 'failed' || st === 'unavailable') continue;
      if (task.prestigio > 1 && st === 'locked') continue; // lo que pide un prestigio futuro no se junta todavía
      for (const o of task.objectives) {
        if (o.type !== 'giveItem' || !o.items || o.items.length !== 1 || objectiveDone(o.id)) continue;
        add(o.items[0], o.count || 1, o.fir, 'quest', `${task.name} (${o.count})`);
      }
    }
    for (const station of TT.D.hideout) {
      const cur = TT.progress.hideout[station.id] || 0;
      for (const lv of station.levels) {
        if (lv.level <= cur) continue;
        for (const r of lv.items) add(r.item, r.count, r.fir, 'hideout', `${station.name} ${lv.level} (${r.count})`);
      }
    }
    return Object.values(need);
  }

  return { STATUS_LABEL, prereqMet, taskStatus, lockReasons, traderLevel, setTaskStatus, objectiveDone, toggleObjective, isWorkingTask, mapIdsForConfig, configForMapId, neededItems, factionOk };
})();
