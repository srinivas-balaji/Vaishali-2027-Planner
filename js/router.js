/* ==========================================================================
   Vaishali's 2027 Planner — Hash Router & Navigation Registry
   ========================================================================== */

export const ROUTES = [
  { id: 'dashboard', label: 'Home', icon: 'home', mobilePrimary: true, group: 'Plan' },
  { id: 'calendar', label: 'Calendar', icon: 'calendar', mobilePrimary: true, group: 'Plan' },
  { id: 'planner', label: 'Daily & Weekly', icon: 'clock', mobilePrimary: false, group: 'Plan' },
  { id: 'tasks', label: 'Tasks', icon: 'checkSquare', mobilePrimary: true, group: 'Plan' },
  { id: 'journal', label: 'Journal', icon: 'bookOpen', mobilePrimary: true, group: 'Reflect' },
  { id: 'photos', label: 'Photo Diary', icon: 'camera', mobilePrimary: false, group: 'Reflect' },
  { id: 'selfcare', label: 'Self-Care', icon: 'heart', mobilePrimary: false, group: 'Reflect' },
  { id: 'habits', label: 'Habits', icon: 'sparkles', mobilePrimary: false, group: 'Grow' },
  { id: 'goals', label: 'Goals & Vision', icon: 'target', mobilePrimary: false, group: 'Grow' },
  { id: 'wishlist', label: 'Wishlist', icon: 'star', mobilePrimary: false, group: 'Grow' },
  { id: 'finance', label: 'Finance', icon: 'wallet', mobilePrimary: false, group: 'Life & Tools' },
  { id: 'notes', label: 'Notes', icon: 'stickyNote', mobilePrimary: false, group: 'Life & Tools' },
  { id: 'settings', label: 'Settings', icon: 'settings', mobilePrimary: false, group: 'Life & Tools' },
];

const routeHandlers = new Map();
let currentRoute = 'dashboard';

export function registerRoute(id, handler) {
  routeHandlers.set(id, handler);
}

export function getCurrentRoute() {
  return currentRoute;
}

export function navigate(routeId) {
  const target = routeHandlers.has(routeId) || routeId === 'more' ? routeId : 'dashboard';
  if (window.location.hash !== `#/${target}`) {
    window.location.hash = `#/${target}`;
  } else {
    renderCurrentRoute();
  }
}

export async function renderCurrentRoute() {
  const raw = window.location.hash.replace(/^#\/?/, '').split('?')[0] || 'dashboard';
  const routeId = routeHandlers.has(raw) || raw === 'more' ? raw : 'dashboard';
  currentRoute = routeId;

  updateActiveNav(routeId);

  const container = document.getElementById('view-container');
  if (!container) return;

  const handler = routeHandlers.get(routeId);
  if (handler) {
    container.style.animation = 'none';
    // Trigger reflow for gentle transition
    void container.offsetWidth;
    container.style.animation = '';
    await handler(container);
  }
}

function updateActiveNav(routeId) {
  document.querySelectorAll('.nav-item[data-route]').forEach((el) => {
    el.classList.toggle('active', el.dataset.route === routeId);
    el.setAttribute('aria-current', el.dataset.route === routeId ? 'page' : 'false');
  });

  const isPrimaryMobile = ROUTES.some((r) => r.id === routeId && r.mobilePrimary);
  document.querySelectorAll('.mobile-nav-btn[data-route]').forEach((el) => {
    const active = el.dataset.route === routeId || (!isPrimaryMobile && el.dataset.route === 'more');
    el.classList.toggle('active', active);
  });
}

export function initRouter() {
  window.addEventListener('hashchange', () => {
    renderCurrentRoute();
  });
}
