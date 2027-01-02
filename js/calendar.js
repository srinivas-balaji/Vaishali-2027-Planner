/* ==========================================================================
   Vaishali's 2027 Planner — Calendar Module (Yearly, Monthly, Weekly, Daily)
   ========================================================================== */

import { getAll, saveRecord, deleteRecord, getSettings } from './storage.js';
import {
  escapeHtml, getTodayISO, parseISODate, toISODate, addDaysISO,
  getWeekStartISO, formatDateLong, formatDateShort, formatMonthYear,
  daysInMonth, openModal, closeModal, confirmAction, showToast, uid, downloadICS, openGoogleCalendarLink
} from './utils.js';
import { icon } from './icons.js';
import { openTaskModal } from './tasks.js';

export const EVENT_CATEGORIES = [
  { id: 'personal', label: 'Personal', color: '#D9B5B5' },
  { id: 'birthday', label: 'Birthday', color: '#E09F9F' },
  { id: 'anniversary', label: 'Anniversary', color: '#C97B84' },
  { id: 'reminder', label: 'Reminder', color: '#94B2C7' },
  { id: 'wellness', label: 'Wellness', color: '#7F9670' },
  { id: 'festival', label: 'Festival', color: '#E0A97B' },
  { id: 'holiday', label: 'Holiday', color: '#9CAF8E' },
];

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

let state = {
  view: 'month', // 'year' | 'month' | 'week' | 'day'
  year: 2027,
  month: 0, // 0..11
  selectedDate: '2027-01-01',
};

export function selectCalendarDate(iso) {
  if (!iso) return;
  state.selectedDate = iso;
  state.year = Number(iso.slice(0, 4));
  state.month = Number(iso.slice(5, 7)) - 1;
}

/** Expand recurring events within [startISO, endISO] inclusive. */
export function expandEventsForRange(events, startISO, endISO) {
  const occurrences = [];
  const startDt = parseISODate(startISO);
  const endDt = parseISODate(endISO);

  for (const ev of events) {
    if (!ev.date) continue;
    const rec = ev.recurrence || 'none';
    if (rec === 'none') {
      if (ev.date >= startISO && ev.date <= endISO) {
        occurrences.push({ ...ev, occurrenceDate: ev.date });
      }
      continue;
    }

    let cursor = parseISODate(ev.date);
    if (cursor > endDt) continue;

    // Fast-forward or iterate safely (cap 400 iterations per event)
    let guard = 0;
    while (cursor <= endDt && guard < 400) {
      guard++;
      const iso = toISODate(cursor);
      if (iso >= startISO && iso <= endISO) {
        occurrences.push({ ...ev, occurrenceDate: iso });
      }
      if (rec === 'daily') {
        cursor.setUTCDate(cursor.getUTCDate() + 1);
      } else if (rec === 'weekly') {
        cursor.setUTCDate(cursor.getUTCDate() + 7);
      } else if (rec === 'monthly') {
        cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      } else if (rec === 'yearly') {
        cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
      } else {
        break;
      }
    }
  }

  return occurrences.sort((a, b) => {
    if (a.occurrenceDate !== b.occurrenceDate) return a.occurrenceDate.localeCompare(b.occurrenceDate);
    if (a.allDay && !b.allDay) return -1;
    if (!a.allDay && b.allDay) return 1;
    return (a.startTime || '').localeCompare(b.startTime || '');
  });
}

function getCategoryMeta(catId) {
  return EVENT_CATEGORIES.find((c) => c.id === catId) || EVENT_CATEGORIES[0];
}

export function openEventModal(existing = null, defaultDate = null) {
  const dateVal = existing?.date || defaultDate || state.selectedDate || getTodayISO();
  const catOptions = EVENT_CATEGORIES.map(
    (c) => `<option value="${c.id}" ${existing?.category === c.id ? 'selected' : ''}>${escapeHtml(c.label)}</option>`
  ).join('');

  const html = `
    <form id="event-form" class="form-grid">
      ${existing?.isSuggested ? `
        <div class="badge badge-warning" style="justify-self:start;">
          Suggested Indian holiday/festival date — editable
        </div>
      ` : ''}
      <div class="form-group">
        <label class="form-label" for="ev-title">Event Title *</label>
        <input class="form-control" id="ev-title" required maxlength="120" value="${escapeHtml(existing?.title || '')}" placeholder="e.g., Anniversary Dinner" autofocus>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="ev-date">Date *</label>
          <input class="form-control" id="ev-date" type="date" required value="${escapeHtml(dateVal)}">
        </div>
        <div class="form-group">
          <label class="form-label" for="ev-category">Category</label>
          <select class="form-control" id="ev-category">${catOptions}</select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="ev-recurrence">Recurrence</label>
          <select class="form-control" id="ev-recurrence">
            <option value="none" ${(!existing?.recurrence || existing?.recurrence === 'none') ? 'selected' : ''}>Does not repeat</option>
            <option value="daily" ${existing?.recurrence === 'daily' ? 'selected' : ''}>Daily</option>
            <option value="weekly" ${existing?.recurrence === 'weekly' ? 'selected' : ''}>Weekly</option>
            <option value="monthly" ${existing?.recurrence === 'monthly' ? 'selected' : ''}>Monthly</option>
            <option value="yearly" ${existing?.recurrence === 'yearly' ? 'selected' : ''}>Yearly</option>
          </select>
        </div>
        <div class="form-group" style="justify-content:flex-end;">
          <label style="display:flex;align-items:center;gap:8px;min-block-size:44px;cursor:pointer;">
            <input type="checkbox" id="ev-allday" ${existing?.allDay !== false ? 'checked' : ''}>
            <span>All-day event</span>
          </label>
        </div>
      </div>
      <div class="form-row" id="ev-time-row" style="${existing?.allDay === false ? '' : 'display:none;'}">
        <div class="form-group">
          <label class="form-label" for="ev-start">Start Time</label>
          <input class="form-control" id="ev-start" type="time" value="${escapeHtml(existing?.startTime || '09:00')}">
        </div>
        <div class="form-group">
          <label class="form-label" for="ev-end">End Time</label>
          <input class="form-control" id="ev-end" type="time" value="${escapeHtml(existing?.endTime || '10:00')}">
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="ev-desc">Description</label>
        <textarea class="form-control" id="ev-desc" rows="3" placeholder="Notes, location, or reminder details...">${escapeHtml(existing?.description || '')}</textarea>
      </div>
      <div class="dialog-footer" style="padding:0;border:0;padding-top:8px;flex-wrap:wrap;">
        ${existing ? `<button type="button" class="btn btn-danger" id="ev-delete-btn" style="margin-inline-end:auto;">${icon('trash', 15)} Delete</button>` : ''}
        <button type="button" class="btn btn-soft btn-sm" id="ev-gcal-btn" title="Open in Google Calendar with details pre-filled">${icon('calendar', 14)} Google Cal</button>
        <button type="button" class="btn btn-soft btn-sm" id="ev-ics-btn" title="Export to Google/Apple Calendar for device alarms">${icon('download', 14)} .ics Alarm</button>
        <button type="button" class="btn btn-secondary" id="ev-cancel-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? 'Save Changes' : 'Add Event'}</button>
      </div>
    </form>
  `;

  openModal(existing ? 'Edit Event' : 'New Event', html, (body) => {
    const allDayCb = body.querySelector('#ev-allday');
    const timeRow = body.querySelector('#ev-time-row');
    allDayCb.addEventListener('change', () => {
      timeRow.style.display = allDayCb.checked ? 'none' : '';
    });

    body.querySelector('#ev-cancel-btn').addEventListener('click', closeModal);
    body.querySelector('#ev-gcal-btn').addEventListener('click', () => {
      const isAllDay = allDayCb.checked;
      openGoogleCalendarLink({
        title: body.querySelector('#ev-title').value.trim(),
        description: body.querySelector('#ev-desc').value.trim(),
        date: body.querySelector('#ev-date').value,
        startTime: isAllDay ? '' : body.querySelector('#ev-start').value,
        endTime: isAllDay ? '' : body.querySelector('#ev-end').value,
        recurrence: body.querySelector('#ev-recurrence').value,
      });
    });
    body.querySelector('#ev-ics-btn').addEventListener('click', () => {
      const isAllDay = allDayCb.checked;
      downloadICS({
        title: body.querySelector('#ev-title').value.trim(),
        description: body.querySelector('#ev-desc').value.trim(),
        date: body.querySelector('#ev-date').value,
        startTime: isAllDay ? '' : body.querySelector('#ev-start').value,
        endTime: isAllDay ? '' : body.querySelector('#ev-end').value,
      });
    });

    const delBtn = body.querySelector('#ev-delete-btn');
    if (delBtn && existing) {
      delBtn.addEventListener('click', async () => {
        closeModal();
        const ok = await confirmAction(`Delete "${existing.title}"?`, 'Delete Event');
        if (ok) {
          await deleteRecord('events', existing.id);
          showToast('Event deleted');
          const viewEl = document.getElementById('view-container');
          if (viewEl && window.location.hash.includes('calendar')) renderCalendar(viewEl);
        }
      });
    }

    body.querySelector('#event-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const cat = body.querySelector('#ev-category').value;
      const catMeta = getCategoryMeta(cat);
      const isAllDay = allDayCb.checked;
      const record = {
        ...(existing || {}),
        id: existing?.id || uid('ev'),
        title: body.querySelector('#ev-title').value.trim(),
        date: body.querySelector('#ev-date').value,
        category: cat,
        color: catMeta.color,
        recurrence: body.querySelector('#ev-recurrence').value,
        allDay: isAllDay,
        startTime: isAllDay ? '' : body.querySelector('#ev-start').value,
        endTime: isAllDay ? '' : body.querySelector('#ev-end').value,
        description: body.querySelector('#ev-desc').value.trim(),
        isSuggested: existing?.isSuggested ? true : false,
      };
      if (!record.title || !record.date) return;
      await saveRecord('events', record);
      state.selectedDate = record.date;
      closeModal();
      showToast(existing ? 'Event updated' : 'Event added');
      const viewEl = document.getElementById('view-container');
      if (viewEl && window.location.hash.includes('calendar')) renderCalendar(viewEl);
    });
  });
}

/** Expand recurring events AND merge dated tasks, goals, and wishlist items within [startISO, endISO]. */
export function expandAllDatedItemsForRange(events, tasks = [], goals = [], wishlist = [], startISO, endISO) {
  const eventItems = expandEventsForRange(events, startISO, endISO).map((ev) => ({
    ...ev,
    sourceType: 'event',
  }));

  const taskItems = (tasks || [])
    .filter((t) => t.dueDate && t.dueDate >= startISO && t.dueDate <= endISO)
    .map((t) => ({
      id: `cal_task_${t.id}`,
      sourceId: t.id,
      sourceType: 'task',
      title: `${t.completed ? '✓' : '☐'} ${t.title}`,
      date: t.dueDate,
      occurrenceDate: t.dueDate,
      allDay: !t.dueTime,
      startTime: t.dueTime || '',
      endTime: '',
      category: `Task • ${t.priority || 'Medium'}`,
      color: t.completed ? '#7F9670' : '#B88787',
      description: t.description || '',
      completed: Boolean(t.completed),
    }));

  const goalItems = (goals || [])
    .filter((g) => g.targetDate && g.targetDate >= startISO && g.targetDate <= endISO)
    .map((g) => ({
      id: `cal_goal_${g.id}`,
      sourceId: g.id,
      sourceType: 'goal',
      title: `🎯 ${g.title}`,
      date: g.targetDate,
      occurrenceDate: g.targetDate,
      allDay: true,
      startTime: '',
      endTime: '',
      category: `Goal • ${g.category || 'Personal'}`,
      color: '#758A65',
      description: g.description || '',
    }));

  const wishItems = (wishlist || [])
    .filter((w) => w.targetDate && w.targetDate >= startISO && w.targetDate <= endISO)
    .map((w) => ({
      id: `cal_wish_${w.id}`,
      sourceId: w.id,
      sourceType: 'wishlist',
      title: `⭐ ${w.title}`,
      date: w.targetDate,
      occurrenceDate: w.targetDate,
      allDay: true,
      startTime: '',
      endTime: '',
      category: `Wishlist • ${w.category || ''}`,
      color: '#E0A97B',
      description: w.description || '',
    }));

  return [...eventItems, ...taskItems, ...goalItems, ...wishItems].sort((a, b) => {
    if (a.occurrenceDate !== b.occurrenceDate) return a.occurrenceDate.localeCompare(b.occurrenceDate);
    if (a.allDay && !b.allDay) return -1;
    if (!a.allDay && b.allDay) return 1;
    return (a.startTime || '').localeCompare(b.startTime || '');
  });
}

export async function renderCalendar(container) {
  const [settings, events, tasks, goals, wishlist] = await Promise.all([
    getSettings(),
    getAll('events'),
    getAll('tasks'),
    getAll('goals'),
    getAll('wishlist'),
  ]);
  const todayISO = getTodayISO();

  // Default selectedDate to 2027-01-01 if not yet in 2027, or today if in 2027
  if (!state.selectedDate) {
    state.selectedDate = todayISO.startsWith('2027-') ? todayISO : '2027-01-01';
  }

  const weekdayLabels = settings.weekStart === 'sunday'
    ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  let mainViewHtml = '';

  if (state.view === 'year') {
    const yearStart = `${state.year}-01-01`;
    const yearEnd = `${state.year}-12-31`;
    const yearEvents = expandAllDatedItemsForRange(events, tasks, goals, wishlist, yearStart, yearEnd);
    const byDate = new Map();
    yearEvents.forEach((ev) => {
      if (!byDate.has(ev.occurrenceDate)) byDate.set(ev.occurrenceDate, []);
      byDate.get(ev.occurrenceDate).push(ev);
    });

    mainViewHtml = `
      <div class="grid-3">
        ${MONTHS_SHORT.map((mName, mIdx) => {
          const totalDays = daysInMonth(state.year, mIdx);
          const firstISO = `${state.year}-${String(mIdx + 1).padStart(2, '0')}-01`;
          const firstDow = parseISODate(firstISO).getUTCDay();
          const startOffset = settings.weekStart === 'sunday' ? firstDow : (firstDow + 6) % 7;

          let cells = '';
          for (let i = 0; i < startOffset; i++) cells += '<span></span>';
          for (let d = 1; d <= totalDays; d++) {
            const iso = `${state.year}-${String(mIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const hasEv = byDate.has(iso);
            const isSel = iso === state.selectedDate;
            const isTod = iso === todayISO;
            cells += `
              <button type="button" data-select-month-day="${iso}" data-month="${mIdx}"
                style="padding:4px 0;border-radius:6px;font-size:0.76rem;position:relative;
                background:${isSel ? 'var(--dusty-rose-deep)' : isTod ? 'var(--blush)' : 'transparent'};
                color:${isSel ? '#fff' : 'var(--text-primary)'};font-weight:${hasEv || isTod ? '700' : '400'};">
                ${d}
                ${hasEv ? `<span style="display:block;width:4px;height:4px;border-radius:50%;background:${isSel ? '#fff' : 'var(--dusty-rose-deep)'};margin:1px auto 0;"></span>` : ''}
              </button>
            `;
          }
          return `
            <div class="card" style="padding:14px;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <button type="button" class="card-title" data-open-month="${mIdx}" style="font-size:1.05rem;">${mName} ${state.year}</button>
              </div>
              <div style="display:grid;grid-template-columns:repeat(7,1fr);text-align:center;font-size:0.65rem;color:var(--text-muted);margin-bottom:4px;">
                ${weekdayLabels.map((w) => `<span>${w[0]}</span>`).join('')}
              </div>
              <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px;text-align:center;">
                ${cells}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } else if (state.view === 'month') {
    const totalDays = daysInMonth(state.year, state.month);
    const firstISO = `${state.year}-${String(state.month + 1).padStart(2, '0')}-01`;
    const firstDow = parseISODate(firstISO).getUTCDay();
    const startOffset = settings.weekStart === 'sunday' ? firstDow : (firstDow + 6) % 7;

    const gridStartISO = addDaysISO(firstISO, -startOffset);
    const totalCells = Math.ceil((startOffset + totalDays) / 7) * 7;
    const gridEndISO = addDaysISO(gridStartISO, totalCells - 1);

    const occs = expandAllDatedItemsForRange(events, tasks, goals, wishlist, gridStartISO, gridEndISO);
    const byDate = new Map();
    occs.forEach((o) => {
      if (!byDate.has(o.occurrenceDate)) byDate.set(o.occurrenceDate, []);
      byDate.get(o.occurrenceDate).push(o);
    });

    let cellsHtml = '';
    for (let i = 0; i < totalCells; i++) {
      const iso = addDaysISO(gridStartISO, i);
      const dayNum = Number(iso.slice(8, 10));
      const inCurrentMonth = Number(iso.slice(5, 7)) - 1 === state.month;
      const dayEvents = byDate.get(iso) || [];
      const classes = [
        'calendar-day',
        !inCurrentMonth ? 'is-outside' : '',
        iso === todayISO ? 'is-today' : '',
        iso === state.selectedDate ? 'is-selected' : '',
      ].filter(Boolean).join(' ');

      cellsHtml += `
        <button type="button" class="${classes}" data-cal-day="${iso}">
          <span style="font-size:0.84rem;font-weight:700;">${dayNum}</span>
          <div class="calendar-day-pills">
            ${dayEvents.slice(0, 2).map((ev) => `
              <span style="display:block;width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
                font-size:0.68rem;padding:1px 5px;border-radius:4px;background:${ev.color || 'var(--dusty-rose-deep)'};color:#fff;text-shadow:0 1px 1px rgba(0,0,0,0.28);">
                ${escapeHtml(ev.title)}
              </span>
            `).join('')}
            ${dayEvents.length > 2 ? `<span class="muted" style="font-size:0.65rem;">+${dayEvents.length - 2} more</span>` : ''}
          </div>
          <div class="calendar-day-dots" aria-hidden="true">
            ${dayEvents.slice(0, 3).map((ev) => `<span class="event-dot" style="background:${ev.color || 'var(--dusty-rose-deep)'};"></span>`).join('')}
          </div>
        </button>
      `;
    }

    mainViewHtml = `
      <div class="card">
        <div class="calendar-grid">
          ${weekdayLabels.map((w) => `<div class="calendar-weekday">${w}</div>`).join('')}
          ${cellsHtml}
        </div>
      </div>
    `;
  } else if (state.view === 'week') {
    const weekStart = getWeekStartISO(state.selectedDate, settings.weekStart);
    const weekEnd = addDaysISO(weekStart, 6);
    const occs = expandAllDatedItemsForRange(events, tasks, goals, wishlist, weekStart, weekEnd);

    let cols = '';
    for (let i = 0; i < 7; i++) {
      const iso = addDaysISO(weekStart, i);
      const dayEvents = occs.filter((o) => o.occurrenceDate === iso);
      const dt = parseISODate(iso);
      const dayLabel = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(dt);
      cols += `
        <div class="card ${iso === state.selectedDate ? 'card-blush' : ''}" style="padding:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
            <button type="button" data-cal-day="${iso}" style="font-weight:700;font-size:0.95rem;">${dayLabel}</button>
            <button type="button" class="btn-icon btn-sm" data-add-event-date="${iso}" aria-label="Add event on ${iso}">${icon('plus', 15)}</button>
          </div>
          ${dayEvents.length ? dayEvents.map((ev) => `
            <div class="item-row" style="padding:8px 10px;margin-bottom:6px;cursor:pointer;" ${ev.sourceType === 'task' ? `data-cal-task="${ev.sourceId}"` : ev.sourceType === 'event' ? `data-edit-event="${ev.id}"` : ''}>
              <span class="event-dot" style="background:${ev.color || 'var(--dusty-rose)'};margin-top:6px;"></span>
              <div style="min-inline-size:0;flex:1;">
                <div style="font-weight:600;font-size:0.86rem;">${escapeHtml(ev.title)}</div>
                <div class="muted" style="font-size:0.75rem;">${ev.allDay ? 'All day' : `${ev.startTime || ''}${ev.endTime ? ` – ${ev.endTime}` : ''}`}</div>
              </div>
            </div>
          `).join('') : '<p class="muted" style="font-size:0.8rem;">No events</p>'}
        </div>
      `;
    }
    mainViewHtml = `<div class="grid-auto">${cols}</div>`;
  } else {
    // Daily agenda view
    const occs = expandAllDatedItemsForRange(events, tasks, goals, wishlist, state.selectedDate, state.selectedDate);
    mainViewHtml = `
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${formatDateLong(state.selectedDate)}</h2>
          <button type="button" class="btn btn-primary btn-sm" data-add-event-date="${state.selectedDate}">
            ${icon('plus', 15)} Add Event
          </button>
        </div>
        ${occs.length ? `
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${occs.map((ev) => `
              <div class="item-row" style="align-items:center;">
                <span class="event-dot" style="width:12px;height:12px;background:${ev.color || 'var(--dusty-rose)'};"></span>
                <div style="flex:1;min-inline-size:0;">
                  <div style="font-weight:700;">${escapeHtml(ev.title)}
                    ${ev.isSuggested ? '<span class="badge badge-warning" style="margin-left:6px;">Suggested Date</span>' : ''}
                  </div>
                  <div class="muted">${ev.allDay ? 'All day' : `${ev.startTime}${ev.endTime ? ` – ${ev.endTime}` : ''}`} • ${escapeHtml(ev.category)}</div>
                  ${ev.description ? `<p style="font-size:0.88rem;margin-top:4px;">${escapeHtml(ev.description)}</p>` : ''}
                </div>
                ${ev.sourceType === 'event' ? `<button type="button" class="btn-icon" data-edit-event="${ev.id}" aria-label="Edit event">${icon('edit', 16)}</button>` : ''}
                ${ev.sourceType === 'task' ? `<button type="button" class="btn-icon" data-cal-task="${ev.sourceId}" aria-label="Edit task">${icon('edit', 16)}</button>` : ''}
              </div>
            `).join('')}
          </div>
        ` : `
          <div class="empty-state">
            <img src="./assets/illustrations/empty-bloom.svg" alt="" class="empty-state-art">
            <p>A peaceful, open day on your calendar.</p>
            <button type="button" class="btn btn-soft btn-sm" data-add-event-date="${state.selectedDate}">Add an event</button>
          </div>
        `}
      </div>
    `;
  }

  // Selected date agenda panel below month/year view
  const selectedEvents = expandAllDatedItemsForRange(events, tasks, goals, wishlist, state.selectedDate, state.selectedDate);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>2027 Calendar</h1>
        <p class="page-header-subtitle">Plan celebrations, reminders &amp; Indian festivals (${settings.weekStart === 'sunday' ? 'Sun–Sat' : 'Mon–Sun'})</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary btn-sm" id="cal-today-btn">Today</button>
        <button type="button" class="btn btn-primary btn-sm" id="cal-new-event-btn">${icon('plus', 15)} New Event</button>
      </div>
    </div>

    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:18px;">
      <div style="display:flex;align-items:center;gap:8px;">
        <button type="button" class="btn-icon" id="cal-prev-btn" aria-label="Previous">${icon('chevronLeft', 18)}</button>
        <h2 style="min-width:170px;text-align:center;">
          ${state.view === 'year' ? state.year : state.view === 'day' ? formatDateShort(state.selectedDate) : formatMonthYear(state.year, state.month)}
        </h2>
        <button type="button" class="btn-icon" id="cal-next-btn" aria-label="Next">${icon('chevronRight', 18)}</button>
      </div>

      <div class="pill-tabs" role="tablist" aria-label="Calendar views">
        ${['year', 'month', 'week', 'day'].map((v) => `
          <button type="button" class="pill-tab ${state.view === v ? 'active' : ''}" data-cal-view="${v}">
            ${v.charAt(0).toUpperCase() + v.slice(1)}
          </button>
        `).join('')}
      </div>
    </div>

    ${mainViewHtml}

    ${state.view !== 'day' ? `
      <div class="card card-blush" style="margin-top:20px;">
        <div class="card-header">
          <h3 class="card-title">${icon('calendar', 18)} Agenda for ${formatDateLong(state.selectedDate)}</h3>
          <button type="button" class="btn btn-soft btn-sm" data-add-event-date="${state.selectedDate}">${icon('plus', 14)} Add</button>
        </div>
        ${selectedEvents.length ? `
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${selectedEvents.map((ev) => `
              <div class="item-row" style="align-items:center;">
                <span class="event-dot" style="width:10px;height:10px;background:${ev.color || 'var(--dusty-rose)'};"></span>
                <div style="flex:1;min-inline-size:0;">
                  <div style="font-weight:600;">${escapeHtml(ev.title)}
                    ${ev.isSuggested ? '<span class="badge badge-warning" style="margin-left:6px;">Suggested date</span>' : ''}
                  </div>
                  <div class="muted">${ev.allDay ? 'All day' : `${ev.startTime}${ev.endTime ? ` – ${ev.endTime}` : ''}`} • ${escapeHtml(ev.category)}</div>
                </div>
                ${ev.sourceType === 'event' ? `<button type="button" class="btn-icon" data-edit-event="${ev.id}" aria-label="Edit event">${icon('edit', 15)}</button>` : ''}
                ${ev.sourceType === 'task' ? `<button type="button" class="btn-icon" data-cal-task="${ev.sourceId}" aria-label="Edit task">${icon('edit', 15)}</button>` : ''}
              </div>
            `).join('')}
          </div>
        ` : '<p class="muted">No events scheduled for this day.</p>'}
      </div>
    ` : ''}
  `;

  // Wire listeners
  container.querySelector('#cal-new-event-btn')?.addEventListener('click', () => openEventModal(null, state.selectedDate));
  container.querySelector('#cal-today-btn')?.addEventListener('click', () => {
    const t = getTodayISO();
    const target = t.startsWith('2027-') ? t : '2027-01-01';
    state.selectedDate = target;
    state.year = Number(target.slice(0, 4));
    state.month = Number(target.slice(5, 7)) - 1;
    renderCalendar(container);
  });

  container.querySelector('#cal-prev-btn')?.addEventListener('click', () => {
    if (state.view === 'year') {
      state.year = Math.max(2026, state.year - 1);
    } else if (state.view === 'month') {
      if (state.month === 0) { state.month = 11; state.year--; } else state.month--;
    } else if (state.view === 'week') {
      state.selectedDate = addDaysISO(state.selectedDate, -7);
      state.year = Number(state.selectedDate.slice(0, 4));
      state.month = Number(state.selectedDate.slice(5, 7)) - 1;
    } else {
      state.selectedDate = addDaysISO(state.selectedDate, -1);
      state.year = Number(state.selectedDate.slice(0, 4));
      state.month = Number(state.selectedDate.slice(5, 7)) - 1;
    }
    renderCalendar(container);
  });

  container.querySelector('#cal-next-btn')?.addEventListener('click', () => {
    if (state.view === 'year') {
      state.year = Math.min(2028, state.year + 1);
    } else if (state.view === 'month') {
      if (state.month === 11) { state.month = 0; state.year++; } else state.month++;
    } else if (state.view === 'week') {
      state.selectedDate = addDaysISO(state.selectedDate, 7);
      state.year = Number(state.selectedDate.slice(0, 4));
      state.month = Number(state.selectedDate.slice(5, 7)) - 1;
    } else {
      state.selectedDate = addDaysISO(state.selectedDate, 1);
      state.year = Number(state.selectedDate.slice(0, 4));
      state.month = Number(state.selectedDate.slice(5, 7)) - 1;
    }
    renderCalendar(container);
  });

  container.querySelectorAll('[data-cal-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.view = btn.dataset.calView;
      renderCalendar(container);
    });
  });

  container.querySelectorAll('[data-cal-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedDate = btn.dataset.calDay;
      state.year = Number(state.selectedDate.slice(0, 4));
      state.month = Number(state.selectedDate.slice(5, 7)) - 1;
      renderCalendar(container);
    });
  });

  container.querySelectorAll('[data-open-month]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.month = Number(btn.dataset.openMonth);
      state.view = 'month';
      renderCalendar(container);
    });
  });

  container.querySelectorAll('[data-select-month-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedDate = btn.dataset.selectMonthDay;
      state.month = Number(btn.dataset.month);
      renderCalendar(container);
    });
  });

  container.querySelectorAll('[data-add-event-date]').forEach((btn) => {
    btn.addEventListener('click', () => openEventModal(null, btn.dataset.addEventDate));
  });

  container.querySelectorAll('[data-edit-event]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ev = events.find((x) => x.id === btn.dataset.editEvent);
      if (ev) openEventModal(ev);
    });
  });

  container.querySelectorAll('[data-cal-task]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = tasks.find((x) => x.id === btn.dataset.calTask);
      if (t) openTaskModal(t);
    });
  });
}
