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

/** Render an interactive pouring water glass SVG. */
export function renderWaterGlassSVG(percent, isPouring = false) {
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  const maxWaterHeight = 52;
  const waterH = Math.round((p / 100) * maxWaterHeight);
  const waterY = 82 - waterH;

  return `
    <div class="water-glass-wrap ${isPouring ? 'is-pouring' : ''}" id="water-glass-anim">
      <svg viewBox="0 0 76 94" width="76" height="94" fill="none" aria-hidden="true">
        <defs>
          <clipPath id="glassClip">
            <path d="M16 26 L60 26 L54 84 Q53 88 48 88 L28 88 Q23 88 22 84 Z"/>
          </clipPath>
        </defs>
        <!-- Pouring Stream -->
        <path class="water-stream" d="M38 2 Q39 18 38 42" stroke="var(--status-info, #6E8596)" stroke-width="4" stroke-linecap="round"/>
        <!-- Water Fill -->
        <g clip-path="url(#glassClip)">
          <rect x="14" y="${waterY}" width="48" height="${waterH + 8}" fill="var(--status-info, #6E8596)" opacity="0.45"
            style="transition: y 420ms ease, height 420ms ease;"/>
          <path class="water-wave" d="M14 ${waterY} Q26 ${waterY - 3} 38 ${waterY} T62 ${waterY} L62 90 L14 90 Z"
            fill="var(--status-info, #6E8596)" opacity="0.65"/>
        </g>
        <!-- Glass Outline -->
        <path d="M16 26 L60 26 L54 84 Q53 88 48 88 L28 88 Q23 88 22 84 Z"
          stroke="var(--border-medium)" stroke-width="2" fill="none"/>
        <ellipse cx="38" cy="26" rx="22" ry="3.5" stroke="var(--border-medium)" stroke-width="1.5" fill="none"/>
      </svg>
    </div>
  `;
}

/** Render an interactive open book SVG with page-turn & bookmark ribbon. */
export function renderOpenBookSVG(minutesToday = 0, isTurning = false) {
  const ribbonLen = Math.min(28, 12 + Math.round((minutesToday / 30) * 16));
  return `
    <div class="book-widget-wrap ${isTurning ? 'is-turning' : ''}" id="book-anim-wrap">
      <svg viewBox="0 0 86 76" width="86" height="76" fill="none" aria-hidden="true">
        <!-- Left & Right Covers -->
        <path d="M8 18 Q26 14 43 22 L43 60 Q26 54 8 58 Z" fill="var(--bg-elevated)" stroke="var(--border-medium)" stroke-width="1.8"/>
        <path d="M78 18 Q60 14 43 22 L43 60 Q60 54 78 58 Z" fill="var(--bg-elevated)" stroke="var(--border-medium)" stroke-width="1.8"/>
        <!-- Text Lines -->
        <line x1="15" y1="29" x2="36" y2="31" stroke="var(--text-muted)" stroke-opacity="0.45" stroke-width="1.4" stroke-linecap="round"/>
        <line x1="15" y1="37" x2="36" y2="39" stroke="var(--text-muted)" stroke-opacity="0.45" stroke-width="1.4" stroke-linecap="round"/>
        <line x1="15" y1="45" x2="32" y2="47" stroke="var(--text-muted)" stroke-opacity="0.45" stroke-width="1.4" stroke-linecap="round"/>
        <!-- Turning Page -->
        <path class="book-turning-page" d="M43 22 Q59 15 74 20 L74 56 Q59 52 43 60 Z"
          fill="var(--blush-soft)" stroke="var(--border-medium)" stroke-width="1.3"/>
        <!-- Bookmark Ribbon -->
        <path d="M54 20 L54 ${20 + ribbonLen} L58 ${16 + ribbonLen} L62 ${20 + ribbonLen} L62 20 Z"
          fill="var(--dusty-rose-deep)" style="transition: all 320ms ease;"/>
      </svg>
    </div>
  `;
}
