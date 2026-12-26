// js/components/reports.js
import { supabase } from '../supabase.js';

export async function ReportsView() {
  const el = document.createElement('section');
  el.className = 'rp-page';

  el.innerHTML = `<div class="dash-loading">Cargando reportes...</div>`;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    el.innerHTML = `<div class="rp-msg err">Sesión no válida.</div>`;
    return el;
  }

  const { data: settings } = await supabase
    .from('settings')
    .select('currency')
    .eq('user_id', user.id)
    .maybeSingle();

  const currency = settings?.currency ?? 'PEN';
  const currencySymbol = { PEN: 'S/', USD: '$', EUR: '€', COP: '$' }[currency] ?? 'S/';

  const today = new Date();
  const toISO = (d) => d.toLocaleDateString('en-CA');
  const start30 = new Date();
  start30.setDate(today.getDate() - 29);

  let dateFrom = toISO(start30);
  let dateTo = toISO(today);

  let categories = [];
  let bets = [];
  let selectionsByBet = {};
  let transactions = [];

  const catName = (id) => categories.find(c => c.id === id)?.name ?? '';

  async function loadAll() {
    const [{ data: cats }, { data: betsData }, { data: txsData }] = await Promise.all([
      supabase.from('categories').select('*').eq('user_id', user.id),
      supabase.from('bets').select('*').eq('user_id', user.id).is('deleted_at', null).order('event_date', { ascending: false }),
      supabase.from('transactions').select('*').eq('user_id', user.id).is('deleted_at', null).order('date', { ascending: false }),
    ]);

    categories = cats ?? [];
    bets = betsData ?? [];
    transactions = txsData ?? [];

    const ids = bets.filter(b => b.bet_category !== 'simple').map(b => b.id);
    if (ids.length) {
      const { data: sels } = await supabase.from('selections').select('*').in('bet_id', ids);
      selectionsByBet = {};
      (sels ?? []).forEach(s => {
        if (!selectionsByBet[s.bet_id]) selectionsByBet[s.bet_id] = [];
        selectionsByBet[s.bet_id].push(s);
      });
    } else {
      selectionsByBet = {};
    }

    render();
  }

  function inRange(dateStr) {
    if (!dateStr) return false;
    return dateStr >= dateFrom && dateStr <= dateTo;
  }

  function getFilteredData() {
    const fBets = bets.filter(b => inRange(b.event_date));
    const fTxs = transactions.filter(t => inRange(t.date));
    return { fBets, fTxs };
  }

  function computeStats(fBets, fTxs) {
    const settled = fBets.filter(b => b.status !== 'pending');
    const won = settled.filter(b => b.status === 'won' || b.status === 'half_won').length;
    const lost = settled.filter(b => b.status === 'lost' || b.status === 'half_lost').length;
    const totalStake = settled.reduce((s, b) => s + Number(b.stake), 0);
    const totalProfit = settled.reduce((s, b) => s + Number(b.profit_loss ?? 0), 0);
    const roi = totalStake > 0 ? (totalProfit / totalStake) * 100 : 0;
    const winRate = (won + lost) > 0 ? Math.round((won / (won + lost)) * 100) : 0;

    const deposits = fTxs.filter(t => t.type === 'deposit').reduce((s, t) => s + Number(t.amount), 0);
    const withdrawals = fTxs.filter(t => t.type === 'withdrawal').reduce((s, t) => s + Number(t.amount), 0);

    const byType = {
      simple: fBets.filter(b => b.bet_category === 'simple'),
      multiple: fBets.filter(b => b.bet_category === 'multiple'),
      betbuilder: fBets.filter(b => b.bet_category === 'betbuilder'),
    };

    const bySport = {};
    settled.forEach(b => {
      const name = catName(b.sport_id) || 'Sin deporte';
      bySport[name] = (bySport[name] ?? 0) + Number(b.profit_loss ?? 0);
    });

    const oddsRanges = [
      { label: '1.0 - 1.5', min: 1, max: 1.5 },
      { label: '1.5 - 2.0', min: 1.5, max: 2 },
      { label: '2.0 - 3.0', min: 2, max: 3 },
      { label: '3.0+', min: 3, max: 999 },
    ].map(r => {
      const arr = settled.filter(b => Number(b.odds) >= r.min && Number(b.odds) < r.max);
      const profit = arr.reduce((s, b) => s + Number(b.profit_loss ?? 0), 0);
      return { ...r, count: arr.length, profit };
    });

    return {
      totalBets: fBets.length,
      settledCount: settled.length,
      pendingCount: fBets.length - settled.length,
      won, lost, winRate,
      totalStake, totalProfit, roi,
      deposits, withdrawals,
      byType, bySport, oddsRanges,
      settled
    };
  }

  function render() {
    const { fBets, fTxs } = getFilteredData();
    const stats = computeStats(fBets, fTxs);

    const profitClass = stats.totalProfit >= 0 ? 'green' : 'red';
    const roiClass = stats.roi >= 0 ? 'violet' : 'red';

    const dayMap = {};
    stats.settled.forEach(b => {
      const d = b.settled_at ? b.settled_at.slice(0, 10) : b.event_date;
      dayMap[d] = (dayMap[d] ?? 0) + Number(b.profit_loss ?? 0);
    });
    const sortedDays = Object.keys(dayMap).sort();
    let acc = 0;
    const evoPoints = sortedDays.map(d => {
      acc += dayMap[d];
      return { date: d, value: acc };
    });

    let evoPath = '';
    let evoArea = '';
    if (evoPoints.length > 1) {
      const W = 500, H = 170, P = 16;
      const vals = evoPoints.map(p => p.value);
      const minV = Math.min(...vals, 0);
      const maxV = Math.max(...vals, 0);
      const range = (maxV - minV) || 1;
      const stepX = (W - P * 2) / (evoPoints.length - 1);
      const pts = evoPoints.map((p, i) => {
        const x = P + i * stepX;
        const y = H - P - ((p.value - minV) / range) * (H - P * 2);
        return { x, y };
      });
      evoPath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
      evoArea = `${evoPath} L${(P + (evoPoints.length - 1) * stepX).toFixed(1)},${H - P} L${P},${H - P} Z`;
    }

    const sportEntries = Object.entries(stats.bySport).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6);
    const maxSportAbs = Math.max(...sportEntries.map(([, v]) => Math.abs(v)), 1);

    const sportsBarsHtml = sportEntries.length
      ? sportEntries.map(([name, val], i) => {
          const pct = Math.min(100, (Math.abs(val) / maxSportAbs) * 100);
          return `
            <div class="rp-bar-row" style="animation-delay:${i * 0.06}s">
              <div class="rp-bar-head">
                <span>${name}</span>
                <span class="${val >= 0 ? 'rp-pos' : 'rp-neg'}">${val >= 0 ? '+' : ''}${currencySymbol} ${val.toFixed(2)}</span>
              </div>
              <div class="rp-bar-track">
                <div class="rp-bar-fill ${val < 0 ? 'neg' : ''}" style="width:${pct}%"></div>
              </div>
            </div>
          `;
        }).join('')
      : `<div class="rp-empty">Sin apuestas liquidadas en este rango.</div>`;

    el.innerHTML = `
      <div class="rp-bg" aria-hidden="true">
        <div class="glow glow-1"></div>
        <div class="glow glow-2"></div>
      </div>

      <div class="rp-inner">
        <div class="rp-header">
          <div>
            <h2 class="rp-title">📈 Reportes y Estadísticas</h2>
            <p class="rp-subtitle">Análisis detallado de tu rendimiento por rango de fechas</p>
          </div>
        </div>

        <div class="rp-toolbar">
          <div class="rp-date-group">
            <label>Desde</label>
            <input type="date" id="rp-from" value="${dateFrom}" />
            <label>Hasta</label>
            <input type="date" id="rp-to" value="${dateTo}" />
            <div class="rp-quick-dates">
              <button class="filter-chip" data-quick="today">Hoy</button>
              <button class="filter-chip" data-quick="7d">7 días</button>
              <button class="filter-chip" data-quick="month">Este mes</button>
              <button class="filter-chip" data-quick="30d">30 días</button>
            </div>
          </div>

          <div class="rp-export-group">
            <button class="rp-btn excel" id="rp-export-excel">⬇️ Exportar Excel</button>
            <button class="rp-btn pdf" id="rp-export-pdf">⬇️ Exportar PDF</button>
            <button class="rp-btn refresh" id="rp-refresh">⟳ Actualizar</button>
          </div>
        </div>

        <div class="rp-kpi-grid">
          <div class="rp-kpi">
            <div class="rp-kpi-label">Total apostado</div>
            <div class="rp-kpi-value">${currencySymbol} ${stats.totalStake.toFixed(2)}</div>
            <div class="rp-kpi-sub">${stats.settledCount} apuestas liquidadas</div>
          </div>
          <div class="rp-kpi ${stats.totalProfit >= 0 ? 'profit' : 'loss'}">
            <div class="rp-kpi-label">${stats.totalProfit >= 0 ? 'Ganancia neta' : 'Pérdida neta'}</div>
            <div class="rp-kpi-value ${profitClass}">
              ${stats.totalProfit >= 0 ? '+' : ''}${currencySymbol} ${stats.totalProfit.toFixed(2)}
            </div>
            <div class="rp-kpi-sub">${stats.totalProfit >= 0 ? '🟢 Resultado positivo' : '🔴 Resultado negativo'}</div>
          </div>
          <div class="rp-kpi roi">
            <div class="rp-kpi-label">ROI del periodo</div>
            <div class="rp-kpi-value ${roiClass}">${stats.roi >= 0 ? '+' : ''}${stats.roi.toFixed(2)}%</div>
            <div class="rp-kpi-sub">${stats.won} ganadas / ${stats.lost} perdidas</div>
          </div>
          <div class="rp-kpi">
            <div class="rp-kpi-label">Depósitos / Retiros</div>
            <div class="rp-kpi-value" style="font-size:1.2rem">
              <span class="rp-pos">+${currencySymbol}${stats.deposits.toFixed(0)}</span> /
              <span class="rp-neg">-${currencySymbol}${stats.withdrawals.toFixed(0)}</span>
            </div>
            <div class="rp-kpi-sub">${fTxs.length} movimientos</div>
          </div>
        </div>

        <div class="rp-charts-grid">
          <div class="rp-chart-card">
            <h3>Evolución acumulada del resultado <span class="tag">${dateFrom} → ${dateTo}</span></h3>
            ${evoPoints.length > 1 ? `
              <svg viewBox="0 0 500 170" preserveAspectRatio="none" class="rp-line-svg">
                <defs>
                  <linearGradient id="rpArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.4"/>
                    <stop offset="100%" stop-color="#3b82f6" stop-opacity="0"/>
                  </linearGradient>
                  <linearGradient id="rpStroke" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stop-color="#60a5fa"/>
                    <stop offset="100%" stop-color="#22c55e"/>
                  </linearGradient>
                </defs>
                <path d="${evoArea}" fill="url(#rpArea)" />
                <path d="${evoPath}" fill="none" stroke="url(#rpStroke)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="rp-line-path" />
              </svg>
            ` : `<div class="rp-empty">Se necesitan al menos 2 días liquidados para mostrar la curva.</div>`}
          </div>

          <div class="rp-chart-card">
            <h3>Ganancia/Pérdida por deporte</h3>
            <div class="rp-bars">${sportsBarsHtml}</div>
            <div class="rp-types-row">
              <div class="rp-type-box"><strong>${stats.byType.simple.length}</strong><span>Simple</span></div>
              <div class="rp-type-box"><strong>${stats.byType.multiple.length}</strong><span>Múltiple</span></div>
              <div class="rp-type-box"><strong>${stats.byType.betbuilder.length}</strong><span>BetBuilder</span></div>
            </div>
          </div>
        </div>

        <div class="rp-table-card">
          <h3>Rendimiento por rango de cuota</h3>
          <table class="rp-table">
            <thead><tr><th>Rango</th><th>Apuestas</th><th>Resultado neto</th></tr></thead>
            <tbody>
              ${stats.oddsRanges.map(r => `
                <tr>
                  <td>${r.label}</td>
                  <td>${r.count}</td>
                  <td class="${r.profit >= 0 ? 'rp-pos' : 'rp-neg'}">${r.profit >= 0 ? '+' : ''}${currencySymbol} ${r.profit.toFixed(2)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <div class="rp-table-card">
          <h3>Detalle de apuestas en el rango (${fBets.length})</h3>
          ${fBets.length === 0 ? `<div class="rp-empty">No hay apuestas en este rango de fechas.</div>` : `
            <table class="rp-table">
              <thead>
                <tr>
                  <th>Fecha</th><th>Evento</th><th>Deporte</th><th>Tipo</th>
                  <th>Monto</th><th>Cuota</th><th>Fondos</th><th>Estado</th><th>Resultado</th>
                </tr>
              </thead>
              <tbody>
                ${fBets.map(b => `
                  <tr>
                    <td>${b.event_date}</td>
                    <td>${b.event_name}</td>
                    <td>${catName(b.sport_id) || '-'}</td>
                    <td>${b.bet_category}</td>
                    <td>${currencySymbol} ${Number(b.stake).toFixed(2)}</td>
                    <td>${b.odds}</td>
                    <td>${b.fund_type}</td>
                    <td>${b.status}</td>
                    <td class="${(b.profit_loss ?? 0) >= 0 ? 'rp-pos' : 'rp-neg'}">
                      ${b.status === 'pending' ? '—' : `${(b.profit_loss ?? 0) >= 0 ? '+' : ''}${currencySymbol} ${Number(b.profit_loss ?? 0).toFixed(2)}`}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `}
        </div>

        <div class="rp-table-card">
          <h3>Detalle de movimientos en el rango (${fTxs.length})</h3>
          ${fTxs.length === 0 ? `<div class="rp-empty">No hay movimientos en este rango.</div>` : `
            <table class="rp-table">
              <thead><tr><th>Fecha</th><th>Tipo</th><th>Método</th><th>Monto</th><th>Nota</th></tr></thead>
              <tbody>
                ${fTxs.map(t => `
                  <tr>
                    <td>${t.date}</td>
                    <td>${t.type === 'deposit' ? 'Depósito' : 'Retiro'}</td>
                    <td>${t.method ?? '-'}</td>
                    <td class="${t.type === 'deposit' ? 'rp-pos' : 'rp-neg'}">
                      ${t.type === 'deposit' ? '+' : '-'}${currencySymbol} ${Number(t.amount).toFixed(2)}
                    </td>
                    <td>${t.note ?? '-'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          `}
        </div>

        <div id="rp-msg" class="rp-msg hidden"></div>
      </div>
    `;

    bindEvents();
  }

  function showMsg(type, text) {
    const msg = el.querySelector('#rp-msg');
    if (!msg) return;
    msg.textContent = text;
    msg.className = `rp-msg ${type}`;
  }

  function bindEvents() {
    el.querySelector('#rp-from')?.addEventListener('change', (e) => {
      dateFrom = e.target.value;
      render();
    });
    el.querySelector('#rp-to')?.addEventListener('change', (e) => {
      dateTo = e.target.value;
      render();
    });

    el.querySelectorAll('[data-quick]').forEach(btn => {
      btn.addEventListener('click', () => {
        const todayD = new Date();
        if (btn.dataset.quick === 'today') {
          dateFrom = toISO(todayD);
          dateTo = toISO(todayD);
        } else if (btn.dataset.quick === '7d') {
          const d = new Date(); d.setDate(d.getDate() - 6);
          dateFrom = toISO(d); dateTo = toISO(todayD);
        } else if (btn.dataset.quick === 'month') {
          dateFrom = toISO(new Date(todayD.getFullYear(), todayD.getMonth(), 1));
          dateTo = toISO(todayD);
        } else if (btn.dataset.quick === '30d') {
          const d = new Date(); d.setDate(d.getDate() - 29);
          dateFrom = toISO(d); dateTo = toISO(todayD);
        }
        render();
      });
    });

    el.querySelector('#rp-refresh')?.addEventListener('click', loadAll);
    el.querySelector('#rp-export-excel')?.addEventListener('click', exportExcel);
    el.querySelector('#rp-export-pdf')?.addEventListener('click', exportPDF);
  }

  // ================= EXPORTAR EXCEL =================
  function exportExcel() {
    if (typeof XLSX === 'undefined') {
      showMsg('err', 'La librería de Excel no cargó.');
      return;
    }
    const { fBets, fTxs } = getFilteredData();
    const stats = computeStats(fBets, fTxs);

    const wb = XLSX.utils.book_new();

    const resumenRows = [
      ['BetCompass — Reporte', ''],
      ['Rango de fechas', `${dateFrom} a ${dateTo}`],
      ['Moneda', currency],
      ['', ''],
      ['Métrica', 'Valor'],
      ['Total apostado', stats.totalStake],
      ['Apuestas liquidadas', stats.settledCount],
      ['Ganadas', stats.won],
      ['Perdidas', stats.lost],
      ['Tasa de acierto (%)', stats.winRate],
      ['Ganancia/Pérdida neta', stats.totalProfit],
      ['Resultado', stats.totalProfit >= 0 ? 'GANANCIA' : 'PÉRDIDA'],
      ['ROI (%)', Number(stats.roi.toFixed(2))],
      ['Depósitos', stats.deposits],
      ['Retiros', stats.withdrawals],
    ];
    const wsResumen = XLSX.utils.aoa_to_sheet(resumenRows);
    XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen');

    const betsRows = [
      ['Fecha', 'Evento', 'Deporte', 'Liga', 'Casa', 'Tipo', 'Selección', 'Monto', 'Cuota', 'Retorno potencial', 'Fondos', 'Estado', 'Ganancia/Pérdida', 'Notas']
    ];
    fBets.forEach(b => {
      betsRows.push([
        b.event_date,
        b.event_name,
        catName(b.sport_id) || '',
        catName(b.league_id) || '',
        catName(b.bookmaker_id) || '',
        b.bet_category,
        b.selection ?? '',
        Number(b.stake),
        Number(b.odds),
        Number(b.potential_return),
        b.fund_type,
        b.status,
        Number(b.profit_loss ?? 0),
        b.notes ?? ''
      ]);
    });
    const wsBets = XLSX.utils.aoa_to_sheet(betsRows);
    XLSX.utils.book_append_sheet(wb, wsBets, 'Apuestas');

    const txRows = [['Fecha', 'Tipo', 'Método', 'Casa', 'Monto', 'Nota']];
    fTxs.forEach(t => {
      txRows.push([
        t.date,
        t.type === 'deposit' ? 'Depósito' : 'Retiro',
        t.method ?? '',
        catName(t.bookmaker_id) || '',
        Number(t.amount),
        t.note ?? ''
      ]);
    });
    const wsTx = XLSX.utils.aoa_to_sheet(txRows);
    XLSX.utils.book_append_sheet(wb, wsTx, 'Movimientos');

    const fileName = `BetCompass_Reporte_${dateFrom}_a_${dateTo}.xlsx`;
    XLSX.writeFile(wb, fileName);
    showMsg('ok', '✅ Excel exportado correctamente.');
  }

  // ================= EXPORTAR PDF PROFESIONAL =================
  async function exportPDF() {
    if (typeof window.jspdf === 'undefined') {
      showMsg('err', 'La librería de PDF no cargó.');
      return;
    }

    const { fBets, fTxs } = getFilteredData();
    const stats = computeStats(fBets, fTxs);

    // Recalcular sportEntries aquí para evitar ReferenceError
    const sportEntries = Object.entries(stats.bySport)
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
      .slice(0, 6);

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'pt', 'a4');

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 40;
    const contentW = pageW - margin * 2;
    const isProfit = stats.totalProfit >= 0;

    const rgb = (arr) => doc.setTextColor(arr[0], arr[1], arr[2]);
    const fill = (arr) => doc.setFillColor(arr[0], arr[1], arr[2]);
    const draw = (arr) => doc.setDrawColor(arr[0], arr[1], arr[2]);

    // ---- ENCABEZADO ----
    fill([15, 23, 42]);
    doc.rect(0, 0, pageW, 96, 'F');
    fill([59, 130, 246]);
    doc.rect(0, 94, pageW, 2, 'F');

    doc.setTextColor(241, 245, 249);
    doc.setFontSize(22);
    doc.setFont(undefined, 'bold');
    doc.text('BetCompass', margin, 42);

    doc.setFontSize(12);
    doc.setFont(undefined, 'normal');
    doc.setTextColor(148, 163, 184);
    doc.text('Reporte de Rendimiento', margin + 138, 42);

    doc.setFontSize(9);
    doc.setTextColor(203, 213, 225);
    doc.text(`Periodo: ${dateFrom}  →  ${dateTo}`, margin, 66);
    doc.text(`Moneda: ${currency}`, pageW - margin - 90, 66);
    doc.text(`Generado: ${new Date().toLocaleString('es-PE')}`, pageW - margin - 200, 82);

    let y = 122;

    // ---- BANNER RESULTADO ----
    fill(isProfit ? [22, 163, 74] : [220, 38, 38]);
    doc.roundedRect(margin, y, contentW, 58, 10, 10, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(10);
    doc.setFont(undefined, 'bold');
    doc.text(`${isProfit ? 'GANANCIA' : 'PÉRDIDA'} NETA DEL PERIODO`, margin + 16, y + 20);
    doc.setFontSize(20);
    doc.text(`${isProfit ? '+' : ''}${currencySymbol} ${stats.totalProfit.toFixed(2)}`, margin + 16, y + 44);
    doc.setFontSize(10);
    doc.text(`ROI: ${stats.roi >= 0 ? '+' : ''}${stats.roi.toFixed(2)}%`, pageW - margin - 115, y + 36);
    y += 80;

    // ---- TARJETAS KPI ----
    const kpiCards = [
      { label: 'TOTAL APOSTADO', value: `${currencySymbol} ${stats.totalStake.toFixed(2)}`, sub: `${stats.settledCount} liquidadas`, color: [59, 130, 246] },
      { label: isProfit ? 'GANANCIA NETA' : 'PÉRDIDA NETA', value: `${isProfit ? '+' : ''}${currencySymbol} ${stats.totalProfit.toFixed(2)}`, sub: `${stats.won}G / ${stats.lost}P`, color: isProfit ? [22, 163, 74] : [220, 38, 38] },
      { label: 'ROI DEL PERIODO', value: `${stats.roi >= 0 ? '+' : ''}${stats.roi.toFixed(2)}%`, sub: `Acierto ${stats.winRate}%`, color: [139, 92, 246] },
      { label: 'DEPÓSITOS / RETIROS', value: `${currencySymbol}${stats.deposits.toFixed(0)} / ${currencySymbol}${stats.withdrawals.toFixed(0)}`, sub: `${fTxs.length} mov.`, color: [245, 158, 11] },
    ];
    const cardW = (contentW - 24) / 4;
    const cardH = 66;
    kpiCards.forEach((c, i) => {
      const x = margin + i * (cardW + 8);
      fill([248, 250, 252]);
      draw([226, 232, 240]);
      doc.roundedRect(x, y, cardW, cardH, 8, 8, 'FD');
      fill(c.color);
      doc.roundedRect(x, y, cardW, 4, 2, 2, 'F');
      rgb([100, 116, 139]);
      doc.setFontSize(7);
      doc.setFont(undefined, 'bold');
      doc.text(c.label, x + 8, y + 18);
      rgb([15, 23, 42]);
      doc.setFontSize(c.value.length > 16 ? 10 : 12);
      doc.text(c.value, x + 8, y + 37);
      rgb([100, 116, 139]);
      doc.setFontSize(7);
      doc.setFont(undefined, 'normal');
      doc.text(c.sub, x + 8, y + 54);
    });
    y += cardH + 22;

    // ---- RESUMEN EJECUTIVO (2 columnas) ----
    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    rgb([15, 23, 42]);
    doc.text('Resumen ejecutivo', margin, y);
    y += 10;

    const halfW = (contentW - 16) / 2;
    const boxH = 96;

    fill([248, 250, 252]);
    draw([226, 232, 240]);
    doc.roundedRect(margin, y, halfW, boxH, 6, 6, 'FD');
    rgb([71, 85, 105]);
    doc.setFontSize(7.5);
    doc.setFont(undefined, 'bold');
    doc.text('ACTIVIDAD EN EL PERIODO', margin + 10, y + 14);
    rgb([30, 41, 59]);
    doc.setFontSize(9);
    doc.setFont(undefined, 'normal');
    const actLines = [
      `Apuestas totales: ${stats.totalBets}`,
      `Liquidadas: ${stats.settledCount}  ·  Pendientes: ${stats.pendingCount}`,
      `Ganadas: ${stats.won}  ·  Perdidas: ${stats.lost}`,
      `Tasa de acierto: ${stats.winRate}%`,
      `Total apostado (liquidado): ${currencySymbol} ${stats.totalStake.toFixed(2)}`,
      `Depósitos: ${currencySymbol} ${stats.deposits.toFixed(2)}  ·  Retiros: ${currencySymbol} ${stats.withdrawals.toFixed(2)}`,
    ];
    actLines.forEach((l, idx) => doc.text(l, margin + 10, y + 30 + idx * 11));

    const x2 = margin + halfW + 16;
    fill([248, 250, 252]);
    draw([226, 232, 240]);
    doc.roundedRect(x2, y, halfW, boxH, 6, 6, 'FD');
    rgb([71, 85, 105]);
    doc.setFontSize(7.5);
    doc.setFont(undefined, 'bold');
    doc.text('DISTRIBUCIÓN POR TIPO', x2 + 10, y + 14);

    const types = [
      { name: 'Simple', count: stats.byType.simple.length },
      { name: 'Múltiple', count: stats.byType.multiple.length },
      { name: 'BetBuilder', count: stats.byType.betbuilder.length },
    ];
    const maxType = Math.max(...types.map(t => t.count), 1);
    types.forEach((t, idx) => {
      const ty = y + 30 + idx * 20;
      rgb([30, 41, 59]);
      doc.setFontSize(8.5);
      doc.setFont(undefined, 'normal');
      doc.text(`${t.name}: ${t.count}`, x2 + 10, ty);
      const barX = x2 + 90;
      const barW = halfW - 100;
      fill([226, 232, 240]);
      doc.roundedRect(barX, ty - 6, barW, 6, 3, 3, 'F');
      fill([59, 130, 246]);
      const w = (t.count / maxType) * barW;
      if (w > 0) doc.roundedRect(barX, ty - 6, w, 6, 3, 3, 'F');
    });

    y += boxH + 22;

    // ---- RENDIMIENTO POR RANGO DE CUOTA ----
    if (y > pageH - 160) { doc.addPage(); y = margin; }
    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    rgb([15, 23, 42]);
    doc.text('Rendimiento por rango de cuota', margin, y);
    y += 14;

    const drawOddsHeader = () => {
      fill([241, 245, 249]);
      doc.rect(margin, y - 10, contentW, 18, 'F');
      doc.setFontSize(8);
      doc.setFont(undefined, 'bold');
      rgb([71, 85, 105]);
      doc.text('Rango', margin + 8, y + 2);
      doc.text('Apuestas', margin + 160, y + 2);
      doc.text('Resultado neto', margin + 300, y + 2);
      y += 16;
    };
    drawOddsHeader();

    doc.setFontSize(8.5);
    doc.setFont(undefined, 'normal');
    stats.oddsRanges.forEach((r, idx) => {
      if (idx % 2 === 0) {
        fill([248, 250, 252]);
        doc.rect(margin, y - 9, contentW, 14, 'F');
      }
      rgb([30, 41, 59]);
      doc.text(r.label, margin + 8, y);
      doc.text(String(r.count), margin + 160, y);
      rgb(r.profit >= 0 ? [22, 163, 74] : [220, 38, 38]);
      doc.setFont(undefined, 'bold');
      doc.text(`${r.profit >= 0 ? '+' : ''}${currencySymbol} ${r.profit.toFixed(2)}`, margin + 300, y);
      doc.setFont(undefined, 'normal');
      y += 14;
    });

    y += 14;

    // ---- RENDIMIENTO POR DEPORTE ----
    if (y > pageH - 150) { doc.addPage(); y = margin; }
    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    rgb([15, 23, 42]);
    doc.text('Rendimiento por deporte', margin, y);
    y += 14;

    const drawSportHeader = () => {
      fill([241, 245, 249]);
      doc.rect(margin, y - 10, contentW, 18, 'F');
      doc.setFontSize(8);
      doc.setFont(undefined, 'bold');
      rgb([71, 85, 105]);
      doc.text('Deporte', margin + 8, y + 2);
      doc.text('Resultado neto', margin + 300, y + 2);
      y += 16;
    };
    drawSportHeader();

    doc.setFontSize(8.5);
    doc.setFont(undefined, 'normal');
    if (sportEntries.length === 0) {
      rgb([100, 116, 139]);
      doc.text('Sin apuestas liquidadas en este rango.', margin + 8, y);
      y += 14;
    } else {
      sportEntries.forEach(([name, val], idx) => {
        if (idx % 2 === 0) {
          fill([248, 250, 252]);
          doc.rect(margin, y - 9, contentW, 14, 'F');
        }
        rgb([30, 41, 59]);
        doc.text(String(name), margin + 8, y);
        rgb(val >= 0 ? [22, 163, 74] : [220, 38, 38]);
        doc.setFont(undefined, 'bold');
        doc.text(`${val >= 0 ? '+' : ''}${currencySymbol} ${val.toFixed(2)}`, margin + 300, y);
        doc.setFont(undefined, 'normal');
        y += 14;
      });
    }

    y += 18;

    // ---- TABLA DETALLADA DE APUESTAS ----
    if (y > pageH - 140) { doc.addPage(); y = margin; }
    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    rgb([15, 23, 42]);
    doc.text(`Detalle de apuestas (${fBets.length})`, margin, y);
    y += 16;

    const colX = [
      margin,
      margin + 52,
      margin + 170,
      margin + 225,
      margin + 262,
      margin + 292,
      margin + 330,
      margin + 372,
      margin + 412,
      margin + 460
    ];
    const headers = ['Fecha', 'Evento', 'Deporte', 'Tipo', 'Monto', 'Cuota', 'Fondos', 'Estado', 'Resultado'];

    const drawBetsHeader = () => {
      fill([241, 245, 249]);
      doc.rect(margin, y - 10, contentW, 18, 'F');
      doc.setFontSize(7.5);
      doc.setFont(undefined, 'bold');
      rgb([71, 85, 105]);
      headers.forEach((h, i) => doc.text(h, colX[i], y + 2));
      y += 16;
    };
    drawBetsHeader();

    doc.setFontSize(7.5);
    doc.setFont(undefined, 'normal');
    fBets.forEach((b, idx) => {
      if (y > pageH - margin - 25) {
        doc.addPage();
        y = margin;
        drawBetsHeader();
        doc.setFontSize(7.5);
        doc.setFont(undefined, 'normal');
      }
      if (idx % 2 === 0) {
        fill([248, 250, 252]);
        doc.rect(margin, y - 9, contentW, 14, 'F');
      }
      rgb([30, 41, 59]);
      doc.text(`${b.event_date}`, colX[0], y);
      doc.text(String(b.event_name).slice(0, 18), colX[1], y);
      doc.text(String(catName(b.sport_id) || '-').slice(0, 9), colX[2], y);
      doc.text(`${b.bet_category}`, colX[3], y);
      doc.text(`${Number(b.stake).toFixed(2)}`, colX[4], y);
      doc.text(`${b.odds}`, colX[5], y);
      doc.text(`${b.fund_type}`, colX[6], y);
      doc.text(`${b.status}`, colX[7], y);

      const res = b.status === 'pending'
        ? '—'
        : `${(b.profit_loss ?? 0) >= 0 ? '+' : ''}${currencySymbol}${Number(b.profit_loss ?? 0).toFixed(2)}`;
      if ((b.profit_loss ?? 0) >= 0) rgb([22, 163, 74]);
      else rgb([220, 38, 38]);
      doc.text(res, colX[8], y);
      y += 14;
    });

    y += 18;

    // ---- TABLA DETALLADA DE MOVIMIENTOS ----
    if (y > pageH - 140) { doc.addPage(); y = margin; }
    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    rgb([15, 23, 42]);
    doc.text(`Detalle de movimientos (${fTxs.length})`, margin, y);
    y += 16;

    const txColX = [margin, margin + 60, margin + 130, margin + 230, margin + 320, margin + 390];
    const txHeaders = ['Fecha', 'Tipo', 'Método', 'Casa', 'Monto', 'Nota'];

    const drawTxHeader = () => {
      fill([241, 245, 249]);
      doc.rect(margin, y - 10, contentW, 18, 'F');
      doc.setFontSize(8);
      doc.setFont(undefined, 'bold');
      rgb([71, 85, 105]);
      txHeaders.forEach((h, i) => doc.text(h, txColX[i], y + 2));
      y += 16;
    };
    drawTxHeader();

    doc.setFontSize(8);
    doc.setFont(undefined, 'normal');
    if (fTxs.length === 0) {
      rgb([100, 116, 139]);
      doc.text('Sin movimientos en este rango.', margin + 8, y);
    } else {
      fTxs.forEach((t, idx) => {
        if (y > pageH - margin - 25) {
          doc.addPage();
          y = margin;
          drawTxHeader();
          doc.setFontSize(8);
          doc.setFont(undefined, 'normal');
        }
        if (idx % 2 === 0) {
          fill([248, 250, 252]);
          doc.rect(margin, y - 9, contentW, 14, 'F');
        }
        rgb([30, 41, 59]);
        doc.text(`${t.date}`, txColX[0], y);
        doc.text(t.type === 'deposit' ? 'Depósito' : 'Retiro', txColX[1], y);
        doc.text(String(t.method ?? '-').slice(0, 12), txColX[2], y);
        doc.text(String(catName(t.bookmaker_id) || '-').slice(0, 12), txColX[3], y);
        if (t.type === 'deposit') rgb([22, 163, 74]);
        else rgb([220, 38, 38]);
        doc.text(`${t.type === 'deposit' ? '+' : '-'}${currencySymbol}${Number(t.amount).toFixed(2)}`, txColX[4], y);
        rgb([30, 41, 59]);
        doc.text(String(t.note ?? '-').slice(0, 28), txColX[5], y);
        y += 14;
      });
    }

    // ---- PIE DE PÁGINA ----
    const totalPages = doc.internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFontSize(7);
      rgb([148, 163, 184]);
      doc.text(
        `BetCompass — Reporte generado el ${new Date().toLocaleString('es-PE')}`,
        margin,
        pageH - 20
      );
      doc.text(
        `Página ${i} de ${totalPages}`,
        pageW - margin - 60,
        pageH - 20
      );
    }

    const fileName = `BetCompass_Reporte_${dateFrom}_a_${dateTo}.pdf`;
    doc.save(fileName);
    showMsg('ok', '✅ PDF exportado correctamente.');
  }

  await loadAll();
  return el;
}