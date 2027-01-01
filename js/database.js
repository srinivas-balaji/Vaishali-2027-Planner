/* ==========================================================================
   Vaishali's 2027 Planner — IndexedDB Database Core
   ========================================================================== */

export const DB_NAME = 'vaishali_2027_planner';
export const DB_VERSION = 2;

export const STORE_NAMES = [
  'settings',
  'events',
  'tasks',
  'habits',
  'habitLogs',
  'journalEntries',
  'transactions',
  'budgets',
  'savingsGoals',
  'goals',
  'visionBoardImages',
  'wishlist',
  'notes',
  'dailyPlans',
  'weeklyPlans',
  'selfCareLogs',
  'photoDiary',
];

let dbPromise = null;

export function openDatabase() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      const ensureStore = (name, indexes = []) => {
        let store;
        if (!db.objectStoreNames.contains(name)) {
          store = db.createObjectStore(name, { keyPath: 'id' });
        } else {
          store = event.target.transaction.objectStore(name);
        }
        indexes.forEach(([idxName, keyPath, opts]) => {
          if (!store.indexNames.contains(idxName)) {
            store.createIndex(idxName, keyPath, opts || { unique: false });
          }
        });
      };

      ensureStore('settings');
      ensureStore('events', [['date', 'date'], ['category', 'category']]);
      ensureStore('tasks', [['dueDate', 'dueDate'], ['completed', 'completed'], ['priority', 'priority']]);
      ensureStore('habits');
      ensureStore('habitLogs', [['habitId', 'habitId'], ['date', 'date']]);
      ensureStore('journalEntries', [['date', 'date'], ['mood', 'mood']]);
      ensureStore('transactions', [['date', 'date'], ['type', 'type'], ['category', 'category']]);
      ensureStore('budgets', [['month', 'month'], ['category', 'category']]);
      ensureStore('savingsGoals');
      ensureStore('goals', [['category', 'category'], ['completed', 'completed']]);
      ensureStore('visionBoardImages', [['goalId', 'goalId']]);
      ensureStore('wishlist', [['category', 'category'], ['completed', 'completed']]);
      ensureStore('notes', [['collection', 'collection'], ['pinned', 'pinned']]);
      ensureStore('dailyPlans');
      ensureStore('weeklyPlans');
      ensureStore('selfCareLogs');
      ensureStore('photoDiary', [['date', 'date']]);
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB'));
  });

  return dbPromise;
}

export async function withStore(storeName, mode, callback) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let result;

    try {
      result = callback(store, tx);
    } catch (err) {
      reject(err);
      return;
    }

    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error || new Error(`Transaction failed on ${storeName}`));
    tx.onabort = () => reject(tx.error || new Error(`Transaction aborted on ${storeName}`));
  });
}

export function reqToPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
