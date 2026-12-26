// js/components/earnings.js
import { supabase } from '../supabase.js';

export async function EarningsView() {
  const el = document.createElement('section');
  el.className = 'earn-page';

  el.innerHTML = `<div class="dash-loading">Cargando ganancias...</div>`;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    el.innerHTML = `<div class="earn-empty">Sesión no válida.</div>`;
    return el;
  }

  const { data: settings } = await supabase
    .from('settings')
    .select('currency')
    .eq('user_id', user.id)
    .maybeSingle();

  const currency = settings?.currency ?? 'PEN';
  const currencySymbol = { PEN: 'S/', USD: '$', EUR: '€', COP: '$' }[currency] ?? 'S/';

  let categories = [];
  let bets = [];

  let periodMode = 'month';
  let anchorDate = new Date();

  const catName = (id) => categories.find(c => c.id === id)?.name ?? '';
  const toISO = (d) => d.toLocaleDateString('en-CA');
  const monthNames = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

  async function loadAll() {
    const [{ data: cats }, { data: betsData }] = await Promise.all([
      supabase.from('categories').select('*').eq('user_id', user.id),
      supabase.from('bets').select('*').eq('user_id', user.id).is('deleted_at', null).order('event_date', { ascending: false }),
    ]);

    categories = cats ?? [];
    bets = betsData ?? [];
    render();
  }

  function getPeriodRange() {
    const d = new Date(anchorDate);
    let from, to, label;

    if (periodMode === 'day') {
      from = new Date(d.getFullYear(), d.getMonth(), d.getDate());
      to = new Date(from);
      label = `${String(from.getDate()).padStart(2,'0')} ${monthNames[from.getMonth()]} ${from.getFullYear()}`;
    } else if (periodMode === 'week') {
      const day = d.getDay();
      const diff = (day === 0 ? -6 : 1 - day);
      from = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diff);
      to = new Date(from);
      to.setDate(to.getDate() + 6);
      label = `${from.getDate()} ${monthNames[from.getMonth()].slice(0,3)} → ${to.getDate()} ${monthNames[to.getMonth()].slice(0,3)} ${to.getFullYear()}`;
    } else if (periodMode === 'month') {
      from = new Date(d.getFullYear(), d.getMonth(), 1);
      to = new Date(d.getFullYear(), d.getMonth() + 1, 0);
      label = `${monthNames[from.getMonth()]} ${from.getFullYear()}`;
    } else {
      from = new Date(d.getFullYear(), 0, 1);
      to = new Date(d.getFullYear(), 11, 31);
      label = `Año ${from.getFullYear()}`;
    }

    return { fromISO: toISO(from), toISO: toISO(to), label };
  }

  function shiftPeriod(direction) {
    const d = new Date(anchorDate);
    if (periodMode === 'day') d.setDate(d.getDate() + direction);
    else if (periodMode === 'week') d.setDate(d.getDate() + direction * 7);
    else if (periodMode === 'month') d.setMonth(d.getMonth() + direction);
    else d.setFullYear(d.getFullYear() + direction);
    anchorDate = d;
    render(true);
  }

  function animateCount(element, target, duration = 800, prefix = '', suffix = '', decimals = 2) {
    if (!element) return;
    const start = performance.now();
    const startVal = 0;
    function step(now) {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      const current = startVal + (target - startVal) * eased;
      element.textContent = `${prefix}${current.toFixed(decimals)}${suffix}`;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function render(animate = false) {
    const { fromISO, toISO: toISOStr, label } = getPeriodRange();
    const inPeriod = bets.filter(b => b.event_date >= fromISO && b.event_date <= toISOStr);
    const settled = inPeriod.filter(b => b.status !== 'pending');

    const totalStake = settled.reduce((s, b) => s + Number(b.stake), 0);
    const totalProfit = settled.reduce((s, b) => s + Number(b.profit_loss ?? 0), 0);
    const roi = totalStake > 0 ? (totalProfit / totalStake) * 100 : 0;
    const won = settled.filter(b => b.status === 'won' || b.status === 'half_won').length;
    const lost = settled.filter(b => b.status === 'lost' || b.status === 'half_lost').length;

    const profitClass = totalProfit >= 0 ? 'green' : 'red';
    const roiClass = roi >= 0 ? 'violet' : 'red';

    // Evolución acumulada
    const dayMap = {};
    settled.forEach(b => {
      const d = b.settled_at ? b.settled_at.slice(0, 10) : b.event_date;
      dayMap[d] = (dayMap[d] ?? 0) + Number(b.profit_loss ?? 0);
    });
    const sortedDays = Object.keys(dayMap).sort();
    let acc = 0;
    const evoPoints = sortedDays.map(d => {
      acc += dayMap[d];
      return { date: d, value: acc };
    });

    let evoPath = '', evoArea = '';
    let evoDotsHtml = '';
    if (evoPoints.length > 1) {
      const W = 600, H = 190, P = 18;
      const vals = evoPoints.map(p => p.value);
      const minV = Math.min(...vals, 0);
      const maxV = Math.max(...vals, 0);
      const range = (maxV - minV) || 1;
      const stepX = (W - P * 2) / (evoPoints.length - 1);
      const pts = evoPoints.map((p, i) => {
        const x = P + i * stepX;
        const y = H - P - ((p.value - minV) / range) * (H - P * 2);
        return { x, y, ...p };
      });
      evoPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      evoArea = `${evoPath} L${(P + (evoPoints.length - 1) * stepX).toFixed(1)},${H - P} L${P},${H - P} Z`;

      evoDotsHtml = pts.map((p, i) => `
        <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5" fill="#22c55e" class="earn-dot" style="animation-delay:${0.6 + i * 0.05}s">
          <title>${p.date}: ${p.value >= 0 ? '+' : ''}${currencySymbol} ${p.value.toFixed(2)}</title>
        </circle>
      `).join('');
    }

    el.innerHTML = `
      <div class="earn-bg" aria-hidden="true">
        <div class="glow glow-1"></div>
        <div class="glow glow-2"></div>
      </div>

      <div class="earn-inner">
        <div class="earn-header">
          <div>
            <h2 class="earn-title">💵 Ganancias</h2>
            <p class="earn-subtitle">Analiza tus resultados por día, semana, mes o año</p>
          </div>
        </div>

        <div class="earn-toolbar">
          <div class="period-tabs">
            ${[
              ['day', 'Día'],
              ['week', 'Semana'],
              ['month', 'Mes'],
              ['year', 'Año'],
            ].map(([key, lab]) => `
              <button class="period-tab ${periodMode === key ? 'active' : ''}" data-mode="${key}">
                ${lab}
              </button>
            `).join('')}
          </div>

          <div class="period-nav">
            <button class="nav-arrow-btn" id="period-prev" aria-label="Anterior">←</button>
            <span class="period-label">${label}</span>
            <button class="nav-arrow-btn" id="period-next" aria-label="Siguiente">→</button>
          </div>
        </div>

        <div class="earn-kpi-grid">
          <div class="earn-kpi ${totalProfit >= 0 ? 'profit' : 'loss'}">
            <div class="earn-kpi-label">${totalProfit >= 0 ? 'Ganancia del periodo' : 'Pérdida del periodo'}</div>
            <div class="earn-kpi-value ${profitClass}" id="kpi-profit"></div>
            <div class="earn-kpi-sub">${settled.length} apuestas liquidadas</div>
          </div>

          <div class="earn-kpi">
            <div class="earn-kpi-label">Total apostado</div>
            <div class="earn-kpi-value" id="kpi-stake"></div>
            <div class="earn-kpi-sub">${inPeriod.length} apuestas en total</div>
          </div>

          <div class="earn-kpi roi">
            <div class="earn-kpi-label">ROI del periodo</div>
            <div class="earn-kpi-value ${roiClass}" id="kpi-roi"></div>
            <div class="earn-kpi-sub">${won} ganadas · ${lost} perdidas</div>
          </div>

          <div class="earn-kpi">
            <div class="earn-kpi-label">Apuestas ganadas</div>
            <div class="earn-kpi-value" id="kpi-won"></div>
            <div class="earn-kpi-sub">de ${won + lost} liquidadas</div>
          </div>
        </div>

        <div class="earn-chart-card">
          <h3>Evolución dentro del periodo <span class="tag">${fromISO} → ${toISOStr}</span></h3>
          ${evoPoints.length > 1 ? `
            <svg viewBox="0 0 600 190" preserveAspectRatio="none" class="earn-chart-svg">
              <defs>
                <linearGradient id="earnArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.42"/>
                  <stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/>
                </linearGradient>
                <linearGradient id="earnStroke" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stop-color="#60a5fa"/>
                  <stop offset="100%" stop-color="#22c55e"/>
                </linearGradient>
              </defs>
              <path d="${evoArea}" fill="url(#earnArea)" />
              <path d="${evoPath}" fill="none" stroke="url(#earnStroke)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="earn-line-path" />
              ${evoDotsHtml}
            </svg>
          ` : `<div class="earn-empty">Se necesitan al menos 2 días con apuestas liquidadas para dibujar la curva.</div>`}
        </div>

        <div class="earn-table-card">
          <h3>Apuestas del periodo (${inPeriod.length})</h3>
          ${inPeriod.length === 0 ? `<div class="earn-empty">No hay apuestas en este periodo.</div>` : `
            <table class="earn-table">
              <thead>
                <tr>
                  <th>Fecha</th><th>Evento</th><th>Deporte</th><th>Tipo</th>
                  <th>Monto</th><th>Cuota</th><th>Estado</th><th>Resultado</th>
                </tr>
              </thead>
              <tbody>
                ${inPeriod.map((b, i) => `
                  <tr style="animation-delay:${i * 0.04}s" class="earn-row">
                    <td>${b.event_date}</td>
                    <td>${b.event_name}</td>
                    <td>${catName(b.sport_id) || '-'}</td>
                    <td>${b.bet_category}</td>
                    <td>${currencySymbol} ${Number(b.stake).toFixed(2)}</td>
                    <td>${b.odds}</td>
                    <td>${b.status}</td>
                    <td class="${(b.profit_loss ?? 0) >= 0 ? 'earn-pos' : 'earn-neg'}">
                      ${b.status === 'pending' ? '—' : `${(b.profit_loss ?? 0) >= 0 ? '+' : ''}${currencySymbol} ${Number(b.profit_loss ?? 0).toFixed(2)}`}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `}
        </div>
      </div>
    `;

    // Conteo animado de KPIs
    animateCount(el.querySelector('#kpi-profit'), totalProfit, 800, totalProfit >= 0 ? '+' : '', '');
    // Como queremos símbolo de moneda antes del número, usamos prefijo con símbolo
    const kpiProfit = el.querySelector('#kpi-profit');
    if (kpiProfit) {
      // Rehacer con prefijo correcto
      kpiProfit.textContent = '';
      const start = performance.now();
      function step(now) {
        const p = Math.min((now - start) / 800, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        const current = totalProfit * eased;
        kpiProfit.textContent = `${current >= 0 ? '+' : ''}${currencySymbol} ${current.toFixed(2)}`;
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    const kpiStake = el.querySelector('#kpi-stake');
    if (kpiStake) {
      kpiStake.textContent = '';
      const start = performance.now();
      function step(now) {
        const p = Math.min((now - start) / 800, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        const current = totalStake * eased;
        kpiStake.textContent = `${currencySymbol} ${current.toFixed(2)}`;
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    const kpiRoi = el.querySelector('#kpi-roi');
    if (kpiRoi) {
      kpiRoi.textContent = '';
      const start = performance.now();
      function step(now) {
        const p = Math.min((now - start) / 800, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        const current = roi * eased;
        kpiRoi.textContent = `${current >= 0 ? '+' : ''}${current.toFixed(2)}%`;
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    const kpiWon = el.querySelector('#kpi-won');
    if (kpiWon) {
      kpiWon.textContent = '';
      const start = performance.now();
      function step(now) {
        const p = Math.min((now - start) / 600, 1);
        const eased = 1 - Math.pow(1 - p, 3);
        const current = Math.round(won * eased);
        kpiWon.textContent = `${current}`;
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }

    // Eventos
    el.querySelectorAll('.period-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        periodMode = tab.dataset.mode;
        render(true);
      });
    });
    el.querySelector('#period-prev')?.addEventListener('click', () => shiftPeriod(-1));
    el.querySelector('#period-next')?.addEventListener('click', () => shiftPeriod(1));
  }

  await loadAll();
  return el;
}