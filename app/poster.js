// Printable poster (24 x 36 inches at 100 units per inch). Same data as the interactive map.
(function () {
  const R = window.RailHistory;
  const D = R.D;
  const $ = (id) => document.getElementById(id);
  const esc = R.esc;

  const STYLES = {
    vintage: {
      bg: "#efe4c8", ink: "#3b2f22", muted: "#7a6a52", countyFill: "#f6eedb", countyEdge: "#3b2f22",
      river: "#8fb3c9", riverOutside: "#bfcfd4", grid: "#d8c9a5", font: "Georgia, 'Times New Roman', serif",
      titleFont: "Georgia, serif", stationFill: "#fffaf0", border: true,
    },
    modern: {
      bg: "#ffffff", ink: "#1d1d1f", muted: "#6e6e73", countyFill: "#f5f5f7", countyEdge: "#9a9aa0",
      river: "#a9cbe6", riverOutside: "#d6e5f0", grid: "#e3e3e8", font: "Helvetica, Arial, sans-serif",
      titleFont: "Helvetica, Arial, sans-serif", stationFill: "#ffffff", border: false,
    },
    night: {
      bg: "#14202b", ink: "#f1ece2", muted: "#9fb0bf", countyFill: "#1c2d3b", countyEdge: "#6f8597",
      river: "#2f5776", riverOutside: "#22394b", grid: "#2a3d4d", font: "Georgia, serif",
      titleFont: "Georgia, serif", stationFill: "#14202b", border: true,
    },
  };

  const W = 2400, H = 3600, M = 120;

  function project(boxH) {
    let pts = D.county;
    if (R.NETWORK === "trolley") pts = D.segments.flatMap((s) => s.geometry.flat());
    const lats = pts.map((p) => p[0]), lons = pts.map((p) => p[1]);
    const pad = R.NETWORK === "trolley" ? 0.006 : 0.01;
    const s = Math.min(...lats) - pad, n = Math.max(...lats) + pad, w = Math.min(...lons) - pad, e = Math.max(...lons) + pad;
    const k = Math.cos(((s + n) / 2) * Math.PI / 180);
    const boxW = W - 2 * M;
    const scale = Math.min(boxW / ((e - w) * k), boxH / (n - s));
    const offX = M + (boxW - (e - w) * k * scale) / 2, offY = 330;
    const f = (lat, lon) => [offX + (lon - w) * k * scale, offY + (n - lat) * scale];
    f.bottom = offY + (n - s) * scale;
    return f;
  }

  function path(pts, P) {
    return pts.map((p, i) => `${i ? "L" : "M"}${P(p[0], p[1]).map((v) => v.toFixed(1)).join(",")}`).join("");
  }

  function render() {
    const year = +$("year").value;
    const mode = $("mode").value;
    const S = STYLES[$("style").value];
    const parts = [];
    const used = new Map();

    // which segments are drawn, and in what colour (worked out first so the layout can be sized)
    const drawn = [];
    for (const seg of D.segments) {
      if (!seg.geometry.length) continue;
      const st = R.segmentState(seg, year);
      let dash = "", c;
      if (mode === "alltime") {
        if (seg.opened == null && !R.CONFIG.showUndated) continue;
        c = R.colorFor(seg, year, "builder");
        if (seg.closed != null) dash = `stroke-dasharray="22 14"`;
      } else {
        if (st === "no" || (st === "undated" && !R.CONFIG.showUndated)) { if (mode !== "status") continue; }
        if (mode === "status" && seg.opened == null) continue;
        c = R.colorFor(seg, year, mode);
      }
      if (!used.has(c.key)) used.set(c.key, c.color);
      drawn.push({ seg, color: c.color, dash });
    }
    const cols = 2;
    const legendH = 120 + Math.ceil(used.size / cols) * 54 + (mode === "alltime" ? 54 : 0);
    const tl = $("timeline").checked
      ? window.renderTimeline({
          width: W - 2 * M - 40, rowHeight: 34, labelWidth: 640, fontSize: 24, font: S.font,
          text: S.ink, muted: S.muted, grid: S.grid, year: mode === "alltime" || mode === "status" ? null : year,
        })
      : null;
    const tlH = tl ? tl.height + 110 : 0;
    const P = project(H - 330 - legendH - tlH - 170);

    parts.push(`<rect width="${W}" height="${H}" fill="${S.bg}"/>`);
    if (S.border) parts.push(`<rect x="40" y="40" width="${W - 80}" height="${H - 80}" fill="none" stroke="${S.ink}" stroke-width="6"/><rect x="56" y="56" width="${W - 112}" height="${H - 112}" fill="none" stroke="${S.ink}" stroke-width="2"/>`);

    // title
    parts.push(`<text x="${W / 2}" y="200" text-anchor="middle" font-family="${S.titleFont}" font-size="110" font-weight="700" fill="${S.ink}" letter-spacing="4">${esc($("title").value)}</text>`);
    const sub = mode === "alltime" ? (R.NETWORK === "trolley" ? "Every trolley line, colored by the company that built it" : "Every railroad line built in the county, colored by the company that built it") :
      mode === "status" ? "Which lines are still in use today" : `${R.NETWORK === "trolley" ? "The trolley lines" : "The railroads"} as they were in ${year}`;
    parts.push(`<text x="${W / 2}" y="275" text-anchor="middle" font-family="${S.font}" font-size="48" font-style="italic" fill="${S.muted}">${esc(sub)}</text>`);

    // county + rivers
    const county = path(D.county, P) + "Z";
    parts.push(`<defs><clipPath id="county"><path d="${county}"/></clipPath></defs>`);
    parts.push(`<defs><clipPath id="frame"><rect x="${M}" y="300" width="${W - 2 * M}" height="${P.bottom - 300 + 20}"/></clipPath></defs><g clip-path="url(#frame)">`);
    parts.push(`<path d="${county}" fill="${S.countyFill}"/>`);
    const hm = D.historicMaps[0];
    if ($("historic").checked && hm) {
      const [x0, y0] = P(hm.bounds[1][0], hm.bounds[0][1]);
      const [x1, y1] = P(hm.bounds[0][0], hm.bounds[1][1]);
      parts.push(`<image href="../${esc(hm.file)}" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" preserveAspectRatio="none" opacity="0.55" clip-path="url(#county)"/>`);
    }
    for (const [name, runs] of Object.entries(D.rivers)) {
      const big = /Ohio|Beaver River/.test(name);
      for (const r of runs) {
        const d = path(r, P);
        parts.push(`<path d="${d}" fill="none" stroke="${S.riverOutside}" stroke-width="${big ? 22 : 5}" stroke-linecap="round" stroke-linejoin="round"/>`);
        parts.push(`<path d="${d}" fill="none" stroke="${S.river}" stroke-width="${big ? 22 : 5}" stroke-linecap="round" stroke-linejoin="round" clip-path="url(#county)"/>`);
      }
    }
    parts.push(`<path d="${county}" fill="none" stroke="${S.countyEdge}" stroke-width="5" stroke-dasharray="24 10"/>`);

    // river names
    const rlabel = (txt, lat, lon, rot, size) => {
      const [x, y] = P(lat, lon);
      parts.push(`<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" text-anchor="middle" font-family="${S.font}" font-style="italic" font-size="${size}" fill="${S.river}" letter-spacing="12" opacity="0.95">${txt}</text>`);
    };
    rlabel("OHIO RIVER", 40.628, -80.375, -32, 46);
    rlabel("BEAVER RIVER", 40.772, -80.302, -80, 34);

    // rail lines
    for (const { seg, color, dash } of drawn) {
      for (const run of seg.geometry) {
        const d = path(run, P);
        parts.push(`<path d="${d}" fill="none" stroke="${S.bg}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>`);
        parts.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round" ${dash}/>`);
      }
    }

    // stations
    for (const s of D.stations) {
      if (s.lat == null) continue;
      if (mode !== "alltime" && mode !== "status" && R.stationState(s, year) !== "yes") continue;
      const [x, y] = P(s.lat, s.lon);
      parts.push(`<circle cx="${x}" cy="${y}" r="13" fill="${s.photo ? S.ink : S.stationFill}" stroke="${S.ink}" stroke-width="5"/>`);
      const pos = (s.label_position || "right").toLowerCase();
      if (!$("labels").checked || pos === "hide") continue;
      const off = 24;
      const [lx, ly, anchor] =
        pos === "left" ? [x - off, y + 12, "end"] : pos === "above" ? [x, y - off, "middle"] : pos === "below" ? [x, y + off + 26, "middle"] : [x + off, y + 12, "start"];
      parts.push(`<text x="${lx}" y="${ly}" text-anchor="${anchor}" font-family="${S.font}" font-size="34" fill="${S.ink}" stroke="${S.countyFill}" stroke-width="8" paint-order="stroke" stroke-linejoin="round">${esc(s.name)}</text>`);
    }

    parts.push(`</g>`);

    // legend
    const legendMode = mode === "alltime" ? "builder" : mode;
    const items = [...used.entries()];
    const lx = M + 30, ly0 = P.bottom + 70;
    parts.push(`<text x="${lx}" y="${ly0}" font-family="${S.titleFont}" font-size="44" font-weight="700" fill="${S.ink}">${mode === "alltime" ? "Built by" : mode === "owner" ? `Track owner in ${year}` : mode === "operator" ? `Railroad running the trains in ${year}` : "Legend"}</text>`);
    const colW = (W - 2 * M - 60) / cols;
    items.forEach(([key, color], i) => {
      const x = lx + (i % cols) * colW, y = ly0 + 60 + Math.floor(i / cols) * 54;
      parts.push(`<rect x="${x}" y="${y - 22}" width="70" height="14" rx="4" fill="${color}"/>`);
      parts.push(`<text x="${x + 90}" y="${y - 6}" font-family="${S.font}" font-size="34" fill="${S.ink}">${esc(R.legendLabel(key, legendMode))}</text>`);
    });
    let yNext = ly0 + 60 + Math.ceil(items.length / cols) * 54;
    if (mode === "alltime") {
      parts.push(`<path d="M${lx} ${yNext - 15}h70" stroke="${S.ink}" stroke-width="12" stroke-dasharray="22 14"/><text x="${lx + 90}" y="${yNext - 6}" font-family="${S.font}" font-size="34" fill="${S.ink}">Dashed: line since abandoned</text>`);
      yNext += 54;
    }

    // timeline
    if (tl) {
      yNext += 30;
      parts.push(`<text x="${lx}" y="${yNext}" font-family="${S.titleFont}" font-size="44" font-weight="700" fill="${S.ink}">${esc(R.CONFIG.timelineTitle)}</text>`);
      parts.push(`<g transform="translate(${lx} ${yNext + 20})">${tl.svg.replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "")}</g>`);
    }

    // footer
    const stats = R.researchStats();
    const draft = stats.ownership.done < stats.ownership.total ? ` · WORKING DRAFT: ${stats.ownership.total - stats.ownership.done} of ${stats.ownership.total} ownership facts not yet verified` : "";
    parts.push(`<text x="${W / 2}" y="${H - 80}" text-anchor="middle" font-family="${S.font}" font-size="26" fill="${S.muted}">Beaver Area Heritage Foundation · Track routes © OpenStreetMap contributors${esc(draft)}</text>`);

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${parts.join("")}</svg>`;
    $("poster").innerHTML = svg;
  }

  // ------------------------------------------------------------------ exhibit layout
  // 36 x 24 inch landscape: the main lines in fixed colors (lines.csv "color"), short lines as letters,
  // neighboring towns, and legends at the side listing every company name each line has had.

  const EX = {
    vintage: { land: "#e4d6b4", river: "#3d7cc4", casing: "#3b2f22", town: "#fffaf0" },
    modern: { land: "#ececef", river: "#3a86d1", casing: "#1d1d1f", town: "#ffffff" },
    night: { land: "#101a23", river: "#4a90d0", casing: "#f1ece2", town: "#14202b" },
  };
  const PA_OH_LINE = -80.5194; // the Pennsylvania-Ohio / Pennsylvania-West Virginia state line
  const RIVER_W = 22; // width of the Ohio and Beaver rivers on the exhibit poster
  const GUESS_COLOR = "#b5121b"; // color of the "?" marks

  // Every company that owned or ran a line, in order, with its years. Owners and the railroads that leased
  // and ran a line are both listed. "?" marks a name or date that is still a guess (its source says "guess").
  function nameChain(lineId) {
    const rows = D.ownership.filter((o) => o.applies_to === lineId && o.role !== "parent company");
    const by = new Map();
    for (const o of rows) {
      const c = by.get(o.company_id) || { company: o.company_id, start: Infinity, end: -Infinity, open: false, startUnknown: false, roles: new Set(), guess: false };
      if (o.start_year == null) c.startUnknown = true; else c.start = Math.min(c.start, o.start_year);
      if (o.end_year == null) c.open = true; else c.end = Math.max(c.end, o.end_year);
      c.roles.add(o.role);
      if (!o.source || /guess/i.test(o.source)) c.guess = true;
      by.set(o.company_id, c);
    }
    const list = [...by.values()];
    const overlaps = (c, role) => rows.some((o) => o.company_id !== c.company && o.role === role &&
      (o.start_year ?? -1e4) < (c.open ? 1e4 : c.end) && (o.end_year ?? 1e4) > (c.startUnknown ? -1e4 : c.start));
    list.sort((x, y) => (x.startUnknown ? -1e4 : x.start) - (y.startUnknown ? -1e4 : y.start));
    const name = (id) => (R.companies[id] || {}).name || id;
    const parents = D.ownership.filter((o) => o.applies_to === lineId && o.role === "parent company");
    return {
      items: list.map((c) => {
        const st = c.startUnknown ? "?" : c.start, en = c.open ? (c.startUnknown ? "?" : "today") : c.end;
        let tag = "";
        if (!c.roles.has("owner+operator")) {
          if (c.roles.has("operator") && !c.roles.has("owner") && overlaps(c, "owner")) tag = " (leased)";
          else if (c.roles.has("owner") && !c.roles.has("operator") && overlaps(c, "operator")) tag = " (owner)";
        }
        return { years: st === "?" && en === "?" ? "dates not known" : st === en ? `${st}` : `${st}–${en}`, name: name(c.company) + tag, guess: c.guess };
      }),
      parents: parents.map((p) => `${name(p.company_id)} ${p.start_year ?? "?"}–${p.end_year ?? "today"}${!p.source || /guess/i.test(p.source) ? " ?" : ""}`),
    };
  }

  function wrap(text, fontSize, width) {
    const max = Math.max(10, Math.floor(width / (fontSize * 0.5)));
    const out = [];
    let cur = "";
    for (const w of String(text).split(/\s+/)) {
      if (cur && (cur + " " + w).length > max) { out.push(cur); cur = w; } else cur = cur ? cur + " " + w : w;
    }
    if (cur) out.push(cur);
    return out;
  }

  function centroid(lineId) {
    const pts = D.segments.filter((s) => s.line_id === lineId).flatMap((s) => s.geometry.flat());
    if (!pts.length) return null;
    // the middle of the track's extent, nudged onto the nearest actual track point
    const lat = (Math.min(...pts.map((p) => p[0])) + Math.max(...pts.map((p) => p[0]))) / 2;
    const lon = (Math.min(...pts.map((p) => p[1])) + Math.max(...pts.map((p) => p[1]))) / 2;
    let best = pts[0], bd = 1e9;
    for (const p of pts) { const d = (p[0] - lat) ** 2 + (p[1] - lon) ** 2; if (d < bd) { bd = d; best = p; } }
    return best;
  }

  // Push each line's points away from lines placed before it wherever they run parallel and too close.
  // Works in poster units (screen space). Crossings (lines meeting at an angle) are left alone.
  function separateLines(items, gap, obstacles = []) {
    const CELL = 80, grid = new Map();
    const key = (x, y) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
    const addSeg = (a, b, segGap, ra, rb, obstacle = false) => {
      const x0 = Math.floor(Math.min(a[0], b[0]) / CELL), x1 = Math.floor(Math.max(a[0], b[0]) / CELL);
      const y0 = Math.floor(Math.min(a[1], b[1]) / CELL), y1 = Math.floor(Math.max(a[1], b[1]) / CELL);
      for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
        const k = `${i},${j}`;
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push({ a, b, gap: segGap, ra, rb, obstacle });
      }
    };
    const densify = (run) => {
      const out = [run[0]];
      for (let i = 1; i < run.length; i++) {
        const [ax, ay] = run[i - 1], [bx, by] = run[i];
        const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 6));
        for (let t = 1; t <= n; t++) out.push([ax + (bx - ax) * t / n, ay + (by - ay) * t / n]);
      }
      return out;
    };
    // things the lines should keep clear of (the Beaver River), each with its own clearance
    for (const o of obstacles) for (const run of o.runs) {
      const pts = densify(run);
      for (let i = 1; i < pts.length; i++) addSeg(pts[i - 1], pts[i], o.gap, pts[i - 1], pts[i], true);
    }
    const pk = (p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
    // join track pieces that meet end to end, so a line is spaced as one continuous stretch
    const joinRuns = (runs) => {
      const left = runs.filter((r) => r.length > 1).map((r) => r.slice());
      const ends = new Map();
      for (const r of left) for (const q of [r[0], r[r.length - 1]]) ends.set(pk(q), (ends.get(pk(q)) || 0) + 1);
      const out = [];
      while (left.length) {
        let cur = left.pop();
        for (let flip = 0; flip < 2; flip++) {
          for (;;) {
            const tail = pk(cur[cur.length - 1]);
            if (ends.get(tail) !== 2) break;
            const j = left.findIndex((r) => pk(r[0]) === tail || pk(r[r.length - 1]) === tail);
            if (j < 0) break;
            const nx = left.splice(j, 1)[0];
            if (pk(nx[0]) !== tail) nx.reverse();
            cur = cur.concat(nx.slice(1));
          }
          cur.reverse();
        }
        out.push(cur);
      }
      return out;
    };
    const drawn = []; // every point placed so far: [raw x, raw y, drawn x, drawn y, direction x, direction y]
    const SIDES = { west: [-1, 0], east: [1, 0], north: [0, -1], south: [0, 1] };
    return items.map(({ l, runs: pieces }) => {
      const runs = joinRuns(pieces);
      // lines.csv "poster_side" (west/east/north/south): always keep this line on that side of the lines it runs beside
      const force = SIDES[(l.poster_side || "").toLowerCase()];
      // a very short line (the incline) keeps its true position instead of being pushed off the river bank
      const total = runs.reduce((t, r) => t + r.slice(1).reduce((u, q, i) => u + Math.hypot(q[0] - r[i][0], q[1] - r[i][1]), 0), 0);
      const tiny = obstacles.length > 0 && total < 3 * obstacles[0].gap;
      const out = runs.map((run) => {
        const pts = densify(run);
        // one side for the whole run, judged from its overall direction, so it can't swap sides at a bend
        const all = [pts[pts.length - 1][0] - pts[0][0], pts[pts.length - 1][1] - pts[0][1]];
        const forced = force ? (-all[1] * force[0] + all[0] * force[1] >= 0 ? 1 : -1) : 0;
        const dirAt = (i) => {
          const q = pts[Math.min(i + 1, pts.length - 1)], o = pts[Math.max(i - 1, 0)];
          const dx = q[0] - o[0], dy = q[1] - o[1], dl = Math.hypot(dx, dy) || 1;
          return [dx / dl, dy / dl];
        };
        // the nearest parallel line closer than its gap. "own" is the side this line is really on, measured
        // against this line's own direction; where the two lines share the very same route (no real side),
        // own is null and the run's usual side ("pref") is used, so the line doesn't flip back and forth.
        const nearest = (x, y, dx, dy, p, pref) => {
          let best = null;
          const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
          for (let i2 = -1; i2 <= 1; i2++) for (let j2 = -1; j2 <= 1; j2++) {
            for (const sg of grid.get(`${cx + i2},${cy + j2}`) || []) {
              let ex = sg.b[0] - sg.a[0], ey = sg.b[1] - sg.a[1];
              const el = Math.hypot(ex, ey) || 1; ex /= el; ey /= el;
              if ((forced || tiny) && sg.obstacle) continue; // it just follows its neighbor, even beside the river
              const dot = ex * dx + ey * dy;
              if (Math.abs(dot) < 0.8) continue; // not parallel: a crossing
              const t = Math.max(0, Math.min(el, (x - sg.a[0]) * ex + (y - sg.a[1]) * ey));
              const nx = sg.a[0] + ex * t, ny = sg.a[1] + ey * t;
              const d = Math.hypot(x - nx, y - ny);
              if (d >= sg.gap || (best && d >= best.d)) continue;
              const rx = sg.rb[0] - sg.ra[0], ry = sg.rb[1] - sg.ra[1], rl = Math.hypot(rx, ry) || 1;
              const cross = (rx * (p[1] - sg.ra[1]) - ry * (p[0] - sg.ra[0])) / rl;
              const own = Math.abs(cross) < 1.5 ? null : (cross >= 0 ? 1 : -1) * Math.sign(dot);
              let side = (own ?? pref ?? 1) * Math.sign(dot);
              if (forced) side = forced * Math.sign(dot);
              best = { d, nx, ny, ux: -ey * side, uy: ex * side, gap: sg.gap, own };
            }
          }
          return best;
        };
        let vote = 0;
        pts.forEach((p, i) => { const [dx, dy] = dirAt(i); const b = nearest(p[0], p[1], dx, dy, p, null); if (b && b.own) vote += b.own; });
        const pref = vote < 0 ? -1 : 1;
        const moved = pts.map((p, i) => {
          const [dx, dy] = dirAt(i);
          let [x, y] = p;
          if (forced) {
            // where it shares the other line's route, sit exactly beside that line as drawn
            let hit = null, hd = 2;
            for (const q of drawn) {
              if (Math.abs(q[4] * dx + q[5] * dy) < 0.8) continue;
              const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
              if (d < hd) { hd = d; hit = q; }
            }
            if (hit) {
              const sg = Math.sign(hit[4] * dx + hit[5] * dy) * forced;
              return [hit[2] - hit[7] * sg * gap * 0.85, hit[3] + hit[6] * sg * gap * 0.85];
            }
          }
          for (let pass = 0; pass < 4; pass++) {
            const best = nearest(x, y, dx, dy, p, pref);
            if (!best) break;
            x = best.nx + best.ux * (best.gap + 0.1); y = best.ny + best.uy * (best.gap + 0.1);
          }
          return [x, y];
        });
        // smooth the nudged line
        let sm = moved;
        for (let k = 0; k < 8; k++) sm = sm.map((p, i) => i === 0 || i === sm.length - 1 ? p :
          [(sm[i - 1][0] + 2 * p[0] + sm[i + 1][0]) / 4, (sm[i - 1][1] + 2 * p[1] + sm[i + 1][1]) / 4]);
        return sm;
      });
      // where several pieces meet at a junction, bring their ends back together
      const meet = new Map();
      runs.forEach((r, i) => [[r[0], 0], [r[r.length - 1], out[i].length - 1]].forEach(([q, at]) => {
        if (!meet.has(pk(q))) meet.set(pk(q), []);
        meet.get(pk(q)).push([i, at]);
      }));
      for (const g of meet.values()) if (g.length > 1) {
        const c = [0, 1].map((d) => g.reduce((t, [i, at]) => t + out[i][at][d], 0) / g.length);
        for (const [i, at] of g) out[i][at] = c;
      }
      out.forEach((run, r) => {
        const raw = densify(runs[r]);
        run.forEach((q, i) => {
          const u = (a, k) => { const m = a[Math.min(i + k, a.length - 1)], n = a[Math.max(i - k, 0)], L = Math.hypot(m[0] - n[0], m[1] - n[1]) || 1; return [(m[0] - n[0]) / L, (m[1] - n[1]) / L]; };
          drawn.push([raw[i][0], raw[i][1], q[0], q[1], ...u(raw, 1), ...u(run, 4)]);
        });
        for (let i = 1; i < run.length; i++) addSeg(run[i - 1], run[i], gap, raw[i - 1], raw[i]);
      });
      return { l, runs: out };
    });
  }

  // symbols for special trains, centered on 0,0
  function trainSymbol(kind, color, r, angle = 0) {
    // an arrowhead pointing the way the train went (angle in degrees, 0 = east)
    // white arrowheads get a dark outline so they show on the tracks and on the legend's pale background
    const edge = /^#fff(fff)?$/i.test(color) ? "#1b1b1b" : "#fff";
    if (kind === "arrow") return `<polygon points="${r},0 ${-r * 0.8},${-r * 0.75} ${-r * 0.35},0 ${-r * 0.8},${r * 0.75}" transform="rotate(${angle.toFixed(1)})" fill="${color}" stroke="${edge}" stroke-width="4" paint-order="stroke" stroke-linejoin="round"/>`;
    if (kind !== "star") return `<circle r="${r * 0.7}" fill="${color}" stroke="#fff" stroke-width="3"/>`;
    const pts = Array.from({ length: 10 }, (_, i) => {
      const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r;
      return `${(q * Math.cos(a)).toFixed(1)},${(q * Math.sin(a)).toFixed(1)}`;
    });
    return `<polygon points="${pts.join(" ")}" fill="${color}" stroke="#fff" stroke-width="5" paint-order="stroke" stroke-linejoin="round"/>`;
  }

  // a small passenger coach, 70 wide and 32 high
  const coach = (ink, paper) => `<rect x="0" y="0" width="70" height="24" rx="5" fill="${ink}"/>` +
    [7, 22, 37, 52].map((x) => `<rect x="${x}" y="5" width="11" height="9" fill="${paper}"/>`).join("") +
    [14, 56].map((x) => `<circle cx="${x}" cy="26" r="6" fill="${ink}"/>`).join("");

  // map symbols for landmarks.csv: park (a tree) and power (a lightning bolt)
  const landmarkR = (kind) => (kind === "picnic" ? 32 : 21);
  function landmarkSymbol(kind, S) {
    // a picnic table, for trolley parks
    if (kind === "picnic") return `<circle r="32" fill="#4f8a3a" stroke="${S.ink}" stroke-width="5"/>` +
      `<g fill="#f6eedb"><rect x="-19" y="-12" width="38" height="6" rx="2"/><rect x="-23" y="2" width="46" height="5" rx="2"/>` +
      `<path d="M-13 -6L-17 17h5l4 -23zM13 -6L17 17h-5l-4 -23z"/></g>`;
    if (kind === "power") return `<rect x="-20" y="-20" width="40" height="40" rx="6" fill="${S.ink}"/><path d="M4 -15L-9 3h8l-4 13 13 -19h-8z" fill="#f2c500"/>`;
    return `<circle r="21" fill="#4f8a3a" stroke="${S.ink}" stroke-width="5"/><path d="M0 -13L-10 5h20z" fill="#e9f2d8"/><rect x="-2.5" y="5" width="5" height="8" fill="#e9f2d8"/>`;
  }

  function renderExhibit() {
    const EW = 3600, EH = 2400, EM = 110;
    const S = STYLES[$("style").value];
    const X = EX[$("style").value];
    const parts = [];
    const font = S.font;

    const trolley = R.NETWORK === "trolley";
    const posterLines = D.lines.filter((l) => l.color).sort((a, b) => (+a.poster_order || 99) - (+b.poster_order || 99));
    const shortLines = D.lines.filter((l) => l.poster_letter).sort((a, b) => a.poster_letter.localeCompare(b.poster_letter));
    // the trolley poster can show extra towns (column show_on_trolley_poster; blank = same as show_on_poster)
    const showTown = (t) => R.isYes(trolley && t.show_on_trolley_poster ? t.show_on_trolley_poster : t.show_on_poster);
    const towns = (D.towns || []).filter(showTown);
    // an enlarged map of the busiest area, drawn beside the legend
    const INSET = trolley ? { s: 40.674, n: 40.795, w: -80.349, e: -80.243, title: "Beaver Falls, New Brighton and Rochester, enlarged" } : null;

    // map extent: the county plus every town shown
    const pts = D.county.concat(towns.map((t) => [t.lat, t.lon]));
    const lats = pts.map((p) => p[0]), lons = pts.map((p) => p[1]);
    const s = Math.min(...lats) - 0.02, n = Math.max(...lats) + 0.025, w = Math.min(...lons) - 0.035, e = Math.max(...lons) + 0.045;
    const k = Math.cos(((s + n) / 2) * Math.PI / 180);
    const top = 300, boxH = EH - top - 150;
    const scale = boxH / (n - s);
    const mapW = (e - w) * k * scale;
    const mx = EM, my = top;
    const P = (lat, lon) => [mx + (lon - w) * k * scale, my + (n - lat) * scale];

    parts.push(`<rect width="${EW}" height="${EH}" fill="${S.bg}"/>`);
    if (S.border) parts.push(`<rect x="40" y="40" width="${EW - 80}" height="${EH - 80}" fill="none" stroke="${S.ink}" stroke-width="6"/><rect x="56" y="56" width="${EW - 112}" height="${EH - 112}" fill="none" stroke="${S.ink}" stroke-width="2"/>`);

    // title
    parts.push(`<text x="${EM}" y="190" font-family="${S.titleFont}" font-size="120" font-weight="700" fill="${S.ink}" letter-spacing="4">${esc($("title").value)}</text>`);
    parts.push(`<text x="${EM + 6}" y="262" font-family="${font}" font-size="46" font-style="italic" fill="${S.muted}">${esc($("subtitle").value)}</text>`);

    // ---- map
    parts.push(`<defs><clipPath id="mapclip"><rect x="${mx}" y="${my}" width="${mapW}" height="${boxH}"/></clipPath></defs><g clip-path="url(#mapclip)">`);
    parts.push(`<rect x="${mx}" y="${my}" width="${mapW}" height="${boxH}" fill="${X.land}"/>`);
    const county = path(D.county, P) + "Z";
    parts.push(`<path d="${county}" fill="${S.countyFill}"/>`);
    if ($("historic").checked && D.historicMaps[0]) {
      const hm = D.historicMaps[0];
      const [x0, y0] = P(hm.bounds[1][0], hm.bounds[0][1]);
      const [x1, y1] = P(hm.bounds[0][0], hm.bounds[1][1]);
      parts.push(`<defs><clipPath id="county"><path d="${county}"/></clipPath></defs>`);
      parts.push(`<image href="../${esc(hm.file)}" x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" preserveAspectRatio="none" opacity="0.45" clip-path="url(#county)"/>`);
    }

    // state line and state / county names
    const [slx] = P(n, PA_OH_LINE);
    parts.push(`<path d="M${slx} ${my}V${my + boxH}" stroke="${S.muted}" stroke-width="5" stroke-dasharray="40 12 8 12" fill="none"/>`);
    const area = (txt, lat, lon, size, anchor = "middle") => {
      const [x, y] = P(lat, lon);
      parts.push(`<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${font}" font-size="${size}" fill="${S.muted}" letter-spacing="10" opacity="0.8">${txt}</text>`);
    };
    area("OHIO", 40.745, PA_OH_LINE - 0.01, 40, "end");
    area("PENNSYLVANIA", 40.745, PA_OH_LINE + 0.01, 40, "start");
    area("W. VA.", 40.565, (w + PA_OH_LINE) / 2, 34);
    area("LAWRENCE CO.", n - 0.012, -80.38, 30);
    area("BUTLER CO.", 40.70, e - 0.03, 30);
    area("ALLEGHENY CO.", s + 0.03, e - 0.07, 30);
    area("BEAVER COUNTY", 40.52, -80.40, 52);

    // rivers
    for (const [name, runs] of Object.entries(D.rivers)) {
      const big = /Ohio|Beaver River/.test(name);
      for (const r of runs) {
        parts.push(`<path d="${path(r, P)}" fill="none" stroke="${X.river}" stroke-width="${big ? RIVER_W : 5}" stroke-linecap="round" stroke-linejoin="round" opacity="${big ? 1 : 0.85}"/>`);
      }
    }
    const rlabel = (txt, lat, lon, rot, size) => {
      const [x, y] = P(lat, lon);
      parts.push(`<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" text-anchor="middle" font-family="${font}" font-style="italic" font-size="${size}" fill="${X.river}" letter-spacing="10">${txt}</text>`);
    };
    rlabel("OHIO RIVER", 40.618, -80.36, -14, 40);
    rlabel("BEAVER RIVER", 40.785, -80.312, -82, 30);
    parts.push(`<path d="${county}" fill="none" stroke="${S.countyEdge}" stroke-width="5" stroke-dasharray="24 10"/>`);

    // the main lines. Where two lines run side by side (closer than a line's width), the later one is
    // nudged sideways so both colors show. The P&LE goes first because it hugs the river bank.
    const rank = (l) => (l.line_id === "ple" ? 0 : l.poster_legacy_of ? 2 : 1);
    const placed = separateLines([...posterLines].filter((l) => !(INSET && l.poster_legacy_of && l.poster_where !== "main")).sort((a, b) => rank(a) - rank(b)).map((l) => ({ l, runs: (D.posterRoutes[l.line_id] || []).map((r) => r.map((p) => P(p[0], p[1]))) })), 17,
      ["Beaver River", "Ohio River"].map((nm) => ({ runs: (D.rivers[nm] || []).map((r) => r.map((p) => P(p[0], p[1]))), gap: RIVER_W / 2 + 9 })));
    const spath = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
    // railroad yards: the yard's own tracks drawn as a broad band, under the main lines
    const YARD = { fill: "#8a8178", edge: S.ink };
    for (const yd of D.yards || []) {
      const ds = yd.runs.map((r) => path(r, P));
      for (const d of ds) parts.push(`<path d="${d}" fill="none" stroke="${YARD.edge}" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>`);
      for (const d of ds) parts.push(`<path d="${d}" fill="none" stroke="${YARD.fill}" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>`);
      for (const d of ds) parts.push(`<path d="${d}" fill="none" stroke="${S.bg}" stroke-width="2" opacity="0.6"/>`);
    }
    // earlier (legacy) lines are drawn a little thinner, beside the line that took them over
    for (const { l, runs } of [...placed].reverse()) {
      const [cw, lw] = l.poster_legacy_of ? [13, 8] : [16, 10];
      for (const run of runs) parts.push(`<path d="${spath(run)}" fill="none" stroke="${X.casing}" stroke-width="${cw}" stroke-linecap="round" stroke-linejoin="round"/>`);
      for (const run of runs) parts.push(`<path d="${spath(run)}" fill="none" stroke="${l.color}" stroke-width="${lw}" stroke-linecap="round" stroke-linejoin="round"/>`);
    }

    // stations (optional)
    if ($("stations").checked) {
      for (const st of D.stations) {
        if (st.lat == null || !(R.lines[st.line_id] || {}).color) continue;
        const [x, y] = P(st.lat, st.lon);
        parts.push(`<rect x="${x - 8}" y="${y - 8}" width="16" height="16" fill="${S.stationFill}" stroke="${S.ink}" stroke-width="4"/>`);
      }
    }

    // special trains: symbols along the route
    const townPts = towns.map((t) => P(t.lat, t.lon));
    const underLabel = ([x, y]) => towns.some((t, i) => {
      const fs = t.size === "large" ? 40 : 30, wd = t.town.length * fs * 0.52, [tx, ty] = townPts[i];
      const pos = t.label_position || "right", cy = pos === "above" ? ty - 23 : pos === "below" ? ty + 23 + fs * 0.8 : ty + fs * 0.35;
      const off = (t.size === "large" ? 13 : 9) + 10, x0 = pos === "left" ? tx - off - wd : pos === "right" ? tx + off : tx - wd / 2;
      return x > x0 - 6 && x < x0 + wd + 2 && y > cy - fs * 0.75 - 10 && y < cy + fs * 0.2 + 10;
    });
    const trains = D.specialTrains || [];
    // Stars are spaced evenly along the route as drawn. Where a star would land on a town's dot or name it is
    // left out, but the rest keep the same even spacing.
    const STAR_GAP = 72;
    const placedSymbols = [];
    for (const tr of trains) {
      const drawn = [], mine = [];
      for (const step of tr.steps) {
        const runs = (placed.find((x) => x.l.line_id === step.line_id) || { runs: [] }).runs;
        const pts = step.path.map((p) => P(p[0], p[1]));
        for (let i = 1; i < pts.length; i++) {
          const [a, b] = [pts[i - 1], pts[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          for (let at = 0; at < len; at += 3) {
            const x = a[0] + (b[0] - a[0]) * at / len, y = a[1] + (b[1] - a[1]) * at / len;
            let best = [x, y], bd = 40;
            for (const run of runs) for (const q of run) { const d = Math.hypot(q[0] - x, q[1] - y); if (d < bd) { bd = d; best = q; } }
            const last = drawn[drawn.length - 1];
            if (!last || Math.hypot(best[0] - last[0], best[1] - last[1]) > 0.5) drawn.push(best);
          }
        }
      }
      // walk along the route; each symbol points the way the train went. Where an earlier train's symbols are
      // already on the same track (Lincoln and McKinley, Rochester–Pittsburgh), this one goes halfway between them.
      const cum = [0];
      for (let i = 1; i < drawn.length; i++) cum.push(cum[i - 1] + Math.hypot(drawn[i][0] - drawn[i - 1][0], drawn[i][1] - drawn[i - 1][1]));
      const at = (dd) => {
        let i = 1;
        while (i < drawn.length - 1 && cum[i] < dd) i++;
        const [a, b] = [drawn[i - 1], drawn[i]], len = cum[i] - cum[i - 1] || 1, t = Math.min(1, Math.max(0, (dd - cum[i - 1]) / len));
        return { q: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], ang: Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI };
      };
      const total = cum[cum.length - 1];
      const busy = (q) => placedSymbols.some((o) => Math.hypot(o[0] - q[0], o[1] - q[1]) < STAR_GAP * 0.46);
      for (let dd = STAR_GAP / 2; dd < total; dd += STAR_GAP) {
        // slide forward into the gap between the other train's symbols
        let k = 0;
        while (k < STAR_GAP && busy(at(dd + k).q)) k += 2;
        if (k >= STAR_GAP) continue;
        dd += k;
        const { q, ang } = at(dd);
        if (townPts.some((tp) => Math.hypot(tp[0] - q[0], tp[1] - q[1]) < 28) || underLabel(q)) continue;
        mine.push(q);
        parts.push(`<g transform="translate(${q[0].toFixed(1)} ${q[1].toFixed(1)})">${trainSymbol(tr.symbol, tr.color, 13, ang)}</g>`);
      }
      placedSymbols.push(...mine);
    }

    // towns
    for (const t of towns) {
      const [x, y] = P(t.lat, t.lon);
      const big = t.size === "large";
      const fs = big ? 40 : 30, r = big ? 13 : 9;
      parts.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${X.town}" stroke="${S.ink}" stroke-width="5"/>`);
      const pos = (t.label_position || "right").toLowerCase();
      if (pos === "hide") continue;
      const off = r + 10;
      const [lx, ly, anchor] =
        pos === "left" ? [x - off, y + fs * 0.35, "end"] : pos === "above" ? [x, y - off - 4, "middle"] : pos === "below" ? [x, y + off + fs * 0.8, "middle"] : [x + off, y + fs * 0.35, "start"];
      const label = t.state && t.state !== "PA" ? `${t.town}, ${t.state === "OH" ? "Ohio" : t.state}` : t.town;
      parts.push(`<text x="${lx}" y="${ly}" text-anchor="${anchor}" font-family="${font}" font-size="${fs}" font-weight="${big ? 700 : 400}" fill="${S.ink}" stroke="${S.countyFill}" stroke-width="9" paint-order="stroke" stroke-linejoin="round">${esc(label)}</text>`);
    }

    for (const yd of D.yards || []) {
      const pts = yd.runs.flat();
      if (!pts.length) continue;
      const ys = pts.map((p) => P(p[0], p[1]));
      const right = Math.max(...ys.map((q) => q[0])), left = Math.min(...ys.map((q) => q[0]));
      const cy = ys.reduce((t, q) => t + q[1], 0) / ys.length;
      const onLeft = (yd.label_position || "right") === "left";
      parts.push(`<text x="${onLeft ? left - 26 : right + 26}" y="${cy + 12}" text-anchor="${onLeft ? "end" : "start"}" font-family="${S.titleFont}" font-size="34" font-weight="700" letter-spacing="3" fill="${S.ink}" stroke="${S.countyFill}" stroke-width="9" paint-order="stroke" stroke-linejoin="round">${esc(yd.name.toUpperCase())}</text>`);
    }

    if (INSET) {
      const [ax, ay] = P(INSET.n, INSET.w), [bx, by] = P(INSET.s, INSET.e);
      parts.push(`<rect x="${ax}" y="${ay}" width="${bx - ax}" height="${by - ay}" fill="none" stroke="${S.ink}" stroke-width="4" stroke-dasharray="14 8"/>`);
      parts.push(`<text x="${(ax + bx) / 2}" y="${by + 32}" text-anchor="middle" font-family="${font}" font-size="26" font-style="italic" fill="${S.ink}" stroke="${S.countyFill}" stroke-width="8" paint-order="stroke">Enlarged at right</text>`);
    }
    // landmarks (e.g. Junction Park): a symbol and a name
    const onInset = (m) => INSET && (m.poster_where || "inset") === "inset";
    for (const m of (D.landmarks || []).filter((m) => !onInset(m))) {
      const [x, y] = P(m.lat, m.lon);
      parts.push(`<g transform="translate(${x} ${y})">${landmarkSymbol(m.symbol, S)}</g>`);
      const pos = m.label_position || "right", off = landmarkR(m.symbol) + 10;
      const [tx, ty, an] = pos === "left" ? [x - off, y + 11, "end"] : pos === "below" ? [x, y + off + 24, "middle"] : pos === "above" ? [x, y - off - 6, "middle"] : [x + off, y + 11, "start"];
      parts.push(`<text x="${tx}" y="${ty}" text-anchor="${an}" font-family="${font}" font-size="30" font-weight="700" font-style="italic" fill="${S.ink}" stroke="${S.countyFill}" stroke-width="9" paint-order="stroke" stroke-linejoin="round">${esc(m.name)}</text>`);
    }

    // short lines: just a lettered marker where each one ran
    for (const l of shortLines) {
      const at = l.poster_letter_at || centroid(l.line_id);
      if (!at) continue;
      const [x, y] = P(at[0], at[1]);
      parts.push(`<circle cx="${x}" cy="${y}" r="38" fill="${S.bg}" stroke="${S.ink}" stroke-width="6"/>`);
      parts.push(`<text x="${x}" y="${y + 18}" text-anchor="middle" font-family="${S.titleFont}" font-size="52" font-weight="700" fill="${S.ink}">${esc(l.poster_letter)}</text>`);
    }

    // scale bar and north arrow
    const mile = scale / 69;
    const sbx = mx + 60, sby = my + boxH - 70;
    parts.push(`<g font-family="${font}" font-size="28" fill="${S.ink}">`);
    for (let i = 0; i < 5; i++) parts.push(`<rect x="${sbx + i * mile}" y="${sby}" width="${mile}" height="16" fill="${i % 2 ? S.bg : S.ink}" stroke="${S.ink}" stroke-width="3"/>`);
    parts.push(`<text x="${sbx}" y="${sby - 14}" text-anchor="middle">0</text><text x="${sbx + 5 * mile}" y="${sby - 14}" text-anchor="middle">5 miles</text>`);
    const nax = mx + mapW - 90, nay = my + 110;
    parts.push(`<path d="M${nax} ${nay - 70}L${nax + 28} ${nay + 20}L${nax} ${nay}L${nax - 28} ${nay + 20}Z" fill="${S.ink}"/><text x="${nax}" y="${nay + 66}" text-anchor="middle" font-size="40" font-weight="700">N</text></g>`);
    parts.push(`</g><rect x="${mx}" y="${my}" width="${mapW}" height="${boxH}" fill="none" stroke="${S.ink}" stroke-width="4"/>`);

    // the enlarged map: same lines and rivers, drawn at a larger scale into a w x h box (legend units)
    const drawInset = (w, h, unit) => {
      const k2 = Math.cos(((INSET.s + INSET.n) / 2) * Math.PI / 180);
      const sc2 = Math.min(h / (INSET.n - INSET.s), w / ((INSET.e - INSET.w) * k2));
      const Q = (lat, lon) => [(lon - INSET.w) * k2 * sc2, (INSET.n - lat) * sc2];
      const o = [`<defs><clipPath id="insetclip"><rect width="${w}" height="${h}"/></clipPath></defs><g clip-path="url(#insetclip)">`, `<rect width="${w}" height="${h}" fill="${S.countyFill}"/>`];
      for (const [name, runs] of Object.entries(D.rivers)) {
        const big = /Ohio|Beaver River/.test(name);
        for (const r of runs) o.push(`<path d="${path(r, Q)}" fill="none" stroke="${X.river}" stroke-width="${(big ? 40 : 6) * unit}" stroke-linecap="round" stroke-linejoin="round" opacity="${big ? 1 : 0.85}"/>`);
      }
      const pl = separateLines([...posterLines].sort((a, b) => rank(a) - rank(b)).map((l) => ({ l, runs: (D.posterRoutes[l.line_id] || []).map((r) => r.map((p) => Q(p[0], p[1]))) })), 17 * unit,
        ["Beaver River", "Ohio River"].map((nm) => ({ runs: (D.rivers[nm] || []).map((r) => r.map((p) => Q(p[0], p[1]))), gap: 48 * unit }))); // leaves room for an earlier line between the BVT and the river
      for (const { l, runs } of [...pl].reverse()) {
        const [cw, lw] = (l.poster_legacy_of ? [13, 8] : [16, 10]).map((v) => v * unit);
        for (const run of runs) o.push(`<path d="${spath(run)}" fill="none" stroke="${X.casing}" stroke-width="${cw}" stroke-linecap="round" stroke-linejoin="round"/>`);
        for (const run of runs) o.push(`<path d="${spath(run)}" fill="none" stroke="${l.color}" stroke-width="${lw}" stroke-linecap="round" stroke-linejoin="round"/>`);
      }
      const inBox = (t) => t.lat > INSET.s && t.lat < INSET.n && t.lon > INSET.w && t.lon < INSET.e;
      for (const t of towns.filter((t) => inBox(t) && t.inset_label_position !== "omit")) {
        const [x, y] = Q(t.lat, t.lon), big = t.size === "large", fs = (big ? 40 : 32) * unit, r = (big ? 13 : 10) * unit;
        o.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${X.town}" stroke="${S.ink}" stroke-width="${5 * unit}"/>`);
        let pos = (t.inset_label_position || t.label_position || "right").toLowerCase();
        const wrapTwo = pos === "below in two lines";
        if (wrapTwo) pos = "below";
        const wd = (wrapTwo ? Math.max(...t.town.split(" ").map((v) => v.length)) : t.town.length) * fs * (big ? 0.6 : 0.52);
        const off = r + 10 * unit;
        if (pos === "left" && x - off - wd < 0) pos = "right";
        if (pos === "right" && x + off + wd > w) pos = "left";
        const [lx, ly, an] = pos === "left" ? [x - off, y + fs * 0.35, "end"] : pos === "above" ? [x, y - off - 4 * unit, "middle"] : pos === "below" ? [x, y + off + fs * 0.8, "middle"] : [x + off, y + fs * 0.35, "start"];
        // keep a centered label inside the box
        const cx = an === "middle" ? Math.min(Math.max(lx, wd / 2 + 8 * unit), w - wd / 2 - 8 * unit) : lx;
        const lines = wrapTwo ? t.town.split(" ") : [t.town];
        lines.forEach((ln, i) => o.push(`<text x="${cx}" y="${ly + i * fs}" text-anchor="${an}" font-family="${font}" font-size="${fs}" font-weight="${big ? 700 : 400}" fill="${S.ink}" stroke="${S.countyFill}" stroke-width="${9 * unit}" paint-order="stroke" stroke-linejoin="round">${esc(ln)}</text>`));
      }
      for (const m of (D.landmarks || []).filter((m) => inBox(m) && onInset(m))) {
        const [x, y] = Q(m.lat, m.lon), left = (m.label_position || "right") === "left", off = (landmarkR(m.symbol) + 10) * unit;
        o.push(`<g transform="translate(${x} ${y}) scale(${unit})">${landmarkSymbol(m.symbol, S)}</g>`);
        o.push(`<text x="${left ? x - off : x + off}" y="${y + 11 * unit}" text-anchor="${left ? "end" : "start"}" font-family="${font}" font-size="${30 * unit}" font-weight="700" font-style="italic" fill="${S.ink}" stroke="${S.countyFill}" stroke-width="${9 * unit}" paint-order="stroke" stroke-linejoin="round">${esc(m.name)}</text>`);
      }
      const mi = sc2 / 69;
      o.push(`<g transform="translate(${w - mi - 150 * unit} ${40 * unit})">${[0, 1].map((i) => `<rect x="${i * mi / 2}" width="${mi / 2}" height="${12 * unit}" fill="${i ? S.bg : S.ink}" stroke="${S.ink}" stroke-width="${3 * unit}"/>`).join("")}<text x="${mi + 12 * unit}" y="${12 * unit}" font-family="${font}" font-size="${26 * unit}" fill="${S.ink}">1 mile</text></g>`);
      o.push(`</g><rect width="${w}" height="${h}" fill="none" stroke="${S.ink}" stroke-width="${4 * unit}" stroke-dasharray="${14 * unit} ${8 * unit}"/>`);
      return o.join("");
    };

    // ---- legends at the side
    const lx = mx + mapW + 80, colW = EW - EM - lx, colWFull = colW;
    const T = (x, y, t, size, opts = "") => `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" fill="${S.ink}" ${opts}>${esc(t)}</text>`;
    const heading = (t) => T(0, 54, t, 56, `font-family="${S.titleFont}" font-weight="700"`);
    const headingLines = (t, w) => wrap(t, 56 * 1.12, w).map((ln, i) => T(0, 54 + i * 66, ln, 56, `font-family="${S.titleFont}" font-weight="700"`));
    // The legend is laid out for a given width and number of columns, then scaled to fit beside the map.
    // Two and three columns are both tried, and whichever prints larger is used.
    const buildLegend = (fullW, ncols) => {
    const L = [];
    let y = 0, x0 = 0, colW = fullW;
    const place = (svg, h) => { L.push(`<g transform="translate(${x0} ${y})">${svg}</g>`); y += h; };
    const GAP = 60, cw = (colW - GAP * (ncols - 1)) / ncols;
    let half = (colW - 70) / 2;
    const unit = fullW / colWFull; // legend units per poster unit

    // one block per main line: color swatch, name, then every company name with its years
    const block = (l) => {
      const out = [`<rect x="0" y="4" width="90" height="26" rx="6" fill="${l.color}" stroke="${X.casing}" stroke-width="4"/>`];
      const nm = wrap(l.poster_name || l.name, trolley ? 45 : 40, cw - 110); // trolley columns are tight, so wrap a little sooner
      nm.forEach((ln, i) => out.push(T(110, 30 + i * 48, ln, 40, `font-weight="700"`)));
      let by = 30 + (nm.length - 1) * 48 + 52;
      if (l.poster_text) { for (const ln of wrap(l.poster_text, 30, cw - 110)) { out.push(T(110, by - 4, ln, 30, `font-style="italic" fill="${S.muted}"`)); by += 38; } by += 8; }
      const ch = nameChain(l.line_id);
      const isGuess = (src) => !src || /guess/i.test(src);
      const mark = () => out.push(T(0, by, "?", 32, `font-weight="700" fill="${GUESS_COLOR}"`));
      if (R.isYes(l.passenger_service)) {
        out.push(`<g transform="translate(120 ${by - 25})">${coach(S.ink, S.bg)}</g>`, T(205, by, `Passenger trains${l.passenger_years ? " " + l.passenger_years : ""}`, 32, `font-style="italic"`));
        if (isGuess(l.passenger_source)) mark();
        by += 46;
      }
      // poster_hide_names = yes: the short description says it all, so no list of company names
      if (l.poster_hide_names === "yes") return { svg: out.join(""), h: by + 34 };
      if (!ch.items.length) { mark(); out.push(T(205, by, "Builder, owners and dates not yet known", 32, `font-style="italic"`)); by += 44; }
      for (const it of ch.items) {
        out.push(T(190, by, it.years, 32, `text-anchor="end" fill="${S.muted}"`));
        if (it.guess) out.push(T(0, by, "?", 32, `font-weight="700" fill="${GUESS_COLOR}"`));
        for (const ln of wrap(it.name, 32, cw - 205)) { out.push(T(205, by, ln, 32)); by += 40; }
        by += 4;
      }
      for (const p of ch.parents) for (const ln of wrap(`controlled by ${p}`, 28, cw - 205)) { out.push(T(205, by, ln, 28, `font-style="italic" fill="${S.muted}"`)); by += 38; }
      for (const b of D.lines.filter((x) => x.poster_part_of === l.line_id)) {
        const sg = D.segments.find((x) => x.line_id === b.line_id) || {};
        if (isGuess(sg.source)) mark();
        for (const ln of wrap(`${b.poster_name || b.name}${sg.opened ? `, opened ${sg.opened}` : ""}`, 32, cw - 205)) { out.push(T(205, by, ln, 32)); by += 40; }
      }
      return { svg: out.join(""), h: by + 34 };
    };
    place(heading(trolley ? "The trolley lines" : "The railroad lines and their names through the years"), 105);
    const blocks = posterLines.filter((l) => !l.poster_legacy_of).map(block);
    // split into columns of about equal height, keeping the order
    const sum = (bs) => bs.reduce((a, b) => a + b.h, 0);
    let best = null;
    const tryCuts = (cuts) => {
      const groups = []; let prev = 0;
      for (const c of [...cuts, blocks.length]) { groups.push(blocks.slice(prev, c)); prev = c; }
      const h = Math.max(...groups.map(sum));
      if (!best || h < best.h) best = { h, groups };
    };
    for (let i = 0; i <= blocks.length; i++) {
      if (ncols === 2) tryCuts([i]);
      else for (let j = i; j <= blocks.length; j++) tryCuts([i, j]);
    }
    const colsvg = (bs) => { let cy = 0; return bs.map((b) => { const g = `<g transform="translate(0 ${cy})">${b.svg}</g>`; cy += b.h; return g; }).join(""); };
    place(best.groups.map((g, i) => `<g transform="translate(${i * (cw + GAP)} 0)">${colsvg(g)}</g>`).join(""), best.h + 10);
    let insetBottom = 0;
    if (INSET) {
      const iw = fullW * 0.5, ih = iw * (INSET.n - INSET.s) / ((INSET.e - INSET.w) * Math.cos(((INSET.s + INSET.n) / 2) * Math.PI / 180));
      L.push(`<g transform="translate(0 ${y + 20})">${T(0, 0, INSET.title, 34, `font-style="italic" font-weight="700"`)}<g transform="translate(0 20)">${drawInset(iw, ih, unit)}</g></g>`);
      insetBottom = y + 40 + ih + 30;
      x0 = iw + 70; colW = fullW - x0;
      half = (colW - 70) / 2;
    }

    if (shortLines.length) {
      place(heading("Short line railroads"), 100);
      const cells = shortLines.map((l) => {
        const out = [`<circle cx="36" cy="16" r="32" fill="${S.bg}" stroke="${S.ink}" stroke-width="5"/>`,
          T(36, 32, l.poster_letter, 44, `text-anchor="middle" font-weight="700" font-family="${S.titleFont}"`)];
        const nm = wrap(l.poster_name || l.name, 40, half - 105);
        nm.forEach((ln, i) => out.push(T(105, 30 + i * 48, ln, 40, `font-weight="700"`)));
        let by = 30 + (nm.length - 1) * 48 + 48;
        const ch = nameChain(l.line_id);
        const names = l.poster_hide_names === "yes" ? "" : ch.items.map((it) => `${it.name} ${it.years}${it.guess ? " ?" : ""}`).join("  →  ");
        for (const ln of [names, l.poster_text || ""].filter(Boolean).flatMap((t) => wrap(t, 32, half - 105))) { out.push(T(105, by, ln, 32, `fill="${S.muted}"`)); by += 42; }
        return { svg: out.join(""), h: by + 28 };
      });
      const n = Math.ceil(cells.length / 2), colA = cells.slice(0, n), colB = cells.slice(n);
      place(`${colsvg(colA)}<g transform="translate(${half + 70} 0)">${colsvg(colB)}</g>`, Math.max(sum(colA), sum(colB)));
    }

    // earlier lines that a main line took over, listed together under it
    for (const parent of posterLines.filter((p) => posterLines.some((l) => l.poster_legacy_of === p.line_id))) {
      const hl = headingLines(parent.poster_legacy_heading || `Earliest lines – later part of the ${parent.poster_name || parent.name}`, colW);
      place(hl.join(""), 80 + (hl.length - 1) * 66);
      const onMain = posterLines.filter((l) => l.poster_legacy_of === parent.line_id && l.poster_where === "main").map((l) => l.short_name || l.name);
      if (INSET) place(T(0, 26, onMain.length ? `Shown on the enlarged map (${onMain.join(", ")}: on the large map)` : "Shown on the enlarged map only", 30, `font-style="italic" fill="${S.muted}"`), 54);
      for (const l of posterLines.filter((x) => x.poster_legacy_of === parent.line_id)) {
        const out = [`<path d="M8 18h84" stroke="${X.casing}" stroke-width="13" stroke-linecap="round"/><path d="M8 18h84" stroke="${l.color}" stroke-width="8" stroke-linecap="round"/>`];
        out.push(T(125, 30, l.poster_name || l.name, 40, `font-weight="700"`));
        let by = 76;
        for (const ln of wrap(l.poster_text || "", 32 * 1.12, colW - 125)) { out.push(T(125, by, ln, 32, `fill="${S.muted}"`)); by += 42; }
        const guess = nameChain(l.line_id).items.some((it) => it.guess);
        if (guess) out.push(T(0, 76, "?", 32, `font-weight="700" fill="${GUESS_COLOR}"`));
        place(out.join(""), by + 10);
      }
    }

    if ((D.landmarks || []).length) {
      place(heading("Places"), 100);
      for (const m of D.landmarks) {
        const out = [`<g transform="translate(50 18)">${landmarkSymbol(m.symbol, S)}</g>`];
        out.push(T(125, 30, m.name, 40, `font-weight="700"`));
        if (!m.source || /guess/i.test(m.source)) out.push(T(0, 30, "?", 32, `font-weight="700" fill="${GUESS_COLOR}"`));
        let by = 76;
        for (const ln of wrap(m.legend_text || "", 32 * 1.12, colW - 125)) { out.push(T(125, by, ln, 32, `fill="${S.muted}"`)); by += 42; }
        place(out.join(""), by + 10);
      }
    }

    if ((D.yards || []).length) {
      place(heading("Railroad yards"), 100);
      for (const yd of D.yards) {
        const out = [`<path d="M8 18h84" stroke="${S.ink}" stroke-width="30" stroke-linecap="round"/><path d="M8 18h84" stroke="#8a8178" stroke-width="24" stroke-linecap="round"/>` +
          [12, 18, 24].map((yy) => `<path d="M4 ${yy}h92" stroke="${S.bg}" stroke-width="2" opacity="0.6"/>`).join("")];
        out.push(T(125, 30, `${yd.name}${yd.opened ? `, opened ${yd.opened}` : ""}${!yd.source || /guess/i.test(yd.source) ? " ?" : ""}`, 40, `font-weight="700"`));
        let by = 76;
        for (const ln of wrap(yd.legend_text || "", 32, colW - 125)) { out.push(T(125, by, ln, 32, `fill="${S.muted}"`)); by += 42; }
        place(out.join(""), by + 10);
      }
    }

    if (trains.length) {
      place(heading("Special trains"), 100);
      for (const tr of trains) {
        const first = tr.steps[0].path[0], lastStep = tr.steps[tr.steps.length - 1], last = lastStep.path[lastStep.path.length - 1];
        const ang = last[1] >= first[1] ? 0 : 180;
        const out = [0, 1, 2].map((i) => `<g transform="translate(${14 + i * 34} 18)">${trainSymbol(tr.symbol, tr.color, 15, ang)}</g>`);
        out.push(T(125, 30, tr.name, 40, `font-weight="700"`));
        let by = 76;
        for (const ln of wrap(tr.text, 32, colW - 125)) { out.push(T(125, by, ln, 32, `fill="${S.muted}"`)); by += 42; }
        place(out.join(""), by + 10);
      }
    }

    if (L.some((g) => g.includes(GUESS_COLOR))) place(T(0, 30, "?  = name or dates not yet confirmed (a best guess, for checking)", 30, `font-style="italic" fill="${S.muted}"`).replace(">?  =", `><tspan font-weight="700" font-style="normal" fill="${GUESS_COLOR}">?</tspan>  =`), 44);
    if (!trolley) place(T(0, 30, "(leased) = rented the line and ran its trains     (owner) = owned the track while another company ran the trains", 30, `font-style="italic" fill="${S.muted}"`), 60);

    // map key, in two columns
    const keys = [
      [`<path d="M0 0h100" stroke="${X.river}" stroke-width="16" stroke-linecap="round"/>`, "Rivers and creeks"],
      [`<path d="M0 0h100" stroke="${S.countyEdge}" stroke-width="5" stroke-dasharray="24 10"/>`, "Beaver County line"],
      [`<circle cx="50" cy="0" r="12" fill="${X.town}" stroke="${S.ink}" stroke-width="5"/>`, "Town"],
      [`<path d="M0 0h100" stroke="${S.muted}" stroke-width="5" stroke-dasharray="40 12 8 12"/>`, "State line"],
    ];
    if (!trolley) keys.push([`<g transform="translate(15 -15)">${coach(S.ink, S.bg)}</g>`, "Carried passengers at some point"], ["", "No coach shown: freight only"]);
    if ($("stations").checked) keys.push([`<rect x="42" y="-8" width="16" height="16" fill="${S.stationFill}" stroke="${S.ink}" stroke-width="4"/>`, "Railroad station"]);
    const rows = Math.ceil(keys.length / 2);
    place(keys.map(([sym, label], i) => `<g transform="translate(${i < rows ? 0 : half + 70} ${20 + (i % rows) * 54})">${sym}${T(125, 11, label, 32)}</g>`).join(""), 20 + rows * 54);
    return { L, y: Math.max(y, insetBottom) };
    };

    let chosen = null;
    for (const ncols of [2, 3]) {
      let sc = 1, r = null, fit = 0;
      for (let it = 0; it < 8; it++) {
        r = buildLegend(colW / sc, ncols);
        fit = Math.min(sc, boxH / r.y);
        const next = Math.min(1, boxH / r.y);
        if (Math.abs(next - sc) < 0.005) break;
        sc = (sc + next) / 2;
      }
      if (!chosen || fit > chosen.fit) chosen = { r, fit };
    }
    parts.push(`<g transform="translate(${lx} ${my}) scale(${chosen.fit.toFixed(3)})">${chosen.r.L.join("")}</g>`);

    // footer
    const stats = R.researchStats();
    const draft = stats.ownership.done < stats.ownership.total ? ` · WORKING DRAFT: ${stats.ownership.total - stats.ownership.done} of ${stats.ownership.total} ownership facts not yet verified` : "";
    parts.push(`<text x="${EW / 2}" y="${EH - 78}" text-anchor="middle" font-family="${font}" font-size="26" fill="${S.muted}">Beaver Area Heritage Foundation · Track routes and rivers © OpenStreetMap contributors${esc(draft)}</text>`);

    $("poster").innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${EW} ${EH}" width="${EW}" height="${EH}">${parts.join("")}</svg>`;
  }

  // ------------------------------------------------------------------ controls
  const exhibitOK = true;
  function draw() {
    const ex = exhibitOK && $("layout").value === "exhibit";
    document.querySelectorAll("[data-for]").forEach((el) => {
      el.style.display = el.dataset.for === (ex ? "exhibit" : "year") || el.dataset.for === "both" ? "" : "none";
    });
    if (!R.CONFIG.historic) $("historic").parentElement.style.display = "none";
    $("page-size").textContent = `@media print { @page { size: ${ex ? "36in 24in" : "24in 36in"}; margin: 0; } }`;
    $("poster").style.width = ex ? "min(100%, 1500px)" : "min(100%, 1000px)";
    if (ex) renderExhibit(); else render();
  }
  if (!exhibitOK) { $("layout").value = "year"; $("layout").parentElement.style.display = "none"; }

  $("download").addEventListener("click", () => {
    const blob = new Blob([$("poster").innerHTML], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    const ex = exhibitOK && $("layout").value === "exhibit";
    a.download = ex ? `beaver-county-${R.NETWORK}s-exhibit.svg` : `beaver-county-${R.NETWORK}s-${$("mode").value}-${$("year").value}.svg`;
    a.click();
  });
  $("year").min = R.FIRST_YEAR;
  $("year").max = R.LAST_YEAR;
  $("year").value = R.CONFIG.defaultYear;
  $("title").value = R.CONFIG.title;
  if (R.NETWORK === "trolley") $("subtitle").value = "The Beaver Valley Traction, the lines before it, and its neighbors, 1885–1939";
  document.title = `${R.CONFIG.title} — Poster`;
  if (R.NETWORK === "trolley") {
    const o = $("mode").options;
    o[0].text = "Company running the cars";
    o[1].text = "Company that owned the line";
  }
  const back = document.querySelector("#controls a");
  if (R.NETWORK === "trolley") back.href = "index.html?network=trolley";
  for (const id of ["layout", "year", "mode", "style", "labels", "stations", "historic", "timeline", "title", "subtitle"]) $(id).addEventListener("input", draw);
  draw();
})();
