/* ==========================================================================
   2027 Planner — Home Dashboard (Dynamic, Asymmetric Bento Workspace)
   ========================================================================== */

import { getAll, getById, getSettings, saveRecord } from './storage.js';
import {
  escapeHtml, getTodayISO, addDaysISO, formatDateLong, formatDateShort,
  formatMonthYear, daysInMonth, parseISODate, formatCurrency, toMinorUnits, openModal
} from './utils.js';
import { icon } from './icons.js';
import { renderProgressRing, renderWaterGlassSVG, renderOpenBookSVG } from './charts.js';
import { navigate } from './router.js';
import { expandAllDatedItemsForRange, openEventModal, selectCalendarDate } from './calendar.js';
import { openTaskModal } from './tasks.js';
import { renderVisionBoardCanvasHtml, wireDraggableVisionBoard, openVisionUploadModal } from './goals.js';

const QUOTES = [
  '“Bloom gently, at your own pace. Every petal opens in its own season.”',
  '“Small, loving steps taken daily create a year you will treasure.”',
  '“Give yourself the same grace, warmth, and patience you give to others.”',
  '“Joy lives in ordinary mornings, quiet tea, and promises kept to yourself.”',
  '“2027 is your canvas — fill it with calm, courage, and wonder.”',
  '“Progress is not a race; it is a garden tended with kindness.”',
];

let animateWaterNext = false;
let animateBookNext = false;
let hideDoneChecklist = false;
let miniCalYear = null;
let miniCalMonth = null;

function getTimeGreeting(name) {
  const hr = new Date().getHours();
  const base = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  return `${base}, ${name || 'Friend'}!`;
}

export async function renderDashboard(container) {
  const settings = await getSettings();
  const todayISO = getTodayISO();
  const defaultYear = Number(todayISO.slice(0, 4));
  const defaultMonth = Number(todayISO.slice(5, 7)) - 1;
  if (miniCalYear === null) miniCalYear = defaultYear;
  if (miniCalMonth === null) miniCalMonth = defaultMonth;

  const [tasks, events, habits, habitLogs, goals, transactions, journalEntries, selfCareToday, visionImages, dailyPlan] = await Promise.all([
    getAll('tasks'),
    getAll('events'),
    getAll('habits'),
    getAll('habitLogs'),
    getAll('goals'),
    getAll('transactions'),
    getAll('journalEntries'),
    getById('selfCareLogs', todayISO),
    getAll('visionBoardImages'),
    getById('dailyPlans', todayISO),
  ]);

  const waterTarget = Number(settings.waterTarget) || 8;
  const waterCount = selfCareToday?.waterCount || 0;
  const waterPct = Math.min(100, Math.round((waterCount / waterTarget) * 100));
  const readingBook = selfCareToday?.readingBook || '';
  const readingMinutes = selfCareToday?.readingMinutes || 0;
  const isPouring = animateWaterNext;
  const isTurning = animateBookNext;
  animateWaterNext = false;
  animateBookNext = false;

  const dayNum = Math.floor((parseISODate(todayISO) - parseISODate(`${defaultYear}-01-01`)) / 86400000);
  const quote = QUOTES[Math.abs(dayNum) % QUOTES.length];
  const quarter = Math.ceil((defaultMonth + 1) / 3);

  // Today's priorities, tasks, & journal status
  const priorities = (dailyPlan?.priorities || []).filter((p) => p && p.trim());
  const todayTasks = tasks.filter((t) => t.dueDate === todayISO || (!t.dueDate && !t.completed)).slice(0, 6);
  const upcomingEvents = expandAllDatedItemsForRange(events, tasks, goals, [], todayISO, addDaysISO(todayISO, 14)).slice(0, 5);
  const hasJournalToday = journalEntries.some((j) => j.date === todayISO);

  // Habit progress today
  const todayLogs = new Set(habitLogs.filter((l) => l.date === todayISO && l.completed).map((l) => l.habitId));
  const habitPct = habits.length ? Math.round((todayLogs.size / habits.length) * 100) : 0;

  // Goal progress
  const activeGoals = goals.filter((g) => !g.completed);
  const avgGoalPct = goals.length
    ? Math.round(goals.reduce((acc, g) => acc + (Number(g.progress) || 0), 0) / goals.length)
    : 0;

  // Monthly spending summary
  const currentMonthPrefix = todayISO.slice(0, 7);
  const monthTx = transactions.filter((t) => (t.date || '').startsWith(currentMonthPrefix));
  const monthIncomeMinor = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + toMinorUnits(t.amount), 0);
  const monthExpenseMinor = monthTx.filter((t) => t.type === 'expense').reduce((s, t) => s + toMinorUnits(t.amount), 0);

  // Little Wins & Memories
  const completedTasksCount = tasks.filter((t) => t.completed).length;
  const completedGoals = goals.filter((g) => g.completed);
  const totalHabitCheckins = habitLogs.filter((l) => l.completed).length;
  const favMemories = journalEntries.filter((j) => j.isFavourite).slice(0, 3);

  // Interactive Mini Calendar Preview with event indicators
  const totalDays = daysInMonth(miniCalYear, miniCalMonth);
  const monthStartISO = `${miniCalYear}-${String(miniCalMonth + 1).padStart(2, '0')}-01`;
  const monthEndISO = `${miniCalYear}-${String(miniCalMonth + 1).padStart(2, '0')}-${String(totalDays).padStart(2, '0')}`;
  const monthDatedItems = expandAllDatedItemsForRange(events, tasks, goals, [], monthStartISO, monthEndISO);
  const datedSet = new Set(monthDatedItems.map((i) => i.occurrenceDate));

  const firstDow = parseISODate(monthStartISO).getUTCDay();
  const offset = settings.weekStart === 'sunday' ? firstDow : (firstDow + 6) % 7;
  let miniCells = '';
  for (let i = 0; i < offset; i++) miniCells += '<span></span>';
  for (let d = 1; d <= totalDays; d++) {
    const iso = `${miniCalYear}-${String(miniCalMonth + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const isTod = iso === todayISO;
    const hasDot = datedSet.has(iso);
    miniCells += `
      <button type="button" class="mini-cal-btn" data-mini-cal-date="${iso}"
        style="background:${isTod ? 'var(--dusty-rose-deep)' : 'transparent'};
        color:${isTod ? '#fff' : 'var(--text-primary)'};font-weight:${isTod || hasDot ? '700' : '400'};">
        ${d}
        ${hasDot ? `<span style="display:block;width:4px;height:4px;border-radius:50%;margin:1px auto 0;background:${isTod ? '#fff' : 'var(--dusty-rose-deep)'};"></span>` : ''}
      </button>
    `;
  }

  // Unified Today's Checklist
  const scChecklist = Array.isArray(selfCareToday?.checklist) ? selfCareToday.checklist : [];
  const checklistItems = [
    ...habits.map((h) => ({ kind: 'habit', id: h.id, label: `${h.icon || '🌸'} ${h.name}`, done: todayLogs.has(h.id) })),
    ...scChecklist.map((c, idx) => ({ kind: 'sc', id: String(idx), label: c.label, done: Boolean(c.done) })),
  ];
  const checklistDoneCount = checklistItems.filter((x) => x.done).length;
  const visibleChecklist = hideDoneChecklist ? checklistItems.filter((x) => !x.done) : checklistItems;

  container.innerHTML = `
    <section class="hero-card" aria-label="Welcome Banner">
      <div class="hero-bg-art" aria-hidden="true"></div>
      <div class="hero-content">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:6px;">
          <span class="hero-date" style="margin:0;">${formatDateLong(todayISO)}</span>
          <span class="badge badge-sage">${defaultYear} · Q${quarter}</span>
          <span class="badge ${hasJournalToday ? 'badge-sage' : 'badge-peach'}">
            ${hasJournalToday ? 'Journaled Today ✓' : 'Journal Open'}
          </span>
        </div>
        <h1 class="hero-greeting">${escapeHtml(getTimeGreeting(settings.displayName))}</h1>
        <p style="margin-top:6px;font-size:1.02rem;">Your calm personal workspace for 2027. <span class="script-accent">Bloom into your best year.</span></p>
        <p class="hero-quote">${quote}</p>
        <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:18px;">
          <button type="button" class="btn btn-primary btn-sm" id="dash-quick-task">${icon('plus', 15)} Add Task</button>
          <button type="button" class="btn btn-secondary btn-sm" id="dash-quick-event">${icon('calendar', 15)} Add Event</button>
          <button type="button" class="btn btn-soft btn-sm" id="dash-quick-journal">${icon('bookOpen', 15)} Write Journal</button>
          <button type="button" class="btn btn-secondary btn-sm" data-nav="habits">${icon('sparkles', 15)} Habits</button>
          <button type="button" class="btn btn-secondary btn-sm" data-nav="notes">${icon('stickyNote', 15)} Notes</button>
          <button type="button" class="btn btn-tertiary btn-sm" id="dash-year-bloom">${icon('flower', 15)} Year in Bloom</button>
        </div>
      </div>
    </section>

    <!-- Primary Asymmetric Workspace -->
    <div class="dash-asymmetric" style="margin-bottom:24px;">
      <!-- Left Column: Priorities, Tasks, Checklist -->
      <div style="display:flex;flex-direction:column;gap:24px;min-inline-size:0;">
        <!-- Today's Tasks & Priorities -->
        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">${icon('checkSquare', 18)} Today's Focus &amp; Tasks</h2>
              ${priorities.length ? `<p class="muted" style="margin-top:2px;">Top Priority: ${escapeHtml(priorities[0])}</p>` : ''}
            </div>
            <button type="button" class="btn btn-tertiary btn-sm" data-nav="tasks">All Tasks →</button>
          </div>
          ${todayTasks.length ? `
            <div style="display:flex;flex-direction:column;gap:8px;">
              ${todayTasks.map((t) => {
                const pBadge = t.priority === 'High' ? 'badge-danger' : t.priority === 'Low' ? 'badge-sage' : 'badge-peach';
                return `
                  <div class="item-row ${t.completed ? 'is-done' : ''}" style="padding:10px 12px;">
                    <button type="button" class="check-circle ${t.completed ? 'checked' : ''}" data-dash-toggle-task="${t.id}" aria-label="Toggle ${escapeHtml(t.title)}">
                      ${t.completed ? icon('check', 14) : ''}
                    </button>
                    <div style="flex:1;min-inline-size:0;">
                      <div class="item-title" style="font-weight:600;font-size:0.94rem;">${escapeHtml(t.title)}</div>
                      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">
                        <span class="badge ${pBadge}">${escapeHtml(t.priority || 'Medium')}</span>
                        <span class="badge">${escapeHtml(t.category || 'Personal')}</span>
                        ${t.dueTime ? `<span class="muted" style="font-size:0.75rem;">${escapeHtml(t.dueTime)}</span>` : ''}
                      </div>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="empty-state" style="padding:20px 10px;">
              <p class="muted">No tasks due today. Enjoy your calm space or add a gentle intention.</p>
            </div>
          `}
        </div>

        <!-- Today's Checklist -->
        <section class="card" aria-labelledby="dash-checklist-title">
          <div class="card-header">
            <div>
              <h2 class="card-title" id="dash-checklist-title">${icon('sparkles', 18)} Today's Checklist</h2>
              <p class="muted" style="margin-top:2px;">${checklistDoneCount} of ${checklistItems.length} completed today</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm" id="dash-hide-done-btn">
                ${hideDoneChecklist ? `Show all (${checklistDoneCount} done)` : `Hide done (${checklistDoneCount})`}
              </button>
              <button type="button" class="btn btn-tertiary btn-sm" data-nav="habits">Manage →</button>
            </div>
          </div>
          ${visibleChecklist.length ? `
            <div class="grid-auto" style="gap:8px;">
              ${visibleChecklist.map((item) => `
                <button type="button" class="item-row ${item.done ? 'is-done' : ''}" data-dash-cl-kind="${item.kind}" data-dash-cl-id="${escapeHtml(item.id)}"
                  style="padding:8px 12px;align-items:center;text-align:left;">
                  <span class="check-circle ${item.done ? 'checked' : ''}" style="width:20px;height:20px;min-width:20px;">
                    ${item.done ? icon('check', 12) : ''}
                  </span>
                  <span class="item-title" style="flex:1;font-weight:600;font-size:0.88rem;">${escapeHtml(item.label)}</span>
                </button>
              `).join('')}
            </div>
          ` : `
            <p class="muted">${checklistItems.length ? 'All items hidden — great job!' : 'Add habits or self-care rituals to build your daily checklist.'}</p>
          `}
        </section>
      </div>

      <!-- Right Column: Interactive Calendar Preview + Habit Ring -->
      <div style="display:flex;flex-direction:column;gap:24px;min-inline-size:0;">
        <!-- Interactive Calendar Preview -->
        <div class="card">
          <div class="card-header" style="margin-bottom:10px;">
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="btn-icon btn-sm" id="dash-cal-prev" aria-label="Previous month">${icon('chevronLeft', 15)}</button>
              <h2 class="card-title" style="font-size:1.08rem;white-space:nowrap;">${formatMonthYear(miniCalYear, miniCalMonth)}</h2>
              <button type="button" class="btn-icon btn-sm" id="dash-cal-next" aria-label="Next month">${icon('chevronRight', 15)}</button>
            </div>
            <button type="button" class="btn btn-tertiary btn-sm" data-nav="calendar">Full →</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(7,1fr);text-align:center;font-size:0.7rem;color:var(--text-muted);margin-bottom:4px;">
            ${(settings.weekStart === 'sunday' ? ['S','M','T','W','T','F','S'] : ['M','T','W','T','F','S','S']).map((d) => `<span>${d}</span>`).join('')}
          </div>
          <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px;">
            ${miniCells}
          </div>
        </div>

        <!-- Daily Habit Progress -->
        <div class="card card-blush">
          <div class="card-header">
            <h2 class="card-title">${icon('sparkles', 18)} Habit Progress</h2>
            <button type="button" class="btn btn-tertiary btn-sm" data-nav="habits">Track →</button>
          </div>
          ${habits.length ? `
            <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;">
              ${renderProgressRing(habitPct, `${todayLogs.size}/${habits.length} done`, 90)}
              <div style="flex:1;min-inline-size:140px;display:flex;flex-direction:column;gap:6px;">
                ${habits.slice(0, 4).map((h) => {
                  const done = todayLogs.has(h.id);
                  return `
                    <button type="button" class="item-row" data-dash-habit="${h.id}" style="padding:7px 10px;align-items:center;">
                      <span class="check-circle ${done ? 'checked' : ''}" style="width:18px;height:18px;min-width:18px;">
                        ${done ? icon('check', 11) : ''}
                      </span>
                      <span style="font-size:0.86rem;font-weight:600;">${escapeHtml(h.icon || '🌸')} ${escapeHtml(h.name)}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          ` : `
            <div class="empty-state" style="padding:16px 8px;">
              <p class="muted">Create your first habit to see your progress ring here.</p>
              <button type="button" class="btn btn-soft btn-sm" data-nav="habits">Create Habit</button>
            </div>
          `}
        </div>
      </div>
    </div>

    <!-- Calm Rituals Bento (Water Glass & Reading Book Animations) -->
    <div class="bento-rituals-grid">
      <div class="card card-blush ritual-widget">
        ${renderWaterGlassSVG(waterPct, isPouring)}
        <div style="flex:1;min-inline-size:0;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <h2 class="card-title" style="font-size:1.15rem;">Hydration</h2>
            <span class="badge badge-sage">${waterCount} / ${waterTarget}</span>
          </div>
          <p class="muted" style="font-size:0.82rem;margin:4px 0 10px;">Pour a calm glass of water</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="dash-water-plus">+1 Glass</button>
            <button type="button" class="btn btn-soft btn-sm" data-nav="selfcare">Self-Care</button>
          </div>
        </div>
      </div>

      <div class="card card-peach ritual-widget">
        ${renderOpenBookSVG(readingMinutes, isTurning)}
        <div style="flex:1;min-inline-size:0;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <h2 class="card-title" style="font-size:1.15rem;">Reading Ribbon</h2>
            <span class="badge">${readingMinutes} min</span>
          </div>
          <p class="muted" style="font-size:0.82rem;margin:4px 0 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${readingBook ? escapeHtml(readingBook) : 'Log a quiet reading break'}
          </p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="dash-read-plus">+10m Read</button>
            <button type="button" class="btn btn-soft btn-sm" data-nav="selfcare">Update</button>
          </div>
        </div>
      </div>
    </div>

    <!-- Upcoming Timeline & Month Snapshot -->
    <div class="grid-2" style="margin-bottom:24px;">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('calendar', 18)} Upcoming Timeline</h2>
          <button type="button" class="btn btn-tertiary btn-sm" data-nav="calendar">Calendar →</button>
        </div>
        ${upcomingEvents.length ? `
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${upcomingEvents.map((ev) => `
              <div style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--border-subtle);">
                <span class="event-dot" style="background:${ev.color || 'var(--dusty-rose)'};width:9px;height:9px;flex-shrink:0;"></span>
                <div style="flex:1;min-inline-size:0;">
                  <div style="font-weight:600;font-size:0.88rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(ev.title)}</div>
                  <div class="muted" style="font-size:0.75rem;">${formatDateShort(ev.occurrenceDate)}${ev.startTime ? ` · ${ev.startTime}` : ''}</div>
                </div>
              </div>
            `).join('')}
          </div>
        ` : '<p class="muted">No upcoming events in the next 14 days.</p>'}
      </div>

      <div class="card card-peach">
        <div class="card-header">
          <h2 class="card-title">${icon('wallet', 18)} Month Snapshot</h2>
          <button type="button" class="btn btn-tertiary btn-sm" data-nav="finance">Finance →</button>
        </div>
        <div style="display:flex;flex-direction:column;gap:12px;">
          <div>
            <div class="muted" style="font-size:0.78rem;">This Month's Spending</div>
            <strong style="font-size:1.45rem;font-family:var(--font-serif);">${formatCurrency(monthExpenseMinor, settings.currency, true)}</strong>
            <div class="muted" style="font-size:0.78rem;">Income: ${formatCurrency(monthIncomeMinor, settings.currency, true)}</div>
          </div>
          <div style="padding-top:10px;border-top:1px solid var(--border-subtle);">
            <div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:6px;">
              <span>Goals Progress (${activeGoals.length} active)</span>
              <strong>${avgGoalPct}%</strong>
            </div>
            <div class="progress-bar-track">
              <div class="progress-bar-fill" style="width:${avgGoalPct}%;"></div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Little Wins & Memories of 2027 -->
    <div class="grid-2" style="margin-bottom:24px;">
      <div class="card card-blush">
        <div class="card-header">
          <h2 class="card-title">${icon('flower', 18)} Little Wins</h2>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(95px,1fr));gap:10px;text-align:center;">
          <div style="padding:10px;background:var(--bg-elevated);border-radius:var(--radius-md);">
            <div style="font-family:var(--font-serif);font-size:1.6rem;font-weight:700;">${completedTasksCount}</div>
            <div class="muted" style="font-size:0.75rem;">Tasks Done</div>
          </div>
          <div style="padding:10px;background:var(--bg-elevated);border-radius:var(--radius-md);">
            <div style="font-family:var(--font-serif);font-size:1.6rem;font-weight:700;">${totalHabitCheckins}</div>
            <div class="muted" style="font-size:0.75rem;">Habit Check-ins</div>
          </div>
          <div style="padding:10px;background:var(--bg-elevated);border-radius:var(--radius-md);">
            <div style="font-family:var(--font-serif);font-size:1.6rem;font-weight:700;">${completedGoals.length}</div>
            <div class="muted" style="font-size:0.75rem;">Goals Achieved</div>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('heart', 18)} Memories of 2027</h2>
          <button type="button" class="btn btn-tertiary btn-sm" data-nav="journal">Journal →</button>
        </div>
        ${favMemories.length || completedGoals.length ? `
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${favMemories.map((m) => `
              <div style="padding:8px 12px;background:var(--bg-accent-soft);border-radius:var(--radius-md);">
                <div style="font-weight:600;font-size:0.86rem;">${formatDateShort(m.date)} • ${escapeHtml(m.mood || 'Grateful')}</div>
                <div class="muted" style="font-size:0.82rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(m.content || m.threeGood?.[0] || 'Saved memory')}</div>
              </div>
            `).join('')}
          </div>
        ` : '<p class="muted">Star favourite journal entries or complete goals to collect your 2027 memories here.</p>'}
      </div>
    </div>

    <!-- Remember What You Need — Draggable Vision Board -->
    <section class="card" aria-labelledby="dash-vision-heading">
      <div class="card-header">
        <div>
          <h2 class="card-title" id="dash-vision-heading">${icon('target', 18)} Remember What You Need — Vision Board</h2>
          <p class="muted" style="margin-top:4px;">Drag photos across your board to arrange what inspires you most.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-soft btn-sm" id="dash-vb-add">${icon('upload', 14)} Add Photo</button>
          <button type="button" class="btn btn-secondary btn-sm" data-nav="goals">Full Board</button>
        </div>
      </div>
      ${renderVisionBoardCanvasHtml(visionImages)}
    </section>
  `;

  // Wire dashboard actions
  container.querySelector('#dash-cal-prev')?.addEventListener('click', () => {
    if (miniCalMonth === 0) { miniCalMonth = 11; miniCalYear--; } else miniCalMonth--;
    renderDashboard(container);
  });
  container.querySelector('#dash-cal-next')?.addEventListener('click', () => {
    if (miniCalMonth === 11) { miniCalMonth = 0; miniCalYear++; } else miniCalMonth++;
    renderDashboard(container);
  });
  container.querySelectorAll('[data-mini-cal-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectCalendarDate(btn.dataset.miniCalDate);
      navigate('calendar');
    });
  });

  container.querySelector('#dash-hide-done-btn')?.addEventListener('click', () => {
    hideDoneChecklist = !hideDoneChecklist;
    renderDashboard(container);
  });

  container.querySelectorAll('[data-dash-cl-kind]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const kind = btn.dataset.dashClKind;
      const id = btn.dataset.dashClId;
      if (kind === 'habit') {
        const existingLog = habitLogs.find((l) => l.habitId === id && l.date === todayISO);
        await saveRecord('habitLogs', {
          ...(existingLog || {}),
          id: existingLog?.id || `${id}_${todayISO}`,
          habitId: id,
          date: todayISO,
          completed: !(existingLog?.completed),
        });
      } else {
        const idx = Number(id);
        const list = [...scChecklist];
        if (list[idx]) {
          list[idx] = { ...list[idx], done: !list[idx].done };
          await saveRecord('selfCareLogs', {
            ...(selfCareToday || { id: todayISO }),
            id: todayISO,
            checklist: list,
          });
        }
      }
    });
  });

  container.querySelector('#dash-water-plus')?.addEventListener('click', async () => {
    animateWaterNext = true;
    await saveRecord('selfCareLogs', {
      ...(selfCareToday || { id: todayISO, checklist: [] }),
      id: todayISO,
      waterCount: waterCount + 1,
    });
  });

  container.querySelector('#dash-read-plus')?.addEventListener('click', async () => {
    animateBookNext = true;
    await saveRecord('selfCareLogs', {
      ...(selfCareToday || { id: todayISO, checklist: [] }),
      id: todayISO,
      readingMinutes: readingMinutes + 10,
    });
  });

  container.querySelector('#dash-vb-add')?.addEventListener('click', openVisionUploadModal);
  wireDraggableVisionBoard(container, visionImages, () => renderDashboard(container));

  container.querySelector('#dash-quick-task')?.addEventListener('click', () => openTaskModal());
  container.querySelector('#dash-quick-event')?.addEventListener('click', () => openEventModal());
  container.querySelector('#dash-quick-journal')?.addEventListener('click', () => navigate('journal'));
  container.querySelectorAll('[data-nav]').forEach((b) => {
    b.addEventListener('click', () => navigate(b.dataset.nav));
  });

  container.querySelectorAll('[data-dash-toggle-task]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const t = tasks.find((x) => x.id === btn.dataset.dashToggleTask);
      if (t) await saveRecord('tasks', { ...t, completed: !t.completed });
    });
  });

  container.querySelectorAll('[data-dash-habit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const habitId = btn.dataset.dashHabit;
      const existingLog = habitLogs.find((l) => l.habitId === habitId && l.date === todayISO);
      await saveRecord('habitLogs', {
        ...(existingLog || {}),
        id: existingLog?.id || `${habitId}_${todayISO}`,
        habitId,
        date: todayISO,
        completed: !(existingLog?.completed),
      });
    });
  });

  container.querySelector('#dash-year-bloom')?.addEventListener('click', () => {
    const html = `
      <div style="text-align:center;padding:8px 0;">
        <img src="./assets/illustrations/peony-sprig.svg" alt="" style="width:90px;margin:0 auto 10px;">
        <h2 style="font-size:1.6rem;">${escapeHtml(settings.displayName || 'Your')} 2027 Year in Bloom</h2>
        <p class="muted" style="margin-bottom:16px;">A live reflection of your real recorded moments in 2027</p>
        <div class="grid-2" style="text-align:left;gap:12px;">
          <div class="card card-blush" style="padding:14px;">
            <div class="muted">Journal Entries</div>
            <strong style="font-size:1.4rem;">${journalEntries.length}</strong>
          </div>
          <div class="card card-peach" style="padding:14px;">
            <div class="muted">Tasks Completed</div>
            <strong style="font-size:1.4rem;">${completedTasksCount} / ${tasks.length}</strong>
          </div>
          <div class="card" style="padding:14px;">
            <div class="muted">Habit Check-ins</div>
            <strong style="font-size:1.4rem;">${totalHabitCheckins}</strong>
          </div>
          <div class="card" style="padding:14px;">
            <div class="muted">Goals Achieved</div>
            <strong style="font-size:1.4rem;">${completedGoals.length} / ${goals.length}</strong>
          </div>
        </div>
      </div>
    `;
    openModal('Year in Bloom — 2027 Recap', html);
  });
}
