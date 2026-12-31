/* ==========================================================================
   2027 Planner — Local Reminder, Web Audio Chime & Notification Engine
   ========================================================================== */

import { getAll, getSettings, subscribe } from './storage.js';
import { getTodayISO, getNowTime, showToast } from './utils.js';
import { expandEventsForRange } from './calendar.js';

let intervalId = null;
let audioCtx = null;

function getAudioContext() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/** Unlock Web Audio on first user interaction so scheduled chimes can play. */
function bindAudioUnlock() {
  const unlock = () => {
    getAudioContext();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}

/** Play a gentle 4-note bell chime using Web Audio API (100% offline). */
export function playAlertTune() {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);

      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.48);
    });
  } catch {
    // ignore audio playback restrictions
  }
}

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

export async function dispatchAlert(title, body, { playSound = true } = {}) {
  showToast(`${title}: ${body}`);

  if (playSound) {
    const settings = await getSettings();
    if (settings.soundEnabled !== false) {
      playAlertTune();
    }
  }

  if (!('Notification' in window) || Notification.permission !== 'granted') {
    return false;
  }

  const notifOptions = {
    body,
    icon: './assets/icons/icon-192.png',
    badge: './assets/icons/icon-192.png',
    tag: `planner-${Date.now()}`,
    vibrate: [200, 100, 200],
    requireInteraction: true,
    renotify: true,
    silent: false,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration('./');
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, notifOptions);
        return true;
      }
    }
    new Notification(title, notifOptions);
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
    if (ev.isSuggested) continue;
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

  return Boolean(settings.notificationsEnabled);
}

export async function sendTestAlert() {
  const sentNative = await dispatchAlert(
    '2027 Planner Reminder',
    'Alerts & chime are active! You will be notified for due tasks, events, and reminders.',
    { playSound: true }
  );
  if (!sentNative && 'Notification' in window && Notification.permission !== 'granted') {
    showToast('In-app alert & chime played. Click "Enable Reminders" to also allow OS push notifications.');
  }
}

export function startNotificationScheduler() {
  bindAudioUnlock();
  if (intervalId) clearInterval(intervalId);
  checkDueReminders();
  intervalId = setInterval(checkDueReminders, 30000);
  subscribe(() => {
    checkDueReminders();
  });
}
