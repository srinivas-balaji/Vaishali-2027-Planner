/* ==========================================================================
   Vaishali's 2027 Planner — Self-Care Corner Module
   ========================================================================== */

import { getAll, getById, saveRecord, getSettings, updateSettings } from './storage.js';
import { escapeHtml, getTodayISO, formatDateLong, showToast } from './utils.js';
import { icon } from './icons.js';
import { renderWaterGlassSVG, renderOpenBookSVG } from './charts.js';

const DEFAULT_CHECKLIST = [
  'Morning skincare & SPF',
  '10 mins gentle stretching or walk',
  'Screen-free tea or quiet break',
  'Evening skincare & wind-down',
];

let selectedDate = null;
let scAnimateWater = false;
let scAnimateBook = false;

export async function renderSelfCare(container) {
  const settings = await getSettings();
  const todayISO = getTodayISO();
  if (!selectedDate) selectedDate = todayISO;

  const [logRec, journalEntries] = await Promise.all([
    getById('selfCareLogs', selectedDate),
    getAll('journalEntries'),
  ]);

  const log = logRec || {
    id: selectedDate,
    waterCount: 0,
    checklist: DEFAULT_CHECKLIST.map((label) => ({ label, done: false })),
    readingBook: '',
    readingMinutes: 0,
    routineNotes: '',
    monthlyGoals: '',
  };

  const target = Number(settings.waterTarget) || 8;
  const waterPct = Math.min(100, Math.round(((log.waterCount || 0) / target) * 100));

  // Mood overview from real journal entries
  const moodCounts = new Map();
  journalEntries.forEach((j) => {
    if (j.mood) moodCounts.set(j.mood, (moodCounts.get(j.mood) || 0) + 1);
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Self-Care Corner</h1>
        <p class="page-header-subtitle">Nourish your mind, body &amp; spirit • ${formatDateLong(selectedDate)}</p>
      </div>
      <div class="page-actions">
        <input type="date" class="form-control" id="sc-date" value="${selectedDate}" style="max-width:170px;">
      </div>
    </div>

    <div class="grid-2" style="margin-bottom:20px;">
      <!-- Water Intake Tracker -->
      <div class="card card-blush">
        <div class="card-header">
          <h2 class="card-title">${icon('droplet', 18)} Water Intake</h2>
          <span class="badge badge-sage">${log.waterCount || 0} / ${target} glasses</span>
        </div>
        <div style="display:flex;align-items:center;gap:22px;flex-wrap:wrap;">
          ${renderWaterGlassSVG(waterPct, scAnimateWater)}
          <div style="flex:1;min-inline-size:170px;">
            <div style="display:flex;gap:10px;align-items:center;margin-bottom:12px;">
              <button type="button" class="btn btn-secondary btn-sm" id="sc-water-minus">-1 Glass</button>
              <button type="button" class="btn btn-primary btn-sm" id="sc-water-plus">+1 Glass</button>
            </div>
            <div style="display:flex;align-items:center;gap:8px;font-size:0.85rem;">
              <label for="sc-water-target">Daily target:</label>
              <input type="number" id="sc-water-target" min="1" max="20" value="${target}" class="form-control" style="max-width:74px;min-block-size:36px;">
              <span>glasses</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Daily Self-Care Checklist -->
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">${icon('heart', 18)} Daily Self-Care Checklist</h2>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-bottom:12px;">
          ${(log.checklist || []).map((item, idx) => `
            <div class="item-row ${item.done ? 'is-done' : ''}" style="padding:8px 12px;align-items:center;">
              <button type="button" class="check-circle ${item.done ? 'checked' : ''}" data-sc-toggle="${idx}" aria-label="Toggle ${escapeHtml(item.label)}">
                ${item.done ? icon('check', 13) : ''}
              </button>
              <span class="item-title" style="flex:1;">${escapeHtml(item.label)}</span>
              <button type="button" class="btn-icon btn-sm" data-sc-del="${idx}" aria-label="Remove item">${icon('x', 14)}</button>
            </div>
          `).join('')}
        </div>
        <form id="sc-add-item-form" style="display:flex;gap:8px;">
          <input type="text" class="form-control" id="sc-new-item" placeholder="Add self-care ritual...">
          <button type="submit" class="btn btn-soft btn-sm">Add</button>
        </form>
      </div>
    </div>

    <div class="grid-3">
      <!-- Reading Tracker -->
      <div class="card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px;">
          <h3 class="card-title">${icon('bookOpen', 18)} Reading Tracker</h3>
          ${renderOpenBookSVG(log.readingMinutes || 0, scAnimateBook)}
        </div>
        <div class="form-grid" style="gap:10px;">
          <div class="form-group">
            <label class="form-label" for="sc-book">Currently Reading</label>
            <input class="form-control" id="sc-book" value="${escapeHtml(log.readingBook || '')}" placeholder="Book title...">
          </div>
          <div class="form-group">
            <label class="form-label" for="sc-mins">Minutes / Pages Today</label>
            <input class="form-control" id="sc-mins" type="number" min="0" value="${log.readingMinutes || 0}">
          </div>
        </div>
      </div>

      <!-- Personal Care Routines & Monthly Goals -->
      <div class="card">
        <h3 class="card-title" style="margin-bottom:12px;">Routines &amp; Monthly Goals</h3>
        <div class="form-grid" style="gap:10px;">
          <textarea class="form-control" id="sc-routine" rows="2" placeholder="Evening skincare, haircare, or spa ritual...">${escapeHtml(log.routineNotes || '')}</textarea>
          <textarea class="form-control" id="sc-monthly" rows="2" placeholder="This month's self-care focus...">${escapeHtml(log.monthlyGoals || '')}</textarea>
        </div>
      </div>

      <!-- Mood Overview -->
      <div class="card card-peach">
        <h3 class="card-title" style="margin-bottom:12px;">Mood Overview</h3>
        ${moodCounts.size ? `
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            ${Array.from(moodCounts.entries()).map(([m, c]) => `<span class="badge">${escapeHtml(m)}: ${c}</span>`).join('')}
          </div>
        ` : '<p class="muted">Log moods in your Journal to see your emotional rhythm here.</p>'}
        <p class="muted" style="font-size:0.74rem;margin-top:14px;">
          Note: Self-care tracking is for personal mindfulness and reflection only, not medical advice.
        </p>
      </div>
    </div>

    <div style="margin-top:16px;display:flex;justify-content:flex-end;">
      <button type="button" class="btn btn-primary" id="sc-save-btn">Save Self-Care Log</button>
    </div>
  `;

  scAnimateWater = false;
  scAnimateBook = false;

  const persist = async (quiet = false) => {
    await saveRecord('selfCareLogs', {
      ...log,
      id: selectedDate,
      readingBook: container.querySelector('#sc-book').value.trim(),
      readingMinutes: Number(container.querySelector('#sc-mins').value) || 0,
      routineNotes: container.querySelector('#sc-routine').value,
      monthlyGoals: container.querySelector('#sc-monthly').value,
    });
    if (!quiet) showToast('Self-care log saved');
  };

  container.querySelector('#sc-date').addEventListener('change', (e) => {
    if (e.target.value) { selectedDate = e.target.value; renderSelfCare(container); }
  });

  container.querySelector('#sc-water-minus').addEventListener('click', async () => {
    log.waterCount = Math.max(0, (log.waterCount || 0) - 1);
    await persist(true);
    renderSelfCare(container);
  });

  container.querySelector('#sc-water-plus').addEventListener('click', async () => {
    scAnimateWater = true;
    log.waterCount = (log.waterCount || 0) + 1;
    await persist(true);
    renderSelfCare(container);
  });

  container.querySelector('#sc-water-target').addEventListener('change', async (e) => {
    const val = Math.max(1, Math.min(20, Number(e.target.value) || 8));
    await updateSettings({ waterTarget: val });
    showToast('Water target updated');
    renderSelfCare(container);
  });

  container.querySelectorAll('[data-sc-toggle]').forEach((b) => {
    b.addEventListener('click', async () => {
      const idx = Number(b.dataset.scToggle);
      log.checklist[idx].done = !log.checklist[idx].done;
      await persist(true);
      renderSelfCare(container);
    });
  });

  container.querySelectorAll('[data-sc-del]').forEach((b) => {
    b.addEventListener('click', async () => {
      const idx = Number(b.dataset.scDel);
      log.checklist.splice(idx, 1);
      await persist(true);
      renderSelfCare(container);
    });
  });

  container.querySelector('#sc-add-item-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = container.querySelector('#sc-new-item').value.trim();
    if (!val) return;
    log.checklist.push({ label: val, done: false });
    await persist(true);
    renderSelfCare(container);
  });

  container.querySelector('#sc-save-btn').addEventListener('click', () => {
    scAnimateBook = true;
    persist(false).then(() => renderSelfCare(container));
  });
}
