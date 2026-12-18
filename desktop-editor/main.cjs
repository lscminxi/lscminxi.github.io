'use strict';
const { app, BrowserWindow, dialog, ipcMain, protocol, session, Menu } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');

protocol.registerSchemesAsPrivileged([{ scheme: 'minxi', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
let windowRef;
let currentPath = null;
let dirty = false;
const maxBytes = 20 * 1024 * 1024;
const uiRoot = path.join(__dirname, 'ui');
function fromMain(event) {
  return windowRef && event.sender === windowRef.webContents && event.senderFrame === windowRef.webContents.mainFrame;
}
function check(event) { if (!fromMain(event)) throw new Error('Invalid request'); }
async function writeFileAtomic(target, contents) {
  const temp = path.join(path.dirname(target), `.${path.basename(target)}.${process.pid}.${require('node:crypto').randomBytes(8).toString('hex')}.tmp`);
  try { await fs.writeFile(temp, contents, { encoding: 'utf8', flag: 'wx' }); await fs.rename(temp, target); }
  finally { await fs.rm(temp, { force: true }).catch(() => {}); }
}
app.whenReady().then(async () => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: '文件', submenu: [{ label: '打开', accelerator: 'CmdOrCtrl+O', click: () => windowRef?.webContents.send('menu:action', 'open') }, { label: '保存', accelerator: 'CmdOrCtrl+S', click: () => windowRef?.webContents.send('menu:action', 'save') }, { label: '另存为', accelerator: 'CmdOrCtrl+Shift+S', click: () => windowRef?.webContents.send('menu:action', 'save-as') }, { type: 'separator' }, { label: '退出', role: 'quit' }] },
    { label: '编辑', submenu: [{ label: '撤销', role: 'undo' }, { label: '重做', role: 'redo' }, { type: 'separator' }, { label: '剪切', role: 'cut' }, { label: '复制', role: 'copy' }, { label: '粘贴', role: 'paste' }, { label: '全选', role: 'selectAll' }] },
    { label: '视图', submenu: [{ label: '重新加载', role: 'reload' }, { label: '放大', role: 'zoomIn' }, { label: '缩小', role: 'zoomOut' }, { label: '实际大小', role: 'resetZoom' }, { label: '全屏', role: 'togglefullscreen' }] }
  ]));
  protocol.handle('minxi', async request => {
    let url;
    try { url = new URL(request.url); } catch { return new Response('Bad request', { status: 400 }); }
    if (url.hostname !== 'editor') return new Response('Not found', { status: 404 });
    let pathname;
    try { pathname = decodeURIComponent(url.pathname); } catch { return new Response('Bad request', { status: 400 }); }
    const target = path.resolve(uiRoot, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!target.startsWith(uiRoot + path.sep)) return new Response('Forbidden', { status: 403 });
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.png': 'image/png' };
    const type = types[path.extname(target).toLowerCase()];
    if (!type) return new Response('Not found', { status: 404 });
    try { return new Response(await fs.readFile(target), { headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' } }); } catch { return new Response('Not found', { status: 404 }); }
  });
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    callback({ cancel: !/^(minxi:|data:|blob:|about:)/i.test(details.url) });
  });
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  windowRef = new BrowserWindow({ width: 1400, height: 900, minWidth: 760, minHeight: 560,
    title: '铭汐 Markdown 编辑器', icon: path.join(__dirname, 'assets', 'icon.ico'), backgroundColor: '#0b0e14',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true } });
  windowRef.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  windowRef.webContents.on('will-navigate', (event, url) => { if (!url.startsWith('minxi://editor/')) event.preventDefault(); });
  windowRef.on('close', event => {
    if (dirty && dialog.showMessageBoxSync(windowRef, { type: 'warning', buttons: ['继续编辑', '放弃更改并退出'], defaultId: 0, cancelId: 0, message: '文件有未保存的修改，确定退出吗？' }) === 0) event.preventDefault();
  });
  ipcMain.on('document:dirty', (event, value) => { if (fromMain(event)) dirty = value === true; });
  ipcMain.handle('document:open', async event => {
    check(event);
    const result = await dialog.showOpenDialog(windowRef, { properties: ['openFile'], filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }, { name: '所有文件', extensions: ['*'] }] });
    if (result.canceled || !result.filePaths[0]) return null;
    const file = result.filePaths[0];
    const stat = await fs.stat(file);
    if (stat.size > maxBytes) throw new Error('文件超过 20 MB，无法打开');
    const text = await fs.readFile(file, 'utf8');
    currentPath = file;
    return { name: path.basename(file), text };
  });
  ipcMain.handle('document:save', async (event, text, saveAs) => {
    check(event);
    if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > maxBytes) throw new Error('正文无效或超过 20 MB');
    let file = currentPath;
    if (!file || saveAs === true) {
      const result = await dialog.showSaveDialog(windowRef, { defaultPath: file || '未命名.md', filters: [{ name: 'Markdown', extensions: ['md'] }, { name: '文本', extensions: ['txt'] }] });
      if (result.canceled || !result.filePath) return null;
      file = result.filePath;
    }
    await writeFileAtomic(file, text);
    currentPath = file;
    return { name: path.basename(file) };
  });
  await windowRef.loadURL('minxi://editor/');
});
app.on('window-all-closed', () => app.quit());
