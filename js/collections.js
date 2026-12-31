/* ==========================================================================
   Vaishali's 2027 Planner — Wishlist, Bucket List & Notes / Collections
   ========================================================================== */

import { getAll, saveRecord, deleteRecord, getSettings } from './storage.js';
import {
  escapeHtml, formatDateShort, formatCurrency,
  openModal, closeModal, confirmAction, showToast, uid
} from './utils.js';
import { icon } from './icons.js';

const WISHLIST_CATEGORIES = [
  'Things to buy',
  'Places to visit',
  'Experiences to try',
  'Books to read',
  'Movies to watch',
  'Restaurants to try',
  'Personal bucket list',
];

const NOTE_COLLECTIONS = [
  'Quick notes',
  'Shopping lists',
  'Recipes',
  'Important information',
  'Random thoughts',
  'Custom',
];

let wishCat = 'all';
let noteCol = 'all';
let noteSearch = '';

function openWishlistModal(existing = null, currency = 'INR') {
  const html = `
    <form id="wish-form" class="form-grid">
      <div class="form-group">
        <label class="form-label" for="w-title">Title *</label>
        <input class="form-control" id="w-title" required value="${escapeHtml(existing?.title || '')}" placeholder="e.g., Sunset boat ride in Udaipur" autofocus>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="w-cat">Collection</label>
          <select class="form-control" id="w-cat">
            ${WISHLIST_CATEGORIES.map((c) => `<option value="${c}" ${existing?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="w-prio">Priority</label>
          <select class="form-control" id="w-prio">
            <option value="High" ${existing?.priority === 'High' ? 'selected' : ''}>High</option>
            <option value="Medium" ${(!existing?.priority || existing?.priority === 'Medium') ? 'selected' : ''}>Medium</option>
            <option value="Low" ${existing?.priority === 'Low' ? 'selected' : ''}>Low</option>
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="w-date">Target Date</label>
          <input class="form-control" id="w-date" type="date" value="${escapeHtml(existing?.targetDate || '')}">
        </div>
        <div class="form-group">
          <label class="form-label" for="w-cost">Estimated Cost (${currency})</label>
          <input class="form-control" id="w-cost" type="number" step="0.01" min="0" value="${existing?.estimatedCost || ''}" placeholder="Optional">
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="w-desc">Description</label>
        <textarea class="form-control" id="w-desc" rows="3" placeholder="Why I'd love this...">${escapeHtml(existing?.description || '')}</textarea>
      </div>
      <div class="dialog-footer" style="padding:0;border:0;padding-top:8px;">
        <button type="button" class="btn btn-secondary" id="w-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? 'Save' : 'Add Item'}</button>
      </div>
    </form>
  `;
  openModal(existing ? 'Edit Wishlist Item' : 'Add to Wishlist / Bucket List', html, (body) => {
    body.querySelector('#w-cancel').addEventListener('click', closeModal);
    body.querySelector('#wish-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveRecord('wishlist', {
        ...(existing || {}),
        id: existing?.id || uid('wsh'),
        title: body.querySelector('#w-title').value.trim(),
        category: body.querySelector('#w-cat').value,
        priority: body.querySelector('#w-prio').value,
        targetDate: body.querySelector('#w-date').value,
        estimatedCost: body.querySelector('#w-cost').value ? Number(body.querySelector('#w-cost').value) : null,
        description: body.querySelector('#w-desc').value.trim(),
        completed: existing?.completed || false,
      });
      closeModal();
      showToast('Wishlist updated');
      const viewEl = document.getElementById('view-container');
      if (viewEl && window.location.hash.includes('wishlist')) renderWishlist(viewEl);
    });
  });
}

export async function renderWishlist(container) {
  const [items, settings] = await Promise.all([getAll('wishlist'), getSettings()]);
  const filtered = items.filter((i) => wishCat === 'all' || i.category === wishCat);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Wishlist &amp; Bucket List</h1>
        <p class="page-header-subtitle">Curate experiences, books, places &amp; little luxuries for 2027</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" id="add-wish-btn">${icon('plus', 16)} Add Item</button>
      </div>
    </div>

    <div class="pill-tabs" style="margin-bottom:18px;">
      <button type="button" class="pill-tab ${wishCat === 'all' ? 'active' : ''}" data-w-cat="all">All (${items.length})</button>
      ${WISHLIST_CATEGORIES.map((c) => `
        <button type="button" class="pill-tab ${wishCat === c ? 'active' : ''}" data-w-cat="${c}">${c}</button>
      `).join('')}
    </div>

    ${filtered.length ? `
      <div class="grid-auto">
        ${filtered.map((item) => `
          <div class="card ${item.completed ? 'is-done' : ''}" style="${item.completed ? 'opacity:0.72;' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <button type="button" class="check-circle ${item.completed ? 'checked' : ''}" data-toggle-wish="${item.id}" aria-label="Mark completed">
                ${item.completed ? icon('check', 14) : ''}
              </button>
              <div style="flex:1;min-inline-size:0;">
                <strong style="${item.completed ? 'text-decoration:line-through;' : ''}">${escapeHtml(item.title)}</strong>
                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">
                  <span class="badge badge-peach">${escapeHtml(item.category)}</span>
                  <span class="badge">${escapeHtml(item.priority || 'Medium')}</span>
                </div>
              </div>
              <div style="display:flex;gap:2px;">
                <button type="button" class="btn-icon btn-sm" data-edit-wish="${item.id}" aria-label="Edit">${icon('edit', 14)}</button>
                <button type="button" class="btn-icon btn-sm" data-del-wish="${item.id}" aria-label="Delete">${icon('trash', 14)}</button>
              </div>
            </div>
            ${item.description ? `<p style="font-size:0.88rem;margin-top:10px;">${escapeHtml(item.description)}</p>` : ''}
            <div class="muted" style="font-size:0.78rem;margin-top:10px;display:flex;justify-content:space-between;">
              <span>${item.targetDate ? `Target: ${formatDateShort(item.targetDate)}` : ''}</span>
              <span>${item.estimatedCost ? formatCurrency(item.estimatedCost, settings.currency) : ''}</span>
            </div>
          </div>
        `).join('')}
      </div>
    ` : `
      <div class="card empty-state">
        <img src="./assets/illustrations/empty-bloom.svg" alt="" class="empty-state-art">
        <h3>Nothing here yet</h3>
        <p class="muted">Add a place to visit, book to read, or dream experience.</p>
      </div>
    `}
  `;

  container.querySelector('#add-wish-btn')?.addEventListener('click', () => openWishlistModal(null, settings.currency));
  container.querySelectorAll('[data-w-cat]').forEach((b) => {
    b.addEventListener('click', () => { wishCat = b.dataset.wCat; renderWishlist(container); });
  });
  container.querySelectorAll('[data-toggle-wish]').forEach((b) => {
    b.addEventListener('click', async () => {
      const it = items.find((x) => x.id === b.dataset.toggleWish);
      if (it) { await saveRecord('wishlist', { ...it, completed: !it.completed }); renderWishlist(container); }
    });
  });
  container.querySelectorAll('[data-edit-wish]').forEach((b) => {
    b.addEventListener('click', () => {
      const it = items.find((x) => x.id === b.dataset.editWish);
      if (it) openWishlistModal(it, settings.currency);
    });
  });
  container.querySelectorAll('[data-del-wish]').forEach((b) => {
    b.addEventListener('click', async () => {
      const it = items.find((x) => x.id === b.dataset.delWish);
      if (it && await confirmAction(`Delete "${it.title}"?`, 'Delete Wishlist Item')) {
        await deleteRecord('wishlist', it.id);
        showToast('Item deleted');
        renderWishlist(container);
      }
    });
  });
}

function openNoteModal(existing = null) {
  const html = `
    <form id="note-form" class="form-grid">
      <div class="form-group">
        <label class="form-label" for="n-title">Title *</label>
        <input class="form-control" id="n-title" required value="${escapeHtml(existing?.title || '')}" placeholder="e.g., Masala Chai Recipe" autofocus>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="n-col">Collection</label>
          <select class="form-control" id="n-col">
            ${NOTE_COLLECTIONS.map((c) => `<option value="${c}" ${existing?.collection === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="n-tags">Tags (comma-separated)</label>
          <input class="form-control" id="n-tags" value="${escapeHtml((existing?.tags || []).join(', '))}" placeholder="home, gift, idea">
        </div>
      </div>
      <div class="form-group">
        <label class="form-label" for="n-body">Content</label>
        <textarea class="form-control" id="n-body" rows="6" placeholder="Write your note...">${escapeHtml(existing?.content || '')}</textarea>
      </div>
      <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
        <input type="checkbox" id="n-pin" ${existing?.pinned ? 'checked' : ''}>
        <span>Pin this note to top</span>
      </label>
      <div class="dialog-footer" style="padding:0;border:0;padding-top:8px;">
        <button type="button" class="btn btn-secondary" id="n-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Save Note</button>
      </div>
    </form>
  `;
  openModal(existing ? 'Edit Note' : 'New Note', html, (body) => {
    body.querySelector('#n-cancel').addEventListener('click', closeModal);
    body.querySelector('#note-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveRecord('notes', {
        ...(existing || {}),
        id: existing?.id || uid('not'),
        title: body.querySelector('#n-title').value.trim(),
        collection: body.querySelector('#n-col').value,
        tags: body.querySelector('#n-tags').value.split(',').map((s) => s.trim()).filter(Boolean),
        content: body.querySelector('#n-body').value,
        pinned: body.querySelector('#n-pin').checked,
      });
      closeModal();
      showToast('Note saved');
      const viewEl = document.getElementById('view-container');
      if (viewEl && window.location.hash.includes('notes')) renderNotes(viewEl);
    });
  });
}

export async function renderNotes(container) {
  const notes = (await getAll('notes')).sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return (b.updatedAt || '').localeCompare(a.updatedAt || '');
  });

  const filtered = notes.filter((n) => {
    if (noteCol !== 'all' && n.collection !== noteCol) return false;
    if (noteSearch) {
      const q = noteSearch.toLowerCase();
      const hay = `${n.title || ''} ${n.content || ''} ${(n.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Notes &amp; Collections</h1>
        <p class="page-header-subtitle">Recipes, shopping lists, important info &amp; quick thoughts</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" id="add-note-btn">${icon('plus', 16)} New Note</button>
      </div>
    </div>

    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin-bottom:16px;">
      <input type="search" class="form-control" id="note-search" value="${escapeHtml(noteSearch)}" placeholder="Search notes &amp; tags..." style="max-width:280px;">
      <div class="pill-tabs">
        <button type="button" class="pill-tab ${noteCol === 'all' ? 'active' : ''}" data-n-col="all">All</button>
        ${NOTE_COLLECTIONS.map((c) => `
          <button type="button" class="pill-tab ${noteCol === c ? 'active' : ''}" data-n-col="${c}">${c}</button>
        `).join('')}
      </div>
    </div>

    ${filtered.length ? `
      <div class="grid-auto">
        ${filtered.map((n) => `
          <div class="card ${n.pinned ? 'card-blush' : ''}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
              <div>
                <span class="badge badge-peach">${escapeHtml(n.collection || 'Quick notes')}</span>
                ${n.pinned ? '<span class="badge badge-sage">Pinned</span>' : ''}
              </div>
              <div style="display:flex;gap:2px;">
                <button type="button" class="btn-icon btn-sm" data-pin-note="${n.id}" aria-label="Pin note">${icon('pin', 14)}</button>
                <button type="button" class="btn-icon btn-sm" data-edit-note="${n.id}" aria-label="Edit note">${icon('edit', 14)}</button>
                <button type="button" class="btn-icon btn-sm" data-del-note="${n.id}" aria-label="Delete note">${icon('trash', 14)}</button>
              </div>
            </div>
            <h3 style="margin-top:8px;">${escapeHtml(n.title)}</h3>
            <p style="font-size:0.88rem;margin-top:6px;white-space:pre-line;">${escapeHtml(n.content || '')}</p>
            ${(n.tags || []).length ? `
              <div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:10px;">
                ${n.tags.map((t) => `<span class="badge">#${escapeHtml(t)}</span>`).join('')}
              </div>
            ` : ''}
          </div>
        `).join('')}
      </div>
    ` : `
      <div class="card empty-state">
        <img src="./assets/illustrations/empty-bloom.svg" alt="" class="empty-state-art">
        <h3>No notes found</h3>
        <p class="muted">Keep recipes, shopping lists, and inspiration close at hand.</p>
      </div>
    `}
  `;

  container.querySelector('#add-note-btn')?.addEventListener('click', () => openNoteModal());
  container.querySelector('#note-search')?.addEventListener('input', (e) => { noteSearch = e.target.value; renderNotes(container); });
  container.querySelectorAll('[data-n-col]').forEach((b) => {
    b.addEventListener('click', () => { noteCol = b.dataset.nCol; renderNotes(container); });
  });
  container.querySelectorAll('[data-pin-note]').forEach((b) => {
    b.addEventListener('click', async () => {
      const n = notes.find((x) => x.id === b.dataset.pinNote);
      if (n) { await saveRecord('notes', { ...n, pinned: !n.pinned }); renderNotes(container); }
    });
  });
  container.querySelectorAll('[data-edit-note]').forEach((b) => {
    b.addEventListener('click', () => {
      const n = notes.find((x) => x.id === b.dataset.editNote);
      if (n) openNoteModal(n);
    });
  });
  container.querySelectorAll('[data-del-note]').forEach((b) => {
    b.addEventListener('click', async () => {
      const n = notes.find((x) => x.id === b.dataset.delNote);
      if (n && await confirmAction(`Delete note "${n.title}"?`, 'Delete Note')) {
        await deleteRecord('notes', n.id);
        showToast('Note deleted');
        renderNotes(container);
      }
    });
  });
}
