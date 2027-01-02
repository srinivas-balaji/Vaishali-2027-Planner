/* ==========================================================================
   2027 Planner — Self-Care Corner (Water, Meditate, Breathe, Library, Workout, Gratitude, Forest & 4-Period Analytics)
   ========================================================================== */

import { getAll, getById, saveRecord, getSettings, updateSettings } from './storage.js';
import {
  escapeHtml, getTodayISO, addDaysISO, getWeekStartISO, daysInMonth,
  formatDateLong, formatDateShort, showToast, confirmAction, uid
} from './utils.js';
import { icon } from './icons.js';
import { renderWaterGlassSVG, renderOpenBookSVG, renderBarChart } from './charts.js';

const DEFAULT_CHECKLIST = [
  'Morning skincare & SPF',
  '10 mins gentle stretching or walk',
  'Screen-free tea or quiet break',
  'Evening skincare & wind-down',
];

const DEFAULT_BOOKS = [
  { id: 'b1', title: '40 Rules of Love', page: 0, total: 300, color: 'linear-gradient(135deg, #702D43, #D9B5B5)', finished: false },
  { id: 'b2', title: 'The Power of Now', page: 0, total: 236, color: 'linear-gradient(135deg, #344B3A, #758A65)', finished: false },
  { id: 'b3', title: 'Atomic Habits', page: 0, total: 320, color: 'linear-gradient(135deg, #735B59, #C0A36B)', finished: false },
];

const GYM_TYPES = ['Strength', 'Legs', 'Upper body', 'Cardio', 'Yoga', 'Walk'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const SELFCARE_COLORS = [
  '#D9B5B5', '#7F9670', '#E0A97B', '#6E9BC5', '#A589C1',
  '#C95D6B', '#3E9C8F', '#D4A738', '#5C7AEA', '#E67A6B',
  '#58B368', '#B565A7', '#4DB6AC', '#F08A4B', '#8D6E63',
];

let scTab = 'tracker'; // 'tracker' | 'analytics'
let scAnalyticsPeriod = 'weekly'; // 'weekly' | 'monthly' | 'quarterly' | 'yearly'
let selectedDate = null;
let scAnimateWater = false;
let scAnimateBook = false;

let medDurationSec = 15 * 60;
let medRemainingSec = 15 * 60;
let medRunning = false;
let medInterval = null;
let breatheRunning = false;
let breatheTimeout = null;

export async function renderSelfCare(container) {
  const settings = await getSettings();
  const todayISO = getTodayISO();
  if (!selectedDate) selectedDate = todayISO;

  const [logRec, allLogs, journalEntries, tasks, habitLogs] = await Promise.all([
    getById('selfCareLogs', selectedDate),
    getAll('selfCareLogs'),
    getAll('journalEntries'),
    getAll('tasks'),
    getAll('habitLogs'),
  ]);

  const books = Array.isArray(settings.books) ? settings.books : DEFAULT_BOOKS;
  const activeBook = books.find((b) => b.id === settings.activeBookId) || books[0] || null;

  const log = logRec || {
    id: selectedDate,
    waterCount: 0,
    checklist: DEFAULT_CHECKLIST.map((label) => ({ label, done: false })),
    readingBook: activeBook?.title || '',
    readingMinutes: 0,
    readingPages: 0,
    meditateMin: 0,
    gym: false,
    gymType: 'Strength',
    gymMin: 0,
    steps: 0,
    gratitude: ['', '', ''],
    routineNotes: '',
    monthlyGoals: '',
  };

  const target = Number(settings.waterTarget) || 8;
  const waterCount = log.waterCount || 0;
  const waterMl = waterCount * 250;
  const waterTargetL = ((target * 250) / 1000).toFixed(1);
  const waterPct = Math.min(100, Math.round((waterCount / target) * 100));

  const moodCounts = new Map();
  journalEntries.forEach((j) => {
    if (j.mood) moodCounts.set(j.mood, (moodCounts.get(j.mood) || 0) + 1);
  });

  const weekStart = getWeekStartISO(selectedDate, settings.weekStart || 'monday');
  const logByDate = new Map(allLogs.map((l) => [l.id, l]));
  const weekGymDays = Array.from({ length: 7 }, (_, i) => {
    const iso = addDaysISO(weekStart, i);
    const l = iso === selectedDate ? log : logByDate.get(iso);
    return { iso, went: Boolean(l?.gym) };
  });
  const gymWeekCount = weekGymDays.filter((d) => d.went).length;
  const dayLabels = settings.weekStart === 'sunday' ? ['S', 'M', 'T', 'W', 'T', 'F', 'S'] : ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

  // Forest XP from real self-care completions (without supplements) + tasks + habits
  const selfCareActions = allLogs.reduce((sum, l) => {
    let dayPts = 0;
    dayPts += (l.checklist || []).filter((c) => c.done).length;
    if ((l.waterCount || 0) >= target) dayPts += 1;
    if ((l.meditateMin || 0) > 0) dayPts += 1;
    if ((l.readingPages || 0) > 0 || (l.readingMinutes || 0) > 0) dayPts += 1;
    if (l.gym) dayPts += 1;
    if ((l.steps || 0) >= 5000) dayPts += 1;
    if ((l.gratitude || []).some((g) => g && g.trim())) dayPts += 1;
    return sum + dayPts;
  }, 0);
  const completedTasks = tasks.filter((t) => t.completed).length;
  const completedHabits = habitLogs.filter((l) => l.completed).length;
  const xp = (selfCareActions + completedTasks + completedHabits) * 12;
  const level = Math.floor(xp / 160) + 1;
  const curXp = xp % 160;

  const medMinDisp = String(Math.floor(medRemainingSec / 60)).padStart(2, '0');
  const medSecDisp = String(medRemainingSec % 60).padStart(2, '0');
  const medRingC = 2 * Math.PI * 52;
  const medFrac = medDurationSec ? medRemainingSec / medDurationSec : 1;
  const medOffset = medRingC * (1 - medFrac);

  const grat = log.gratitude || ['', '', ''];
  const gratFilled = grat.filter((x) => x && x.trim()).length;

  const renderForestTreeSVG = (lvl) => {
    const canopyScale = Math.min(1.35, 0.8 + lvl * 0.14);
    return `
      <svg viewBox="0 0 200 120" width="185" height="110" aria-label="Forest XP Tree Level ${lvl}">
        <ellipse cx="100" cy="108" rx="${Math.min(76, 48 + lvl * 6)}" ry="8" fill="var(--sage)" opacity="0.35"/>
        <rect x="94" y="${lvl >= 2 ? 54 : 68}" width="12" height="${lvl >= 2 ? 52 : 38}" rx="4" fill="var(--warm-brown)"/>
        ${lvl >= 2 ? '<path d="M100 76 L80 58 M100 70 L120 54" stroke="var(--warm-brown)" stroke-width="4.5" stroke-linecap="round"/>' : ''}
        <g transform="translate(100, 48) scale(${canopyScale}) translate(-100, -48)">
          <circle cx="100" cy="42" r="22" fill="var(--sage-deep)" opacity="0.9"/>
          ${lvl >= 2 ? '<circle cx="76" cy="54" r="16" fill="var(--sage)" opacity="0.9"/><circle cx="124" cy="52" r="17" fill="var(--sage-deep)" opacity="0.85"/>' : ''}
          ${lvl >= 3 ? '<circle cx="88" cy="34" r="9" fill="var(--dusty-rose)" opacity="0.92"/><circle cx="114" cy="38" r="8" fill="var(--peach)" opacity="0.95"/>' : ''}
          ${lvl >= 4 ? '<circle cx="100" cy="24" r="6" fill="#FFD54F" opacity="0.9"/><circle cx="68" cy="44" r="5" fill="#C9BDD4" opacity="0.9"/>' : ''}
        </g>
      </svg>
    `;
  };

  const renderAnalyticsTab = () => {
    const scoreOf = (l) => {
      if (!l) return null; // null distinguishes no recorded day from 0%
      let pts = 0;
      if ((l.waterCount || 0) >= target) pts++;
      if ((l.meditateMin || 0) > 0) pts++;
      if ((l.readingPages || 0) > 0 || (l.readingMinutes || 0) > 0) pts++;
      if (l.gym) pts++;
      if ((l.steps || 0) >= 3000) pts++;
      if ((l.gratitude || []).some((g) => g && g.trim())) pts++;
      if ((l.checklist || []).some((c) => c.done)) pts++;
      return Math.round((pts / 7) * 100);
    };

    const getLogFor = (iso) => (iso === selectedDate ? (logRec ? log : null) : logByDate.get(iso) || null);

    const summarizeDates = (dates) => {
      let recorded = 0, scoreSum = 0, workouts = 0, steps = 0, medMin = 0, readPages = 0, waterMet = 0, gratDays = 0, clDays = 0;
      dates.forEach((iso) => {
        const l = getLogFor(iso);
        if (!l) return;
        const sc = scoreOf(l);
        if (sc !== null) { recorded++; scoreSum += sc; }
        if (l.gym) workouts++;
        steps += l.steps || 0;
        medMin += l.meditateMin || 0;
        readPages += l.readingPages || 0;
        if ((l.waterCount || 0) >= target) waterMet++;
        if ((l.gratitude || []).some((g) => g && g.trim())) gratDays++;
        if ((l.checklist || []).some((c) => c.done)) clDays++;
      });
      const avgPct = recorded ? Math.round(scoreSum / recorded) : null;
      return { recorded, totalDays: dates.length, avgPct, workouts, steps, medMin, readPages, waterMet, gratDays, clDays };
    };

    const refISO = selectedDate;
    const refYear = Number(refISO.slice(0, 4));
    const refMonth = Number(refISO.slice(5, 7)) - 1;
    const refQ = Math.floor(refMonth / 3); // 0..3

    let periodLabel = '';
    let curDates = [];
    let prevDates = [];
    let chartBars = [];

    if (scAnalyticsPeriod === 'weekly') {
      const wStart = getWeekStartISO(refISO, settings.weekStart || 'monday');
      curDates = Array.from({ length: 7 }, (_, i) => addDaysISO(wStart, i));
      prevDates = Array.from({ length: 7 }, (_, i) => addDaysISO(wStart, i - 7));
      periodLabel = `${formatDateShort(curDates[0])} – ${formatDateShort(curDates[6])}`;
      chartBars = curDates.map((iso) => {
        const sc = scoreOf(getLogFor(iso));
        return { label: iso.slice(8, 10), value: sc ?? 0, hasData: sc !== null, title: `${iso}: ${sc !== null ? `${sc}%` : 'No entry'}` };
      });
    } else if (scAnalyticsPeriod === 'monthly') {
      const dCount = daysInMonth(refYear, refMonth);
      const prefix = `${refYear}-${String(refMonth + 1).padStart(2, '0')}`;
      curDates = Array.from({ length: dCount }, (_, i) => `${prefix}-${String(i + 1).padStart(2, '0')}`);
      const prevM = refMonth === 0 ? 11 : refMonth - 1;
      const prevY = refMonth === 0 ? refYear - 1 : refYear;
      const prevCount = daysInMonth(prevY, prevM);
      const prevPrefix = `${prevY}-${String(prevM + 1).padStart(2, '0')}`;
      prevDates = Array.from({ length: prevCount }, (_, i) => `${prevPrefix}-${String(i + 1).padStart(2, '0')}`);
      periodLabel = `${MONTHS_SHORT[refMonth]} ${refYear}`;
      chartBars = curDates.map((iso) => {
        const sc = scoreOf(getLogFor(iso));
        return { label: iso.slice(8, 10), value: sc ?? 0, hasData: sc !== null, title: `${iso}: ${sc !== null ? `${sc}%` : 'No entry'}` };
      });
    } else if (scAnalyticsPeriod === 'quarterly') {
      const qMonths = [refQ * 3, refQ * 3 + 1, refQ * 3 + 2];
      qMonths.forEach((m) => {
        const dc = daysInMonth(refYear, m);
        for (let d = 1; d <= dc; d++) curDates.push(`${refYear}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
      });
      const pQ = refQ === 0 ? 3 : refQ - 1;
      const pY = refQ === 0 ? refYear - 1 : refYear;
      [pQ * 3, pQ * 3 + 1, pQ * 3 + 2].forEach((m) => {
        const dc = daysInMonth(pY, m);
        for (let d = 1; d <= dc; d++) prevDates.push(`${pY}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
      });
      periodLabel = `Q${refQ + 1} ${refYear} (${MONTHS_SHORT[qMonths[0]]}–${MONTHS_SHORT[qMonths[2]]})`;
      chartBars = qMonths.map((m) => {
        const dc = daysInMonth(refYear, m);
        const mDates = Array.from({ length: dc }, (_, i) => `${refYear}-${String(m + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`);
        const s = summarizeDates(mDates);
        return { label: MONTHS_SHORT[m], value: s.avgPct ?? 0, hasData: s.recorded > 0, title: `${MONTHS_SHORT[m]}: ${s.avgPct !== null ? `${s.avgPct}%` : 'No entries'}` };
      });
    } else {
      // Yearly
      for (let m = 0; m < 12; m++) {
        const dc = daysInMonth(refYear, m);
        for (let d = 1; d <= dc; d++) curDates.push(`${refYear}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
      }
      periodLabel = `Year ${refYear}`;
      chartBars = Array.from({ length: 12 }, (_, m) => {
        const dc = daysInMonth(refYear, m);
        const mDates = Array.from({ length: dc }, (_, i) => `${refYear}-${String(m + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`);
        const s = summarizeDates(mDates);
        return { label: MONTHS_SHORT[m], value: s.avgPct ?? 0, hasData: s.recorded > 0, title: `${MONTHS_SHORT[m]}: ${s.avgPct !== null ? `${s.avgPct}%` : 'No entries'}` };
      });
    }

    const cur = summarizeDates(curDates);
    const prev = summarizeDates(prevDates);
    const deltaText = (cur.avgPct !== null && prev.avgPct !== null)
      ? `${cur.avgPct - prev.avgPct >= 0 ? '+' : ''}${cur.avgPct - prev.avgPct}% vs prior`
      : 'No prior period data';

    const activities = [
      { label: 'Hydration Goal Met', value: cur.waterMet, color: SELFCARE_COLORS[3] },
      { label: 'Workouts Completed', value: cur.workouts, color: SELFCARE_COLORS[5] },
      { label: 'Gratitude Logged', value: cur.gratDays, color: SELFCARE_COLORS[2] },
      { label: 'Checklist Active Days', value: cur.clDays, color: SELFCARE_COLORS[1] },
    ].sort((a, b) => b.value - a.value);

    const workoutLogs = [...allLogs]
      .filter((l) => l.gym || (l.steps || 0) > 0 || (l.gymMin || 0) > 0)
      .sort((a, b) => (b.id || '').localeCompare(a.id || ''))
      .slice(0, 14);

    return `
      <div class="card card-blush" style="margin-bottom:24px;">
        <div class="card-header" style="margin-bottom:12px;flex-wrap:wrap;">
          <div>
            <h2 class="card-title">Self-Care Analytics</h2>
            <p class="muted" style="margin-top:2px;">${escapeHtml(periodLabel)} • ${cur.recorded} active day(s) logged</p>
          </div>
          <div class="pill-tabs" role="tablist" aria-label="Self-care analytics period">
            ${['weekly', 'monthly', 'quarterly', 'yearly'].map((p) => `
              <button type="button" class="pill-tab ${scAnalyticsPeriod === p ? 'active' : ''}" data-sc-period="${p}">
                ${p.charAt(0).toUpperCase() + p.slice(1)}
              </button>
            `).join('')}
          </div>
        </div>

        <div class="grid-3">
          <div class="card card-elevated" style="padding:16px;">
            <div class="muted" style="font-size:0.8rem;">Wellness Activity Rate</div>
            <div style="font-family:var(--font-serif);font-size:1.85rem;font-weight:700;">${cur.avgPct !== null ? `${cur.avgPct}%` : '—'}</div>
            <div class="muted" style="font-size:0.75rem;">${deltaText}</div>
          </div>
          <div class="card card-elevated" style="padding:16px;">
            <div class="muted" style="font-size:0.8rem;">Workouts &amp; Steps</div>
            <div style="font-family:var(--font-serif);font-size:1.85rem;font-weight:700;">${cur.workouts} <span class="muted" style="font-size:0.85rem;">· ${cur.steps.toLocaleString()} steps</span></div>
            <div class="muted" style="font-size:0.75rem;">Forest Level ${level} (${xp} XP)</div>
          </div>
          <div class="card card-elevated" style="padding:16px;">
            <div class="muted" style="font-size:0.8rem;">Meditate &amp; Reading</div>
            <div style="font-family:var(--font-serif);font-size:1.85rem;font-weight:700;">${cur.medMin}m / ${cur.readPages}p</div>
            <div class="muted" style="font-size:0.75rem;">Recorded in period</div>
          </div>
        </div>
      </div>

      ${cur.recorded === 0 ? `
        <div class="card empty-state" style="margin-bottom:24px;">
          <img src="./assets/illustrations/empty-bloom.svg" alt="" class="empty-state-art">
          <h3>No self-care entries recorded for ${escapeHtml(periodLabel)}</h3>
          <p class="muted">Log water, meditation, reading, workouts, or gratitude to see real trends here.</p>
        </div>
      ` : `
        <div class="card" style="margin-bottom:24px;">
          <div class="card-header">
            <div>
              <h3 class="card-title">${scAnalyticsPeriod.charAt(0).toUpperCase() + scAnalyticsPeriod.slice(1)} Activity Trend</h3>
              <p class="muted">Bars reflect recorded days only (missing days are not assumed missed)</p>
            </div>
          </div>
          <div class="bar-chart">
            <div class="bar-goal-line" style="bottom:${24 + 0.75 * 128}px;"></div>
            ${chartBars.map((b) => `
              <div class="bar-col" title="${escapeHtml(b.title)}">
                <div class="bar-fill ${b.value >= 75 ? 'met' : ''}" style="height:${b.hasData ? Math.max(6, b.value) : 2}%;opacity:${b.hasData ? 1 : 0.22};"></div>
                <span class="bar-lbl">${escapeHtml(b.label)}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:24px;">
          <div class="card">
            <h3 class="card-title" style="margin-bottom:12px;">Most Practised Activities</h3>
            ${renderBarChart(activities, (v) => `${v}d`)}
          </div>
          <div class="card">
            <h3 class="card-title" style="margin-bottom:12px;">Daily Workout &amp; Steps Log</h3>
            ${workoutLogs.length ? `
              <div style="overflow-x:auto;">
                <table style="width:100%;border-collapse:collapse;">
                  <thead>
                    <tr style="border-bottom:1px solid var(--border-subtle);font-size:0.78rem;color:var(--text-muted);">
                      <th style="text-align:left;padding:6px;">Date</th>
                      <th style="text-align:left;padding:6px;">Workout</th>
                      <th style="text-align:right;padding:6px;">Steps</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${workoutLogs.slice(0, 8).map((w) => `
                      <tr style="border-bottom:1px solid var(--border-subtle);font-size:0.84rem;">
                        <td style="padding:6px;">${escapeHtml(w.id)}</td>
                        <td style="padding:6px;">${w.gym ? `<span class="badge badge-sage">✓ ${escapeHtml(w.gymType || 'Workout')}</span>` : '<span class="muted">—</span>'}</td>
                        <td style="padding:6px;text-align:right;"><strong>${(w.steps || 0).toLocaleString()}</strong></td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : '<p class="muted">No workout or step logs recorded yet.</p>'}
          </div>
        </div>
      `}
    `;
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Self-Care Corner</h1>
        <p class="page-header-subtitle">Nourish your mind, body &amp; spirit • ${formatDateLong(selectedDate)}</p>
      </div>
      <div class="page-actions">
        <div class="pill-tabs">
          <button type="button" class="pill-tab ${scTab === 'tracker' ? 'active' : ''}" data-sc-tab="tracker">Daily Self-Care</button>
          <button type="button" class="pill-tab ${scTab === 'analytics' ? 'active' : ''}" data-sc-tab="analytics">Analytics</button>
        </div>
        <input type="date" class="form-control" id="sc-date" value="${selectedDate}" style="max-width:170px;">
      </div>
    </div>

    ${scTab === 'analytics' ? renderAnalyticsTab() : `
    <!-- Row 1: Drink Water & Meditate & Breathe (2 balanced columns after removing Supplements) -->
    <div class="grid-2" style="margin-bottom:24px;">
      <!-- Drink Water -->
      <div class="card card-blush">
        <div class="card-header">
          <div>
            <h2 class="card-title">${icon('droplet', 18)} Drink Water</h2>
            <div class="muted" style="font-size:0.78rem;">${(waterMl / 1000).toFixed(2)} of ${waterTargetL} L • ${waterCount}/${target} glasses</div>
          </div>
          <span class="badge badge-sage">${waterPct}%</span>
        </div>
        <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;">
          ${renderWaterGlassSVG(waterPct, scAnimateWater)}
          <div style="flex:1;min-inline-size:150px;display:flex;flex-direction:column;gap:8px;">
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn btn-secondary btn-sm" id="sc-water-minus">-250ml</button>
              <button type="button" class="btn btn-primary btn-sm" id="sc-water-plus" style="flex:1;">+250ml</button>
            </div>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn btn-soft btn-sm" id="sc-water-500">+500ml</button>
              <button type="button" class="btn btn-soft btn-sm" id="sc-water-1000">+1 L</button>
            </div>
            <div style="display:flex;align-items:center;gap:6px;font-size:0.8rem;">
              <label for="sc-water-target">Target:</label>
              <input type="number" id="sc-water-target" min="1" max="20" value="${target}" class="form-control" style="max-width:64px;min-block-size:32px;padding:4px 8px;">
              <span>glasses</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Meditate & Breathe -->
      <div class="card" style="display:flex;flex-direction:column;gap:14px;">
        <div>
          <div class="card-header" style="margin-bottom:6px;flex-wrap:wrap;">
            <div>
              <h2 class="card-title">Meditate</h2>
              <div class="muted" style="font-size:0.78rem;">${log.meditateMin || 0} min today</div>
            </div>
            <div style="display:flex;gap:4px;flex-wrap:wrap;">
              ${[5, 10, 15, 20].map((m) => `
                <button type="button" class="pill-tab ${Math.round(medDurationSec / 60) === m ? 'active' : ''}"
                  data-med-preset="${m}" style="min-block-size:28px;padding:0 8px;font-size:0.75rem;">${m}m</button>
              `).join('')}
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-around;flex-wrap:wrap;gap:12px;">
            <div style="display:flex;flex-direction:column;align-items:center;gap:8px;">
              <button type="button" id="sc-med-ring-btn" title="Click to start or pause timer" style="position:relative;display:inline-grid;place-items:center;">
                <svg viewBox="0 0 124 124" width="112" height="112">
                  <circle cx="62" cy="62" r="52" fill="none" stroke="var(--chart-ring-track, var(--blush))" stroke-width="7"/>
                  <circle id="sc-med-circle" cx="62" cy="62" r="52" fill="none" stroke="var(--chart-ring-fill, var(--sage-deep))" stroke-width="7"
                    stroke-linecap="round" stroke-dasharray="${medRingC}" stroke-dashoffset="${medOffset}" transform="rotate(-90 62 62)"/>
                </svg>
                <div style="position:absolute;text-align:center;">
                  <div id="sc-med-display" style="font-family:var(--font-serif);font-size:1.35rem;font-weight:700;">${medMinDisp}:${medSecDisp}</div>
                  <div id="sc-med-state" class="muted" style="font-size:0.68rem;">${medRunning ? 'PAUSE' : 'BEGIN'}</div>
                </div>
              </button>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-secondary btn-sm" id="sc-med-m5">-5m</button>
                <button type="button" class="btn btn-primary btn-sm" id="sc-med-save">Save</button>
                <button type="button" class="btn btn-secondary btn-sm" id="sc-med-p5">+5m</button>
              </div>
            </div>

            <div style="text-align:center;">
              <strong style="font-size:0.9rem;">Breathe (4-2-6)</strong>
              <div class="muted" style="font-size:0.74rem;" id="sc-breathe-status">Ready</div>
              <button type="button" class="breathe-orb" id="sc-breathe-orb">
                <span id="sc-breathe-label">Begin</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Row 2: Library & Workout & Steps -->
    <div class="grid-2" style="margin-bottom:24px;">
      <!-- Library -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${icon('bookOpen', 18)} Library &amp; Reading</h2>
            <div class="muted" style="font-size:0.78rem;">${books.filter((b) => b.finished).length} finished • ${log.readingPages || 0} pages (${log.readingMinutes || 0} min) today</div>
          </div>
          ${renderOpenBookSVG(log.readingMinutes || 0, scAnimateBook)}
        </div>

        <div class="books-row" style="margin-bottom:12px;">
          ${books.map((b) => {
            const isSel = activeBook && b.id === activeBook.id;
            const pct = b.total ? Math.min(100, Math.round((b.page / b.total) * 100)) : 0;
            return `
              <div class="book-card ${isSel ? 'selected' : ''}" data-select-book="${b.id}">
                <div class="book-cover" style="background:${b.color};">
                  <button type="button" data-del-book="${b.id}" aria-label="Remove book"
                    style="position:absolute;top:5px;right:5px;width:20px;height:20px;border-radius:50%;background:rgba(0,0,0,0.45);color:#fff;font-size:11px;">✕</button>
                  <span>${escapeHtml(b.title)}</span>
                </div>
                <div class="muted" style="font-size:0.74rem;display:flex;justify-content:space-between;align-items:center;gap:4px;">
                  <span style="display:inline-flex;align-items:center;gap:3px;">
                    Page
                    <input type="number" class="form-control" data-book-page-input="${b.id}" min="0" max="${b.total}" value="${b.page}"
                      aria-label="Current page for ${escapeHtml(b.title)}"
                      style="width:54px;min-block-size:26px;padding:2px 4px;font-size:0.74rem;text-align:center;">
                    /${b.total}
                  </span>
                  <span>${pct}%</span>
                </div>
                <div class="progress-bar-track" style="block-size:5px;"><div class="progress-bar-fill" style="width:${pct}%;"></div></div>
                <div style="display:flex;gap:4px;">
                  <button type="button" class="btn btn-soft btn-sm" data-book-p1="${b.id}" style="flex:1;">+1p</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-book-fin="${b.id}" style="flex:1;">${b.finished ? '✓ Done' : 'Finish'}</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <form id="sc-add-book-form" style="display:flex;flex-wrap:wrap;gap:6px;">
          <input type="text" class="form-control" id="sc-new-book-title" placeholder="New book title..." style="flex:1;min-inline-size:140px;min-block-size:38px;" required>
          <input type="number" class="form-control" id="sc-new-book-pages" placeholder="Pages" min="10" value="250" style="max-width:85px;min-block-size:38px;" required>
          <button type="submit" class="btn btn-primary btn-sm">+ Add Book</button>
        </form>
      </div>

      <!-- Workout & Steps -->
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Workout &amp; Steps</h2>
            <div class="muted" style="font-size:0.78rem;">${gymWeekCount} sessions this week</div>
          </div>
          <button type="button" class="btn ${log.gym ? 'btn-primary' : 'btn-secondary'} btn-sm" id="sc-gym-toggle">
            ${log.gym ? 'Worked Out ✓' : 'Mark Workout Done'}
          </button>
        </div>

        <div class="gym-days">
          ${weekGymDays.map((d, i) => `
            <button type="button" class="gym-day-box" data-jump-date="${d.iso}" title="View ${d.iso}">
              <div class="gym-square ${d.went ? 'active' : ''}">${d.went ? '🔥' : ''}</div>
              <span>${dayLabels[i]}</span>
            </button>
          `).join('')}
        </div>

        <div class="pill-tabs" style="margin:12px 0;">
          ${GYM_TYPES.map((t) => `
            <button type="button" class="pill-tab ${log.gymType === t ? 'active' : ''}" data-gym-type="${t}"
              style="min-block-size:30px;padding:0 10px;font-size:0.78rem;">${t}</button>
          `).join('')}
        </div>

        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;padding-top:10px;border-top:1px solid var(--border-subtle);">
          <div style="display:flex;align-items:center;gap:6px;">
            <input type="number" class="form-control" id="sc-gym-min" min="0" max="300" value="${log.gymMin || 0}" style="max-width:76px;min-block-size:36px;">
            <span class="muted" style="font-size:0.84rem;">min workout</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" class="btn btn-secondary btn-sm" id="sc-steps-m">-500</button>
            <span style="font-size:0.9rem;"><strong>${(log.steps || 0).toLocaleString()}</strong> <span class="muted">steps</span></span>
            <button type="button" class="btn btn-primary btn-sm" id="sc-steps-p">+500</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Row 3: Gratitude Jar, Forest XP Tree, Daily Checklist & Mood -->
    <div class="grid-3">
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Gratitude Jar</h2>
            <div class="muted" style="font-size:0.78rem;">Three things you're grateful for</div>
          </div>
          <span class="badge badge-sage">${gratFilled} / 3</span>
        </div>
        <div class="form-grid" style="gap:8px;margin-bottom:10px;">
          ${[0, 1, 2].map((i) => `
            <input type="text" class="form-control sc-grat" data-idx="${i}" value="${escapeHtml(grat[i] || '')}"
              placeholder="${i + 1}. Grateful for..." style="min-block-size:38px;">
          `).join('')}
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid var(--border-subtle);">
          <span id="sc-jar-memory" class="muted" style="font-size:0.78rem;font-style:italic;">Tap "Pick a memory"</span>
          <button type="button" class="btn btn-soft btn-sm" id="sc-pick-memory">Pick a memory</button>
        </div>
      </div>

      <div class="card card-peach" style="display:flex;flex-direction:column;justify-content:space-between;">
        <div class="card-header" style="margin-bottom:4px;">
          <div>
            <h2 class="card-title">Forest</h2>
            <div class="muted" style="font-size:0.78rem;">Level ${level} · ${160 - curXp} XP to next</div>
          </div>
          <span class="badge">${xp} XP</span>
        </div>
        <div style="display:grid;place-items:center;padding:6px 0;">
          ${renderForestTreeSVG(level)}
        </div>
        <div>
          <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${Math.round((curXp / 160) * 100)}%;"></div></div>
          <div class="muted" style="font-size:0.76rem;margin-top:4px;">${curXp} / 160 XP (${xp} total earned)</div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('heart', 18)} Daily Checklist</h2>
        </div>
        <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:10px;">
          ${(log.checklist || []).map((item, idx) => {
            const dotColor = item.color || SELFCARE_COLORS[idx % SELFCARE_COLORS.length];
            return `
            <div class="item-row ${item.done ? 'is-done' : ''}" style="padding:6px 10px;align-items:center;">
              <button type="button" class="check-circle ${item.done ? 'checked' : ''}" data-sc-toggle="${idx}" aria-label="Toggle ${escapeHtml(item.label)}" style="inline-size:20px;block-size:20px;min-inline-size:20px;border-color:${dotColor};${item.done ? `background:${dotColor};` : ''}">
                ${item.done ? icon('check', 12) : ''}
              </button>
              <span class="item-title" style="flex:1;font-size:0.86rem;">${escapeHtml(item.label)}</span>
              <button type="button" class="btn-icon btn-sm" data-sc-del="${idx}" aria-label="Remove">${icon('x', 13)}</button>
            </div>
          `;
          }).join('')}
        </div>
        <form id="sc-add-item-form" style="display:flex;gap:6px;margin-bottom:12px;">
          <input type="text" class="form-control" id="sc-new-item" placeholder="Add ritual..." style="min-block-size:36px;font-size:0.84rem;">
          <button type="submit" class="btn btn-soft btn-sm">+</button>
        </form>
        ${moodCounts.size ? `
          <div style="display:flex;flex-wrap:wrap;gap:4px;">
            ${Array.from(moodCounts.entries()).map(([m, c]) => `<span class="badge">${escapeHtml(m)}: ${c}</span>`).join('')}
          </div>
        ` : ''}
        <p class="muted" style="font-size:0.72rem;margin-top:8px;">For personal reflection only, not medical advice.</p>
      </div>
    </div>
    `}
  `;

  scAnimateWater = false;
  scAnimateBook = false;

  const persist = async (quiet = true) => {
    await saveRecord('selfCareLogs', {
      ...log,
      id: selectedDate,
      gratitude: Array.from(container.querySelectorAll('.sc-grat')).map((el) => el.value),
      gymMin: Number(container.querySelector('#sc-gym-min')?.value) || 0,
    });
    if (!quiet) showToast('Self-care log saved');
  };

  container.querySelectorAll('[data-sc-tab]').forEach((b) => {
    b.addEventListener('click', () => { scTab = b.dataset.scTab; renderSelfCare(container); });
  });
  container.querySelectorAll('[data-sc-period]').forEach((b) => {
    b.addEventListener('click', () => { scAnalyticsPeriod = b.dataset.scPeriod; renderSelfCare(container); });
  });
  container.querySelector('#sc-date')?.addEventListener('change', (e) => {
    if (e.target.value) { selectedDate = e.target.value; renderSelfCare(container); }
  });

  // Water
  const addWaterGlasses = async (delta) => {
    if (delta > 0) scAnimateWater = true;
    log.waterCount = Math.max(0, (log.waterCount || 0) + delta);
    await persist(true);
    renderSelfCare(container);
  };
  container.querySelector('#sc-water-minus')?.addEventListener('click', () => addWaterGlasses(-1));
  container.querySelector('#sc-water-plus')?.addEventListener('click', () => addWaterGlasses(1));
  container.querySelector('#sc-water-500')?.addEventListener('click', () => addWaterGlasses(2));
  container.querySelector('#sc-water-1000')?.addEventListener('click', () => addWaterGlasses(4));
  container.querySelector('#sc-water-target')?.addEventListener('change', async (e) => {
    const val = Math.max(1, Math.min(20, Number(e.target.value) || 8));
    await updateSettings({ waterTarget: val });
    showToast('Water target updated');
    renderSelfCare(container);
  });

  // Meditate
  const updateMedUI = () => {
    const disp = container.querySelector('#sc-med-display');
    const st = container.querySelector('#sc-med-state');
    const circ = container.querySelector('#sc-med-circle');
    if (disp) disp.textContent = `${String(Math.floor(medRemainingSec / 60)).padStart(2, '0')}:${String(medRemainingSec % 60).padStart(2, '0')}`;
    if (st) st.textContent = medRunning ? 'PAUSE' : 'BEGIN';
    if (circ) circ.setAttribute('stroke-dashoffset', String(medRingC * (1 - (medDurationSec ? medRemainingSec / medDurationSec : 1))));
  };
  container.querySelectorAll('[data-med-preset]').forEach((b) => {
    b.addEventListener('click', () => {
      medRunning = false;
      clearInterval(medInterval);
      medDurationSec = (Number(b.dataset.medPreset) || 15) * 60;
      medRemainingSec = medDurationSec;
      renderSelfCare(container);
    });
  });
  const saveMedSession = async () => {
    const elapsed = Math.max(1, Math.round((medDurationSec - medRemainingSec) / 60) || Math.round(medDurationSec / 60));
    medRunning = false;
    clearInterval(medInterval);
    medRemainingSec = medDurationSec;
    log.meditateMin = (log.meditateMin || 0) + elapsed;
    await persist(true);
    showToast(`Saved ${elapsed} min meditation`);
    renderSelfCare(container);
  };
  container.querySelector('#sc-med-ring-btn')?.addEventListener('click', () => {
    if (medRunning) {
      medRunning = false;
      clearInterval(medInterval);
      updateMedUI();
    } else {
      medRunning = true;
      updateMedUI();
      medInterval = setInterval(() => {
        if (medRemainingSec > 0) { medRemainingSec--; updateMedUI(); }
        else saveMedSession();
      }, 1000);
    }
  });
  container.querySelector('#sc-med-save')?.addEventListener('click', saveMedSession);
  container.querySelector('#sc-med-m5')?.addEventListener('click', async () => {
    log.meditateMin = Math.max(0, (log.meditateMin || 0) - 5);
    await persist(true);
    renderSelfCare(container);
  });
  container.querySelector('#sc-med-p5')?.addEventListener('click', async () => {
    log.meditateMin = (log.meditateMin || 0) + 5;
    await persist(true);
    renderSelfCare(container);
  });

  // Breathe 4-2-6
  container.querySelector('#sc-breathe-orb')?.addEventListener('click', () => {
    const orb = container.querySelector('#sc-breathe-orb');
    const lbl = container.querySelector('#sc-breathe-label');
    const st = container.querySelector('#sc-breathe-status');
    if (breatheRunning) {
      breatheRunning = false;
      clearTimeout(breatheTimeout);
      orb.className = 'breathe-orb';
      lbl.textContent = 'Begin';
      st.textContent = 'Ready';
      return;
    }
    breatheRunning = true;
    const cycle = () => {
      if (!breatheRunning || !document.body.contains(orb)) return;
      orb.className = 'breathe-orb inhale';
      lbl.textContent = 'Inhale (4s)';
      st.textContent = 'Breathing...';
      breatheTimeout = setTimeout(() => {
        if (!breatheRunning || !document.body.contains(orb)) return;
        orb.className = 'breathe-orb hold';
        lbl.textContent = 'Hold (2s)';
        breatheTimeout = setTimeout(() => {
          if (!breatheRunning || !document.body.contains(orb)) return;
          orb.className = 'breathe-orb exhale';
          lbl.textContent = 'Exhale (6s)';
          breatheTimeout = setTimeout(cycle, 6000);
        }, 2000);
      }, 4000);
    };
    cycle();
  });

  // Library
  container.querySelectorAll('[data-select-book]').forEach((card) => {
    card.addEventListener('click', async (e) => {
      if (e.target.closest('button') || e.target.closest('input')) return;
      await updateSettings({ activeBookId: card.dataset.selectBook });
      renderSelfCare(container);
    });
  });
  container.querySelectorAll('[data-book-page-input]').forEach((input) => {
    input.addEventListener('change', async () => {
      scAnimateBook = true;
      const bookId = input.dataset.bookPageInput;
      const targetBook = books.find((b) => b.id === bookId);
      if (!targetBook) return;
      const val = Math.max(0, Math.min(targetBook.total, Number(input.value) || 0));
      const diff = Math.max(0, val - (targetBook.page || 0));
      const updated = books.map((b) => b.id === bookId ? { ...b, page: val, finished: val >= b.total } : b);
      if (diff > 0) {
        log.readingPages = (log.readingPages || 0) + diff;
        log.readingMinutes = (log.readingMinutes || 0) + diff * 2;
      }
      await updateSettings({ books: updated, activeBookId: bookId });
      await persist(true);
      renderSelfCare(container);
    });
  });
  container.querySelectorAll('[data-book-p1]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      scAnimateBook = true;
      const updated = books.map((b) => {
        if (b.id !== btn.dataset.bookP1) return b;
        const nextPage = Math.min(b.total, b.page + 1);
        return { ...b, page: nextPage, finished: nextPage >= b.total };
      });
      log.readingPages = (log.readingPages || 0) + 1;
      log.readingMinutes = (log.readingMinutes || 0) + 2;
      await updateSettings({ books: updated, activeBookId: btn.dataset.bookP1 });
      await persist(true);
      renderSelfCare(container);
    });
  });
  container.querySelectorAll('[data-book-fin]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const updated = books.map((b) => {
        if (b.id !== btn.dataset.bookFin) return b;
        const fin = !b.finished;
        return { ...b, finished: fin, page: fin ? b.total : b.page };
      });
      await updateSettings({ books: updated });
      renderSelfCare(container);
    });
  });
  container.querySelectorAll('[data-del-book]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const b = books.find((x) => x.id === btn.dataset.delBook);
      if (b && await confirmAction(`Remove "${b.title}" from your library?`, 'Remove Book')) {
        await updateSettings({ books: books.filter((x) => x.id !== b.id) });
        renderSelfCare(container);
      }
    });
  });
  container.querySelector('#sc-add-book-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = container.querySelector('#sc-new-book-title').value.trim();
    const total = Number(container.querySelector('#sc-new-book-pages').value) || 200;
    if (!title) return;
    const newBook = { id: uid('bk'), title, page: 0, total, color: 'linear-gradient(135deg, #344B3A, #758A65)', finished: false };
    await updateSettings({ books: [...books, newBook], activeBookId: newBook.id });
    showToast(`Added "${title}"`);
    renderSelfCare(container);
  });

  // Workout & Steps
  container.querySelectorAll('[data-jump-date]').forEach((b) => {
    b.addEventListener('click', () => { selectedDate = b.dataset.jumpDate; renderSelfCare(container); });
  });
  container.querySelector('#sc-gym-toggle')?.addEventListener('click', async () => {
    log.gym = !log.gym;
    await persist(true);
    renderSelfCare(container);
  });
  container.querySelectorAll('[data-gym-type]').forEach((b) => {
    b.addEventListener('click', async () => {
      log.gymType = b.dataset.gymType;
      await persist(true);
      renderSelfCare(container);
    });
  });
  container.querySelector('#sc-gym-min')?.addEventListener('change', () => persist(true));
  container.querySelector('#sc-steps-m')?.addEventListener('click', async () => {
    log.steps = Math.max(0, (log.steps || 0) - 500);
    await persist(true);
    renderSelfCare(container);
  });
  container.querySelector('#sc-steps-p')?.addEventListener('click', async () => {
    log.steps = (log.steps || 0) + 500;
    await persist(true);
    renderSelfCare(container);
  });

  // Gratitude & Memory Jar
  let gratTimer = null;
  container.querySelectorAll('.sc-grat').forEach((el) => {
    el.addEventListener('input', () => {
      clearTimeout(gratTimer);
      gratTimer = setTimeout(() => persist(true), 450);
    });
  });
  container.querySelector('#sc-pick-memory')?.addEventListener('click', () => {
    const pool = [];
    allLogs.forEach((l) => (l.gratitude || []).forEach((g) => { if (g && g.trim()) pool.push(`${l.id}: "${g}"`); }));
    journalEntries.forEach((j) => { if (j.gratitude && j.gratitude.trim()) pool.push(`${j.date}: "${j.gratitude}"`); });
    const targetEl = container.querySelector('#sc-jar-memory');
    targetEl.textContent = pool.length ? pool[Math.floor(Math.random() * pool.length)] : 'Add gratitude notes to fill your memory jar!';
  });

  // Checklist
  container.querySelectorAll('[data-sc-toggle]').forEach((b) => {
    b.addEventListener('click', async () => {
      const idx = Number(b.dataset.scToggle);
      log.checklist[idx].done = !log.checklist[idx].done;
      await persist(true);
      renderSelfCare(container);
    });
  });
  container.querySelectorAll('[data-sc-del]').forEach((b) => {
    b.addEventListener('click', async () => {
      const idx = Number(b.dataset.scDel);
      log.checklist.splice(idx, 1);
      await persist(true);
      renderSelfCare(container);
    });
  });
  container.querySelector('#sc-add-item-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = container.querySelector('#sc-new-item').value.trim();
    if (!val) return;
    log.checklist.push({ label: val, done: false, color: SELFCARE_COLORS[log.checklist.length % SELFCARE_COLORS.length] });
    await persist(true);
    renderSelfCare(container);
  });
}
