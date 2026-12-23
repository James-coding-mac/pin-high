/* Pin High: pure golf maths and map-data parsing. No DOM, so it can be unit-tested in Node.
   Points are [lon, lat]. Distances are metres unless a name says otherwise. */
(function (root) {
  const R = 6371008.8, rad = Math.PI / 180, YD = 1.0936133;

  function dist(a, b) {
    const p = (b[1] - a[1]) * rad, l = (b[0] - a[0]) * rad;
    const h = Math.sin(p / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(l / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  // Flat local x/y in metres around an origin: accurate to centimetres at golf-hole scale.
  const toXY = (o, p) => [(p[0] - o[0]) * rad * R * Math.cos(o[1] * rad), (p[1] - o[1]) * rad * R];
  const fromXY = (o, v) => [o[0] + v[0] / (rad * R * Math.cos(o[1] * rad)), o[1] + v[1] / (rad * R)];
  function bearing(a, b) { const v = toXY(a, b); return (Math.atan2(v[0], v[1]) / rad + 360) % 360; }
  function offset(a, brg, d) { return fromXY(a, [Math.sin(brg * rad) * d, Math.cos(brg * rad) * d]); }

  function centroid(poly) {
    const o = poly[0]; let A = 0, x = 0, y = 0;
    const v = poly.map(p => toXY(o, p));
    for (let i = 0; i < v.length; i++) {
      const [x0, y0] = v[i], [x1, y1] = v[(i + 1) % v.length], c = x0 * y1 - x1 * y0;
      A += c; x += (x0 + x1) * c; y += (y0 + y1) * c;
    }
    if (Math.abs(A) < 1e-6) return o;
    return fromXY(o, [x / (3 * A), y / (3 * A)]);
  }
  function inside(p, poly) {
    let r = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) r = !r;
    }
    return r;
  }
  // Nearest point on a polyline: distance off it, distance along it, and which side (+ = right of play).
  function along(line, p) {
    let best = { off: Infinity, at: 0, side: 0 }, run = 0;
    for (let i = 0; i < line.length - 1; i++) {
      const b = toXY(line[i], line[i + 1]), q = toXY(line[i], p), L = Math.hypot(b[0], b[1]);
      if (!L) continue;
      const t = Math.max(0, Math.min(1, (q[0] * b[0] + q[1] * b[1]) / (L * L)));
      const off = Math.hypot(q[0] - b[0] * t, q[1] - b[1] * t);
      if (off < best.off) best = { off, at: run + t * L, side: q[0] * b[1] - q[1] * b[0] > 0 ? 1 : -1 };
      run += L;
    }
    return best;
  }
  const lineLength = l => l.slice(1).reduce((s, p, i) => s + dist(l[i], p), 0);
  function pointAt(line, d) {
    for (let i = 0; i < line.length - 1; i++) {
      const L = dist(line[i], line[i + 1]);
      if (d <= L) return offset(line[i], bearing(line[i], line[i + 1]), d);
      d -= L;
    }
    return line[line.length - 1];
  }
  function densify(pts, step) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const n = Math.max(1, Math.ceil(dist(pts[i], pts[i + 1]) / step));
      for (let k = 0; k < n; k++) out.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k / n, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k / n]);
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  // Front / middle / back along YOUR line to the green, so they change with your angle of approach.
  function fmb(from, green) {
    const c = green.c, mid = dist(from, c);
    if (!green.poly) return { f: Math.max(0, mid - 12), m: mid, b: mid + 12, est: true };
    const v = toXY(from, c), L = Math.hypot(v[0], v[1]) || 1, u = [v[0] / L, v[1] / L], hits = [];
    const q = green.poly.map(p => toXY(from, p));
    for (let i = 0; i < q.length; i++) {
      const a = q[i], b = q[(i + 1) % q.length], d = [b[0] - a[0], b[1] - a[1]];
      const den = u[0] * d[1] - u[1] * d[0];
      if (Math.abs(den) < 1e-9) continue;
      const t = (a[0] * d[1] - a[1] * d[0]) / den, s = (a[0] * u[1] - a[1] * u[0]) / den;
      if (s >= 0 && s <= 1 && t >= 0) hits.push(t);
    }
    if (!hits.length) return { f: Math.max(0, mid - 12), m: mid, b: mid + 12, est: true };
    return { f: inside(from, green.poly) ? 0 : Math.min(...hits), m: mid, b: Math.max(...hits) };
  }

  // Bunkers and water that matter on this hole, still ahead of the player.
  function hazards(from, hole, feats) {
    if (!hole.line) return [];
    const me = along(hole.line, from).at, total = lineLength(hole.line), out = [];
    for (const f of feats) {
      if (f.k !== 'bunker' && f.k !== 'water' && f.k !== 'stream') continue;
      const all = densify(f.g, 4).map(p => ({ p, a: along(hole.line, p) })).filter(o => o.a.at > me + 5);
      // A bunker counts whole once any of it is in range; long water only where it crosses the hole.
      const close = all.filter(o => o.a.off < 34), near = f.k === 'bunker' ? all : close;
      if (!close.length) continue;
      const ds = near.map(o => dist(from, o.p)), offs = near.map(o => o.a.off * o.a.side);
      const l = Math.min(...offs), r = Math.max(...offs), at = near.reduce((s, o) => s + o.a.at, 0) / near.length;
      out.push({
        k: f.k, to: Math.min(...ds), carry: Math.max(...ds),
        side: l < -3 && r > 3 ? 'Centre' : r > -l ? 'Right' : 'Left', green: total - at < 35
      });
    }
    return out.sort((a, b) => a.to - b.to);
  }

  /* "Plays like" distance. Rules of thumb, not a ball-flight model:
     slope 1:1, headwind +1% per mph, tailwind -0.5% per mph, 0.1% per degF away from 70F. */
  function playsLike(m, dElev, wind, brg, tempC) {
    const slope = dElev || 0; let w = 0, t = 0;
    if (wind) { const h = wind.mph * Math.cos((wind.from - brg) * rad); w = m * h * (h > 0 ? 0.01 : 0.005); }
    if (tempC != null) t = m * (70 - (tempC * 9 / 5 + 32)) * 0.001;
    return { total: Math.max(0, m + slope + w + t), slope, wind: w, temp: t };
  }

  // Join the open pieces of an OSM multipolygon into closed rings.
  function rings(parts) {
    const eq = (a, b) => a[0] === b[0] && a[1] === b[1], out = [], pool = parts.map(p => p.slice());
    while (pool.length) {
      let r = pool.shift(), grew = true;
      while (!eq(r[0], r[r.length - 1]) && grew) {
        grew = false;
        for (let i = 0; i < pool.length; i++) {
          const q = pool[i], e = r[r.length - 1];
          if (eq(q[0], e)) r = r.concat(q.slice(1)); else if (eq(q[q.length - 1], e)) r = r.concat(q.slice().reverse().slice(1)); else continue;
          pool.splice(i, 1); grew = true; break;
        }
      }
      if (r.length > 3 && eq(r[0], r[r.length - 1])) out.push(r);
    }
    return out;
  }
  const r6 = p => [+p[0].toFixed(6), +p[1].toFixed(6)];
  function kind(t) {
    const g = t.golf;
    if (g === 'hole') return 'hole';
    if (g === 'green' || g === 'fairway' || g === 'bunker' || g === 'tee') return g;
    if (g === 'water_hazard' || g === 'lateral_water_hazard' || t.natural === 'water') return 'water';
    if (t.natural === 'wood' || t.landuse === 'forest') return 'wood';
    if (t.waterway && /^(stream|river|ditch|drain|canal)$/.test(t.waterway) && !t.tunnel) return 'stream';
    if (t.leisure === 'golf_course') return 'course';
    return null;
  }

  /* Turn an Overpass ("out geom") or OSM API reply into {holes, feats, bounds}.
     opts.name picks the right course outline when several clubs share the box. */
  function parseOSM(json, opts = {}) {
    const nodes = {}, ways = {}, feats = [], lines = [], courses = [];
    for (const e of json.elements) if (e.type === 'node' && e.lon != null) nodes[e.id] = [e.lon, e.lat];
    const geom = w => w.geometry ? w.geometry.filter(Boolean).map(p => [p.lon, p.lat]) : (w.nodes || []).map(n => nodes[n]).filter(Boolean);
    for (const e of json.elements) if (e.type === 'way') ways[e.id] = geom(e);
    for (const e of json.elements) {
      const t = e.tags || {}, k = kind(t); if (!k) continue;
      let gs = [];
      if (e.type === 'way') gs = [ways[e.id]];
      else if (e.type === 'relation') gs = rings((e.members || []).filter(m => m.type === 'way' && m.role !== 'inner').map(m => m.geometry ? geom(m) : ways[m.ref]).filter(g => g && g.length > 1));
      for (const g of gs) {
        if (!g || g.length < 2) continue;
        if (k === 'hole') lines.push({ t, g: g.map(r6) });
        else if (k === 'course') courses.push({ t, g });
        else if (k === 'stream' || g.length > 3) feats.push({ k, g: g.map(r6) });
      }
    }
    // Keep only what belongs to the chosen course.
    let own = courses.filter(c => opts.name && c.t.name === opts.name);
    if (!own.length && opts.at) own = courses.filter(c => inside(opts.at, c.g));
    const isIn = p => !own.length || own.some(c => inside(p, c.g));
    let hl = lines.filter(h => isIn(h.g[0]) || isIn(h.g[h.g.length - 1]));
    if (!hl.length && !own.length) hl = lines;
    const greens = feats.filter(f => f.k === 'green').map(f => ({ poly: f.g, c: r6(centroid(f.g)) }));
    const greenFor = p => {
      let best = null, bd = 45;
      for (const g of greens) { const d = inside(p, g.poly) ? 0 : Math.min(dist(p, g.c), ...g.poly.map(q => dist(p, q))); if (d < bd) { bd = d; best = g; } }
      return best;
    };
    const byRef = {};
    for (const h of hl) { const n = parseInt(h.t.ref, 10); if (n >= 1 && n <= 36) (byRef[n] = byRef[n] || []).push(h); }
    const holes = []; let last = null;
    for (const n of Object.keys(byRef).map(Number).sort((a, b) => a - b)) {
      // Two holes with one number (27-hole clubs): take the one that starts nearest the last green.
      const opt = byRef[n].slice().sort((a, b) => last ? dist(last, a.g[0]) - dist(last, b.g[0]) : 0);
      const h = opt[0]; let line = h.g, g = greenFor(line[line.length - 1]);
      if (!g) { const g0 = greenFor(line[0]); if (g0 && dist(line[0], line[line.length - 1]) > 80) { g = g0; line = line.slice().reverse(); } }
      const green = g || { c: line[line.length - 1] };
      last = green.c;
      const par = parseInt(h.t.par, 10), si = parseInt(h.t.handicap, 10);
      holes.push({ n, line, green, par: par >= 3 && par <= 6 ? par : null, si: si >= 1 && si <= 18 ? si : null, dup: opt.length > 1 });
    }
    // Drop scenery nowhere near a hole to keep the saved course small.
    const near = holes.length ? feats.filter(f => holes.some(h => f.g.some(p => h.line.some(q => dist(p, q) < 260)))) : feats;
    return { holes, feats: near, count: holes.length };
  }

  // ---------- scoring ----------
  const courseHcp = (hi, slope, rating, par) => hi * (slope || 113) / 113 + ((rating || par) - par);
  function shotsOn(ch, si) { // strokes received on a hole; plus handicaps give shots back from SI 18
    if (ch >= 0) return Math.floor(ch / 18) + (si <= ch % 18 ? 1 : 0);
    return 19 - si <= -ch ? -1 : 0;
  }
  const stableford = (gross, par, given) => gross ? Math.max(0, 2 + par + given - gross) : 0;

  // WHS table: how many of the last 20 differentials count, and the small-sample adjustment.
  function whsIndex(diffs) {
    const d = diffs.slice(0, 20), n = d.length; if (n < 3) return null;
    const [use, adj] = n === 3 ? [1, -2] : n === 4 ? [1, -1] : n === 5 ? [1, 0] : n === 6 ? [2, -1] : n < 9 ? [2, 0] : n < 12 ? [3, 0] : n < 15 ? [4, 0] : n < 17 ? [5, 0] : n < 19 ? [6, 0] : n === 19 ? [7, 0] : [8, 0];
    const s = d.slice().sort((a, b) => a - b).slice(0, use);
    return Math.min(54, Math.round((s.reduce((a, b) => a + b, 0) / use + adj) * 10) / 10);
  }
  /* 18-hole differential with each hole capped: net double bogey, or par+5 before you have an index. */
  function differential(holes, gross, rating, slope, ch) {
    if (holes.length !== 18 || !rating || !slope || gross.some(g => !g)) return null;
    const adj = holes.reduce((s, h, i) => s + Math.min(gross[i], ch == null ? h.par + 5 : h.par + 2 + shotsOn(Math.round(ch), h.si)), 0);
    return Math.round((113 / slope) * (adj - rating) * 10) / 10;
  }
  /* Handicap history, oldest round first. r = {holes:[{n,par,si}], gross:[number|null], rating, slope, par18}.
     Follows WHS 2024: 18 holes, a full nine, or 10-17 holes count; the holes not played are filled with an
     expected score (about 0.52 x index + 1.2 per nine). Anything shorter is for stats only. */
  function whs(rounds) {
    const diffs = [], out = [];
    for (const r of rounds) {
      const before = whsIndex(diffs.slice(-20).reverse()), pl = r.holes.map((h, i) => ({ h, g: r.gross[i] })).filter(x => x.g), k = pl.length, o = { diff: null, before, after: before, count: diffs.length };
      out.push(o);
      const nine = k === 9 && (pl.every(x => x.h.n <= 9) || pl.every(x => x.h.n > 9));
      if (!r.rating || !r.slope || !r.par18 || !(k === 18 || nine || k >= 10) || k < 18 && before == null) continue;
      const ch = before == null ? null : Math.round(courseHcp(before, r.slope, r.rating, r.par18));
      const adj = pl.reduce((s, x) => s + Math.min(x.g, ch == null ? x.h.par + 5 : x.h.par + 2 + shotsOn(ch, x.h.si)), 0), r1 = v => Math.round(v * 10) / 10;
      const cr = k === 18 ? r.rating : r.rating * pl.reduce((s, x) => s + x.h.par, 0) / r.par18;
      let d = r1(113 / r.slope * (adj - cr)); if (k < 18) d = r1(d + (18 - k) / 9 * (.52 * before + 1.197));
      diffs.push(d); o.diff = d; o.after = whsIndex(diffs.slice(-20).reverse()); o.count = diffs.length;
    }
    return { rounds: out, index: whsIndex(diffs.slice(-20).reverse()), count: diffs.length };
  }
  // Match play between two net score lists. Returns holes up for the first player.
  function match(a, b) {
    let up = 0, played = 0; const n = a.length;
    for (let i = 0; i < n; i++) {
      if (a[i] == null || b[i] == null) continue;
      played++; up += a[i] < b[i] ? 1 : a[i] > b[i] ? -1 : 0;
      if (Math.abs(up) > n - played) return { up, left: n - played, done: true };
    }
    return { up, left: n - played, done: played === n };
  }
  function skins(nets) { // nets[player][hole]; ties carry over
    const won = nets.map(() => 0); let pot = 1;
    for (let i = 0; i < nets[0].length; i++) {
      const s = nets.map(p => p[i]); if (s.some(v => v == null)) break;
      const m = Math.min(...s), w = s.filter(v => v === m).length;
      if (w === 1) { won[s.indexOf(m)] += pot; pot = 1; } else pot++;
    }
    return { won, carry: pot - 1 };
  }

  // Only a starting guess, for holes whose par nobody has mapped.
  const guessPar = m => { const y = m * YD; return y < 245 ? 3 : y < 480 ? 4 : 5; };
  // Name search that ignores accents, punctuation and filler words.
  const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').replace(/&/g, ' ').replace(/\b(golf|club|course|the|links|and|gc)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  function findCourses(list, q) {
    const w = plain(q).split(' ').filter(Boolean); if (!w.length) return [];
    return list.map(c => {
      const n = ' ' + plain(c[1]), all = n + ' ' + plain((c[5] || '') + ' ' + (c[6] || '')); if (!w.every(x => all.includes(' ' + x)) && !w.every(x => n.includes(x))) return null;
      return [c, (w.every(x => n.includes(' ' + x)) ? 0 : w.some(x => n.includes(' ' + x)) ? 1 : 2) + (n.startsWith(' ' + w[0]) ? 0 : .5) - (c[4] ? .3 : 0)];
    }).filter(Boolean).sort((a, b) => a[1] - b[1] || a[0][1].localeCompare(b[0][1])).slice(0, 25).map(x => x[0]);
  }

  const api = { guessPar, plain, findCourses, YD, dist, bearing, offset, toXY, fromXY, centroid, inside, along, lineLength, pointAt, densify, fmb, hazards, playsLike, rings, parseOSM, courseHcp, shotsOn, stableford, whsIndex, differential, whs, match, skins };
  if (typeof module !== 'undefined') module.exports = api; else root.Geo = api;
})(this);
