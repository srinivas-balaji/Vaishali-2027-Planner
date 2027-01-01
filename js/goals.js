/* ==========================================================================
   Vaishali's 2027 Planner — Goals & Vision Board Module (IndexedDB Blobs)
   ========================================================================== */

import { getAll, saveRecord, deleteRecord } from './storage.js';
import {
  escapeHtml, formatDateShort, openModal, closeModal, confirmAction,
  showToast, uid, compressImageFile
} from './utils.js';
import { icon } from './icons.js';

const GOAL_CATEGORIES = ['Personal', 'Career', 'Financial', 'Travel', 'Wellness', 'Creative', 'Custom'];

let goalsState = {
  tab: 'goals', // 'goals' | 'vision'
  category: 'all',
};

const activeBlobUrls = [];
function clearBlobUrls() {
  while (activeBlobUrls.length) {
    URL.revokeObjectURL(activeBlobUrls.pop());
  }
}

function openGoalModal(existing = null) {
  const milestonesText = (existing?.milestones || []).map((m) => `${m.done ? '[x] ' : ''}${m.title}`).join('\n');
  const html = `
    <form id="goal-form" class="form-grid">
      <div class="form-group">
        <label class="form-label" for="g-title">Goal Title *</label>
        <input class="form-control" id="g-title" required value="${escapeHtml(existing?.title || '')}" placeholder="e.g., Read 24 inspiring books" autofocus>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label class="form-label" for="g-cat">Category</label>
          <select class="form-control" id="g-cat">
            ${GOAL_CATEGORIES.map((c) => `<option value="${c}" ${existing?.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label" for="g-date">Target Date</label>
          <input class="form-control" id="g-date" type="date" value="${escapeHtml(existing?.targetDate || '2027-12-31')}">
        </div>
      </div>
      <div class="form-group" id="g-custom-cat-wrap" style="${existing?.category === 'Custom' ? '' : 'display:none;'}">
        <label class="form-label" for="g-custom-cat">Custom Category Name</label>
        <input class="form-control" id="g-custom-cat" value="${escapeHtml(existing?.customCategory || '')}" placeholder="e.g., Spiritual">
      </div>
      <div class="form-group">
        <label class="form-label" for="g-progress">Progress (${existing?.progress ?? 0}%)</label>
        <input class="form-control" id="g-progress" type="range" min="0" max="100" value="${existing?.progress ?? 0}">
      </div>
      <div class="form-group">
        <label class="form-label" for="g-desc">Why this matters (Description)</label>
        <textarea class="form-control" id="g-desc" rows="2">${escapeHtml(existing?.description || '')}</textarea>
      </div>
      <div class="form-group">
        <label class="form-label" for="g-milestones">Milestones (one per line)</label>
        <textarea class="form-control" id="g-milestones" rows="3" placeholder="First milestone&#10;Second milestone">${escapeHtml(milestonesText)}</textarea>
      </div>
      <div class="dialog-footer" style="padding:0;border:0;padding-top:8px;">
        <button type="button" class="btn btn-secondary" id="g-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">${existing ? 'Save Goal' : 'Create Goal'}</button>
      </div>
    </form>
  `;

  openModal(existing ? 'Edit Goal' : 'New 2027 Goal', html, (body) => {
    const catEl = body.querySelector('#g-cat');
    const customWrap = body.querySelector('#g-custom-cat-wrap');
    const progEl = body.querySelector('#g-progress');
    const progLabel = body.querySelector('label[for="g-progress"]');

    catEl.addEventListener('change', () => {
      customWrap.style.display = catEl.value === 'Custom' ? '' : 'none';
    });
    progEl.addEventListener('input', () => {
      progLabel.textContent = `Progress (${progEl.value}%)`;
    });

    body.querySelector('#g-cancel').addEventListener('click', closeModal);
    body.querySelector('#goal-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const rawMilestones = body.querySelector('#g-milestones').value
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((line) => {
          const done = line.startsWith('[x] ');
          return { id: uid('ms'), title: done ? line.slice(4) : line, done };
        });

      const progress = Number(progEl.value) || 0;
      await saveRecord('goals', {
        ...(existing || {}),
        id: existing?.id || uid('gol'),
        title: body.querySelector('#g-title').value.trim(),
        category: catEl.value,
        customCategory: catEl.value === 'Custom' ? body.querySelector('#g-custom-cat').value.trim() : '',
        targetDate: body.querySelector('#g-date').value,
        progress,
        completed: progress >= 100 || existing?.completed || false,
        description: body.querySelector('#g-desc').value.trim(),
        milestones: rawMilestones,
      });
      closeModal();
      showToast('Goal saved');
      const viewEl = document.getElementById('view-container');
      if (viewEl && window.location.hash.includes('goals')) renderGoals(viewEl);
    });
  });
}

export function openVisionUploadModal() {
  const html = `
    <form id="vision-form" class="form-grid">
      <div class="form-group">
        <label class="form-label" for="v-file">Choose Inspiration Image *</label>
        <input class="form-control" id="v-file" type="file" accept="image/*" required style="padding:8px;">
        <span class="muted" style="font-size:0.78rem;">Stored privately offline in IndexedDB (auto-compressed up to 1200px).</span>
      </div>
      <div class="form-group">
        <label class="form-label" for="v-caption">Affirmation / Caption</label>
        <input class="form-control" id="v-caption" maxlength="120" placeholder="e.g., Kyoto in spring 2027">
      </div>
      <div class="form-group">
        <label class="form-label" for="v-cat">Theme</label>
        <select class="form-control" id="v-cat">
          ${GOAL_CATEGORIES.map((c) => `<option value="${c}">${c}</option>`).join('')}
        </select>
      </div>
      <div class="dialog-footer" style="padding:0;border:0;padding-top:8px;">
        <button type="button" class="btn btn-secondary" id="v-cancel">Cancel</button>
        <button type="submit" class="btn btn-primary">Add to Vision Board</button>
      </div>
    </form>
  `;

  openModal('Add Inspiration Image', html, (body) => {
    body.querySelector('#v-cancel').addEventListener('click', closeModal);
    body.querySelector('#vision-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const file = body.querySelector('#v-file').files?.[0];
      if (!file) return;
      try {
        const blob = await compressImageFile(file);
        await saveRecord('visionBoardImages', {
          id: uid('vis'),
          caption: body.querySelector('#v-caption').value.trim(),
          category: body.querySelector('#v-cat').value,
          blob,
          mimeType: blob.type || 'image/jpeg',
        });
        closeModal();
        showToast('Added to Vision Board');
        const viewEl = document.getElementById('view-container');
        if (viewEl && window.location.hash.includes('goals')) renderGoals(viewEl);
      } catch (err) {
        showToast(err.message || 'Image upload failed', 'error');
      }
    });
  });
}

/** Render a draggable free-form Vision Board canvas (reused in Goals & Home Dashboard). */
export function renderVisionBoardCanvasHtml(visionImages) {
  if (!visionImages.length) {
    return `
      <div class="card empty-state">
        <img src="./assets/illustrations/peony-sprig.svg" alt="" class="empty-state-art">
        <h3>Your Vision Board awaits</h3>
        <p class="muted">Upload photos of places, aesthetics, and dreams you want to manifest in 2027.</p>
      </div>
    `;
  }

  // Compute dynamic canvas height based on item count or lowest pinned item
  const maxY = visionImages.reduce((acc, img, idx) => {
    const fallbackY = 18 + Math.floor(idx / 3) * 230;
    return Math.max(acc, (typeof img.posY === 'number' ? img.posY : fallbackY) + 240);
  }, 420);

  return `
    <div class="vision-board-canvas" id="vision-board-canvas" style="min-block-size:${maxY}px;">
      ${visionImages.map((img, idx) => {
        let src = '';
        if (img.blob instanceof Blob) {
          src = URL.createObjectURL(img.blob);
          activeBlobUrls.push(src);
        } else if (img.dataUrl) {
          src = img.dataUrl;
        }
        const x = typeof img.posX === 'number' ? img.posX : (18 + (idx % 3) * 230);
        const y = typeof img.posY === 'number' ? img.posY : (18 + Math.floor(idx / 3) * 230);
        const z = img.zIndex || (idx + 1);
        return `
          <div class="vision-pin-card" data-vision-card="${img.id}" style="left:${x}px;top:${y}px;z-index:${z};">
            ${src ? `<img src="${src}" alt="${escapeHtml(img.caption || 'Vision board inspiration')}">` : ''}
            <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-top:8px;">
              <div style="min-inline-size:0;">
                <div style="font-weight:600;font-size:0.86rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(img.caption || '2027 Inspiration')}</div>
                <span class="badge" style="font-size:0.7rem;">${escapeHtml(img.category || 'Personal')}</span>
              </div>
              <button type="button" class="btn-icon btn-sm" data-del-vision="${img.id}" aria-label="Remove image">${icon('trash', 14)}</button>
            </div>
          </div>
        `;
      }).join('')}
    </div>
  `;
}

export function wireDraggableVisionBoard(root, visionImages, onAfterChange) {
  const canvas = root.querySelector('#vision-board-canvas');
  if (canvas) {
    let topZ = visionImages.reduce((m, i) => Math.max(m, i.zIndex || 1), visionImages.length);
    canvas.querySelectorAll('[data-vision-card]').forEach((card) => {
      card.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        e.preventDefault();
        card.setPointerCapture(e.pointerId);
        card.classList.add('is-dragging');
        topZ += 1;
        card.style.zIndex = String(topZ);

        const startX = e.clientX;
        const startY = e.clientY;
        const origLeft = parseFloat(card.style.left) || 0;
        const origTop = parseFloat(card.style.top) || 0;
        const maxLeft = Math.max(0, canvas.clientWidth - card.offsetWidth - 8);
        const maxTop = Math.max(0, canvas.clientHeight - card.offsetHeight - 8);

        const onMove = (mv) => {
          const nextLeft = Math.max(8, Math.min(maxLeft, origLeft + (mv.clientX - startX)));
          const nextTop = Math.max(8, Math.min(maxTop, origTop + (mv.clientY - startY)));
          card.style.left = `${Math.round(nextLeft)}px`;
          card.style.top = `${Math.round(nextTop)}px`;
        };

        const onUp = async () => {
          card.classList.remove('is-dragging');
          card.removeEventListener('pointermove', onMove);
          card.removeEventListener('pointerup', onUp);
          card.removeEventListener('pointercancel', onUp);

          const rec = visionImages.find((x) => x.id === card.dataset.visionCard);
          if (rec) {
            const posX = Math.round(parseFloat(card.style.left) || 0);
            const posY = Math.round(parseFloat(card.style.top) || 0);
            rec.posX = posX;
            rec.posY = posY;
            rec.zIndex = topZ;
            await saveRecord('visionBoardImages', { ...rec, posX, posY, zIndex: topZ }, { silent: true });
          }
        };

        card.addEventListener('pointermove', onMove);
        card.addEventListener('pointerup', onUp);
        card.addEventListener('pointercancel', onUp);
      });
    });
  }

  root.querySelectorAll('[data-del-vision]').forEach((b) => {
    b.addEventListener('click', async () => {
      if (await confirmAction('Remove this image from your Vision Board?', 'Remove Image')) {
        await deleteRecord('visionBoardImages', b.dataset.delVision);
        showToast('Image removed');
        if (typeof onAfterChange === 'function') onAfterChange();
      }
    });
  });
}

export async function renderGoals(container) {
  clearBlobUrls();
  const [goals, visionImages] = await Promise.all([
    getAll('goals'),
    getAll('visionBoardImages'),
  ]);

  const filteredGoals = goals.filter((g) => goalsState.category === 'all' || g.category === goalsState.category);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>2027 Goals &amp; Vision Board</h1>
        <p class="page-header-subtitle">Dream boldly, set gentle milestones &amp; visualize your year</p>
      </div>
      <div class="page-actions">
        <div class="pill-tabs">
          <button type="button" class="pill-tab ${goalsState.tab === 'goals' ? 'active' : ''}" data-gv-tab="goals">Goals (${goals.length})</button>
          <button type="button" class="pill-tab ${goalsState.tab === 'vision' ? 'active' : ''}" data-gv-tab="vision">Vision Board (${visionImages.length})</button>
        </div>
        ${goalsState.tab === 'goals'
          ? `<button type="button" class="btn btn-primary btn-sm" id="add-goal-btn">${icon('plus', 15)} New Goal</button>`
          : `<button type="button" class="btn btn-primary btn-sm" id="add-vision-btn">${icon('upload', 15)} Upload Image</button>`}
      </div>
    </div>

    ${goalsState.tab === 'goals' ? `
      <div class="pill-tabs" style="margin-bottom:18px;">
        <button type="button" class="pill-tab ${goalsState.category === 'all' ? 'active' : ''}" data-g-cat="all">All</button>
        ${GOAL_CATEGORIES.map((c) => `
          <button type="button" class="pill-tab ${goalsState.category === c ? 'active' : ''}" data-g-cat="${c}">${c}</button>
        `).join('')}
      </div>

      ${filteredGoals.length ? `
        <div class="grid-auto">
          ${filteredGoals.map((g) => {
            const catLabel = g.category === 'Custom' && g.customCategory ? g.customCategory : g.category;
            return `
              <div class="card ${g.completed ? 'card-blush' : ''}">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                  <div>
                    <span class="badge badge-peach">${escapeHtml(catLabel || 'Personal')}</span>
                    ${g.completed ? '<span class="badge badge-sage">Achieved ✨</span>' : ''}
                  </div>
                  <div style="display:flex;gap:4px;">
                    <button type="button" class="btn-icon btn-sm" data-edit-goal="${g.id}" aria-label="Edit goal">${icon('edit', 15)}</button>
                    <button type="button" class="btn-icon btn-sm" data-del-goal="${g.id}" aria-label="Delete goal">${icon('trash', 15)}</button>
                  </div>
                </div>
                <h3 style="margin-top:10px;">${escapeHtml(g.title)}</h3>
                ${g.description ? `<p style="font-size:0.88rem;margin-top:4px;">${escapeHtml(g.description)}</p>` : ''}
                ${g.targetDate ? `<div class="muted" style="font-size:0.78rem;margin-top:6px;">Target: ${formatDateShort(g.targetDate)}</div>` : ''}

                <div style="margin-top:12px;">
                  <div style="display:flex;justify-content:space-between;font-size:0.82rem;margin-bottom:4px;">
                    <span>Progress</span>
                    <strong>${g.progress || 0}%</strong>
                  </div>
                  <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${g.progress || 0}%;"></div></div>
                </div>

                ${(g.milestones || []).length ? `
                  <div style="margin-top:12px;display:flex;flex-direction:column;gap:6px;">
                    ${g.milestones.map((m) => `
                      <button type="button" data-toggle-ms="${g.id}" data-ms-id="${m.id}"
                        style="display:flex;align-items:center;gap:8px;text-align:left;font-size:0.85rem;">
                        <span class="check-circle ${m.done ? 'checked' : ''}" style="width:18px;height:18px;min-width:18px;">
                          ${m.done ? icon('check', 11) : ''}
                        </span>
                        <span style="${m.done ? 'text-decoration:line-through;opacity:0.65;' : ''}">${escapeHtml(m.title)}</span>
                      </button>
                    `).join('')}
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="card empty-state">
          <img src="./assets/illustrations/empty-bloom.svg" alt="" class="empty-state-art">
          <h3>No goals in this category yet</h3>
          <p class="muted">Set an inspiring intention for 2027.</p>
          <button type="button" class="btn btn-primary btn-sm" id="empty-add-goal">${icon('plus', 15)} Create Goal</button>
        </div>
      `}
    ` : `
      <div class="card card-blush" style="margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
        <div>
          <h2 style="font-size:1.35rem;">2027 Vision Board</h2>
          <p class="muted">Drag photos anywhere across your board — positions save automatically offline.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${visionImages.length ? `<button type="button" class="btn btn-secondary btn-sm" id="vb-reset-layout">Auto-Arrange</button>` : ''}
          <button type="button" class="btn btn-primary btn-sm" id="vb-upload-inline">${icon('upload', 15)} Add Photo</button>
        </div>
      </div>

      ${renderVisionBoardCanvasHtml(visionImages)}
    `}
  `;

  container.querySelectorAll('[data-gv-tab]').forEach((b) => {
    b.addEventListener('click', () => { goalsState.tab = b.dataset.gvTab; renderGoals(container); });
  });
  container.querySelectorAll('[data-g-cat]').forEach((b) => {
    b.addEventListener('click', () => { goalsState.category = b.dataset.gCat; renderGoals(container); });
  });
  container.querySelector('#add-goal-btn')?.addEventListener('click', () => openGoalModal());
  container.querySelector('#empty-add-goal')?.addEventListener('click', () => openGoalModal());
  container.querySelector('#add-vision-btn')?.addEventListener('click', openVisionUploadModal);
  container.querySelector('#vb-upload-inline')?.addEventListener('click', openVisionUploadModal);

  container.querySelectorAll('[data-edit-goal]').forEach((b) => {
    b.addEventListener('click', () => {
      const g = goals.find((x) => x.id === b.dataset.editGoal);
      if (g) openGoalModal(g);
    });
  });

  container.querySelectorAll('[data-del-goal]').forEach((b) => {
    b.addEventListener('click', async () => {
      const g = goals.find((x) => x.id === b.dataset.delGoal);
      if (g && await confirmAction(`Delete goal "${g.title}"?`, 'Delete Goal')) {
        await deleteRecord('goals', g.id);
        showToast('Goal deleted');
        renderGoals(container);
      }
    });
  });

  container.querySelectorAll('[data-toggle-ms]').forEach((b) => {
    b.addEventListener('click', async () => {
      const g = goals.find((x) => x.id === b.dataset.toggleMs);
      if (!g) return;
      const ms = (g.milestones || []).map((m) => m.id === b.dataset.msId ? { ...m, done: !m.done } : m);
      const doneCount = ms.filter((m) => m.done).length;
      const progress = ms.length ? Math.round((doneCount / ms.length) * 100) : g.progress;
      await saveRecord('goals', { ...g, milestones: ms, progress, completed: progress >= 100 });
      renderGoals(container);
    });
  });

  container.querySelector('#vb-reset-layout')?.addEventListener('click', async () => {
    for (let idx = 0; idx < visionImages.length; idx++) {
      const img = visionImages[idx];
      await saveRecord('visionBoardImages', {
        ...img,
        posX: 18 + (idx % 3) * 230,
        posY: 18 + Math.floor(idx / 3) * 230,
        zIndex: idx + 1,
      }, { silent: true });
    }
    showToast('Vision board arranged');
    renderGoals(container);
  });

  wireDraggableVisionBoard(container, visionImages, () => renderGoals(container));
}
