'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const root = path.join(__dirname, '..');
const tick = () => new Promise(resolve => setImmediate(resolve));

test('tray starts and pauses a mouse-only helper; physical coordinates route to both transparent overlays', async () => {
  const app = new EventEmitter(); app.requestSingleInstanceLock = () => true; app.whenReady = async () => {}; app.quit = () => {};
  const displays = [{ id: 1, bounds: { x: 0, y: 0, width: 800, height: 600 } }, { id: 2, bounds: { x: -800, y: 0, width: 800, height: 600 } }];
  const screen = new EventEmitter(); screen.getAllDisplays = () => displays; screen.screenToDipPoint = point => ({ x: point.x / 2, y: point.y / 2 });
  const windows = [];
  class BrowserWindow extends EventEmitter {
    constructor(options) {
      super(); this.options = options; this.bounds = { x: options.x, y: options.y, width: options.width, height: options.height }; this.sent = []; this.dead = false;
      this.webContents = new EventEmitter(); this.webContents.send = (...args) => this.sent.push(args); this.webContents.setWindowOpenHandler = () => {}; this.webContents.isLoading = () => false;
      windows.push(this);
    }
    setIgnoreMouseEvents(value) { this.clickThrough = value; } setAlwaysOnTop() {} setVisibleOnAllWorkspaces() {}
    loadURL(url) { this.url = url; queueMicrotask(() => this.webContents.emit('ipc-message', {}, 'effect:ready')); return Promise.resolve(); } showInactive() {} isDestroyed() { return this.dead; }
    destroy() { this.dead = true; this.emit('closed'); } getBounds() { return this.bounds; } setBounds(bounds) { this.bounds = bounds; }
  }
  let tray;
  class Tray extends EventEmitter { constructor() { super(); tray = this; } setToolTip(value) { this.tooltip = value; } setContextMenu(menu) { this.menu = menu; } }
  const protocol = { registerSchemesAsPrivileged() {}, handle() {} };
  const session = { defaultSession: { setPermissionRequestHandler() {}, webRequest: { onBeforeRequest() {} } } };
  const electron = { app, BrowserWindow, Menu: { buildFromTemplate: template => template }, Tray, dialog: { showMessageBox: async () => {}, showErrorBox: () => { throw Error('unexpected error dialog'); } }, screen, nativeImage: { createFromPath: () => ({ resize() { return this; } }) }, session, protocol };
  const children = [];
  function spawn() {
    const child = new EventEmitter(); child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough(); child.exitCode = null; child.killed = false; child.kill = () => { child.killed = true; }; children.push(child); return child;
  }
  const nativeRequire = require;
  const context = { require: name => name === 'electron' ? electron : name === 'node:child_process' ? { spawn } : name === './routing.cjs' ? nativeRequire('../routing.cjs') : nativeRequire(name), __dirname: root, process: { platform: 'win32', resourcesPath: '/tmp' }, console, setTimeout, clearTimeout, URL, Response };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'main.cjs'), 'utf8'), context, { filename: 'main.cjs' });
  await tick(); await tick(); await tick();
  assert.equal(children.length, 1); assert.equal(windows.length, 2);
  for (const win of windows) { assert.equal(win.clickThrough, true); assert.equal(win.options.transparent, true); assert.equal(win.options.focusable, false); assert.match(win.url, /^minxi-fx:/); win.sent.length = 0; }
  const child = children[0]; child.stdout.write('READY\nD -400 200\nM -300 220\nM 200 240\nU 200 240\n');
  await tick();
  const pointers = windows.map(win => win.sent.filter(([channel]) => channel === 'effect:pointer').map(([, value]) => JSON.parse(JSON.stringify(value))));
  assert.deepEqual(pointers[0], [{ type: 'enter', x: 100, y: 120 }, { type: 'up', x: 100, y: 120 }]);
  assert.deepEqual(pointers[1], [{ type: 'down', x: 600, y: 100 }, { type: 'move', x: 650, y: 110 }, { type: 'up', x: 900, y: 120 }]);
  tray.menu[0].click();
  assert(child.stdin.writableEnded); assert.match(tray.tooltip, /暂停/);
  assert.equal(windows[0].sent.at(-1)[0], 'effect:pause'); assert.equal(windows[0].sent.at(-1)[1], true);
  child.exitCode = 0; child.emit('exit', 0);
  tray.menu[0].click(); assert.equal(children.length, 2);
  tray.menu.at(-1).click(); children[1].exitCode = 0; children[1].emit('exit', 0);
});
