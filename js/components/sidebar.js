// js/components/sidebar.js
export function Sidebar({ onNavigate, onLogout, activeRoute = 'dashboard' }) {
  const aside = document.createElement('aside');
  aside.className = 'sidebar';
  aside.id = 'sidebar';

  aside.innerHTML = `
    <div class="sidebar-header">
      <div class="sidebar-logo">
        <span class="sidebar-logo-icon">🧭</span>
        <div class="sidebar-logo-text">
          <span class="sidebar-brand">BetCompass</span>
          <span class="sidebar-tag">Panel personal</span>
        </div>
      </div>
      <button id="close-sidebar-btn" class="sidebar-close-btn" aria-label="Cerrar menú">✕</button>
    </div>

    <nav class="sidebar-nav">
      <p class="nav-group-title"><span class="group-dot"></span> Principal</p>
      <a href="#dashboard" data-route="dashboard" class="nav-link ${activeRoute === 'dashboard' ? 'active' : ''}" style="animation-delay:0.02s">
        <span class="nav-ico">📊</span>
        <span class="nav-label">Dashboard</span>
      </a>

      <p class="nav-group-title"><span class="group-dot"></span> Gestión de Apuestas</p>
      <a href="#bets" data-route="bets" class="nav-link ${activeRoute === 'bets' ? 'active' : ''}" style="animation-delay:0.06s">
        <span class="nav-ico">🎯</span>
        <span class="nav-label">Registrar Apuesta</span>
      </a>
      <a href="#settle" data-route="settle" class="nav-link ${activeRoute === 'settle' ? 'active' : ''}" style="animation-delay:0.10s">
        <span class="nav-ico">⚖️</span>
        <span class="nav-label">Liquidar Apuestas</span>
      </a>

      <p class="nav-group-title"><span class="group-dot"></span> Finanzas y Análisis</p>
      <a href="#transactions" data-route="transactions" class="nav-link ${activeRoute === 'transactions' ? 'active' : ''}" style="animation-delay:0.14s">
        <span class="nav-ico">💰</span>
        <span class="nav-label">Movimientos</span>
      </a>
      <a href="#reports" data-route="reports" class="nav-link ${activeRoute === 'reports' ? 'active' : ''}" style="animation-delay:0.18s">
        <span class="nav-ico">📈</span>
        <span class="nav-label">Reportes</span>
      </a>
      <a href="#earnings" data-route="earnings" class="nav-link ${activeRoute === 'earnings' ? 'active' : ''}" style="animation-delay:0.22s">
        <span class="nav-ico">💵</span>
        <span class="nav-label">Ganancias</span>
      </a>
      <a href="#calendar" data-route="calendar" class="nav-link ${activeRoute === 'calendar' ? 'active' : ''}" style="animation-delay:0.26s">
        <span class="nav-ico">📅</span>
        <span class="nav-label">Calendario</span>
      </a>

      <p class="nav-group-title"><span class="group-dot"></span> Sistema</p>
      <a href="#settings" data-route="settings" class="nav-link ${activeRoute === 'settings' ? 'active' : ''}" style="animation-delay:0.30s">
        <span class="nav-ico">⚙️</span>
        <span class="nav-label">Configuración</span>
      </a>
    </nav>

    <div class="sidebar-footer">
      <div class="sidebar-user">
        <div class="user-avatar">B</div>
        <div class="user-info">
          <strong>Propietario</strong>
          <span>Uso personal</span>
        </div>
      </div>
      <button id="logout-btn" class="logout-btn">🚪 Cerrar sesión</button>
    </div>
  `;

  // Navegación
  aside.querySelectorAll('a[data-route]').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const route = link.dataset.route;
      onNavigate(route);

      // Actualizar clase active localmente (además del re-render del router)
      aside.querySelectorAll('a[data-route]').forEach(a => a.classList.remove('active'));
      link.classList.add('active');

      // En móvil, cerrar menú
      aside.classList.remove('open');
      const overlay = document.querySelector('.sidebar-overlay');
      if (overlay) overlay.classList.remove('open');
    });
  });

  // Cerrar sesión
  aside.querySelector('#logout-btn').addEventListener('click', onLogout);

  // Botón cerrar móvil
  aside.querySelector('#close-sidebar-btn').addEventListener('click', () => {
    aside.classList.remove('open');
    const overlay = document.querySelector('.sidebar-overlay');
    if (overlay) overlay.classList.remove('open');
  });

  return aside;
}