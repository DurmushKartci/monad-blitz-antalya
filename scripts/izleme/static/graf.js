      "use strict";
      const $ = (s) => document.querySelector(s),
        canvas = $("canvas"),
        ctx = canvas.getContext("2d");
      const reduced = matchMedia("(prefers-reduced-motion: reduce)"),
        dark = matchMedia("(prefers-color-scheme: dark)");
      let nodes = [],
        edges = [],
        byId = new Map(),
        neighbors = new Map(),
        selected = null,
        hovered = null,
        matches = new Set(),
        searching = false;
      let width = 1,
        height = 1,
        scale = 1,
        tx = 0,
        ty = 0,
        treeEdges = [],
        rootNode = null,
        colors = {},
        groupColors = new Map(),
        lastData = null,
        initialFit = false;
      // Yerleşim: her klasörün içindekiler kendi çevresinde bir çember üzerinde durur.
      const LAYOUT = Object.freeze({
        leaf: 11, // bir dosyanın kapladığı yarıçap
        core: 20, // klasör düğümünün çevresindeki boşluk
        gap: 5, // kardeşler arası boşluk
        push: 1.6, // büyük alt ağacın üst klasörden uzaklığı (kendi yarıçapının katı)
        fan: Math.PI * 1.55, // alt klasörün çocuklarına ayırdığı açı (kalan, üst klasöre bakar)
      });
      const VIEW = Object.freeze({
        minScale: 0.04,
        maxScale: 8,
        wheel: 0.0035,
        smoothMs: 120,
      });
      let signature = "",
        changeNote = "",
        labelBoxes = [],
        zoomFrame = 0,
        zoomMotion = null;
      const mobile = matchMedia("(max-width: 900px)");
      $("#graph-options").open = !mobile.matches;
      mobile.addEventListener("change", () => {
        $("#graph-options").open = !mobile.matches;
      });
      const touchLocked = () => false;
      // Sağdaki ada sütunu grafın üstünü örter; ortalama ve sığdırma kalan alana göre yapılır.
      const inset = () => ({
        left: 24,
        right: mobile.matches ? 24 : 352,
        top: mobile.matches ? 72 : 24,
        bottom: mobile.matches ? 72 : 24,
      });
      const middle = () => {
        const i = inset();
        return {
          x: (i.left + width - i.right) / 2,
          y: (i.top + height - i.bottom) / 2,
        };
      };
      const pointers = new Map();
      let gesture = null,
        drag = null,
        moved = false;
      const paletteLight = [
        "#2865a1",
        "#8750a1",
        "#257769",
        "#a45e20",
        "#ac3f66",
        "#5963a2",
        "#687124",
        "#a53624",
        "#317d94",
        "#885c4a",
      ];
      const paletteDark = [
        "#83b9ec",
        "#c69fe7",
        "#77cbbb",
        "#e4af75",
        "#ec93b3",
        "#a8afea",
        "#c3cc7c",
        "#ff9984",
        "#79d6ec",
        "#d3b49a",
      ];
      const radius = (n) =>
        n === rootNode
          ? 13
          : n.folder
            ? 6 + Math.min(7, Math.sqrt(n.leaves) * 0.9)
            : 3.5 + Math.min(5, Math.sqrt(n.in) * 1.1);
      const statusOf = (n) =>
        n.synthetic
          ? `${n.leaves} dosya`
          : [
          n.reachable ? "Ulaşılabilir" : "Ulaşılamayan",
          n.orphan ? "Yetim" : "",
          n.deadEnd ? "Çıkmaz" : "",
          n.large ? "Büyük (>1 MiB), taranmadı" : "",
          n.unreadable ? "Okunamadı" : "",
        ]
          .filter(Boolean)
          .join(" · ");
      function element(tag, text, parent) {
        const e = document.createElement(tag);
        if (text !== undefined) e.textContent = text;
        if (parent) parent.append(e);
        return e;
      }
      function theme() {
        const css = getComputedStyle(document.documentElement);
        for (const key of ["paper", "ink", "muted", "accent", "red", "edge"])
          colors[key] = css.getPropertyValue("--" + key).trim();
        const palette = dark.matches ? paletteDark : paletteLight;
        const counts = new Map();
        nodes.forEach((n) =>
          counts.set(n.group, (counts.get(n.group) || 0) + 1),
        );
        const groups = [...counts.keys()].sort(
          (a, b) => counts.get(b) - counts.get(a) || a.localeCompare(b),
        );
        groups.forEach((g, i) =>
          groupColors.set(
            g,
            palette[i] ||
              `hsl(${Math.round((i * 137.5) % 360)} ${dark.matches ? "55% 70%" : "42% 40%"})`,
          ),
        );
        $("#groups").replaceChildren();
        groups.forEach((g) => {
          const e = element("span", undefined, $("#groups"));
          e.className = "key";
          const sw = element("span", undefined, e);
          sw.className = "swatch";
          sw.style.setProperty("--color", groupColors.get(g));
          element("span", g, e);
        });
        draw();
      }
      // Aşağıdan yukarı: her klasörde dosyalar yakın halkaya, alt klasörler dış halkaya dizilir.
      function measure(n) {
        n.leaves = n.folder ? 0 : 1;
        n.r = LAYOUT.leaf;
        if (!n.children.length) return;
        for (const c of n.children) {
          measure(c);
          n.leaves += c.leaves;
        }
        n.fan = n.parent ? LAYOUT.fan : Math.PI * 2;
        const base = LAYOUT.leaf + LAYOUT.gap + LAYOUT.core,
          files = n.children.filter((c) => !c.folder),
          folders = n.children.filter((c) => c.folder);
        let inner = 0;
        if (files.length) {
          const half = Math.min(Math.PI / 2, n.fan / (2 * files.length));
          inner = Math.max(base, (LAYOUT.leaf + LAYOUT.gap) / Math.sin(half));
          for (const c of files) {
            c.reach = inner;
            c.half = Math.asin((LAYOUT.leaf + LAYOUT.gap) / inner);
          }
          n.r = inner + LAYOUT.leaf;
        }
        if (folders.length) {
          // Küçük alt klasör yakında durur; büyük alt ağaç kendi boyu kadar dışarı itilir.
          const reach = (c, rho) =>
            Math.max(
              rho,
              c.r * LAYOUT.push + LAYOUT.core,
              inner ? inner + LAYOUT.leaf + LAYOUT.gap + c.r * 0.75 : 0,
            );
          const half = (c, rho) =>
            Math.asin(Math.min(1, (c.r + LAYOUT.gap) / reach(c, rho)));
          const need = (rho) =>
            folders.reduce((sum, c) => sum + 2 * half(c, rho), 0);
          let low = Math.max(base, inner + LAYOUT.core),
            high = low;
          while (need(high) > n.fan) high *= 1.4;
          for (let i = 0; i < 24 && high - low > 0.5; i++) {
            const mid = (low + high) / 2;
            if (need(mid) > n.fan) low = mid;
            else high = mid;
          }
          for (const c of folders) {
            c.reach = reach(c, high);
            c.half = half(c, high);
            n.r = Math.max(n.r, c.reach + c.r);
          }
        }
      }
      // Yukarıdan aşağı: çocuklar, üst klasörden uzağa bakan yay üzerine dizilir.
      function place(n, x, y, direction) {
        n.x = x;
        n.y = y;
        for (const ring of [
          n.children.filter((c) => !c.folder),
          n.children.filter((c) => c.folder),
        ]) {
          if (!ring.length) continue;
          const used = ring.reduce((sum, c) => sum + 2 * c.half, 0),
            slack = Math.max(0, n.fan - used) / ring.length;
          let angle = direction - n.fan / 2;
          for (const c of ring) {
            angle += slack / 2 + c.half;
            place(
              c,
              x + Math.cos(angle) * c.reach,
              y + Math.sin(angle) * c.reach,
              angle,
            );
            angle += c.half + slack / 2;
          }
        }
      }
      function shift(n, dx, dy) {
        n.x += dx;
        n.y += dy;
        n.moved = true;
        for (const c of n.children) shift(c, dx, dy);
      }
      function draw() {
        ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
        ctx.clearRect(0, 0, width, height);
        ctx.translate(tx, ty);
        ctx.scale(scale, scale);
        const focus = hovered || selected,
          near = focus ? neighbors.get(focus.id) : null;
        const visible = (n) => !focus || n === focus || near?.has(n.id);
        const lineage = new Set();
        for (let n = focus; n; n = n.parent) lineage.add(n);
        // Bağlantılar altta: ince ve kesikli.
        if ($("#links").checked)
          for (const e of edges) {
            const active = focus && (e.a === focus || e.b === focus);
            ctx.globalAlpha = active ? 0.9 : focus ? 0.04 : 0.2;
            ctx.strokeStyle = e.broken ? colors.red : colors.edge;
            ctx.lineWidth = (active ? 1.6 : 1) / scale;
            ctx.setLineDash([4 / scale, 4 / scale]);
            ctx.beginPath();
            ctx.moveTo(e.a.x, e.a.y);
            ctx.lineTo(e.b.x, e.b.y);
            ctx.stroke();
            if (active || scale > 1.15) {
              const angle = Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x),
                r = radius(e.b) + 3 / scale,
                x = e.b.x - Math.cos(angle) * r,
                y = e.b.y - Math.sin(angle) * r;
              ctx.setLineDash([]);
              ctx.beginPath();
              ctx.moveTo(
                x - (Math.cos(angle - 0.45) * 6) / scale,
                y - (Math.sin(angle - 0.45) * 6) / scale,
              );
              ctx.lineTo(x, y);
              ctx.lineTo(
                x - (Math.cos(angle + 0.45) * 6) / scale,
                y - (Math.sin(angle + 0.45) * 6) / scale,
              );
              ctx.stroke();
            }
          }
        // Hiyerarşi üstte: kalın, düz ve klasör renginde; köke yaklaştıkça kalınlaşır.
        ctx.setLineDash([]);
        ctx.lineCap = "round";
        for (const e of treeEdges) {
          const active = !focus || lineage.has(e.b) || e.a === focus;
          ctx.globalAlpha = active ? 0.85 : 0.14;
          ctx.strokeStyle = groupColors.get(e.b.group);
          ctx.lineWidth =
            Math.max(1.4, 3.6 - e.b.depth * 0.6) *
            Math.max(1, Math.min(2.2, 0.55 / scale));
          ctx.beginPath();
          ctx.moveTo(e.a.x, e.a.y);
          ctx.lineTo(e.b.x, e.b.y);
          ctx.stroke();
        }
        for (const n of nodes) {
          const active = visible(n) || lineage.has(n),
            matched = matches.has(n.id),
            color = n.type === "kırık" ? colors.red : groupColors.get(n.group);
          ctx.globalAlpha = active ? (n.reachable ? 1 : 0.5) : 0.12;
          if (searching && !matched && n !== selected) ctx.globalAlpha *= 0.3;
          ctx.setLineDash(
            n.type === "kırık" || !n.reachable ? [3 / scale, 3 / scale] : [],
          );
          ctx.beginPath();
          ctx.arc(n.x, n.y, radius(n), 0, 2 * Math.PI);
          if (n === rootNode) {
            ctx.fillStyle = colors.ink;
            ctx.fill();
          } else if (n.folder) {
            // Klasör: içi boş, klasör renginde kalın halka.
            ctx.fillStyle = colors.paper;
            ctx.strokeStyle = color;
            ctx.lineWidth = 3;
            ctx.fill();
            ctx.stroke();
          } else {
            ctx.fillStyle = color;
            ctx.strokeStyle = colors.paper;
            ctx.lineWidth = 1 / scale;
            ctx.fill();
            ctx.stroke();
          }
          if (n.orphan || n.id === "README.md" || n === selected || matched) {
            ctx.setLineDash([]);
            ctx.lineWidth = (n === selected || matched ? 2 : 1) / scale;
            ctx.strokeStyle =
              n === selected || matched ? colors.accent : colors.ink;
            ctx.beginPath();
            ctx.arc(n.x, n.y, radius(n) + 4 / scale, 0, 2 * Math.PI);
            ctx.stroke();
          }
        }
        // Labels are laid out in screen pixels; high-degree hubs claim space first.
        labelBoxes = [];
        ctx.setLineDash([]);
        const face = (n) =>
          `${n.folder ? 700 : 500} ${12 / scale}px Onest,-apple-system,BlinkMacSystemFont,Arial`;
        const ranked = [...nodes].sort(
          (a, b) =>
            Number(b === focus || matches.has(b.id)) -
              Number(a === focus || matches.has(a.id)) ||
            Number(b.folder) - Number(a.folder) ||
            (a.folder ? a.depth - b.depth || b.leaves - a.leaves : b.in - a.in),
        );
        for (const n of ranked) {
          if (
            !visible(n) ||
            (searching && !matches.has(n.id) && n !== selected)
          )
            continue;
          if (!(
            n === focus ||
            matches.has(n.id) ||
            (n.folder
              ? n.depth <= 1 || scale >= 0.3
              : scale >= 0.9 || (n.depth <= 1 && scale >= 0.45))
          ))
            continue;
          const title =
            n.title.length > 45 ? n.title.slice(0, 44) + "…" : n.title;
          ctx.font = face(n);
          const x = n.x * scale + tx + radius(n) * scale + 6,
            y = n.y * scale + ty + 4,
            w = ctx.measureText(title).width * scale;
          const box = { x: x - 3, y: y - 13, w: w + 6, h: 19 };
          if (
            box.x < 0 ||
            box.y < 0 ||
            box.x + box.w > width ||
            box.y + box.h > height
          )
            continue;
          if (
            labelBoxes.some(
              (b) =>
                box.x < b.x + b.w &&
                box.x + box.w > b.x &&
                box.y < b.y + b.h &&
                box.y + box.h > b.y,
            )
          )
            continue;
          labelBoxes.push(box);
          ctx.globalAlpha = 1;
          ctx.lineWidth = 3 / scale;
          ctx.lineJoin = "round";
          ctx.strokeStyle = colors.paper;
          ctx.fillStyle = colors.ink;
          ctx.strokeText(title, (x - tx) / scale, (y - ty) / scale);
          ctx.fillText(title, (x - tx) / scale, (y - ty) / scale);
        }
        ctx.globalAlpha = 1;
        ctx.setLineDash([]);
        const level = Math.round(scale * 100) + "%";
        if ($("#zoom-level").textContent !== level)
          $("#zoom-level").textContent = level;
      }
      function stopZoom() {
        if (zoomFrame) cancelAnimationFrame(zoomFrame);
        zoomFrame = 0;
        zoomMotion = null;
      }
      function fit(items = nodes) {
        stopZoom();
        if (!items.length) return;
        const xs = items.map((n) => n.x).sort((a, b) => a - b),
          ys = items.map((n) => n.y).sort((a, b) => a - b),
          percentile = (values, p) =>
            values[Math.floor((values.length - 1) * p)],
          x0 = percentile(xs, 0),
          x1 = percentile(xs, 1),
          y0 = percentile(ys, 0),
          y1 = percentile(ys, 1);
        const i = inset(),
          m = middle();
        scale = Math.max(
          VIEW.minScale,
          Math.min(
            2.5,
            (width - i.left - i.right) / (x1 - x0 + 40),
            (height - i.top - i.bottom) / (y1 - y0 + 40),
          ),
        );
        tx = m.x - ((x0 + x1) / 2) * scale;
        ty = m.y - ((y0 + y1) / 2) * scale;
        draw();
      }
      function focusNode(n) {
        stopZoom();
        initialFit = false;
        selected = n;
        scale = Math.max(scale, 1.2);
        const m = middle();
        tx = m.x - n.x * scale;
        ty = m.y - n.y * scale;
        panel();
        draw();
        $("#panel-title").focus({ preventScroll: true });
      }
      function nodeButton(n, parent) {
        const b = element("button", n.id || n.title, parent);
        b.type = "button";
        b.onclick = () => focusNode(n);
        return b;
      }
      function panel() {
        const n = selected;
        $("#panel").replaceChildren();
        $("#panel-title").textContent = n ? n.title : "Bir düğüm seçin";
        $("#inspector").hidden = !n;
        if (!n) return;
        element("p", n.id || "Proje klasörü", $("#panel"));
        element(
          "p",
          `Tür: ${n.type}${n.extension ? " · " + n.extension : ""} · ${statusOf(n)}`,
          $("#panel"),
        );
        if (n.parent) {
          element("h3", "Üst klasör", $("#panel"));
          nodeButton(
            n.parent,
            element("li", undefined, element("ul", undefined, $("#panel"))),
          );
        }
        if (n.folder) {
          element("h3", `İçindekiler (${n.children.length})`, $("#panel"));
          const list = element("ul", undefined, $("#panel"));
          for (const c of n.children)
            nodeButton(c, element("li", undefined, list));
        }
        for (const incoming of n.synthetic ? [] : [true, false]) {
          const connected = edges.filter((e) =>
            incoming ? e.b === n : e.a === n,
          );
          element(
            "h3",
            `${incoming ? "Gelen" : "Giden"} bağlantılar (${connected.length})`,
            $("#panel"),
          );
          const list = element("ul", undefined, $("#panel"));
          const append = (items) =>
            items.forEach((e) =>
              nodeButton(incoming ? e.a : e.b, element("li", undefined, list)),
            );
          append(connected.slice(0, 8));
          if (connected.length > 8) {
            const more = element(
              "button",
              `Tümünü göster (${connected.length})`,
              $("#panel"),
            );
            more.onclick = () => {
              append(connected.slice(8));
              more.remove();
            };
          }
          if (!connected.length) element("li", "Bağlantı yok", list);
        }
      }
      function search(center = true) {
        const term = $("#search").value.trim().toLocaleLowerCase("tr");
        searching = !!term;
        matches = new Set(
          term
            ? nodes
                .filter((n) =>
                  (n.id + " " + n.title).toLocaleLowerCase("tr").includes(term),
                )
                .map((n) => n.id)
            : [],
        );
        if (center && matches.size) {
          initialFit = false;
          fit(nodes.filter((n) => matches.has(n.id)));
        }
        if (lastData)
          $("#status").textContent =
            `Hesaplandı: ${new Date(lastData.generatedAt).toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul" })} · ${lastData.stats.external} dış bağlantı · ${lastData.stats.excludedCopies} keşif kopyası hariç${term ? " · " + matches.size + " eşleşme" : ""}${changeNote ? " · " + changeNote : ""}`;
        draw();
      }
      function renderData(data) {
        // Canonical content summary excludes generatedAt and is independent of API order.
        const nextSignature = JSON.stringify([
          data.nodes.map((n) => JSON.stringify(n)).sort(),
          data.edges.map((e) => JSON.stringify(e)).sort(),
        ]);
        const unchanged = signature === nextSignature;
        const old = byId;
        const added = data.nodes.filter((n) => !old.has(n.id)).length;
        const ids = new Set(data.nodes.map((n) => n.id));
        const removed = [...old.values()].filter(
          (n) => !n.synthetic && !ids.has(n.id),
        ).length;
        changeNote = old.size
          ? unchanged
            ? "Veri aynı · yerleşim korundu"
            : `${added} düğüm eklendi / ${removed} çıkarıldı`
          : "";
        signature = nextSignature;
        // Klasör ağacı yollardan kurulur: kök proje klasörü, yapraklar dosyalar.
        const source = new Map(data.nodes.map((n) => [n.id, n]));
        const all = new Map();
        const blank = {
          in: 0,
          out: 0,
          reachable: true,
          orphan: false,
          deadEnd: false,
          extension: "",
          type: "klasör",
          synthetic: true,
        };
        rootNode = {
          ...blank,
          id: "",
          title: data.root,
          group: "kök",
          folder: true,
          depth: 0,
          parent: null,
          children: [],
        };
        all.set("", rootNode);
        const ensure = (id) => {
          let n = all.get(id);
          if (n) return n;
          const at = id.lastIndexOf("/"),
            parent = ensure(at < 0 ? "" : id.slice(0, at)),
            given = source.get(id);
          n = given ? { ...given } : { ...blank, id, title: id.slice(at + 1) };
          n.folder = !given || given.type === "dizin";
          n.parent = parent;
          n.depth = parent.depth + 1;
          n.children = [];
          n.group = at < 0 && !n.folder ? "kök" : id.split("/")[0];
          parent.folder = true;
          parent.children.push(n);
          all.set(id, n);
          return n;
        };
        for (const n of data.nodes) ensure(n.id);
        for (const n of all.values())
          n.children.sort(
            (a, b) =>
              Number(b.folder) - Number(a.folder) ||
              a.id.localeCompare(b.id, "tr"),
          );
        measure(rootNode);
        place(rootNode, 0, 0, -Math.PI / 2);
        nodes = [...all.values()];
        for (const n of nodes) {
          const prev = old.get(n.id);
          if (prev?.moved) {
            n.x = prev.x;
            n.y = prev.y;
            n.moved = true;
          }
        }
        treeEdges = nodes
          .filter((n) => n.parent)
          .map((n) => ({ a: n.parent, b: n }));
        byId = new Map(nodes.map((n) => [n.id, n]));
        neighbors = new Map(nodes.map((n) => [n.id, new Set()]));
        edges = data.edges.map((e) => ({
          ...e,
          a: byId.get(e.source),
          b: byId.get(e.target),
        }));
        for (const e of edges) {
          neighbors.get(e.source).add(e.target);
          neighbors.get(e.target).add(e.source);
        }
        for (const e of treeEdges) {
          neighbors.get(e.a.id).add(e.b.id);
          neighbors.get(e.b.id).add(e.a.id);
        }
        selected = selected ? byId.get(selected.id) || null : null;
        hovered = null;
        $("#tooltip").hidden = true;
        lastData = data;
        $("#stats").replaceChildren();
        for (const [key, label] of Object.entries({
          md: "Markdown",
          nodes: "düğüm",
          edges: "kenar",
          reachable: "ulaşılabilir",
          unreachable: "ulaşılamayan",
          orphans: "yetim",
          deadEnds: "çıkmaz",
          broken: "kırık",
        })) {
          const span = element("span", undefined, $("#stats"));
          element("b", String(data.stats[key]), span);
          element("span", label, span);
        }
        canvas.setAttribute(
          "aria-label",
          `${data.root}: ${data.stats.nodes} düğüm, ${data.stats.edges} yönlü kenar, ${data.stats.unreachable} ulaşılamayan, ${data.stats.broken} kırık bağlantı. Ayrıntılar liste görünümünde.`,
        );
        $("#rows").replaceChildren();
        for (const n of nodes.filter((n) => !n.synthetic)) {
          const row = element("tr", undefined, $("#rows"));
          nodeButton(n, element("td", undefined, row));
          for (const value of [n.type, n.in, n.out, statusOf(n)])
            element("td", String(value), row);
          row.onclick = (e) => {
            if (!e.target.closest("button")) focusNode(n);
          };
        }
        theme();
        panel();
        search(false);
        if (!old.size) {
          fit();
          initialFit = true; // kullanıcı dokunana kadar boyut değişiminde yeniden sığdır
        } else draw();
      }
      async function load() {
        const button = $("#refresh");
        button.disabled = true;
        $("#copies").disabled = true;
        $("#error").textContent = "";
        canvas.setAttribute("aria-busy", "true");
        try {
          const response = await fetch(
            "/api/graf" + ($("#copies").checked ? "?kopyalar=1" : ""),
            { cache: "no-store" },
          );
          if (!response.ok) throw new Error("HTTP " + response.status);
          renderData(await response.json());
        } catch (e) {
          $("#error").textContent = "Graf alınamadı: " + e.message;
          $("#status").textContent = lastData
            ? "Önceki graf korunuyor."
            : "Graf yüklenemedi; yeniden hesaplamayı deneyin.";
        } finally {
          button.disabled = false;
          $("#copies").disabled = false;
          canvas.setAttribute("aria-busy", "false");
        }
      }
      function position(e) {
        const r = canvas.getBoundingClientRect();
        return { x: e.clientX - r.left, y: e.clientY - r.top };
      }
      function hit(p) {
        const x = (p.x - tx) / scale,
          y = (p.y - ty) / scale;
        let found = null,
          best = Infinity;
        for (const n of nodes) {
          const d = Math.hypot(n.x - x, n.y - y);
          if (d < Math.max(radius(n), 12 / scale) && d < best) {
            found = n;
            best = d;
          }
        }
        return found;
      }
      function pinchState() {
        const p = [...pointers.values()];
        return {
          x: (p[0].x + p[1].x) / 2,
          y: (p[0].y + p[1].y) / 2,
          d: Math.max(1, Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y)),
        };
      }
      function zoom(factor, p) {
        initialFit = false;
        const next = Math.max(
            VIEW.minScale,
            Math.min(VIEW.maxScale, scale * factor),
          ),
          ratio = next / scale;
        tx = p.x - (p.x - tx) * ratio;
        ty = p.y - (p.y - ty) * ratio;
        scale = next;
        draw();
      }
      canvas.addEventListener("pointerdown", (e) => {
        if (touchLocked() && e.pointerType !== "mouse") return;
        stopZoom();
        initialFit = false;
        const p = position(e);
        pointers.set(e.pointerId, p);
        canvas.setPointerCapture(e.pointerId);
        $("#tooltip").hidden = true;
        hovered = null;
        if (pointers.size === 1) {
          drag = hit(p);
          gesture = { ...p, startX: p.x, startY: p.y };
          moved = false;
        } else {
          drag = null;
          gesture = pinchState();
          moved = true;
        }
      });
      canvas.addEventListener("pointermove", (e) => {
        const p = position(e);
        if (pointers.has(e.pointerId)) {
          pointers.set(e.pointerId, p);
          if (pointers.size >= 2) {
            const next = pinchState();
            zoom(next.d / (gesture.d || next.d), gesture);
            tx += next.x - gesture.x;
            ty += next.y - gesture.y;
            gesture = next;
            draw();
            return;
          }
          if (Math.hypot(p.x - gesture.startX, p.y - gesture.startY) > 4)
            moved = true;
          if (drag) {
            // Klasör sürüklenince içindekiler de birlikte taşınır.
            shift(drag, (p.x - tx) / scale - drag.x, (p.y - ty) / scale - drag.y);
          } else {
            tx += p.x - gesture.x;
            ty += p.y - gesture.y;
          }
          gesture.x = p.x;
          gesture.y = p.y;
          draw();
        } else {
          hovered = hit(p);
          const tip = $("#tooltip");
          tip.hidden = !hovered;
          if (hovered) {
            tip.textContent = hovered.synthetic
              ? `${hovered.title}\n${hovered.id || "Proje klasörü"}\n${hovered.leaves} dosya`
              : `${hovered.title}\n${hovered.id}\nGelen: ${hovered.in} · Giden: ${hovered.out}`;
            tip.style.left =
              Math.max(4, Math.min(width - tip.offsetWidth - 4, p.x + 14)) +
              "px";
            tip.style.top =
              Math.max(4, Math.min(height - tip.offsetHeight - 4, p.y + 14)) +
              "px";
          }
          draw();
        }
      });
      function release(e) {
        if (!pointers.has(e.pointerId)) return;
        const click = e.type === "pointerup" && pointers.size === 1 && !moved;
        const n = drag;
        pointers.delete(e.pointerId);
        drag = null;
        if (pointers.size === 1) {
          const p = [...pointers.values()][0];
          gesture = { ...p, startX: p.x, startY: p.y };
          moved = true;
        } else if (pointers.size >= 2) gesture = pinchState();
        if (click) {
          selected = n;
          panel();
        }
        draw();
      }
      for (const name of ["pointerup", "pointercancel", "lostpointercapture"])
        canvas.addEventListener(name, release);
      canvas.addEventListener("pointerleave", () => {
        hovered = null;
        $("#tooltip").hidden = true;
        draw();
      });
      canvas.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          stopZoom();
          // Kıstırma hareketi (ctrlKey) küçük adımlar yollar; tekerlek satır veya sayfa birimi kullanabilir.
          const pixels =
            e.deltaY *
            (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1) *
            (e.ctrlKey ? 5 : 1);
          zoom(
            Math.exp(-Math.max(-300, Math.min(300, pixels)) * VIEW.wheel),
            position(e),
          );
        },
        { passive: false },
      );
      function zoomBy(factor) {
        if (reduced.matches) return zoom(factor, middle());
        zoomMotion = {
          from: scale,
          target: Math.max(
            VIEW.minScale,
            Math.min(VIEW.maxScale, (zoomMotion?.target || scale) * factor),
          ),
          point: middle(),
          start: performance.now(),
        };
        if (!zoomFrame) zoomFrame = requestAnimationFrame(smoothZoom);
      }
      function smoothZoom(now) {
        zoomFrame = 0;
        const m = zoomMotion;
        if (!m) return;
        const t = Math.min(1, (now - m.start) / VIEW.smoothMs),
          eased = 1 - Math.pow(1 - t, 3);
        zoom((m.from + (m.target - m.from) * eased) / scale, m.point);
        if (t < 1) zoomFrame = requestAnimationFrame(smoothZoom);
        else zoomMotion = null;
      }
      canvas.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          selected = hovered = null;
          $("#tooltip").hidden = true;
          panel();
          draw();
        } else if (["+", "=", "-"].includes(e.key)) {
          zoomBy(e.key === "-" ? 1 / 1.3 : 1.3);
        } else if (e.key === "0") {
          fit();
        } else if (e.key.startsWith("Arrow")) {
          const origin = selected || rootNode || nodes[0];
          if (!origin) return;
          const direction = {
            ArrowLeft: [-1, 0],
            ArrowRight: [1, 0],
            ArrowUp: [0, -1],
            ArrowDown: [0, 1],
          }[e.key];
          if (!direction) return;
          const choices = [...(neighbors.get(origin.id) || [])].map((id) =>
            byId.get(id),
          );
          choices.sort((a, b) => {
            const score = (n) => {
              const dx = n.x - origin.x,
                dy = n.y - origin.y;
              return (
                (dx * direction[0] + dy * direction[1]) /
                (Math.hypot(dx, dy) || 1)
              );
            };
            return score(b) - score(a);
          });
          selected = choices[0] || origin;
          hovered = null;
          initialFit = false;
          const m = middle();
          tx = m.x - selected.x * scale;
          ty = m.y - selected.y * scale;
          panel();
          draw();
          $("#status").textContent =
            `Seçili: ${selected.title} · ${selected.in} gelen, ${selected.out} giden`;
        } else return;
        e.preventDefault();
      });
      $("#refresh").onclick = () => {
        // Elle taşınan düğümler de hesaplanan yerine döner.
        for (const n of nodes) n.moved = false;
        load();
      };
      $("#links").onchange = draw;
      $("#zoom-in").onclick = () => zoomBy(1.4);
      $("#zoom-out").onclick = () => zoomBy(1 / 1.4);
      $("#close-panel").onclick = () => {
        selected = null;
        panel();
        draw();
        canvas.focus({ preventScroll: true });
      };
      $("#copies").onchange = load;
      $("#fit").onclick = () => {
        initialFit = false;
        fit();
      };
      $("#search").oninput = () => search();
      new ResizeObserver(() => {
        const rect = canvas.getBoundingClientRect(),
          dx = (rect.width - width) / 2,
          dy = (rect.height - height) / 2;
        width = rect.width;
        height = rect.height;
        tx += dx;
        ty += dy;
        canvas.width = Math.round(width * devicePixelRatio);
        canvas.height = Math.round(height * devicePixelRatio);
        if (initialFit) fit();
        else draw();
      }).observe(canvas);
      dark.addEventListener("change", theme);
      reduced.addEventListener("change", () => {
        if (reduced.matches) stopZoom();
      });
      theme();
      load();
    
