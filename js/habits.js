/* ==========================================================================
   Vaishali's 2027 Planner — Habit Tracker Module
   ========================================================================== */

import { getAll, saveRecord, deleteRecord } from './storage.js';
import {
  escapeHtml, getTodayISO, addDaysISO, getWeekStartISO,
  daysInMonth, formatMonthYear, parseISODate, openModal, closeModal, confirmAction, showToast, uid
} from './utils.js';
import { icon } from './icons.js';
import { renderProgressRing, renderBarChart } from './charts.js';

const HABIT_COLORS = ['#D9B5B5', '#B8C7AC', '#F6D5C6', '#94B2C7', '#E0A97B', '#C99696'];
const HABIT_ICONS = ['🌸', '💧', '📖', '🧘‍♀️', '🌿', '✍️', '🚶‍♀️', '🍵', '✨', '💤'];

let habitState = {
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
            ${HABIT_COLORS.map((c, idx) => `<option value="${c}" ${existing?.color === c ? 'selected' : ''}>Palette ${idx + 1} (${c})</option>`).join('')}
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
        <button type="button" class="btn btn-primary" id="add-habit-btn">${icon('plus', 16)} New Habit</button>
      </div>
    </div>

    ${habits.length ? `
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
    ` : `
      <div class="card empty-state">
        <img src="./assets/illustrations/empty-bloom.svg" alt="" class="empty-state-art">
        <h2>Start your first 2027 habit</h2>
        <p class="muted">Track water, reading, skincare, meditation, or any daily ritual.</p>
        <button type="button" class="btn btn-primary" id="empty-add-habit">${icon('plus', 16)} Create Habit</button>
      </div>
    `}
  `;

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
