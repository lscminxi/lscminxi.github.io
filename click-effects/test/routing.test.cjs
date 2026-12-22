'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { parseHookLine, relativeEvent } = require('../routing.cjs');

test('only mouse protocol messages are accepted and mapped to display-relative coordinates', () => {
  assert.deepEqual(parseHookLine('D -1920 512'), { type: 'down', x: -1920, y: 512 });
  assert.deepEqual(parseHookLine('M 300 -32'), { type: 'move', x: 300, y: -32 });
  assert.deepEqual(parseHookLine('U 300 32'), { type: 'up', x: 300, y: 32 });
  for (const bad of ['KEY 65 1', 'D 1 2\nU 3 4', 'M 12345678 0', 'READY', 'D 1.5 2', '']) assert.equal(parseHookLine(bad), null);
  assert.deepEqual(relativeEvent({ type: 'move' }, { x: -100, y: 250 }, { x: -1920, y: 0 }), { type: 'move', x: 1820, y: 250 });
});

test('local overlay resources and upstream license are present', () => {
  const root = path.join(__dirname, '..');
  for (const file of ['ui/overlay.html', 'ui/overlay.js', 'ui/vendor/ba-click-fx.js', 'ui/vendor/LICENSE.txt', 'ui/vendor/NOTICE.txt', 'ui/vendor/THIRD_PARTY_NOTICES.txt']) assert(fs.existsSync(path.join(root, file)), file);
  const overlay = fs.readFileSync(path.join(root, 'ui/overlay.js'), 'utf8');
  assert.match(overlay, /inputSource: 'manual'/); assert.match(overlay, /transparent-window/);
  const html = fs.readFileSync(path.join(root, 'ui/overlay.html'), 'utf8');
  assert.match(html, /connect-src 'none'/);
});

test('Windows helper starts its mouse-only hook and stops when the parent closes stdin', { skip: process.platform !== 'win32', timeout: 10000 }, async () => {
  const exe = path.join(__dirname, '../helper/bin/MinxiMouseHook.exe');
  assert(fs.existsSync(exe), 'compile the Windows helper before running tests');
  const child = spawn(exe, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  const result = await new Promise((resolve, reject) => {
    let output = '', errors = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error('mouse helper timed out: ' + errors)); }, 7000);
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stderr.on('data', text => { errors += text; });
    child.stdout.on('data', text => { output += text; if (output.includes('READY\n') || output.includes('READY\r\n')) child.stdin.end(); });
    child.on('error', error => { clearTimeout(timer); reject(error); });
    child.on('exit', code => { clearTimeout(timer); resolve({ code, output, errors }); });
  });
  assert.match(result.output, /READY/); assert.equal(result.code, 0, result.errors);
});

test('helper registers only a low-level mouse hook and always forwards events', () => {
  const source = fs.readFileSync(path.join(__dirname, '../helper/MouseHook.cs'), 'utf8');
  assert.match(source, /WH_MOUSE_LL\s*=\s*14/);
  assert.doesNotMatch(source, /WH_KEYBOARD|SetWindowsHookEx\s*\(\s*13/);
  assert.match(source, /return CallNextHookEx\(hook, code, message, data\)/);
  assert.match(source, /BlockingCollection<string>\(1024\)/);
  assert.match(source, /PostThreadMessage\(thread, WM_QUIT/);
});
