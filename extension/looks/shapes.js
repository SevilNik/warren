// Line shapes shared by the looks. Each returns [tag, attributes] pairs.
// p1 and p2 are screen points; p.dx/p.dy say which way the line leaves or arrives.
const r = (n) => Math.round(n * 10) / 10;
export const pt = (p) => `${r(p.x)} ${r(p.y)}`;

export function curve(a, b) {
  const reach = Math.max(30, (a.dx ? Math.abs(b.x - a.x) : Math.abs(b.y - a.y)) / 2);
  return `M${pt(a)} C${r(a.x + a.dx * reach)} ${r(a.y + a.dy * reach)} ${r(b.x - b.dx * reach)} ${r(b.y - b.dy * reach)} ${pt(b)}`;
}
export const straight = (a, b) => `M${pt(a)} L${pt(b)}`;

/** Straight runs joined by 45 degree corners, like a metro map. */
export function metro(a, b) {
  if (!a.dx) {
    const my = (a.y + b.y) / 2; const w = b.x - a.x; const c = Math.min(Math.abs(w) / 2, Math.abs(b.y - a.y) / 4, 16) ; const sx = Math.sign(w) * c; const sy = Math.sign(b.y - a.y) * c;
    return `M${pt(a)} V${r(my - sy)} L${r(a.x + sx)} ${r(my)} H${r(b.x - sx)} L${r(b.x)} ${r(my + sy)} V${r(b.y)}`;
  }
  const mx = (a.x + b.x) / 2; const hgt = b.y - a.y; const c = Math.min(Math.abs(hgt) / 2, Math.abs(b.x - a.x) / 4, 24); const sy = Math.sign(hgt) * c; const sx = Math.sign(b.x - a.x) * c;
  return `M${pt(a)} H${r(mx - sx)} L${r(mx)} ${r(a.y + sy)} V${r(b.y - sy)} L${r(mx + sx)} ${r(b.y)} H${r(b.x)}`;
}
const turn = (p, x, y) => ({ x: p.x + x * p.dx - y * p.dy, y: p.y + x * p.dy + y * p.dx });
export const arrowOpen = (p, n = 7) => `M${pt(turn(p, -n, -n * 0.7))} L${pt(p)} L${pt(turn(p, -n, n * 0.7))}`;
export const arrowSolid = (p, n = 11) => `M${pt(turn(p, -n, -n * 0.62))} L${pt(p)} L${pt(turn(p, -n, n * 0.62))} Z`;
export function star(p, n = 10) {
  const q = n * 0.18; const { x, y } = p;
  return `M${r(x)} ${r(y - n)} Q${r(x + q)} ${r(y - q)} ${r(x + n)} ${r(y)} Q${r(x + q)} ${r(y + q)} ${r(x)} ${r(y + n)} Q${r(x - q)} ${r(y + q)} ${r(x - n)} ${r(y)} Q${r(x - q)} ${r(y - q)} ${r(x)} ${r(y - n)}Z`;
}
