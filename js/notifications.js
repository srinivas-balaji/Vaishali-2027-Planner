/* ==========================================================================
   2027 Planner — Local Reminder & Push Notification Engine
   ========================================================================== */

import { getAll, getSettings, subscribe } from './storage.js';
import { getTodayISO, getNowTime, showToast } from './utils.js';
import { expandEventsForRange } from './calendar.js';

let intervalId = null;

function wasNotifiedToday(key, todayISO) {
  try {
    return localStorage.getItem(`planner_notif_${todayISO}_${key}`) === '1';
  } catch {
    return false;
  }
}

function markNotifiedToday(key, todayISO) {
  try {
    localStorage.setItem(`planner_notif_${todayISO}_${key}`, '1');
  } catch {
    // ignore storage quota errors
  }
}

export async function dispatchAlert(title, body) {
  showToast(`${title}: ${body}`);

  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('./');
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: './assets/icons/icon-192.png',
          badge: './assets/icons/icon-192.png',
          tag: `planner-${Date.now()}`,
        });
        return true;
      }
    }
    new Notification(title, {
      body,
      icon: './assets/icons/icon-192.png',
    });
    return true;
  } catch {
    return false;
  }
}

export async function checkDueReminders() {
  const settings = await getSettings();
  const todayISO = getTodayISO();
  const nowTime = getNowTime();

  const [events, tasks, goals, wishlist] = await Promise.all([
    getAll('events'),
    getAll('tasks'),
    getAll('goals'),
    getAll('wishlist'),
  ]);

  // 1. Events & Reminders due today
  const todayEvents = expandEventsForRange(events, todayISO, todayISO);
  for (const ev of todayEvents) {
    if (ev.isSuggested) continue; // skip passive holiday entries unless edited/custom
    const key = `ev_${ev.id}_${ev.startTime || 'allday'}`;
    if (wasNotifiedToday(key, todayISO)) continue;

    if (ev.allDay || !ev.startTime || nowTime >= ev.startTime) {
      markNotifiedToday(key, todayISO);
      await dispatchAlert(
        ev.category === 'reminder' ? 'Reminder' : 'Today on Calendar',
        `${ev.title}${ev.startTime ? ` (${ev.startTime})` : ''}`
      );
    }
  }

  // 2. Tasks due today
  const dueToday = tasks.filter((t) => !t.completed && t.dueDate === todayISO);
  for (const t of dueToday) {
    const key = `task_${t.id}_${t.dueTime || 'allday'}`;
    if (wasNotifiedToday(key, todayISO)) continue;

    if (!t.dueTime || nowTime >= t.dueTime) {
      markNotifiedToday(key, todayISO);
      await dispatchAlert(
        'Task Due Today',
        `${t.title}${t.dueTime ? ` at ${t.dueTime}` : ''}`
      );
    }
  }

  // 3. Overdue tasks daily summary
  const overdue = tasks.filter((t) => !t.completed && t.dueDate && t.dueDate < todayISO);
  if (overdue.length > 0 && !wasNotifiedToday('overdue_summary', todayISO)) {
    markNotifiedToday('overdue_summary', todayISO);
    await dispatchAlert(
      'Overdue Tasks',
      `You have ${overdue.length} overdue ${overdue.length === 1 ? 'task' : 'tasks'} needing attention.`
    );
  }

  // 4. Goals & Wishlist target dates today
  for (const g of goals) {
    if (!g.completed && g.targetDate === todayISO && !wasNotifiedToday(`goal_${g.id}`, todayISO)) {
      markNotifiedToday(`goal_${g.id}`, todayISO);
      await dispatchAlert('Goal Target Date', g.title);
    }
  }
  for (const w of wishlist) {
    if (!w.completed && w.targetDate === todayISO && !wasNotifiedToday(`wish_${w.id}`, todayISO)) {
      markNotifiedToday(`wish_${w.id}`, todayISO);
      await dispatchAlert('Wishlist Target Date', w.title);
    }
  }

  // Keep lint happy if settings.notificationsEnabled is checked for UI state
  return Boolean(settings.notificationsEnabled);
}

export async function sendTestAlert() {
  const sentNative = await dispatchAlert(
    '2027 Planner Reminder',
    'Alerts are active! You will be notified for due tasks, events, and reminders.'
  );
  if (!sentNative && 'Notification' in window && Notification.permission !== 'granted') {
    showToast('In-app alert shown. Click "Enable Reminders" to also allow OS push notifications.');
  }
}

export function startNotificationScheduler() {
  if (intervalId) clearInterval(intervalId);
  checkDueReminders();
  intervalId = setInterval(checkDueReminders, 30000);
  subscribe(() => {
    checkDueReminders();
  });
}
