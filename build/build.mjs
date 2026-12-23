// Turns OpenStreetMap exports into uk/: index.json plus one small file per course.
// Usage: node build.mjs OUT golf.geojsonseq... -- scenery.geojsonseq...
import fs from 'fs'; import path from 'path'; import readline from 'readline'; import { createRequire } from 'module';
const G = createRequire(import.meta.url)('../geo.js');
const [out, ...rest] = process.argv.slice(2), cut = rest.indexOf('--');
const golfFiles = rest.slice(0, cut), sceneFiles = rest.slice(cut + 1);
async function* rows(f) { for await (const l of readline.createInterface({ input: fs.createReadStream(f), crlfDelay: Infinity })) { const s = l.replace(/^\x1e/, '').trim(); if (s) yield JSON.parse(s); } }
// Area ids from osmium are way*2 or relation*2+1.
const oid = id => { const n = +String(id).slice(1); return id[0] === 'a' ? (n % 2 ? 'r' + (n - 1) / 2 : 'w' + n / 2) : id; };
const outers = g => g.type === 'Polygon' ? [g.coordinates[0]] : g.type === 'MultiPolygon' ? g.coordinates.map(p => p[0]) : [];

const pts = r => { let c = r.geometry.coordinates; const o = []; (function f(a) { typeof a[0] === 'number' ? o.push(a) : a.forEach(f); })(c); return o; };
const bb = p => p.reduce((b, q) => [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])], [999, 999, -999, -999]);
const area = o => o.reduce((s, r) => { const v = r.map(q => G.toXY(r[0], q)); return s + Math.abs(v.reduce((a, p, i) => { const n = v[(i + 1) % v.length]; return a + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2; }, 0);
const NOT = /\b(mini|crazy|foot ?golf|disc|adventure|putting|pitch (and|&) putt)\b.*|foot ?golf/i;

// 1. Read everything golf-related
let polys = [], nodes = [], clubs = [], places = [], holes = [], shapes = [];
for (const f of golfFiles) for await (const r of rows(f)) {
  const t = r.properties, id = oid(String(r.id)), pt = r.geometry.type === 'Point';
  if (t.abandoned === 'yes' || t.disused === 'yes') continue;
  if (t.leisure === 'golf_course') {
    if (NOT.test(t.name || '') || /^(mini|crazy|adventure|disc|foot)/.test(t.golf || '')) continue;
    if (pt) { if (t.name) nodes.push({ id, t, p: r.geometry.coordinates }); } else { const o = outers(r.geometry); if (o.length) polys.push({ id, t, o, holes: [] }); }
  } else if (t.place && pt) { if (t.name) places.push({ n: t.name, p: r.geometry.coordinates, w: t.place === 'city' ? .35 : t.place === 'town' ? .5 : 1 }); }
  else if (t.golf === 'hole') { if (r.geometry.type === 'LineString' && r.geometry.coordinates.length > 1) holes.push({ id, t, g: r.geometry.coordinates }); }
  else if (t.golf && t.golf !== 'clubhouse' && !pt) shapes.push(r);
  else if (t.name && (t.golf === 'clubhouse' || t.club === 'golf' || t.sport === 'golf') && /golf|links/i.test(t.name) && !/shop|academy|range|company|mathew|ladies|simulator|store|museum/i.test(t.name) && !NOT.test(t.name)) clubs.push({ n: t.name, p: G.centroid(pts(r)) || pts(r)[0] });
}
// 2. Work out each hole's number. "1/10" or "9;18" means one hole played twice round.
for (const h of holes) {
  const ref = (h.t.ref || '').trim(), m = ref.match(/^(.*?)\s*(\d{1,2})$/), nm = (h.t.name || '').trim();
  h.group = h.t['golf:course:name'] || h.t['course:name'] || (/[a-z]{3}/i.test(h.t['golf:course'] || '') ? h.t['golf:course'] : '') || '';
  if (/^\d+(\s*[;\/,&]\s*\d+)*$/.test(ref)) h.nums = ref.split(/\D+/).map(Number);
  else if (m && /^[a-z .'-]{3,}$/i.test(m[1])) { h.nums = [+m[2]]; h.group = h.group || m[1].trim(); }
  else { const q = !ref && nm.match(/^(?:hole\s*)?(\d{1,2})$/i); h.nums = q ? [+q[1]] : []; }
  h.nums = [...new Set(h.nums.filter(n => n >= 1 && n <= 36))]; h.m = h.g[h.g.length >> 1]; h.a = h.g[0]; h.z = h.g[h.g.length - 1];
}
holes = holes.filter(h => h.nums.length);
// 3. Same club drawn as several outlines becomes one
polys.forEach(c => { c.b = bb(c.o.flat()); c.at = [(c.b[0] + c.b[2]) / 2, (c.b[1] + c.b[3]) / 2]; });
{ const by = {}; const keep = [];
  for (const c of polys) { const k = c.t.name, m = k && (by[k] || []).find(d => d.o.some(r => r.some(q => c.o.some(s => s.some((u, i) => i % 3 === 0 && G.dist(q, u) < 250))))); if (m) m.o.push(...c.o); else { keep.push(c); if (k) (by[k] = by[k] || []).push(c); } }
  polys = keep; polys.forEach(c => { c.b = bb(c.o.flat()); c.at = [(c.b[0] + c.b[2]) / 2, (c.b[1] + c.b[3]) / 2]; c.area = area(c.o); }); }
// 4. Give each hole to the smallest outline around it; cluster the ones with no outline
const within = (p, c) => p[0] >= c.b[0] && p[0] <= c.b[2] && p[1] >= c.b[1] && p[1] <= c.b[3] && c.o.some(r => G.inside(p, r));
const sorted = polys.slice().sort((a, b) => a.area - b.area); let loose = [];
for (const h of holes) { const c = sorted.find(c => [h.a, h.m, h.z].filter(p => within(p, c)).length >= 2); if (c) c.holes.push(h); else loose.push(h); }
loose = loose.filter(h => { let best = null, d = 120; for (const c of polys) if (c.holes.length && Math.abs(c.at[1] - h.m[1]) < .03 && Math.abs(c.at[0] - h.m[0]) < .05) for (const k of c.holes) { const e = Math.min(G.dist(h.a, k.z), G.dist(h.z, k.a)); if (e < d) { d = e; best = c; } } if (best) best.holes.push(h); return !best; });
const clusters = [], seen = new Set();
for (const h of loose) { if (seen.has(h)) continue; const g = [h]; seen.add(h); for (let i = 0; i < g.length; i++) for (const k of loose) if (!seen.has(k) && Math.abs(k.m[1] - g[i].m[1]) < .012 && [k.a, k.m, k.z].some(p => [g[i].a, g[i].m, g[i].z].some(q => G.dist(p, q) < 220))) { seen.add(k); g.push(k); } if (g.length >= 3) clusters.push(g); }
const usedNode = new Set();
const nearest = (list, ps, max) => { let b = null, d = max; for (const n of list) if (Math.abs(n.p[1] - ps[0][1]) < .03) for (const p of ps) { const e = G.dist(n.p, p); if (e < d) { d = e; b = n; } } return b; };
const place = p => { let b = '', d = 1e9; for (const q of places) if (Math.abs(q.p[1] - p[1]) < .25) { const e = (G.dist(q.p, p) + 300) * q.w; if (e < d) { d = e; b = q.n; } } return b; };
let list = [];
for (const c of polys) {
  const inN = nodes.filter(n => within(n.p, c)); inN.forEach(n => usedNode.add(n));
  const club = nearest(clubs, c.holes.length ? c.holes.map(h => h.m).concat([c.at]) : [c.at], 700);
  const name = c.t.name || (inN[0] && inN[0].t.name) || (club && club.n); if (!name && c.holes.length < 6) continue;
  list.push({ id: c.id, name, at: c.at, t: c.t, holes: c.holes, club: club && club.n, area: c.area, b: c.b });
}
for (const g of clusters) {
  const ps = g.flatMap(h => [h.a, h.m, h.z]), n = nearest(nodes.filter(n => !usedNode.has(n)), ps, 1000), k = nearest(clubs, ps, 700), b = bb(ps); if (n) usedNode.add(n);
  const poly = !n && !k && polys.find(c => c.t.name && !c.holes.length && G.dist(c.at, g[0].m) < 900);
  list.push({ id: n ? n.id : 'h' + Math.min(...g.map(h => +h.id.slice(1))), name: n ? n.t.name : k ? k.n : poly ? poly.t.name : null, at: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], t: n ? n.t : {}, holes: g, club: k && k.n, b });
}
for (const n of nodes) if (!usedNode.has(n) && !list.some(c => G.dist(c.at, n.p) < 1500 && (G.plain(c.name || '') === G.plain(n.t.name)))) list.push({ id: n.id, name: n.t.name, at: n.p, t: n.t, holes: [], b: bb([G.offset(n.p, 45, 600), G.offset(n.p, 225, 600)]) });
// 5. Clubs with more than one course: split by the mapper's course names, else by following the walk from green to next tee
const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
function chains(hs) {
  const by = {}; hs.forEach(h => h.nums.forEach(n => (by[n] = by[n] || []).push(h)));
  const k = Math.min(4, Math.max(...Object.values(by).map(a => a.length))); if (k < 2) return [hs.map(h => [h, h.nums]).flatMap(([h, ns]) => ns.map(n => [n, h]))];
  const ch = Array.from({ length: k }, () => ({ last: null, n: 0, hs: [] }));
  for (const n of Object.keys(by).map(Number).sort((a, b) => a - b)) {
    const o = by[n].slice(0, k), slots = o.concat(Array(k - o.length).fill(null)); let best = null, bc = 1e12;
    for (const p of perms(slots)) { const c = p.reduce((s, h, i) => s + (h && ch[i].last ? G.dist(ch[i].last, h.a) + (n - ch[i].n - 1) * 150 : h ? (n > 1 ? 900 : 0) : 0), 0); if (c < bc) { bc = c; best = p; } }
    best.forEach((h, i) => { if (h) { ch[i].last = h.z; ch[i].n = n; ch[i].hs.push([n, h]); } });
  }
  return ch.map(c => c.hs).filter(c => c.length).sort((a, b) => b.length - a.length);
}
const out2 = [];
for (const c of list) {
  if (!c.holes.length) { out2.push({ ...c, set: [] }); continue; }
  const g = {}; c.holes.forEach(h => (g[h.group] = g[h.group] || []).push(h));
  const named = Object.keys(g).filter(k => k && g[k].length >= 6), parts = [];
  if (named.length > 1 || named.length === 1 && (g[''] || []).length >= 6) { const rest = []; for (const k in g) if (named.includes(k)) parts.push([k, g[k]]); else rest.push(...g[k]); if (rest.length >= 6) parts.push(['', rest]); } else parts.push(['', c.holes]);
  const sets = parts.flatMap(([k, hs]) => { const ch = chains(hs), big = ch.filter(x => x.length >= 6), use = big.length ? big : [ch[0]]; return use.map((x, i) => ({ label: k || (use.length > 1 ? 'layout ' + (i + 1) : ''), extra: k && use.length > 1 ? 'layout ' + (i + 1) : '', set: x, dup: ch.length > 1 })); });
  sets.sort((a, b) => b.set.length - a.set.length).forEach((s, i) => out2.push({ ...c, id: i ? c.id + '-' + (i + 1) : c.id, set: s.set, dup: s.dup, label: sets.length > 1 ? [s.label, s.extra].filter(Boolean).join(', ') : '', multi: sets.length > 1 }));
}
// 6. Attach greens, bunkers, water and woods by position
const grid = new Map(), CELL = .02, cell = v => Math.floor(v / CELL), key = (x, y) => x + ',' + y;
for (const c of out2) { c.items = []; if (c.set.length) c.b = bb(c.set.flatMap(([, h]) => h.g)); const m = .003; for (let x = cell(c.b[0] - m); x <= cell(c.b[2] + m); x++) for (let y = cell(c.b[1] - m); y <= cell(c.b[3] + m); y++) { const k = key(x, y); (grid.get(k) || grid.set(k, []).get(k)).push(c); } }
let eid = 0;
function give(r) {
  const t = r.properties, gs = t.waterway ? (r.geometry.type === 'LineString' ? [r.geometry.coordinates] : []) : outers(r.geometry);
  for (const g of gs) { const near = new Set(); for (const p of g) for (const c of grid.get(key(cell(p[0]), cell(p[1]))) || []) if (!near.has(c) && p[0] > c.b[0] - .003 && p[0] < c.b[2] + .003 && p[1] > c.b[1] - .002 && p[1] < c.b[3] + .002) near.add(c);
    if (near.size) { const e = { type: 'way', id: ++eid, tags: t, geometry: g.map(p => ({ lon: p[0], lat: p[1] })) }; near.forEach(c => c.items.push(e)); } }
}
shapes.forEach(give); for (const f of sceneFiles) for await (const r of rows(f)) give(r);
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'c'), { recursive: true });
// Drop points that move an outline by under ~0.7 m: a third of the size, no visible change.
function slim(g, tol = .7) {
  if (g.length < 5) return g; const keep = new Set([0, g.length - 1]), st = [[0, g.length - 1]];
  if (g[0][0] === g.at(-1)[0] && g[0][1] === g.at(-1)[1]) { const m = g.length >> 1; keep.add(m); st.splice(0, 1, [0, m], [m, g.length - 1]); }
  while (st.length) { const [a, b] = st.pop(); let d = tol, k = 0; for (let i = a + 1; i < b; i++) { const o = G.along([g[a], g[b]], g[i]).off; if (o > d) { d = o; k = i; } } if (k) { keep.add(k); st.push([a, k], [k, b]); } }
  return g.filter((_, i) => keep.has(i));
}
const index = [], stat = { courses: 0, holes18: 0, holes9: 0, some: 0, none: 0, noneButGreens: 0, parAndSi: 0, multi: 0, unsure: 0 };
for (const c of out2) {
  const els = c.items.concat(c.set.map(([n, h]) => ({ type: 'way', id: ++eid, tags: { ...h.t, ref: String(n) }, geometry: h.g.map(p => ({ lon: p[0], lat: p[1] })) })));
  const o = G.parseOSM({ elements: els }), n = o.holes.length, pl = place(c.at);
  o.holes.forEach(h => { h.dup = !!c.dup; if (h.green.poly) h.green.poly = slim(h.green.poly, .15); }); o.feats.forEach(f => { f.g = slim(f.g); });
  const base = c.name || `Golf course near ${pl}`, name = c.label ? `${base}, ${c.label}` : base;
  const extra = [c.club, c.t.operator, c.t.alt_name, c.t.old_name, c.t.short_name].filter(x => x && !G.plain(name).includes(G.plain(x))).filter((x, i, a) => a.indexOf(x) === i);
  index.push([c.id, name, ...c.at.map(v => +v.toFixed(5)), n, pl, extra.join('; ')]);
  stat.courses++; stat[n >= 18 ? 'holes18' : n >= 9 ? 'holes9' : n ? 'some' : 'none']++; if (!n && o.feats.filter(f => f.k === 'green').length >= 9) stat.noneButGreens++; if (n >= 9 && o.holes.every(h => h.par && h.si)) stat.parAndSi++; if (c.multi) stat.multi++; if (c.dup) stat.unsure++;
  fs.writeFileSync(path.join(out, 'c', c.id + '.json'), JSON.stringify(o));
}
index.sort((a, b) => a[1].localeCompare(b[1]));
fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify(index)); fs.writeFileSync(path.join(out, 'stats.json'), JSON.stringify({ ...stat, built: new Date().toISOString().slice(0, 10) }, null, 1));
console.log(stat);
