/* ==========================================================================
   Vaishali's 2027 Planner — JSON Backup, Restore & Finance CSV Export
   ========================================================================== */

import { STORE_NAMES } from './database.js';
import { getAll, putBulk, clearAllStores } from './storage.js';
import { confirmAction, showToast, getTodayISO } from './utils.js';

export const BACKUP_SCHEMA_VERSION = 1;

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

export async function exportAllDataAsJSON() {
  const stores = {};
  for (const name of STORE_NAMES) {
    const records = await getAll(name);
    if (name === 'visionBoardImages' || name === 'photoDiary') {
      stores[name] = await Promise.all(
        records.map(async (r) => {
          if (r.blob instanceof Blob) {
            const dataUrl = await blobToDataUrl(r.blob);
            const { blob, ...rest } = r;
            return { ...rest, dataUrl };
          }
          return r;
        })
      );
    } else {
      stores[name] = records;
    }
  }

  const payload = {
    app: "2027 Planner",
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    stores,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `2027-planner-backup-${getTodayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Full planner backup exported');
}

export async function importBackupFromFile(file) {
  if (!file) return false;
  let parsed;
  try {
    const text = await file.text();
    parsed = JSON.parse(text);
  } catch {
    showToast('Invalid JSON file. Could not parse backup.', 'error');
    return false;
  }

  if (!parsed || typeof parsed !== 'object' || typeof parsed.schemaVersion !== 'number' || !parsed.stores) {
    showToast('Invalid backup schema. Missing schemaVersion or stores.', 'error');
    return false;
  }

  if (parsed.schemaVersion > BACKUP_SCHEMA_VERSION) {
    showToast('Backup was created by a newer version of the planner.', 'error');
    return false;
  }

  const confirmed = await confirmAction(
    `Restore backup from ${parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString() : 'unknown date'}? Existing data will be replaced.`,
    'Restore Planner Backup',
    'Restore & Replace'
  );
  if (!confirmed) return false;

  try {
    await clearAllStores();
    for (const storeName of STORE_NAMES) {
      const list = parsed.stores[storeName];
      if (!Array.isArray(list) || list.length === 0) continue;

      // Deduplicate by id
      const map = new Map();
      for (const rec of list) {
        if (!rec || !rec.id) continue;
        if ((storeName === 'visionBoardImages' || storeName === 'photoDiary') && rec.dataUrl && !(rec.blob instanceof Blob)) {
          const blob = await dataUrlToBlob(rec.dataUrl);
          const { dataUrl, ...rest } = rec;
          map.set(rec.id, { ...rest, blob });
        } else {
          map.set(rec.id, rec);
        }
      }
      await putBulk(storeName, Array.from(map.values()));
    }
    showToast('Backup restored successfully!');
    return true;
  } catch (err) {
    console.error('Import error:', err);
    showToast('Failed to restore backup.', 'error');
    return false;
  }
}

export async function exportFinanceCSV() {
  const transactions = await getAll('transactions');
  if (!transactions.length) {
    showToast('No transactions to export.');
    return;
  }
  const headers = ['ID', 'Date', 'Type', 'Category', 'Amount', 'Payment Method', 'Description'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = transactions.map((t) =>
    [t.id, t.date, t.type, t.category, t.amount, t.method, t.description].map(esc).join(',')
  );
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `2027-finance-${getTodayISO()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Finance CSV exported');
}

export async function copyShareableStateLink() {
  try {
    const stores = {};
    for (const name of STORE_NAMES) {
      if (name === 'visionBoardImages' || name === 'photoDiary') continue; // binary blobs are too large for URL hashes
      stores[name] = await getAll(name);
    }
    const payload = {
      app: '2027 Planner',
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      stores,
    };
    const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    const base = window.location.href.split('#')[0];
    const url = `${base}#state=${encoded}`;

    if (url.length > 32000) {
      showToast('History is large — use Export Full Backup (JSON) for full transfer.');
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
      showToast('Shareable state link copied!');
    } else {
      window.prompt('Copy this shareable state link:', url);
    }
  } catch (err) {
    console.error('Share link error:', err);
    showToast('Could not generate share link. Use Export JSON instead.', 'error');
  }
}

export async function checkAndImportUrlState() {
  if (!window.location.hash || !window.location.hash.startsWith('#state=')) return false;
  try {
    const raw = decodeURIComponent(escape(atob(window.location.hash.slice(7))));
    const parsed = JSON.parse(raw);
    history.replaceState(null, '', window.location.pathname + window.location.search);

    if (!parsed || typeof parsed.schemaVersion !== 'number' || !parsed.stores) {
      return false;
    }

    const ok = await confirmAction(
      'A shared planner state link was opened. Restore this shared data onto this device? Existing data will be replaced.',
      'Share & Sync Across Devices',
      'Restore Shared State'
    );
    if (!ok) return false;

    await clearAllStores();
    for (const storeName of STORE_NAMES) {
      const list = parsed.stores[storeName];
      if (!Array.isArray(list) || !list.length) continue;
      await putBulk(storeName, list);
    }
    showToast('Shared planner state synced!');
    return true;
  } catch {
    history.replaceState(null, '', window.location.pathname + window.location.search);
    return false;
  }
}
