/* 后台复用站点外观与访客本机背景，不读取或写入任何认证令牌。 */
import appearance from '../lib/appearance.cjs';
import { appearanceJson } from './data.js';

const root = document.documentElement;
const LOOK_KEY = 'minxi.card-appearance';
let defaults = appearance.resolveAppearance(null);
let galleryReady = false;
function read(key) {
  try { const value = localStorage.getItem(key); if (!value) return null; try { return JSON.parse(value); } catch { return value; } } catch { return null; }
}
function visitorWallpaper() {
  const login = appearance.normalizeLoginName(read('minxi.auth.user')?.login || '');
  return read(appearance.wallpaperStorageKey(login)) ?? (login ? read(appearance.VISITOR_STORAGE_KEY) : null);
}
function apply() {
  const stored = read(LOOK_KEY);
  const override = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  const look = appearance.resolveAppearance({ ...defaults, ...override });
  root.style.setProperty('--card-opacity', String((100 - look.cardTransparency) / 100));
  root.style.setProperty('--card-blur', `${look.cardBlur}px`);
  root.style.setProperty('--card-radius', `${look.cardRadius}px`);
  if (look.accentColor) root.style.setProperty('--accent', look.accentColor);
  else root.style.removeProperty('--accent');
  if (look.cardTransparency || look.cardBlur || look.cardRadius !== 9) root.dataset.cardCustom = 'on';
  else delete root.dataset.cardCustom;
  const wallpaper = appearance.resolveVisitorWallpaper(visitorWallpaper(), defaults.wallpapers, defaults, { ready: galleryReady });
  if (wallpaper.url) {
    root.dataset.wallpaper = 'on';
    if (wallpaper.blur > 0) root.dataset.wallpaperBlur = 'on';
    else delete root.dataset.wallpaperBlur;
    root.style.setProperty('--wallpaper-image', appearance.cssImage(wallpaper.url));
    root.style.setProperty('--wallpaper-veil', appearance.veilAlpha(wallpaper.dim));
    root.style.setProperty('--wallpaper-blur', `${wallpaper.blur}px`);
  } else {
    delete root.dataset.wallpaper;
    delete root.dataset.wallpaperBlur;
    for (const key of ['--wallpaper-image', '--wallpaper-veil', '--wallpaper-blur']) root.style.removeProperty(key);
  }
}
apply();
appearanceJson().then((data) => { if (data) { defaults = appearance.resolveAppearance(data); galleryReady = true; apply(); } });
window.addEventListener('storage', (event) => {
  if (!event.key || event.key === LOOK_KEY || event.key.startsWith('minxi.wallpaper') || event.key === 'minxi.auth.user') apply();
});
document.addEventListener('minxi:auth-changed', apply);
