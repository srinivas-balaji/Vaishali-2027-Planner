/* ==========================================================================
   2027 Planner — Daily Photo Calendar (Offline IndexedDB + Collage Export)
   ========================================================================== */

import { getAll, saveRecord, deleteRecord, putBulk } from './storage.js';
import {
  escapeHtml, getTodayISO, addDaysISO, daysInMonth, formatMonthYear,
  formatDateLong, parseISODate, openModal, closeModal, confirmAction,
  showToast, compressImageFile
} from './utils.js';
import { icon } from './icons.js';

let photoState = {
  year: new Date().getFullYear() === 2027 ? 2027 : new Date().getFullYear(),
  month: new Date().getMonth(),
};

const activePhotoUrls = [];
function clearPhotoUrls() {
  while (activePhotoUrls.length) URL.revokeObjectURL(activePhotoUrls.pop());
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

function computePhotoStreaks(dateSet, todayISO) {
  let current = 0;
  let cursor = todayISO;
  for (let i = 0; i < 730; i++) {
    if (dateSet.has(cursor)) {
      current++;
      cursor = addDaysISO(cursor, -1);
    } else if (i === 0) {
      cursor = addDaysISO(cursor, -1);
    } else {
      break;
    }
  }

  const sorted = Array.from(dateSet).sort();
  let best = 0;
  let run = 0;
  let prev = null;
  for (const d of sorted) {
    if (prev && addDaysISO(prev, 1) === d) run++;
    else run = 1;
    if (run > best) best = run;
    prev = d;
  }
  return { current, best: Math.max(best, current) };
}

function openPhotoModal(dateISO, existing = null, onDone) {
  let previewUrl = '';
  if (existing?.blob instanceof Blob) {
    previewUrl = URL.createObjectURL(existing.blob);
    activePhotoUrls.push(previewUrl);
  } else if (existing?.dataUrl) {
    previewUrl = existing.dataUrl;
  }

  const html = `
    <form id="photo-entry-form" class="form-grid">
      <div style="text-align:center;">
        ${previewUrl
          ? `<img id="ph-preview" src="${previewUrl}" alt="Photo for ${dateISO}" style="max-height:260px;width:100%;object-fit:contain;border-radius:var(--radius-md);margin-bottom:10px;">`
          : `<div id="ph-empty-box" style="padding:28px;border:1.5px dashed var(--border-medium);border-radius:var(--radius-md);margin-bottom:10px;" class="muted">No photo captured for this day yet.</div>`
        }
      </div>

      <div class="form-group">
        <label class="form-label" for="ph-file">${existing ? 'Replace Photo' : 'Choose or Take a Photo'}</label>
        <input class="form-control" id="ph-file" type="file" accept="image/*" capture="environment" style="padding:8px;">
      </div>

      <div class="form-group">
        <label class="form-label" for="ph-caption">Short Caption (optional)</label>
        <input class="form-control" id="ph-caption" maxlength="100" value="${escapeHtml(existing?.caption || '')}" placeholder="A small memory from today...">
      </div>

      <div class="dialog-footer" style="padding:0;border:0;padding-top:8px;flex-wrap:wrap;">
        ${existing ? `<button type="button" class="btn btn-danger" id="ph-del-btn" style="margin-inline-end:auto;">${icon('trash', 15)} Delete</button>` : ''}
        <button type="button" class="btn btn-secondary" id="ph-cancel-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? 'Save Changes' : 'Save Photo'}</button>
      </div>
    </form>
  `;

  openModal(formatDateLong(dateISO), html, (body) => {
    const fileInput = body.querySelector('#ph-file');
    let pendingBlob = existing?.blob || null;

    fileInput.addEventListener('change', async () => {
      const f = fileInput.files?.[0];
      if (!f) return;
      try {
        pendingBlob = await compressImageFile(f, 1200, 0.85);
        const url = URL.createObjectURL(pendingBlob);
        activePhotoUrls.push(url);
        const existingImg = body.querySelector('#ph-preview');
        const emptyBox = body.querySelector('#ph-empty-box');
        if (existingImg) {
          existingImg.src = url;
        } else if (emptyBox) {
          const img = document.createElement('img');
          img.id = 'ph-preview';
          img.src = url;
          img.style.cssText = 'max-height:260px;width:100%;object-fit:contain;border-radius:var(--radius-md);margin-bottom:10px;';
          emptyBox.replaceWith(img);
        }
      } catch (err) {
        showToast(err.message || 'Could not process photo', 'error');
      }
    });

    body.querySelector('#ph-cancel-btn').addEventListener('click', closeModal);

    body.querySelector('#ph-del-btn')?.addEventListener('click', async () => {
      closeModal();
      if (await confirmAction(`Delete photo for ${dateISO}?`, 'Delete Photo')) {
        await deleteRecord('photoDiary', dateISO);
        showToast('Photo removed');
        if (onDone) onDone();
      }
    });

    body.querySelector('#photo-entry-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!pendingBlob && !existing?.dataUrl) {
        showToast('Please select a photo first');
        return;
      }
      await saveRecord('photoDiary', {
        ...(existing || {}),
        id: dateISO,
        date: dateISO,
        blob: pendingBlob || existing?.blob,
        caption: body.querySelector('#ph-caption').value.trim(),
      });
      closeModal();
      showToast('Photo saved!');
      if (onDone) onDone();
    });
  });
}

async function downloadMonthCollage(year, month, monthPhotos) {
  if (!monthPhotos.length) {
    showToast('Add at least one photo this month to create a collage.');
    return;
  }

  const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(monthPhotos.length))));
  const rows = Math.ceil(monthPhotos.length / cols);
  const cellSize = 320;
  const gap = 16;
  const headerH = 88;
  const pad = 28;

  const canvas = document.createElement('canvas');
  canvas.width = pad * 2 + cols * cellSize + (cols - 1) * gap;
  canvas.height = headerH + pad + rows * cellSize + (rows - 1) * gap + pad;

  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#FFF9F2';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#4A3837';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${formatMonthYear(year, month)} — Photo Diary`, canvas.width / 2, 54);

  const loadImg = (rec) => new Promise((resolve) => {
    const img = new Image();
    const url = rec.blob instanceof Blob ? URL.createObjectURL(rec.blob) : rec.dataUrl;
    img.onload = () => {
      if (rec.blob instanceof Blob) URL.revokeObjectURL(url);
      resolve({ img, rec });
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });

  const loaded = (await Promise.all(monthPhotos.map(loadImg))).filter(Boolean);
  loaded.forEach((item, idx) => {
    const c = idx % cols;
    const r = Math.floor(idx / cols);
    const x = pad + c * (cellSize + gap);
    const y = headerH + r * (cellSize + gap);

    // Center-crop square
    const iw = item.img.width;
    const ih = item.img.height;
    const side = Math.min(iw, ih);
    const sx = (iw - side) / 2;
    const sy = (ih - side) / 2;

    ctx.drawImage(item.img, sx, sy, side, side, x, y, cellSize, cellSize);

    // Day badge
    ctx.fillStyle = 'rgba(0,0,0,0.52)';
    ctx.fillRect(x + 10, y + 10, 42, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(item.rec.date.slice(8, 10), x + 31, y + 30);
  });

  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `photo-collage-${year}-${String(month + 1).padStart(2, '0')}.png`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Month collage downloaded!');
  }, 'image/png');
}

async function exportPhotosOnlyJSON() {
  const all = await getAll('photoDiary');
  const serialized = await Promise.all(all.map(async (r) => {
    if (r.blob instanceof Blob) {
      const dataUrl = await blobToDataUrl(r.blob);
      const { blob, ...rest } = r;
      return { ...rest, dataUrl };
    }
    return r;
  }));
  const blob = new Blob([JSON.stringify({ app: '2027 Photo Diary', schemaVersion: 1, exportedAt: new Date().toISOString(), photos: serialized }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `photo-diary-backup-${getTodayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('Photo Diary backup exported');
}

async function importPhotosOnlyJSON(file, onDone) {
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    if (!parsed || !Array.isArray(parsed.photos)) {
      showToast('Invalid Photo Diary backup file', 'error');
      return;
    }
    if (!await confirmAction(`Import ${parsed.photos.length} photo(s) into your Photo Diary? Matching dates will be updated.`, 'Import Photo Backup', 'Import')) {
      return;
    }
    const records = await Promise.all(parsed.photos.map(async (p) => {
      if (p.dataUrl && !(p.blob instanceof Blob)) {
        const blob = await dataUrlToBlob(p.dataUrl);
        const { dataUrl, ...rest } = p;
        return { ...rest, blob };
      }
      return p;
    }));
    await putBulk('photoDiary', records);
    showToast('Photos restored!');
    if (onDone) onDone();
  } catch {
    showToast('Could not import backup JSON', 'error');
  }
}

export async function renderPhotos(container) {
  clearPhotoUrls();
  const photos = await getAll('photoDiary');
  const todayISO = getTodayISO();

  const byDate = new Map(photos.map((p) => [p.date || p.id, p]));
  const dateSet = new Set(byDate.keys());
  const streaks = computePhotoStreaks(dateSet, todayISO);

  const monthPrefix = `${photoState.year}-${String(photoState.month + 1).padStart(2, '0')}`;
  const totalDays = daysInMonth(photoState.year, photoState.month);
  const monthPhotos = photos
    .filter((p) => (p.date || p.id).startsWith(monthPrefix))
    .sort((a, b) => (a.date || a.id).localeCompare(b.date || b.id));
  const monthPct = Math.round((monthPhotos.length / totalDays) * 100);

  const firstISO = `${monthPrefix}-01`;
  const firstDow = parseISODate(firstISO).getUTCDay(); // 0=Sun..6=Sat

  let cellsHtml = '';
  for (let i = 0; i < firstDow; i++) {
    cellsHtml += '<div class="photo-day-cell is-empty-slot"></div>';
  }
  for (let d = 1; d <= totalDays; d++) {
    const iso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
    const rec = byDate.get(iso);
    let src = '';
    if (rec?.blob instanceof Blob) {
      src = URL.createObjectURL(rec.blob);
      activePhotoUrls.push(src);
    } else if (rec?.dataUrl) {
      src = rec.dataUrl;
    }
    const isTodayNudge = iso === todayISO && !rec;
    cellsHtml += `
      <button type="button" class="photo-day-cell ${rec ? 'has-photo' : ''} ${isTodayNudge ? 'is-today-nudge' : ''}"
        data-photo-day="${iso}" title="${rec?.caption ? escapeHtml(rec.caption) : iso}">
        ${src ? `<img src="${src}" alt="${escapeHtml(rec?.caption || iso)}">` : '<span class="photo-day-plus">+</span>'}
        <span class="photo-day-num">${d}</span>
      </button>
    `;
  }

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Daily Photo Diary</h1>
        <p class="page-header-subtitle">One photo a day — stored offline in IndexedDB</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary btn-sm" id="ph-collage-btn">${icon('download', 15)} Download Month Collage</button>
        <button type="button" class="btn btn-secondary btn-sm" id="ph-export-btn">Export .json</button>
        <label class="btn btn-soft btn-sm" style="cursor:pointer;">
          Import .json
          <input type="file" id="ph-import-input" accept=".json,application/json" hidden>
        </label>
      </div>
    </div>

    <!-- Consistency Stats Bar -->
    <div class="grid-3" style="margin-bottom:20px;">
      <div class="card card-blush">
        <div class="muted">Current Streak</div>
        <div style="font-family:var(--font-serif);font-size:1.85rem;font-weight:700;">${streaks.current} <span class="muted" style="font-size:0.9rem;">days</span></div>
      </div>
      <div class="card">
        <div class="muted">Longest Streak</div>
        <div style="font-family:var(--font-serif);font-size:1.85rem;font-weight:700;">${streaks.best} <span class="muted" style="font-size:0.9rem;">days</span></div>
      </div>
      <div class="card card-peach">
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="muted">Monthly Progress</span>
          <strong>${monthPhotos.length} / ${totalDays}</strong>
        </div>
        <div class="progress-bar-track" style="margin-top:10px;"><div class="progress-bar-fill" style="width:${monthPct}%;"></div></div>
        <div class="muted" style="font-size:0.75rem;margin-top:4px;">${monthPhotos.length} days captured (${monthPct}%)</div>
      </div>
    </div>

    <!-- Month Switcher & 7-Column Grid -->
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
        <button type="button" class="btn-icon" id="ph-prev-m" aria-label="Previous month">${icon('chevronLeft', 18)}</button>
        <h2>${formatMonthYear(photoState.year, photoState.month)}</h2>
        <button type="button" class="btn-icon" id="ph-next-m" aria-label="Next month">${icon('chevronRight', 18)}</button>
      </div>

      <div class="photo-cal-grid" style="margin-bottom:6px;text-align:center;font-size:0.75rem;font-weight:700;color:var(--text-muted);">
        <div>Sun</div><div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div><div>Fri</div><div>Sat</div>
      </div>
      <div class="photo-cal-grid">${cellsHtml}</div>
    </div>
  `;

  container.querySelector('#ph-prev-m')?.addEventListener('click', () => {
    if (photoState.month === 0) { photoState.month = 11; photoState.year--; } else photoState.month--;
    renderPhotos(container);
  });
  container.querySelector('#ph-next-m')?.addEventListener('click', () => {
    if (photoState.month === 11) { photoState.month = 0; photoState.year++; } else photoState.month++;
    renderPhotos(container);
  });
  container.querySelector('#ph-collage-btn')?.addEventListener('click', () => downloadMonthCollage(photoState.year, photoState.month, monthPhotos));
  container.querySelector('#ph-export-btn')?.addEventListener('click', exportPhotosOnlyJSON);
  container.querySelector('#ph-import-input')?.addEventListener('change', (e) => {
    const f = e.target.files?.[0];
    if (f) importPhotosOnlyJSON(f, () => renderPhotos(container));
    e.target.value = '';
  });

  container.querySelectorAll('[data-photo-day]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const iso = btn.dataset.photoDay;
      openPhotoModal(iso, byDate.get(iso) || null, () => renderPhotos(container));
    });
  });
}
