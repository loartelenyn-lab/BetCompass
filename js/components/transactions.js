// js/components/transactions.js
import { supabase } from '../supabase.js';

export async function TransactionsView() {
  const el = document.createElement('section');
  el.className = 'tx-page';

  el.innerHTML = `<div class="dash-loading">Cargando movimientos...</div>`;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    el.innerHTML = `<div class="tx-msg err">Sesión no válida.</div>`;
    return el;
  }

  const { data: settings } = await supabase
    .from('settings')
    .select('currency')
    .eq('user_id', user.id)
    .maybeSingle();

  const currency = settings?.currency ?? 'PEN';
  const currencySymbol = { PEN: 'S/ ', USD: '$ ', EUR: '€ ', COP: '$ ' }[currency] ?? 'S/ ';
  const todayLocal = new Date().toLocaleDateString('en-CA');

  let txs = [];
  let methods = [];
  let bookmakers = [];
  let cajaCerrada = false;
  let formType = 'deposit';
  let filterType = 'all';
  let searchQuery = '';
  let lastCounts = { dep: null, wit: null, net: null };

  async function loadMethods() {
    const { data } = await supabase
      .from('categories')
      .select('*')
      .eq('user_id', user.id)
      .eq('kind', 'payment_method')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    methods = data ?? [];
  }

  async function loadBookmakers() {
    const { data } = await supabase
      .from('categories')
      .select('*')
      .eq('user_id', user.id)
      .eq('kind', 'bookmaker')
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    bookmakers = data ?? [];
  }

  async function loadData() {
    const { data: closures } = await supabase
      .from('cash_closures')
      .select('id')
      .eq('user_id', user.id)
      .is('reopened_at', null)
      .limit(1);
    cajaCerrada = (closures?.length ?? 0) > 0;

    await Promise.all([loadMethods(), loadBookmakers()]);

    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('user_id', user.id)
      .is('deleted_at', null)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      el.innerHTML = `<div class="tx-msg err">Error al cargar: ${error.message}</div>`;
      return;
    }

    txs = data ?? [];
    render();
  }

  function filteredTxs() {
    return txs.filter(t => {
      const okType = filterType === 'all' ? true : t.type === filterType;
      const q = searchQuery.trim().toLowerCase();
      const okSearch = !q
        ? true
        : (t.method ?? '').toLowerCase().includes(q) ||
          (t.note ?? '').toLowerCase().includes(q) ||
          t.date.includes(q) ||
          (bookmakerName(t.bookmaker_id) ?? '').toLowerCase().includes(q);
      return okType && okSearch;
    });
  }

  function totals() {
    const dep = txs.filter(t => t.type === 'deposit').reduce((s, t) => s + Number(t.amount), 0);
    const wit = txs.filter(t => t.type === 'withdrawal').reduce((s, t) => s + Number(t.amount), 0);
    return { dep, wit, net: dep - wit };
  }

  function bookmakerName(id) {
    return bookmakers.find(b => b.id === id)?.name ?? '';
  }

  function animateValue(id, target, prefix = '', suffix = '', decimals = 2, duration = 700) {
    const node = el.querySelector(`#${id}`);
    if (!node) return;
    const start = performance.now();
    function step(now) {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      const current = target * eased;
      node.textContent = `${prefix}${current.toLocaleString('es-PE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}${suffix}`;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  function render() {
    const { dep, wit, net } = totals();
    const list = filteredTxs();

    const methodOptions = methods.length
      ? methods.map(m => `<option value="${m.name}">${m.name}</option>`).join('')
      : `<option value="">Sin métodos creados</option>`;

    const bookmakerOptions = bookmakers.length
      ? `<option value="">Selecciona una casa...</option>` +
        bookmakers.map(b => `<option value="${b.id}">${b.name}</option>`).join('')
      : `<option value="">Sin casas creadas</option>`;

    el.innerHTML = `
      <div class="tx-bg" aria-hidden="true">
        <div class="glow glow-1"></div>
        <div class="glow glow-2"></div>
      </div>

      <div class="tx-inner">
        <div class="tx-header">
          <div>
            <h2 class="tx-title">💰 Movimientos</h2>
            <p class="tx-subtitle">Registra y revisa tus depósitos y retiros</p>
          </div>
        </div>

        ${cajaCerrada ? `
          <div class="tx-closure-warning">
            🔒 La caja está cerrada. Reábrela desde Configuración para registrar nuevos movimientos.
          </div>
        ` : ''}

        <div class="tx-kpi-grid">
          <div class="tx-kpi deposit" style="animation-delay:0s">
            <div class="tx-kpi-label">⬇️ Total depósitos</div>
            <div class="tx-kpi-value green" id="tx-kpi-dep"></div>
          </div>
          <div class="tx-kpi withdraw" style="animation-delay:0.08s">
            <div class="tx-kpi-label">⬆️ Total retiros</div>
            <div class="tx-kpi-value red" id="tx-kpi-wit"></div>
          </div>
          <div class="tx-kpi net" style="animation-delay:0.16s">
            <div class="tx-kpi-label">⚖️ Balance neto</div>
            <div class="tx-kpi-value ${net >= 0 ? 'blue' : 'red'}" id="tx-kpi-net"></div>
          </div>
        </div>

        <div class="tx-grid">
          <div class="tx-card tx-form-card">
            <div class="form-section-title"><span class="section-dot"></span> Nuevo movimiento</div>

            <div class="tx-type-toggle">
              <button type="button" class="tx-type-btn deposit ${formType === 'deposit' ? 'active' : ''}" data-type="deposit">⬇️ Depósito</button>
              <button type="button" class="tx-type-btn withdrawal ${formType === 'withdrawal' ? 'active' : ''}" data-type="withdrawal">⬆️ Retiro</button>
            </div>

            ${methods.length === 0 ? `
              <div class="tx-msg err" style="margin-bottom:0.8rem">
                Aún no has creado métodos de pago. Ve a <strong>Configuración</strong> y crea tus métodos primero.
              </div>
            ` : ''}
            ${bookmakers.length === 0 ? `
              <div class="tx-msg err" style="margin-bottom:0.8rem">
                Aún no has creado casas de apuestas. Ve a <strong>Configuración</strong> y crea al menos una.
              </div>
            ` : ''}

            <form id="tx-form">
              <div class="tx-field">
                <label>Monto (${currencySymbol.trim()})</label>
                <div class="tx-input-wrap">
                  <span class="f-ico">💵</span>
                  <input type="number" id="tx-amount" step="0.01" min="0.01" placeholder="0.00" required />
                </div>
              </div>

              <div class="tx-field">
                <label>Casa de apuestas</label>
                <div class="tx-input-wrap">
                  <span class="f-ico">🏢</span>
                  <select id="tx-bookmaker" required>${bookmakerOptions}</select>
                </div>
              </div>

              <div class="tx-field">
                <label>Método</label>
                <div class="tx-input-wrap">
                  <span class="f-ico">🏦</span>
                  <select id="tx-method" required>${methodOptions}</select>
                </div>
              </div>

              <div class="tx-field">
                <label>Fecha</label>
                <div class="tx-input-wrap">
                  <span class="f-ico">📅</span>
                  <input type="date" id="tx-date" value="${todayLocal}" required />
                </div>
              </div>

              <div class="tx-field">
                <label>Nota (opcional)</label>
                <textarea id="tx-note" placeholder="Ej. Recarga semanal / Retiro de ganancias..."></textarea>
              </div>

              <button type="submit" class="tx-submit-btn" id="tx-submit" ${cajaCerrada || methods.length === 0 || bookmakers.length === 0 ? 'disabled' : ''}>
                Guardar movimiento
              </button>
              <div id="tx-form-msg" class="tx-msg hidden"></div>
            </form>
          </div>

          <div class="tx-card">
            <div class="tx-history-head">
              <div class="form-section-title" style="margin-bottom:0">
                <span class="section-dot green"></span> Historial
              </div>
              <div class="tx-filters">
                ${[
                  ['all', 'Todos'],
                  ['deposit', 'Depósitos'],
                  ['withdrawal', 'Retiros'],
                ].map(([key, label]) => `
                  <button type="button" class="filter-chip ${filterType === key ? 'active' : ''}" data-filter="${key}">${label}</button>
                `).join('')}
              </div>
              <input type="text" class="tx-search" id="tx-search" placeholder="Buscar casa, método o nota..." value="${searchQuery}" />
            </div>

            ${list.length === 0 ? `
              <div class="tx-empty">No hay movimientos registrados con estos filtros.</div>
            ` : `
              <div class="tx-list">
                ${list.map((t, i) => `
                  <div class="tx-item" style="animation-delay:${i * 0.04}s">
                    <div class="tx-item-left">
                      <div class="tx-icon-badge ${t.type}">
                        ${t.type === 'deposit' ? '⬇️' : '⬆️'}
                      </div>
                      <div class="tx-item-info">
                        <strong>${t.method ?? (t.type === 'deposit' ? 'Depósito' : 'Retiro')}</strong>
                        <span>
                          ${bookmakerName(t.bookmaker_id) ? `${bookmakerName(t.bookmaker_id)} · ` : ''}
                          ${t.date}${t.note ? ` · ${t.note}` : ''}
                        </span>
                      </div>
                    </div>
                    <div class="tx-item-right">
                      <span class="tx-amount ${t.type}">
                        ${t.type === 'deposit' ? '+' : '-'}${currencySymbol}${Number(t.amount).toLocaleString('es-PE', { minimumFractionDigits: 2 })}
                      </span>
                      <button type="button" class="tx-del-btn" data-del="${t.id}" ${cajaCerrada ? 'disabled' : ''}>Eliminar</button>
                    </div>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>
      </div>
    `;

    // Conteo animado de KPIs
    animateValue('tx-kpi-dep', dep, currencySymbol.trim() + ' ', '', 2);
    animateValue('tx-kpi-wit', wit, currencySymbol.trim() + ' ', '', 2);
    animateValue('tx-kpi-net', Math.abs(net), `${net >= 0 ? '+' : '-'}${currencySymbol.trim()} `, '', 2);

    bindEvents();
  }

  function bindEvents() {
    el.querySelectorAll('.tx-type-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        formType = btn.dataset.type;
        render();
      });
    });

    el.querySelectorAll('[data-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        filterType = btn.dataset.filter;
        render();
      });
    });

    const searchInput = el.querySelector('#tx-search');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        render();
        const newSearch = el.querySelector('#tx-search');
        if (newSearch) {
          newSearch.focus();
          newSearch.setSelectionRange(searchQuery.length, searchQuery.length);
        }
      });
    }

    el.querySelector('#tx-form')?.addEventListener('submit', handleSubmit);

    el.querySelectorAll('[data-del]').forEach(btn => {
      btn.addEventListener('click', () => handleDelete(btn.dataset.del));
    });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const msg = el.querySelector('#tx-form-msg');
    const submitBtn = el.querySelector('#tx-submit');

    msg.className = 'tx-msg hidden';
    msg.textContent = '';

    const amount = Number(el.querySelector('#tx-amount').value);
    const bookmakerId = el.querySelector('#tx-bookmaker').value;
    const method = el.querySelector('#tx-method').value;
    const date = el.querySelector('#tx-date').value;
    const note = el.querySelector('#tx-note').value.trim();

    if (!(amount > 0) || !date || !method || !bookmakerId) {
      msg.textContent = 'Completa monto, casa de apuestas, método y fecha.';
      msg.className = 'tx-msg err';
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Guardando...';

    try {
      const { error } = await supabase.from('transactions').insert({
        user_id: user.id,
        type: formType,
        amount,
        bookmaker_id: bookmakerId,
        method,
        date,
        note: note || null,
      });

      if (error) throw error;

      await loadData();
      const freshMsg = el.querySelector('#tx-form-msg');
      if (freshMsg) {
        freshMsg.textContent = '✅ Movimiento guardado correctamente.';
        freshMsg.className = 'tx-msg ok';
      }
    } catch (err) {
      console.error(err);
      const freshMsg = el.querySelector('#tx-form-msg');
      if (freshMsg) {
        freshMsg.textContent = `Error: ${err.message}`;
        freshMsg.className = 'tx-msg err';
      }
    }
  }

  async function handleDelete(id) {
    if (!confirm('¿Eliminar este movimiento?')) return;

    try {
      const { error } = await supabase
        .from('transactions')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)
        .eq('user_id', user.id);

      if (error) throw error;
      await loadData();
    } catch (err) {
      console.error(err);
      alert('No se pudo eliminar: ' + err.message);
    }
  }

  await loadData();
  return el;
}