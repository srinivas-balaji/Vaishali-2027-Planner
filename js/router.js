/* ==========================================================================
   Vaishali's 2027 Planner — Hash Router & Navigation Registry
   ========================================================================== */

export const ROUTES = [
  { id: 'dashboard', label: 'Home', icon: 'home', mobilePrimary: true },
  { id: 'calendar', label: 'Calendar', icon: 'calendar', mobilePrimary: true },
  { id: 'planner', label: 'Daily & Weekly', icon: 'clock', mobilePrimary: false },
  { id: 'tasks', label: 'Tasks', icon: 'checkSquare', mobilePrimary: true },
  { id: 'habits', label: 'Habits', icon: 'sparkles', mobilePrimary: false },
  { id: 'journal', label: 'Journal', icon: 'bookOpen', mobilePrimary: true },
  { id: 'finance', label: 'Finance', icon: 'wallet', mobilePrimary: false },
  { id: 'goals', label: 'Goals & Vision', icon: 'target', mobilePrimary: false },
  { id: 'wishlist', label: 'Wishlist', icon: 'star', mobilePrimary: false },
  { id: 'notes', label: 'Notes', icon: 'stickyNote', mobilePrimary: false },
  { id: 'selfcare', label: 'Self-Care', icon: 'heart', mobilePrimary: false },
  { id: 'photos', label: 'Photo Diary', icon: 'camera', mobilePrimary: false },
  { id: 'settings', label: 'Settings', icon: 'settings', mobilePrimary: false },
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
