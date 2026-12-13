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

  function nameChain(lineId) {
    const rows = D.ownership
      .filter((o) => o.applies_to === lineId && (o.role === "operator" || o.role === "owner+operator"))
      .sort((a, b) => (a.start_year ?? -1e4) - (b.start_year ?? -1e4));
    const chain = [];
    for (const o of rows) {
      const last = chain[chain.length - 1];
      if (last && last.company === o.company_id) { last.end = o.end_year; continue; }
      chain.push({ company: o.company_id, start: o.start_year, end: o.end_year });
    }
    const parents = D.ownership.filter((o) => o.applies_to === lineId && o.role === "parent company");
    const name = (id) => (R.companies[id] || {}).name || id;
    return {
      items: chain.map((c) => ({ years: `${c.start ?? "?"}–${c.end ?? "today"}`, name: name(c.company) })),
      parents: parents.map((p) => `${name(p.company_id)} ${p.start_year ?? "?"}–${p.end_year ?? "today"}`),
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

  function renderExhibit() {
    const EW = 3600, EH = 2400, EM = 110;
    const S = STYLES[$("style").value];
    const X = EX[$("style").value];
    const parts = [];
    const font = S.font;

    const posterLines = D.lines.filter((l) => l.color).sort((a, b) => (+a.poster_order || 99) - (+b.poster_order || 99));
    const shortLines = D.lines.filter((l) => l.poster_letter).sort((a, b) => a.poster_letter.localeCompare(b.poster_letter));
    const towns = (D.towns || []).filter((t) => R.isYes(t.show_on_poster));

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
        parts.push(`<path d="${path(r, P)}" fill="none" stroke="${X.river}" stroke-width="${big ? 20 : 5}" stroke-linecap="round" stroke-linejoin="round" opacity="${big ? 1 : 0.85}"/>`);
      }
    }
    const rlabel = (txt, lat, lon, rot, size) => {
      const [x, y] = P(lat, lon);
      parts.push(`<text x="${x}" y="${y}" transform="rotate(${rot} ${x} ${y})" text-anchor="middle" font-family="${font}" font-style="italic" font-size="${size}" fill="${X.river}" letter-spacing="10">${txt}</text>`);
    };
    rlabel("OHIO RIVER", 40.618, -80.36, -14, 40);
    rlabel("BEAVER RIVER", 40.785, -80.312, -82, 30);
    parts.push(`<path d="${county}" fill="none" stroke="${S.countyEdge}" stroke-width="5" stroke-dasharray="24 10"/>`);

    // the main lines (drawn last-listed first, so line 1 sits on top where tracks share a corridor)
    for (const l of [...posterLines].reverse()) {
      for (const run of D.posterRoutes[l.line_id] || []) {
        parts.push(`<path d="${path(run, P)}" fill="none" stroke="${X.casing}" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>`);
      }
      for (const run of D.posterRoutes[l.line_id] || []) {
        parts.push(`<path d="${path(run, P)}" fill="none" stroke="${l.color}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>`);
      }
    }

    // stations (optional)
    if ($("stations").checked) {
      for (const st of D.stations) {
        if (st.lat == null || !(R.lines[st.line_id] || {}).color) continue;
        const [x, y] = P(st.lat, st.lon);
        parts.push(`<rect x="${x - 8}" y="${y - 8}" width="16" height="16" fill="${S.stationFill}" stroke="${S.ink}" stroke-width="4"/>`);
      }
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

    // ---- legends at the side
    const lx = mx + mapW + 80, colW = EW - EM - lx;
    const T = (x, y, t, size, opts = "") => `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" fill="${S.ink}" ${opts}>${esc(t)}</text>`;
    const heading = (t) => T(0, 54, t, 56, `font-family="${S.titleFont}" font-weight="700"`);
    const L = [];
    let y = 0;
    const place = (svg, h) => { L.push(`<g transform="translate(0 ${y})">${svg}</g>`); y += h; };

    // one block per main line: color swatch, name, then every company name with its years
    const half = (colW - 70) / 2;
    const block = (l) => {
      const out = [`<rect x="0" y="4" width="100" height="26" rx="6" fill="${l.color}" stroke="${X.casing}" stroke-width="4"/>`];
      const nm = wrap(l.poster_name || l.name, 40, half - 125);
      nm.forEach((ln, i) => out.push(T(125, 30 + i * 48, ln, 40, `font-weight="700"`)));
      let by = 30 + (nm.length - 1) * 48 + 52;
      const ch = nameChain(l.line_id);
      for (const it of ch.items) {
        out.push(T(190, by, it.years, 32, `text-anchor="end" fill="${S.muted}"`));
        for (const ln of wrap(it.name, 32, half - 210)) { out.push(T(210, by, ln, 32)); by += 40; }
        by += 4;
      }
      for (const p of ch.parents) for (const ln of wrap(`controlled by ${p}`, 28, half - 210)) { out.push(T(210, by, ln, 28, `font-style="italic" fill="${S.muted}"`)); by += 38; }
      return { svg: out.join(""), h: by + 34 };
    };
    place(heading("The railroad lines and their names through the years"), 105);
    const blocks = posterLines.map(block);
    // split into two columns of about equal height, keeping the order
    let bestK = 0, bestH = 1e9;
    for (let k = 0; k <= blocks.length; k++) {
      const h1 = blocks.slice(0, k).reduce((a, b) => a + b.h, 0), h2 = blocks.slice(k).reduce((a, b) => a + b.h, 0);
      if (Math.max(h1, h2) < bestH) { bestH = Math.max(h1, h2); bestK = k; }
    }
    const colsvg = (bs) => { let cy = 0; return bs.map((b) => { const g = `<g transform="translate(0 ${cy})">${b.svg}</g>`; cy += b.h; return g; }).join(""); };
    place(colsvg(blocks.slice(0, bestK)) + `<g transform="translate(${half + 70} 0)">${colsvg(blocks.slice(bestK))}</g>`, bestH + 10);

    if (shortLines.length) {
      place(heading("Short line railroads"), 100);
      for (const l of shortLines) {
        const out = [`<circle cx="36" cy="16" r="32" fill="${S.bg}" stroke="${S.ink}" stroke-width="5"/>`,
          T(36, 32, l.poster_letter, 44, `text-anchor="middle" font-weight="700" font-family="${S.titleFont}"`)];
        const nm = wrap(l.poster_name || l.name, 40, colW - 105);
        nm.forEach((ln, i) => out.push(T(105, 30 + i * 48, ln, 40, `font-weight="700"`)));
        let by = 30 + (nm.length - 1) * 48 + 48;
        const ch = nameChain(l.line_id);
        for (const ln of wrap(ch.items.map((it) => `${it.name} ${it.years}`).join("  →  "), 32, colW - 105)) { out.push(T(105, by, ln, 32, `fill="${S.muted}"`)); by += 42; }
        place(out.join(""), by + 28);
      }
    }

    // map key, in two columns
    const keys = [
      [`<path d="M0 0h100" stroke="${X.river}" stroke-width="16" stroke-linecap="round"/>`, "Rivers and creeks"],
      [`<path d="M0 0h100" stroke="${S.countyEdge}" stroke-width="5" stroke-dasharray="24 10"/>`, "Beaver County line"],
      [`<circle cx="50" cy="0" r="12" fill="${X.town}" stroke="${S.ink}" stroke-width="5"/>`, "Town"],
      [`<path d="M0 0h100" stroke="${S.muted}" stroke-width="5" stroke-dasharray="40 12 8 12"/>`, "State line"],
    ];
    if ($("stations").checked) keys.push([`<rect x="42" y="-8" width="16" height="16" fill="${S.stationFill}" stroke="${S.ink}" stroke-width="4"/>`, "Railroad station"]);
    const rows = Math.ceil(keys.length / 2);
    place(keys.map(([sym, label], i) => `<g transform="translate(${i < rows ? 0 : half + 70} ${20 + (i % rows) * 54})">${sym}${T(125, 11, label, 32)}</g>`).join(""), 20 + rows * 54);

    const sc = Math.min(1, boxH / y);
    parts.push(`<g transform="translate(${lx} ${my}) scale(${sc.toFixed(3)})">${L.join("")}</g>`);

    // footer
    const stats = R.researchStats();
    const draft = stats.ownership.done < stats.ownership.total ? ` · WORKING DRAFT: ${stats.ownership.total - stats.ownership.done} of ${stats.ownership.total} ownership facts not yet verified` : "";
    parts.push(`<text x="${EW / 2}" y="${EH - 78}" text-anchor="middle" font-family="${font}" font-size="26" fill="${S.muted}">Beaver Area Heritage Foundation · Track routes and rivers © OpenStreetMap contributors${esc(draft)}</text>`);

    $("poster").innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${EW} ${EH}" width="${EW}" height="${EH}">${parts.join("")}</svg>`;
  }

  // ------------------------------------------------------------------ controls
  const exhibitOK = R.NETWORK === "railroad";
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
    a.download = ex ? "beaver-county-railroads-exhibit.svg" : `beaver-county-${R.NETWORK}s-${$("mode").value}-${$("year").value}.svg`;
    a.click();
  });
  $("year").min = R.FIRST_YEAR;
  $("year").max = R.LAST_YEAR;
  $("year").value = R.CONFIG.defaultYear;
  $("title").value = R.CONFIG.title;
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
