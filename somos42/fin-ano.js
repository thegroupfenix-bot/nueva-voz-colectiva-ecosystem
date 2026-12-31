(() => {
  if (!document.body.classList.contains('s42') || document.getElementById('s42-finano')) return;

  const deadline = new Date('2027-01-01T00:00:00-05:00').getTime();
  const endOfDay = new Date('2027-01-02T00:00:00-05:00').getTime();
  if (Date.now() < endOfDay) {
  const banner = document.createElement('aside');
  banner.id = 's42-finano';
  banner.className = 's42-finano';
  banner.setAttribute('aria-label', 'Cuenta regresiva de Año Nuevo en el Valle del Cauca');
  banner.innerHTML = `
    <div class="s42-finano-inner">
      <div class="s42-finano-copy">
        <span class="s42-finano-kicker">SOMOS 42 · Un solo corazón</span>
        <strong id="s42-finano-title">¿Dónde recibirás tú el Año Nuevo?</strong>
        <span id="s42-finano-subtitle">El Valle del Cauca se prepara para 2027.</span>
      </div>
      <div class="s42-finano-clock" role="timer" aria-live="off">
        <span class="s42-finano-label" id="s42-finano-label">Faltan</span>
        <strong id="s42-finano-hours">00</strong><span class="s42-finano-unit">horas</span>
        <strong id="s42-finano-minutes">00</strong><span class="s42-finano-unit">min</span>
        <strong id="s42-finano-seconds">00</strong><span class="s42-finano-unit">seg</span>
      </div>
    </div>`;
  const header = document.querySelector('body.s42 > header');
  if (header) header.insertAdjacentElement('afterend', banner);
  else document.body.prepend(banner);

  const hours = banner.querySelector('#s42-finano-hours');
  const minutes = banner.querySelector('#s42-finano-minutes');
  const seconds = banner.querySelector('#s42-finano-seconds');
  const pad = n => String(n).padStart(2, '0');
  let timer;
  function tick() {
    const now = Date.now();
    if (now >= endOfDay) {
      clearInterval(timer);
      banner.remove();
      return;
    }
    if (now >= deadline) {
      banner.querySelector('#s42-finano-title').textContent = '¡Feliz 2027, Valle del Cauca!';
      banner.querySelector('#s42-finano-subtitle').textContent = '42 territorios, un solo corazón. Comparte cómo recibiste el nuevo año.';
      banner.querySelector('.s42-finano-clock').hidden = true;
      clearInterval(timer);
      return;
    }
    const remaining = deadline - now;
    hours.textContent = pad(Math.floor(remaining / 3600000));
    minutes.textContent = pad(Math.floor(remaining % 3600000 / 60000));
    seconds.textContent = pad(Math.floor(remaining % 60000 / 1000));
  }
  tick();
  if (Date.now() < deadline) timer = setInterval(tick, 1000);
  }

  if (location.pathname.endsWith('/somos42/unete.html')) return;
  const dismissedKey = 's42-lanzamiento-2027-cerrado';
  try { if (sessionStorage.getItem(dismissedKey)) return; } catch (_) {}
  const overlay = document.createElement('div');
  overlay.className = 's42-launch-overlay';
  overlay.innerHTML = `
    <div class="s42-launch-card" role="dialog" aria-modal="true" aria-labelledby="s42-launch-title" aria-describedby="s42-launch-text">
      <button type="button" class="s42-launch-close" aria-label="Cerrar invitación">×</button>
      <span class="s42-launch-kicker">SOMOS 42 · 2027</span>
      <h2 id="s42-launch-title">¿Te gustaría participar en el lanzamiento de SOMOS 42?</h2>
      <p id="s42-launch-text">Tu territorio tiene historias, ideas y talento. Súmate desde ahora a SOMOS 42.</p>
      <a class="s42-launch-link" href="somos42/unete.html#voluntariado">Inscríbete aquí</a>
    </div>`;
  const close = () => {
    overlay.remove();
    try { sessionStorage.setItem(dismissedKey, '1'); } catch (_) {}
  };
  overlay.querySelector('.s42-launch-close').addEventListener('click', close);
  overlay.addEventListener('click', event => { if (event.target === overlay) close(); });
  document.addEventListener('keydown', function onEscape(event) {
    if (event.key === 'Escape' && overlay.isConnected) {
      close();
      document.removeEventListener('keydown', onEscape);
    }
  });
  document.body.appendChild(overlay);
  overlay.querySelector('.s42-launch-close').focus();
})();
