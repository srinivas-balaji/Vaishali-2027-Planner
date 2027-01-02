/* ==========================================================================
   Vaishali's 2027 Planner — Habit Tracker Module
   ========================================================================== */

import { getAll, saveRecord, deleteRecord } from './storage.js';
import {
  escapeHtml, getTodayISO, addDaysISO, getWeekStartISO,
  daysInMonth, formatMonthYear, formatDateShort, parseISODate, openModal, closeModal, confirmAction, showToast, uid
} from './utils.js';
import { icon } from './icons.js';
import { renderProgressRing, renderBarChart } from './charts.js';

const HABIT_COLORS = [
  '#D9B5B5', // Dusty Rose
  '#7F9670', // Sage Green
  '#E0A97B', // Warm Amber
  '#6E9BC5', // Sky Blue
  '#A589C1', // Soft Lavender
  '#C95D6B', // Berry Crimson
  '#3E9C8F', // Deep Teal
  '#D4A738', // Honey Gold
  '#5C7AEA', // Periwinkle
  '#E67A6B', // Coral Peach
  '#58B368', // Emerald Mint
  '#B565A7', // Orchid Plum
  '#4DB6AC', // Seafoam
  '#F08A4B', // Tangerine
  '#8D6E63', // Warm Cocoa
];
const HABIT_COLOR_NAMES = [
  'Dusty Rose', 'Sage Green', 'Warm Amber', 'Sky Blue', 'Soft Lavender',
  'Berry Crimson', 'Deep Teal', 'Honey Gold', 'Periwinkle', 'Coral Peach',
  'Emerald Mint', 'Orchid Plum', 'Seafoam', 'Tangerine', 'Warm Cocoa',
];
const HABIT_ICONS = ['🌸', '💧', '📖', '🧘‍♀️', '🌿', '✍️', '🚶‍♀️', '🍵', '✨', '💤'];

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

let habitState = {
  tab: 'tracker', // 'tracker' | 'weekly' | 'analytics'
  analyticsPeriod: 'weekly', // 'weekly' | 'monthly' | 'quarterly' | 'yearly'
  month: new Date().getFullYear() === 2027 ? new Date().getMonth() : 0,
  year: 2027,
};

function isScheduledForDate(habit, iso) {
  const sched = habit.schedule || 'daily';
  if (sched === 'daily') return true;
  if (sched === 'weekdays') {
    const dow = parseISODate(iso).getUTCDay();
    const days = habit.weekdays || [1, 2, 3, 4, 5];
    return days.includes(dow);
  }
  return true;
}

function computeStreaks(habit, logsSet, todayISO) {
  let current = 0;
  let cursor = todayISO;
  // Walk backwards up to 365 days
  for (let i = 0; i < 365; i++) {
    if (logsSet.has(cursor)) {
      current++;
      cursor = addDaysISO(cursor, -1);
    } else if (i === 0) {
      // Allow today not yet checked if yesterday was checked
      cursor = addDaysISO(cursor, -1);
    } else {
      break;
    }
  }

  // Best streak across all logged dates
  const sortedDates = Array.from(logsSet).sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of sortedDates) {
    if (prev && addDaysISO(prev, 1) === d) {
      run++;
    } else {
      run = 1;
    }
    if (run > best) best = run;
    prev = d;
  }
  return { current, best: Math.max(best, current) };
}

function openHabitModal(existing = null) {
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const selectedDays = existing?.weekdays || [1, 2, 3, 4, 5];

  const html = `
    <form id="habit-form" class="form-grid">
      <div class="form-group">
        <label class="form-label" for="h-name">Habit Name *</label>
        <input class="form-control" id="h-name" required maxlength="80" value="${escapeHtml(existing?.name || '')}" placeholder="e.g., Morning Gratitude & Tea" autofocus>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="h-icon">Icon</label>
          <select class="form-control" id="h-icon">
            ${HABIT_ICONS.map((ic) => `<option value="${ic}" ${existing?.icon === ic ? 'selected' : ''}>${ic}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="h-color">Color</label>
          <select class="form-control" id="h-color">
            ${HABIT_COLORS.map((c, idx) => `<option value="${c}" ${existing?.color === c ? 'selected' : ''}>${HABIT_COLOR_NAMES[idx] || `Color ${idx + 1}`} (${c})</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="h-schedule">Schedule</label>
        <select class="form-control" id="h-schedule">
          <option value="daily" ${(!existing?.schedule || existing?.schedule === 'daily') ? 'selected' : ''}>Every day</option>
          <option value="weekdays" ${existing?.schedule === 'weekdays' ? 'selected' : ''}>Selected weekdays</option>
          <option value="weeklyTarget" ${existing?.schedule === 'weeklyTarget' ? 'selected' : ''}>Custom weekly frequency</option>
        </select>
      </div>
      <div class="form-group" id="h-weekdays-wrap" style="${existing?.schedule === 'weekdays' ? '' : 'display:none;'}">
        <span class="form-label">Choose Weekdays</span>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${dayNames.map((name, idx) => `
            <label style="display:inline-flex;align-items:center;gap:4px;padding:6px 10px;border:1px solid var(--border-medium);border-radius:var(--radius-pill);cursor:pointer;">
              <input type="checkbox" class="h-wd-cb" value="${idx}" ${selectedDays.includes(idx) ? 'checked' : ''}> ${name}
            </label>
          `).join('')}
        </div>
      </div>
      <div class="form-group" id="h-freq-wrap" style="${existing?.schedule === 'weeklyTarget' ? '' : 'display:none;'}">
        <label class="form-label" for="h-freq">Times per week (1–7)</label>
        <input class="form-control" id="h-freq" type="number" min="1" max="7" value="${existing?.weeklyTarget || 3}">
      </div>
      <div class="dialog-footer" style="padding:0;border:0;padding-top:8px;">
        <button type="button" class="btn btn-secondary" id="h-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? 'Save Habit' : 'Create Habit'}</button>
      </div>
    </form>
  `;

  openModal(existing ? 'Edit Habit' : 'New Habit', html, (body) => {
    const schedEl = body.querySelector('#h-schedule');
    const wdWrap = body.querySelector('#h-weekdays-wrap');
    const freqWrap = body.querySelector('#h-freq-wrap');
    schedEl.addEventListener('change', () => {
      wdWrap.style.display = schedEl.value === 'weekdays' ? '' : 'none';
      freqWrap.style.display = schedEl.value === 'weeklyTarget' ? '' : 'none';
    });

    body.querySelector('#h-cancel').addEventListener('click', closeModal);
    body.querySelector('#habit-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const weekdays = Array.from(body.querySelectorAll('.h-wd-cb:checked')).map((c) => Number(c.value));
      const record = {
        ...(existing || {}),
        id: existing?.id || uid('hab'),
        name: body.querySelector('#h-name').value.trim(),
        icon: body.querySelector('#h-icon').value,
        color: body.querySelector('#h-color').value,
        schedule: schedEl.value,
        weekdays: weekdays.length ? weekdays : [1, 2, 3, 4, 5],
        weeklyTarget: Number(body.querySelector('#h-freq').value) || 3,
      };
      if (!record.name) return;
      await saveRecord('habits', record);
      closeModal();
      showToast(existing ? 'Habit updated' : 'Habit created');
      const viewEl = document.getElementById('view-container');
      if (viewEl && window.location.hash.includes('habits')) renderHabits(viewEl);
    });
  });
}

export async function renderHabits(container) {
  const [habits, habitLogs] = await Promise.all([getAll('habits'), getAll('habitLogs')]);
  const todayISO = getTodayISO();
  const weekStart = getWeekStartISO(todayISO, 'monday');
  const weekDates = Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, i));

  const monthDaysCount = daysInMonth(habitState.year, habitState.month);
  const monthPrefix = `${habitState.year}-${String(habitState.month + 1).padStart(2, '0')}`;

  // Build lookup: habitId -> Set(date)
  const logsByHabit = new Map();
  for (const log of habitLogs) {
    if (!log.completed) continue;
    if (!logsByHabit.has(log.habitId)) logsByHabit.set(log.habitId, new Set());
    logsByHabit.get(log.habitId).add(log.date);
  }

  const todayDoneCount = habits.filter((h) => logsByHabit.get(h.id)?.has(todayISO)).length;
  const todayPct = habits.length ? Math.round((todayDoneCount / habits.length) * 100) : 0;

  // Monthly chart data
  const chartItems = habits.map((h) => {
    const set = logsByHabit.get(h.id) || new Set();
    let count = 0;
    for (const d of set) {
      if (d.startsWith(monthPrefix)) count++;
    }
    return {
      label: `${h.icon || '🌸'} ${h.name}`,
      value: Math.round((count / monthDaysCount) * 100),
      color: h.color || 'var(--sage-deep)',
    };
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Habit Tracker</h1>
        <p class="page-header-subtitle">Build gentle, lasting rituals one day at a time</p>
      </div>
      <div class="page-actions">
        <div class="pill-tabs">
          <button type="button" class="pill-tab ${habitState.tab === 'tracker' ? 'active' : ''}" data-hab-tab="tracker">Tracker</button>
          <button type="button" class="pill-tab ${habitState.tab === 'weekly' ? 'active' : ''}" data-hab-tab="weekly">Weekly &amp; Heatmap</button>
          <button type="button" class="pill-tab ${habitState.tab === 'analytics' ? 'active' : ''}" data-hab-tab="analytics">Analytics</button>
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="add-habit-btn">${icon('plus', 16)} New Habit</button>
      </div>
    </div>

    ${habits.length ? (habitState.tab === 'tracker' ? `
      <div class="grid-2" style="margin-bottom:20px;">
        <div class="card card-blush" style="display:flex;align-items:center;gap:22px;">
          ${renderProgressRing(todayPct, `${todayDoneCount}/${habits.length} today`, 98)}
          <div>
            <h2>Today's Rituals</h2>
            <p class="muted" style="margin-top:4px;">Tap any habit below to check it off for today (${todayISO}).</p>
          </div>
        </div>
        <div class="card">
          <div class="card-header" style="margin-bottom:10px;">
            <h3 class="card-title">${formatMonthYear(habitState.year, habitState.month)} Consistency</h3>
          </div>
          ${renderBarChart(chartItems, (v) => `${v}%`)}
        </div>
      </div>

      <!-- Weekly Overview & Streaks -->
      <div class="card" style="margin-bottom:20px;overflow-x:auto;">
        <div class="card-header">
          <h2 class="card-title">This Week &amp; Streaks</h2>
        </div>
        <table style="width:100%;border-collapse:collapse;min-width:560px;">
          <thead>
            <tr style="border-bottom:1px solid var(--border-subtle);font-size:0.8rem;color:var(--text-muted);">
              <th style="text-align:left;padding:8px;">Habit</th>
              ${weekDates.map((d) => `<th style="padding:8px;text-align:center;">${d.slice(8, 10)}</th>`).join('')}
              <th style="padding:8px;text-align:center;">Streak</th>
              <th style="padding:8px;text-align:center;">Best</th>
              <th style="padding:8px;text-align:right;">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${habits.map((h) => {
              const set = logsByHabit.get(h.id) || new Set();
              const streaks = computeStreaks(h, set, todayISO);
              return `
                <tr style="border-bottom:1px solid var(--border-subtle);">
                  <td style="padding:10px 8px;font-weight:600;">
                    <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${h.color || '#D9B5B5'};margin-right:6px;"></span>
                    ${escapeHtml(h.icon || '🌸')} ${escapeHtml(h.name)}
                  </td>
                  ${weekDates.map((d) => {
                    const done = set.has(d);
                    const scheduled = isScheduledForDate(h, d);
                    return `
                      <td style="text-align:center;padding:6px;">
                        <button type="button" data-toggle-habit="${h.id}" data-date="${d}"
                          aria-label="Toggle ${escapeHtml(h.name)} on ${d}"
                          style="width:32px;height:32px;border-radius:50%;border:2px solid ${done ? 'var(--sage-deep)' : 'var(--border-medium)'};
                          background:${done ? 'var(--sage-deep)' : scheduled ? 'transparent' : 'var(--bg-accent-soft)'};
                          color:#fff;display:inline-grid;place-items:center;">
                          ${done ? icon('check', 14) : ''}
                        </button>
                      </td>
                    `;
                  }).join('')}
                  <td style="text-align:center;font-weight:700;">${streaks.current}d</td>
                  <td style="text-align:center;" class="muted">${streaks.best}d</td>
                  <td style="text-align:right;white-space:nowrap;">
                    <button type="button" class="btn-icon btn-sm" data-edit-habit="${h.id}" aria-label="Edit habit">${icon('edit', 15)}</button>
                    <button type="button" class="btn-icon btn-sm" data-del-habit="${h.id}" aria-label="Delete habit">${icon('trash', 15)}</button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>

      <!-- Monthly Habit Calendar Grid -->
      <div class="card">
        <div class="card-header">
          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" class="btn-icon btn-sm" id="hab-prev-m" aria-label="Previous month">${icon('chevronLeft', 16)}</button>
            <h2 class="card-title">${formatMonthYear(habitState.year, habitState.month)} Grid</h2>
            <button type="button" class="btn-icon btn-sm" id="hab-next-m" aria-label="Next month">${icon('chevronRight', 16)}</button>
          </div>
        </div>
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;min-width:740px;">
            <thead>
              <tr style="font-size:0.72rem;color:var(--text-muted);">
                <th style="text-align:left;padding:6px;">Habit</th>
                ${Array.from({ length: monthDaysCount }, (_, i) => `<th style="padding:3px;text-align:center;">${i + 1}</th>`).join('')}
              </tr>
            </thead>
            <tbody>
              ${habits.map((h) => {
                const set = logsByHabit.get(h.id) || new Set();
                return `
                  <tr style="border-top:1px solid var(--border-subtle);">
                    <td style="padding:8px 6px;font-size:0.84rem;font-weight:600;white-space:nowrap;">${escapeHtml(h.icon || '🌸')} ${escapeHtml(h.name)}</td>
                    ${Array.from({ length: monthDaysCount }, (_, i) => {
                      const dISO = `${monthPrefix}-${String(i + 1).padStart(2, '0')}`;
                      const done = set.has(dISO);
                      return `
                        <td style="text-align:center;padding:2px;">
                          <button type="button" data-toggle-habit="${h.id}" data-date="${dISO}"
                            title="${dISO}"
                            style="width:20px;height:20px;border-radius:50%;border:1.5px solid ${done ? 'var(--sage-deep)' : 'var(--border-medium)'};
                            background:${done ? (h.color || 'var(--sage-deep)') : 'transparent'};"></button>
                        </td>
                      `;
                    }).join('')}
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    ` : habitState.tab === 'weekly' ? (() => {
      // Weekly Overview & 15-Week Consistency Heatmap
      let weekPoss = 0, weekDone = 0;
      const rowsHtml = habits.map((h) => {
        const set = logsByHabit.get(h.id) || new Set();
        let rSched = 0, rDone = 0;
        const cells = weekDates.map((d) => {
          const sched = isScheduledForDate(h, d);
          const done = sched && set.has(d);
          if (sched) { rSched++; weekPoss++; }
          if (done) { rDone++; weekDone++; }
          return `<td style="text-align:center;padding:6px;">
            ${sched ? `<button type="button" data-toggle-habit="${h.id}" data-date="${d}"
              style="width:28px;height:28px;border-radius:50%;border:1.5px solid ${done ? 'var(--sage-deep)' : 'var(--border-medium)'};
              background:${done ? 'var(--sage-deep)' : 'transparent'};color:#fff;display:inline-grid;place-items:center;">
              ${done ? icon('check', 13) : ''}</button>` : '<span class="muted">—</span>'}
          </td>`;
        }).join('');
        const pct = rSched ? Math.round((rDone / rSched) * 100) : 0;
        return `<tr style="border-bottom:1px solid var(--border-subtle);">
          <td style="padding:8px;font-weight:600;">${escapeHtml(h.icon || '🌸')} ${escapeHtml(h.name)}</td>
          ${cells}
          <td style="text-align:right;padding:8px;" class="muted">${pct}%</td>
        </tr>`;
      }).join('');
      const wRate = weekPoss ? Math.round((weekDone / weekPoss) * 100) : 0;

      // 15-Week Heatmap
      const startHeat = addDaysISO(todayISO, -(15 * 7 - 1));
      let heatHtml = '';
      for (let w = 0; w < 15; w++) {
        heatHtml += '<div class="heatmap-col">';
        for (let d = 0; d < 7; d++) {
          const k = addDaysISO(startHeat, w * 7 + d);
          const sched = habits.filter((h) => isScheduledForDate(h, k));
          const done = sched.filter((h) => logsByHabit.get(h.id)?.has(k)).length;
          const pct = sched.length ? Math.round((done / sched.length) * 100) : 0;
          const cls = pct >= 85 ? 'heat-3' : pct >= 45 ? 'heat-2' : pct > 0 ? 'heat-1' : '';
          heatHtml += `<div class="heat-cell ${cls}" title="${k}: ${pct}% completed"></div>`;
        }
        heatHtml += '</div>';
      }

      return `
        <div class="card" style="margin-bottom:20px;overflow-x:auto;">
          <div class="card-header">
            <div>
              <h2 class="card-title">Weekly Overview &amp; Consistency</h2>
              <p class="muted">Current 7-day habit breakdown</p>
            </div>
            <span class="badge badge-sage">${wRate}% weekly rate</span>
          </div>
          <table style="width:100%;border-collapse:collapse;min-width:520px;">
            <thead>
              <tr style="border-bottom:1px solid var(--border-subtle);font-size:0.8rem;color:var(--text-muted);">
                <th style="text-align:left;padding:8px;">Habit</th>
                ${weekDates.map((d) => `<th style="padding:8px;text-align:center;">${d.slice(8, 10)}</th>`).join('')}
                <th style="text-align:right;padding:8px;">Rate</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Consistency Heatmap</h2>
              <p class="muted">Last 15 weeks of daily habit completion</p>
            </div>
            <div style="display:flex;align-items:center;gap:5px;font-size:0.75rem;" class="muted">
              <span>0%</span>
              <span class="heat-cell" style="width:12px;height:12px;"></span>
              <span class="heat-cell heat-1" style="width:12px;height:12px;"></span>
              <span class="heat-cell heat-2" style="width:12px;height:12px;"></span>
              <span class="heat-cell heat-3" style="width:12px;height:12px;"></span>
              <span>100%</span>
            </div>
          </div>
          <div class="heatmap-grid">${heatHtml}</div>
        </div>
      `;
    })() : (() => {
      // 4-Period Habit Analytics (Weekly, Monthly, Quarterly, Yearly)
      const period = habitState.analyticsPeriod || 'weekly';
      const refYear = habitState.year || 2027;
      const refMonth = habitState.month ?? 0;
      const refQ = Math.floor(refMonth / 3);

      const dayStats = (iso) => {
        const sched = habits.filter((h) => isScheduledForDate(h, iso));
        const done = sched.filter((h) => logsByHabit.get(h.id)?.has(iso)).length;
        const missed = Math.max(0, sched.length - done);
        const pct = sched.length ? Math.round((done / sched.length) * 100) : 0;
        return { sched: sched.length, done, missed, pct };
      };

      const summarizeDates = (dates) => {
        let totalSched = 0, totalDone = 0, activeDays = 0, bestDay = null;
        dates.forEach((iso) => {
          const s = dayStats(iso);
          totalSched += s.sched;
          totalDone += s.done;
          if (s.done > 0) {
            activeDays++;
            if (!bestDay || s.pct > bestDay.pct) bestDay = { iso, pct: s.pct };
          }
        });
        const pct = totalSched ? Math.round((totalDone / totalSched) * 100) : 0;
        return { totalSched, totalDone, totalMissed: Math.max(0, totalSched - totalDone), activeDays, pct, bestDay };
      };

      let periodLabel = '';
      let curDates = [];
      let prevDates = [];
      let chartBars = [];

      if (period === 'weekly') {
        curDates = weekDates;
        prevDates = Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, i - 7));
        periodLabel = `${formatDateShort(curDates[0])} – ${formatDateShort(curDates[6])}`;
        chartBars = curDates.map((iso) => {
          const s = dayStats(iso);
          return { label: iso.slice(8, 10), value: s.pct, hasData: s.done > 0, title: `${iso}: ${s.done}/${s.sched} (${s.pct}%)` };
        });
      } else if (period === 'monthly') {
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
          const s = dayStats(iso);
          return { label: iso.slice(8, 10), value: s.pct, hasData: s.done > 0, title: `${iso}: ${s.done}/${s.sched} (${s.pct}%)` };
        });
      } else if (period === 'quarterly') {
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
          return { label: MONTHS_SHORT[m], value: s.pct, hasData: s.activeDays > 0, title: `${MONTHS_SHORT[m]}: ${s.pct}%` };
        });
      } else {
        for (let m = 0; m < 12; m++) {
          const dc = daysInMonth(refYear, m);
          for (let d = 1; d <= dc; d++) curDates.push(`${refYear}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
        }
        periodLabel = `Year ${refYear}`;
        chartBars = Array.from({ length: 12 }, (_, m) => {
          const dc = daysInMonth(refYear, m);
          const mDates = Array.from({ length: dc }, (_, i) => `${refYear}-${String(m + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`);
          const s = summarizeDates(mDates);
          return { label: MONTHS_SHORT[m], value: s.pct, hasData: s.activeDays > 0, title: `${MONTHS_SHORT[m]}: ${s.pct}%` };
        });
      }

      const cur = summarizeDates(curDates);
      const prev = summarizeDates(prevDates);
      const hasPrevData = prev.activeDays > 0;
      const deltaText = hasPrevData
        ? `${cur.pct - prev.pct >= 0 ? '+' : ''}${cur.pct - prev.pct}% vs prior`
        : 'No prior period data';

      const habitStats = habits.map((h) => {
        let sched = 0, done = 0;
        const set = logsByHabit.get(h.id) || new Set();
        curDates.forEach((k) => {
          if (isScheduledForDate(h, k)) {
            sched++;
            if (set.has(k)) done++;
          }
        });
        return { h, rate: sched ? Math.round((done / sched) * 100) : 0, done, sched };
      }).sort((a, b) => b.rate - a.rate);

      const renderPerfList = (items) => items.map((x) => `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
          <span style="font-size:0.88rem;min-inline-size:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(x.h.icon || '🌸')} ${escapeHtml(x.h.name)}</span>
          <div style="display:flex;align-items:center;gap:8px;flex-shrink:0;">
            <div class="progress-bar-track" style="width:84px;"><div class="progress-bar-fill" style="width:${x.rate}%;background:${x.h.color || 'var(--sage-deep)'};"></div></div>
            <span class="muted" style="font-size:0.78rem;width:36px;text-align:right;">${x.rate}%</span>
          </div>
        </div>
      `).join('');

      const milestones = [3, 7, 14, 30, 60, 90];
      return `
        <div class="card card-blush" style="margin-bottom:24px;">
          <div class="card-header" style="margin-bottom:12px;flex-wrap:wrap;">
            <div>
              <h2 class="card-title">Habit Analytics</h2>
              <p class="muted" style="margin-top:2px;">${escapeHtml(periodLabel)} • ${cur.activeDays} active day(s)</p>
            </div>
            <div class="pill-tabs" role="tablist" aria-label="Habit analytics period">
              ${['weekly', 'monthly', 'quarterly', 'yearly'].map((p) => `
                <button type="button" class="pill-tab ${period === p ? 'active' : ''}" data-hab-period="${p}">
                  ${p.charAt(0).toUpperCase() + p.slice(1)}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="grid-3">
            <div class="card card-elevated" style="padding:16px;">
              <div class="muted" style="font-size:0.8rem;">Completion Rate</div>
              <div style="font-family:var(--font-serif);font-size:1.85rem;font-weight:700;">${cur.pct}%</div>
              <div class="muted" style="font-size:0.75rem;">${deltaText}</div>
            </div>
            <div class="card card-elevated" style="padding:16px;">
              <div class="muted" style="font-size:0.8rem;">Completed vs Missed</div>
              <div style="font-family:var(--font-serif);font-size:1.85rem;font-weight:700;">${cur.totalDone} <span class="muted" style="font-size:0.9rem;">/ ${cur.totalMissed} missed</span></div>
              <div class="muted" style="font-size:0.75rem;">${cur.totalSched} scheduled</div>
            </div>
            <div class="card card-elevated" style="padding:16px;">
              <div class="muted" style="font-size:0.8rem;">${period === 'weekly' ? 'Best Day' : 'Today Progress'}</div>
              <div style="font-family:var(--font-serif);font-size:1.55rem;font-weight:700;">
                ${period === 'weekly' ? (cur.bestDay ? `${formatDateShort(cur.bestDay.iso)}` : '—') : `${todayPct}%`}
              </div>
              <div class="muted" style="font-size:0.75rem;">
                ${period === 'weekly' ? (cur.bestDay ? `${cur.bestDay.pct}% completed` : 'No logs yet') : `${todayDoneCount}/${habits.length} done today`}
              </div>
            </div>
          </div>
        </div>

        <div class="card" style="margin-bottom:24px;">
          <div class="card-header">
            <div>
              <h3 class="card-title">${period.charAt(0).toUpperCase() + period.slice(1)} Completion Trend</h3>
              <p class="muted">Dashed line marks 80% consistency target</p>
            </div>
          </div>
          <div class="bar-chart">
            <div class="bar-goal-line" style="bottom:${24 + 0.8 * 128}px;"></div>
            ${chartBars.map((b) => `
              <div class="bar-col" title="${escapeHtml(b.title)}">
                <div class="bar-fill ${b.value >= 80 ? 'met' : ''}" style="height:${b.hasData ? Math.max(6, b.value) : 2}%;opacity:${b.hasData ? 1 : 0.25};"></div>
                <span class="bar-lbl">${escapeHtml(b.label)}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <div class="grid-2" style="margin-bottom:24px;">
          <div class="card">
            <h3 class="card-title" style="margin-bottom:12px;">Best Performing</h3>
            <div style="display:flex;flex-direction:column;gap:10px;">${renderPerfList(habitStats.slice(0, 5))}</div>
          </div>
          <div class="card">
            <h3 class="card-title" style="margin-bottom:12px;">Needs Improvement</h3>
            <div style="display:flex;flex-direction:column;gap:10px;">${renderPerfList([...habitStats].reverse().slice(0, 5))}</div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">Streaks &amp; Milestones</h2>
              <p class="muted">3 · 7 · 14 · 30 · 60 · 90 day medals</p>
            </div>
          </div>
          <div class="grid-auto">
            ${habits.map((h) => {
              const set = logsByHabit.get(h.id) || new Set();
              const st = computeStreaks(h, set, todayISO);
              return `
                <div class="card card-elevated" style="padding:14px;">
                  <div class="muted" style="font-size:0.84rem;">${escapeHtml(h.icon || '🌸')} ${escapeHtml(h.name)}</div>
                  <div style="font-family:var(--font-serif);font-size:1.5rem;font-weight:700;margin:4px 0;">${st.current} <span class="muted" style="font-size:0.8rem;font-family:var(--font-sans);">days</span></div>
                  <div class="medal-track">
                    ${milestones.map((m) => `<span class="medal-dot ${st.best >= m ? 'reached' : ''}">${m}</span>`).join('')}
                  </div>
                  <div class="muted" style="font-size:0.76rem;">Best streak: ${st.best}d</div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    })()) : `
      <div class="card empty-state">
        <img src="./assets/illustrations/empty-bloom.svg" alt="" class="empty-state-art">
        <h2>Start your first 2027 habit</h2>
        <p class="muted">Track water, reading, skincare, meditation, or any daily ritual.</p>
        <button type="button" class="btn btn-primary" id="empty-add-habit">${icon('plus', 16)} Create Habit</button>
      </div>
    `}
  `;

  container.querySelectorAll('[data-hab-tab]').forEach((b) => {
    b.addEventListener('click', () => { habitState.tab = b.dataset.habTab; renderHabits(container); });
  });
  container.querySelectorAll('[data-hab-period]').forEach((b) => {
    b.addEventListener('click', () => { habitState.analyticsPeriod = b.dataset.habPeriod; renderHabits(container); });
  });

  container.querySelector('#add-habit-btn')?.addEventListener('click', () => openHabitModal());
  container.querySelector('#empty-add-habit')?.addEventListener('click', () => openHabitModal());

  container.querySelector('#hab-prev-m')?.addEventListener('click', () => {
    if (habitState.month === 0) { habitState.month = 11; habitState.year--; } else habitState.month--;
    renderHabits(container);
  });
  container.querySelector('#hab-next-m')?.addEventListener('click', () => {
    if (habitState.month === 11) { habitState.month = 0; habitState.year++; } else habitState.month++;
    renderHabits(container);
  });

  container.querySelectorAll('[data-toggle-habit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const habitId = btn.dataset.toggleHabit;
      const date = btn.dataset.date;
      const existing = habitLogs.find((l) => l.habitId === habitId && l.date === date);
      await saveRecord('habitLogs', {
        ...(existing || {}),
        id: existing?.id || `${habitId}_${date}`,
        habitId,
        date,
        completed: !(existing?.completed),
      });
      renderHabits(container);
    });
  });

  container.querySelectorAll('[data-edit-habit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const h = habits.find((x) => x.id === btn.dataset.editHabit);
      if (h) openHabitModal(h);
    });
  });

  container.querySelectorAll('[data-del-habit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const h = habits.find((x) => x.id === btn.dataset.delHabit);
      if (!h) return;
      const ok = await confirmAction(`Delete habit "${h.name}"?`, 'Delete Habit');
      if (ok) {
        await deleteRecord('habits', h.id);
        showToast('Habit deleted');
        renderHabits(container);
      }
    });
  });
}
