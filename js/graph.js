// Diagramas de dependencias (árbol de misiones, mapa del hideout).
// Capas de izquierda a derecha según la cadena de requisitos más larga; dentro de cada capa
// los nodos se ordenan junto a sus padres para cruzar menos líneas.
window.TT = window.TT || {};

TT.graph = (() => {
  // nodes: [{id}], edges: [{from, to}] (from = requisito, to = lo que desbloquea)
  function layout(nodes, edges, { w = 190, h = 46, gapX = 56, gapY = 12, pad = 16 } = {}) {
    const ids = new Set(nodes.map((n) => n.id));
    const parents = {};
    const children = {};
    for (const n of nodes) { parents[n.id] = []; children[n.id] = []; }
    for (const e of edges) {
      if (!ids.has(e.from) || !ids.has(e.to) || e.from === e.to) continue;
      parents[e.to].push(e.from);
      children[e.from].push(e.to);
    }
    // Profundidad = camino más largo desde una raíz (con protección contra ciclos).
    const depth = {};
    const visiting = new Set();
    const getDepth = (id) => {
      if (id in depth) return depth[id];
      if (visiting.has(id)) return 0;
      visiting.add(id);
      const d = parents[id].length ? 1 + Math.max(...parents[id].map(getDepth)) : 0;
      visiting.delete(id);
      return (depth[id] = d);
    };
    nodes.forEach((n) => getDepth(n.id));
    const layers = [];
    for (const n of nodes) (layers[depth[n.id]] = layers[depth[n.id]] || []).push(n.id);
    const row = {};
    layers.forEach((layer, li) => {
      if (li === 0) {
        // Raíces: primero las que tienen más descendencia.
        layer.sort((a, b) => children[b].length - children[a].length);
      } else {
        const bary = (id) => {
          const ps = parents[id].filter((p) => p in row);
          return ps.length ? ps.reduce((s, p) => s + row[p], 0) / ps.length : 1e9;
        };
        layer.sort((a, b) => bary(a) - bary(b));
      }
      // Ubicar cada nodo cerca de sus padres sin solaparse.
      let next = 0;
      for (const id of layer) {
        const ps = parents[id].filter((p) => p in row);
        const want = ps.length ? Math.round(Math.min(...ps.map((p) => row[p]))) : next;
        row[id] = Math.max(next, want);
        next = row[id] + 1;
      }
    });
    const pos = {};
    let maxRow = 0;
    for (const n of nodes) {
      pos[n.id] = { x: pad + depth[n.id] * (w + gapX), y: pad + row[n.id] * (h + gapY), w, h };
      maxRow = Math.max(maxRow, row[n.id]);
    }
    const width = pad * 2 + layers.length * (w + gapX) - gapX;
    const height = pad * 2 + (maxRow + 1) * (h + gapY) - gapY;
    const links = [];
    for (const n of nodes) for (const p of parents[n.id]) links.push({ from: p, to: n.id });
    return { pos, width, height, links };
  }

  // Curvas SVG entre nodos.
  function linksSvg(g, classFor = () => '') {
    const paths = g.links.map((l) => {
      const a = g.pos[l.from], b = g.pos[l.to];
      const x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = b.x, y2 = b.y + b.h / 2;
      const mx = (x1 + x2) / 2;
      return `<path class="${classFor(l)}${l.primary === false ? ' sec' : ''}" d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}"/>`;
    }).join('');
    return `<svg class="graph-links" width="${g.width}" height="${g.height}">${paths}</svg>`;
  }

  // Bosque: separa las cadenas (componentes conectados), dibuja cada una como árbol
  // (columna = profundidad, el hijo va en la fila de su padre y los hermanos debajo)
  // y las apila. Los nodos sueltos (sin requisitos ni dependientes) se devuelven aparte.
  function forest(nodes, edges, { w = 200, h = 48, gapX = 48, gapY = 10, pad = 16, gapComp = 1 } = {}) {
    const ids = new Set(nodes.map((n) => n.id));
    const parents = {}, children = {}, adj = {};
    for (const n of nodes) { parents[n.id] = []; children[n.id] = []; adj[n.id] = []; }
    for (const e of edges) {
      if (!ids.has(e.from) || !ids.has(e.to) || e.from === e.to) continue;
      if (parents[e.to].includes(e.from)) continue;
      parents[e.to].push(e.from); children[e.from].push(e.to);
      adj[e.to].push(e.from); adj[e.from].push(e.to);
    }
    const depth = {};
    const visiting = new Set();
    const getDepth = (id) => {
      if (id in depth) return depth[id];
      if (visiting.has(id)) return 0;
      visiting.add(id);
      const d = parents[id].length ? 1 + Math.max(...parents[id].map(getDepth)) : 0;
      visiting.delete(id);
      return (depth[id] = d);
    };
    nodes.forEach((n) => getDepth(n.id));
    // Componentes conectados
    const comp = {};
    const comps = [];
    for (const n of nodes) {
      if (n.id in comp) continue;
      const list = [];
      const stack = [n.id];
      comp[n.id] = comps.length;
      while (stack.length) {
        const id = stack.pop();
        list.push(id);
        for (const o of adj[id]) if (!(o in comp)) { comp[o] = comps.length; stack.push(o); }
      }
      comps.push(list);
    }
    const isolated = comps.filter((c) => c.length === 1).map((c) => c[0]);
    const chains = comps.filter((c) => c.length > 1);
    // Descendencia total (para ordenar ramas: las largas primero)
    const desc = {};
    const countDesc = (id, seen = new Set()) => {
      if (id in desc) return desc[id];
      let n = 0;
      for (const c of children[id]) if (!seen.has(c)) { seen.add(c); n += 1 + countDesc(c, seen); }
      return (desc[id] = n);
    };
    nodes.forEach((n) => countDesc(n.id));
    // Padre principal: el más profundo (así cada misión queda justo a la derecha de quien la desbloquea).
    const primary = {};
    for (const n of nodes) {
      const ps = parents[n.id];
      if (ps.length) primary[n.id] = ps.reduce((a, b) => (depth[b] > depth[a] || (depth[b] === depth[a] && desc[b] > desc[a]) ? b : a));
    }
    const row = {};
    let rowBase = 0;
    chains.sort((a, b) => b.length - a.length);
    for (const c of chains) {
      let counter = rowBase;
      const place = (id) => {
        const kids = children[id].filter((k) => primary[k] === id).sort((a, b) => desc[b] - desc[a]);
        if (!kids.length) { row[id] = counter++; return; }
        kids.forEach(place);
        row[id] = row[kids[0]];
      };
      const roots = c.filter((id) => !parents[id].length).sort((a, b) => desc[b] - desc[a]);
      roots.forEach(place);
      rowBase = counter + gapComp;
    }
    const pos = {};
    let maxDepth = 0;
    for (const c of chains) for (const id of c) {
      pos[id] = { x: pad + depth[id] * (w + gapX), y: pad + row[id] * (h + gapY), w, h };
      maxDepth = Math.max(maxDepth, depth[id]);
    }
    const width = pad * 2 + (maxDepth + 1) * (w + gapX) - gapX;
    const height = chains.length ? pad * 2 + (rowBase - gapComp) * (h + gapY) - gapY : 0;
    const links = [];
    for (const c of chains) for (const id of c) for (const pr of parents[id]) links.push({ from: pr, to: id, primary: primary[id] === pr });
    return { pos, width, height, links, isolated };
  }

  return { layout, forest, linksSvg };
})();
