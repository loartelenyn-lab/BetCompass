// js/app.js
import { getCurrentUser, signOut, onAuthChange } from './supabase.js';
import { WelcomeView } from './components/welcome.js';
import { LoginView } from './components/login.js';
import { Sidebar } from './components/sidebar.js';

const root = document.getElementById('root');
let currentRoute = 'dashboard';

function render(view) {
  root.innerHTML = '';
  root.appendChild(view);
}

function showWelcome() {
  render(WelcomeView({ onEnter: showLogin }));
}

function showLogin() {
  render(LoginView({
    onSuccess: () => showApp('dashboard'),
    onBack: showWelcome
  }));
}

// Mapa de rutas -> archivo y función exportada
const routes = {
  dashboard:    { file: 'dashboard.js',    fn: 'DashboardView',    title: '📊 Dashboard' },
  bets:         { file: 'bets.js',         fn: 'BetsView',         title: '🎯 Registrar Apuesta' },
  settle:       { file: 'settle.js',       fn: 'SettleView',       title: '⚖️ Liquidar Apuestas' },
  transactions: { file: 'transactions.js', fn: 'TransactionsView', title: '💰 Movimientos' },
  reports:      { file: 'reports.js',      fn: 'ReportsView',      title: '📈 Reportes' },
  earnings:     { file: 'earnings.js',     fn: 'EarningsView',     title: '💵 Ganancias' },
  calendar:     { file: 'calendar.js',     fn: 'CalendarView',     title: '📅 Calendario' },
  settings:     { file: 'settings.js',     fn: 'SettingsView',     title: '⚙️ Configuración' },
};

async function loadRouteView(route) {
  const container = document.getElementById('view-container');
  if (!container) return;

  const info = routes[route] || routes.dashboard;
  container.innerHTML = `<p style="color:#94a3b8; padding:1rem">Cargando ${info.title}...</p>`;

  try {
    const module = await import(`./components/${info.file}`);
    const ViewComponent = module[info.fn];

    if (typeof ViewComponent !== 'function') {
      throw new Error(`El archivo ${info.file} no exporta la función ${info.fn}`);
    }

    const view = await ViewComponent();
    container.innerHTML = '';
    container.appendChild(view);
  } catch (err) {
    console.error(err);
    container.innerHTML = `
      <div class="card" style="border:1px solid #ef4444; color:#fca5a5; padding:1.5rem">
        <h2>${info.title}</h2>
        <p>⚠️ No se pudo cargar el módulo.</p>
        <p style="font-size:0.8rem; color:#94a3b8">Detalle: ${err.message}</p>
      </div>
    `;
  }
}

function showApp(route = 'dashboard') {
  currentRoute = route;

  const layout = document.createElement('div');
  layout.className = 'app-layout';

  const overlay = document.createElement('div');
  overlay.className = 'sidebar-overlay';

  const sidebar = Sidebar({
    activeRoute: route,
    onNavigate: (newRoute) => navigateTo(newRoute),
    onLogout: async () => {
      await signOut();
      showWelcome();
    },
  });

  const main = document.createElement('main');
  main.className = 'content';

  const topbar = document.createElement('div');
  topbar.className = 'mobile-topbar';
  topbar.innerHTML = `
    <button id="open-sidebar-btn" class="hamburger-btn" aria-label="Abrir menú">☰</button>
    <span class="mobile-title">🧭 BetCompass</span>
  `;

  const viewContainer = document.createElement('div');
  viewContainer.className = 'view';
  viewContainer.id = 'view-container';

  main.appendChild(topbar);
  main.appendChild(viewContainer);

  layout.appendChild(overlay);
  layout.appendChild(sidebar);
  layout.appendChild(main);

  render(layout);

  loadRouteView(route);

  // Menú móvil
  topbar.querySelector('#open-sidebar-btn').addEventListener('click', () => {
    sidebar.classList.add('open');
    overlay.classList.add('open');
  });

  overlay.addEventListener('click', () => {
    sidebar.classList.remove('open');
    overlay.classList.remove('open');
  });
}

function navigateTo(route) {
  if (!routes[route]) return;
  currentRoute = route;

  document.querySelectorAll('.sidebar-nav a').forEach(a => {
    a.classList.toggle('active', a.dataset.route === route);
  });

  loadRouteView(route);
}

// Escuchar cambios en el hash para navegación desde botones rápidos
window.addEventListener('hashchange', () => {
  const hashRoute = location.hash.replace('#', '');
  if (routes[hashRoute] && document.getElementById('view-container')) {
    navigateTo(hashRoute);
  }
});

// Flujo inicial
(async () => {
  const user = await getCurrentUser();
  if (user) showApp();
  else showWelcome();
})();

onAuthChange((u) => {
  if (!u) showWelcome();
});