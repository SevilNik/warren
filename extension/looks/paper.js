import { curve, arrowSolid } from './shapes.js';

const paper = '#fbf8ea';
const tones = { bg: paper, ink: '#1d3a56', main: '#1d3a56', colors: ['#a3246f', '#1f6a8c', '#a4500f', '#2f7044', '#6a3d9a', '#8a6a00'] };
export default {
  id: 'paper', name: 'Paper map', about: 'Dashed routes on a sea chart',
  inset: { left: 84, top: 112, right: 40, bottom: 84 },
  light: tones, dark: tones,
  edge: (a, b, c) => [
    ['path', { d: curve(a, b), stroke: c, 'stroke-width': 2.5, 'stroke-dasharray': '9 6' }],
    ['circle', { cx: a.x, cy: a.y, r: 5, fill: paper, stroke: c, 'stroke-width': 2.5 }],
    ['path', { d: arrowSolid(b), fill: c }],
  ],
};
