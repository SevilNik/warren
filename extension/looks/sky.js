import { straight, star } from './shapes.js';

const tones = { bg: '#18205a', ink: '#ffffff', main: '#ffe09a', colors: ['#9cc4ff', '#ffb98a', '#9fe3b4', '#f5a9d0', '#ffe28a', '#c5b5ff'] };
export default {
  id: 'sky', name: 'Night sky', about: 'Tabs linked like constellations',
  inset: { left: 84, top: 112, right: 32, bottom: 100 },
  light: tones, dark: tones,
  edge: (a, b, c) => [
    ['path', { d: straight(a, b), stroke: c, 'stroke-width': 8, opacity: 0.16 }],
    ['path', { d: straight(a, b), stroke: c, 'stroke-width': 1.5 }],
    ['circle', { cx: a.x, cy: a.y, r: 4, fill: c }],
    ['circle', { cx: b.x, cy: b.y, r: 15, fill: c, opacity: 0.2 }],
    ['path', { d: star(b), fill: c }],
  ],
};
