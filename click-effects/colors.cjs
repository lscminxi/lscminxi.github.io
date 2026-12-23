'use strict';
// Use the same original theme color as the website; keep saved custom colors.
const DEFAULT_COLOR = '#4ca7ff';
const DEFAULT_MODE = 'relative-oklch';
function normalizeMode(mode) { return mode === 'relative-oklch' || mode === 'hue-only' ? mode : null; }
function normalizeColor(color) {
  return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : null;
}
module.exports = { DEFAULT_COLOR, DEFAULT_MODE, normalizeColor, normalizeMode };
