// js/components/calendar.js
import { supabase } from '../supabase.js';

export async function CalendarView() {
  const el = document.createElement('section');
  el.className = 'cal-page';

  el.innerHTML = `<div class="dash-loading">Cargando calendario...</div>`;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    el.innerHTML = `<div class="cal-empty">Sesión no válida.</div>`;
    return el;
  }

  const { data: settings } = await supabase
    .from('settings')
    .select('currency')
    .eq('user_id', user.id)
    .maybeSingle();

  const currency = settings?.currency ?? 'PEN';
  const currencySymbol = { PEN: 'S/', USD: '$', EUR: '€', COP: '$' }[currency] ?? 'S/';

  let bets = [];
  const today = new Date();
  let viewYear = today.getFullYear();
  let viewMonth = today.getMonth(); // 0-11
  let selectedDate = today.toLocaleDateString('en-CA');

  const monthNames = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
  const toISO = (d) => d.toLocaleDateString('en-CA');

  const statusLabel = {
    pending: 'Pendiente',
    won: 'Ganada',
    lost: 'Perdida',
    void: 'Anulada',
    half_won: 'Media ganada',
    half_lost: 'Media perdida',
  };

  async function loadBets() {
    const { data, error } = await supabase
      .from('bets')
      .select('*')
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .order('event_date', { ascending: false });

    if (error) {
      el.innerHTML = `<div class="cal-empty">Error al cargar: ${error.message}</div>`;
      return;
    }

    bets = data ?? [];
    render();
  }

  // Agrupar apuestas por día (event_date)
  function groupByDate() {
    const map = {};
    bets.forEach(b => {
      if (!b.event_date) return;
      if (!map[b.event_date]) map[b.event_date] = { bets: [], profit: 0, settledCount: 0 };
      map[b.event_date].bets.push(b);
      if (b.status !== 'pending') {
        map[b.event_date].profit += Number(b.profit_loss ?? 0);
        map[b.event_date].settledCount++;
      }
    });
    return map;
  }

  function render() {
    const byDate = groupByDate();

    // Primer día del mes y día de la semana (Lunes = 0)
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Lunes=0 ... Domingo=6
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();

    // Construir celdas (42 celdas máximo para 6 semanas)
    const cells = [];
    // Días del mes anterior para rellenar
    for (let i = startOffset - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const dt = new Date(viewYear, viewMonth - 1, d);
      cells.push({ date: toISO(dt), dayNum: d, otherMonth: true });
    }
    // Días del mes actual
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(viewYear, viewMonth, d);
      cells.push({ date: toISO(dt), dayNum: d, otherMonth: false });
    }
    // Días del mes siguiente para completar hasta múltiplo de 7 (mínimo 35 celdas)
    const remaining = (7 - (cells.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      const dt = new Date(viewYear, viewMonth + 1, d);
      cells.push({ date: toISO(dt), dayNum: d, otherMonth: true });
    }

    // Resumen del mes
    let monthProfit = 0, monthStake = 0, monthSettled = 0;
    cells.forEach(c => {
      if (c.otherMonth) return;
      const info = byDate[c.date];
      if (info) {
        monthProfit += info.profit;
        monthSettled += info.settledCount;
        info.bets.forEach(b => { monthStake += Number(b.stake); });
      }
    });

    // Detalle del día seleccionado
    const selInfo = byDate[selectedDate];
    const selBets = selInfo?.bets ?? [];
    const selProfit = selInfo?.profit ?? 0;

    el.innerHTML = `
      <div class="cal-inner">
        <div class="cal-header">
          <div>
            <h2 class="cal-title">📅 Calendario</h2>
            <p class="cal-subtitle">Visualiza tu actividad y resultados día a día</p>
          </div>
        </div>

        <div class="cal-toolbar">
          <div class="cal-month-nav">
            <button class="cal-nav-btn" id="cal-prev">←</button>
            <span class="cal-month-label">${monthNames[viewMonth]} ${viewYear}</span>
            <button class="cal-nav-btn" id="cal-next">→</button>
            <button class="cal-today-btn" id="cal-today">Hoy</button>
          </div>

          <div class="cal-month-summary">
            <div class="cal-sum-item">
              <span class="cal-sum-label">Resultado del mes</span>
              <span class="cal-sum-value ${monthProfit >= 0 ? 'green' : 'red'}">
                ${monthProfit >= 0 ? '+' : ''}${currencySymbol} ${monthProfit.toFixed(2)}
              </span>
            </div>
            <div class="cal-sum-item">
              <span class="cal-sum-label">Apostado</span>
              <span class="cal-sum-value">${currencySymbol} ${monthStake.toFixed(2)}</span>
            </div>
            <div class="cal-sum-item">
              <span class="cal-sum-label">Liquidadas</span>
              <span class="cal-sum-value">${monthSettled}</span>
            </div>
          </div>
        </div>

        <div class="cal-grid">
          <!-- Calendario -->
          <div class="cal-card">
            <div class="cal-weekdays">
              ${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(d => `<div class="cal-weekday">${d}</div>`).join('')}
            </div>
            <div class="cal-days">
              ${cells.map((c, i) => {
                const info = byDate[c.date];
                const hasBets = info && info.bets.length > 0;
                const profit = info?.profit ?? 0;
                const isToday = c.date === toISO(today);
                const isSelected = c.date === selectedDate;
                return `
                  <div class="cal-day ${c.otherMonth ? 'other-month' : ''} ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}"
                       data-date="${c.date}" style="animation-delay:${i * 0.008}s">
                    <span class="cal-day-num">${c.dayNum}</span>
                    ${hasBets ? `
                      ${info.settledCount > 0 ? `
                        <span class="cal-day-result ${profit >= 0 ? 'pos' : 'neg'}">
                          ${profit >= 0 ? '+' : ''}${currencySymbol}${profit.toFixed(0)}
                        </span>
                      ` : `<span class="cal-day-result" style="color:var(--muted)">Pend.</span>`}
                      <span class="cal-day-badge">${info.bets.length}</span>
                    ` : ''}
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <!-- Panel detalle -->
          <div class="cal-card cal-detail-card">
            <div class="cal-detail-head">
              <h3>Detalle del día</h3>
              <span class="cal-detail-date">${selectedDate}</span>
            </div>

            ${selBets.length === 0 ? `
              <div class="cal-empty">No hay apuestas registradas en este día.</div>
            ` : `
              <div class="cal-day-summary-box">
                <div class="cal-mini-stat">
                  <strong>${selBets.length}</strong>
                  <span>Apuestas</span>
                </div>
                <div class="cal-mini-stat">
                  <strong class="${selProfit >= 0 ? 'cal-sum-value green' : 'cal-sum-value red'}" style="font-size:0.86rem">
                    ${selProfit >= 0 ? '+' : ''}${currencySymbol}${selProfit.toFixed(2)}
                  </strong>
                  <span>Resultado</span>
                </div>
                <div class="cal-mini-stat">
                  <strong>${selBets.reduce((s,b)=>s+Number(b.stake),0).toFixed(0)}</strong>
                  <span>Apostado</span>
                </div>
              </div>

              <div class="cal-day-bets">
                ${selBets.map((b, i) => `
                  <div class="cal-bet-item" style="animation-delay:${i * 0.04}s">
                    <div class="cal-bet-top">
                      <strong>${b.event_name}</strong>
                      <span class="badge ${b.status}">${statusLabel[b.status] ?? b.status}</span>
                    </div>
                    <div class="cal-bet-meta">
                      <span>${b.bet_category} · ${currencySymbol}${Number(b.stake).toFixed(2)} @ ${b.odds}</span>
                      <span class="cal-bet-result ${(b.profit_loss ?? 0) >= 0 ? 'pos' : 'neg'}">
                        ${b.status === 'pending' ? '—' : `${(b.profit_loss ?? 0) >= 0 ? '+' : ''}${currencySymbol}${Number(b.profit_loss ?? 0).toFixed(2)}`}
                      </span>
                    </div>
                    ${b.selection ? `<div class="cal-bet-meta"><span>${b.selection}</span></div>` : ''}
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    el.querySelector('#cal-prev')?.addEventListener('click', () => {
      viewMonth--;
      if (viewMonth < 0) { viewMonth = 11; viewYear--; }
      render();
    });
    el.querySelector('#cal-next')?.addEventListener('click', () => {
      viewMonth++;
      if (viewMonth > 11) { viewMonth = 0; viewYear++; }
      render();
    });
    el.querySelector('#cal-today')?.addEventListener('click', () => {
      viewYear = today.getFullYear();
      viewMonth = today.getMonth();
      selectedDate = toISO(today);
      render();
    });

    el.querySelectorAll('.cal-day').forEach(cell => {
      cell.addEventListener('click', () => {
        selectedDate = cell.dataset.date;
        const d = new Date(selectedDate + 'T00:00:00');
        if (d.getMonth() !== viewMonth || d.getFullYear() !== viewYear) {
          viewMonth = d.getMonth();
          viewYear = d.getFullYear();
        }
        render();
      });
    });
  }

  await loadBets();
  return el;
}