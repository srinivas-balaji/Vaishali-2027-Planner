/* ==========================================================================
   Vaishali's 2027 Planner — Application Entry Point & Shell Controller
   ========================================================================== */

import { ensureInitialSetup, getAll, getSettings, updateSettings, subscribe } from './storage.js';
import { ROUTES, registerRoute, navigate, renderCurrentRoute, getCurrentRoute, initRouter } from './router.js';
import { icon, hydrateIcons } from './icons.js';
import { escapeHtml, getTodayISO, addDaysISO, formatDateShort, openModal, closeModal, showToast } from './utils.js';
import { renderDashboard } from './dashboard.js';
import { renderCalendar, expandAllDatedItemsForRange, openEventModal } from './calendar.js';
import { renderPlanner } from './planner.js';
import { renderTasks, openTaskModal } from './tasks.js';
import { renderHabits } from './habits.js';
import { renderJournal } from './journal.js';
import { renderFinance } from './finance.js';
import { renderGoals } from './goals.js';
import { renderWishlist, renderNotes } from './collections.js';
import { renderSelfCare } from './selfcare.js';
import { renderPhotos } from './photos.js';
import { renderSettings, applyTheme, THEMES, normalizeThemeId } from './settings.js';
import { startNotificationScheduler } from './notifications.js';
import { checkAndImportUrlState } from './backup.js';

let deferredInstallPrompt = null;

function renderSidebarNav() {
  const nav = document.getElementById('sidebar-nav');
  if (!nav) return;
  const groups = ['Plan', 'Reflect', 'Grow', 'Life & Tools'];
  nav.innerHTML = groups.map((g) => {
    const items = ROUTES.filter((r) => r.group === g);
    return `
      <div class="nav-group-label">${escapeHtml(g)}</div>
      ${items.map((r) => `
        <button type="button" class="nav-item" data-route="${r.id}" title="${escapeHtml(r.label)}">
          ${icon(r.icon, 18)}
          <span class="nav-label">${escapeHtml(r.label)}</span>
        </button>
      `).join('')}
    `;
  }).join('');

  nav.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });
}

function renderMobileBottomNav() {
  const nav = document.getElementById('mobile-bottom-nav');
  if (!nav) return;
  const primary = ROUTES.filter((r) => r.mobilePrimary);
  nav.innerHTML = `
    ${primary.map((r) => `
      <button type="button" class="mobile-nav-btn" data-route="${r.id}">
        ${icon(r.icon, 20)}
        <span>${escapeHtml(r.label)}</span>
      </button>
    `).join('')}
    <button type="button" class="mobile-nav-btn" data-route="more">
      ${icon('grid', 20)}
      <span>More</span>
    </button>
  `;

  nav.querySelectorAll('.mobile-nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.route));
  });
}

function renderMoreMenu(container) {
  const secondary = ROUTES.filter((r) => !r.mobilePrimary);
  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>All Planner Modules</h1>
        <p class="page-header-subtitle">Explore every corner of your 2027 planner</p>
      </div>
    </div>
    <div class="grid-auto">
      ${secondary.map((r) => `
        <button type="button" class="card card-blush" data-more-route="${r.id}"
          style="display:flex;align-items:center;gap:14px;text-align:left;padding:18px;">
          <span style="width:42px;height:42px;border-radius:12px;background:var(--bg-elevated);display:grid;place-items:center;color:var(--dusty-rose-deep);">
            ${icon(r.icon, 20)}
          </span>
          <div>
            <strong style="font-size:1.05rem;">${escapeHtml(r.label)}</strong>
            <div class="muted" style="font-size:0.8rem;">Open ${escapeHtml(r.label)}</div>
          </div>
        </button>
      `).join('')}
    </div>
  `;

  container.querySelectorAll('[data-more-route]').forEach((b) => {
    b.addEventListener('click', () => navigate(b.dataset.moreRoute));
  });
}

async function renderRightPanel() {
  const panel = document.getElementById('right-panel');
  if (!panel) return;
  const todayISO = getTodayISO();
  const [events, tasks, goals, wishlist] = await Promise.all([
    getAll('events'),
    getAll('tasks'),
    getAll('goals'),
    getAll('wishlist'),
  ]);
  const upcoming = expandAllDatedItemsForRange(events, tasks, goals, wishlist, todayISO, addDaysISO(todayISO, 7)).slice(0, 4);
  const openTasksCount = tasks.filter((t) => !t.completed).length;
  const quickScratch = localStorage.getItem('vaishali_quick_scratch') || '';

  panel.innerHTML = `
    <div class="card card-blush" style="padding:16px;">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px;">
        <img src="./assets/illustrations/blossom-branch.svg" alt="" style="width:44px;height:30px;">
        <h3 style="font-size:1.1rem;">Daily Bloom</h3>
      </div>
      <p style="font-size:0.86rem;font-style:italic;">
        “Take a quiet breath. You have ${openTasksCount} open ${openTasksCount === 1 ? 'task' : 'tasks'} waiting gently for you.”
      </p>
    </div>

    <div class="card" style="padding:16px;">
      <div class="card-header" style="margin-bottom:10px;">
        <h3 style="font-size:1.05rem;">Next 7 Days</h3>
        <button type="button" class="btn btn-soft btn-sm" id="rp-add-ev">${icon('plus', 14)}</button>
      </div>
      ${upcoming.length ? upcoming.map((ev) => `
        <div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border-subtle);">
          <span class="event-dot" style="background:${ev.color || 'var(--dusty-rose)'};"></span>
          <div style="min-inline-size:0;flex:1;">
            <div style="font-size:0.84rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(ev.title)}</div>
            <div class="muted" style="font-size:0.74rem;">${formatDateShort(ev.occurrenceDate)}</div>
          </div>
        </div>
      `).join('') : '<p class="muted" style="font-size:0.82rem;">Clear week ahead.</p>'}
    </div>

    <div class="card" style="padding:16px;flex:1;display:flex;flex-direction:column;">
      <label class="form-label" for="rp-scratch" style="margin-bottom:8px;">Quick Scratchpad</label>
      <textarea id="rp-scratch" class="form-control" rows="5" placeholder="Jot a quick thought..."
        style="flex:1;font-size:0.88rem;">${escapeHtml(quickScratch)}</textarea>
    </div>
  `;

  panel.querySelector('#rp-add-ev')?.addEventListener('click', () => openEventModal());
  panel.querySelector('#rp-scratch')?.addEventListener('input', (e) => {
    localStorage.setItem('vaishali_quick_scratch', e.target.value);
  });
}

function updateNetworkStatus() {
  const online = navigator.onLine;
  const pill = document.getElementById('network-status-pill');
  const text = document.getElementById('network-status-text');
  const mobilePill = document.getElementById('mobile-network-pill');
  if (pill) pill.classList.toggle('is-offline', !online);
  if (text) text.textContent = online ? 'Ready offline' : 'Offline mode';
  if (mobilePill) mobilePill.classList.toggle('is-offline', !online);
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', async () => {
    try {
      await navigator.serviceWorker.register('./service-worker.js', { scope: './' });
    } catch (err) {
      console.warn('Service worker registration skipped:', err);
    }
  });
}

async function bootstrap() {
  hydrateIcons();
  await checkAndImportUrlState();
  const settings = await ensureInitialSetup();
  applyTheme(settings);

  renderSidebarNav();
  renderMobileBottomNav();

  registerRoute('dashboard', renderDashboard);
  registerRoute('calendar', renderCalendar);
  registerRoute('planner', renderPlanner);
  registerRoute('tasks', renderTasks);
  registerRoute('habits', renderHabits);
  registerRoute('journal', renderJournal);
  registerRoute('finance', renderFinance);
  registerRoute('goals', renderGoals);
  registerRoute('wishlist', renderWishlist);
  registerRoute('notes', renderNotes);
  registerRoute('selfcare', renderSelfCare);
  registerRoute('photos', renderPhotos);
  registerRoute('settings', renderSettings);
  registerRoute('more', renderMoreMenu);

  initRouter();

  // Sidebar collapse toggle
  document.getElementById('toggle-sidebar-btn')?.addEventListener('click', () => {
    document.getElementById('app-shell')?.classList.toggle('sidebar-collapsed');
  });

  // Topbar planning period & right panel toggle
  const todayISO = getTodayISO();
  const qNum = Math.ceil(Number(todayISO.slice(5, 7)) / 3);
  const topbarPeriod = document.getElementById('topbar-period');
  if (topbarPeriod) {
    topbarPeriod.textContent = `${todayISO.slice(0, 4)} • Q${qNum} • ${formatDateShort(todayISO)}`;
  }
  if (settings.rightPanelVisible === false) {
    document.getElementById('app-shell')?.classList.add('panel-hidden');
  }
  document.getElementById('toggle-panel-btn')?.addEventListener('click', async () => {
    const shell = document.getElementById('app-shell');
    const hidden = shell?.classList.toggle('panel-hidden');
    await updateSettings({ rightPanelVisible: !hidden });
  });
  document.getElementById('topbar-quick-add')?.addEventListener('click', () => {
    openModal('Quick Add', `
      <div class="form-grid" style="gap:10px;">
        <button type="button" class="btn btn-primary" id="qa-task">${icon('checkSquare', 16)} New Task</button>
        <button type="button" class="btn btn-secondary" id="qa-event">${icon('calendar', 16)} New Event</button>
        <button type="button" class="btn btn-soft" id="qa-journal">${icon('bookOpen', 16)} Write in Journal</button>
        <button type="button" class="btn btn-secondary" id="qa-habit">${icon('sparkles', 16)} Habit Tracker</button>
        <button type="button" class="btn btn-secondary" id="qa-note">${icon('stickyNote', 16)} Notes &amp; Collections</button>
      </div>
    `, (body) => {
      body.querySelector('#qa-task').addEventListener('click', () => { closeModal(); openTaskModal(); });
      body.querySelector('#qa-event').addEventListener('click', () => { closeModal(); openEventModal(); });
      body.querySelector('#qa-journal').addEventListener('click', () => { closeModal(); navigate('journal'); });
      body.querySelector('#qa-habit').addEventListener('click', () => { closeModal(); navigate('habits'); });
      body.querySelector('#qa-note').addEventListener('click', () => { closeModal(); navigate('notes'); });
    });
  });

  // Mobile theme cycle
  document.getElementById('mobile-theme-btn')?.addEventListener('click', async () => {
    const cur = await getSettings();
    const curId = normalizeThemeId(cur.theme);
    const idx = THEMES.findIndex((t) => t.id === curId);
    const nextTheme = THEMES[(idx + 1) % THEMES.length];
    const next = await updateSettings({ theme: nextTheme.id });
    applyTheme(next);
    showToast(`Theme: ${nextTheme.name}`);
  });

  // Mobile quick-add FAB
  document.getElementById('mobile-fab')?.addEventListener('click', () => {
    openModal('Quick Add', `
      <div class="form-grid" style="gap:10px;">
        <button type="button" class="btn btn-primary" id="fab-task">${icon('checkSquare', 16)} New Task</button>
        <button type="button" class="btn btn-secondary" id="fab-event">${icon('calendar', 16)} New Event</button>
        <button type="button" class="btn btn-soft" id="fab-journal">${icon('bookOpen', 16)} Write in Journal</button>
      </div>
    `, (body) => {
      body.querySelector('#fab-task').addEventListener('click', () => { closeModal(); openTaskModal(); });
      body.querySelector('#fab-event').addEventListener('click', () => { closeModal(); openEventModal(); });
      body.querySelector('#fab-journal').addEventListener('click', () => { closeModal(); navigate('journal'); });
    });
  });

  // PWA Install Prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const installBtn = document.getElementById('install-pwa-btn');
    if (installBtn) {
      installBtn.hidden = false;
      installBtn.onclick = async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        const choice = await deferredInstallPrompt.userChoice;
        if (choice.outcome === 'accepted') {
          showToast('Installing 2027 Planner...');
        }
        deferredInstallPrompt = null;
        installBtn.hidden = true;
      };
    }
  });

  // Network status
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);
  updateNetworkStatus();

  // Reactive updates when data changes anywhere
  subscribe(() => {
    renderRightPanel();
    const route = getCurrentRoute();
    const vc = document.getElementById('view-container');
    if (vc && route === 'dashboard') renderDashboard(vc);
    if (vc && route === 'calendar') renderCalendar(vc);
  });

  await renderCurrentRoute();
  await renderRightPanel();
  registerServiceWorker();
  startNotificationScheduler();

  // First-screen name onboarding when no name has been set yet
  if (!settings.hasCompletedOnboarding && !settings.displayName) {
    openModal('Welcome to Your 2027 Planner', `
      <form id="onboarding-form" class="form-grid">
        <p class="muted">Personalize your offline planner. You can change your name or theme anytime in Settings.</p>
        <div class="form-group">
          <label class="form-label" for="onb-name">Your Name</label>
          <input class="form-control" id="onb-name" maxlength="40" placeholder="Enter your name..." autofocus required>
        </div>
        <div class="form-group">
          <label class="form-label" for="onb-theme">Choose a Theme</label>
          <select class="form-control" id="onb-theme">
            ${THEMES.map((t) => `<option value="${t.id}" ${normalizeThemeId(settings.theme) === t.id ? 'selected' : ''}>${t.name}</option>`).join('')}
          </select>
        </div>
        <div class="dialog-footer" style="padding:0;border:0;padding-top:8px;">
          <button type="button" class="btn btn-secondary" id="onb-skip">Skip</button>
          <button type="submit" class="btn btn-primary">Start Planning</button>
        </div>
      </form>
    `, (body) => {
      body.querySelector('#onb-skip').addEventListener('click', async () => {
        await updateSettings({ hasCompletedOnboarding: true });
        closeModal();
      });
      body.querySelector('#onboarding-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = body.querySelector('#onb-name').value.trim();
        const theme = body.querySelector('#onb-theme').value;
        const next = await updateSettings({
          displayName: name,
          theme,
          hasCompletedOnboarding: true,
        });
        applyTheme(next);
        closeModal();
        if (getCurrentRoute() === 'dashboard') {
          const vc = document.getElementById('view-container');
          if (vc) renderDashboard(vc);
        }
      });
    });
  }
}

bootstrap();
