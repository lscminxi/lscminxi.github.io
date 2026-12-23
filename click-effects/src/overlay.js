import { BAClickFX } from './vendor/ba-click-fx.js';

// The Windows overlay cannot read or blend with other windows' pixels. Use
// the library's transparent-window compositing instead of browser backdrop.
const effect = new BAClickFX({
  inputSource: 'manual', outputCompositing: 'browser-overlay',
  hostCompositing: 'source-over', hostCompositingSurface: 'transparent-window',
  themeColor: '#4ca7ff', themeColorMode: 'relative-oklch',
  trailAlways: false, touchAction: 'auto', inputSamplingRate: 60, maxDpr: 1,
});
// Keep the default bloom intensity while lowering its rendering resolution.
effect.setFxParam('bloom.resolutionScale', 0.3);
window.clickOverlay.onPointer(({ type, x, y }) => {
  if (type === 'down') {
    // Recover cleanly even if a mouse-up was lost while displays changed.
    effect.pointerCancel(1);
    effect.pointerDown({ x, y, pointerId: 1 });
  } else if (type === 'enter') {
    effect.pointerCancel(1);
    effect.updateConfig({ clickEnabled: false });
    effect.pointerDown({ x, y, pointerId: 1 });
    effect.updateConfig({ clickEnabled: true });
  } else if (type === 'move') effect.pointerMove({ x, y, pointerId: 1 });
  else if (type === 'up') effect.pointerUp(1);
});
window.clickOverlay.onColor(color => effect.setThemeColor(color));
window.clickOverlay.onColorMode(mode => effect.setThemeColorMode(mode));
window.clickOverlay.onPause(paused => effect.setPaused(paused, { clear: paused }));

window.clickOverlay.ready();
