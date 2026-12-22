'use strict';
const path = require('node:path');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
if (process.platform !== 'win32') { console.error('全局鼠标助手需要在 Windows 上编译。'); process.exit(1); }
const windows = process.env.WINDIR || 'C:\\Windows';
const compiler = path.join(windows, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
const output = path.join(__dirname, 'helper', 'bin', 'MinxiMouseHook.exe');
fs.mkdirSync(path.dirname(output), { recursive: true });
const result = spawnSync(compiler, ['/nologo', '/target:exe', '/optimize+', '/platform:x64', '/out:' + output, path.join(__dirname, 'helper', 'MouseHook.cs')], { stdio: 'inherit', windowsHide: true });
if (result.error) { console.error(result.error.message); process.exit(1); }
if (result.status !== 0) process.exit(result.status || 1);
console.log('已编译 Windows 鼠标助手。');
