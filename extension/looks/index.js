// To add a look: copy one of these files and its .css, then list it here
// and link its .css in map/map.html.
import quiet from './quiet.js';
import paper from './paper.js';
import sky from './sky.js';
import metro from './metro.js';

export const LOOKS = [quiet, paper, sky, metro];
export const getLook = (id) => LOOKS.find((l) => l.id === id) ?? quiet;
