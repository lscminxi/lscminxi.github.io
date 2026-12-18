(() => {
  'use strict';
  const defaults = { transparency: 0, blur: 0, radius: 9, accent: '#f2a9d0' };
  const key = 'minxi.desktop.appearance.v1';
  const root = document.documentElement;
  const $ = id => document.getElementById(id);
  let look = { ...defaults }, wallpaperURL = '';
  try { look = { ...look, ...JSON.parse(localStorage.getItem(key) || '{}') }; } catch {}
  const bounded = (v, max, fallback) => Number.isFinite(Number(v)) ? Math.max(0, Math.min(max, Number(v))) : fallback;
  function apply(save = true) {
    look = { transparency: bounded(look.transparency, 90, 0), blur: bounded(look.blur, 20, 0), radius: bounded(look.radius, 32, 9), accent: /^#[0-9a-f]{6}$/i.test(look.accent) ? look.accent : defaults.accent };
    root.style.setProperty('--card-opacity', String(1 - look.transparency / 100));
    root.style.setProperty('--card-blur', `${look.blur}px`);
    root.style.setProperty('--card-radius', `${look.radius}px`);
    root.style.setProperty('--accent', look.accent);
    for (const name of ['transparency', 'blur', 'radius', 'accent']) $( `desktop-look-${name}`).value = look[name];
    $('desktop-look-values').textContent = `透明度 ${look.transparency}% · 毛玻璃 ${look.blur}px · 圆角 ${look.radius}px`;
    if (save) { try { localStorage.setItem(key, JSON.stringify(look)); } catch { $('desktop-look-status').textContent = '外观保存失败；当前设置可能无法保留。'; } }
    document.getElementById('public-f-body')?.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function database() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('minxi.desktop.wallpaper', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('images');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async function stored(mode, value) {
    const db = await database();
    try { return await new Promise((resolve, reject) => {
      const transaction = db.transaction('images', mode === 'get' ? 'readonly' : 'readwrite');
      const store = transaction.objectStore('images');
      const request = mode === 'get' ? store.get('current') : mode === 'delete' ? store.delete('current') : store.put(value, 'current');
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error('存储已中止'));
    }); } finally { db.close(); }
  }
  function showWallpaper(blob) {
    const next = blob ? URL.createObjectURL(blob) : '';
    document.body.style.backgroundImage = next ? `url("${next}")` : '';
    if (wallpaperURL) URL.revokeObjectURL(wallpaperURL);
    wallpaperURL = next;
  }
  for (const name of ['transparency', 'blur', 'radius', 'accent']) {
    $(`desktop-look-${name}`).addEventListener('input', event => { look[name] = event.target.value; apply(); });
  }
  $('desktop-look-reset').addEventListener('click', () => { look = { ...defaults }; apply(); });
  $('desktop-wallpaper').addEventListener('change', async event => {
    const file = event.target.files?.[0]; if (!file) return;
    try {
      if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 40 * 1024 * 1024) throw new Error('请选择不超过 40 MB 的 PNG、JPEG、WebP 或 GIF 图片');
      const bitmap = await createImageBitmap(file); bitmap.close();
      await stored('put', file); showWallpaper(file); $('desktop-look-status').textContent = '壁纸已保存在本机。';
    } catch (error) { $('desktop-look-status').textContent = `导入失败：${error.message}`; }
    finally { event.target.value = ''; }
  });
  $('desktop-wallpaper-remove').addEventListener('click', async () => {
    try { await stored('delete'); showWallpaper(null); $('desktop-look-status').textContent = '已移除壁纸。'; }
    catch { $('desktop-look-status').textContent = '移除壁纸失败。'; }
  });
  apply(false);
  stored('get').then(blob => { if (blob) showWallpaper(blob); }).catch(() => { $('desktop-look-status').textContent = '壁纸读取失败。'; });
})();
