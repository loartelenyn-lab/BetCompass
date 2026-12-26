// js/components/bets.js
import { supabase } from '../supabase.js';

export async function BetsView() {
  const el = document.createElement('section');
  el.className = 'bets-page';

  el.innerHTML = `<div class="dash-loading">Cargando formulario...</div>`;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    el.innerHTML = `<div class="bets-msg err">Sesión no válida.</div>`;
    return el;
  }

  // Verificar caja cerrada
  const { data: closures } = await supabase
    .from('cash_closures')
    .select('id')
    .eq('user_id', user.id)
    .is('reopened_at', null)
    .limit(1);
  const cajaCerrada = (closures?.length ?? 0) > 0;

  // Categorías
  const { data: categories } = await supabase
    .from('categories')
    .select('*')
    .eq('user_id', user.id)
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  const cats = categories ?? [];
  const sports = cats.filter(c => c.kind === 'sport');
  const allLeagues = cats.filter(c => c.kind === 'league');
  const bookmakers = cats.filter(c => c.kind === 'bookmaker');

  // Saldos por casa
  const { data: bankRows } = await supabase
    .from('v_bankroll_by_bookmaker')
    .select('bookmaker_id, balance')
    .eq('user_id', user.id);

  const balanceByBookmaker = {};
  (bankRows ?? []).forEach(r => {
    balanceByBookmaker[r.bookmaker_id] = Number(r.balance ?? 0);
  });

  // Moneda
  const { data: settings } = await supabase
    .from('settings')
    .select('currency')
    .eq('user_id', user.id)
    .maybeSingle();

  const currency = settings?.currency ?? 'PEN';
  const currencySymbol = { PEN: 'S/ ', USD: '$ ', EUR: '€ ', COP: '$ ' }[currency] ?? 'S/ ';
  const todayLocal = new Date().toLocaleDateString('en-CA');

  let activeTab = 'simple';
  let selections = [];
  let fundType = 'cash';
  let saldoCasaActual = 0;

  const optionsHtml = (list, placeholder = 'Selecciona...') => `
    <option value="">${placeholder}</option>
    ${list.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
  `;

  function getLeaguesForSport(sportId) {
    if (!sportId) return [];
    return allLeagues.filter(l => l.parent_id === sportId);
  }

  function refreshLeagueSelect() {
    const sportId = el.querySelector('#sport-id')?.value || '';
    const leagueSel = el.querySelector('#league-id');
    if (!leagueSel) return;

    if (!sportId) {
      leagueSel.innerHTML = `<option value="">Primero elige un deporte...</option>`;
      leagueSel.disabled = true;
      return;
    }

    leagueSel.disabled = false;
    const filtered = getLeaguesForSport(sportId);
    leagueSel.innerHTML = optionsHtml(
      filtered,
      filtered.length ? 'Selecciona...' : 'Sin ligas para este deporte'
    );
  }

  function refreshSaldoCasa() {
    const bookmakerId = el.querySelector('#bookmaker-id')?.value || '';
    saldoCasaActual = bookmakerId ? (balanceByBookmaker[bookmakerId] ?? 0) : 0;

    const saldoEl = el.querySelector('#saldo-casa-val');
    if (saldoEl) {
      saldoEl.textContent = `${currencySymbol}${saldoCasaActual.toFixed(2)}`;
      saldoEl.style.color = saldoCasaActual >= 0 ? '#22c55e' : '#ef4444';
    }
  }

  function render() {
    el.innerHTML = `
      <div class="bets-bg" aria-hidden="true">
        <div class="glow glow-1"></div>
        <div class="glow glow-2"></div>
      </div>

      <div class="bets-inner">
        <div class="bets-header">
          <div>
            <h2 class="bets-title">🎯 Registrar Apuesta</h2>
            <p class="bets-subtitle">Elige el tipo de apuesta y completa los datos</p>
          </div>
        </div>

        ${cajaCerrada ? `
          <div class="bets-msg err" style="margin-bottom:1rem">
            🔒 La caja está cerrada. Reábrela desde Configuración para registrar nuevas apuestas.
          </div>
        ` : ''}

        <div class="bet-tabs-wrap">
          <div class="bet-tabs">
            <button class="bet-tab ${activeTab === 'simple' ? 'active' : ''}" data-tab="simple">
              <span class="tab-ico">🎯</span> Simple
            </button>
            <button class="bet-tab ${activeTab === 'multiple' ? 'active' : ''}" data-tab="multiple">
              <span class="tab-ico">🧩</span> Múltiple
            </button>
            <button class="bet-tab ${activeTab === 'betbuilder' ? 'active' : ''}" data-tab="betbuilder">
              <span class="tab-ico">🛠️</span> BetBuilder
            </button>
          </div>
        </div>

        <form id="bet-form" novalidate>
          <div class="bet-form-grid">
            <!-- Columna izquierda -->
            <div class="bets-card main-form-card">
              <div class="form-section-title">
                <span class="section-dot"></span> Datos generales
              </div>

              <!-- 1) Fecha / Deporte -->
              <div class="form-row">
                <div class="b-field">
                  <label>Fecha del evento *</label>
                  <div class="field-icon-wrap">
                    <span class="f-ico">📅</span>
                    <input type="date" id="event-date" value="${todayLocal}" required />
                  </div>
                </div>
                <div class="b-field">
                  <label>Deporte *</label>
                  <div class="field-icon-wrap">
                    <span class="f-ico">🏅</span>
                    <select id="sport-id" required>${optionsHtml(sports)}</select>
                  </div>
                </div>
              </div>

              <!-- 2) Liga / Casa -->
              <div class="form-row">
                <div class="b-field">
                  <label>Liga / Torneo *</label>
                  <div class="field-icon-wrap">
                    <span class="f-ico">🏆</span>
                    <select id="league-id" disabled required>
                      <option value="">Primero elige un deporte...</option>
                    </select>
                  </div>
                </div>
                <div class="b-field">
                  <label>Casa de apuestas *</label>
                  <div class="field-icon-wrap">
                    <span class="f-ico">🏢</span>
                    <select id="bookmaker-id" required>${optionsHtml(bookmakers)}</select>
                  </div>
                </div>
              </div>

              <!-- 3) Campos según pestaña: Evento + Selección / Múltiple / BetBuilder -->
              <div id="tab-fields"></div>

              <!-- 4) Notas -->
              <div class="b-field" style="margin-top:0.75rem">
                <label>Notas (opcional)</label>
                <textarea id="notes" placeholder="Detalles adicionales..."></textarea>
              </div>
            </div>

            <!-- Columna derecha: ticket resumen -->
            <div class="bets-card bet-summary-card">
              <div class="ticket-top">
                <div class="form-section-title" style="margin-bottom:0">
                  <span class="section-dot green"></span> Resumen de la apuesta
                </div>
                <span class="ticket-badge">EN VIVO</span>
              </div>

              <div class="summary-row" style="margin-bottom:0.5rem">
                <span>Saldo de la casa</span>
                <strong id="saldo-casa-val">${currencySymbol}0.00</strong>
              </div>

              <div class="b-field">
                <label>Tipo de fondos *</label>
                <div class="field-icon-wrap">
                  <span class="f-ico">💳</span>
                  <select id="fund-type" class="fund-select" required>
                    <option value="cash" ${fundType === 'cash' ? 'selected' : ''}>💵 Efectivo</option>
                    <option value="bonus" ${fundType === 'bonus' ? 'selected' : ''}>🎁 Bono</option>
                    <option value="freebet" ${fundType === 'freebet' ? 'selected' : ''}>🎟️ Freebet</option>
                  </select>
                </div>
              </div>

              <div class="b-field">
                <label>Monto apostado (${currencySymbol.trim()}) *</label>
                <div class="field-icon-wrap">
                  <span class="f-ico">💰</span>
                  <input type="number" id="stake" step="0.01" min="0.01" placeholder="0.00" required />
                </div>
              </div>

              <div class="b-field">
                <label>Cuota total *</label>
                <div class="field-icon-wrap">
                  <span class="f-ico">📊</span>
                  <input type="number" id="odds" step="0.01" min="1.01" placeholder="1.00" required />
                </div>
              </div>

              <div class="ticket-divider"></div>

              <div class="summary-row">
                <span>Tipo</span>
                <strong>${activeTab === 'simple' ? 'Apuesta Simple' : activeTab === 'multiple' ? 'Múltiple' : 'BetBuilder'}</strong>
              </div>
              <div class="summary-row">
                <span>Fondos</span>
                <strong>${fundType === 'cash' ? 'Efectivo' : fundType === 'bonus' ? 'Bono' : 'Freebet'}</strong>
              </div>
              <div class="summary-row">
                <span>Monto</span>
                <strong id="sum-stake">${currencySymbol}0.00</strong>
              </div>
              <div class="summary-row">
                <span>Cuota</span>
                <strong id="sum-odds">0.00</strong>
              </div>

              <div class="summary-total">
                <span>Retorno potencial</span>
                <strong id="sum-return">${currencySymbol}0.00</strong>
              </div>

              <button type="submit" class="bet-submit-btn" id="submit-btn" ${cajaCerrada ? 'disabled' : ''}>
                <span class="btn-txt">Guardar apuesta</span>
                <span class="btn-arr">→</span>
              </button>
              <div id="form-msg" class="bets-msg hidden"></div>
            </div>
          </div>
        </form>
      </div>
    `;

    refreshLeagueSelect();
    refreshSaldoCasa();

    el.querySelector('#sport-id')?.addEventListener('change', refreshLeagueSelect);
    el.querySelector('#bookmaker-id')?.addEventListener('change', refreshSaldoCasa);

    renderTabFields();
    bindCommonEvents();
    updateSummary();
  }

  function renderTabFields() {
    const container = el.querySelector('#tab-fields');
    if (!container) return;

    if (activeTab === 'simple') {
      // Evento y Selección juntos debajo de Liga/Casa (como pediste)
      container.innerHTML = `
        <div class="form-row">
          <div class="b-field">
            <label>Evento *</label>
            <div class="field-icon-wrap">
              <span class="f-ico">⚽</span>
              <input type="text" id="event-name" placeholder="Ej. Alianza Lima vs Universitario" required />
            </div>
          </div>
          <div class="b-field">
            <label>Selección (a tu libertad) *</label>
            <div class="field-icon-wrap">
              <span class="f-ico">🎯</span>
              <input type="text" id="selection" placeholder="Ej. Local gana / Over 2.5" required />
            </div>
          </div>
        </div>
      `;
    } else if (activeTab === 'multiple') {
      container.innerHTML = `
        <div class="b-field">
          <label>Nombre de la combinada (opcional)</label>
          <div class="field-icon-wrap">
            <span class="f-ico">🏷️</span>
            <input type="text" id="event-name" placeholder="Ej. Combinada fin de semana" value="Múltiple" />
          </div>
        </div>
        <div class="form-section-title" style="margin-top:0.9rem">
          <span class="section-dot"></span> Selecciones de la múltiple *
        </div>
        <div class="selections-list" id="selections-list"></div>
        <button type="button" class="add-selection-btn" id="add-selection-btn">+ Agregar selección</button>
      `;
      selections = selections.length ? selections : [{ event_name: '', selection: '' }];
      renderSelectionsList();
      container.querySelector('#add-selection-btn').addEventListener('click', () => {
        selections.push({ event_name: '', selection: '' });
        renderSelectionsList();
      });
    } else if (activeTab === 'betbuilder') {
      container.innerHTML = `
        <div class="b-field">
          <label>Evento único (todas las selecciones son del mismo partido) *</label>
          <div class="field-icon-wrap">
            <span class="f-ico">⚽</span>
            <input type="text" id="event-name" placeholder="Ej. Real Madrid vs Barcelona" required />
          </div>
        </div>
        <div class="form-section-title" style="margin-top:0.9rem">
          <span class="section-dot"></span> Mercados del BetBuilder *
        </div>
        <div class="selections-list" id="selections-list"></div>
        <button type="button" class="add-selection-btn" id="add-selection-btn">+ Agregar mercado</button>
      `;
      selections = selections.length ? selections : [{ market: '', selection: '' }];
      renderSelectionsList();
      container.querySelector('#add-selection-btn').addEventListener('click', () => {
        selections.push({ market: '', selection: '' });
        renderSelectionsList();
      });
    }
  }

  function renderSelectionsList() {
    const list = el.querySelector('#selections-list');
    if (!list) return;

    list.innerHTML = selections.map((s, i) => `
      <div class="selection-row" data-index="${i}">
        <div class="selection-row-head">
          <span class="selection-badge">#${i + 1}</span>
          ${selections.length > 1 ? `<button type="button" class="remove-selection-btn" data-remove="${i}">✕ Quitar</button>` : ''}
        </div>
        ${activeTab === 'multiple' ? `
          <div class="form-row">
            <div class="b-field">
              <label>Evento *</label>
              <input type="text" data-field="event_name" data-index="${i}" value="${s.event_name ?? ''}" placeholder="Ej. Bayern vs Dortmund" required />
            </div>
            <div class="b-field">
              <label>Selección *</label>
              <input type="text" data-field="selection" data-index="${i}" value="${s.selection ?? ''}" placeholder="Ej. Over 2.5" required />
            </div>
          </div>
        ` : `
          <div class="form-row">
            <div class="b-field">
              <label>Mercado *</label>
              <input type="text" data-field="market" data-index="${i}" value="${s.market ?? ''}" placeholder="Ej. Goles / Córners" required />
            </div>
            <div class="b-field">
              <label>Selección *</label>
              <input type="text" data-field="selection" data-index="${i}" value="${s.selection ?? ''}" placeholder="Ej. Over 2.5" required />
            </div>
          </div>
        `}
      </div>
    `).join('');

    list.querySelectorAll('input[data-field]').forEach(inp => {
      inp.addEventListener('input', (e) => {
        const idx = Number(e.target.dataset.index);
        const field = e.target.dataset.field;
        selections[idx][field] = e.target.value;
      });
    });

    list.querySelectorAll('.remove-selection-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const idx = Number(e.target.dataset.remove);
        selections.splice(idx, 1);
        renderSelectionsList();
      });
    });
  }

  function bindCommonEvents() {
    el.querySelectorAll('.bet-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        activeTab = tab.dataset.tab;
        selections = [];
        render();
      });
    });

    el.querySelector('#stake')?.addEventListener('input', updateSummary);
    el.querySelector('#odds')?.addEventListener('input', updateSummary);

    el.querySelector('#fund-type')?.addEventListener('change', (e) => {
      fundType = e.target.value;
      updateSummary();
    });

    el.querySelector('#bet-form')?.addEventListener('submit', handleSubmit);
  }

  function updateSummary() {
    const stake = Number(el.querySelector('#stake')?.value || 0);
    const odds = Number(el.querySelector('#odds')?.value || 0);
    const potential = stake > 0 && odds > 1 ? stake * odds : 0;

    const sumStake = el.querySelector('#sum-stake');
    const sumOdds = el.querySelector('#sum-odds');
    const sumReturn = el.querySelector('#sum-return');

    if (sumStake) sumStake.textContent = `${currencySymbol}${stake.toFixed(2)}`;
    if (sumOdds) sumOdds.textContent = odds > 0 ? odds.toFixed(2) : '0.00';
    if (sumReturn) sumReturn.textContent = `${currencySymbol}${potential.toFixed(2)}`;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const msg = el.querySelector('#form-msg');
    const submitBtn = el.querySelector('#submit-btn');
    const btnTxt = submitBtn.querySelector('.btn-txt');

    msg.className = 'bets-msg hidden';
    msg.textContent = '';

    if (cajaCerrada) {
      showMsg('err', 'La caja está cerrada. Reábrela desde Configuración.');
      return;
    }

    const eventDate = el.querySelector('#event-date').value;
    const sportId = el.querySelector('#sport-id')?.value;
    const leagueId = el.querySelector('#league-id')?.value;
    const bookmakerId = el.querySelector('#bookmaker-id')?.value;
    const eventName = el.querySelector('#event-name')?.value.trim();
    const stake = Number(el.querySelector('#stake').value);
    const odds = Number(el.querySelector('#odds').value);

    if (!eventDate || !sportId || !leagueId || !bookmakerId || !eventName || !(stake > 0) || !(odds > 1)) {
      showMsg('err', 'Completa todos los campos obligatorios (*).');
      return;
    }

    if (activeTab === 'simple' && !el.querySelector('#selection').value.trim()) {
      showMsg('err', 'Escribe tu selección.');
      return;
    }

    if (activeTab !== 'simple') {
      const validSel = selections.every(s => {
        if (!s.selection) return false;
        if (activeTab === 'multiple' && !s.event_name) return false;
        if (activeTab === 'betbuilder' && !s.market) return false;
        return true;
      });
      if (selections.length === 0 || !validSel) {
        showMsg('err', 'Completa todas las selecciones (evento/mercado y selección).');
        return;
      }
    }

    if (fundType === 'cash') {
      const saldo = balanceByBookmaker[bookmakerId] ?? 0;
      if (stake > saldo) {
        showMsg('err', `Saldo insuficiente en la casa seleccionada. Saldo: ${currencySymbol}${saldo.toFixed(2)}.`);
        return;
      }
    }

    submitBtn.disabled = true;
    btnTxt.textContent = 'Guardando...';

    try {
      const payload = {
        user_id: user.id,
        bet_category: activeTab,
        event_date: eventDate,
        sport_id: sportId,
        league_id: leagueId,
        event_name: eventName,
        selection: activeTab === 'simple' ? el.querySelector('#selection').value.trim() : null,
        stake,
        odds,
        potential_return: stake * odds,
        status: 'pending',
        bookmaker_id: bookmakerId,
        notes: el.querySelector('#notes').value.trim() || null,
        fund_type: fundType,
        is_freebet: fundType !== 'cash',
      };

      const { data: insertedBet, error: betError } = await supabase
        .from('bets')
        .insert(payload)
        .select()
        .single();

      if (betError) throw betError;

      if (activeTab !== 'simple') {
        const selPayload = selections.map(s => ({
          bet_id: insertedBet.id,
          event_name: activeTab === 'multiple' ? s.event_name : eventName,
          market: activeTab === 'betbuilder' ? s.market : null,
          selection: s.selection,
          odds: 1,
          status: 'pending'
        }));

        const { error: selError } = await supabase.from('selections').insert(selPayload);
        if (selError) throw selError;
      }

      const { data: bankRows } = await supabase
        .from('v_bankroll_by_bookmaker')
        .select('bookmaker_id, balance')
        .eq('user_id', user.id);
      (bankRows ?? []).forEach(r => {
        balanceByBookmaker[r.bookmaker_id] = Number(r.balance ?? 0);
      });
      refreshSaldoCasa();

      showMsg('ok', '✅ Apuesta registrada correctamente.');
      el.querySelector('#stake').value = '';
      el.querySelector('#odds').value = '';
      if (activeTab === 'simple') {
        el.querySelector('#selection').value = '';
      } else {
        selections = activeTab === 'multiple'
          ? [{ event_name: '', selection: '' }]
          : [{ market: '', selection: '' }];
        renderSelectionsList();
      }
      updateSummary();
    } catch (err) {
      console.error(err);
      showMsg('err', `Error al guardar: ${err.message || 'intenta de nuevo'}`);
    } finally {
      submitBtn.disabled = false;
      btnTxt.textContent = 'Guardar apuesta';
    }
  }

  function showMsg(type, text) {
    const msg = el.querySelector('#form-msg');
    if (!msg) return;
    msg.textContent = text;
    msg.className = `bets-msg ${type}`;
  }

  render();
  return el;
}