import { metro } from './shapes.js';

const ink = '#14171a';
const tones = { bg: '#ffffff', ink, main: ink, colors: ['#e4570c', '#0a4fb5', '#5cb531', '#7d2fa8', '#d6a800', '#c2185b'] };
const station = (p) => ['circle', { cx: p.x, cy: p.y, r: 8, fill: '#ffffff', stroke: ink, 'stroke-width': 4 }];
export default {
  id: 'metro', name: 'Metro map', about: 'A bold line color for every branch',
  inset: { left: 312, top: 124, right: 40, bottom: 40 },
  light: tones, dark: tones,
  edge: (a, b, c) => [['path', { d: metro(a, b), stroke: c, 'stroke-width': 9, 'stroke-linejoin': 'round' }], station(a), station(b)],
};
