/* Decorative effects only; the preference is stored locally. */
(() => {
  const key = 'minxi.pointer-effects';
  let enabled = true;
  try { enabled = localStorage.getItem(key) !== 'off'; } catch {}
  const checkbox = document.querySelector('#pointer-effects-enabled');
  if (checkbox) {
    checkbox.checked = enabled;
    checkbox.addEventListener('change', () => {
      enabled = checkbox.checked;
      try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch {}
    });
  }
  let last = 0;
  function spark(event) {
    if (!enabled || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const node = document.createElement('span');
    node.className = 'minxi-pointer-spark';
    node.setAttribute('aria-hidden', 'true');
    node.style.setProperty('--x', `${event.clientX}px`);
    node.style.setProperty('--y', `${event.clientY}px`);
    document.body.append(node);
    setTimeout(() => node.remove(), 600);
  }
  document.addEventListener('pointerdown', (event) => { if (event.isPrimary) spark(event); }, { passive: true });
  document.addEventListener('pointermove', (event) => {
    if (!event.isPrimary || !event.buttons || performance.now() - last < 70) return;
    last = performance.now(); spark(event);
  }, { passive: true });
  window.addEventListener('storage', (event) => {
    if (event.key === key) { enabled = event.newValue !== 'off'; if (checkbox) checkbox.checked = enabled; }
  });
})();
