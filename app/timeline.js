// Draws the ownership timeline chart ("who ran each stretch of track, year by year") as SVG.
// Used by both the interactive map and the poster.

window.renderTimeline = function (opts) {
  const R = window.RailHistory;
  const o = Object.assign(
    {
      width: 1000,
      rowHeight: 22,
      labelWidth: 300,
      start: R.FIRST_YEAR,
      end: R.LAST_YEAR,
      year: null, // draws a marker line at this year
      font: "system-ui, sans-serif",
      fontSize: 12,
      text: "#222",
      muted: "#777",
      grid: "#ddd",
      background: "none",
      includeUndated: false,
    },
    opts || {}
  );

  const rows = [];
  for (const line of R.D.lines) {
    const segs = R.D.segments.filter((s) => s.line_id === line.line_id && (o.includeUndated || s.opened != null));
    if (!segs.length) continue;
    rows.push({ header: line.name });
    for (const s of segs) rows.push({ seg: s });
  }

  const top = o.fontSize * 2.2;
  const H = top + rows.length * o.rowHeight + 4;
  const x0 = o.labelWidth;
  const x1 = o.width - 10;
  const X = (y) => x0 + ((y - o.start) / (o.end - o.start)) * (x1 - x0);
  const esc = R.esc;
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${o.width} ${H}" width="${o.width}" height="${H}" font-family="${esc(o.font)}" font-size="${o.fontSize}">`;
  if (o.background !== "none") svg += `<rect width="100%" height="100%" fill="${o.background}"/>`;

  // decade grid
  for (let y = Math.ceil(o.start / 10) * 10; y <= o.end; y += 10) {
    const strong = y % 50 === 0;
    svg += `<line x1="${X(y)}" x2="${X(y)}" y1="${top - 4}" y2="${H}" stroke="${o.grid}" stroke-width="${strong ? 1.5 : 0.7}"/>`;
    if (strong || o.width > 900)
      svg += `<text x="${X(y)}" y="${top - 8}" text-anchor="middle" fill="${o.muted}" font-size="${o.fontSize * 0.85}">${y}</text>`;
  }

  rows.forEach((r, i) => {
    const y = top + i * o.rowHeight;
    if (r.header) {
      svg += `<text x="4" y="${y + o.rowHeight * 0.72}" font-weight="700" fill="${o.text}">${esc(r.header)}</text>`;
      return;
    }
    const s = r.seg;
    svg += `<g class="tl-row" data-segment="${esc(s.segment_id)}"><text x="14" y="${y + o.rowHeight * 0.7}" fill="${o.muted}" font-size="${o.fontSize * 0.9}">${esc(s.name)}</text>`;
    const barH = o.rowHeight * 0.62;
    for (const run of R.timeline(s)) {
      const a = X(Math.max(run.start, o.start));
      const b = X(Math.min(run.end, o.end));
      if (b <= a) continue;
      const op = R.companies[run.operator];
      const ow = R.companies[run.owner];
      const title = `${run.start}–${run.end - 1}: operated by ${op ? op.name : "unknown"}${ow && ow !== op ? `, owned by ${ow.name}` : ""}`;
      svg += `<rect x="${a}" y="${y + 2}" width="${b - a}" height="${barH}" fill="${op ? op.color : "#ccc"}"><title>${esc(title)}</title></rect>`;
      if (ow && ow !== op)
        svg += `<rect x="${a}" y="${y + 2 + barH}" width="${b - a}" height="${o.rowHeight * 0.18}" fill="${ow.color}"><title>${esc(title)}</title></rect>`;
      const label = op ? op.short_name : "?";
      if (b - a > label.length * o.fontSize * 0.62 + 6)
        svg += `<text x="${(a + b) / 2}" y="${y + 2 + barH * 0.75}" text-anchor="middle" fill="#fff" font-size="${o.fontSize * 0.85}" font-weight="600" pointer-events="none">${esc(label)}</text>`;
    }
    svg += `</g>`;
  });

  if (o.year != null) {
    svg += `<line x1="${X(o.year)}" x2="${X(o.year)}" y1="${top - 4}" y2="${H}" stroke="#e0302a" stroke-width="2"/>`;
  }
  svg += `</svg>`;
  return { svg, height: H, yearAt: (px) => Math.round(o.start + ((px - x0) / (x1 - x0)) * (o.end - o.start)), x0, x1 };
};
