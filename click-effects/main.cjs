'use strict';
const { app, BrowserWindow, Menu, Tray, dialog, screen, nativeImage, session, protocol, ipcMain } = require('electron');
const fs = require('node:fs/promises');
const { spawn } = require('node:child_process');
const { createInterface } = require('node:readline');
const path = require('node:path');
const { parseHookLine, relativeEvent } = require('./routing.cjs');
const { DEFAULT_COLOR, DEFAULT_MODE, normalizeColor, normalizeMode } = require('./colors.cjs');

protocol.registerSchemesAsPrivileged([{ scheme: 'minxi-fx', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

let tray, hook = null, paused = true, quitting = false, refreshing = false, refreshAgain = false;
let activeOverlay = null, dragging = false;
let currentColor = DEFAULT_COLOR, currentMode = DEFAULT_MODE, settingsWindow = null, saveQueue = Promise.resolve();
const overlays = new Map();
const icon = path.join(__dirname, 'assets', 'icon.ico');
const helperPath = () => app.isPackaged ? path.join(process.resourcesPath, 'MinxiMouseHook.exe') : path.join(__dirname, 'helper', 'bin', 'MinxiMouseHook.exe');

function updateTray() {
  if (!tray) return;
  tray.setToolTip(paused ? '铭汐鼠标特效（已暂停）' : '铭汐鼠标特效（运行中）');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: paused ? '▶ 开启特效' : '⏸ 暂停特效', click: () => paused ? startHook() : stopHook() },
    { label: '颜色设置…', click: () => openSettings() },
    { type: 'separator' },
    { label: '使用说明', click: () => dialog.showMessageBox({ type: 'info', title: '铭汐鼠标点击特效', message: '点击左键出现特效，按住拖动会显示轨迹。', detail: '通过托盘图标暂停或退出。仅在运行期间处理鼠标位置，不读取键盘，不记录或上传数据。部分全屏游戏、管理员窗口及安全桌面可能无法显示。' }) },
    { label: '退出', click: () => { quitting = true; stopHook(); app.quit(); } },
  ]));
}
function settingsPath() { return path.join(app.getPath('userData'), 'color-settings.json'); }
async function loadColor() {
  try {
    const saved = JSON.parse(await fs.readFile(settingsPath(), 'utf8'));
    currentColor = normalizeColor(saved.color) || DEFAULT_COLOR;
    currentMode = normalizeMode(saved.mode) || DEFAULT_MODE;
  } catch { currentColor = DEFAULT_COLOR; currentMode = DEFAULT_MODE; }
}
function saveSetting(key, value) {
  const normalized = key === 'color' ? normalizeColor(value) : key === 'mode' ? normalizeMode(value) : null;
  if (!normalized) return Promise.reject(new Error('无效的颜色设置'));
  // Determine the other setting inside the queue, avoiding lost concurrent edits.
  const task = saveQueue.catch(() => {}).then(async () => {
    const color = key === 'color' ? normalized : currentColor;
    const mode = key === 'mode' ? normalized : currentMode;
    const target = settingsPath(), temporary = target + '.tmp';
    await fs.mkdir(path.dirname(target), { recursive: true });
    try {
      await fs.writeFile(temporary, JSON.stringify({ color, mode }) + '\n', 'utf8');
      await fs.rename(temporary, target);
    } catch (error) { await fs.rm(temporary, { force: true }).catch(() => {}); throw error; }
    currentColor = color; currentMode = mode;
    for (const win of overlays.values()) if (!win.isDestroyed()) win.webContents.send(key === 'color' ? 'effect:color' : 'effect:color-mode', normalized);
    return normalized;
  });
  saveQueue = task;
  return task;
}
function validSettingsSender(event) {
  return !!settingsWindow && !settingsWindow.isDestroyed() && event.sender === settingsWindow.webContents && event.senderFrame === settingsWindow.webContents.mainFrame;
}
function openSettings() {
  if (settingsWindow && !settingsWindow.isDestroyed()) { settingsWindow.show(); settingsWindow.focus(); return; }
  const win = new BrowserWindow({ width: 520, height: 610, minWidth: 440, minHeight: 540, title: '鼠标特效 · 颜色设置', icon,
    autoHideMenuBar: true, backgroundColor: '#101821', show: false,
    webPreferences: { preload: path.join(__dirname, 'settings-preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true } });
  settingsWindow = win;
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.on('closed', () => { if (settingsWindow === win) settingsWindow = null; });
  win.loadURL('minxi-fx://overlay/settings.html').then(() => { if (!win.isDestroyed()) win.show(); }).catch(error => {
    if (!win.isDestroyed()) win.destroy();
    dialog.showErrorBox('无法打开颜色设置', error.message);
  });
}
function notifyPause(value) {
  for (const win of overlays.values()) if (!win.isDestroyed()) win.webContents.send('effect:pause', value);
}
function stopHook() {
  paused = true; dragging = false; activeOverlay = null;
  const old = hook; hook = null;
  if (old) {
    old.expectedExit = true;
    old.stdin?.end();
    const timer = setTimeout(() => { if (old.exitCode === null && !old.killed) old.kill(); }, 1500);
    timer.unref();
  }
  notifyPause(true); updateTray();
}
function route(event) {
  let point;
  try { point = screen.screenToDipPoint({ x: event.x, y: event.y }); } catch { return; }
  const live = win => win && !win.isDestroyed() && !win.webContents.isLoading();
  const send = (win, type) => { if (live(win)) win.webContents.send('effect:pointer', relativeEvent({ type }, point, win.getBounds())); };
  const target = [...overlays.values()].find(win => {
    if (!live(win)) return false;
    const b = win.getBounds();
    return point.x >= b.x && point.y >= b.y && point.x < b.x + b.width && point.y < b.y + b.height;
  });
  if (event.type === 'down') {
    send(activeOverlay, 'up'); dragging = true; activeOverlay = target || null;
    send(activeOverlay, 'down');
  } else if (event.type === 'move' && dragging) {
    if (target !== activeOverlay) {
      send(activeOverlay, 'up'); activeOverlay = target || null;
      send(activeOverlay, 'enter'); // Continue the trail without a second click burst.
    } else send(activeOverlay, 'move');
  } else if (event.type === 'up') {
    send(activeOverlay, 'up'); activeOverlay = null; dragging = false;
  }
}
function startHook() {
  if (hook || quitting || overlays.size === 0) return;
  paused = false; updateTray();
  let child;
  try { child = spawn(helperPath(), [], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }); }
  catch (err) { failed(null, err.message); return; }
  hook = child;
  let ready = false, errorText = '';
  const timeout = setTimeout(() => { if (hook === child && !ready) failed(child, '鼠标助手启动超时。'); }, 5000);
  timeout.unref();
  child.stdin.on('error', () => {});
  child.stderr.setEncoding('utf8'); child.stderr.on('data', chunk => { errorText = (errorText + chunk).slice(-1000); });
  createInterface({ input: child.stdout }).on('line', line => {
    if (hook !== child || paused) return;
    if (line === 'READY') { ready = true; clearTimeout(timeout); notifyPause(false); return; }
    if (!ready) return;
    const event = parseHookLine(line); if (event) route(event);
  });
  child.on('error', err => { clearTimeout(timeout); if (hook === child) failed(child, err.message); });
  child.on('exit', code => {
    clearTimeout(timeout);
    if (hook === child && !child.expectedExit) failed(child, errorText.trim() || `鼠标助手已退出（${code}）。`);
  });
}
function failed(child, message) {
  if (child && hook !== child) return;
  stopHook();
  if (!quitting) dialog.showMessageBox({ type: 'error', title: '鼠标特效未启动', message: '无法启动全局鼠标特效。', detail: `${message}\n可在托盘菜单中重试，或退出程序。` });
}
async function createOverlay(display) {
  const win = new BrowserWindow({
    ...display.bounds, show: false, frame: false, transparent: true, focusable: false,
    skipTaskbar: true, resizable: false, movable: false, hasShadow: false,
    backgroundColor: '#00000000', alwaysOnTop: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  overlays.set(display.id, win);
  win.setIgnoreMouseEvents(true);
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.on('closed', () => { if (overlays.get(display.id) === win) overlays.delete(display.id); });
  let timer;
  const ready = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error('特效渲染器启动超时。')), 10000);
    win.webContents.on('ipc-message', (_event, channel) => { if (channel === 'effect:ready') resolve(); });
  });
  try {
    await Promise.all([win.loadURL('minxi-fx://overlay/overlay.html'), ready]);
    if (!win.isDestroyed() && !quitting) { win.showInactive(); win.webContents.send('effect:color', currentColor); win.webContents.send('effect:color-mode', currentMode); win.webContents.send('effect:pause', paused); }
  } catch (error) {
    if (!win.isDestroyed()) win.destroy();
    throw error;
  } finally { clearTimeout(timer); }
}
async function refreshDisplays() {
  if (refreshing) { refreshAgain = true; return; }
  refreshing = true;
  try {
    do {
      refreshAgain = false;
      const displays = screen.getAllDisplays();
      const ids = new Set(displays.map(display => display.id));
      for (const [id, win] of overlays) if (!ids.has(id)) { overlays.delete(id); if (!win.isDestroyed()) win.destroy(); }
      for (const display of displays) {
        const win = overlays.get(display.id);
        if (win && !win.isDestroyed()) win.setBounds(display.bounds);
        else await createOverlay(display);
      }
    } while (refreshAgain && !quitting);
  } finally { refreshing = false; }
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (tray) dialog.showMessageBox({ type: 'info', message: '鼠标特效已经运行。', detail: '请在 Windows 通知区域的托盘图标中暂停或退出。' }); });
  app.on('window-all-closed', () => { /* The tray controls application lifetime. */ });
  app.on('before-quit', () => { quitting = true; stopHook(); });
  app.whenReady().then(async () => {
    if (process.platform !== 'win32') { dialog.showErrorBox('平台不支持', '此程序仅支持 Windows。'); app.quit(); return; }
    const files = new Map([['/overlay.html', 'text/html; charset=utf-8'], ['/overlay.js', 'text/javascript; charset=utf-8'], ['/overlay.css', 'text/css; charset=utf-8'], ['/settings.html', 'text/html; charset=utf-8'], ['/settings.js', 'text/javascript; charset=utf-8'], ['/settings.css', 'text/css; charset=utf-8'], ['/vendor/ba-click-fx.js', 'text/javascript; charset=utf-8']]);
    protocol.handle('minxi-fx', async request => {
      const url = new URL(request.url);
      const type = url.hostname === 'overlay' && files.get(url.pathname);
      if (!type) return new Response('Not found', { status: 404 });
      try { return new Response(await fs.readFile(path.join(__dirname, 'ui', url.pathname.slice(1))), { headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' } }); }
      catch { return new Response('Not found', { status: 404 }); }
    });
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, cb) => cb(false));
    session.defaultSession.webRequest.onBeforeRequest((details, cb) => cb({ cancel: !/^(minxi-fx:|data:|blob:)/i.test(details.url) }));
    await loadColor();
    ipcMain.handle('settings:get-color', event => { if (!validSettingsSender(event)) throw new Error('非法请求'); return currentColor; });
    ipcMain.handle('settings:set-color', (event, value) => { if (!validSettingsSender(event)) throw new Error('非法请求'); return saveSetting('color', value); });
    ipcMain.handle('settings:get-mode', event => { if (!validSettingsSender(event)) throw new Error('非法请求'); return currentMode; });
    ipcMain.handle('settings:set-mode', (event, value) => { if (!validSettingsSender(event)) throw new Error('非法请求'); return saveSetting('mode', value); });
    tray = new Tray(nativeImage.createFromPath(icon).resize({ width: 16, height: 16 }));
    updateTray();
    tray.on('double-click', () => paused ? startHook() : stopHook());
    try {
      await refreshDisplays();
      for (const event of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(event, () => refreshDisplays().catch(error => failed(hook, error.message)));
      await dialog.showMessageBox({ type: 'info', title: '铭汐鼠标点击特效', message: '程序将显示全局鼠标点击和拖动特效。', detail: '程序仅处理鼠标位置，不读取键盘、不记录或上传数据。运行时可在 Windows 通知区域的托盘图标中暂停或退出。部分全屏游戏、管理员窗口及安全桌面可能无法显示。', buttons: ['开始使用'] });
      startHook();
    } catch (error) { dialog.showErrorBox('鼠标特效启动失败', error.message); app.quit(); }
  }).catch(error => { dialog.showErrorBox('鼠标特效启动失败', error.message); app.quit(); });
}
