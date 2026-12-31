/* ==========================================================================
   Vaishali's 2027 Planner — Lightweight Offline SVG Charts
   ========================================================================== */

import { escapeHtml } from './utils.js';

/** Render a smooth SVG progress ring. */
export function renderProgressRing(percent, label = '', size = 88) {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (p / 100) * c;

  return `
    <div style="display:inline-flex;flex-direction:column;align-items:center;gap:6px;">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${p}% ${escapeHtml(label)}">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--chart-ring-track, var(--blush))" stroke-width="${stroke}"/>
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--chart-ring-fill, var(--sage-deep))" stroke-width="${stroke}"
          stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${offset}"
          transform="rotate(-90 ${size / 2} ${size / 2})" style="transition:stroke-dashoffset 450ms ease;"/>
        <text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle"
          font-family="var(--font-serif)" font-size="${Math.round(size * 0.24)}" font-weight="700" fill="var(--text-primary)">${p}%</text>
      </svg>
      ${label ? `<span class="muted" style="font-size:0.78rem;">${escapeHtml(label)}</span>` : ''}
    </div>
  `;
}

/** Render a clean SVG horizontal bar chart (e.g. expense categories or habit stats). */
export function renderBarChart(items, formatValue = (v) => String(v)) {
  if (!items || !items.length) {
    return '<p class="muted">No data to chart yet.</p>';
  }
  const maxVal = Math.max(...items.map((i) => i.value), 1);
  return `
    <div style="display:flex;flex-direction:column;gap:10px;">
      ${items.map((item) => {
        const pct = Math.max(2, Math.round((item.value / maxVal) * 100));
        return `
          <div>
            <div style="display:flex;justify-content:space-between;font-size:0.85rem;margin-bottom:4px;">
              <span>${escapeHtml(item.label)}</span>
              <strong>${escapeHtml(formatValue(item.value))}</strong>
            </div>
            <div class="progress-bar-track" style="height:10px;">
              <div class="progress-bar-fill" style="width:${pct}%;background:${item.color || 'var(--chart-1, var(--dusty-rose-deep))'};"></div>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

/** Render a crisp SVG donut chart for category breakdowns. */
export function renderDonutChart(segments, centerLabel = '', size = 164) {
  const total = segments.reduce((acc, s) => acc + s.value, 0);
  if (total <= 0) {
    return '<p class="muted">Add transactions to view category breakdown.</p>';
  }
  const r = 56;
  const cx = size / 2;
  const cy = size / 2;
  const c = 2 * Math.PI * r;
  let cumulative = 0;

  const arcs = segments.map((seg) => {
    const frac = seg.value / total;
    const dash = frac * c;
    const gap = c - dash;
    const rot = (cumulative / total) * 360 - 90;
    cumulative += seg.value;
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${seg.color}" stroke-width="22"
      stroke-dasharray="${dash} ${gap}" transform="rotate(${rot} ${cx} ${cy})" />`;
  }).join('');

  return `
    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:18px;">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="Category breakdown chart">
        ${arcs}
        <text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle"
          font-family="var(--font-serif)" font-size="14" font-weight="700" fill="var(--text-primary)">${escapeHtml(centerLabel)}</text>
      </svg>
      <div style="display:flex;flex-direction:column;gap:6px;flex:1;min-width:140px;">
        ${segments.map((s) => `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:0.84rem;">
            <span style="display:flex;align-items:center;gap:6px;">
              <span style="width:10px;height:10px;border-radius:50%;background:${s.color};display:inline-block;"></span>
              ${escapeHtml(s.label)}
            </span>
            <span class="muted">${Math.round((s.value / total) * 100)}%</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
