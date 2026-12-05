/* Plan sayfası: plan gövdesini yükler, gezinmeyi kurar ve metin olarak yazılmış
   şemaları (akis, sira, zaman, ekran) SVG'ye çevirir. Dış kütüphane yoktur. */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const $ = (s, root = document) => root.querySelector(s);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  const svg = (tag, attrs = {}, parent, text) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text !== undefined) n.textContent = text;
    if (parent) parent.append(n);
    return n;
  };
  const pen = document.createElement('canvas').getContext('2d');
  const widthOf = (text, size = 13, weight = 500) => { pen.font = `${weight} ${size}px Onest, "Segoe UI", system-ui, sans-serif`; return pen.measureText(text).width; };
  const TONES = [['#e5f1fd', '#1f5f9e'], ['#e5def0', '#5c3f8f'], ['#d6edd9', '#1c6a43'], ['#f6f0d8', '#6e5300'], ['#f9e3e0', '#a1271d'], ['#e4e8ee', '#3b4048']];
  const INK = '#0a0a0b', MUTED = '#5b6069', LINE = '#858a94', PAPER = '#ffffff';
  const lines = src => src.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  const wrap = text => text.split(/\\n|<br\s*\/?>/i).map(s => s.trim());

  function canvas(width, height, label) {
    const root = svg('svg', {viewBox: `0 0 ${Math.ceil(width)} ${Math.ceil(height)}`, width: Math.ceil(width), height: Math.ceil(height), role: 'img', 'aria-label': label});
    const defs = svg('defs', {}, root);
    for (const [id, color] of [['ok', LINE], ['ok-koyu', INK]]) {
      const m = svg('marker', {id, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse'}, defs);
      svg('path', {d: 'M0 0L10 5L0 10z', fill: color}, m);
    }
    return root;
  }
  function label(parent, rows, cx, cy, size = 13, weight = 500, fill = INK) {
    const t = svg('text', {x: cx, 'text-anchor': 'middle', 'font-size': size, 'font-weight': weight, fill}, parent);
    const top = cy - ((rows.length - 1) * (size + 5)) / 2;
    rows.forEach((row, i) => svg('tspan', {x: cx, y: top + i * (size + 5), 'dominant-baseline': 'central'}, t, row));
    return t;
  }

  /* ---------- akis: düğümler ve oklar (bağımlılık, bileşen, kullanım durumu, durum şeması) ---------- */
  const ID = '[\\p{L}\\p{N}_.]+';
  const NODE = new RegExp(`^(${ID})(?:\\(\\((.+)\\)\\)|\\[(.+)\\]|\\((.+)\\)|\\{(.+)\\})?$`, 'u');
  const ARROW = /\s*(-->|-\.->|---)(?:\|([^|]*)\|)?\s*/;
  function akis(src) {
    let across = true;
    const nodes = new Map(), edges = [], groups = [];
    const node = token => {
      const m = NODE.exec(token.trim());
      if (!m) throw new Error('Düğüm anlaşılamadı: ' + token);
      let n = nodes.get(m[1]);
      if (!n) { n = {id: m[1], rows: [m[1]], shape: 'kutu', group: -1, order: nodes.size}; nodes.set(m[1], n); }
      const text = m[2] || m[3] || m[4] || m[5];
      if (text) { n.rows = wrap(text); n.shape = m[2] ? 'aktor' : m[3] ? 'kutu' : m[4] ? 'oval' : 'karar'; }
      return n;
    };
    for (const line of lines(src)) {
      let m;
      if ((m = /^yon\s+(LR|TB)$/i.exec(line))) { across = m[1].toUpperCase() === 'LR'; continue; }
      if ((m = /^grup\s+(.+?):\s*(.+)$/i.exec(line))) {
        const index = groups.push({name: m[1], members: []}) - 1;
        for (const token of m[2].split(',')) { const n = node(token); n.group = index; groups[index].members.push(n); }
        continue;
      }
      const parts = line.split(ARROW);
      if (parts.length === 1) { node(line); continue; }
      for (let i = 0; i + 3 < parts.length + 0; i += 3)
        edges.push({a: node(parts[i]), b: node(parts[i + 3]), dashed: parts[i + 1] === '-.->', arrow: parts[i + 1] !== '---', text: (parts[i + 2] || '').trim()});
    }
    const all = [...nodes.values()];
    if (!all.length) throw new Error('Şemada düğüm yok.');
    // Katmanlar: döngü oluşturan oklar katmanlamada yok sayılır.
    const out = new Map(all.map(n => [n, []]));
    const state = new Map();
    const visit = n => {
      state.set(n, 1);
      for (const e of edges.filter(e => e.a === n)) {
        if (state.get(e.b) === 1 || e.a === e.b) { e.back = true; continue; }
        out.get(n).push(e.b);
        if (!state.has(e.b)) visit(e.b);
      }
      state.set(n, 2);
    };
    all.forEach(n => { if (!state.has(n)) visit(n); });
    const depth = new Map();
    const level = n => { if (!depth.has(n)) { depth.set(n, 0); depth.set(n, Math.max(0, ...edges.filter(e => !e.back && e.b === n).map(e => level(e.a) + 1))); } return depth.get(n); };
    all.forEach(level);
    const layers = [];
    all.forEach(n => { n.layer = depth.get(n); (layers[n.layer] ||= []).push(n); });
    for (const n of all) {
      const w = Math.max(...n.rows.map(r => widthOf(r, 13, 600)));
      if (n.shape === 'aktor') { n.w = Math.max(56, w + 8); n.h = 46 + n.rows.length * 18; }
      else if (n.shape === 'karar') { n.w = w + 64; n.h = n.rows.length * 18 + 34; }
      else { n.w = w + (n.shape === 'oval' ? 40 : 28); n.h = n.rows.length * 18 + 20; }
    }
    // Sıra: komşuların ortalamasına göre; grup üyeleri yan yana kalır.
    layers.forEach(layer => layer.forEach((n, i) => { n.pos = i; }));
    for (let sweep = 0; sweep < 4; sweep++)
      for (const layer of sweep % 2 ? [...layers].reverse() : layers) {
        for (const n of layer) {
          const near = edges.filter(e => !e.back && (e.a === n || e.b === n)).map(e => (e.a === n ? e.b : e.a)).filter(o => o.layer !== n.layer);
          n.bary = near.length ? near.reduce((s, o) => s + o.pos, 0) / near.length : n.pos;
        }
        layer.sort((a, b) => (a.group - b.group) || (a.bary - b.bary) || (a.order - b.order));
        layer.forEach((n, i) => { n.pos = i; });
      }
    const GAP = 64, SIDE = 22, PAD = 36;
    const thick = layers.map(layer => Math.max(...layer.map(n => (across ? n.w : n.h))));
    const long = layers.map(layer => layer.reduce((s, n) => s + (across ? n.h : n.w), 0) + SIDE * (layer.length - 1));
    const span = Math.max(...long);
    let along = PAD;
    layers.forEach((layer, i) => {
      let cross = PAD + (span - long[i]) / 2;
      for (const n of layer) {
        const size = across ? n.h : n.w;
        if (across) { n.x = along + (thick[i] - n.w) / 2; n.y = cross; } else { n.y = along + (thick[i] - n.h) / 2; n.x = cross; }
        cross += size + SIDE;
      }
      along += thick[i] + GAP;
    });
    const total = along - GAP + PAD, W = across ? total : span + PAD * 2, H = across ? span + PAD * 2 : total;
    const root = canvas(W, H, 'Akış şeması');
    groups.forEach((g, i) => {
      if (!g.members.length) return;
      const x0 = Math.min(...g.members.map(n => n.x)) - 14, y0 = Math.min(...g.members.map(n => n.y)) - 26;
      const x1 = Math.max(...g.members.map(n => n.x + n.w)) + 14, y1 = Math.max(...g.members.map(n => n.y + n.h)) + 14;
      const [fill, ink] = TONES[i % TONES.length];
      svg('rect', {x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 14, fill, 'fill-opacity': 0.55, stroke: ink, 'stroke-opacity': 0.35, 'stroke-dasharray': '4 4'}, root);
      svg('text', {x: x0 + 12, y: y0 + 15, 'font-size': 11, 'font-weight': 700, fill: ink}, root, g.name);
    });
    const edge = (x, y, n) => { // dikdörtgen kenarındaki nokta
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2, dx = x - cx, dy = y - cy;
      if (!dx && !dy) return [cx, cy];
      const k = Math.min(Math.abs(n.w / 2 / (dx || 1e-9)), Math.abs(n.h / 2 / (dy || 1e-9)));
      return [cx + dx * k, cy + dy * k];
    };
    for (const e of edges) {
      const ac = [e.a.x + e.a.w / 2, e.a.y + e.a.h / 2], bc = [e.b.x + e.b.w / 2, e.b.y + e.b.h / 2];
      let d, mid;
      if (!e.back && e.b.layer > e.a.layer) {
        const p = across ? [e.a.x + e.a.w, ac[1]] : [ac[0], e.a.y + e.a.h], q = across ? [e.b.x, bc[1]] : [bc[0], e.b.y];
        const bend = (across ? q[0] - p[0] : q[1] - p[1]) / 2;
        d = across ? `M${p[0]} ${p[1]}C${p[0] + bend} ${p[1]} ${q[0] - bend} ${q[1]} ${q[0]} ${q[1]}` : `M${p[0]} ${p[1]}C${p[0]} ${p[1] + bend} ${q[0]} ${q[1] - bend} ${q[0]} ${q[1]}`;
        mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      } else {
        const p = edge(bc[0], bc[1], e.a), q = edge(ac[0], ac[1], e.b);
        d = `M${p[0]} ${p[1]}L${q[0]} ${q[1]}`;
        mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      }
      const attrs = {d, fill: 'none', stroke: LINE, 'stroke-width': 1.5};
      if (e.dashed) attrs['stroke-dasharray'] = '5 4';
      if (e.arrow) attrs['marker-end'] = 'url(#ok)';
      svg('path', attrs, root);
      if (e.text) {
        const w = widthOf(e.text, 11, 600) + 10;
        svg('rect', {x: mid[0] - w / 2, y: mid[1] - 9, width: w, height: 18, rx: 6, fill: PAPER}, root);
        label(root, [e.text], mid[0], mid[1], 11, 600, MUTED);
      }
    }
    for (const n of all) {
      const tone = n.group >= 0 ? TONES[n.group % TONES.length] : [PAPER, INK];
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2, paint = {fill: n.group >= 0 ? PAPER : PAPER, stroke: tone[1], 'stroke-width': 1.5};
      if (n.shape === 'aktor') {
        const g = svg('g', {stroke: INK, 'stroke-width': 1.6, fill: 'none', 'stroke-linecap': 'round'}, root), top = n.y + 4;
        svg('circle', {cx, cy: top + 7, r: 7, fill: PAPER}, g);
        svg('path', {d: `M${cx} ${top + 14}v14M${cx - 11} ${top + 20}h22M${cx} ${top + 28}l-9 12M${cx} ${top + 28}l9 12`}, g);
        label(root, n.rows, cx, top + 44 + (n.rows.length * 18) / 2, 13, 600);
        continue;
      }
      if (n.shape === 'karar') svg('path', {d: `M${cx} ${n.y}L${n.x + n.w} ${cy}L${cx} ${n.y + n.h}L${n.x} ${cy}z`, ...paint}, root);
      else svg('rect', {x: n.x, y: n.y, width: n.w, height: n.h, rx: n.shape === 'oval' ? n.h / 2 : 10, ...paint}, root);
      label(root, n.rows, cx, cy, 13, 600);
    }
    return root;
  }

  /* ---------- sira: kim kime ne gönderiyor (UML sıra şeması) ---------- */
  function sira(src) {
    const who = [], steps = [];
    const actor = name => { name = name.trim(); if (!who.includes(name)) who.push(name); return who.indexOf(name); };
    for (const line of lines(src)) {
      let m;
      if ((m = /^katilimci:\s*(.+)$/i.exec(line))) { m[1].split(',').forEach(actor); continue; }
      if ((m = /^not:\s*(.+)$/i.exec(line))) { steps.push({note: m[1]}); continue; }
      if (!(m = /^(.+?)\s*(-->|->)\s*(.+?):\s*(.+)$/.exec(line))) throw new Error('Satır anlaşılamadı: ' + line);
      steps.push({a: actor(m[1]), b: actor(m[3]), dashed: m[2] === '-->', text: m[4]});
    }
    if (!steps.length) throw new Error('Şemada mesaj yok.');
    const widths = who.map(n => Math.max(96, widthOf(n, 13, 700) + 28));
    const gaps = who.map(() => 40);
    for (const s of steps) if (!s.note && s.a !== s.b) {
      const lo = Math.min(s.a, s.b), hi = Math.max(s.a, s.b), need = widthOf(s.text, 12) + 36;
      const have = () => { let d = 0; for (let i = lo; i < hi; i++) d += widths[i] / 2 + gaps[i] + widths[i + 1] / 2; return d; };
      if (have() < need) gaps[lo] += (need - have()) / (hi - lo), gaps.fill(gaps[lo], lo, hi);
    }
    const xs = []; let x = 24;
    who.forEach((_, i) => { xs.push(x + widths[i] / 2); x += widths[i] + gaps[i]; });
    const selfRoom = Math.max(0, ...steps.filter(s => !s.note && s.a === s.b).map(s => xs[s.a] + 44 + widthOf(s.text, 12) + 16));
    const W = Math.max(x - gaps[gaps.length - 1] + 24, selfRoom), TOP = 20, HEAD = 36, STEP = 38, H = TOP + HEAD + steps.length * STEP + 30;
    const root = canvas(W, H, 'Sıra şeması');
    who.forEach((name, i) => {
      svg('line', {x1: xs[i], y1: TOP + HEAD, x2: xs[i], y2: H - 12, stroke: LINE, 'stroke-dasharray': '3 5'}, root);
      svg('rect', {x: xs[i] - widths[i] / 2, y: TOP, width: widths[i], height: HEAD, rx: 10, fill: TONES[i % TONES.length][0], stroke: TONES[i % TONES.length][1], 'stroke-opacity': 0.5}, root);
      label(root, [name], xs[i], TOP + HEAD / 2, 13, 700);
    });
    steps.forEach((s, i) => {
      const y = TOP + HEAD + (i + 1) * STEP;
      if (s.note) { svg('text', {x: 24, y, 'font-size': 12, 'font-style': 'italic', fill: MUTED}, root, s.note); return; }
      const attrs = {fill: 'none', stroke: INK, 'stroke-width': 1.4, 'marker-end': 'url(#ok-koyu)'};
      if (s.dashed) attrs['stroke-dasharray'] = '5 4';
      if (s.a === s.b) {
        svg('path', {d: `M${xs[s.a]} ${y - 10}h34v16h-30`, ...attrs}, root);
        svg('text', {x: xs[s.a] + 44, y: y + 2, 'font-size': 12, fill: INK}, root, s.text);
      } else {
        const dir = xs[s.b] > xs[s.a] ? 1 : -1;
        svg('line', {x1: xs[s.a], y1: y, x2: xs[s.b] - dir * 2, y2: y, ...attrs}, root);
        label(root, [s.text], (xs[s.a] + xs[s.b]) / 2, y - 10, 12, 500);
      }
      svg('text', {x: 8, y: y + 4, 'font-size': 10, 'font-weight': 700, fill: MUTED}, root, String(i + 1));
    });
    return root;
  }

  /* ---------- zaman: aşamalar ve kilometre taşları ---------- */
  function zaman(src) {
    let unit = 'gün', section = -1;
    const rows = [], sections = [];
    for (const line of lines(src)) {
      let m;
      if ((m = /^birim:\s*(.+)$/i.exec(line))) { unit = m[1]; continue; }
      if ((m = /^bolum\s+(.+)$/i.exec(line))) { section = sections.push(m[1]) - 1; rows.push({head: m[1], section}); continue; }
      if (!(m = /^(.+?):\s*(\d+)(?:\s*-\s*(\d+))?\s*(\*)?$/.exec(line))) throw new Error('Satır anlaşılamadı: ' + line);
      rows.push({name: m[1], from: +m[2], to: +(m[3] || m[2]), mile: !!m[4], section});
    }
    const bars = rows.filter(r => !r.head);
    if (!bars.length) throw new Error('Zaman planında satır yok.');
    const first = Math.min(...bars.map(r => r.from)), last = Math.max(...bars.map(r => r.to)), count = last - first + 1;
    if (!(count >= 1 && count <= 400)) throw new Error('Zaman aralığı çizilemeyecek kadar geniş (en çok 400 birim).');
    const LEFT = Math.max(120, ...rows.map(r => widthOf(r.head || r.name, 12, r.head ? 700 : 500))) + 28, COL = Math.max(26, Math.min(56, 620 / count)), ROW = 30, TOP = 34;
    const W = LEFT + count * COL + 16, H = TOP + rows.length * ROW + 12;
    const root = canvas(W, H, 'Zaman planı');
    for (let i = 0; i < count; i++) {
      const x = LEFT + i * COL;
      svg('rect', {x, y: TOP - 6, width: COL, height: H - TOP, fill: i % 2 ? '#f2f6fa' : PAPER}, root);
      label(root, [String(first + i)], x + COL / 2, 18, 11, 600, MUTED);
    }
    svg('text', {x: 12, y: 22, 'font-size': 11, 'font-weight': 700, fill: MUTED}, root, unit);
    rows.forEach((r, i) => {
      const y = TOP + i * ROW;
      svg('text', {x: r.head ? 12 : 24, y: y + ROW / 2 + 4, 'font-size': 12, 'font-weight': r.head ? 700 : 500, fill: INK}, root, r.head || r.name);
      if (r.head) return;
      const [fill, ink] = TONES[(r.section < 0 ? 0 : r.section) % TONES.length], x = LEFT + (r.from - first) * COL;
      if (r.mile) svg('path', {d: `M${x + COL / 2} ${y + 5}l9 10l-9 10l-9 -10z`, fill: INK}, root);
      else svg('rect', {x: x + 3, y: y + 6, width: (r.to - r.from + 1) * COL - 6, height: ROW - 12, rx: 8, fill, stroke: ink, 'stroke-opacity': 0.55}, root);
    });
    return root;
  }

  /* ---------- ekran: cihaz çerçevesi içinde gerçeğe yakın gri taslak ---------- */
  function ekran(src) {
    const frames = [];
    for (const line of lines(src)) {
      let m;
      if ((m = /^ekran\s+(.+?)(?:\s*\((mobil|tablet|masaüstü|masaustu)\))?$/i.exec(line))) { frames.push({name: m[1], kind: (m[2] || 'masaüstü').toLowerCase(), rows: []}); continue; }
      if (!(m = /^(\d+):\s*(.+)$/.exec(line))) throw new Error('Satır anlaşılamadı: ' + line);
      if (!frames.length) frames.push({name: 'Ekran', kind: 'masaüstü', rows: []});
      const boxes = [...m[2].matchAll(/\[([^\]]*?)\s+(\d+)\]/g)].map(b => ({text: b[1].trim(), span: +b[2]}));
      if (!boxes.length) throw new Error('Kutu yok: ' + line);
      frames[frames.length - 1].rows.push({units: +m[1], boxes});
    }
    if (!frames.length) throw new Error('Taslakta ekran yok.');
    // Gerçeğe yakın gri taslak: cihaz çerçevesi ve tanınan arayüz parçaları. Renk ve yazı tipi bilerek nötrdür;
    // onları tasarım aşaması belirler. Parça türü kutunun başındaki ya da sonundaki işaretten okunur.
    const WIDTHS = {mobil: 250, tablet: 390, 'masaüstü': 620, masaustu: 620}, UNIT = 22, GAP = 8, PAD = 12, TITLE = 26, BETWEEN = 32;
    const SURFACE = '#f2f6fa', SOFT = '#e4e8ee', BONE = '#d5dbe3', BEZEL = '#16171a';
    const chrome = f => f.kind === 'mobil' ? {top: 30, bottom: 18, side: 7, r: 30} : f.kind === 'tablet' ? {top: 14, bottom: 14, side: 10, r: 20} : {top: 30, bottom: 2, side: 2, r: 10};
    let x = 8, H = 0;
    for (const f of frames) {
      f.c = chrome(f); f.w = WIDTHS[f.kind]; f.x = x;
      f.h = f.c.top + f.c.bottom + PAD * 2 + f.rows.reduce((sum, r) => sum + r.units * UNIT + GAP, -GAP);
      x += f.w + BETWEEN; H = Math.max(H, f.h);
    }
    const root = canvas(x - BETWEEN + 8, H + TITLE + 12, 'Ekran taslağı');
    const fit = (text, width, size, weight) => { let shown = text; while (shown.length > 1 && widthOf(shown, size, weight) > width) shown = shown.slice(0, -1); return shown === text ? text : shown.slice(0, -1) + '…'; };
    const write = (parent, text, tx, ty, width, size = 11, weight = 600, fill = INK, anchor = 'start') => {
      if (!text || width < 14) return;
      const t = svg('text', {x: tx, y: ty, 'font-size': size, 'font-weight': weight, fill, 'text-anchor': anchor, 'dominant-baseline': 'central'}, parent, fit(text, width, size, weight));
      svg('title', {}, t, text);
    };
    const bones = (g, bx, by, w, h, from = 0) => {  // metin yerine gri çizgiler: içerik var, ne olduğu tasarımda belli olur
      for (let ly = by + from, i = 0; ly + 6 <= by + h; ly += 13, i++) svg('rect', {x: bx, y: ly, width: Math.max(12, w * [1, .86, .62, .94, .7][i % 5]), height: 6, rx: 3, fill: BONE}, g);
    };
    function part(g, b, bx, y, w, h) {
      const raw = b.text, mark = '=#%"!@~'.includes(raw[0]) ? raw[0] : '', tail = /[*>]$/.test(raw) ? raw.slice(-1) : '';
      const text = raw.slice(mark ? 1 : 0, tail ? -1 : undefined).trim();
      if (tail) {                                               // düğme: * ana eylem, > ikincil
        const bh = Math.min(h, 40), by = y + (h - bh) / 2;
        svg('rect', {x: bx, y: by, width: w, height: bh, rx: Math.min(12, bh / 2), fill: tail === '*' ? INK : PAPER, stroke: tail === '*' ? INK : LINE, 'stroke-width': 1.2}, g);
        return write(g, text, bx + w / 2, by + bh / 2, w - 12, 12, 700, tail === '*' ? PAPER : INK, 'middle');
      }
      if (mark === '!') return write(g, text, bx, y + h / 2, w, Math.min(18, 10 + h / 6), 800);          // başlık
      if (mark === '"') { write(g, text, bx, y + 8, w, 11, 700); return bones(g, bx, y, w, h, 22); }       // metin bloğu
      if (mark === '=') {                                       // giriş alanı: etiket üstte, alan altta
        const fh = Math.min(34, Math.max(20, h - 18)), fy = y + h - fh;
        write(g, text, bx, y + 7, w, 10, 600, MUTED);
        svg('rect', {x: bx, y: fy, width: w, height: fh, rx: 8, fill: PAPER, stroke: LINE, 'stroke-width': 1.2}, g);
        return svg('rect', {x: bx + 10, y: fy + fh / 2 - 3, width: Math.min(70, w * .4), height: 6, rx: 3, fill: BONE}, g);
      }
      if (mark === '@') {                                       // gezinme: sekmeler ya da alt çubuk; adlar virgülle
        const names = text.split(',').map(n => n.trim()).filter(Boolean), each = w / Math.max(1, names.length);
        svg('rect', {x: bx, y, width: w, height: h, rx: Math.min(12, h / 2), fill: SURFACE}, g);
        return names.forEach((name, i) => {
          if (!i) svg('rect', {x: bx + 3, y: y + 3, width: each - 6, height: h - 6, rx: Math.min(10, (h - 6) / 2), fill: PAPER, stroke: SOFT}, g);
          write(g, name, bx + each * i + each / 2, y + h / 2, each - 8, 10.5, i ? 600 : 700, i ? MUTED : INK, 'middle');
        });
      }
      svg('rect', {x: bx, y, width: w, height: h, rx: 10, fill: mark === '~' ? SURFACE : PAPER, stroke: SOFT, 'stroke-width': 1.2}, g);
      if (mark === '~') {                                       // görsel yeri: dağ ve güneş
        const cx = bx + w / 2, cy = y + h / 2, sc = Math.min(w, h) / 4;
        if (sc > 6) { svg('circle', {cx: cx - sc * .9, cy: cy - sc * .6, r: sc * .32, fill: BONE}, g); svg('path', {d: `M${cx - sc * 1.6} ${cy + sc}L${cx - sc * .3} ${cy - sc * .2}L${cx + sc * .4} ${cy + sc * .4}L${cx + sc * .9} ${cy - sc * .1}L${cx + sc * 1.7} ${cy + sc}z`, fill: BONE}, g); }
        return write(g, text, bx + 8, y + h - 10, w - 16, 10, 600, MUTED);
      }
      if (h < 48) return write(g, text, bx + w / 2, y + h / 2, w - 12, 11, 600, INK, 'middle');           // kısa kutu: tek satır
      write(g, text, bx + 10, y + 14, w - 20, 11, 700);
      const ix = bx + 10, iy = y + 28, iw = w - 20, ih = h - 36;
      if (mark === '#') {                                       // liste: satır başına nokta ve iki çizgi
        for (let ry = iy; ry + 22 <= iy + ih; ry += 30) {
          svg('circle', {cx: ix + 9, cy: ry + 10, r: 9, fill: SURFACE, stroke: SOFT}, g);
          svg('rect', {x: ix + 26, y: ry + 3, width: Math.max(12, iw * .5 - 26), height: 6, rx: 3, fill: BONE}, g);
          svg('rect', {x: ix + 26, y: ry + 13, width: Math.max(12, iw * .34 - 26), height: 5, rx: 2.5, fill: SOFT}, g);
          if (iw > 150) svg('rect', {x: ix + iw - 34, y: ry + 4, width: 34, height: 12, rx: 6, fill: SURFACE}, g);
          if (ry + 52 <= iy + ih) svg('path', {d: `M${ix} ${ry + 25}H${ix + iw}`, stroke: SOFT}, g);
        }
      } else if (mark === '%') {                                // grafik: sütunlar
        const n = Math.max(3, Math.min(9, Math.floor(iw / 26))), bw = iw / n * .6;
        svg('path', {d: `M${ix} ${iy + ih}H${ix + iw}`, stroke: SOFT}, g);
        for (let i = 0; i < n; i++) { const bar = Math.max(6, ih * [.45, .7, .55, .9, .62, .8, .5, .74, .66][i]); svg('rect', {x: ix + iw / n * i + (iw / n - bw) / 2, y: iy + ih - bar, width: bw, height: bar, rx: 3, fill: i === n - 2 ? INK : BONE}, g); }
      } else bones(g, ix, iy, iw, ih);
    }
    for (const f of frames) {
      const c = f.c, top = TITLE, g = svg('g', {}, root);
      svg('text', {x: f.x + 2, y: 16, 'font-size': 12, 'font-weight': 700, fill: INK}, root, f.name);
      if (f.kind === 'mobil' || f.kind === 'tablet') {
        svg('rect', {x: f.x, y: top, width: f.w, height: f.h, rx: c.r, fill: BEZEL}, g);
        svg('rect', {x: f.x + c.side, y: top + 7, width: f.w - c.side * 2, height: f.h - 14, rx: c.r - 7, fill: PAPER}, g);
        if (f.kind === 'mobil') {
          svg('rect', {x: f.x + f.w / 2 - 32, y: top + 13, width: 64, height: 11, rx: 5.5, fill: BEZEL}, g);
          write(g, '9:41', f.x + 26, top + 19, 40, 10, 700);
          svg('rect', {x: f.x + f.w / 2 - 34, y: top + f.h - 15, width: 68, height: 4, rx: 2, fill: BONE}, g);
        }
      } else {
        svg('rect', {x: f.x, y: top, width: f.w, height: f.h, rx: c.r, fill: PAPER, stroke: LINE, 'stroke-width': 1.4}, g);
        svg('path', {d: `M${f.x} ${top + c.top}H${f.x + f.w}`, stroke: SOFT}, g);
        [0, 1, 2].forEach(i => svg('circle', {cx: f.x + 16 + i * 13, cy: top + c.top / 2, r: 4, fill: BONE}, g));
        svg('rect', {x: f.x + 70, y: top + 8, width: f.w - 140, height: c.top - 16, rx: 7, fill: SURFACE}, g);
      }
      let y = top + c.top + PAD;
      for (const r of f.rows) {
        const total = r.boxes.reduce((sum, b) => sum + b.span, 0), inner = f.w - (c.side + PAD) * 2, h = r.units * UNIT;
        let bx = f.x + c.side + PAD;
        for (const b of r.boxes) {
          const w = (inner + GAP) * (b.span / total) - GAP;
          if (b.text !== '_') part(g, b, bx, y, w, h);
          bx += w + GAP;
        }
        y += h + GAP;
      }
    }
    return root;
  }

  const KINDS = {akis, sira, zaman, ekran};
  function diagrams(root) {
    for (const pre of root.querySelectorAll('pre[data-sema]')) {
      const figure = el('figure', 'sema'), view = el('div', 'sema__view'), source = pre.textContent;
      try {
        const kind = KINDS[pre.dataset.sema];
        if (!kind) throw new Error('Bilinmeyen şema türü: ' + pre.dataset.sema);
        view.append(kind(source));
      } catch (error) {
        view.append(el('p', 'sema__error', 'Şema çizilemedi: ' + error.message));
      }
      const tools = el('div', 'sema__tools'), toggle = el('button', 'btn btn--sm', 'Kaynağı göster');
      toggle.type = 'button';
      const code = el('pre', 'sema__src', source.trim());
      code.hidden = true;
      toggle.onclick = () => { code.hidden = !code.hidden; toggle.textContent = code.hidden ? 'Kaynağı göster' : 'Kaynağı gizle'; };
      tools.append(el('span', 'sema__kind', pre.dataset.baslik || {akis: 'Akış şeması', sira: 'Sıra şeması', zaman: 'Zaman planı', ekran: 'Ekran taslağı'}[pre.dataset.sema] || 'Şema'), toggle);
      figure.append(tools, view, code);
      pre.replaceWith(figure);
    }
  }
  window.RokuPlan = {diagrams};

  /* ---------- sayfa ---------- */
  const body = $('#plan-body');
  if (!body) return;
  const STATUS = {taslak: ['unknown', 'Taslak'], 'onay-bekliyor': ['queued', 'Onay bekliyor'], onayli: ['ready', 'Onaylı'], uygulaniyor: ['running', 'Uygulanıyor'], tamamlandi: ['ready', 'Tamamlandı'], iptal: ['failed', 'İptal']};
  const KIND = {software: 'Yazılım', research: 'Araştırma', marketing: 'Marketing', general: 'Genel'};
  const day = t => t ? new Date(t).toLocaleDateString('tr-TR', {timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long', year: 'numeric'}) : '—';
  const EMBEDDED = window.ROKU_PLAN || null;   // tek başına açılan dışa aktarım: plan sayfanın içinde gelir, sunucu yoktur
  const id = EMBEDDED ? EMBEDDED.id : decodeURIComponent(location.pathname.split('/').filter(Boolean).pop() || '');
  const get = async url => { const r = await fetch(url, {cache: 'no-store'}); if (!r.ok) throw new Error(r.status === 404 ? 'Plan bulunamadı.' : 'HTTP ' + r.status); return r.json(); };

  function outline() {
    const toc = $('#plan-toc'), heads = [...body.querySelectorAll('h2')];
    toc.replaceChildren();
    heads.forEach((h, i) => {
      const section = h.closest('section');
      const anchor = (section && section.id) || h.id || 'bolum-' + (i + 1);
      (section || h).id = anchor;
      h.dataset.no = i + 1;
      const copy = el('a', 'anchor', '#');
      copy.href = '#' + anchor; copy.title = 'Bu bölümün bağlantısı'; copy.setAttribute('aria-label', h.textContent + ' bölümünün bağlantısı');
      h.append(copy);
      const item = el('a', 'toc__item'), no = el('span', 'toc__no', String(i + 1));
      item.href = '#' + anchor; item.append(no, el('span', '', h.firstChild.textContent));
      toc.append(item);
      h._toc = item;
    });
    // Görünür alanın üst kısmına en son giren bölüm işaretlenir.
    const scroller = EMBEDDED ? document.documentElement : $('main.canvas');
    const mark = () => {
      const edge = (EMBEDDED ? 0 : scroller.getBoundingClientRect().top) + 140;
      let current = heads[0];
      for (const h of heads) if (h.getBoundingClientRect().top <= edge) current = h;
      if (current && current._toc.hasAttribute('aria-current')) return;
      toc.querySelectorAll('[aria-current]').forEach(n => n.removeAttribute('aria-current'));
      if (!current) return;
      const item = current._toc;
      item.setAttribute('aria-current', 'true');
      // Dar ekranda liste yana kayan bir şerittir: işaretli bölüm görünür kalsın.
      if (toc.scrollWidth > toc.clientWidth) toc.scrollTo({left: item.offsetLeft - (toc.clientWidth - item.offsetWidth) / 2});
    };
    let queued = false;
    const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; mark(); }); } };
    scroller.addEventListener('scroll', onScroll, {passive: true});
    addEventListener('scroll', onScroll, {passive: true});
    mark();
    $('#plan-rail').hidden = !heads.length;
  }

  // Onay bekleyen planda proje sahibi kararını okuduğu sayfada verir; cevap "Beni bekleyenler"deki ile aynı yoldan gider.
  function approval(plan) {
    const box = $('#plan-approval');
    if (!box) return;
    const ask = !EMBEDDED && plan.approval;
    box.hidden = !ask;
    if (!ask || box.dataset.key === ask.key) return;      // yazılan not yeniden çizimde silinmesin
    box.dataset.key = ask.key;
    const text = el('div', 'approve__text'), acts = el('div', 'approve__acts'), note = el('textarea', 'field__control'), error = el('p', 'approve__error');
    const changed = /^Bu plan daha önce onaylandı;[^\n]*/.exec(ask.context || '');
    text.append(el('strong', '', 'Bu plan onayını bekliyor.'), el('span', '', changed ? changed[0] : 'Okuduktan sonra buradan onaylayabilir ya da değişiklik isteyebilirsin.'));
    note.placeholder = 'Not (isteğe bağlı; değişiklik istiyorsan ne değişsin)'; note.setAttribute('aria-label', 'Not'); note.rows = 2;
    error.hidden = true; error.setAttribute('role', 'alert');
    (ask.options || []).forEach((option, index) => {
      const button = el('button', 'btn' + (index === 0 ? ' btn--primary' : ''), option);
      button.type = 'button';
      button.onclick = async () => {
        acts.querySelectorAll('button').forEach(b => { b.disabled = true; });
        try {
          const r = await fetch('/api/cevaplar', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({answers: [{id: ask.id, key: ask.key, choice: option, note: note.value.trim()}]})});
          if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error || 'HTTP ' + r.status); }
          location.reload();
        } catch (e) { error.textContent = 'Cevap gönderilemedi: ' + e.message; error.hidden = false; acts.querySelectorAll('button').forEach(b => { b.disabled = false; }); }
      };
      acts.append(button);
    });
    box.replaceChildren(text, note, acts, error);
  }

  async function load() {
    try {
      const plan = EMBEDDED || await get('/api/plan/' + encodeURIComponent(id));
      document.title = plan.title + ' · ' + document.title;
      $('#plan-title').textContent = plan.title;
      $('#plan-summary').textContent = plan.summary;
      $('#plan-summary').hidden = !plan.summary;
      const [tone, text] = STATUS[plan.status] || ['unknown', plan.status || 'Durum yok'];
      const chip = $('#plan-status'); chip.className = 'chip chip--' + tone; chip.textContent = text;
      $('#plan-meta').replaceChildren(
        ...[['Kod', plan.id], ['Tür', KIND[plan.kind] || plan.kind || '—'], ['Oluşturuldu', day(plan.created)], ['Güncellendi', day(plan.updated)], ['Dosya', plan.path]]
          .map(([k, v]) => { const d = el('div', 'meta__item'); d.append(el('span', 't-label', k), el('span', k === 'Kod' || k === 'Dosya' ? 'code' : '', v)); return d; }));
      approval(plan);
      body.innerHTML = plan.html; // sunucu izin listesiyle ayıklar; bu sayfa satır içi betik çalıştırmaz
      if (plan.dropped) body.prepend(el('p', 'card card--cream notice', 'Bu planın ' + plan.dropped + ' parçası panoda gösterilmedi (betik, form, çizim, gömülü olmayan görsel ya da kapanmamış blok). Dosyanın tamamı: ' + plan.path));
      for (const table of body.querySelectorAll('table')) { table.classList.add('table'); const box = el('div', 'table-wrap'); table.replaceWith(box); box.append(table); }
      diagrams(body);
      outline();
      const list = EMBEDDED ? [] : (await get('/api/planlar')).plans, at = list.findIndex(p => p.id === plan.id);
      for (const [slot, other, text] of [['#plan-newer', list[at - 1], 'Daha yeni'], ['#plan-older', list[at + 1], 'Daha eski']]) {
        const a = $(slot);
        if (!a) continue;   // dışa aktarımda komşu plan bağlantısı yoktur
        a.hidden = !other;
        if (other) { a.href = '/plan/' + encodeURIComponent(other.id); a.replaceChildren(el('span', 't-label', text), el('strong', '', other.title)); }
      }
      if (location.hash) { const target = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (target) target.scrollIntoView(); }
    } catch (error) {
      $('#plan-title').textContent = 'Plan açılamadı';
      const note = $('#plan-error'); note.textContent = error.message; note.hidden = false;
      $('#plan-rail').hidden = true;
    }
  }
  load();
})();
