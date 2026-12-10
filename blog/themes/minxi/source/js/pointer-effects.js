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
      if (!enabled || document.hidden) {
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
          // Cap move samples, not animation frames or click responses.
          inputSamplingRate: 60,
          maxDpr: 1,
        });
        // Lower only the resolution of the blurred glow; crisp rings and
        // particles retain the library's normal full-resolution rendering.
        effect.setFxParam('bloom.resolutionScale', 0.3);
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
    document.addEventListener('visibilitychange', apply);

    // Preview iframes are sandboxed and do not bubble pointer events to the
    // parent. Forward only coordinates, leaving the iframe script-free.
    document.querySelectorAll('#post-preview, #public-post-preview').forEach((frame) => {
      let lastDoc = null;
      let forwardedPointer = null;
      const attach = () => {
        let doc;
        try { doc = frame.contentDocument; } catch { return; }
        if (!doc || doc === lastDoc) return;
        lastDoc = doc;
        forwardedPointer = null;
        const point = (event) => {
          const rect = frame.getBoundingClientRect();
          return { x: rect.left + frame.clientLeft + event.clientX, y: rect.top + frame.clientTop + event.clientY, pointerId: event.pointerId ?? 1 };
        };
        doc.addEventListener('pointerdown', (event) => {
          if (!effect || !enabled || document.hidden || event.isPrimary === false || (event.pointerType === 'mouse' && event.button !== 0)) return;
          const pointer = point(event);
          if (effect.pointerDown(pointer)) forwardedPointer = pointer.pointerId;
        }, { capture: true, passive: true });
        doc.addEventListener('pointermove', (event) => {
          if (effect && enabled && !document.hidden && forwardedPointer === (event.pointerId ?? 1)) effect.pointerMove(point(event));
        }, { capture: true, passive: true });
        doc.addEventListener('pointerup', (event) => { const id = event.pointerId ?? 1; if (forwardedPointer === id) { effect?.pointerUp(id); forwardedPointer = null; } }, { capture: true, passive: true });
        doc.addEventListener('pointercancel', (event) => { const id = event.pointerId ?? 1; if (forwardedPointer === id) { effect?.pointerCancel(id); forwardedPointer = null; } }, { capture: true, passive: true });
      };
      frame.addEventListener('load', attach);
      attach();
    });
    apply();
  };
})();
