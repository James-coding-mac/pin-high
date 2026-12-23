// A made-up 18-hole course as osmium-style GeoJSON lines, for testing only.
import fs from 'fs'; import { createRequire } from 'module'; const G = createRequire(import.meta.url)('../geo.js');
const L = [], O = [-1.65, 54.73]; let id = 1;
const poly = (c, a, b, brg, tags) => { const g = Array.from({ length: 20 }, (_, i) => { const t = i / 20 * 2 * Math.PI, x = Math.cos(t) * a, y = Math.sin(t) * b * (1 + .15 * Math.sin(3 * t)); return G.offset(G.offset(c, brg + 90, x), brg, y); }); g.push(g[0]); L.push({ type: 'Feature', id: 'a' + 2 * ++id, properties: tags, geometry: { type: 'MultiPolygon', coordinates: [[g]] } }); };
const len = [333,132,449,386,218,549,386,332,200,190,434,510,407,321,157,482,386,349], par = [4,3,4,4,3,5,4,4,3,3,4,5,4,4,3,5,4,4], si = [15,17,1,3,11,7,9,13,5,8,2,16,6,14,10,18,4,12];
for (let i = 0; i < 18; i++) {
  const m = len[i] / G.YD, b = i % 2 ? 195 : 15, col = G.offset(O, 105, (i - 9) * 75), tee = G.offset(col, b, -m / 2), bend = G.offset(G.offset(tee, b, m * .55), b + 90, par[i] > 3 ? 14 : 0), gr = G.offset(tee, b, m);
  L.push({ type: 'Feature', id: 'w' + ++id, properties: { golf: 'hole', ref: String(i + 1), par: String(par[i]), handicap: String(si[i]) }, geometry: { type: 'LineString', coordinates: [tee, bend, gr] } });
  poly(gr, 12, 15, b, { golf: 'green' }); poly(tee, 5, 8, b, { golf: 'tee' }); if (par[i] > 3) poly(G.offset(bend, b, 10), 17, m * .36, b, { golf: 'fairway' });
  poly(G.offset(G.offset(gr, b, -20), b + 90, 13), 5, 7, b, { golf: 'bunker' }); poly(G.offset(bend, b + 90, -24), 6, 10, b, { golf: 'bunker' }); poly(G.offset(bend, b + 90, 38), 9, 60, b, { natural: 'wood' });
}
poly(O, 800, 420, 15, { leisure: 'golf_course', name: 'Brancepeth Castle Golf Club' }); poly(G.offset(O, 0, 9000), 300, 300, 0, { leisure: 'golf_course', name: 'St. Outline Golf Links' });
L.push({ type: 'Feature', id: 'w9', properties: { waterway: 'stream' }, geometry: { type: 'LineString', coordinates: [G.offset(O, 285, 900), G.offset(O, 15, 40), G.offset(O, 105, 900)] } });
fs.writeFileSync(process.argv[2], L.map(x => '\x1e' + JSON.stringify(x)).join('\n'));
