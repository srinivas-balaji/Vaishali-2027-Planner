/* ==========================================================================
   Vaishali's 2027 Planner — Personal Journal Module (Paper Editor + Auto-Save)
   ========================================================================== */

import { getAll, saveRecord, deleteRecord } from './storage.js';
import {
  escapeHtml, getTodayISO, formatDateLong, formatDateShort,
  confirmAction, showToast, uid
} from './utils.js';
import { icon } from './icons.js';

export const MOODS = [
  { id: 'Happy', emoji: '😊' },
  { id: 'Excited', emoji: '🤩' },
  { id: 'Calm', emoji: '😌' },
  { id: 'Loved', emoji: '🥰' },
  { id: 'Grateful', emoji: '🙏' },
  { id: 'Neutral', emoji: '😐' },
  { id: 'Tired', emoji: '😴' },
  { id: 'Sad', emoji: '😔' },
  { id: 'Anxious', emoji: '😟' },
];

let journalState = {
  selectedId: null,
  search: '',
  moodFilter: 'all',
  saveTimer: null,
};

export async function renderJournal(container) {
  const entries = (await getAll('journalEntries')).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const todayISO = getTodayISO();

  const filtered = entries.filter((e) => {
    if (journalState.moodFilter !== 'all' && e.mood !== journalState.moodFilter) return false;
    if (journalState.search) {
      const q = journalState.search.toLowerCase();
      const hay = `${e.title || ''} ${e.content || ''} ${e.gratitude || ''} ${(e.threeGood || []).join(' ')} ${(e.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  let active = entries.find((e) => e.id === journalState.selectedId) || filtered[0] || null;

  const editorData = active || {
    id: null,
    date: todayISO,
    title: '',
    mood: 'Calm',
    content: '',
    gratitude: '',
    threeGood: ['', '', ''],
    reflection: '',
    tags: [],
    isFavourite: false,
  };

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Personal Journal</h1>
        <p class="page-header-subtitle">Your quiet paper sanctuary — thoughts auto-save as you write</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" id="j-new-btn">${icon('plus', 16)} New Entry</button>
      </div>
    </div>

    <div class="grid-2" style="grid-template-columns:minmax(240px, 310px) minmax(0, 1fr);align-items:start;">
      <!-- Entries Sidebar List -->
      <div class="card" style="padding:14px;">
        <div class="form-grid" style="gap:8px;margin-bottom:12px;">
          <input type="search" class="form-control" id="j-search" value="${escapeHtml(journalState.search)}" placeholder="Search memories, tags...">
          <select class="form-control" id="j-mood-filter" aria-label="Filter by mood">
            <option value="all" ${journalState.moodFilter === 'all' ? 'selected' : ''}>All Moods</option>
            ${MOODS.map((m) => `<option value="${m.id}" ${journalState.moodFilter === m.id ? 'selected' : ''}>${m.emoji} ${m.id}</option>`).join('')}
          </select>
        </div>
        <div id="j-entries-list" style="display:flex;flex-direction:column;gap:8px;max-height:520px;overflow-y:auto;">
          ${filtered.length ? filtered.map((e) => `
            <button type="button" data-j-select="${e.id}" class="item-row ${active?.id === e.id ? 'card-blush' : ''}"
              style="text-align:left;width:100%;padding:10px 12px;border-color:${active?.id === e.id ? 'var(--dusty-rose-deep)' : 'var(--border-subtle)'};">
              <div style="flex:1;min-inline-size:0;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <span class="muted" style="font-size:0.75rem;">${formatDateShort(e.date)}</span>
                  <span>${e.isFavourite ? '⭐' : ''} ${MOODS.find((m) => m.id === e.mood)?.emoji || '🌸'}</span>
                </div>
                <div style="font-weight:700;font-size:0.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${escapeHtml(e.title || 'Untitled Entry')}
                </div>
                <div class="muted" style="font-size:0.78rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${escapeHtml(e.content || 'Empty page...')}
                </div>
              </div>
            </button>
          `).join('') : '<p class="muted" style="padding:12px;text-align:center;">No journal entries yet. Start writing on the right!</p>'}
        </div>
      </div>

      <!-- Paper Journal Editor -->
      <div class="journal-paper">
        <img src="./assets/illustrations/peony-sprig.svg" alt="" class="journal-corner-art">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:16px;position:relative;z-index:1;">
          <div style="display:flex;align-items:center;gap:10px;">
            <input type="date" class="form-control" id="j-date" value="${escapeHtml(editorData.date)}" style="max-width:165px;">
            <span class="badge badge-sage" id="j-save-status">Ready</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <button type="button" class="btn btn-soft btn-sm" id="j-fav-btn" aria-pressed="${editorData.isFavourite ? 'true' : 'false'}">
              ${editorData.isFavourite ? '⭐ Favourite Memory' : '☆ Mark Favourite'}
            </button>
            ${active ? `<button type="button" class="btn-icon" id="j-del-btn" aria-label="Delete entry">${icon('trash', 16)}</button>` : ''}
          </div>
        </div>

        <div class="form-grid" style="position:relative;z-index:1;">
          <input type="text" class="form-control" id="j-title" value="${escapeHtml(editorData.title || '')}"
            placeholder="Title your page (e.g., A peaceful Sunday morning)..."
            style="font-family:var(--font-serif);font-size:1.45rem;font-weight:600;border:none;border-bottom:1px solid var(--border-medium);border-radius:0;background:transparent;padding-inline:0;">

          <div>
            <span class="form-label" style="display:block;margin-bottom:8px;">How are you feeling?</span>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${MOODS.map((m) => `
                <button type="button" class="pill-tab ${editorData.mood === m.id ? 'active' : ''}" data-j-mood="${m.id}" style="min-block-size:34px;padding:0 12px;font-size:0.82rem;">
                  ${m.emoji} ${m.id}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="j-content">Dear Diary...</label>
            <textarea class="form-control" id="j-content" rows="7" placeholder="Pour your heart out here..."
              style="background:transparent;line-height:32px;">${escapeHtml(editorData.content || '')}</textarea>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="j-gratitude">Gratitude</label>
              <textarea class="form-control" id="j-gratitude" rows="3" placeholder="Today I am grateful for...">${escapeHtml(editorData.gratitude || '')}</textarea>
            </div>
            <div class="form-group">
              <label class="form-label" for="j-reflection">Daily Reflection</label>
              <textarea class="form-control" id="j-reflection" rows="3" placeholder="What did I learn or notice today?">${escapeHtml(editorData.reflection || '')}</textarea>
            </div>
          </div>

          <div class="form-group">
            <span class="form-label">Three Good Things Today</span>
            <div class="form-grid" style="gap:8px;">
              ${[0, 1, 2].map((i) => `
                <input type="text" class="form-control j-good" data-idx="${i}" value="${escapeHtml(editorData.threeGood?.[i] || '')}" placeholder="${i + 1}. Something good...">
              `).join('')}
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="j-tags">Tags (comma-separated)</label>
            <input type="text" class="form-control" id="j-tags" value="${escapeHtml((editorData.tags || []).join(', '))}" placeholder="family, travel, self-love">
          </div>
        </div>
      </div>
    </div>
  `;

  let currentId = editorData.id;
  let currentMood = editorData.mood || 'Calm';
  let currentFav = Boolean(editorData.isFavourite);
  const statusEl = container.querySelector('#j-save-status');

  const persistEntry = async () => {
    const title = container.querySelector('#j-title').value.trim();
    const content = container.querySelector('#j-content').value;
    const gratitude = container.querySelector('#j-gratitude').value;
    const reflection = container.querySelector('#j-reflection').value;
    const threeGood = Array.from(container.querySelectorAll('.j-good')).map((el) => el.value.trim());
    const tags = container.querySelector('#j-tags').value.split(',').map((s) => s.trim()).filter(Boolean);
    const date = container.querySelector('#j-date').value || todayISO;

    if (!title && !content && !gratitude && !reflection && threeGood.every((x) => !x)) {
      return;
    }

    if (!currentId) currentId = uid('jrn');
    journalState.selectedId = currentId;

    await saveRecord('journalEntries', {
      id: currentId,
      date,
      title: title || formatDateLong(date),
      mood: currentMood,
      content,
      gratitude,
      threeGood,
      reflection,
      tags,
      isFavourite: currentFav,
    });
    if (statusEl) statusEl.textContent = 'Saved ✓';

    // Refresh left entries list without disturbing editor focus
    const listEl = container.querySelector('#j-entries-list');
    if (listEl) {
      const fresh = (await getAll('journalEntries')).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      listEl.innerHTML = fresh.map((e) => `
        <button type="button" data-j-select="${e.id}" class="item-row ${currentId === e.id ? 'card-blush' : ''}"
          style="text-align:left;width:100%;padding:10px 12px;border-color:${currentId === e.id ? 'var(--dusty-rose-deep)' : 'var(--border-subtle)'};">
          <div style="flex:1;min-inline-size:0;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
              <span class="muted" style="font-size:0.75rem;">${formatDateShort(e.date)}</span>
              <span>${e.isFavourite ? '⭐' : ''} ${MOODS.find((m) => m.id === e.mood)?.emoji || '🌸'}</span>
            </div>
            <div style="font-weight:700;font-size:0.92rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${escapeHtml(e.title || 'Untitled Entry')}
            </div>
            <div class="muted" style="font-size:0.78rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${escapeHtml(e.content || 'Empty page...')}
            </div>
          </div>
        </button>
      `).join('');
      listEl.querySelectorAll('[data-j-select]').forEach((btn) => {
        btn.addEventListener('click', () => {
          journalState.selectedId = btn.dataset.jSelect;
          renderJournal(container);
        });
      });
    }
  };

  const scheduleSave = () => {
    if (statusEl) statusEl.textContent = 'Saving...';
    clearTimeout(journalState.saveTimer);
    journalState.saveTimer = setTimeout(persistEntry, 550);
  };

  ['#j-date', '#j-title', '#j-content', '#j-gratitude', '#j-reflection', '#j-tags'].forEach((sel) => {
    container.querySelector(sel)?.addEventListener('input', scheduleSave);
  });
  container.querySelectorAll('.j-good').forEach((el) => el.addEventListener('input', scheduleSave));

  container.querySelectorAll('[data-j-mood]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentMood = btn.dataset.jMood;
      container.querySelectorAll('[data-j-mood]').forEach((b) => b.classList.toggle('active', b === btn));
      scheduleSave();
    });
  });

  container.querySelector('#j-fav-btn')?.addEventListener('click', () => {
    currentFav = !currentFav;
    const btn = container.querySelector('#j-fav-btn');
    btn.textContent = currentFav ? '⭐ Favourite Memory' : '☆ Mark Favourite';
    btn.setAttribute('aria-pressed', String(currentFav));
    scheduleSave();
  });

  container.querySelector('#j-new-btn')?.addEventListener('click', async () => {
    clearTimeout(journalState.saveTimer);
    journalState.selectedId = uid('jrn');
    await saveRecord('journalEntries', {
      id: journalState.selectedId,
      date: todayISO,
      title: '',
      mood: 'Calm',
      content: '',
      gratitude: '',
      threeGood: ['', '', ''],
      reflection: '',
      tags: [],
      isFavourite: false,
    });
    renderJournal(container);
  });

  container.querySelectorAll('[data-j-select]').forEach((btn) => {
    btn.addEventListener('click', () => {
      journalState.selectedId = btn.dataset.jSelect;
      renderJournal(container);
    });
  });

  container.querySelector('#j-search')?.addEventListener('input', (e) => {
    journalState.search = e.target.value;
    renderJournal(container);
  });

  container.querySelector('#j-mood-filter')?.addEventListener('change', (e) => {
    journalState.moodFilter = e.target.value;
    renderJournal(container);
  });

  container.querySelector('#j-del-btn')?.addEventListener('click', async () => {
    if (!active) return;
    const ok = await confirmAction(`Delete journal entry "${active.title || active.date}"?`, 'Delete Entry');
    if (ok) {
      await deleteRecord('journalEntries', active.id);
      journalState.selectedId = null;
      showToast('Journal entry deleted');
      renderJournal(container);
    }
  });
}
