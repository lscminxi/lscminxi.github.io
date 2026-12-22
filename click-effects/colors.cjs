'use strict';
// Bright cyan-blue; invalid or absent preferences always use this default.
const DEFAULT_COLOR = '#5cecff';
function normalizeColor(color) {
  return typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : null;
}
module.exports = { DEFAULT_COLOR, normalizeColor };
