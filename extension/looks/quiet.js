import { curve, arrowOpen } from './shapes.js';

export default {
  id: 'quiet', name: 'Quiet and minimal', about: 'Matches your light or dark mode',
  inset: { left: 64, top: 104, right: 24, bottom: 84 },
  light: { bg: '#ebedef', ink: '#1b1e22', main: '#6b727b', colors: ['#2f6fc4', '#b8621b', '#2f8045', '#b1457f', '#8a7100', '#6a55c2'] },
  dark: { bg: '#25282d', ink: '#f2f4f6', main: '#b2b8c0', colors: ['#7fb2f0', '#f0a56b', '#8ccf9a', '#e79ac0', '#e3cf74', '#b3a4f2'] },
  edge: (a, b, c) => [['path', { d: `${curve(a, b)} ${arrowOpen(b)}`, stroke: c, 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }]],
};
