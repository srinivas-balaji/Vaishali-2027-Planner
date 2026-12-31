/* ==========================================================================
   Vaishali's 2027 Planner — Reusable Data Access Layer & Reactive Store
   ========================================================================== */

import { openDatabase, withStore, reqToPromise, STORE_NAMES } from './database.js';
import { uid } from './utils.js';
import { SUGGESTED_2027_HOLIDAYS } from './holidays2027.js';

export const DEFAULT_SETTINGS = {
  id: 'app',
  displayName: '',
  hasCompletedOnboarding: false,
  theme: 'blooming-romance',
  accent: 'rose',
  currency: 'INR',
  weekStart: 'monday',
  waterTarget: 8,
  notificationsEnabled: false,
  soundEnabled: true,
  suggestedHolidaysSeeded: false,
  rightPanelVisible: true,
};

const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notifyChange(storeName) {
  listeners.forEach((fn) => {
    try {
      fn(storeName);
    } catch (err) {
      console.error('Store listener error:', err);
    }
  });
}

export async function getAll(storeName) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  });
}

export async function getById(storeName, id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(id);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

export async function saveRecord(storeName, record, { silent = false } = {}) {
  if (!record || typeof record !== 'object') {
    throw new Error('Invalid record object');
  }
  const now = new Date().toISOString();
  const existing = record.id ? await getById(storeName, record.id) : null;
  const payload = {
    ...record,
    id: record.id || uid(storeName.slice(0, 4)),
    createdAt: existing?.createdAt || record.createdAt || now,
    updatedAt: now,
  };

  await withStore(storeName, 'readwrite', (store) => store.put(payload));
  if (!silent) notifyChange(storeName);
  return payload;
}

export async function deleteRecord(storeName, id, { silent = false } = {}) {
  await withStore(storeName, 'readwrite', (store) => store.delete(id));
  if (!silent) notifyChange(storeName);
}

export async function clearStore(storeName, { silent = false } = {}) {
  await withStore(storeName, 'readwrite', (store) => store.clear());
  if (!silent) notifyChange(storeName);
}

export async function clearAllStores() {
  for (const name of STORE_NAMES) {
    await clearStore(name, { silent: true });
  }
  notifyChange('*');
}

export async function getSettings() {
  const saved = await getById('settings', 'app');
  return { ...DEFAULT_SETTINGS, ...(saved || {}) };
}

export async function updateSettings(patch) {
  const current = await getSettings();
  const next = await saveRecord('settings', { ...current, ...patch, id: 'app' });
  return next;
}

/** Seed editable suggested 2027 Indian holidays once on fresh install. */
export async function ensureInitialSetup() {
  await openDatabase();
  const settings = await getSettings();
  if (!settings.suggestedHolidaysSeeded) {
    const existingEvents = await getAll('events');
    if (existingEvents.length === 0) {
      for (const hol of SUGGESTED_2027_HOLIDAYS) {
        await saveRecord('events', hol, { silent: true });
      }
    }
    await saveRecord('settings', { ...settings, suggestedHolidaysSeeded: true }, { silent: true });
  }
  return getSettings();
}

/** Helper to check if a record exists by id. */
export async function putBulk(storeName, records) {
  await withStore(storeName, 'readwrite', (store) => {
    for (const rec of records) {
      store.put(rec);
    }
  });
  notifyChange(storeName);
}

export { reqToPromise };
