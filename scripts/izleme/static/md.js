// Markdown'u güvenli DOM düğümlerine çevirir: HTML olarak değil, metin olarak işlenir.
// Proje kayıtlarında kullanılan alt küme: başlık, paragraf, liste, tablo, kod, alıntı, bağlantı.
(function () {
  const el = (tag, text) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; return n; };
  const slug = t => t.toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');

  // Göreli bağlantıyı belgenin klasörüne göre çözer; proje dışına çıkan yol null döner.
  function resolve(base, target) {
    const parts = base.split('/').slice(0, -1);
    for (const p of target.split('/')) {
      if (p === '..') { if (!parts.length) return null; parts.pop(); }
      else if (p && p !== '.') parts.push(p);
    }
    return parts.join('/');
  }
  function link(base, href, children) {
    const a = el('a'); a.append(...children);
    if (/^https?:\/\//i.test(href)) { a.href = href; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; }
    if (href.startsWith('#')) { a.href = '#' + slug(decodeURIComponent(href.slice(1))); return a; }
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) { const s = el('span'); s.append(...children); return s; }
    const [raw, hash] = href.split('#'), path = resolve(base, decodeURIComponent(raw));
    if (path === null) { const s = el('span'); s.append(...children); return s; }
    const plan = path.match(/^plans\/(P-[0-9]{2,}-[a-z0-9-]+)\.html$/);
    if (plan) { a.href = '/plan/' + plan[1]; return a; }
    const file = /\.md$/i.test(path) ? path : (path ? path + '/README.md' : 'README.md');
    if (/\.md$/i.test(path) || !/\.[a-z0-9]+$/i.test(path)) { a.href = '/belge?yol=' + encodeURIComponent(file) + (hash ? '#' + slug(hash) : ''); return a; }
    const s = el('span'); s.append(...children); s.title = path + ' (panoda açılmaz)'; s.className = 'md-file'; return s;
  }
  const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\[[^\]\n]*\]\([^)\s]+\))|(\*[^*\s][^*\n]*\*)|(https?:\/\/[^\s<>)]+)/g;
  function inline(base, text) {
    const out = []; let last = 0;
    for (const m of text.matchAll(INLINE)) {
      if (m.index > last) out.push(document.createTextNode(text.slice(last, m.index)));
      const t = m[0];
      if (m[1]) out.push(el('code', t.slice(1, -1)));
      else if (m[2]) { const b = el('strong'); b.append(...inline(base, t.slice(2, -2))); out.push(b); }
      else if (m[3]) { const cut = t.lastIndexOf(']('); out.push(link(base, t.slice(cut + 2, -1), inline(base, t.slice(1, cut)))); }
      else if (m[4]) { const i = el('em'); i.append(...inline(base, t.slice(1, -1))); out.push(i); }
      else out.push(link(base, t, [document.createTextNode(t)]));
      last = m.index + t.length;
    }
    if (last < text.length) out.push(document.createTextNode(text.slice(last)));
    return out;
  }
  const cells = line => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
  const isRule = line => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line);
  const item = line => line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);

  function list(base, lines, start) {
    const first = item(lines[start]), indent = first[1].length, root = el(/\d/.test(first[2]) ? 'ol' : 'ul');
    let i = start, current = null;
    while (i < lines.length) {
      const m = item(lines[i]);
      if (m && m[1].length === indent) {
        current = el('li');
        const box = m[3].match(/^\[( |x|X)\]\s+(.*)$/);
        if (box) { current.className = 'md-task'; current.dataset.done = box[1] === ' ' ? '0' : '1'; current.append(...inline(base, box[2])); }
        else current.append(...inline(base, m[3]));
        root.append(current); i++;
      } else if (m && m[1].length > indent && current) {
        const [sub, next] = list(base, lines, i); current.append(sub); i = next;
      } else if (!m && lines[i].trim() && /^\s+/.test(lines[i]) && current) {
        current.append(document.createTextNode(' '), ...inline(base, lines[i].trim())); i++;
      } else break;
    }
    return [root, i];
  }

  // Düğümleri ve başlık listesini döndürür. `skipTitle`: ilk H1 sayfa başlığı olarak ayrıca gösteriliyorsa atlanır.
  function render(markdown, base, skipTitle) {
    const lines = markdown.replace(/<!--[\s\S]*?-->/g, '').replace(/\r\n?/g, '\n').split('\n');
    const out = [], heads = [], used = new Map();
    let i = 0, skipped = !skipTitle;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }
      const fence = line.match(/^\s*(```|~~~)/);
      if (fence) {
        const body = []; i++;
        while (i < lines.length && !lines[i].trim().startsWith(fence[1])) body.push(lines[i++]);
        i++;
        const pre = el('pre'); pre.append(el('code', body.join('\n'))); out.push(pre); continue;
      }
      const h = line.match(/^(#{1,6})\s+(.*?)\s*#*$/);
      if (h) {
        i++;
        if (h[1].length === 1 && !skipped) { skipped = true; continue; }
        const level = Math.min(Math.max(h[1].length, 2), 4), node = el('h' + level);
        node.append(...inline(base, h[2]));
        let id = slug(node.textContent) || 'bolum'; const n = used.get(id) || 0; used.set(id, n + 1); if (n) id += '-' + (n + 1);
        node.id = id; out.push(node);
        if (level === 2) heads.push({id, text: node.textContent, node});
        continue;
      }
      if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { out.push(el('hr')); i++; continue; }
      if (line.includes('|') && i + 1 < lines.length && isRule(lines[i + 1])) {
        const wrap = el('div'), table = el('table'), head = el('thead'), body = el('tbody'), tr = el('tr'), names = cells(line);
        wrap.className = 'table-wrap'; table.className = 'table';
        for (const c of names) { const th = el('th'); th.scope = 'col'; th.append(...inline(base, c)); tr.append(th); }
        head.append(tr); i += 2;
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
          const row = el('tr');
          cells(lines[i]).forEach((c, k) => { const td = el('td'); td.dataset.label = names[k] || ''; td.append(...inline(base, c)); row.append(td); });
          body.append(row); i++;
        }
        table.append(head, body); wrap.append(table); out.push(wrap); continue;
      }
      if (/^\s*>/.test(line)) {
        const quote = el('blockquote'), body = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ''));
        quote.append(...inline(base, body.join(' '))); out.push(quote); continue;
      }
      if (item(line)) { const [node, next] = list(base, lines, i); out.push(node); i = next; continue; }
      const para = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*(```|~~~)|\s*>)/.test(lines[i]) && !item(lines[i])
             && !(lines[i].includes('|') && i + 1 < lines.length && isRule(lines[i + 1]))) para.push(lines[i++].trim());
      const p = el('p');
      para.forEach((text, k) => { if (k) p.append(el('br')); p.append(...inline(base, text)); });
      out.push(p);
    }
    return {nodes: out, heads};
  }
  window.RokuMarkdown = {render, slug};
})();
