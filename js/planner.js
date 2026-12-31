/* ==========================================================================
   Vaishali's 2027 Planner — Daily & Weekly Planner Module
   ========================================================================== */

import { getAll, getById, saveRecord, getSettings } from './storage.js';
import {
  escapeHtml, getTodayISO, addDaysISO, getWeekStartISO,
  formatDateLong, formatDateShort, showToast, uid
} from './utils.js';
import { icon } from './icons.js';

let plannerState = {
  tab: 'daily', // 'daily' | 'weekly'
  date: null,
};

export async function renderPlanner(container) {
  const settings = await getSettings();
  const todayISO = getTodayISO();
  if (!plannerState.date) {
    plannerState.date = todayISO.startsWith('2027-') ? todayISO : '2027-01-01';
  }

  const allTasks = await getAll('tasks');

  if (plannerState.tab === 'daily') {
    const plan = (await getById('dailyPlans', plannerState.date)) || {
      id: plannerState.date,
      priorities: ['', '', ''],
      timeBlocks: [],
      notes: '',
      highlights: '',
      reflection: '',
    };
    const dayTasks = allTasks.filter((t) => t.dueDate === plannerState.date);

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1>Daily &amp; Weekly Planner</h1>
          <p class="page-header-subtitle">Mindful structure for your days and weeks</p>
        </div>
        <div class="pill-tabs">
          <button type="button" class="pill-tab active" data-plan-tab="daily">Daily Planner</button>
          <button type="button" class="pill-tab" data-plan-tab="weekly">Weekly Planner</button>
        </div>
      </div>

      <div class="card card-blush" style="margin-bottom:20px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" class="btn-icon" id="dp-prev" aria-label="Previous day">${icon('chevronLeft', 18)}</button>
          <h2 style="font-size:1.35rem;">${formatDateLong(plannerState.date)}</h2>
          <button type="button" class="btn-icon" id="dp-next" aria-label="Next day">${icon('chevronRight', 18)}</button>
        </div>
        <input type="date" class="form-control" id="dp-date-picker" value="${plannerState.date}" style="max-width:180px;">
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${icon('star', 18)} Top 3 Daily Priorities</h3>
          </div>
          <div class="form-grid" style="gap:10px;">
            ${[0, 1, 2].map((idx) => `
              <input type="text" class="form-control dp-priority" data-idx="${idx}"
                value="${escapeHtml(plan.priorities?.[idx] || '')}" placeholder="Priority ${idx + 1}...">
            `).join('')}
          </div>

          <h3 class="card-title" style="margin:20px 0 10px;">${icon('checkSquare', 18)} Today's Tasks</h3>
          ${dayTasks.length ? dayTasks.map((t) => `
            <div class="item-row ${t.completed ? 'is-done' : ''}" style="margin-bottom:6px;padding:8px 12px;">
              <button type="button" class="check-circle ${t.completed ? 'checked' : ''}" data-dp-toggle-task="${t.id}" aria-label="Toggle task">
                ${t.completed ? icon('check', 14) : ''}
              </button>
              <span class="item-title" style="flex:1;">${escapeHtml(t.title)}</span>
            </div>
          `).join('') : '<p class="muted">No tasks scheduled for this date. Add them in Tasks.</p>'}
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">${icon('clock', 18)} Time-Blocked Schedule</h3>
          </div>
          <form id="tb-add-form" style="display:flex;gap:8px;margin-bottom:12px;">
            <input type="time" class="form-control" id="tb-time" value="09:00" style="max-width:120px;" required>
            <input type="text" class="form-control" id="tb-label" placeholder="Focus block or meeting..." required>
            <button type="submit" class="btn btn-primary btn-sm">Add</button>
          </form>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${(plan.timeBlocks || []).length ? plan.timeBlocks.map((b) => `
              <div class="item-row ${b.done ? 'is-done' : ''}" style="padding:8px 12px;align-items:center;">
                <button type="button" class="check-circle ${b.done ? 'checked' : ''}" data-tb-toggle="${b.id}" aria-label="Complete block">
                  ${b.done ? icon('check', 14) : ''}
                </button>
                <strong style="min-width:56px;font-size:0.85rem;">${escapeHtml(b.time)}</strong>
                <span class="item-title" style="flex:1;">${escapeHtml(b.label)}</span>
                <button type="button" class="btn-icon btn-sm" data-tb-del="${b.id}" aria-label="Delete block">${icon('trash', 14)}</button>
              </div>
            `).join('') : '<p class="muted">Add time blocks to structure your day gently.</p>'}
          </div>
        </div>
      </div>

      <div class="grid-3" style="margin-top:20px;">
        <div class="card">
          <label class="form-label" for="dp-notes">Daily Notes</label>
          <textarea class="form-control" id="dp-notes" rows="4" placeholder="Jot down reminders or ideas...">${escapeHtml(plan.notes || '')}</textarea>
        </div>
        <div class="card">
          <label class="form-label" for="dp-highlights">Daily Highlights</label>
          <textarea class="form-control" id="dp-highlights" rows="4" placeholder="Moments that made today special...">${escapeHtml(plan.highlights || '')}</textarea>
        </div>
        <div class="card">
          <label class="form-label" for="dp-reflection">Evening Reflection</label>
          <textarea class="form-control" id="dp-reflection" rows="4" placeholder="What went well? What am I grateful for?">${escapeHtml(plan.reflection || '')}</textarea>
        </div>
      </div>
      <div style="margin-top:16px;display:flex;justify-content:flex-end;">
        <button type="button" class="btn btn-primary" id="dp-save-btn">Save Daily Plan</button>
      </div>
    `;

    // Wire events
    container.querySelectorAll('[data-plan-tab]').forEach((b) => {
      b.addEventListener('click', () => { plannerState.tab = b.dataset.planTab; renderPlanner(container); });
    });
    container.querySelector('#dp-prev').addEventListener('click', () => {
      plannerState.date = addDaysISO(plannerState.date, -1); renderPlanner(container);
    });
    container.querySelector('#dp-next').addEventListener('click', () => {
      plannerState.date = addDaysISO(plannerState.date, 1); renderPlanner(container);
    });
    container.querySelector('#dp-date-picker').addEventListener('change', (e) => {
      if (e.target.value) { plannerState.date = e.target.value; renderPlanner(container); }
    });

    const collectAndSaveDaily = async (quiet = false) => {
      const priorities = Array.from(container.querySelectorAll('.dp-priority')).map((el) => el.value.trim());
      const updated = {
        ...plan,
        id: plannerState.date,
        priorities,
        notes: container.querySelector('#dp-notes').value,
        highlights: container.querySelector('#dp-highlights').value,
        reflection: container.querySelector('#dp-reflection').value,
      };
      await saveRecord('dailyPlans', updated);
      if (!quiet) showToast('Daily plan saved');
    };

    container.querySelector('#dp-save-btn').addEventListener('click', () => collectAndSaveDaily(false));

    container.querySelector('#tb-add-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const time = container.querySelector('#tb-time').value;
      const label = container.querySelector('#tb-label').value.trim();
      if (!label) return;
      plan.timeBlocks = [...(plan.timeBlocks || []), { id: uid('tb'), time, label, done: false }]
        .sort((a, b) => a.time.localeCompare(b.time));
      await collectAndSaveDaily(true);
      showToast('Time block added');
      renderPlanner(container);
    });

    container.querySelectorAll('[data-tb-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        plan.timeBlocks = (plan.timeBlocks || []).map((b) => b.id === btn.dataset.tbToggle ? { ...b, done: !b.done } : b);
        await collectAndSaveDaily(true);
        renderPlanner(container);
      });
    });

    container.querySelectorAll('[data-tb-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        plan.timeBlocks = (plan.timeBlocks || []).filter((b) => b.id !== btn.dataset.tbDel);
        await collectAndSaveDaily(true);
        renderPlanner(container);
      });
    });

    container.querySelectorAll('[data-dp-toggle-task]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const task = allTasks.find((t) => t.id === btn.dataset.dpToggleTask);
        if (task) {
          await saveRecord('tasks', { ...task, completed: !task.completed });
          renderPlanner(container);
        }
      });
    });
  } else {
    // Weekly Planner
    const weekStart = getWeekStartISO(plannerState.date, settings.weekStart);
    const weekEnd = addDaysISO(weekStart, 6);
    const plan = (await getById('weeklyPlans', weekStart)) || {
      id: weekStart,
      priorities: ['', '', ''],
      goals: '',
      reflection: '',
      dayNotes: {},
    };

    const days = [];
    for (let i = 0; i < 7; i++) {
      const iso = addDaysISO(weekStart, i);
      const dayTasks = allTasks.filter((t) => t.dueDate === iso);
      days.push({ iso, dayTasks });
    }

    container.innerHTML = `
      <div class="page-header">
        <div>
          <h1>Daily &amp; Weekly Planner</h1>
          <p class="page-header-subtitle">Week of ${formatDateShort(weekStart)} – ${formatDateShort(weekEnd)}</p>
        </div>
        <div class="pill-tabs">
          <button type="button" class="pill-tab" data-plan-tab="daily">Daily Planner</button>
          <button type="button" class="pill-tab active" data-plan-tab="weekly">Weekly Planner</button>
        </div>
      </div>

      <div class="card card-peach" style="margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <button type="button" class="btn-icon" id="wp-prev" aria-label="Previous week">${icon('chevronLeft', 18)}</button>
        <h2>${formatDateShort(weekStart)} – ${formatDateShort(weekEnd)}</h2>
        <button type="button" class="btn-icon" id="wp-next" aria-label="Next week">${icon('chevronRight', 18)}</button>
      </div>

      <div class="grid-3" style="margin-bottom:20px;">
        <div class="card">
          <h3 class="card-title" style="margin-bottom:10px;">Weekly Priorities</h3>
          <div class="form-grid" style="gap:8px;">
            ${[0, 1, 2].map((idx) => `
              <input type="text" class="form-control wp-priority" data-idx="${idx}"
                value="${escapeHtml(plan.priorities?.[idx] || '')}" placeholder="Weekly priority ${idx + 1}...">
            `).join('')}
          </div>
        </div>
        <div class="card">
          <label class="form-label" for="wp-goals">Weekly Goals</label>
          <textarea class="form-control" id="wp-goals" rows="5" placeholder="What do I want to accomplish this week?">${escapeHtml(plan.goals || '')}</textarea>
        </div>
        <div class="card">
          <label class="form-label" for="wp-reflection">Weekly Reflection</label>
          <textarea class="form-control" id="wp-reflection" rows="5" placeholder="Wins, lessons &amp; gratitude from this week...">${escapeHtml(plan.reflection || '')}</textarea>
        </div>
      </div>

      <div class="grid-auto">
        ${days.map((d) => `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <strong>${formatDateShort(d.iso)}</strong>
              <button type="button" class="btn btn-soft btn-sm" data-open-daily="${d.iso}">Open Day</button>
            </div>
            <textarea class="form-control wp-day-note" data-day="${d.iso}" rows="3" placeholder="Focus for ${formatDateShort(d.iso)}...">${escapeHtml(plan.dayNotes?.[d.iso] || '')}</textarea>
            <div style="margin-top:8px;">
              ${d.dayTasks.length ? d.dayTasks.map((t) => `
                <div style="font-size:0.82rem;${t.completed ? 'text-decoration:line-through;opacity:0.65;' : ''}">• ${escapeHtml(t.title)}</div>
              `).join('') : '<span class="muted" style="font-size:0.78rem;">No tasks due</span>'}
            </div>
          </div>
        `).join('')}
      </div>

      <div style="margin-top:16px;display:flex;justify-content:flex-end;">
        <button type="button" class="btn btn-primary" id="wp-save-btn">Save Weekly Plan</button>
      </div>
    `;

    container.querySelectorAll('[data-plan-tab]').forEach((b) => {
      b.addEventListener('click', () => { plannerState.tab = b.dataset.planTab; renderPlanner(container); });
    });
    container.querySelector('#wp-prev').addEventListener('click', () => {
      plannerState.date = addDaysISO(plannerState.date, -7); renderPlanner(container);
    });
    container.querySelector('#wp-next').addEventListener('click', () => {
      plannerState.date = addDaysISO(plannerState.date, 7); renderPlanner(container);
    });
    container.querySelectorAll('[data-open-daily]').forEach((b) => {
      b.addEventListener('click', () => {
        plannerState.date = b.dataset.openDaily;
        plannerState.tab = 'daily';
        renderPlanner(container);
      });
    });
    container.querySelector('#wp-save-btn').addEventListener('click', async () => {
      const priorities = Array.from(container.querySelectorAll('.wp-priority')).map((el) => el.value.trim());
      const dayNotes = {};
      container.querySelectorAll('.wp-day-note').forEach((el) => {
        dayNotes[el.dataset.day] = el.value;
      });
      await saveRecord('weeklyPlans', {
        ...plan,
        id: weekStart,
        priorities,
        goals: container.querySelector('#wp-goals').value,
        reflection: container.querySelector('#wp-reflection').value,
        dayNotes,
      });
      showToast('Weekly plan saved');
    });
  }
}
