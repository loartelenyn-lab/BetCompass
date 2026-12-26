// js/components/login.js
import { signIn } from '../supabase.js';

export function LoginView({ onSuccess, onBack }) {
  const el = document.createElement('section');
  el.className = 'login-screen';

  el.innerHTML = `
    <!-- Fondo animado igual que la bienvenida -->
    <div class="login-bg">
      <div class="glow glow-1"></div>
      <div class="glow glow-2"></div>
      <div class="grid-overlay"></div>
    </div>

    <div class="login-card">
      <div class="login-top">
        <button id="back-btn" class="back-btn" type="button" aria-label="Volver">←</button>
        <span class="login-secure">🔒 Acceso privado</span>
      </div>

      <div class="login-hero">
        <div class="compass-wrapper">
          <div class="compass-ring"></div>
          <span class="logo-icon">🧭</span>
        </div>
        <h1>BetCompass</h1>
        <p class="tagline">Inicia sesión para acceder a tu panel</p>
      </div>

      <form id="login-form" novalidate>
        <div class="field">
          <label for="login-email">Email</label>
          <div class="input-wrap">
            <span class="input-icon">✉️</span>
            <input type="email" id="login-email" placeholder="tu@email.com" required autocomplete="email" />
          </div>
        </div>

        <div class="field">
          <label for="login-password">Contraseña</label>
          <div class="input-wrap">
            <span class="input-icon">🔑</span>
            <input type="password" id="login-password" placeholder="••••••••" required autocomplete="current-password" />
            <button type="button" id="toggle-pass" class="toggle-pass" aria-label="Mostrar contraseña">👁️</button>
          </div>
        </div>

        <button type="submit" class="btn-login" id="submit-btn">
          <span class="btn-label">Iniciar sesión</span>
          <span class="btn-arrow">→</span>
        </button>

        <p id="login-error" class="error hidden"></p>
      </form>

      <p class="login-footer">Solo para uso personal · Datos protegidos</p>
    </div>
  `;

  const form = el.querySelector('#login-form');
  const errorP = el.querySelector('#login-error');
  const passInput = el.querySelector('#login-password');
  const toggleBtn = el.querySelector('#toggle-pass');
  const submitBtn = el.querySelector('#submit-btn');
  const label = submitBtn.querySelector('.btn-label');

  // Mostrar / ocultar contraseña
  toggleBtn.addEventListener('click', () => {
    const isPass = passInput.type === 'password';
    passInput.type = isPass ? 'text' : 'password';
    toggleBtn.textContent = isPass ? '🙈' : '👁️';
  });

  // Volver a bienvenida (si se pasó la función)
  const backBtn = el.querySelector('#back-btn');
  if (typeof onBack === 'function') {
    backBtn.addEventListener('click', onBack);
  } else {
    backBtn.classList.add('hidden');
  }

  // Enviar login
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorP.classList.add('hidden');

    const email = el.querySelector('#login-email').value.trim();
    const password = passInput.value;

    if (!email || !password) {
      errorP.textContent = 'Completa todos los campos';
      errorP.classList.remove('hidden');
      return;
    }

    submitBtn.disabled = true;
    label.textContent = 'Verificando...';

    const { error } = await signIn(email, password);

    submitBtn.disabled = false;
    label.textContent = 'Iniciar sesión';

    if (error) {
      errorP.textContent = 'Credenciales inválidas. Intenta de nuevo.';
      errorP.classList.remove('hidden');
      return;
    }
    onSuccess();
  });

  return el;
}