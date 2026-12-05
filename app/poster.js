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

  $("download").addEventListener("click", () => {
    const blob = new Blob([$("poster").innerHTML], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `beaver-county-railroads-${$("mode").value}-${$("year").value}.svg`;
    a.click();
  });
  $("year").min = R.FIRST_YEAR;
  $("year").max = R.LAST_YEAR;
  $("year").value = R.CONFIG.defaultYear;
  $("title").value = R.CONFIG.title;
  document.title = `${R.CONFIG.title} — Poster`;
  if (!R.CONFIG.historic) $("historic").parentElement.style.display = "none";
  if (R.NETWORK === "trolley") {
    const o = $("mode").options;
    o[0].text = "Company running the cars";
    o[1].text = "Company that owned the line";
  }
  const back = document.querySelector("#controls a");
  if (R.NETWORK === "trolley") back.href = "index.html?network=trolley";
  for (const id of ["year", "mode", "style", "labels", "historic", "timeline", "title"]) $(id).addEventListener("input", render);
  render();
})();
