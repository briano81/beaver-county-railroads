// Shared history logic used by both the interactive map (index.html) and the poster (poster.html).
// All data comes from app/data.js, which tools/build.py generates from the spreadsheets in data/.

(function () {
  const ALL = window.MAP_DATA;
  const NOW = new Date().getFullYear();

  // Which exhibit this page shows: the railroads (default) or the trolleys (?network=trolley).
  const NETWORK = new URLSearchParams(location.search).get("network") === "trolley" ? "trolley" : "railroad";
  const CONFIG = {
    railroad: {
      title: "Railroads of Beaver County", first: 1850, last: NOW, defaultYear: 1895,
      timelineTitle: "Who ran each stretch of track", showUndated: false, historic: true,
    },
    trolley: {
      title: "Trolleys of Beaver County", first: 1880, last: 1945, defaultYear: 1910,
      timelineTitle: "Who ran each trolley line", showUndated: true, historic: false,
    },
  }[NETWORK];
  const FIRST_YEAR = CONFIG.first;
  const LAST_YEAR = CONFIG.last;

  // Keep only this exhibit's lines (and their segments, stations, ownership rows and stories).
  const lineIds = new Set(ALL.lines.filter((l) => (l.network || "railroad") === NETWORK).map((l) => l.line_id));
  const segIds = new Set(ALL.segments.filter((s) => lineIds.has(s.line_id)).map((s) => s.segment_id));
  const D = Object.assign({}, ALL, {
    lines: ALL.lines.filter((l) => lineIds.has(l.line_id)),
    segments: ALL.segments.filter((s) => segIds.has(s.segment_id)),
    stations: ALL.stations.filter((s) => lineIds.has(s.line_id)),
    ownership: ALL.ownership.filter((o) => lineIds.has(o.applies_to) || segIds.has(o.applies_to)),
    stories: (ALL.stories || []).filter((s) => (s.network || "railroad") === NETWORK),
    yards: (ALL.yards || []).filter((y) => (y.network || "railroad") === NETWORK),
    landmarks: (ALL.landmarks || []).filter((m) => (m.network || "railroad") === NETWORK),
    specialTrains: (ALL.specialTrains || []).filter((t) => t.steps.every((st) => lineIds.has(st.line_id))),
  });

  const companies = Object.fromEntries(D.companies.map((c) => [c.company_id, c]));
  const lines = Object.fromEntries(D.lines.map((l) => [l.line_id, l]));
  const segments = Object.fromEntries(D.segments.map((s) => [s.segment_id, s]));

  const isYes = (v) => /^(y|yes|true|1)$/i.test(String(v || "").trim());

  // A row is "in effect" for a year if start <= year < end (blank start/end = open-ended).
  const active = (row, year, startKey, endKey) =>
    (row[startKey] == null || row[startKey] <= year) && (row[endKey] == null || year < row[endKey]);

  // Ownership rows for a segment in a given year.
  // Rows written for the specific segment win over rows written for the whole line.
  function ownershipRows(seg, year) {
    const own = D.ownership.filter((o) => o.applies_to === seg.segment_id && active(o, year, "start_year", "end_year"));
    if (own.length) return own;
    return D.ownership.filter((o) => o.applies_to === seg.line_id && active(o, year, "start_year", "end_year"));
  }

  function holders(seg, year) {
    const rows = ownershipRows(seg, year);
    const pick = (re) => rows.find((r) => re.test(r.role));
    const op = pick(/operat/i) || pick(/owner/i);
    const owner = pick(/owner/i) || op;
    const parent = pick(/parent/i);
    return { rows, operator: op && op.company_id, owner: owner && owner.company_id, parent: parent && parent.company_id };
  }

  function builder(seg) {
    const rows = D.ownership
      .filter((o) => o.applies_to === seg.segment_id || o.applies_to === seg.line_id)
      .filter((o) => /owner/i.test(o.role));
    rows.sort((a, b) => (a.start_year ?? -1e9) - (b.start_year ?? -1e9));
    return rows[0] && rows[0].company_id;
  }

  // "yes" if the segment existed in that year, "undated" if we don't know when it was built.
  function segmentState(seg, year) {
    if (seg.opened == null) return "undated";
    if (seg.opened <= year && (seg.closed == null || year < seg.closed)) return "yes";
    return "no";
  }

  function stationOpened(st) {
    if (st.opened != null) return st.opened;
    const segs = D.segments.filter((s) => s.line_id === st.line_id && s.opened != null);
    return segs.length ? Math.min(...segs.map((s) => s.opened)) : null;
  }

  function stationState(st, year) {
    const o = stationOpened(st);
    if (o == null) return "undated";
    if (o <= year && (st.closed == null || year < st.closed)) return "yes";
    return "no";
  }

  // Colour for a segment in a year, by the chosen colour mode.
  const STATUS_COLORS = { active: "#2b7a3d", abandoned: "#b23a3a", "partly active": "#d08a1e", unknown: "#8a8a8a", trail: "#7a5c99" };
  const LINE_PALETTE = ["#b5121b", "#1f5fa8", "#a8476b", "#d08a1e", "#6b8e23", "#7a5c99", "#2e8b57", "#8c6d46", "#3d7f9c", "#c2185b",
    "#e0a526", "#c23b6e", "#8a5a44", "#cc5a50", "#2f8f8f", "#5b6770", "#9c6b30", "#555"];

  function lineColor(line_id) {
    const i = D.lines.findIndex((l) => l.line_id === line_id);
    if (i >= 0 && D.lines[i].color) return D.lines[i].color; // fixed exhibit color from lines.csv
    if (i >= 0 && D.lines[i].poster_part_of) return lineColor(D.lines[i].poster_part_of); // a branch matches its parent
    return LINE_PALETTE[i % LINE_PALETTE.length];
  }

  function colorFor(seg, year, mode) {
    if (mode === "status") return { color: STATUS_COLORS[seg.status_today] || "#8a8a8a", key: seg.status_today || "unknown" };
    if (mode === "line") return { color: lineColor(seg.line_id), key: seg.line_id };
    let cid;
    if (mode === "builder") cid = builder(seg);
    else {
      const h = holders(seg, year);
      cid = mode === "owner" ? h.owner : h.operator;
    }
    const c = companies[cid];
    return { color: c ? c.color : "#999999", key: cid || "unknown" };
  }

  function legendLabel(key, mode) {
    if (mode === "status") return key.charAt(0).toUpperCase() + key.slice(1);
    if (mode === "line") return (lines[key] || {}).name || key;
    const c = companies[key];
    return c ? `${c.name} (${c.short_name})` : "Unknown";
  }

  // Ownership timeline: for each segment, runs of [start, end) with the same operator and owner.
  function timeline(seg) {
    if (seg.opened == null) return [];
    const end = seg.closed ?? NOW + 1;
    const runs = [];
    for (let y = seg.opened; y < end; y++) {
      const h = holders(seg, y);
      const last = runs[runs.length - 1];
      if (last && last.operator === h.operator && last.owner === h.owner) last.end = y + 1;
      else runs.push({ start: y, end: y + 1, operator: h.operator, owner: h.owner });
    }
    return runs;
  }

  function isVerifiedSegment(seg, year) {
    const rows = ownershipRows(seg, year);
    return isYes(seg.verified) && rows.length > 0 && rows.every((r) => isYes(r.verified));
  }

  function researchStats() {
    const count = (arr) => ({ done: arr.filter((r) => isYes(r.verified)).length, total: arr.length });
    return {
      ownership: count(D.ownership),
      segments: count(D.segments),
      stations: count(D.stations),
      photos: { done: D.stations.filter((s) => s.photo).length, total: D.stations.length },
    };
  }

  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function yearRange(a, b) {
    if (a == null && b == null) return "dates unknown";
    return `${a ?? "?"}–${b ?? "present"}`;
  }

  window.RailHistory = {
    D, NOW, FIRST_YEAR, LAST_YEAR, NETWORK, CONFIG, companies, lines, segments, isYes,
    holders, builder, segmentState, stationState, stationOpened, colorFor, legendLabel, lineColor,
    timeline, isVerifiedSegment, researchStats, esc, yearRange, STATUS_COLORS,
  };
})();
