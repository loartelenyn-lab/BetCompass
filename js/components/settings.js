// js/components/settings.js
import { supabase, signOut } from '../supabase.js';

export async function SettingsView() {
  const el = document.createElement('section');
  el.className = 'st-page';

  el.innerHTML = `<div class="dash-loading">Cargando configuración...</div>`;

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    el.innerHTML = `<div class="st-msg err">Sesión no válida.</div>`;
    return el;
  }

  let settings = null;
  let categories = [];
  let activeClosure = null;
  let balanceActual = 0;
  let activeCatTab = 'sport';
  let selectedParentForNewLeague = '';

  const kindLabels = {
    sport: '🏅 Deportes',
    league: '🏆 Ligas',
    bookmaker: '🏢 Casas',
    payment_method: '💳 Métodos de pago',
    bet_type: '🎯 Tipos',
    market: '📊 Mercados'
  };

  async function loadAll() {
    const [
      { data: set },
      { data: cats },
      { data: closures },
      { data: bank }
    ] = await Promise.all([
      supabase.from('settings').select('*').eq('user_id', user.id).maybeSingle(),
      supabase.from('categories').select('*').eq('user_id', user.id).order('sort_order', { ascending: true }),
      supabase.from('cash_closures').select('*').eq('user_id', user.id).is('reopened_at', null).limit(1),
      supabase.from('v_bankroll').select('*').eq('user_id', user.id).maybeSingle()
    ]);

    settings = set ?? { user_id: user.id, initial_bankroll: 0, currency: 'PEN', theme: 'dark' };
    categories = cats ?? [];
    activeClosure = closures?.[0] ?? null;
    balanceActual = Number(bank?.balance ?? 0);

    render();
  }

  function render() {
    const isClosed = !!activeClosure;
    const catsByKind = categories.filter(c => c.kind === activeCatTab);
    const sports = categories.filter(c => c.kind === 'sport' && c.is_active);
    const sportName = (id) => categories.find(c => c.id === id)?.name ?? '—';

    el.innerHTML = `
      <div class="st-bg" aria-hidden="true">
        <div class="glow glow-1"></div>
        <div class="glow glow-2"></div>
      </div>

      <div class="st-inner">
        <div class="st-header">
          <div>
            <h2 class="st-title">⚙️ Configuración</h2>
            <p class="st-subtitle">Administra tu bankroll, catálogos y cierre de caja</p>
          </div>
        </div>

        <!-- Banner de cierre de caja -->
        <div class="st-cash-banner ${isClosed ? 'closed' : 'open'}">
          <div class="st-cash-info">
            <div class="st-cash-icon">${isClosed ? '🔒' : '🔓'}</div>
            <div class="st-cash-text">
              <strong>${isClosed ? 'Caja cerrada' : 'Caja abierta'}</strong>
              <span>
                ${isClosed
                  ? `Cerrada el ${new Date(activeClosure.closed_at).toLocaleString('es-PE')} · Saldo fijado: S/ ${Number(activeClosure.balance_snapshot).toFixed(2)}`
                  : `Saldo actual disponible: S/ ${balanceActual.toFixed(2)}`
                }
              </span>
            </div>
          </div>

          <div class="st-cash-actions">
            ${isClosed
              ? `<button class="st-cash-btn reopen" id="btn-reopen">🔓 Reabrir caja</button>`
              : `<button class="st-cash-btn close" id="btn-close">🔒 Cerrar caja</button>`
            }
          </div>
        </div>

        ${isClosed ? `
          <div class="st-msg err" style="margin-bottom:1rem">
            Mientras la caja esté cerrada no podrás registrar apuestas, movimientos ni liquidar. Reábrela para continuar.
          </div>
        ` : ''}

        <div class="st-grid">
          <!-- Datos generales -->
          <div class="st-card">
            <div class="form-section-title"><span class="section-dot"></span> Datos generales</div>

            <div class="st-field">
              <label>Bankroll inicial (${settings.currency})</label>
              <div class="st-input-wrap">
                <span class="f-ico">💰</span>
                <input type="number" id="st-bankroll" step="0.01" min="0" value="${settings.initial_bankroll}" />
              </div>
            </div>

            <div class="st-field">
              <label>Moneda</label>
              <div class="st-input-wrap">
                <span class="f-ico">💱</span>
                <select id="st-currency">
                  <option value="PEN" ${settings.currency === 'PEN' ? 'selected' : ''}>PEN (S/)</option>
                  <option value="USD" ${settings.currency === 'USD' ? 'selected' : ''}>USD ($)</option>
                  <option value="EUR" ${settings.currency === 'EUR' ? 'selected' : ''}>EUR (€)</option>
                  <option value="COP" ${settings.currency === 'COP' ? 'selected' : ''}>COP ($)</option>
                </select>
              </div>
            </div>

            <button class="st-save-btn" id="btn-save-general">Guardar cambios</button>
            <div id="st-general-msg" class="st-msg hidden"></div>

            <div style="margin-top:1.5rem; border-top:1px solid var(--border-soft); padding-top:1.25rem">
              <div class="form-section-title"><span class="section-dot"></span> Sesión</div>
              <button class="st-save-btn" style="background:rgba(239,68,68,0.18); border:1px solid rgba(239,68,68,0.4); color:#fca5a5; box-shadow:none" id="btn-logout">
                🚪 Cerrar sesión
              </button>
            </div>
          </div>

          <!-- Catálogos -->
          <div class="st-card">
            <div class="form-section-title"><span class="section-dot green"></span> Catálogos</div>

            <div class="st-cat-tabs">
              ${Object.entries(kindLabels).map(([kind, label]) => `
                <button class="st-cat-tab ${activeCatTab === kind ? 'active' : ''}" data-kind="${kind}">
                  ${label}
                </button>
              `).join('')}
            </div>

            <div class="st-cat-list">
              ${catsByKind.length === 0
                ? `<div class="st-empty">No tienes elementos de este tipo creados aún.</div>`
                : catsByKind.map(c => `
                    <div class="st-cat-item ${c.is_active ? '' : 'inactive'}">
                      <span class="st-cat-name">
                        ${c.name}
                        ${c.kind === 'league' ? `<small style="color:var(--muted)"> · ${sportName(c.parent_id)}</small>` : ''}
                      </span>
                      <div class="st-cat-actions">
                        <button class="st-mini-btn" data-toggle="${c.id}">${c.is_active ? 'Desactivar' : 'Activar'}</button>
                        <button class="st-mini-btn danger" data-del="${c.id}">Eliminar</button>
                      </div>
                    </div>
                  `).join('')
              }
            </div>

            ${activeCatTab === 'league' ? `
              <div class="st-field" style="margin-bottom:0.6rem">
                <label>Deporte al que pertenece la nueva liga</label>
                <div class="st-input-wrap">
                  <span class="f-ico">🏅</span>
                  <select id="st-parent-select">
                    <option value="">Selecciona un deporte...</option>
                    ${sports.map(s => `<option value="${s.id}" ${selectedParentForNewLeague === s.id ? 'selected' : ''}>${s.name}</option>`).join('')}
                  </select>
                </div>
              </div>
            ` : ''}

            <div class="st-add-row">
              <input type="text" id="st-new-cat" placeholder="Nuevo ${kindLabels[activeCatTab].split(' ')[1].toLowerCase()}..." />
              <button class="st-add-btn" id="btn-add-cat">+ Agregar</button>
            </div>
            <div id="st-cat-msg" class="st-msg hidden"></div>
          </div>
        </div>
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    el.querySelectorAll('.st-cat-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        activeCatTab = tab.dataset.kind;
        selectedParentForNewLeague = '';
        render();
      });
    });

    el.querySelector('#btn-save-general')?.addEventListener('click', saveGeneral);
    el.querySelector('#btn-logout')?.addEventListener('click', async () => {
      await signOut();
      location.reload();
    });

    el.querySelector('#btn-close')?.addEventListener('click', closeCash);
    el.querySelector('#btn-reopen')?.addEventListener('click', reopenCash);

    el.querySelector('#btn-add-cat')?.addEventListener('click', addCategory);

    el.querySelector('#st-parent-select')?.addEventListener('change', (e) => {
      selectedParentForNewLeague = e.target.value;
    });

    el.querySelectorAll('[data-toggle]').forEach(btn => {
      btn.addEventListener('click', () => toggleCategory(btn.dataset.toggle));
    });
    el.querySelectorAll('[data-del]').forEach(btn => {
      btn.addEventListener('click', () => deleteCategory(btn.dataset.del));
    });
  }

  async function saveGeneral() {
    const msg = el.querySelector('#st-general-msg');
    msg.className = 'st-msg hidden';

    const initial_bankroll = Number(el.querySelector('#st-bankroll').value);
    const currency = el.querySelector('#st-currency').value;

    if (isNaN(initial_bankroll) || initial_bankroll < 0) {
      msg.textContent = 'Ingresa un bankroll válido.';
      msg.className = 'st-msg err';
      return;
    }

    const { error } = await supabase
      .from('settings')
      .upsert({
        user_id: user.id,
        initial_bankroll,
        currency,
        theme: 'dark'
      }, { onConflict: 'user_id' });

    if (error) {
      msg.textContent = `Error: ${error.message}`;
      msg.className = 'st-msg err';
      return;
    }

    await loadAll();
    const freshMsg = el.querySelector('#st-general-msg');
    if (freshMsg) {
      freshMsg.textContent = '✅ Configuración guardada.';
      freshMsg.className = 'st-msg ok';
    }
  }

  async function closeCash() {
    if (!confirm('¿Cerrar caja ahora? No podrás registrar apuestas ni movimientos hasta reabrirla.')) return;
    try {
      const { error } = await supabase.from('cash_closures').insert({
        user_id: user.id,
        balance_snapshot: balanceActual,
        note: 'Cierre manual desde Configuración'
      });
      if (error) throw error;
      await loadAll();
    } catch (err) {
      alert('Error al cerrar caja: ' + err.message);
    }
  }

  async function reopenCash() {
    if (!activeClosure) return;
    if (!confirm('¿Reabrir la caja? Podrás volver a registrar movimientos y apuestas.')) return;
    try {
      const { error } = await supabase
        .from('cash_closures')
        .update({ reopened_at: new Date().toISOString() })
        .eq('id', activeClosure.id)
        .eq('user_id', user.id);
      if (error) throw error;
      await loadAll();
    } catch (err) {
      alert('Error al reabrir caja: ' + err.message);
    }
  }

  async function addCategory() {
    const input = el.querySelector('#st-new-cat');
    const msg = el.querySelector('#st-cat-msg');
    const name = input.value.trim();
    if (!name) return;

    msg.className = 'st-msg hidden';

    const payload = {
      user_id: user.id,
      kind: activeCatTab,
      name
    };

    if (activeCatTab === 'league') {
      const parentSel = el.querySelector('#st-parent-select');
      const parentId = parentSel?.value;
      if (!parentId) {
        msg.textContent = 'Selecciona primero el deporte al que pertenece la liga.';
        msg.className = 'st-msg err';
        return;
      }
      payload.parent_id = parentId;
    }

    const { error } = await supabase.from('categories').insert(payload);

    if (error) {
      msg.textContent = `Error: ${error.message}`;
      msg.className = 'st-msg err';
      return;
    }

    await loadAll();
    const freshMsg = el.querySelector('#st-cat-msg');
    if (freshMsg) {
      freshMsg.textContent = `✅ "${name}" agregado.`;
      freshMsg.className = 'st-msg ok';
    }
  }

  async function toggleCategory(id) {
    const cat = categories.find(c => c.id === id);
    if (!cat) return;

    const { error } = await supabase
      .from('categories')
      .update({ is_active: !cat.is_active })
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) return alert(error.message);
    await loadAll();
  }

  async function deleteCategory(id) {
    if (!confirm('¿Eliminar este elemento del catálogo?')) return;
    const { error } = await supabase
      .from('categories')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) return alert(error.message);
    await loadAll();
  }

  await loadAll();
  return el;
}