// js/components/settle.js
import { supabase } from '../supabase.js';

export async function SettleView() {
  const el = document.createElement('section');
  el.className = 'settle-page';

  el.innerHTML = `<div class="dash-loading">Cargando apuestas...</div>`;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    el.innerHTML = `<div class="settle-msg err">Sesión no válida.</div>`;
    return el;
  }

  // Moneda
  const { data: settings } = await supabase
    .from('settings')
    .select('currency')
    .eq('user_id', user.id)
    .maybeSingle();

  const currency = settings?.currency ?? 'PEN';
  const currencySymbol = { PEN: 'S/ ', USD: '$ ', EUR: '€ ', COP: '$ ' }[currency] ?? 'S/ ';

  let allBets = [];
  let selectionsByBet = {};
  let selectedBetId = null;
  let topTypeFilter = 'all';
  let bottomStatusFilter = 'all';
  let cajaCerrada = false;

  const statusLabel = {
    pending: 'Pendiente',
    won: 'Ganada',
    lost: 'Perdida',
    void: 'Anulada',
    half_won: 'Media ganada',
    half_lost: 'Media perdida',
  };

  const categoryLabel = {
    simple: 'Simple',
    multiple: 'Múltiple',
    betbuilder: 'BetBuilder',
  };

  async function loadData() {
    const { data: closures } = await supabase
      .from('cash_closures')
      .select('id')
      .eq('user_id', user.id)
      .is('reopened_at', null)
      .limit(1);
    cajaCerrada = (closures?.length ?? 0) > 0;

    const { data: bets, error: betsError } = await supabase
      .from('bets')
      .select('*')
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .order('event_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (betsError) {
      el.innerHTML = `<div class="settle-msg err">Error al cargar apuestas: ${betsError.message}</div>`;
      return;
    }

    allBets = bets ?? [];

    const ids = allBets.filter(b => b.bet_category !== 'simple').map(b => b.id);
    if (ids.length > 0) {
      const { data: sels } = await supabase
        .from('selections')
        .select('*')
        .in('bet_id', ids);

      selectionsByBet = {};
      (sels ?? []).forEach(s => {
        if (!selectionsByBet[s.bet_id]) selectionsByBet[s.bet_id] = [];
        selectionsByBet[s.bet_id].push(s);
      });
    } else {
      selectionsByBet = {};
    }

    const pendientes = getTopBets();
    if (!selectedBetId || !allBets.some(b => b.id === selectedBetId)) {
      selectedBetId = pendientes[0]?.id ?? null;
    }

    render();
  }

  function getTopBets() {
    return allBets.filter(b => {
      const isPending = b.status === 'pending';
      const okType = topTypeFilter === 'all' ? true : b.bet_category === topTypeFilter;
      return isPending && okType;
    });
  }

  function getBottomBets() {
    return allBets.filter(b => {
      const isSettled = b.status !== 'pending';
      const okStatus = bottomStatusFilter === 'all'
        ? isSettled
        : b.status === bottomStatusFilter;
      const okType = topTypeFilter === 'all' ? true : b.bet_category === topTypeFilter;
      return okStatus && okType;
    });
  }

  function countsByStatusSettled() {
    const settled = allBets.filter(b => b.status !== 'pending');
    const counts = { all: settled.length, won: 0, lost: 0, void: 0, half_won: 0, half_lost: 0 };
    settled.forEach(b => { if (counts[b.status] !== undefined) counts[b.status]++; });
    return counts;
  }

  function render() {
    const topBets = getTopBets();
    const bottomBets = getBottomBets();
    const settledCounts = countsByStatusSettled();
    const selectedBet = allBets.find(b => b.id === selectedBetId) ?? null;
    const hasSelectedBet = selectedBet && selectedBet.status === 'pending';

    el.innerHTML = `
      <div class="settle-bg" aria-hidden="true">
        <div class="glow glow-1"></div>
        <div class="glow glow-2"></div>
      </div>

      <div class="settle-inner">
        <div class="settle-header">
          <div>
            <h2 class="settle-title">⚖️ Liquidar Apuestas</h2>
            <p class="settle-subtitle">Selecciona una apuesta pendiente, revisa su resumen y define su resultado</p>
          </div>
        </div>

        ${cajaCerrada ? `
          <div class="settle-closure-warning">
            🔒 La caja está cerrada. Reábrela desde Configuración para poder liquidar apuestas.
          </div>
        ` : ''}

        <!-- ================= BLOQUE 1: LIQUIDAR PENDIENTES ================= -->
        <div class="settle-block">
          <div class="settle-filters" style="margin-bottom:1rem">
            ${[
              ['all', 'Todos los tipos'],
              ['simple', 'Simple'],
              ['multiple', 'Múltiple'],
              ['betbuilder', 'BetBuilder'],
            ].map(([key, label]) => `
              <button class="filter-chip ${topTypeFilter === key ? 'active' : ''}" data-top-type="${key}">
                ${label}
              </button>
            `).join('')}
          </div>

          <div class="settle-card settle-detail-card">
            ${!hasSelectedBet ? `
              <div class="settle-empty">
                ${topBets.length === 0
                  ? '🎉 No tienes apuestas pendientes para liquidar.'
                  : 'Selecciona una apuesta pendiente de la lista de abajo.'}
              </div>
            ` : `
              <div class="settle-summary-head">
                <div>
                  <h3>${selectedBet.event_name}</h3>
                  <span class="settle-subline">
                    ${categoryLabel[selectedBet.bet_category] ?? selectedBet.bet_category} · ${selectedBet.event_date}
                  </span>
                </div>
                <span class="badge ${selectedBet.status}">${statusLabel[selectedBet.status] ?? selectedBet.status}</span>
              </div>

              <div class="settle-detail-grid">
                <div class="settle-detail-cell">
                  <span class="cell-label">Fecha del evento</span>
                  <strong class="cell-value">${selectedBet.event_date}</strong>
                </div>
                <div class="settle-detail-cell">
                  <span class="cell-label">Tipo de apuesta</span>
                  <strong class="cell-value">${categoryLabel[selectedBet.bet_category] ?? selectedBet.bet_category}</strong>
                </div>
                <div class="settle-detail-cell">
                  <span class="cell-label">Monto apostado</span>
                  <strong class="cell-value">${currencySymbol}${Number(selectedBet.stake).toFixed(2)}</strong>
                </div>
                <div class="settle-detail-cell">
                  <span class="cell-label">Cuota total</span>
                  <strong class="cell-value">${selectedBet.odds}</strong>
                </div>
                <div class="settle-detail-cell">
                  <span class="cell-label">Tipo de fondos</span>
                  <strong class="cell-value">${selectedBet.fund_type === 'cash' ? '💵 Efectivo' : selectedBet.fund_type === 'bonus' ? '🎁 Bono' : '🎟️ Freebet'}</strong>
                </div>
                <div class="settle-detail-cell">
                  <span class="cell-label">Retorno potencial</span>
                  <strong class="cell-value green">${currencySymbol}${Number(selectedBet.potential_return).toFixed(2)}</strong>
                </div>
                ${selectedBet.bet_category === 'simple' ? `
                  <div class="settle-detail-cell span-2">
                    <span class="cell-label">Selección</span>
                    <strong class="cell-value">${selectedBet.selection ?? '-'}</strong>
                  </div>
                ` : ''}
                ${selectedBet.notes ? `
                  <div class="settle-detail-cell span-2">
                    <span class="cell-label">Notas</span>
                    <strong class="cell-value">${selectedBet.notes}</strong>
                  </div>
                ` : ''}
              </div>

              ${selectedBet.bet_category !== 'simple' && selectionsByBet[selectedBet.id]?.length ? `
                <div class="form-section-title" style="margin-top:0.9rem">
                  <span class="section-dot"></span> Selecciones (${selectionsByBet[selectedBet.id].length})
                </div>
                <div class="settle-sel-list">
                  ${selectionsByBet[selectedBet.id].map((s, idx) => `
                    <div class="settle-sel-item">
                      <span><strong>#${idx + 1}</strong> ${s.market ? `[${s.market}] ` : ''}${s.selection}</span>
                      <em>${s.event_name ?? ''}</em>
                    </div>
                  `).join('')}
                </div>
              ` : ''}

              <!-- Botones de decisión -->
              <div class="settle-actions">
                <button class="settle-btn won" data-action="won" ${cajaCerrada ? 'disabled' : ''}>✅ Ganada</button>
                <button class="settle-btn lost" data-action="lost" ${cajaCerrada ? 'disabled' : ''}>❌ Perdida</button>
                <button class="settle-btn void" data-action="void" ${cajaCerrada ? 'disabled' : ''}>🚫 Anulada</button>
                <button class="settle-btn pending" data-action="pending" ${cajaCerrada ? 'disabled' : ''}>⏳ Pendiente</button>
              </div>

              <div id="settle-msg" class="settle-msg hidden"></div>
            `}
          </div>

          <!-- Lista de pendientes para elegir -->
          ${topBets.length > 0 ? `
            <div class="settle-pending-list">
              ${topBets.map((b, i) => `
                <div class="settle-pick-item ${b.id === selectedBetId ? 'selected' : ''}" data-pick="${b.id}" style="animation-delay:${i * 0.04}s">
                  <div class="settle-pick-info">
                    <strong>${b.event_name}</strong>
                    <span>${categoryLabel[b.bet_category]} · ${b.event_date} · ${currencySymbol}${Number(b.stake).toFixed(2)} @ ${b.odds}</span>
                  </div>
                  <span class="badge pending">Pendiente</span>
                </div>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <!-- ================= BLOQUE 2: APUESTAS LIQUIDADAS ================= -->
        <div class="settle-block" style="margin-top:2rem">
          <div class="form-section-title"><span class="section-dot green"></span> Apuestas liquidadas</div>

          <div class="settle-filters" style="margin-bottom:1rem">
            ${[
              ['all', 'Todas', settledCounts.all],
              ['won', 'Ganadas', settledCounts.won],
              ['lost', 'Perdidas', settledCounts.lost],
              ['void', 'Anuladas', settledCounts.void],
              ['half_won', 'Media ganada', settledCounts.half_won],
              ['half_lost', 'Media perdida', settledCounts.half_lost],
            ].map(([key, label, cnt]) => `
              <button class="filter-chip ${bottomStatusFilter === key ? 'active' : ''}" data-bottom-status="${key}">
                ${label}<span class="chip-count">${cnt}</span>
              </button>
            `).join('')}
          </div>

          <div class="settle-card">
            ${bottomBets.length === 0 ? `
              <div class="settle-empty">No hay apuestas liquidadas con estos filtros.</div>
            ` : `
              <div class="settle-settled-list">
                ${bottomBets.map((b, i) => `
                  <div class="settle-settled-item" style="animation-delay:${i * 0.04}s">
                    <div class="settle-item-info">
                      <strong>${b.event_name}</strong>
                      <span>${categoryLabel[b.bet_category]} · ${b.event_date} · ${currencySymbol}${Number(b.stake).toFixed(2)} @ ${b.odds}</span>
                    </div>
                    <div class="settle-item-right">
                      <span class="badge ${b.status}">${statusLabel[b.status] ?? b.status}</span>
                      <span class="settle-result ${b.profit_loss > 0 ? 'up' : b.profit_loss < 0 ? 'down' : ''}">
                        ${b.profit_loss > 0 ? '+' : ''}${currencySymbol}${Number(b.profit_loss ?? 0).toFixed(2)}
                      </span>
                    </div>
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
    el.querySelectorAll('[data-top-type]').forEach(btn => {
      btn.addEventListener('click', () => {
        topTypeFilter = btn.dataset.topType;
        const pend = getTopBets();
        selectedBetId = pend[0]?.id ?? null;
        render();
      });
    });

    el.querySelectorAll('[data-bottom-status]').forEach(btn => {
      btn.addEventListener('click', () => {
        bottomStatusFilter = btn.dataset.bottomStatus;
        render();
      });
    });

    el.querySelectorAll('[data-pick]').forEach(item => {
      item.addEventListener('click', () => {
        selectedBetId = item.dataset.pick;
        render();
      });
    });

    el.querySelectorAll('.settle-btn[data-action]').forEach(btn => {
      btn.addEventListener('click', () => handleSettle(btn.dataset.action));
    });
  }

  async function handleSettle(newStatus) {
    if (!selectedBetId) return;
    const msg = el.querySelector('#settle-msg');
    if (msg) {
      msg.className = 'settle-msg hidden';
      msg.textContent = '';
    }

    try {
      const { error } = await supabase
        .from('bets')
        .update({ status: newStatus })
        .eq('id', selectedBetId)
        .eq('user_id', user.id);

      if (error) throw error;

      if (newStatus !== 'pending') {
        const mapped = newStatus === 'won' ? 'won' : newStatus === 'lost' ? 'lost' : newStatus === 'void' ? 'void' : null;
        if (mapped) {
          const sels = selectionsByBet[selectedBetId] ?? [];
          if (sels.length) {
            await supabase
              .from('selections')
              .update({ status: mapped })
              .eq('bet_id', selectedBetId);
          }
        }
      }

      await loadData();

      const freshMsg = el.querySelector('#settle-msg');
      if (freshMsg) {
        freshMsg.textContent = `✅ Apuesta actualizada a "${statusLabel[newStatus] ?? newStatus}"`;
        freshMsg.className = 'settle-msg ok';
      }
    } catch (err) {
      console.error(err);
      const freshMsg = el.querySelector('#settle-msg');
      if (freshMsg) {
        freshMsg.textContent = `Error al actualizar: ${err.message}`;
        freshMsg.className = 'settle-msg err';
      }
    }
  }

  await loadData();
  return el;
}