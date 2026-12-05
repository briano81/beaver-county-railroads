// The interactive map. Data and history logic come from data.js and common.js.
(function () {
  const R = window.RailHistory;
  const D = R.D;
  const $ = (id) => document.getElementById(id);
  const esc = R.esc;

  const TOUCH = window.matchMedia("(pointer: coarse)").matches;
  const NARROW = () => window.matchMedia("(max-width: 900px)").matches;

  const C = R.CONFIG;
  const state = {
    year: C.defaultYear,
    mode: "operator",
    stations: true,
    labels: false,
    undated: C.showUndated,
    unverified: false,
    historic: false,
    historicOpacity: 0.65,
    basemap: "light",
    selected: null,
  };

  // ---------------------------------------------------------------- page setup for this exhibit
  document.title = `${C.title} — Working Map`;
  document.querySelector("h1").textContent = C.title;
  $(`tab-${R.NETWORK}`).classList.add("active");
  $("poster-link").href = R.NETWORK === "trolley" ? "poster.html?network=trolley" : "poster.html";
  $("timeline-title").textContent = C.timelineTitle;
  $("year").min = R.FIRST_YEAR;
  $("year").max = R.LAST_YEAR;
  $("year").value = state.year;
  $("show-undated").checked = state.undated;
  if (!C.historic) $("historic-section").hidden = true;
  if (R.NETWORK === "trolley") {
    const o = $("mode").options;
    o[0].text = "Company running the cars";
    o[1].text = "Company that owned the line";
  }
  {
    const span = R.LAST_YEAR - R.FIRST_YEAR;
    const step = span > 120 ? 50 : 20;
    const ticks = [R.FIRST_YEAR];
    for (let y = Math.ceil((R.FIRST_YEAR + 1) / step) * step; y < R.LAST_YEAR - step / 3; y += step) ticks.push(y);
    ticks.push(R.LAST_YEAR);
    $("ticks").innerHTML = ticks.map((y) => `<span>${y}</span>`).join("");
  }

  // ---------------------------------------------------------------- map + backgrounds
  const map = L.map("map", { zoomSnap: 0.25, preferCanvas: false });
  const countyLatLngs = D.county;
  map.fitBounds(L.latLngBounds(countyLatLngs), { padding: [20, 20] });

  const basemaps = {
    light: L.layerGroup([
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}", {
        attribution: "Base map &copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors", maxZoom: 16,
      }),
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}", { maxZoom: 16 }),
    ]),
    osm: L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 19,
    }),
    satellite: L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
      attribution: "Imagery &copy; Esri", maxZoom: 19,
    }),
    none: null,
  };
  let currentBase = null;
  function setBasemap(name) {
    if (currentBase) map.removeLayer(currentBase);
    currentBase = basemaps[name];
    if (currentBase) currentBase.addTo(map);
    document.getElementById("map").classList.toggle("plain", !currentBase);
  }

  // county outline
  L.polygon(countyLatLngs, { color: "#555", weight: 2, dashArray: "6 4", fill: false, interactive: false }).addTo(map);

  // historic map overlay
  const hm = D.historicMaps[0];
  const historicLayer = hm ? L.imageOverlay("../" + hm.file, hm.bounds, { opacity: state.historicOpacity }) : null;

  // ---------------------------------------------------------------- rail lines
  map.createPane("rails");
  map.getPane("rails").style.zIndex = 450;
  map.createPane("stations");
  map.getPane("stations").style.zIndex = 460;

  const segLayers = {};
  for (const seg of D.segments) {
    if (!seg.geometry.length) continue;
    const casing = L.polyline(seg.geometry, { pane: "rails", color: "#fff", weight: 7, opacity: 0.9, interactive: false });
    const line = L.polyline(seg.geometry, { pane: "rails", weight: 4, lineCap: "round" });
    const hit = L.polyline(seg.geometry, { pane: "rails", weight: TOUCH ? 28 : 16, opacity: 0 }); // easier to click / tap
    const group = L.layerGroup([casing, line, hit]);
    hit.on("click", (e) => { L.DomEvent.stopPropagation(e); select({ type: "segment", id: seg.segment_id }); });
    hit.on("mouseover", () => line.setStyle({ weight: 7 }));
    hit.on("mouseout", () => line.setStyle({ weight: 4 }));
    hit.bindTooltip(() => segTooltip(seg), { sticky: true });
    segLayers[seg.segment_id] = { group, line, casing };
  }

  function segTooltip(seg) {
    const h = R.holders(seg, state.year);
    const op = R.companies[h.operator];
    return `<b>${esc(seg.name)}</b><br>${op ? esc(op.name) : "Railroad unknown"} in ${state.year}`;
  }

  // ---------------------------------------------------------------- stations
  const stationLayers = {};
  for (const st of D.stations) {
    if (st.lat == null) continue;
    const m = L.circleMarker([st.lat, st.lon], { pane: "stations", radius: 5, weight: 2, color: "#222", fillColor: "#fff", fillOpacity: 1 });
    m.on("click", (e) => { L.DomEvent.stopPropagation(e); select({ type: "station", id: st.station_id }); });
    m.bindTooltip(esc(st.name), { direction: "right", offset: [6, 0] });
    stationLayers[st.station_id] = m;
  }

  // ---------------------------------------------------------------- redraw
  function redraw() {
    const used = new Map();
    for (const seg of D.segments) {
      const L_ = segLayers[seg.segment_id];
      if (!L_) continue;
      const exists = R.segmentState(seg, state.year);
      const show = exists === "yes" || (exists === "undated" && state.undated);
      if (!show) {
        map.removeLayer(L_.group);
        continue;
      }
      let { color, key } = R.colorFor(seg, state.year, state.mode);
      let dash = null;
      if (exists === "undated") {
        dash = "2 6";
      } else if (state.unverified && !R.isVerifiedSegment(seg, state.year)) {
        dash = "8 6";
      }
      const sel = state.selected && state.selected.type === "segment" && state.selected.id === seg.segment_id;
      L_.line.setStyle({ color, dashArray: dash, weight: sel ? 7 : 4 });
      L_.casing.setStyle({ color: sel ? "#ffe14d" : "#fff", weight: sel ? 12 : 7 });
      if (!map.hasLayer(L_.group)) L_.group.addTo(map);
      if (!used.has(key)) used.set(key, color);
    }

    for (const st of D.stations) {
      const m = stationLayers[st.station_id];
      if (!m) continue;
      const s = R.stationState(st, state.year);
      const show = state.stations && (s === "yes" || (s === "undated" && state.undated));
      if (!show) {
        map.removeLayer(m);
        continue;
      }
      const unverified = state.unverified && !R.isYes(st.verified);
      const sel = state.selected && state.selected.type === "station" && state.selected.id === st.station_id;
      m.setStyle({
        radius: (sel ? 8 : st.photo ? 6 : 5) + (TOUCH ? 3 : 0),
        fillColor: sel ? "#ffe14d" : st.photo ? "#222" : "#fff",
        dashArray: unverified ? "2 2" : null,
      });
      if (!map.hasLayer(m)) m.addTo(map);
      if (state.labels) {
        if (!m.isTooltipOpen()) m.unbindTooltip().bindTooltip(esc(st.name), { permanent: true, direction: "right", offset: [6, 0], className: "st-label" }).openTooltip();
      } else if (m.getTooltip() && m.getTooltip().options.permanent) {
        m.unbindTooltip().bindTooltip(esc(st.name), { direction: "right", offset: [6, 0] });
      }
    }

    if (historicLayer) {
      if (state.historic) historicLayer.addTo(map).setOpacity(state.historicOpacity);
      else map.removeLayer(historicLayer);
    }

    $("year-label").textContent = state.year;
    $("legend-year").textContent = state.mode === "builder" || state.mode === "status" || state.mode === "line" ? "" : `in ${state.year}`;
    drawLegend(used);
    drawTimeline();
    drawDetails();
  }

  function drawLegend(used) {
    const items = [...used.entries()].map(
      ([key, color]) => `<div class="lg"><span class="sw" style="background:${color}"></span>${esc(R.legendLabel(key, state.mode))}</div>`
    );
    if (state.stations)
      items.push(`<div class="lg"><span class="dot"></span>Station <span class="dot filled"></span>Station with photo</div>`);
    $("legend").innerHTML = items.join("") || '<p class="hint">No railroads yet in this year.</p>';
  }

  let tl;
  function drawTimeline() {
    const el = $("timeline");
    const width = Math.max(700, el.clientWidth - 4);
    tl = window.renderTimeline({ width, year: state.year, labelWidth: Math.min(330, width * 0.32) });
    el.innerHTML = tl.svg;
    el.querySelectorAll(".tl-row").forEach((g) => {
      g.addEventListener("mouseenter", () => highlight(g.dataset.segment, true));
      g.addEventListener("mouseleave", () => highlight(g.dataset.segment, false));
    });
  }
  function highlight(id, on) {
    const l = segLayers[id];
    if (l && map.hasLayer(l.group)) l.line.setStyle({ weight: on ? 8 : 4 });
  }
  $("timeline").addEventListener("click", (e) => {
    const svg = $("timeline").querySelector("svg");
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * svg.viewBox.baseVal.width;
    if (px < tl.x0) {
      const g = e.target.closest(".tl-row");
      if (g) select({ type: "segment", id: g.dataset.segment }, true);
      return;
    }
    setYear(Math.max(R.FIRST_YEAR, Math.min(R.LAST_YEAR, tl.yearAt(px))));
  });

  // ---------------------------------------------------------------- details panel
  function select(sel, zoom) {
    state.selected = sel;
    if (NARROW()) setTimeout(() => $("details").scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    if (sel.type === "station" && stationLayers[sel.id]) map.setView(stationLayers[sel.id].getLatLng(), Math.max(map.getZoom(), 14));
    if (zoom && sel.type === "segment" && segLayers[sel.id]) map.fitBounds(segLayers[sel.id].line.getBounds(), { padding: [60, 60], maxZoom: 13 });
    redraw();
  }

  function sourceLine(row) {
    const v = R.isYes(row.verified);
    return `<div class="src ${v ? "ok" : "todo"}">${v ? "✔ Verified" : "⚠ Not yet verified"}${row.source ? " · " + esc(row.source) : ""}</div>`;
  }

  function drawDetails() {
    const el = $("details");
    const sel = state.selected;
    if (!sel) {
      el.innerHTML = `<h3>Details</h3><p class="hint">Click a rail line or station on the map (or a row in the timeline) to see its history.</p>`;
      return;
    }
    if (sel.type === "segment") {
      const seg = R.segments[sel.id];
      const line = R.lines[seg.line_id];
      const rows = D.ownership
        .filter((o) => o.applies_to === seg.segment_id || o.applies_to === seg.line_id)
        .sort((a, b) => (a.start_year ?? -1e9) - (b.start_year ?? -1e9));
      el.innerHTML = `
        <h3>${esc(seg.name)}</h3>
        <div class="kv"><b>Line:</b> ${esc(line.name)}</div>
        <div class="kv"><b>Opened:</b> ${seg.opened ?? "unknown"} · <b>Closed:</b> ${seg.closed ?? (seg.status_today === "abandoned" ? "unknown" : "still in use")}</div>
        <div class="kv"><b>Today:</b> ${esc(seg.status_today || "unknown")}</div>
        <div class="kv"><b>Route on the map:</b> ${esc(seg.map_route || "OpenStreetMap")}</div>
        ${seg.notes ? `<p>${esc(seg.notes)}</p>` : ""}
        ${sourceLine(seg)}
        <h4>Ownership history</h4>
        <table class="hist">${rows
          .map((o) => {
            const c = R.companies[o.company_id] || {};
            const now = (o.start_year == null || o.start_year <= state.year) && (o.end_year == null || state.year < o.end_year);
            return `<tr class="${now ? "now" : ""}"><td class="yrs">${R.yearRange(o.start_year, o.end_year)}</td>
              <td><span class="sw" style="background:${c.color || "#999"}"></span>${esc(c.name || o.company_id)}
              <div class="role">${esc(o.role)}${o.applies_to === seg.segment_id ? " (this segment only)" : ""}${o.notes ? " — " + esc(o.notes) : ""}</div>
              ${sourceLine(o)}</td></tr>`;
          })
          .join("")}</table>
        <div class="ids">segment_id: <code>${esc(seg.segment_id)}</code> · line_id: <code>${esc(seg.line_id)}</code></div>`;
    } else {
      const st = D.stations.find((s) => s.station_id === sel.id);
      const line = R.lines[st.line_id] || {};
      const photo = st.photo
        ? `<img class="photo" src="../photos/${esc(st.photo)}" alt="${esc(st.name)} station">`
        : `<div class="photo placeholder">No photo yet<br><small>Add one to the photos folder and put its file name in stations.csv</small></div>`;
      el.innerHTML = `
        <h3>${esc(st.name)} station</h3>
        ${photo}
        <div class="kv"><b>Railroad line:</b> ${esc(line.name || st.line_id)}</div>
        <div class="kv"><b>Opened:</b> ${st.opened ?? "unknown"} · <b>Closed:</b> ${st.closed ?? "unknown"}</div>
        <div class="kv"><b>Building today:</b> ${esc(st.status_today || "unknown")}</div>
        <div class="kv"><b>On the 1895 map:</b> ${esc(st.on_1895_map || "?")}</div>
        ${st.notes ? `<p>${esc(st.notes)}</p>` : ""}
        ${sourceLine(st)}
        <div class="ids">station_id: <code>${esc(st.station_id)}</code></div>`;
    }
  }

  function drawStories() {
    const list = D.stories || [];
    $("stories").hidden = !list.length;
    $("story-list").innerHTML = list
      .map(
        (s, i) => `<div class="story" data-i="${i}">
          <div class="story-year">${s.year ?? ""}</div>
          <div class="story-body"><div class="story-title">${esc(s.title)}</div>
          ${s.photo ? `<img class="photo" src="../photos/${esc(s.photo)}" alt="">` : ""}
          <div class="story-text">${esc(s.text)}</div>
          <div class="src ${R.isYes(s.verified) ? "ok" : "todo"}">${R.isYes(s.verified) ? "✔ Verified" : "⚠ Not yet verified"}${s.source ? " · " + esc(s.source) : ""}</div></div>
        </div>`
      )
      .join("");
    $("story-list").querySelectorAll(".story").forEach((el) =>
      el.addEventListener("click", () => {
        const s = list[+el.dataset.i];
        if (s.year != null) {
          let y = s.year;
          // a story about a line's last year should still show that line (closed years are not drawn)
          const segs = s.link_type === "segment" ? [R.segments[s.link_id]] : s.link_type === "line" ? D.segments.filter((g) => g.line_id === s.link_id) : [];
          const closes = segs.filter(Boolean).map((g) => g.closed).filter((c) => c != null);
          if (closes.length && closes.every((c) => y >= c)) y = Math.max(...closes) - 1;
          const st = s.link_type === "station" && D.stations.find((x) => x.station_id === s.link_id);
          if (st && st.closed != null && y >= st.closed) y = st.closed - 1;
          state.year = Math.max(R.FIRST_YEAR, Math.min(R.LAST_YEAR, y));
        }
        $("year").value = state.year;
        $("story-list").querySelectorAll(".story").forEach((x) => x.classList.toggle("active", x === el));
        if (s.link_type === "station") select({ type: "station", id: s.link_id });
        else if (s.link_type === "segment") select({ type: "segment", id: s.link_id }, true);
        else if (s.link_type === "line") {
          const segs = D.segments.filter((g) => g.line_id === s.link_id && segLayers[g.segment_id]);
          if (segs.length) {
            const b = L.latLngBounds([]);
            segs.forEach((g) => b.extend(segLayers[g.segment_id].line.getBounds()));
            map.fitBounds(b, { padding: [40, 40], maxZoom: 14 });
            select({ type: "segment", id: segs[0].segment_id });
          } else redraw();
        } else redraw();
        if (!NARROW()) el.scrollIntoView({ block: "nearest" });
      })
    );
  }

  function drawProgress() {
    const s = R.researchStats();
    const bar = (label, x) =>
      `<div class="prog"><div class="pl">${label}<span>${x.done} of ${x.total}</span></div><div class="pb"><div style="width:${x.total ? (100 * x.done) / x.total : 0}%"></div></div></div>`;
    $("progress").innerHTML =
      bar("Ownership facts verified", s.ownership) + bar("Track segments verified", s.segments) + bar("Stations verified", s.stations) + bar("Stations with photos", s.photos);
  }

  // ---------------------------------------------------------------- controls
  function setYear(y) {
    state.year = y;
    $("year").value = y;
    redraw();
  }
  $("year").addEventListener("input", (e) => setYear(+e.target.value));
  $("year").max = R.LAST_YEAR;
  $("mode").addEventListener("change", (e) => { state.mode = e.target.value; redraw(); });
  const check = (id, key) => $(id).addEventListener("change", (e) => { state[key] = e.target.checked; redraw(); });
  check("show-stations", "stations");
  check("show-labels", "labels");
  check("show-undated", "undated");
  check("show-unverified", "unverified");
  check("show-historic", "historic");
  $("historic-opacity").addEventListener("input", (e) => {
    state.historicOpacity = e.target.value / 100;
    if (historicLayer) historicLayer.setOpacity(state.historicOpacity);
  });
  $("basemap").addEventListener("change", (e) => setBasemap(e.target.value));

  let timer = null;
  $("play").addEventListener("click", () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
      $("play").textContent = "▶";
      return;
    }
    if (state.year >= R.LAST_YEAR) state.year = R.FIRST_YEAR;
    $("play").textContent = "❚❚";
    timer = setInterval(() => {
      if (state.year >= R.LAST_YEAR) {
        $("play").click();
        return;
      }
      setYear(state.year + 1);
    }, 120);
  });
  map.on("click", () => { if (state.selected) { state.selected = null; redraw(); } });
  window.addEventListener("resize", () => { drawTimeline(); map.invalidateSize(); });

  // warnings from the build step
  if (D.warnings.length) {
    $("warnings").hidden = false;
    $("warnings").innerHTML = `<h3>Things to check in the spreadsheets</h3><ul>${D.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>`;
  }
  $("built").textContent = `Map data last built ${D.built}`;

  // the trolleys cover only the valley, so zoom in to them
  if (R.NETWORK !== "railroad") {
    const b = L.latLngBounds([]);
    Object.values(segLayers).forEach((l) => b.extend(l.line.getBounds()));
    if (b.isValid()) map.fitBounds(b, { padding: [30, 30] });
  }

  setBasemap(state.basemap);
  drawProgress();
  drawStories();
  redraw();
})();
