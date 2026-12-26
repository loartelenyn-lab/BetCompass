// js/components/dashboard.js
import { supabase } from '../supabase.js';

export async function DashboardView() {
  const el = document.createElement('section');
  el.className = 'dashboard';

  el.innerHTML = `
    <div class="dash-header">
      <div>
        <h2 class="dash-title">📊 Dashboard</h2>
        <p class="dash-subtitle">Resumen en tiempo real de tu actividad</p>
      </div>
      <div class="dash-actions">
        <button class="btn-quick" id="quick-bet">+ Nueva apuesta</button>
        <button class="btn-quick btn-ghost" id="quick-deposit">+ Depósito</button>
        <button class="btn-quick btn-ghost" id="quick-withdraw">+ Retiro</button>
      </div>
    </div>
    <div id="dash-loading" class="dash-loading">Cargando datos...</div>
    <div id="dash-content" class="hidden"></div>
  `;

  // Botones rápidos (navegación real por hash, el router de app.js lo escuchará si está listo)
  el.querySelector('#quick-bet')?.addEventListener('click', () => {
    location.hash = '#bets';
  });
  el.querySelector('#quick-deposit')?.addEventListener('click', () => {
    location.hash = '#transactions';
  });
  el.querySelector('#quick-withdraw')?.addEventListener('click', () => {
    location.hash = '#transactions';
  });

  // Obtener usuario
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    el.querySelector('#dash-loading').textContent = 'Sesión no válida.';
    return el;
  }

  // Traer datos en paralelo
  const [
    { data: settings },
    { data: transactions },
    { data: bets },
    { data: bankrollView }
  ] = await Promise.all([
    supabase.from('settings').select('*').eq('user_id', user.id).maybeSingle(),
    supabase.from('transactions').select('*').eq('user_id', user.id).is('deleted_at', null),
    supabase.from('bets').select('*').eq('user_id', user.id).is('deleted_at', null).order('created_at', { ascending: false }),
    supabase.from('v_bankroll').select('*').eq('user_id', user.id).maybeSingle(),
  ]);

  const initialBankroll = Number(settings?.initial_bankroll ?? 0);
  const currency = settings?.currency ?? 'PEN';
  const currencySymbol = { PEN: 'S/', USD: '$', EUR: '€', COP: '$' }[currency] ?? 'S/';

  const txs = transactions ?? [];
  const allBets = bets ?? [];

  // Cálculos
  const totalDeposits = txs.filter(t => t.type === 'deposit').reduce((s, t) => s + Number(t.amount), 0);
  const totalWithdrawals = txs.filter(t => t.type === 'withdrawal').reduce((s, t) => s + Number(t.amount), 0);
  const settledBets = allBets.filter(b => b.status !== 'pending' && b.status !== 'void');
  const pendingBets = allBets.filter(b => b.status === 'pending');

  const totalProfit = settledBets.reduce((s, b) => s + Number(b.profit_loss ?? 0), 0);
  const totalStakeSettled = settledBets.reduce((s, b) => s + Number(b.stake ?? 0), 0);

  const balance = Number(bankrollView?.balance ?? (initialBankroll + totalDeposits - totalWithdrawals + totalProfit));

  // Hoy en zona horaria local (Perú/Bogotá)
  const todayStr = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
  const todayBets = settledBets.filter(b => b.event_date === todayStr);
  const todayProfit = todayBets.reduce((s, b) => s + Number(b.profit_loss ?? 0), 0);
  const todayWonCount = todayBets.filter(b => b.status === 'won' || b.status === 'half_won').length;

  const pendingStake = pendingBets.reduce((s, b) => s + Number(b.stake ?? 0), 0);

  const roi = totalStakeSettled > 0 ? (totalProfit / totalStakeSettled) * 100 : 0;
  const totalWon = settledBets.filter(b => b.status === 'won' || b.status === 'half_won').length;
  const totalLost = settledBets.filter(b => b.status === 'lost' || b.status === 'half_lost').length;
  const winRate = (totalWon + totalLost) > 0 ? Math.round((totalWon / (totalWon + totalLost)) * 100) : 0;

  // Racha actual (días consecutivos con profit neto > 0)
  const profitByDay = {};
  settledBets.forEach(b => {
    const d = b.event_date;
    if (!d) return;
    profitByDay[d] = (profitByDay[d] ?? 0) + Number(b.profit_loss ?? 0);
  });
  let streak = 0;
  const cursor = new Date();
  while (true) {
    const key = cursor.toLocaleDateString('en-CA');
    if ((profitByDay[key] ?? 0) > 0) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
    if (streak > 365) break;
  }

  // Gráfica: últimos 30 días de evolución del bankroll
  const days = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toLocaleDateString('en-CA'));
  }

  let runningBalance = initialBankroll;
  // Sumar movimientos hasta antes del primer día de la gráfica
  const firstDay = days[0];
  txs.forEach(t => {
    if (t.date < firstDay) {
      runningBalance += (t.type === 'deposit' ? 1 : -1) * Number(t.amount);
    }
  });
  settledBets.forEach(b => {
    if ((b.settled_at && b.settled_at.slice(0, 10) < firstDay) || (!b.settled_at && b.event_date < firstDay)) {
      runningBalance += Number(b.profit_loss ?? 0);
    }
  });

  const chartData = days.map(day => {
    txs.forEach(t => {
      if (t.date === day) runningBalance += (t.type === 'deposit' ? 1 : -1) * Number(t.amount);
    });
    settledBets.forEach(b => {
      const d = b.settled_at ? b.settled_at.slice(0, 10) : b.event_date;
      if (d === day) runningBalance += Number(b.profit_loss ?? 0);
    });

    const [y, m, dd] = day.split('-');
    return {
      day: `${dd}/${m}`,
      value: Math.round(runningBalance * 100) / 100,
      change: ''
    };
  });

  // Calcular % de cambio para el tooltip
  chartData.forEach((p, i) => {
    if (i === 0) {
      p.change = '—';
      return;
    }
    const prev = chartData[i - 1].value;
    if (prev === 0) {
      p.change = '—';
    } else {
      const pct = ((p.value - prev) / Math.abs(prev)) * 100;
      p.change = `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
    }
  });

  const recentBets = allBets.slice(0, 5);
  const statusLabel = { won: 'Ganada', lost: 'Perdida', pending: 'Pendiente', void: 'Anulada', half_won: 'Media ganada', half_lost: 'Media perdida' };

  const fmt = (n) => `${currencySymbol} ${Number(n).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  // Construir contenido
  const content = el.querySelector('#dash-content');

  const kpis = [
    { label: 'Saldo actual', value: fmt(balance), change: initialBankroll ? `${fmt(initialBankroll)} inicial` : 'Sin bankroll inicial', trend: balance >= initialBankroll ? 'up' : 'down', icon: '💰', color: 'blue' },
    { label: 'Ganancia hoy', value: `${todayProfit >= 0 ? '+' : ''}${fmt(todayProfit)}`, change: todayWonCount ? `${todayWonCount} ganadas hoy` : 'Sin apuestas liquidadas', trend: todayProfit >= 0 ? 'up' : 'down', icon: '📈', color: 'green' },
    { label: 'Apuestas pendientes', value: `${pendingBets.length}`, change: `${fmt(pendingStake)} en juego`, trend: 'neutral', icon: '⏳', color: 'amber' },
    { label: 'ROI acumulado', value: `${roi >= 0 ? '+' : ''}${roi.toFixed(2)}%`, change: `${settledBets.length} liquidadas`, trend: roi >= 0 ? 'up' : 'down', icon: '🎯', color: 'violet' },
  ];

  content.innerHTML = `
    <div class="kpi-grid">
      ${kpis.map((k, i) => `
        <div class="kpi-card kpi-${k.color}" style="animation-delay:${i * 0.08}s">
          <div class="kpi-top">
            <span class="kpi-icon">${k.icon}</span>
            <span class="kpi-label">${k.label}</span>
          </div>
          <div class="kpi-value">${k.value}</div>
          <div class="kpi-change ${k.trend}">${k.change}</div>
        </div>
      `).join('')}
    </div>

    <div class="dash-row">
      <div class="card chart-card">
        <div class="card-head">
          <h3>Evolución del bankroll</h3>
          <span class="card-tag">Últimos 30 días</span>
        </div>
        <div class="chart-wrap" id="chart-wrap">
          <svg viewBox="0 0 600 220" preserveAspectRatio="none" class="dash-chart" id="dash-chart">
            <defs>
              <linearGradient id="dashArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.45"/>
                <stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/>
              </linearGradient>
              <linearGradient id="dashLine" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stop-color="#60a5fa"/>
                <stop offset="100%" stop-color="#22c55e"/>
              </linearGradient>
            </defs>
            <g stroke="rgba(148,163,184,0.12)" stroke-width="1">
              <line x1="0" y1="44" x2="600" y2="44"/>
              <line x1="0" y1="88" x2="600" y2="88"/>
              <line x1="0" y1="132" x2="600" y2="132"/>
              <line x1="0" y1="176" x2="600" y2="176"/>
            </g>
            <path id="chart-area" d="" fill="url(#dashArea)" />
            <path id="chart-line" d="" fill="none" stroke="url(#dashLine)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
            <line id="chart-guide" x1="0" y1="0" x2="0" y2="220" stroke="rgba(148,163,184,0.35)" stroke-dasharray="4 4" stroke-width="1" opacity="0" />
            <circle id="chart-dot" r="6" fill="#22c55e" opacity="0" />
          </svg>
          <div id="chart-tooltip" class="chart-tooltip hidden">
            <span class="tt-day"></span>
            <strong class="tt-val"></strong>
            <span class="tt-change"></span>
          </div>
        </div>
      </div>

      <div class="card recent-card">
        <div class="card-head">
          <h3>Últimas apuestas</h3>
          <span class="card-tag">${recentBets.length} recientes</span>
        </div>
        ${recentBets.length === 0 ? `
          <div class="empty-state">Aún no tienes apuestas registradas.</div>
        ` : `
          <div class="recent-list">
            ${recentBets.map((b, i) => `
              <div class="recent-item" style="animation-delay:${0.15 + i * 0.07}s">
                <div class="recent-info">
                  <strong>${b.event_name}</strong>
                  <span>${b.bet_category} · ${fmt(b.stake)} @ ${b.odds}</span>
                </div>
                <div class="recent-right">
                  <span class="badge ${b.status}">${statusLabel[b.status] ?? b.status}</span>
                  <span class="recent-result ${b.profit_loss > 0 ? 'up' : b.profit_loss < 0 ? 'down' : ''}">
                    ${b.status === 'pending' ? 'Pendiente' : `${b.profit_loss >= 0 ? '+' : ''}${fmt(b.profit_loss)}`}
                  </span>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    </div>

    <div class="dash-row dash-row-bottom">
      <div class="card stat-card">
        <div class="card-head">
          <h3>Tasa de acierto</h3>
          <span class="card-tag">Histórico</span>
        </div>
        <div class="stat-big">
          <span class="stat-big-value" id="winrate-val" data-target="${winRate}">0%</span>
          <span class="stat-big-sub">${totalWon} ganadas de ${totalWon + totalLost} liquidadas</span>
        </div>
        <div class="progress">
          <div class="progress-bar" id="winrate-bar" style="width:${winRate}%"></div>
        </div>
      </div>

      <div class="card stat-card">
        <div class="card-head">
          <h3>Racha actual</h3>
          <span class="card-tag">Días consecutivos</span>
        </div>
        <div class="stat-big">
          <span class="stat-big-value streak-up">🔥 <span id="streak-val" data-target="${streak}">0</span></span>
          <span class="stat-big-sub">${streak > 0 ? 'Días ganando seguidos' : 'Sin racha activa'}</span>
        </div>
        <div class="streak-days">
          ${Array.from({ length: 7 }).map((_, i) => `
            <div class="streak-day ${i < streak ? 'win' : ''}" style="animation-delay:${0.1 + i * 0.08}s">${['L','M','M','J','V','S','D'][i]}</div>
          `).join('')}
        </div>
      </div>
    </div>
  `;

  // Ocultar loading y mostrar contenido
  el.querySelector('#dash-loading').classList.add('hidden');
  content.classList.remove('hidden');

  // Dibujar gráfica
  drawChart(el, chartData);

  // Animaciones de conteo
  const winrateVal = el.querySelector('#winrate-val');
  const streakVal = el.querySelector('#streak-val');
  if (winrateVal) animateCount(winrateVal, 900);
  if (streakVal) animateCount(streakVal, 700);

  return el;
}

function drawChart(el, chartData) {
  const svg = el.querySelector('#dash-chart');
  const line = el.querySelector('#chart-line');
  const area = el.querySelector('#chart-area');
  const guide = el.querySelector('#chart-guide');
  const dot = el.querySelector('#chart-dot');
  const tooltip = el.querySelector('#chart-tooltip');

  if (!svg || !line || !area) return;

  const W = 600, H = 220, PAD_TOP = 20, PAD_BOTTOM = 20;
  const values = chartData.map(d => d.value);
  const minV = Math.min(...values) * 0.98 || 0;
  const maxV = Math.max(...values) * 1.02 || 100;
  const range = maxV - minV || 1;
  const xStep = W / Math.max(1, chartData.length - 1);

  const points = chartData.map((d, i) => {
    const x = i * xStep;
    const y = H - PAD_BOTTOM - ((d.value - minV) / range) * (H - PAD_TOP - PAD_BOTTOM);
    return { x, y, ...d };
  });

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${W},${H} L0,${H} Z`;

  line.setAttribute('d', linePath);
  area.setAttribute('d', areaPath);

  const len = line.getTotalLength();
  line.style.strokeDasharray = len;
  line.style.strokeDashoffset = len;
  line.style.animation = 'drawLine 1.8s ease-out 0.2s forwards';

  function handleMove(clientX) {
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    const clamped = Math.max(0, Math.min(W, relX));
    const idx = Math.round(clamped / xStep);
    const p = points[idx];
    if (!p) return;

    guide.setAttribute('x1', p.x);
    guide.setAttribute('x2', p.x);
    guide.setAttribute('opacity', '1');

    dot.setAttribute('cx', p.x);
    dot.setAttribute('cy', p.y);
    dot.setAttribute('opacity', '1');

    tooltip.classList.remove('hidden');
    tooltip.querySelector('.tt-day').textContent = p.day;
    tooltip.querySelector('.tt-val').textContent = `S/ ${Number(p.value).toLocaleString('es-PE', { minimumFractionDigits: 2 })}`;
    const ch = tooltip.querySelector('.tt-change');
    ch.textContent = p.change;
    ch.className = 'tt-change ' + (String(p.change).startsWith('+') ? 'up' : 'down');

    const leftPct = (p.x / W) * 100;
    tooltip.style.left = `${leftPct}%`;
    tooltip.style.top = `${(p.y / H) * 100}%`;
  }

  svg.addEventListener('mousemove', (e) => handleMove(e.clientX));
  svg.addEventListener('touchmove', (e) => {
    if (e.touches[0]) handleMove(e.touches[0].clientX);
  }, { passive: true });

  function handleLeave() {
    guide.setAttribute('opacity', '0');
    dot.setAttribute('opacity', '0');
    tooltip.classList.add('hidden');
  }
  svg.addEventListener('mouseleave', handleLeave);
  svg.addEventListener('touchend', handleLeave);
}

function animateCount(element, duration = 1000) {
  const target = Number(element.dataset.target);
  const start = performance.now();
  function step(now) {
    const progress = Math.min((now - start) / duration, 1);
    const current = Math.round(progress * target);
    element.textContent = current + (element.id === 'winrate-val' ? '%' : '');
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}