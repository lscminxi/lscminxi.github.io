/* Site preference adapter for ba-click-fx. */
(() => {
  window.MinxiPointerEffects = (BAClickFX) => {
    const key = 'minxi.pointer-effects';
    let enabled = true;
    try { enabled = localStorage.getItem(key) !== 'off'; } catch {}
    const checkbox = document.querySelector('#pointer-effects-enabled');
    let effect = null;
    function apply() {
      if (checkbox) checkbox.checked = enabled;
      if (!enabled) {
        effect?.setPaused(true, { clear: true });
        return;
      }
      if (effect) { effect.setPaused(false); return; }
      try {
        effect = new BAClickFX({
          outputCompositing: 'browser-overlay',
          hostCompositing: 'screen',
          hostCompositingSurface: 'dom-backdrop',
          trailAlways: false,
          touchAction: 'auto',
        });
      } catch (error) {
        console.warn('点击特效初始化失败', error);
      }
    }
    checkbox?.addEventListener('change', () => {
      enabled = checkbox.checked;
      try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch {}
      apply();
    });
    window.addEventListener('storage', (event) => {
      if (event.key !== key) return;
      enabled = event.newValue !== 'off';
      apply();
    });
    apply();
  };
})();
