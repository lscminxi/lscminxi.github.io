/* BA-Spark-Cursor integration. The original renderer and license are in ba-spark.js. */
(() => {
  const key = 'minxi.pointer-effects';
  let enabled = true;
  try { enabled = localStorage.getItem(key) !== 'off'; } catch {}
  const checkbox = document.querySelector('#pointer-effects-enabled');
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let spark = null;
  let canvas = null;
  let pointerId = null;
  const permitted = () => enabled && !motion?.matches;
  function clear() {
    pointerId = null;
    if (!spark) return;
    if (spark.frameId) cancelAnimationFrame(spark.frameId);
    spark.frameId = 0;
    spark.isDown = false; spark.lastPos = null;
    spark.waves.length = spark.sparks.length = spark.trail.length = 0;
    spark.mainCtx.clearRect(0, 0, canvas.width, canvas.height);
  }
  function ensure() {
    if (spark) return spark;
    if (!window.MinxiBASpark) return null;
    canvas = document.createElement('canvas');
    canvas.id = 'minxi-ba-spark'; canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
    try {
      const instance = new window.MinxiBASpark();
      instance.init(canvas.id);
      if (!instance.mainCtx || !instance.bufferCtx) throw new Error('Canvas unavailable');
      spark = instance;
    } catch { canvas.remove(); canvas = null; return null; }
    return spark;
  }
  function wake(instance) {
    if (instance.frameId) return;
    instance.lastFrameTime = performance.now();
    instance.frameId = requestAnimationFrame((now) => instance.animationLoops(now));
  }
  if (checkbox) {
    checkbox.checked = enabled;
    checkbox.addEventListener('change', () => {
      enabled = checkbox.checked;
      try { localStorage.setItem(key, enabled ? 'on' : 'off'); } catch {}
      if (!permitted()) clear();
    });
  }
  document.addEventListener('pointerdown', (event) => {
    if (!permitted() || event.isPrimary === false || (event.pointerType === 'mouse' && event.button !== 0)) return;
    const instance = ensure(); if (!instance) return;
    pointerId = event.pointerId;
    instance.isDown = true;
    instance.lastPos = { x: event.clientX, y: event.clientY };
    instance.createEffects(event.clientX, event.clientY);
    wake(instance);
  }, { passive: true });
  document.addEventListener('pointermove', (event) => {
    if (!permitted() || !spark || !spark.isDown || event.pointerId !== pointerId) return;
    const p = { x: event.clientX, y: event.clientY }, prev = spark.lastPos;
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) <= 2) return;
    spark.trail.push({ x: p.x, y: p.y, life: 1 });
    if (spark.trail.length > spark.maxTrail) spark.trail.shift();
    // Same triangle particles and motion as upstream's drag trail.
    if (Math.random() < 0.3) {
      const a = Math.random() * Math.PI * 2, speed = spark.scale / 1.5;
      spark.sparks.push({ x: p.x + Math.cos(a) * 10 * spark.scale, y: p.y + Math.sin(a) * 10 * spark.scale,
        vx: Math.cos(a) * 1.3 * speed, vy: Math.sin(a) * 1.3 * speed,
        rot: Math.random() * Math.PI * 2, rs: 0.16, s: 9 * spark.scale, a: 0.7, f: 0.95, fromClick: false });
    }
    spark.lastPos = p; wake(spark);
  }, { passive: true });
  function release(event) { if (spark && event.pointerId === pointerId) { spark.isDown = false; pointerId = null; } }
  document.addEventListener('pointerup', release, { passive: true });
  document.addEventListener('pointercancel', release, { passive: true });
  window.addEventListener('blur', () => { if (spark) spark.isDown = false; pointerId = null; });
  motion?.addEventListener?.('change', () => { if (!permitted()) clear(); });
  window.addEventListener('storage', (event) => {
    if (event.key === key) { enabled = event.newValue !== 'off'; if (checkbox) checkbox.checked = enabled; if (!permitted()) clear(); }
  });
})();
