// js/components/welcome.js
export function WelcomeView({ onEnter }) {
  const el = document.createElement('section');
  el.className = 'welcome-screen';

  el.innerHTML = `
    <!-- Fondo animado -->
    <div class="welcome-bg">
      <div class="glow glow-1"></div>
      <div class="glow glow-2"></div>
      <div class="glow glow-3"></div>
      <div class="grid-overlay"></div>
    </div>

    <!-- Contenido principal -->
    <div class="welcome-card">
      <div class="welcome-badge">
        <span class="pulse-dot"></span>
        Panel personal · v1.0
      </div>

      <div class="welcome-hero">
        <div class="compass-wrapper">
          <div class="compass-ring"></div>
          <div class="compass-ring ring-2"></div>
          <span class="welcome-icon">🧭</span>
        </div>

        <h1 class="welcome-title">
          Bet<span>Compass</span>
        </h1>
        <p class="welcome-tagline">
          Tu brújula en el mundo de las apuestas
        </p>
      </div>

      <!-- Mini preview dashboard -->
      <div class="preview-box">
        <div class="preview-header">
          <div class="preview-dots">
            <span></span><span></span><span></span>
          </div>
          <span class="preview-label">Vista rápida de tu bankroll</span>
          <span class="preview-live">● EN VIVO</span>
        </div>

        <div class="preview-body">
          <div class="preview-stat">
            <span class="stat-label">Saldo actual</span>
            <span class="stat-value">S/ 2,480.50</span>
            <span class="stat-change up">▲ +12.4%</span>
          </div>

          <div class="preview-chart">
            <svg viewBox="0 0 220 70" preserveAspectRatio="none" class="sparkline">
              <defs>
                <linearGradient id="gradLine" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.55"/>
                  <stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/>
                </linearGradient>
                <linearGradient id="gradStroke" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stop-color="#60a5fa"/>
                  <stop offset="100%" stop-color="#22c55e"/>
                </linearGradient>
              </defs>
              <path d="M0,55 L20,48 L40,52 L60,40 L80,44 L100,30 L120,35 L140,22 L160,26 L180,15 L200,18 L220,8 L220,70 L0,70 Z"
                    fill="url(#gradLine)" />
              <path d="M0,55 L20,48 L40,52 L60,40 L80,44 L100,30 L120,35 L140,22 L160,26 L180,15 L200,18 L220,8"
                    fill="none" stroke="url(#gradStroke)" stroke-width="2.5"
                    stroke-linecap="round" class="spark-path" />
            </svg>
          </div>
        </div>
      </div>

      <!-- Características -->
      <div class="welcome-features">
        <div class="feature-item">
          <div class="feature-icon">📊</div>
          <div class="feature-text">
            <strong>Control total del bankroll</strong>
            <span>Saldo, ROI y evolución en tiempo real</span>
          </div>
        </div>

        <div class="feature-item">
          <div class="feature-icon">🎯</div>
          <div class="feature-text">
            <strong>Simple · Múltiple · BetBuilder</strong>
            <span>Cada tipo con su lógica y cálculo propio</span>
          </div>
        </div>

        <div class="feature-item">
          <div class="feature-icon">📈</div>
          <div class="feature-text">
            <strong>Reportes y estadísticas</strong>
            <span>Exporta a Excel y PDF cuando quieras</span>
          </div>
        </div>
      </div>

      <!-- CTA -->
      <button id="enter-btn" class="btn-primary btn-large cta-btn">
        <span class="cta-text">Entrar al Panel</span>
        <span class="cta-arrow">→</span>
      </button>

      <p class="welcome-footer">
        🔒 Uso personal · Datos seguros con cifrado y RLS
      </p>
    </div>
  `;

  el.querySelector('#enter-btn').addEventListener('click', onEnter);
  return el;
}