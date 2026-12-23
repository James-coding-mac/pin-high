import test from 'node:test'; import A from 'node:assert/strict'; import { createRequire } from 'module'; const G = createRequire(import.meta.url)('../geo.js');
const near = (a, b, t) => A.ok(Math.abs(a - b) <= t, `${a} vs ${b}`), O = [-1.65, 54.73];
const ring = (c, r) => { const g = Array.from({ length: 36 }, (_, i) => G.offset(c, i * 10, r)); g.push(g[0]); return g; };
test('distance and offset agree', () => { near(G.dist(O, G.offset(O, 37, 400)), 400, .5); near(G.bearing(O, G.offset(O, 37, 400)), 37, .1); });
test('front middle back', () => { const c = G.offset(O, 10, 150), d = G.fmb(O, { c, poly: ring(c, 12) }); near(d.f, 138, .3); near(d.m, 150, .2); near(d.b, 162, .3); A.equal(G.fmb(c, { c, poly: ring(c, 12) }).f, 0); });
test('hazards: side, reach, carry, and gone once passed', () => { const line = [O, G.offset(O, 0, 400)], b = G.offset(G.offset(O, 0, 200), 90, 20), f = [{ k: 'bunker', g: ring(b, 6) }], h = { line }; const z = G.hazards(O, h, f)[0]; A.equal(z.side, 'Right'); near(z.to, 195, 1.5); near(z.carry, 207, 1.5); A.equal(G.hazards(G.offset(O, 0, 260), h, f).length, 0); });
test('plays like', () => { const p = G.playsLike(150, 5, { mph: 10, from: 0 }, 0, null); near(p.total, 170, .01); near(G.playsLike(150, 0, { mph: 10, from: 180 }, 0, null).total, 142.5, .01); });
test('shots received', () => { A.equal(G.shotsOn(20, 2), 2); A.equal(G.shotsOn(20, 3), 1); A.equal(G.shotsOn(5, 6), 0); A.equal(G.shotsOn(-2, 18), -1); A.equal(G.shotsOn(-2, 17), -1); A.equal(G.shotsOn(-2, 16), 0); let s = 0; for (let i = 1; i <= 18; i++) s += G.shotsOn(23, i); A.equal(s, 23); });
test('stableford', () => { A.equal(G.stableford(4, 4, 1), 3); A.equal(G.stableford(9, 4, 0), 0); });
test('WHS index table', () => { A.equal(G.whsIndex([10, 11]), null); A.equal(G.whsIndex([20, 21, 22]), 18); A.equal(G.whsIndex([20, 18, 22, 25, 19, 30]), 17.5); A.equal(G.whsIndex(Array.from({ length: 20 }, (_, i) => i + 1)), 4.5); });
test('differential caps at net double bogey', () => { const h = Array.from({ length: 18 }, (_, i) => ({ par: 4, si: i + 1 })), g = h.map(() => 5); near(G.differential(h, g, 72, 113, 18), 18, .01); g[0] = 12; near(G.differential(h, g, 72, 113, 18), 20, .01); });
test('match and skins', () => { A.deepEqual(G.match([3,3,3,3,4], [4,4,4,4,4].slice()), { up: 3, left: 2, done: true }); A.deepEqual(G.skins([[4,3,4], [4,4,3]]), { won: [2, 1], carry: 0 }); });
test('multipolygon pieces join', () => { const r = ring(O, 50); A.equal(G.rings([r.slice(0, 20), r.slice(19).reverse()])[0].length, 37); });
test('course search', () => { const L = [['w1', 'Royal St George’s Golf Club', 0, 0, 18], ['w2', 'Hatfield London', 0, 0, 0]]; A.equal(G.findCourses(L, 'royal st georges golf club')[0][0], 'w1'); A.equal(G.findCourses(L, 'golf').length, 0); });
test('WHS history: short rounds wait for an index, nines and part rounds get filled in', () => {
  const H = Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })), full = g => ({ holes: H, gross: H.map(() => g), rating: 72, slope: 113, par18: 72 }), part = (f, g) => ({ ...full(g), gross: H.map(h => f(h.n) ? g : null) });
  const w = G.whs([part(n => n < 10, 5), full(5), full(5), full(5), part(n => n < 10, 5), part(n => n < 13, 5), part(n => n < 6, 5)]).rounds;
  A.equal(w[0].diff, null); A.equal(w[3].after, 16); A.equal(w[4].diff, 18.5); near(w[5].diff, 12 + 6 / 9 * (.52 * w[5].before + 1.197), .06); A.equal(w[6].diff, null);
});
