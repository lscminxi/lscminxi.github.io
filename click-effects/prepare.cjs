'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = __dirname;
const ui = path.join(root, 'ui');
fs.rmSync(ui, { recursive: true, force: true });
fs.mkdirSync(path.join(ui, 'vendor'), { recursive: true });
for (const name of ['overlay.html', 'overlay.js', 'overlay.css', 'settings.html', 'settings.js', 'settings.css']) fs.copyFileSync(path.join(root, 'src', name), path.join(ui, name));
const vendor = path.join(root, '..', 'blog', 'themes', 'minxi', 'source', 'vendor', 'ba-click-fx');
for (const name of ['LICENSE.txt', 'THIRD_PARTY_NOTICES.txt']) fs.copyFileSync(path.join(vendor, name), path.join(ui, 'vendor', name));
// Restore the upstream renderer for desktop only; fail closed if the vendored
// source changes so we do not accidentally ship a different animation.
const limited = fs.readFileSync(path.join(vendor, 'ba-click-fx.js'), 'utf8').replace(/\r\n/g, '\n');
const cap = `        // Site integration: cap GPU redraws around 60 Hz on high-refresh
        // displays; elapsed timestamps still drive the original animation.
        if (!this.destroyed && !this.paused && !this.renderingFrame && Number.isFinite(e)) {
            const interval = 1000 / 60;
            if (!Number.isFinite(this._siteNextFrame) || e - this._siteNextFrame > 100) this._siteNextFrame = e;
            if (e + 1 < this._siteNextFrame) {
                this.animationFrame = zc(this._onFrame);
                return;
            }
            this._siteNextFrame += interval;
        }
`;
if (limited.split(cap).length !== 2) throw new Error('ba-click-fx 的站点帧率补丁已变更，请核对桌面构建。');
const upstream = limited.replace(cap, '');
const hash = createHash('sha256').update(upstream).digest('hex');
if (hash !== '449b3f44b453b5e2f9699956af61bba4e56ade15b7616ce296a18649a32fdf3d') throw new Error('还原的 ba-click-fx 与上游 1.3.15 不一致。');
fs.writeFileSync(path.join(ui, 'vendor', 'ba-click-fx.js'), upstream);
fs.writeFileSync(path.join(ui, 'vendor', 'NOTICE.txt'), 'ba-click-fx v1.3.15 by CialloKing, MIT License.\nSource: https://github.com/CialloKing/ba-click-fx\nDesktop renderer matches the unmodified npm package. See LICENSE.txt and THIRD_PARTY_NOTICES.txt.\n');
console.log('已准备本地特效资源和许可证。');
