'use strict';
function parseHookLine(line) {
  const match = /^([DMU]) (-?\d{1,7}) (-?\d{1,7})$/.exec(line);
  if (!match) return null;
  return { type: { D: 'down', M: 'move', U: 'up' }[match[1]], x: Number(match[2]), y: Number(match[3]) };
}
function relativeEvent(event, point, bounds) {
  return { type: event.type, x: point.x - bounds.x, y: point.y - bounds.y };
}
module.exports = { parseHookLine, relativeEvent };
