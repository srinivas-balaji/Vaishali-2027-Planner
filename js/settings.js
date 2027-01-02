/* ==========================================================================
   2027 Planner — Settings, Appearance & Themes, and Data Management
   ========================================================================== */

import { getSettings, updateSettings, clearAllStores, ensureInitialSetup } from './storage.js';
import { escapeHtml, confirmAction, showToast } from './utils.js';
import { icon } from './icons.js';
import { exportAllDataAsJSON, importBackupFromFile, exportFinanceCSV, copyShareableStateLink } from './backup.js';
import { sendTestAlert } from './notifications.js';

export const THEMES = [
  {
    id: 'blooming-romance',
    name: 'Blooming Romance',
    description: 'Soft watercolor peonies, warm ivory paper, and dusty rose stationery accents.',
    swatches: ['#F8E3DF', '#F6D5C6', '#FFF9F2', '#D9B5B5', '#B8C7AC', '#735B59'],
    preview: {
      bg: '#FDF5EE',
      card: '#FFF9F2',
      text: '#4A3837',
      muted: '#735B59',
      accent: '#B88787',
      accentText: '#FFFFFF',
      border: '#D9B5B5',
      motif: '🌸',
    },
  },
  {
    id: 'midnight-gothic',
    name: 'Midnight Gothic',
    description: 'Luxurious dark parchment, deep wine burgundy, antique gold, and celestial motifs.',
    swatches: ['#171419', '#2A222B', '#702D43', '#491D32', '#C0A36B', '#F2EAF0'],
    preview: {
      bg: '#171419',
      card: '#2A222B',
      text: '#F2EAF0',
      muted: '#C2B7C2',
      accent: '#702D43',
      accentText: '#F2EAF0',
      border: '#C0A36B',
      motif: '🥀',
    },
  },
  {
    id: 'midnight-gothic-2',
    name: 'Midnight Gothic 2',
    description: 'Theatrical horror aesthetic with blood crimson, engraved skulls, bats, blackletter headings & neon accents.',
    swatches: ['#0A080D', '#990F2B', '#FF1E56', '#B84DFF', '#8CFF32', '#F7EEF6'],
    preview: {
      bg: '#0A080D',
      card: '#1D1624',
      text: '#F7EEF6',
      muted: '#B84DFF',
      accent: '#990F2B',
      accentText: '#FFFFFF',
      border: '#FF1E56',
      motif: '💀',
    },
  },
  {
    id: 'enchanted-garden',
    name: 'Enchanted Garden',
    description: 'Whimsical forest greens, moss, wildflower lavender, and handmade botanical paper.',
    swatches: ['#F1F3E9', '#E5EAD9', '#FAF8EF', '#344B3A', '#758A65', '#C9BDD4'],
    preview: {
      bg: '#F1F3E9',
      card: '#FAF8EF',
      text: '#374437',
      muted: '#76624F',
      accent: '#344B3A',
      accentText: '#FAF8EF',
      border: '#758A65',
      motif: '🌿',
    },
  },
];

export function normalizeThemeId(themeId) {
  if (THEMES.some((t) => t.id === themeId)) return themeId;
  if (themeId === 'gothic' || themeId === 'dark') return 'midnight-gothic';
  return 'blooming-romance';
}

export function applyTheme(settings) {
  const validTheme = normalizeThemeId(settings.theme);
  document.documentElement.setAttribute('data-theme', validTheme);

  const metaTheme = document.getElementById('meta-theme-color');
  const themeColors = {
    'blooming-romance': '#F8E3DF',
    'midnight-gothic': '#171419',
    'midnight-gothic-2': '#0A080D',
    'enchanted-garden': '#F1F3E9',
  };
  if (metaTheme) metaTheme.setAttribute('content', themeColors[validTheme] || '#F8E3DF');

  const brandSidebar = document.getElementById('sidebar-brand-name');
  const brandMobile = document.getElementById('mobile-brand-name');
  const cleanName = (settings.displayName || '').trim();
  const shortBrand = cleanName ? `${cleanName}'s 2027` : '2027 Planner';
  document.title = cleanName ? `${cleanName}'s 2027 Planner` : '2027 Planner';
  if (brandSidebar) brandSidebar.textContent = shortBrand;
  if (brandMobile) brandMobile.textContent = shortBrand;
}

export async function renderSettings(container) {
  const settings = await getSettings();
  const activeTheme = normalizeThemeId(settings.theme);
  const notifSupported = 'Notification' in window;
  const notifStatus = notifSupported ? Notification.permission : 'unsupported';

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h1>Settings &amp; Data Management</h1>
        <p class="page-header-subtitle">Personalize your planner and keep safe offline backups</p>
      </div>
    </div>

    <!-- Appearance & Themes Section -->
    <section class="card" style="margin-bottom:20px;" aria-labelledby="themes-heading">
      <div class="card-header">
        <div>
          <h2 class="card-title" id="themes-heading">${icon('sparkles', 18)} Appearance &amp; Themes</h2>
          <p class="muted" style="margin-top:4px;">Choose a visual personality for your 2027 planner — updates instantly without affecting your data.</p>
        </div>
      </div>

      <div class="theme-cards-grid">
        ${THEMES.map((t) => {
          const isActive = t.id === activeTheme;
          const p = t.preview;
          return `
            <article class="theme-card ${isActive ? 'is-active' : ''}" data-theme-card="${t.id}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <h3 style="font-size:1.18rem;">${escapeHtml(t.name)}</h3>
                ${isActive ? '<span class="badge badge-sage" data-active-badge>Active</span>' : ''}
              </div>

              <p class="muted" style="font-size:0.84rem;min-block-size:2.6em;">${escapeHtml(t.description)}</p>

              <!-- Miniature Visual Preview -->
              <div class="theme-mini-preview" style="background:${p.bg};border-color:${p.border}55;" aria-hidden="true">
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <span style="font-family:var(--font-serif);font-weight:700;font-size:0.95rem;color:${p.text};">${p.motif} ${escapeHtml(t.name)}</span>
                  <span style="font-size:0.7rem;color:${p.muted};">2027</span>
                </div>
                <div style="background:${p.card};border:1px solid ${p.border}66;border-radius:8px;padding:8px;display:flex;justify-content:space-between;align-items:center;">
                  <span style="font-size:0.75rem;color:${p.text};">Daily Journal</span>
                  <span style="font-size:0.68rem;padding:2px 8px;border-radius:999px;background:${p.accent};color:${p.accentText};">Bloom</span>
                </div>
              </div>

              <!-- Colour Palette Swatches -->
              <div class="theme-swatches" aria-label="${escapeHtml(t.name)} colour palette">
                ${t.swatches.map((hex) => `<span class="theme-swatch" style="background:${hex};" title="${hex}"></span>`).join('')}
              </div>

              <button type="button" class="btn ${isActive ? 'btn-soft' : 'btn-primary'} btn-sm"
                data-apply-theme="${t.id}" ${isActive ? 'aria-pressed="true"' : 'aria-pressed="false"'}>
                ${isActive ? `${icon('check', 14)} Active Theme` : 'Apply Theme'}
              </button>
            </article>
          `;
        }).join('')}
      </div>
    </section>

    <div class="grid-2" style="margin-bottom:20px;">
      <!-- Personalization -->
      <div class="card">
        <h2 class="card-title" style="margin-bottom:14px;">Personalization</h2>
        <form id="settings-form" class="form-grid">
          <div class="form-group">
            <label class="form-label" for="set-name">Planner Display Name</label>
            <input class="form-control" id="set-name" value="${escapeHtml(settings.displayName || '')}" placeholder="Enter your name" maxlength="40">
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label" for="set-currency">Default Currency</label>
              <select class="form-control" id="set-currency">
                <option value="INR" ${settings.currency === 'INR' ? 'selected' : ''}>INR (₹)</option>
                <option value="USD" ${settings.currency === 'USD' ? 'selected' : ''}>USD ($)</option>
                <option value="EUR" ${settings.currency === 'EUR' ? 'selected' : ''}>EUR (€)</option>
                <option value="GBP" ${settings.currency === 'GBP' ? 'selected' : ''}>GBP (£)</option>
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="set-weekstart">Week Starts On</label>
              <select class="form-control" id="set-weekstart">
                <option value="monday" ${settings.weekStart === 'monday' ? 'selected' : ''}>Monday</option>
                <option value="sunday" ${settings.weekStart === 'sunday' ? 'selected' : ''}>Sunday</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label" for="set-water">Daily Water Target (glasses)</label>
            <input class="form-control" id="set-water" type="number" min="1" max="20" value="${settings.waterTarget || 8}">
          </div>
          <button type="submit" class="btn btn-primary" style="justify-self:start;">Save Preferences</button>
        </form>
      </div>

      <!-- Notifications & Backups -->
      <div class="card card-blush">
        <h2 class="card-title" style="margin-bottom:14px;">Backup, Restore &amp; Notifications</h2>

        <div style="margin-bottom:18px;padding-bottom:16px;border-bottom:1px solid var(--border-subtle);">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <div>
              <strong>Browser Notifications</strong>
              <div class="muted" style="font-size:0.8rem;">Status: ${escapeHtml(notifStatus)}</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-secondary btn-sm" id="set-notif-btn" ${!notifSupported ? 'disabled' : ''}>
                Enable Reminders
              </button>
              <button type="button" class="btn btn-soft btn-sm" id="set-test-alert-btn">
                Test Alert &amp; Chime
              </button>
            </div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;margin-top:10px;cursor:pointer;font-size:0.86rem;">
            <input type="checkbox" id="set-sound-cb" ${settings.soundEnabled !== false ? 'checked' : ''}>
            <span>Play alert chime when app is open</span>
          </label>
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;">
          <button type="button" class="btn btn-primary" id="set-export-json">${icon('download', 16)} Export Full Backup (JSON)</button>
          <button type="button" class="btn btn-secondary" id="set-export-csv">${icon('download', 16)} Export Finance Transactions (CSV)</button>
          <button type="button" class="btn btn-soft" id="set-share-link-btn">${icon('sparkles', 16)} Copy Shareable State Link</button>

          <label class="btn btn-soft" style="cursor:pointer;">
            ${icon('upload', 16)} Import Backup (JSON)
            <input type="file" id="set-import-file" accept=".json,application/json" hidden>
          </label>
        </div>

        <div style="margin-top:24px;padding-top:16px;border-top:1px solid var(--border-subtle);">
          <h3 style="color:var(--status-danger);font-size:1.05rem;margin-bottom:6px;">Danger Zone</h3>
          <p class="muted" style="font-size:0.82rem;margin-bottom:10px;">
            Resetting clears all stored tasks, journal entries, habits, finances, and goals on this device.
          </p>
          <button type="button" class="btn btn-danger btn-sm" id="set-reset-btn">${icon('trash', 15)} Reset Entire Planner</button>
        </div>
      </div>
    </div>
  `;

  // Apply Theme buttons (instant update without refresh)
  container.querySelectorAll('[data-apply-theme]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const themeId = btn.dataset.applyTheme;
      const next = await updateSettings({ theme: themeId });
      applyTheme(next);
      const themeMeta = THEMES.find((t) => t.id === themeId);
      showToast(`Theme applied: ${themeMeta ? themeMeta.name : themeId}`);
      renderSettings(container);
    });
  });

  container.querySelector('#settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const next = await updateSettings({
      displayName: container.querySelector('#set-name').value.trim(),
      hasCompletedOnboarding: true,
      currency: container.querySelector('#set-currency').value,
      weekStart: container.querySelector('#set-weekstart').value,
      waterTarget: Number(container.querySelector('#set-water').value) || 8,
    });
    applyTheme(next);
    showToast('Preferences saved');
  });

  container.querySelector('#set-notif-btn')?.addEventListener('click', async () => {
    if (!('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    await updateSettings({ notificationsEnabled: perm === 'granted' });
    showToast(perm === 'granted' ? 'Notifications enabled' : 'Notifications permission not granted');
    renderSettings(container);
  });

  container.querySelector('#set-test-alert-btn')?.addEventListener('click', sendTestAlert);

  container.querySelector('#set-sound-cb')?.addEventListener('change', async (e) => {
    await updateSettings({ soundEnabled: e.target.checked });
    showToast(e.target.checked ? 'Alert chime enabled' : 'Alert chime muted');
  });

  container.querySelector('#set-export-json').addEventListener('click', exportAllDataAsJSON);
  container.querySelector('#set-export-csv').addEventListener('click', exportFinanceCSV);
  container.querySelector('#set-share-link-btn').addEventListener('click', copyShareableStateLink);

  container.querySelector('#set-import-file').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = await importBackupFromFile(file);
    e.target.value = '';
    if (ok) {
      const fresh = await getSettings();
      applyTheme(fresh);
      renderSettings(container);
    }
  });

  container.querySelector('#set-reset-btn').addEventListener('click', async () => {
    const ok = await confirmAction(
      'Are you sure you want to delete ALL planner records and reset to a fresh 2027 planner? Export a backup first if needed.',
      'Reset Entire Planner',
      'Yes, Reset All'
    );
    if (ok) {
      await clearAllStores();
      const fresh = await ensureInitialSetup();
      applyTheme(fresh);
      showToast('Planner reset complete');
      renderSettings(container);
    }
  });
}
