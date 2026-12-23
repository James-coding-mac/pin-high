// Turns OpenStreetMap exports into golf/uk/: index.json plus one small file per course.
// Usage: node build.mjs OUT golf.geojsonseq... -- scenery.geojsonseq...
import fs from 'fs'; import path from 'path'; import readline from 'readline'; import { createRequire } from 'module';
const G = createRequire(import.meta.url)('../geo.js');
const [out, ...rest] = process.argv.slice(2), cut = rest.indexOf('--');
const golfFiles = rest.slice(0, cut), sceneFiles = rest.slice(cut + 1);
async function* rows(f) { for await (const l of readline.createInterface({ input: fs.createReadStream(f), crlfDelay: Infinity })) { const s = l.replace(/^\x1e/, '').trim(); if (s) yield JSON.parse(s); } }
// Area ids from osmium are way*2 or relation*2+1.
const oid = id => { const n = +String(id).slice(1); return id[0] === 'a' ? (n % 2 ? 'r' + (n - 1) / 2 : 'w' + n / 2) : id; };
const outers = g => g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map(p => p[0]) : [];
const courses = new Map(), items = [], LINE = t => t.golf === 'hole' || t.waterway;
const CELL = .02, grid = new Map(), key = (x, y) => x + ',' + y, cell = v => Math.floor(v / CELL);
for (const f of golfFiles) for await (const r of rows(f)) {
  const t = r.properties, id = oid(String(r.id));
  if (t.leisure === 'golf_course' && t.name && !/mini|crazy|foot ?golf|disc golf|adventure golf|putting/i.test(t.name + ' ' + (t.golf || ''))) { const o = outers(r.geometry); if (o.length) courses.set(id, { id, name: t.name, o, items: [], n: t }); }
  else if (t.golf) items.push(r);
}
for (const c of courses.values()) {
  const p = c.o.flat(); c.b = [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))];
  const m = .003; for (let x = cell(c.b[0] - m); x <= cell(c.b[2] + m); x++) for (let y = cell(c.b[1] - m); y <= cell(c.b[3] + m); y++) { const k = key(x, y); (grid.get(k) || grid.set(k, []).get(k)).push(c); }
}
function give(r) {
  const t = r.properties, gs = LINE(t) ? (r.geometry.type === 'LineString' ? [r.geometry.coordinates] : []) : outers(r.geometry);
  for (const g of gs) {
    const near = new Set();
    for (const p of g) for (const c of grid.get(key(cell(p[0]), cell(p[1]))) || []) if (!near.has(c) && p[0] > c.b[0] - .003 && p[0] < c.b[2] + .003 && p[1] > c.b[1] - .002 && p[1] < c.b[3] + .002) near.add(c);
    if (near.size) { const e = { type: 'way', id: items.length + Math.random(), tags: t, geometry: g.map(p => ({ lon: p[0], lat: p[1] })) }; near.forEach(c => c.items.push(e)); }
  }
}
items.forEach(give);
for (const f of sceneFiles) for await (const r of rows(f)) give(r);
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'c'), { recursive: true });
// Drop points that move an outline by under ~0.7 m: a third of the size, no visible change.
function slim(g, tol = .7) {
  if (g.length < 5) return g; const keep = new Set([0, g.length - 1]), st = [[0, g.length - 1]];
  if (g[0][0] === g.at(-1)[0] && g[0][1] === g.at(-1)[1]) { const m = g.length >> 1; keep.add(m); st.splice(0, 1, [0, m], [m, g.length - 1]); }
  while (st.length) { const [a, b] = st.pop(); let d = tol, k = 0; for (let i = a + 1; i < b; i++) { const o = G.along([g[a], g[b]], g[i]).off; if (o > d) { d = o; k = i; } } if (k) { keep.add(k); st.push([a, k], [k, b]); } }
  return g.filter((_, i) => keep.has(i));
}
const index = [], stat = { courses: 0, holes18: 0, holes9: 0, some: 0, none: 0, parAndSi: 0 };
for (const c of courses.values()) {
  const els = c.items.concat(c.o.map((g, i) => ({ type: 'way', id: 'o' + i, tags: { leisure: 'golf_course', name: c.name }, geometry: g.map(p => ({ lon: p[0], lat: p[1] })) })));
  const o = G.parseOSM({ elements: els }, { name: c.name }), at = [(c.b[0] + c.b[2]) / 2, (c.b[1] + c.b[3]) / 2].map(v => +v.toFixed(5));
  o.holes.forEach(h => { if (h.green.poly) h.green.poly = slim(h.green.poly, .15); }); o.feats.forEach(f => { f.g = slim(f.g); });
  const n = o.holes.length; index.push([c.id, c.name, ...at, n]);
  stat.courses++; stat[n >= 18 ? 'holes18' : n >= 9 ? 'holes9' : n ? 'some' : 'none']++; if (n >= 9 && o.holes.every(h => h.par && h.si)) stat.parAndSi++;
  fs.writeFileSync(path.join(out, 'c', c.id + '.json'), JSON.stringify(o));
}
index.sort((a, b) => a[1].localeCompare(b[1]));
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index)); fs.writeFileSync(path.join(out, 'stats.json'), JSON.stringify({ ...stat, built: new Date().toISOString().slice(0, 10) }, null, 1));
console.log(stat);
