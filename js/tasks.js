/* ==========================================================================
   Vaishali's 2027 Planner — Tasks & To-Do Lists Module
   ========================================================================== */

import { getAll, saveRecord, deleteRecord } from './storage.js';
import {
  escapeHtml, getTodayISO, addDaysISO, parseISODate, toISODate,
  formatDateShort, openModal, closeModal, confirmAction, showToast, uid, downloadICS, openGoogleCalendarLink
} from './utils.js';
import { icon } from './icons.js';

const TASK_CATEGORIES = ['Personal', 'Home', 'Work', 'Health', 'Errands', 'Finance', 'Celebrations'];

let taskState = {
  filter: 'all', // 'all' | 'today' | 'upcoming' | 'overdue' | 'completed'
  search: '',
  priority: 'all',
  sort: 'dueDate',
};

function nextOccurrenceDate(dueDate, recurrence) {
  const base = dueDate || getTodayISO();
  if (recurrence === 'daily') return addDaysISO(base, 1);
  if (recurrence === 'weekly') return addDaysISO(base, 7);
  if (recurrence === 'monthly') {
    const dt = parseISODate(base);
    dt.setUTCMonth(dt.getUTCMonth() + 1);
    return toISODate(dt);
  }
  return '';
}

export function openTaskModal(existing = null) {
  const catOptions = TASK_CATEGORIES.map(
    (c) => `<option value="${c}" ${existing?.category === c ? 'selected' : ''}>${c}</option>`
  ).join('');

  const html = `
    <form id="task-form" class="form-grid">
      <div class="form-group">
        <label class="form-label" for="t-title">Task Title *</label>
        <input class="form-control" id="t-title" required maxlength="140" value="${escapeHtml(existing?.title || '')}" placeholder="e.g., Order fresh flowers for home" autofocus>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="t-due">Due Date</label>
          <input class="form-control" id="t-due" type="date" value="${escapeHtml(existing?.dueDate || getTodayISO())}">
        </div>
        <div class="form-group">
          <label class="form-label" for="t-time">Due Time</label>
          <input class="form-control" id="t-time" type="time" value="${escapeHtml(existing?.dueTime || '')}">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="t-priority">Priority</label>
          <select class="form-control" id="t-priority">
            <option value="Low" ${existing?.priority === 'Low' ? 'selected' : ''}>Low</option>
            <option value="Medium" ${(!existing?.priority || existing?.priority === 'Medium') ? 'selected' : ''}>Medium</option>
            <option value="High" ${existing?.priority === 'High' ? 'selected' : ''}>High</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="t-category">Category</label>
          <select class="form-control" id="t-category">${catOptions}</select>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="t-rec">Recurrence</label>
        <select class="form-control" id="t-rec">
          <option value="none" ${(!existing?.recurrence || existing?.recurrence === 'none') ? 'selected' : ''}>None</option>
          <option value="daily" ${existing?.recurrence === 'daily' ? 'selected' : ''}>Daily</option>
          <option value="weekly" ${existing?.recurrence === 'weekly' ? 'selected' : ''}>Weekly</option>
          <option value="monthly" ${existing?.recurrence === 'monthly' ? 'selected' : ''}>Monthly</option>
        </select>
      </div>
      <div class="form-group">
        <label class="form-label" for="t-desc">Description</label>
        <textarea class="form-control" id="t-desc" rows="3" placeholder="Optional details...">${escapeHtml(existing?.description || '')}</textarea>
      </div>
      <div class="dialog-footer" style="padding:0;border:0;padding-top:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-soft btn-sm" id="t-gcal-btn" title="Open in Google Calendar with details pre-filled">${icon('calendar', 14)} Google Cal</button>
        <button type="button" class="btn btn-soft btn-sm" id="t-ics-btn" style="margin-inline-end:auto;" title="Export to Google/Apple Calendar for device alarms">${icon('download', 14)} .ics Alarm</button>
        <button type="button" class="btn btn-secondary" id="t-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? 'Save Changes' : 'Add Task'}</button>
      </div>
    </form>
  `;

  openModal(existing ? 'Edit Task' : 'New Task', html, (body) => {
    body.querySelector('#t-cancel').addEventListener('click', closeModal);
    body.querySelector('#t-gcal-btn').addEventListener('click', () => {
      const desc = body.querySelector('#t-desc').value.trim();
      const prio = body.querySelector('#t-priority').value;
      const cat = body.querySelector('#t-category').value;
      const details = [desc, `Category: ${cat} | Priority: ${prio}`].filter(Boolean).join('\n\n');
      openGoogleCalendarLink({
        title: body.querySelector('#t-title').value.trim(),
        description: details,
        date: body.querySelector('#t-due').value,
        startTime: body.querySelector('#t-time').value,
        recurrence: body.querySelector('#t-rec').value,
      });
    });
    body.querySelector('#t-ics-btn').addEventListener('click', () => {
      downloadICS({
        title: body.querySelector('#t-title').value.trim(),
        description: body.querySelector('#t-desc').value.trim(),
        date: body.querySelector('#t-due').value,
        startTime: body.querySelector('#t-time').value,
      });
    });
    body.querySelector('#task-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const record = {
        ...(existing || {}),
        id: existing?.id || uid('tsk'),
        title: body.querySelector('#t-title').value.trim(),
        dueDate: body.querySelector('#t-due').value,
        dueTime: body.querySelector('#t-time').value,
        priority: body.querySelector('#t-priority').value,
        category: body.querySelector('#t-category').value,
        recurrence: body.querySelector('#t-rec').value,
        description: body.querySelector('#t-desc').value.trim(),
        completed: existing?.completed || false,
      };
      if (!record.title) return;
      await saveRecord('tasks', record);
      closeModal();
      showToast(existing ? 'Task updated' : 'Task added');
      const viewEl = document.getElementById('view-container');
      if (viewEl && window.location.hash.includes('tasks')) renderTasks(viewEl);
    });
  });
}

export async function renderTasks(container) {
  const tasks = await getAll('tasks');
  const todayISO = getTodayISO();

  const filtered = tasks.filter((t) => {
    if (taskState.filter === 'today' && (t.dueDate !== todayISO || t.completed)) return false;
    if (taskState.filter === 'upcoming' && (!t.dueDate || t.dueDate <= todayISO || t.completed)) return false;
    if (taskState.filter === 'overdue' && (!t.dueDate || t.dueDate >= todayISO || t.completed)) return false;
    if (taskState.filter === 'completed' && !t.completed) return false;
    if (taskState.priority !== 'all' && t.priority !== taskState.priority) return false;
    if (taskState.search) {
      const q = taskState.search.toLowerCase();
      const match = (t.title || '').toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q) || (t.category || '').toLowerCase().includes(q);
      if (!match) return false;
    }
    return true;
  });

  const prioWeight = { High: 0, Medium: 1, Low: 2 };
  filtered.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (taskState.sort === 'priority') return (prioWeight[a.priority] ?? 1) - (prioWeight[b.priority] ?? 1);
    if (taskState.sort === 'created') return (b.createdAt || '').localeCompare(a.createdAt || '');
    return (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99');
  });

  const counts = {
    all: tasks.length,
    today: tasks.filter((t) => t.dueDate === todayISO && !t.completed).length,
    upcoming: tasks.filter((t) => t.dueDate && t.dueDate > todayISO && !t.completed).length,
    overdue: tasks.filter((t) => t.dueDate && t.dueDate < todayISO && !t.completed).length,
    completed: tasks.filter((t) => t.completed).length,
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Tasks &amp; To-Do Lists</h1>
        <p class="page-header-subtitle">Stay organized with calm focus and gentle priorities</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" id="new-task-btn">${icon('plus', 16)} Add Task</button>
      </div>
    </div>

    <div class="pill-tabs" style="margin-bottom:16px;">
      ${[
        ['all', `All (${counts.all})`],
        ['today', `Today (${counts.today})`],
        ['upcoming', `Upcoming (${counts.upcoming})`],
        ['overdue', `Overdue (${counts.overdue})`],
        ['completed', `Completed (${counts.completed})`],
      ].map(([key, label]) => `
        <button type="button" class="pill-tab ${taskState.filter === key ? 'active' : ''}" data-task-filter="${key}">${label}</button>
      `).join('')}
    </div>

    <div class="card" style="margin-bottom:16px;padding:14px;">
      <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
        <div style="flex:1;min-inline-size:180px;position:relative;">
          <input type="search" class="form-control" id="task-search" value="${escapeHtml(taskState.search)}" placeholder="Search tasks...">
        </div>
        <select class="form-control" id="task-prio-filter" style="max-width:150px;" aria-label="Filter by priority">
          <option value="all" ${taskState.priority === 'all' ? 'selected' : ''}>All Priorities</option>
          <option value="High" ${taskState.priority === 'High' ? 'selected' : ''}>High</option>
          <option value="Medium" ${taskState.priority === 'Medium' ? 'selected' : ''}>Medium</option>
          <option value="Low" ${taskState.priority === 'Low' ? 'selected' : ''}>Low</option>
        </select>
        <select class="form-control" id="task-sort" style="max-width:160px;" aria-label="Sort tasks">
          <option value="dueDate" ${taskState.sort === 'dueDate' ? 'selected' : ''}>Sort: Due Date</option>
          <option value="priority" ${taskState.sort === 'priority' ? 'selected' : ''}>Sort: Priority</option>
          <option value="created" ${taskState.sort === 'created' ? 'selected' : ''}>Sort: Newest</option>
        </select>
      </div>
    </div>

    ${filtered.length ? `
      <div style="display:flex;flex-direction:column;gap:10px;">
        ${filtered.map((t) => {
          const isOverdue = !t.completed && t.dueDate && t.dueDate < todayISO;
          const prioBadge = t.priority === 'High' ? 'badge-danger' : t.priority === 'Low' ? 'badge-sage' : 'badge-peach';
          return `
            <div class="item-row ${t.completed ? 'is-done' : ''}">
              <button type="button" class="check-circle ${t.completed ? 'checked' : ''}" data-toggle-task="${t.id}" aria-label="Toggle ${escapeHtml(t.title)}">
                ${t.completed ? icon('check', 14) : ''}
              </button>
              <div style="flex:1;min-inline-size:0;">
                <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
                  <strong class="item-title">${escapeHtml(t.title)}</strong>
                  <span class="badge ${prioBadge}">${escapeHtml(t.priority || 'Medium')}</span>
                  <span class="badge">${escapeHtml(t.category || 'Personal')}</span>
                  ${t.recurrence && t.recurrence !== 'none' ? `<span class="badge badge-info">${escapeHtml(t.recurrence)}</span>` : ''}
                  ${isOverdue ? '<span class="badge badge-danger">Overdue</span>' : ''}
                </div>
                ${t.description ? `<p style="font-size:0.88rem;margin-top:4px;">${escapeHtml(t.description)}</p>` : ''}
                <div class="muted" style="font-size:0.78rem;margin-top:4px;">
                  ${t.dueDate ? `Due ${formatDateShort(t.dueDate)}${t.dueTime ? ` at ${t.dueTime}` : ''}` : 'No due date'}
                </div>
              </div>
              <div style="display:flex;gap:4px;">
                <button type="button" class="btn-icon" data-edit-task="${t.id}" aria-label="Edit task">${icon('edit', 16)}</button>
                <button type="button" class="btn-icon" data-del-task="${t.id}" aria-label="Delete task">${icon('trash', 16)}</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : `
      <div class="card empty-state">
        <img src="./assets/illustrations/empty-bloom.svg" alt="" class="empty-state-art">
        <h3>No tasks found</h3>
        <p class="muted">Add a new task or adjust your filters.</p>
        <button type="button" class="btn btn-primary btn-sm" id="empty-add-task">${icon('plus', 15)} Create Task</button>
      </div>
    `}
  `;

  container.querySelector('#new-task-btn')?.addEventListener('click', () => openTaskModal());
  container.querySelector('#empty-add-task')?.addEventListener('click', () => openTaskModal());

  container.querySelectorAll('[data-task-filter]').forEach((b) => {
    b.addEventListener('click', () => { taskState.filter = b.dataset.taskFilter; renderTasks(container); });
  });
  container.querySelector('#task-search')?.addEventListener('input', (e) => {
    taskState.search = e.target.value;
    renderTasks(container);
  });
  container.querySelector('#task-prio-filter')?.addEventListener('change', (e) => {
    taskState.priority = e.target.value;
    renderTasks(container);
  });
  container.querySelector('#task-sort')?.addEventListener('change', (e) => {
    taskState.sort = e.target.value;
    renderTasks(container);
  });

  container.querySelectorAll('[data-toggle-task]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const task = tasks.find((t) => t.id === btn.dataset.toggleTask);
      if (!task) return;
      const nowDone = !task.completed;
      await saveRecord('tasks', { ...task, completed: nowDone });
      if (nowDone && task.recurrence && task.recurrence !== 'none') {
        const nextDue = nextOccurrenceDate(task.dueDate, task.recurrence);
        await saveRecord('tasks', {
          ...task,
          id: uid('tsk'),
          dueDate: nextDue,
          completed: false,
          createdAt: undefined,
          updatedAt: undefined,
        });
        showToast('Task completed & next occurrence scheduled');
      } else {
        showToast(nowDone ? 'Task completed!' : 'Task reopened');
      }
      renderTasks(container);
    });
  });

  container.querySelectorAll('[data-edit-task]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const t = tasks.find((x) => x.id === btn.dataset.editTask);
      if (t) openTaskModal(t);
    });
  });

  container.querySelectorAll('[data-del-task]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const t = tasks.find((x) => x.id === btn.dataset.delTask);
      if (!t) return;
      const ok = await confirmAction(`Delete task "${t.title}"?`, 'Delete Task');
      if (ok) {
        await deleteRecord('tasks', t.id);
        showToast('Task deleted');
        renderTasks(container);
      }
    });
  });
}
