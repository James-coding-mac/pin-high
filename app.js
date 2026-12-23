'use strict';
const G = Geo, $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const IC = {
  play: '<path d="M7 21V3l11 5-11 5"/>', card: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M10 9v12"/>', stats: '<path d="M5 20v-7M12 20V5M19 20v-10"/>', bag: '<path d="M8 8h8l-1 13H9zM10 8V3M14 8V4"/>', home: '<path d="M4 11l8-7 8 7v9H4z"/>',
  l: '<path d="M15 5l-7 7 7 7"/>', r: '<path d="M9 5l7 7-7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', aim: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>', layers: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5"/>', green: '<ellipse cx="12" cy="17" rx="9" ry="4"/><path d="M12 17V4l6 3-6 3"/>', wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3"/>'
};
const ic = n => `<svg viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;

// ---------- saved data (this phone only) ----------
const load = (k, d) => { try { const v = localStorage.getItem('ph_' + k); return v ? JSON.parse(v) : d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem('ph_' + k, JSON.stringify(v)); } catch { toast('Phone storage is full. Export a backup.'); } };
const BAG = [['Driver', 230], ['3 wood', 210], ['5 wood', 195], ['4 iron', 180], ['5 iron', 170], ['6 iron', 160], ['7 iron', 150], ['8 iron', 140], ['9 iron', 128], ['PW', 115], ['GW', 100], ['SW', 85], ['LW', 65], ['Putter', 0]].map(([n, y]) => ({ n, y, on: true }));
const S = {
  set: Object.assign({ unit: 'yd', name: 'Me', hi: null, comp: false, auto: true, sat: true, arcs: false }, load('set', {})),
  bag: load('bag', BAG), rounds: load('rounds', []), courses: load('courses', {}), live: load('live', null)
};
for (const s of SEED) if (!S.courses[s.id]) S.courses[s.id] = {
  id: s.id, name: s.name, at: s.at, bbox: s.bbox, check: s.check, tees: s.tees,
  holes: s.par.map((p, i) => ({ n: i + 1, par: p, si: s.si[i] })), feats: [], mapped: 0
};
{ // Early versions had Brancepeth's old tee names. Swap in the current ones unless you've edited the card.
  const b = S.courses.brancepeth; if (b && b.check && b.tees.map(t => t.name).join() === 'White,Yellow,Blue') b.tees = SEED[0].tees;
}
const fromCard = id => { const k = CARDS[id]; return k && { id, name: k.name, at: k.at, bbox: [k.at[1] - .012, k.at[0] - .02, k.at[1] + .012, k.at[0] + .02], tees: k.tees, holes: k.par.map((p, i) => ({ n: i + 1, par: p, si: k.si[i] })), feats: [], mapped: 0 }; };
const put = k => save(k, S[k]);
const course = () => S.live && S.courses[S.live.cid];
const U = m => Math.round(S.set.unit === 'yd' ? m * G.YD : m), uy = y => Math.round(S.set.unit === 'yd' ? y : y / G.YD), un = () => S.set.unit === 'yd' ? 'yd' : 'm';

// ---------- small UI helpers ----------
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }
function sheet(title, html) {
  $('#sheet').innerHTML = `<div class="hd"><h2>${title}</h2><button class="x" data-a="close" aria-label="Close">${ic('x')}</button></div>${html}`;
  $('#sheet').hidden = $('#shade').hidden = false; $('#sheet').scrollTop = 0;
}
const closeSheet = () => { if (ed && !ed.r.players[0].s.some(Boolean)) { S.rounds = S.rounds.filter(r => r !== ed.r); put('rounds'); } ed = null; $('#sheet').hidden = $('#shade').hidden = true; };
$('#shade').onclick = closeSheet;
let tab = S.live ? 'play' : 'home';
function go(t) { tab = t; closeSheet(); render(); $('#view').scrollTop = 0; }
function render() {
  $('#tabs').innerHTML = [['home', 'Home'], ['play', 'Play'], ['card', 'Card'], ['stats', 'Stats'], ['bag', 'Bag']].map(([k, l]) => `<button data-a="tab" data-v="${k}" class="${tab === k ? 'on' : ''}" ${tab === k ? 'aria-current="page"' : ''}>${ic(k)}${l}</button>`).join('');
  const p = tab === 'play' && S.live;
  $('#play').hidden = !p; $('#view').hidden = !!p;
  if (p) { showMap(); return; }
  $('#view').innerHTML = ({ home, play: noRound, card, stats, bag })[tab](); 
}
const hero = (h, sub = '', right = '') => `<header class="hero"><div><h1>${h}</h1>${sub ? `<div class="soft">${sub}</div>` : ''}</div>${right}</header>`;
const noRound = () => hero('Play') + `<p>Pick a course to start a round.</p><button class="big" data-a="tab" data-v="home">Choose a course</button>`;

// ---------- home, courses ----------
function home() {
  const idx = myIndex(), list = Object.values(S.courses);
  const idxText = S.set.hi != null ? `Handicap index ${S.set.hi}` : idx != null ? `Estimated index ${idx}` : 'Three full rounds gives you a handicap estimate';
  return `<header class="hero home"><svg class="art" viewBox="0 0 390 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true" stroke="none"><path d="M0 300V150C60 118 120 128 190 150S330 176 390 128V300z" fill="#1b4a34"/><path d="M0 300V214c70-34 150-30 220-6s120 18 170-10V300z" fill="#2c6b45"/><path d="M118 300c14-44 78-58 112-82s22-48 58-58 72 8 66 34-52 26-76 48-22 40-26 58z" fill="#8fc56a"/><ellipse cx="308" cy="176" rx="38" ry="13" fill="#d3f0ae"/><path d="M196 206c16-8 34-4 32 6s-36 14-42 6 4-9 10-12zM346 212c12-6 26-2 24 6s-28 10-32 4 2-7 8-10z" fill="#f1dfa8"/><path d="M308 176V96" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M308 96l30 12-30 12z" fill="#e8432e"/><g fill="#12382a"><path d="M40 232c-16 0-20-30 0-56 20 26 16 56 0 56zM68 244c-13 0-17-25 0-46 17 21 13 46 0 46zM16 252c-13 0-17-25 0-46 17 21 13 46 0 46z"/></g></svg><div class="tx"><h1>Pin High</h1><div class="soft">${idxText}</div></div><button class="big sm gl" data-a="settings">Settings</button></header>`
    + (S.live ? `<div class="card stack"><div><b>Round in progress</b><div class="soft">${esc(course().name)}, hole ${S.live.h + 1}</div></div><button class="big" data-a="tab" data-v="play">Carry on</button></div>` : '')
    + `<h2>Your courses</h2><div class="card">${list.map(c => `<div class="row crs"><button class="g" data-a="setup" data-v="${esc(c.id)}" style="text-align:left;min-height:48px"><b>${esc(c.name)}</b><span class="soft">${c.mapped ? `${c.mapped} greens mapped, saved offline` : 'Map downloads on first use'}</span></button><button class="big sm ghost" data-a="edit" data-v="${esc(c.id)}">Card</button><button class="big sm" data-a="setup" data-v="${esc(c.id)}">Play</button></div>`).join('')}</div>
  <h2>Find a course</h2><form class="card stack" data-f="search"><input id="q" placeholder="Course name or town" aria-label="Course name or town" enterkeyhint="search"><div class="two"><button class="big sm alt" style="width:100%">Search</button><button type="button" class="big sm ghost" style="width:100%" data-a="near">Near me</button></div><div id="found"></div></form>
  <p class="soft">${UK && UK.length ? `${UK.length.toLocaleString('en-GB')} UK and Irish courses, ${UK.filter(c => c[4] >= 9).length.toLocaleString('en-GB')} with holes mapped. ` : ''}Course maps © OpenStreetMap contributors.</p>`;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
async function getJSON(url, opt = {}, ms = 30000) {
  const c = new AbortController(), t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { ...opt, signal: c.signal }); if (!r.ok) throw Error('HTTP ' + r.status); return await r.json(); } finally { clearTimeout(t); }
}
const overpass = q => getJSON('https://overpass-api.de/api/interpreter', { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
// Every UK and Irish course in OpenStreetMap, packaged by build/build.mjs: [id, name, lon, lat, holes mapped, nearest town, other names]
let UK = null;
const loadUK = () => UK ? Promise.resolve(UK) : getJSON('uk/index.json').then(j => (UK = j)).catch(() => null);
const fromUK = (c, d) => ({ id: c[0], name: c[1], at: [c[2], c[3]], bbox: [c[3] - .012, c[2] - .02, c[3] + .012, c[2] + .02], sub: (d != null ? (d / 1609.34).toFixed(1) + ' miles away, ' : c[5] ? (c[6] ? c[6].split('; ')[0] + ', ' : '') + c[5] + ', ' : '') + (c[4] ? `${c[4]} holes mapped` : 'outline only, greens to place') });
let found = [];
function showFound(msg) {
  const el = $('#found'); if (!el) return;
  el.innerHTML = msg ? `<p class="soft">${msg}</p>` : found.map((f, i) => `<button type="button" class="row" data-a="add" data-v="${i}"><span class="g"><b>${esc(f.name)}</b><span class="soft">${esc(f.sub)}</span></span>${ic('r').replace('<svg', '<svg width="20"')}</button>`).join('');
}
async function search(q) {
  showFound('Searching…');
  if ((await loadUK() || []).length) { found = G.findCourses(UK, q).map(c => fromUK(c)); if (found.length) return showFound(); }
  const run = s => getJSON('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=15&q=' + encodeURIComponent(s));
  try {
    let r = (await run(q)).filter(x => x.type === 'golf_course');
    if (!r.length) { await wait(1100); r = (await run(q + ' golf')).filter(x => x.type === 'golf_course'); }
    found = r.map(x => ({ id: x.osm_type[0] + x.osm_id, name: x.name || x.display_name.split(',')[0], sub: x.display_name.split(',').slice(1, 4).join(','), at: [+x.lon, +x.lat], bbox: [+x.boundingbox[0], +x.boundingbox[2], +x.boundingbox[1], +x.boundingbox[3]] }));
    showFound(found.length ? '' : 'No golf course found with that name. Try the club name or nearest town.');
  } catch { showFound('Search needs a signal. Try again in a moment.'); }
}
async function near() {
  showFound('Finding your position…'); startGPS();
  for (let i = 0; i < 40 && !gps; i++) await wait(300);
  if (!gps) return showFound('No position. Allow location for this app in iPhone Settings, then try again.');
  showFound('Looking for courses…');
  if ((await loadUK() || []).length) { found = UK.map(c => [c, G.dist(gps.p, [c[2], c[3]])]).sort((a, b) => a[1] - b[1]).slice(0, 12).filter(x => x[1] < 80000).map(x => fromUK(x[0], x[1])); if (found.length) return showFound(); }
  try {
    const r = await overpass(`[out:json][timeout:25];nwr[leisure=golf_course][name](around:20000,${gps.p[1]},${gps.p[0]});out tags bb;`);
    found = r.elements.filter(e => e.bounds).map(e => { const b = e.bounds, at = [(b.minlon + b.maxlon) / 2, (b.minlat + b.maxlat) / 2]; return { id: e.type[0] + e.id, name: e.tags.name, at, bbox: [b.minlat, b.minlon, b.maxlat, b.maxlon], d: G.dist(gps.p, at) }; }).sort((a, b) => a.d - b.d).slice(0, 12).map(f => ({ ...f, sub: (f.d / 1609.34).toFixed(1) + ' miles away' }));
    showFound(found.length ? '' : 'No courses mapped within 12 miles.');
  } catch { showFound('The map server is busy. Wait 30 seconds, or search by name.'); }
}
async function fetchCourse(c) {
  const p = .0015, [s, w, n, e] = [c.bbox[0] - p, c.bbox[1] - p, c.bbox[2] + p, c.bbox[3] + p];
  let j, o;
  await loadUK();
  const hit = UK && (UK.find(u => u[0] === (c.osm || c.id)) || UK.find(u => G.plain(u[1]) === G.plain(c.name) && G.dist([u[2], u[3]], c.at) < 3000));
  if (hit) { c.osm = hit[0]; o = await getJSON(`uk/c/${hit[0]}.json`).catch(() => null); }
  if (!o) {
  try { j = await overpass(`[out:json][timeout:25][bbox:${s},${w},${n},${e}];(way[golf];relation[golf];way[natural=water];relation[natural=water];way[natural=wood];way[landuse=forest];way[waterway];way[leisure=golf_course];relation[leisure=golf_course];);out geom;`); if (!j.elements.length) throw Error('empty'); }
  catch { j = await getJSON(`https://api.openstreetmap.org/api/0.6/map.json?bbox=${w},${s},${e},${n}`); }
  o = G.parseOSM(j, { name: c.name, at: c.at });
  }
  const by = Object.fromEntries(o.holes.map(h => [h.n, h]));
  const N = Math.max(c.holes.length, ...o.holes.map(h => h.n), o.holes.length ? 0 : 18);
  // Card details you already have win over map tags; places you set by hand win over the map.
  c.holes = Array.from({ length: N }, (_, i) => { const a = c.holes[i] || {}, m = by[i + 1] || {}, mine = a.mine; return { n: i + 1, par: a.par || m.par || (m.line ? G.guessPar(G.lineLength(m.line)) : 4), si: a.si || m.si || i % 18 + 1, line: mine ? a.line : m.line, green: mine ? a.green : m.green, mine }; });
  if (!c.tees || !c.tees.length) c.guess = o.holes.length < N || o.holes.some(h => !h.par || !h.si);
  c.feats = o.feats; c.mapped = c.holes.filter(h => h.green).length; c.dup = o.holes.some(h => h.dup);
  if (!c.tees || !c.tees.length) c.tees = [{ name: 'From map', rating: null, slope: null, y: c.holes.map(h => h.line ? Math.round(G.lineLength(h.line) * G.YD) : 0) }];
  await elevations(c).catch(() => {});
  S.courses[c.id] = c; put('courses');
}
// Ground height every ~25 m along each hole, from open terrain tiles. Approximate by nature.
async function elevations(c) {
  const z = 14, n = 2 ** z, T = {};
  const at = p => { const x = (p[0] + 180) / 360 * n, r = p[1] * Math.PI / 180; return [x, (1 - Math.asinh(Math.tan(r)) / Math.PI) / 2 * n]; };
  const tile = k => T[k] || (T[k] = (async () => { const r = await fetch(`https://elevation-tiles-prod.s3.amazonaws.com/terrarium/${z}/${k}.png`); const b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }); const v = document.createElement('canvas'); v.width = v.height = 256; const x = v.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); return x.getImageData(0, 0, 256, 256).data; })());
  const px = async (x, y) => { const d = await tile(Math.floor(x / 256) + '/' + Math.floor(y / 256)), i = ((y % 256 | 0) * 256 + (x % 256 | 0)) * 4; return d[i] * 256 + d[i + 1] + d[i + 2] / 256 - 32768; };
  const h = async p => { const [a, b] = at(p), x = a * 256 - .5, y = b * 256 - .5, x0 = Math.floor(x), y0 = Math.floor(y), u = x - x0, v = y - y0; return (await px(x0, y0) * (1 - u) + await px(x0 + 1, y0) * u) * (1 - v) + (await px(x0, y0 + 1) * (1 - u) + await px(x0 + 1, y0 + 1) * u) * v; };
  for (const o of c.holes) if (o.line && o.green) { const L = G.lineLength(o.line), k = Math.max(2, Math.ceil(L / 25)); o.el = []; for (let i = 0; i <= k; i++) o.el.push(+(await h(G.pointAt(o.line, L * i / k))).toFixed(1)); o.ge = +(await h(o.green.c)).toFixed(1); }
}
function heightAt(h, p) { if (!h.el || !h.line) return null; const a = G.along(h.line, p); if (a.off > 80) return null; const x = a.at / G.lineLength(h.line) * (h.el.length - 1), i = Math.min(h.el.length - 2, Math.floor(x)); return h.el[i] + (h.el[i + 1] - h.el[i]) * (x - i); }

function edit(id) {
  const c = S.courses[id];
  sheet('Course card', `<form class="stack" data-f="course" data-v="${esc(id)}">${c.check ? '<p class="soft">Websites disagree on this course’s ratings. Check rating and slope against the card in the clubhouse.</p>' : ''}
   ${c.guess ? '<p class="soft">The map doesn’t hold the full card for this course, so some pars and indexes are guesses. Copy them from the scorecard once and they’re saved.</p>' : ''}
   ${c.dup ? '<p class="soft">This club has more than one course, and the map doesn’t say which hole belongs to which. Check each hole shows the right green.</p>' : ''}
   ${c.tees.map((t, i) => `<div class="three"><label>Tee<input id="tn${i}" value="${esc(t.name)}"></label><label>Course rating<input id="tr${i}" inputmode="decimal" value="${t.rating ?? ''}"></label><label>Slope<input id="ts${i}" inputmode="numeric" value="${t.slope ?? ''}"></label></div>`).join('')}
   <div class="scroll"><table><thead><tr><th>Hole<th>Par<th>Index${c.tees.map(t => `<th>${esc(t.name)}`).join('')}</tr></thead><tbody>${c.holes.map((h, i) => `<tr><td>${h.n}<td><input id="p${i}" aria-label="Par, hole ${h.n}" inputmode="numeric" value="${h.par}" style="width:48px"><td><input id="s${i}" aria-label="Stroke index, hole ${h.n}" inputmode="numeric" value="${h.si}" style="width:52px">${c.tees.map((t, k) => `<td><input id="y${k}_${i}" aria-label="${esc(t.name)} yards, hole ${h.n}" inputmode="numeric" value="${t.y[i] || ''}" style="width:66px">`).join('')}</tr>`).join('')}</tbody></table></div>
   <button class="big">Save card</button><button type="button" class="big ghost" data-a="addtee" data-v="${esc(id)}">Add another tee</button><button type="button" class="big ghost" data-a="refetch" data-v="${esc(id)}">Download the map again</button><button type="button" class="big ghost" data-a="delcourse" data-v="${esc(id)}">Remove course</button></form>`);
}

// ---------- start a round ----------
function setup(id) {
  const c = S.courses[id], last = S.rounds.find(r => r.cid === id);
  sheet(esc(c.name), `<form class="stack" data-f="start" data-v="${esc(id)}">
    ${c.guess ? `<div class="note"><span>Par and stroke index here are partly guesses.</span><button type="button" class="big sm alt" data-a="edit" data-v="${esc(id)}">Fix card</button></div>` : ''}
    <div class="two"><label>Tee<select id="tee">${c.tees.map((t, i) => `<option value="${i}" ${last && last.tee === t.name ? 'selected' : ''}>${esc(t.name)} (${uy(t.y.reduce((a, b) => a + b, 0))} ${un()})</option>`).join('')}</select></label>
    <label>Holes<select id="len">${c.holes.length > 9 ? '<option value="0-18">All 18</option><option value="0-9">Front 9</option><option value="9-18">Back 9</option>' : '<option value="0-9">9 holes</option>'}</select></label></div>
    <label>Game<select id="game"><option value="stableford">Stableford</option><option value="stroke">Stroke play</option><option value="match">Match play (first two players)</option><option value="skins">Skins</option></select></label>
    ${[0, 1, 2, 3].map(i => `<div class="two"><label>Player ${i + 1}<input id="n${i}" value="${i ? '' : esc(S.set.name)}" placeholder="${i ? 'Optional' : ''}"></label><label>Handicap index<input id="h${i}" inputmode="decimal" value="${i ? '' : S.set.hi ?? myIndex() ?? ''}" placeholder="${i ? '' : 'Blank if none'}"></label></div>`).join('')}
    <div class="row"><span class="g"><b>Competition mode</b><span class="soft">Hides slope, wind and club advice (Rule 4.3)</span></span><button type="button" class="sw" role="switch" aria-label="Competition mode" aria-checked="${S.set.comp}" data-a="flip" data-v="comp"></button></div>
    <button class="big">Start round</button></form>`);
}
async function start(id) {
  const c = S.courses[id], t = c.tees[+$('#tee').value], [a, b] = $('#len').value.split('-').map(Number), game = $('#game').value;
  const raw = [0, 1, 2, 3].map(i => ({ n: $('#n' + i).value.trim(), hi: num($('#h' + i).value) })).filter((p, i) => p.n || !i);
  if (!c.mapped) {
    toast('Downloading the course map…');
    try { await fetchCourse(c); } catch { toast('Map not downloaded: no signal or the server is busy. Scoring still works.'); }
  }
  const N = Math.min(b, c.holes.length), holes = c.holes.slice(a, N).map(h => ({ n: h.n, par: h.par, si: h.si, y: t.y[h.n - 1] || 0 })), par = c.holes.slice(0, 18).reduce((s, h) => s + h.par, 0);
  const full = holes.length === 18;
  S.live = {
    id: uid(), cid: id, cname: c.name, tee: t.name, rating: t.rating, slope: t.slope, comp: S.set.comp, game, par18: c.holes.length >= 18 ? par : null, t0: Date.now(), h: 0, holes, walked: 0, shots: [], pins: {},
    players: raw.map((p, i) => { const ch = p.hi == null ? null : G.courseHcp(p.hi, t.slope, t.rating, par); return { n: p.n || 'Me', hi: p.hi, ch: ch == null ? null : ch * (full ? 1 : .5), s: holes.map(() => null) }; })
  };
  put('live'); target = null; go('play'); getWind();
}
const num = v => { const n = parseFloat(String(v).replace(',', '.').replace(/^\+/, '-')); return Number.isFinite(n) ? n : null; };

// ---------- GPS ----------
let gps = null, watch = null, lastWalk = null, lock = null;
function startGPS() {
  if (watch != null || !navigator.geolocation) return;
  watch = navigator.geolocation.watchPosition(e => {
    const p = [e.coords.longitude, e.coords.latitude], acc = e.coords.accuracy;
    if (gps && acc > 60 && gps.acc < 30 && Date.now() - gps.t < 15000) return; // ignore a sudden bad fix
    gps = { p, acc, t: Date.now() };
    if (S.live && acc < 20) { if (lastWalk) { const d = G.dist(lastWalk, p); if (d > 10) { if (d < 300) S.live.walked += d; lastWalk = p; put('live'); } } else lastWalk = p; }
    if (tab === 'play' && S.live) { autoHole(); draw(); }
  }, e => { if (e.code === 1) { gps = null; watch = null; toast('Location is off. Allow it in iPhone Settings to get live distances.'); } }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
}
async function awake() { try { if (S.live && tab === 'play' && navigator.wakeLock && document.visibilityState === 'visible') lock = await navigator.wakeLock.request('screen'); } catch { /* low power mode refuses this */ } }
document.addEventListener('visibilitychange', awake);
const hole = () => { const c = course(), l = S.live; return c.holes[l.holes[l.h].n - 1]; };
function origin() { // your ball if you are on the hole, otherwise the tee
  const h = hole(), on = gps && Date.now() - gps.t < 60000 && (!h.green || G.dist(gps.p, h.green.c) < 1200);
  if (on) return { p: gps.p, live: true };
  return h.line ? { p: h.line[0], live: false } : gps ? { p: gps.p, live: true } : null;
}
let asked = -1;
function autoHole() {
  const l = S.live, c = course(); if (!S.set.auto || l.h >= l.holes.length - 1 || !gps || gps.acc > 25) return;
  const nx = c.holes[l.holes[l.h + 1].n - 1], cur = hole(); if (!nx.line || !cur.green) return;
  if (G.dist(gps.p, nx.line[0]) < 25 && G.dist(gps.p, cur.green.c) > 35) {
    if (l.players[0].s[l.h]) setHole(l.h + 1); else if (asked !== l.h) { asked = l.h; toast(`On the ${ord(nx.n)} tee? Enter your score for ${l.holes[l.h].n}`); }
  }
}
const ord = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

// ---------- weather ----------
let wx = load('wx', null);
async function getWind() {
  const c = course(); if (!c || wx && wx.cid === c.id && Date.now() - wx.t < 9e5) return;
  try { const j = await getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${c.at[1]}&longitude=${c.at[0]}&current=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation&hourly=precipitation_probability&forecast_hours=4&wind_speed_unit=mph`, {}, 12000);
    wx = { cid: c.id, t: Date.now(), mph: j.current.wind_speed_10m, from: j.current.wind_direction_10m, gust: j.current.wind_gusts_10m, c: j.current.temperature_2m, rain: Math.max(...j.hourly.precipitation_probability) }; save('wx', wx); if (tab === 'play') draw();
  } catch { /* offline: plays-like uses slope only */ }
}
const wind = () => { const c = course(); return wx && c && wx.cid === c.id && Date.now() - wx.t < 72e5 ? wx : null; };

// ---------- clubs ----------
function clubs() { // your own average once a club has 3 tracked shots
  const all = [...S.rounds.flatMap(r => r.shots || []), ...(S.live ? S.live.shots : [])];
  return S.bag.filter(b => b.on).map(b => { const d = all.filter(s => s.club === b.n).slice(-20).map(s => s.y).sort((x, y) => x - y), k = d.length; return { ...b, k, avg: k >= 3 ? Math.round(k % 2 ? d[k >> 1] : (d[k / 2 - 1] + d[k / 2]) / 2) : b.y }; });
}
function advise(m) { const y = m * G.YD, a = clubs().filter(c => c.avg > 0).sort((p, q) => q.avg - p.avg); if (!a.length) return null; return a.reduce((b, c) => Math.abs(c.avg - y) < Math.abs(b.avg - y) ? c : b); }

// ---------- map ----------
let map = null, mk = {}, target = null, placing = null, greenView = false, mapHole = '';
const COL = ['match', ['get', 'k'], 'fairway', '#8fbf6a', 'green', '#c4ea9b', 'tee', '#a9d383', 'bunker', '#f1dfa8', 'water', '#4b9fd8', 'wood', '#3f6b3b', '#6f9a58'];
const fc = a => ({ type: 'FeatureCollection', features: a }), ls = (g, p = {}) => ({ type: 'Feature', properties: p, geometry: { type: 'LineString', coordinates: g } });
function showMap() {
  startGPS(); awake(); getWind();
  if (map) { map.resize(); drawCourse(); setTimeout(() => { map.resize(); frame(); }, 30); draw(); return; }
  draw();
  try {
    map = new maplibregl.Map({ container: 'map', attributionControl: false, dragRotate: false, pitchWithRotate: false, maxZoom: 20.5, minZoom: 12, center: course().at, zoom: 15,
      style: { version: 8, sources: { sat: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 19, attribution: 'Imagery © Esri, Maxar, Earthstar Geographics' }, f: { type: 'geojson', data: fc([]), attribution: '© OpenStreetMap contributors' }, aim: { type: 'geojson', data: fc([]) }, arc: { type: 'geojson', data: fc([]) } },
        layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#6f9a58' } },
          ...['wood', 'fairway', 'tee', 'water', 'green', 'bunker'].map(k => ({ id: 'd-' + k, type: 'fill', source: 'f', filter: ['==', ['get', 'k'], k], paint: { 'fill-color': COL } })),
          { id: 'd-edge', type: 'line', source: 'f', filter: ['in', ['get', 'k'], ['literal', ['fairway', 'green', 'bunker', 'tee']]], paint: { 'line-color': ['match', ['get', 'k'], 'bunker', '#d9bf78', 'green', '#e6fbcf', '#a3d07e'], 'line-width': 2 } },
          { id: 'd-stream', type: 'line', source: 'f', filter: ['==', ['get', 'k'], 'stream'], paint: { 'line-color': '#4b9fd8', 'line-width': 4 } },
          { id: 'sat', type: 'raster', source: 'sat' },
          { id: 'o', type: 'line', source: 'f', filter: ['in', ['get', 'k'], ['literal', ['green', 'bunker', 'water', 'stream']]], paint: { 'line-color': ['match', ['get', 'k'], 'green', '#d8ffb0', 'bunker', '#ffe9ad', '#7cc8ff'], 'line-width': 1.5, 'line-opacity': .85 } },
          { id: 'arc', type: 'line', source: 'arc', paint: { 'line-color': '#fff', 'line-width': 1.5, 'line-dasharray': [3, 3], 'line-opacity': .8 } },
          { id: 'aim0', type: 'line', source: 'aim', paint: { 'line-color': '#0008', 'line-width': 5 } }, { id: 'aim', type: 'line', source: 'aim', paint: { 'line-color': '#fff', 'line-width': 2.5 } }] } });
  } catch { $('#map').innerHTML = ''; toast('The map could not start. Distances still work.'); map = null; return; }
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');
  map.touchZoomRotate.disableRotation();
  map.on('load', () => { map.ready = true; document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'); drawCourse(); frame(); draw(); });
  map.on('click', e => tapMap([e.lngLat.lng, e.lngLat.lat]));
}
function drawCourse() {
  if (!map || !map.ready) return; const c = course();
  map.getSource('f').setData(fc(c.feats.map(f => ({ type: 'Feature', properties: { k: f.k }, geometry: f.k === 'stream' ? { type: 'LineString', coordinates: f.g } : { type: 'Polygon', coordinates: [f.g] } }))));
  map.setLayoutProperty('sat', 'visibility', S.set.sat ? 'visible' : 'none');
}
function frame() { // tee at the bottom, green at the top, whatever way the hole runs
  if (!map || !map.ready || !S.live) return;
  const h = hole(); let pts, brg;
  const o = origin();
  if (greenView && h.green) { pts = h.green.poly || [0, 90, 180, 270].map(b => G.offset(h.green.c, b, 20)); brg = o ? G.bearing(o.p, h.green.c) : 0; }
  else if (h.line && h.green) { const a = o && o.live ? [o.p] : h.line; pts = [...a, h.green.c, ...(h.green.poly || [])]; brg = G.bearing(a[0], h.green.c); if (G.dist(a[0], h.green.c) < 5) brg = G.bearing(h.line[0], h.green.c); }
  else { map.jumpTo({ center: gps && G.dist(gps.p, course().at) < 5000 ? gps.p : course().at, zoom: 16, bearing: 0 }); return; }
  const r = brg * Math.PI / 180, q = pts.map(p => { const v = G.toXY(pts[0], p); return [v[0] * Math.cos(r) - v[1] * Math.sin(r), v[0] * Math.sin(r) + v[1] * Math.cos(r)]; });
  const x0 = Math.min(...q.map(v => v[0])), x1 = Math.max(...q.map(v => v[0])), y0 = Math.min(...q.map(v => v[1])), y1 = Math.max(...q.map(v => v[1]));
  const el = $('#map'), W = el.clientWidth, H = el.clientHeight, pad = { top: 120, bottom: 190, left: 118, right: 66 };
  const mpp = Math.max((x1 - x0) / Math.max(60, W - pad.left - pad.right), (y1 - y0) / Math.max(120, H - pad.top - pad.bottom), .06);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, ctr = G.fromXY(pts[0], [cx * Math.cos(r) + cy * Math.sin(r), -cx * Math.sin(r) + cy * Math.cos(r)]);
  map.easeTo({ center: ctr, bearing: brg, zoom: Math.min(20.3, Math.log2(78271.517 * Math.cos(ctr[1] * Math.PI / 180) / mpp)), padding: pad, duration: 350 });
}
function tapMap(p) {
  if (placing) {
    const h = hole(), c = course(); h.mine = true;
    if (placing === 'green') { const f = c.feats.find(x => x.k === 'green' && G.inside(p, x.g)); h.green = f ? { c: G.centroid(f.g), poly: f.g } : { c: p }; p = h.green.c; placing = 'tee'; if (h.line) h.line[h.line.length - 1] = p; draw(); return; }
    h.line = [p, h.green.c]; h.el = null; placing = null; c.mapped = c.holes.filter(x => x.green).length; put('courses'); toast('Hole saved'); frame(); draw(); return;
  }
  if (greenView) { S.live.pins[S.live.h] = p; put('live'); } else target = p;
  draw();
}
const pinPos = () => { const h = hole(); return h.green ? S.live.pins[S.live.h] || h.green.c : null; };
function marker(k, p, cls, html, drag, end) {
  if (!map) return;
  if (!p) { if (mk[k]) { mk[k].remove(); delete mk[k]; } return; }
  if (!mk[k]) {
    const e = document.createElement('div'); e.className = cls; e.innerHTML = html;
    mk[k] = new maplibregl.Marker({ element: e, draggable: !!drag, anchor: cls === 'pin' ? 'bottom' : 'center' }).setLngLat(p).addTo(map);
    if (end) { mk[k].on('dragstart', () => { mk[k].busy = true; }); mk[k].on('drag', () => { const l = mk[k].getLngLat(); end([l.lng, l.lat], false); }); mk[k].on('dragend', () => { mk[k].busy = false; const l = mk[k].getLngLat(); end([l.lng, l.lat], true); }); }
  } else { if (!mk[k].busy) mk[k].setLngLat(p); if (cls === 'lab') mk[k].getElement().textContent = html; }
}
function defaultTarget(o, h) { // your longest club along the hole, if you can't reach the green
  const top = Math.max(0, ...clubs().map(c => c.avg)) / G.YD, a = G.along(h.line, o), left = G.dist(o, h.green.c);
  return left > top + 15 && top > 60 && a.off < 150 ? G.pointAt(h.line, a.at + top) : null;
}
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

function setHole(i) { S.live.h = Math.max(0, Math.min(S.live.holes.length - 1, i)); target = null; greenView = false; placing = null; put('live'); draw(); frame(); }
function draw() {
  const l = S.live; if (!l || tab !== 'play') return;
  const h = hole(), i = l.holes[l.h], o = origin(), pin = pinPos(), sc = l.players[0].s[l.h];
  let y = '', cad = '', hz = '', aim = [], tg = null;
  if (o && h.green) {
    const d = G.fmb(o.p, h.green), moved = l.pins[l.h], pd = G.dist(o.p, pin);
    y = `<div class="yds" aria-label="Distances to the green"><small>${d.est ? 'Back, est.' : 'Back'}</small><div class="e">${U(d.b)}</div><div class="m">${U(moved ? pd : d.m)}</div><small>${moved ? 'Pin' : 'Middle'}</small><div class="e" style="margin-top:3px">${U(d.f)}</div><small>${d.est ? 'Front, est.' : 'Front'}</small><small class="src">${o.live ? 'GPS ±' + U(gps.acc) + ' ' + un() : 'From the tee'}</small></div>`;
    tg = target || (!greenView && h.line ? defaultTarget(o.p, h) : null);
    if (tg && G.dist(o.p, tg) < 3) tg = null;
    aim = tg ? [o.p, tg, pin] : [o.p, pin];
    const goal = tg || pin, gd = G.dist(o.p, goal);
    if (l.comp) cad = `<div class="cad"><span class="c">${U(gd)} ${un()}</span><span class="soft">${tg ? 'to your target, then ' + U(G.dist(tg, pin)) + ' to the pin' : 'to the pin'}. Competition mode: no slope, wind or club advice.</span></div>`;
    else {
      const e0 = heightAt(h, o.p), e1 = tg ? heightAt(h, tg) : h.ge, w = wind(), pl = G.playsLike(gd, e0 != null && e1 != null ? e1 - e0 : 0, w, G.bearing(o.p, goal), w ? w.c : null), c = advise(pl.total);
      const bits = [Math.abs(pl.slope) >= 1 && `slope ${sg(pl.slope)}`, Math.abs(pl.wind) >= 1 && `wind ${sg(pl.wind)}`, Math.abs(pl.temp) >= 1 && `${pl.temp > 0 ? 'cold' : 'warm'} ${sg(pl.temp)}`].filter(Boolean).join(', ');
      cad = `<button class="cad" data-a="why"><span class="c">${c ? esc(c.n) : '–'}</span><span class="soft"><b style="color:var(--ink)">${U(gd)} plays ${U(pl.total)}</b> ${tg ? 'to target' : 'to the pin'}<br>${bits || 'No adjustment'}</span></button>`;
    }
    const z = G.hazards(o.p, h, course().feats).slice(0, 3);
    if (z.length && !greenView) hz = `<div class="haz" aria-label="Hazards ahead">${z.map(q => `<div><span class="${q.k === 'bunker' ? 's' : 'w'}">${q.k === 'bunker' ? 'Bunker' : q.k === 'water' ? 'Water' : 'Stream'}</span> ${q.side}<br><b>${q.carry - q.to < 2 ? U(q.to) : U(q.to) + '–' + U(q.carry)}</b></div>`).join('')}</div>`;
  }
  const t = l.track;
  $('#hud').innerHTML = `<div class="hole"><button class="nav" data-a="prev" aria-label="Previous hole">${ic('l')}</button><button class="mid" data-a="holes"><span class="n">${i.n}</span><span class="i"><b>Par ${i.par}</b> &nbsp;${i.y ? uy(i.y) + ' ' + un() : ''}<br>Index ${i.si}${given(0, l.h) ? `, ${given(0, l.h) > 0 ? '+' : ''}${given(0, l.h)} shot${Math.abs(given(0, l.h)) > 1 ? 's' : ''}` : ''}</span></button><button class="nav" data-a="next" aria-label="Next hole">${ic('r')}</button></div>
  <div class="left">${y}${hz}</div><div class="side"><button data-a="center" aria-label="Fit the hole">${ic('aim')}</button><button data-a="green" class="${greenView ? 'on' : ''}" aria-label="Green view, move the pin">${ic('green')}</button><button data-a="sat" aria-label="Switch between satellite and drawn map">${ic('layers')}</button><button data-a="wx" aria-label="Weather">${ic('wind')}</button></div>
  ${placing ? `<div class="banner"><span>Tap the map on the ${placing === 'green' ? 'middle of the green' : 'tee'}</span></div>` : !h.green ? `<div class="banner"><span>This green isn’t mapped</span><button class="big sm alt" data-a="place">Place it</button></div>` : greenView ? `<div class="banner"><span>Tap or drag to set today’s pin</span></div>` : ''}
  <div class="foot">${cad}<div class="two"><button class="big alt" data-a="shot">${t ? `<span class="tk">Mark ball<small>${esc(t.club)}, ${gps ? U(G.dist(t.p, gps.p)) : '–'} ${un()}</small></span>` : 'Track shot'}</button><button class="big" data-a="score">${sc ? `Score: ${sc.g}` : 'Enter score'}</button></div></div>`;
  if (!map || !map.ready) return;
  map.getSource('aim').setData(fc(aim.length ? [ls(aim)] : []));
  map.getSource('arc').setData(fc(S.set.arcs && h.green && h.line && !greenView ? [100, 150, 200].map(d => { const b = G.bearing(h.green.c, h.line[0]); return ls(Array.from({ length: 21 }, (_, k) => G.offset(h.green.c, b - 30 + k * 3, S.set.unit === 'yd' ? d / G.YD : d))); }) : []));
  marker('me', gps && o && o.live ? gps.p : null, 'me', '');
  marker('pin', pin, 'pin', '<svg viewBox="0 0 44 48"><path d="M22 46V8" stroke="#fff" stroke-width="5"/><path d="M22 46V8" stroke="#111" stroke-width="2"/><path d="M22 7l15 6-15 6z" fill="#e8432e" stroke="#fff" stroke-width="1.5"/></svg>', true, (p, done) => { S.live.pins[S.live.h] = p; if (done) put('live'); draw(); });
  marker('tg', tg, 'tgt', '', true, p => { target = p; draw(); });
  const far = (a, b) => G.dist(a, b) > 25;
  marker('l1', !greenView && tg && far(o.p, tg) ? mid(o.p, tg) : null, 'lab', tg ? U(G.dist(o.p, tg)) : '');
  marker('l2', !greenView && tg && far(tg, pin) ? mid(tg, pin) : null, 'lab', tg ? U(G.dist(tg, pin)) : '');
}
const sg = m => (m > 0 ? '+' : '−') + Math.abs(U(m));

// ---------- scores ----------
const ph = p => p.ch == null ? 0 : Math.round(p.ch * (S0().game === 'match' ? 1 : .95));
let viewing = null; const S0 = () => viewing || S.live;
function given(pi, i) { // strokes received on hole i, for the current game
  const r = S0(), ps = r.players; let ch = ph(ps[pi]);
  if (r.game === 'match' || r.game === 'skins') ch -= Math.min(...(r.game === 'match' ? ps.slice(0, 2) : ps).map(ph));
  const n = r.holes.length; if (n === 18) return G.shotsOn(ch, r.holes[i].si);
  const rank = r.holes.filter(h => h.si < r.holes[i].si).length + 1; // 9 holes: re-rank the indexes
  return ch >= 0 ? Math.floor(ch / n) + (rank <= ch % n ? 1 : 0) : n + 1 - rank <= -ch ? -1 : 0;
}
let sd = null, ed = null; // ed = {r, i} while correcting a saved round
const E = () => ed || { r: S.live, i: S.live.h };
const NAME = { '-3': 'Albatross', '-2': 'Eagle', '-1': 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double', 3: 'Triple' };
function scoreSheet() {
  const l = E().r, hi_ = E().i, i = l.holes[hi_]; viewing = ed ? l : null; const past = record(l.cid, i.n, l.id); if (!sd) sd = l.players.map(p => p.s[hi_] ? { ...p.s[hi_] } : { g: null, p: null, f: null, pen: 0, sand: false });
  const btn = (pi, k, v, t, s = '') => `<button data-a="sc" data-p="${pi}" data-k="${k}" data-v="${v}" class="${String(sd[pi][k]) === String(v) ? 'on' : ''}" aria-pressed="${String(sd[pi][k]) === String(v)}">${t}${s ? `<small>${s}</small>` : ''}</button>`;
  const y = $('#sheet').scrollTop, was = !$('#sheet').hidden;
  sheet(`Hole ${i.n}, par ${i.par}`, (past ? `<p class="soft">You average ${past.avg.toFixed(1)} here from ${past.k} round${past.k > 1 ? 's' : ''}, best ${past.best}.</p>` : '') + l.players.map((p, pi) => { const o = sd[pi], lo = Math.max(1, i.par - 2);
    const opts = Array.from({ length: 6 }, (_, k) => lo + k), hi = o.g > lo + 5;
    return `<div class="pl"><h3><span>${esc(p.n)}</span><span class="soft">${given(pi, hi_) > 0 ? `gets ${given(pi, hi_)}` : ''}</span></h3>
    <div class="pick">${opts.map(v => btn(pi, 'g', v, v, v === 1 ? 'Ace' : NAME[v - i.par] || '')).join('')}<button data-a="more" data-p="${pi}" class="${hi ? 'on' : ''}">${hi ? o.g : '+'}<small>${hi ? '' : 'More'}</small></button></div>
    <div class="fld">Putts</div><div class="pick">${[0, 1, 2, 3, 4].map(v => btn(pi, 'p', v, v)).join('')}</div>
    ${pi ? '' : `${i.par > 3 ? `<div class="fld">Fairway</div><div class="pick">${btn(0, 'f', 'L', 'Left')}${btn(0, 'f', 'H', 'Hit')}${btn(0, 'f', 'R', 'Right')}</div>` : ''}<div class="fld">Penalties</div><div class="pick">${[0, 1, 2, 3].map(v => btn(0, 'pen', v, v)).join('')}${btn(0, 'sand', !o.sand, 'Bunker').replace('class=""', o.sand ? 'class="on"' : 'class=""')}</div>`}</div>`; }).join('')
    + `<div style="margin-top:18px"><button class="big" data-a="savescore" ${sd.some(o => o.g) ? '' : 'disabled'}>${hi_ < l.holes.length - 1 ? 'Save and go to hole ' + l.holes[hi_ + 1].n : ed ? 'Save and see report' : 'Save and see card'}</button></div>`);
  if (was) $('#sheet').scrollTop = y;
}
function tot(r, pi) {
  const p = r.players[pi], o = { g: 0, par: 0, net: 0, pts: 0, n: 0, putts: 0 };
  r.holes.forEach((h, i) => { const s = p.s[i]; if (!s || !s.g) return; const v = given(pi, i); o.n++; o.g += s.g; o.par += h.par; o.net += s.g - v; o.pts += G.stableford(s.g, h.par, v); o.putts += s.p || 0; }); return o;
}
const rel = n => n === 0 ? 'level' : n > 0 ? '+' + n : '−' + -n;
function result(r) {
  const nets = r.players.map((p, pi) => r.holes.map((h, i) => p.s[i] && p.s[i].g ? p.s[i].g - given(pi, i) : null));
  if (r.game === 'match' && r.players.length > 1) { const m = G.match(nets[0], nets[1]), w = r.players[m.up >= 0 ? 0 : 1].n, u = Math.abs(m.up); return u === 0 ? (m.done ? 'Match halved' : 'All square') : m.done ? `${w} wins ${m.left ? `${u} & ${m.left}` : `${u} up`}` : `${w} is ${u} up, ${m.left} to play`; }
  if (r.game === 'skins' && r.players.length > 1) { const k = G.skins(nets); return r.players.map((p, i) => `${p.n} ${k.won[i]}`).join(', ') + (k.carry ? ` (${k.carry} carried)` : ''); }
  return '';
}
const cls = d => d <= -2 ? 'e' : d === -1 ? 'b' : d === 1 ? 'o' : d >= 2 ? 'd' : '';
function cardTable(r) {
  const row = (h, i) => `<tr><td>${h.n}<td>${h.par}<td>${h.si}${r.players.map((p, pi) => { const s = p.s[i]; return `<td>${s && s.g ? `<span class="sc ${cls(s.g - h.par)}">${s.g}</span>` : '–'}${r.game === 'stableford' ? `<td>${s && s.g ? G.stableford(s.g, h.par, given(pi, i)) : ''}` : ''}`; }).join('')}</tr>`;
  const sum = (a, b, t) => `<tr class="sum"><td>${t}<td>${r.holes.slice(a, b).reduce((s, h) => s + h.par, 0)}<td>${r.players.map((p, pi) => { let g = 0, pt = 0; for (let i = a; i < b; i++) { const s = p.s[i]; if (s && s.g) { g += s.g; pt += G.stableford(s.g, r.holes[i].par, given(pi, i)); } } return `<td>${g || '–'}${r.game === 'stableford' ? `<td>${pt}` : ''}`; }).join('')}</tr>`;
  const n = r.holes.length;
  return `<div class="scroll"><table><thead><tr><th>Hole<th>Par<th>Index${r.players.map(p => `<th>${esc(p.n)}${r.game === 'stableford' ? '<th>Pts' : ''}`).join('')}</tr></thead><tbody>${n > 9 ? r.holes.slice(0, 9).map(row).join('') + sum(0, 9, 'Out') + r.holes.slice(9).map((h, i) => row(h, i + 9)).join('') + sum(9, n, 'In') : r.holes.map(row).join('')}${sum(0, n, 'Total')}</tbody></table></div>`;
}
function summary(r) {
  const o = tot(r, 0), mins = Math.round(((r.t1 || Date.now()) - r.t0) / 6e4), k = (v, l) => `<div><b>${v}</b><small>${l}</small></div>`, t = Coach.totals(norm(r).h), pt = t.pt === t.n && t.n;
  return `<div class="kp">${k(o.n ? o.g : '–', o.n ? rel(o.g - o.par) + (o.g - o.par ? ' to par' : ' par') : 'Score')}${r.game === 'stableford' ? k(o.pts, 'Points') : k(o.n && r.players[0].ch != null ? o.net : '–', 'Net')}${k(pt ? o.putts : '–', 'Putts')}`
    + (r.hand ? k(t.pt ? `${t.girN}/${t.pt}` : '–', 'Greens hit') + k(pt ? norm(r).h.filter(h => h.p >= 3).length : '–', 'Three-putts') + k(t.blowN, 'Triples or worse') : k(`${Math.floor(mins / 60)}h ${mins % 60}m`, 'Time') + k((r.walked / 1609.34).toFixed(1), 'Miles walked') + k(r.shots.length, 'Shots tracked')) + '</div>';
}
function card() {
  const r = S.live; viewing = null; if (!r) return hero('Card') + '<p>Your scorecard appears here once you start a round.</p>' + `<button class="big" data-a="tab" data-v="home">Choose a course</button>`;
  return hero(result(r) ? esc(result(r)) : 'Scorecard', `${esc(r.cname)}, ${esc(r.tee)} tees`) + summary(r) + cardTable(r) + `<div class="stack" style="margin-top:16px"><button class="big" data-a="finish">Finish round</button><button class="big ghost" data-a="share">Share scorecard</button><button class="big ghost" data-a="discard">Discard round</button></div>`;
}
function shareText(r) {
  const z = result(r);
  return `${r.cname} (${r.tee} tees), ${new Date(r.t0).toLocaleDateString('en-GB')}\n` + r.players.map((p, i) => { const o = tot(r, i); return `${p.n}: ${o.g} (${rel(o.g - o.par)})${r.game === 'stableford' ? `, ${o.pts} pts` : `, net ${o.net}`}\n${r.holes.map((h, k) => p.s[k] && p.s[k].g || '-').join(' ')}`; }).join('\n') + (z ? '\n' + z : '');
}
async function share(text, title) { try { if (navigator.share) await navigator.share({ title, text }); else { await navigator.clipboard.writeText(text); toast('Copied'); } } catch { /* cancelled */ } }

// ---------- stats ----------
const sortRounds = () => S.rounds.sort((a, b) => b.t0 - a.t0);
const norm = r => ({ id: r.id, t: r.t0, cid: r.cid, name: r.cname, h: r.holes.map((h, i) => { const s = r.players[0].s[i]; return s && s.g ? { n: h.n, par: h.par, si: h.si, g: s.g, p: s.p ?? null, f: s.f || null, pen: s.pen ?? null } : null; }).filter(Boolean) });
const p18 = r => r.par18 || (r.holes.length === 18 ? r.holes.reduce((s, h) => s + h.par, 0) : S.courses[r.cid] ? S.courses[r.cid].holes.slice(0, 18).reduce((s, h) => s + h.par, 0) : null);
function history() { // oldest first, each round with its handicap maths
  const rs = [...S.rounds].sort((a, b) => a.t0 - b.t0), w = G.whs(rs.map(r => ({ holes: r.holes, gross: r.players[0].s.map(s => s && s.g || null), rating: r.rating, slope: r.slope, par18: p18(r) })));
  return { rs: rs.map((r, i) => ({ ...norm(r), ...w.rounds[i] })), index: w.index, count: w.count };
}
const myIndex = () => history().index;
function record(cid, n, not) { const g = S.rounds.filter(r => r.cid === cid && r.id !== not).flatMap(r => r.holes.map((h, i) => h.n === n && r.players[0].s[i] ? r.players[0].s[i].g : null)).filter(Boolean); return g.length ? { avg: g.reduce((a, b) => a + b, 0) / g.length, k: g.length, best: Math.min(...g) } : null; }
function blankRound(c, tee, date) {
  const t = c.tees.find(x => x.name === tee) || c.tees[0];
  return { id: uid(), cid: c.id, cname: c.name, tee: t.name, rating: t.rating, slope: t.slope, game: 'stroke', hand: true, par18: c.holes.length >= 18 ? c.holes.slice(0, 18).reduce((s, h) => s + h.par, 0) : null, t0: +new Date(date + 'T12:00'), t1: +new Date(date + 'T16:00'), holes: c.holes.slice(0, 18).map(h => ({ n: h.n, par: h.par, si: h.si, y: t.y[h.n - 1] || 0 })), walked: 0, shots: [], pins: {}, players: [{ n: S.set.name, hi: null, ch: null, s: c.holes.slice(0, 18).map(() => null) }] };
}
const pastTees = () => { const c = S.courses[$('#pc').value]; $('#pt').innerHTML = c.tees.map(t => `<option>${esc(t.name)}</option>`).join(''); };
// PH1;date,course,tee,scores,putts;... One character a hole: 1-9, a=10, b=11..., - for not played or not recorded.
function importCode(text) {
  const parts = text.replace(/[\s`]/g, '').split(';').filter(Boolean); if (parts.shift() !== 'PH1' || parts.pop() !== 'END' || !parts.length) throw 0; let n = 0; const add = [];
  for (const p of parts) {
    const [d, cid, tee, s, u] = p.split(','); if (!/^\d{4}-\d\d-\d\d$/.test(d) || !/^[-1-9a-f]{18}$/.test(s) || !/^[-0-9]{18}$/.test(u)) throw 0;
    const c = S.courses[cid] || fromCard(cid); if (!c) throw 0; S.courses[cid] = c;
    const r = blankRound(c, tee, d); r.id = 'i' + d + cid; r.players[0].s = [...s].map((x, i) => x === '-' ? null : { g: parseInt(x, 16), p: u[i] === '-' ? null : +u[i], f: null, pen: null, sand: false });
    const pl = r.players[0].s.map((x, i) => x ? i : -1).filter(i => i >= 0); if (pl.length === 9 && (pl[8] < 9 || pl[0] > 8)) { const a = pl[0]; r.holes = r.holes.slice(a, a + 9); r.players[0].s = r.players[0].s.slice(a, a + 9); }
    const g = tot2(r).g; if (S.rounds.concat(add).some(q => q.id === r.id || q.cid === cid && new Date(q.t0).toDateString() === new Date(r.t0).toDateString() && tot2(q).g === g)) continue;
    add.push(r); n++;
  }
  S.rounds.push(...add); sortRounds();
  const h = history(); add.forEach(r => { const b = h.rs.find(x => x.id === r.id).before; if (b != null) { r.players[0].hi = b; r.players[0].ch = G.courseHcp(b, r.slope, r.rating, r.par18) * (r.holes.length === 9 ? .5 : 1); } });
  put('courses'); put('rounds'); return n;
}
function openRound(r) {
  viewing = r; const h = history().rs, i = h.findIndex(x => x.id === r.id), x = h[i], q = Coach.report(x, h.slice(0, i)), li = (a, c) => a.map(t => `<li class="${c}">${esc(t)}</li>`).join(''), m = result(r);
  sheet(esc(r.cname), `<p class="soft">${new Date(r.t0).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${esc(r.tee)} tees</p><p class="lead">${esc(q.headline)}</p>${m ? `<p><b>${esc(m)}</b></p>` : ''}${summary(r)}
  ${q.split ? `<div class="card"><b>Where the shots went</b>${bars([['Long game', q.split.long], ['Putting', q.split.putt]], v => Coach.sg(v))}<p class="soft" style="margin:6px 0 0">Against par, allowing two putts a hole.</p></div>` : ''}
  <ul class="rep">${li(q.good, 'up')}${li(q.bad, 'dn')}</ul>${q.gap ? `<p class="soft">${esc(q.gap)}</p>` : ''}${q.next ? `<div class="nxt"><b>Next time</b>${esc(q.next)}</div>` : ''}${q.index ? `<p>${esc(q.index)}</p>` : ''}
  ${cardTable(r)}<div class="stack" style="margin-top:14px"><button class="big alt" data-a="editround" data-v="${esc(r.id)}">Edit scores</button><button class="big ghost" data-a="share">Share scorecard</button><button class="big ghost" data-a="delround" data-v="${esc(r.id)}">Delete round</button></div>`);
}
const bars = (rows, f) => { const mx = Math.max(1, ...rows.map(r => Math.abs(r[1]))); return rows.map(([l, v]) => `<div class="bar"><span>${l}</span><i style="width:${100 * Math.max(0, v) / mx}%"></i><b>${f(v)}</b></div>`).join(''); };
function claudeText() {
  const h = history(), c = x => x == null ? '-' : x;
  return `Here are my golf rounds from my Pin High app. Act as an honest golf coach: tell me what is really costing me shots, what has changed recently, and give me a practice plan for the next two weeks. Say where the data is too thin to be sure.\n\nEstimated handicap index: ${h.index ?? 'none yet'}\nPer hole: score/putts/fairway (H hit, L or R miss)/penalties, - means not recorded.\n\n` + h.rs.map(r => `${new Date(r.t).toLocaleDateString('en-GB')} ${r.name}: ${r.h.reduce((s, x) => s + x.g, 0)} on ${r.h.length} holes, differential ${c(r.diff)}\n` + r.h.map(x => `${x.n}(par ${x.par}) ${x.g}/${c(x.p)}/${c(x.f)}/${c(x.pen)}`).join(', ')).join('\n\n');
}
function lineChart(rows) { // rows: {t, v}
  if (rows.length < 2) return '<p class="soft">Two full rounds will start your trend.</p>';
  const W = 340, H = 170, L = 34, R = 14, T = 20, B = 26, v = rows.map(r => r.v), lo = Math.floor((Math.min(...v) - 1) / 5) * 5, hi = Math.ceil((Math.max(...v) + 1) / 5) * 5, x = i => L + i * (W - L - R) / (rows.length - 1), y = q => T + (hi - q) * (H - T - B) / (hi - lo), st = Math.ceil(rows.length / 5), tk = hi - lo > 25 ? 10 : 5;
  let g = ''; for (let q = lo; q <= hi; q += tk) g += `<path d="M${L} ${y(q)}H${W - R}" stroke="#d9ddd3"/><text x="${L - 7}" y="${y(q) + 4}" text-anchor="end">${q > 0 ? '+' : ''}${q}</text>`;
  return `<svg class="ch" viewBox="0 0 ${W} ${H}" role="img" aria-label="Score to par for each full round">${g}<path d="M${rows.map((r, i) => x(i) + ' ' + y(r.v)).join('L')}" stroke="#0f2a20" stroke-width="2.5"/>${rows.map((r, i) => `<circle cx="${x(i)}" cy="${y(r.v)}" r="${i === rows.length - 1 ? 5.5 : 4}" fill="${i === rows.length - 1 ? '#e8432e' : '#0f2a20'}" stroke="none"/>${rows.length < 9 || i === rows.length - 1 ? `<text x="${x(i)}" y="${y(r.v) - 10}" text-anchor="${i === rows.length - 1 ? 'end' : 'middle'}" style="font-weight:700;fill:#10211a">+${r.v}</text>`.replace('+-', '−') : ''}${i % st === 0 || i === rows.length - 1 ? `<text x="${x(i)}" y="${H - 6}" text-anchor="${i === rows.length - 1 ? 'end' : 'middle'}">${new Date(r.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</text>` : ''}`).join('')}</svg>`;
}
function stats() {
  viewing = null; const H = history(), past = '<button class="big ghost" data-a="pastround">Add a past round</button>';
  if (!H.rs.length) return hero('Stats') + `<p>Finish a round and you’ll get a report on it, your handicap estimate and what to practise.</p><div class="stack">${past}<button class="big ghost" data-a="imp">Import rounds from a code</button></div>`;
  const cs = [...new Map(H.rs.map(r => [r.cid, r.name]))], view = cs.some(c => c[0] === S.set.view) ? S.set.view : 'all', win = S.set.win || 'all', inC = H.rs.filter(r => view === 'all' || r.cid === view), rs = win === 'all' ? inC : inC.slice(-win), hs = Coach.holes(rs), t = Coach.totals(hs), pl = Coach.plan(rs), tr = Coach.trend(rs), pb = Coach.problems(rs);
  const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '–', n1 = x => x == null ? '–' : x.toFixed(1), k = (v, l) => `<div><b>${v}</b><small>${l}</small></div>`, ov = h => h.g - h.par;
  const full = rs.filter(r => r.h.length === 18).map(r => ({ t: r.t, v: r.h.reduce((s, h) => s + ov(h), 0), g: r.h.reduce((s, h) => s + h.g, 0) }));
  const cnt = [['Birdie or better', d => d < 0], ['Par', d => d === 0], ['Bogey', d => d === 1], ['Double', d => d === 2], ['Triple or worse', d => d > 2]].map(([l, f]) => [l, hs.filter(h => f(ov(h))).length]);
  const byC = {}; rs.forEach(r => byC[r.cid] = (byC[r.cid] || 0) + 1); const mc = Object.keys(byC).sort((a, b) => byC[b] - byC[a])[0], tb = Object.fromEntries(Coach.holeTable(rs.filter(r => r.cid === mc)).map(x => [x.n, x])), nm = Math.max(9, ...Object.keys(tb).map(Number));
  const hot = a => a == null ? '' : a <= .05 ? 'background:#cfe8c0' : `background:color-mix(in srgb,#e8432e ${Math.round(Math.min(1, a / 3) * 80)}%,#fff)${a > 2.1 ? ';color:#fff' : ''}`;
  return hero('Stats', H.index != null ? `Estimated index ${H.index}, from ${H.count} counting round${H.count > 1 ? 's' : ''}` : `${3 - H.count} more full round${H.count === 2 ? '' : 's'} for a handicap estimate`)
  + `<div class="stack">${cs.length > 1 ? `<select id="vs" aria-label="Course"><option value="all">All courses</option>${cs.map(([i, n]) => `<option value="${esc(i)}" ${i === view ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>` : ''}<div class="seg">${[['5', 'Last 5'], ['10', 'Last 10'], ['all', 'All rounds']].map(([v, l]) => `<button data-a="win" data-v="${v}" class="${win === v ? 'on' : ''}" aria-pressed="${win === v}">${l}</button>`).join('')}</div></div>
  <h2>What to work on</h2>${pl.items.length ? pl.items.map((x, i) => `<div class="card pri"><div class="ph"><span class="no">${i + 1}</span><b>${esc(x.title)}</b>${x.rough ? '' : `<span class="sv">${x.save.toFixed(1)}<small>shots a round</small></span>`}</div><p>${esc(x.why)}</p><p>${esc(x.do)}</p><p class="tg"><b>Target:</b> ${esc(x.target)}</p></div>`).join('') + '<p class="soft">Shots a round is the most each could save per 18 holes. They overlap, so don’t add them up.</p>' : `<p>${esc(pl.need || 'No single weakness stands out in these rounds.')}</p>`}
  ${pl.gaps && pl.gaps.length ? `<div class="note"><span>You rarely record ${esc(Coach.list(pl.gaps))}. Add ${pl.gaps.length > 1 ? 'them' : 'those'} as you play and this advice gets sharper.</span></div>` : ''}
  <h2>Score to par</h2><div class="card">${lineChart(full)}</div>
  <div class="kp">${k(full.length ? n1(full.reduce((s, f) => s + f.g, 0) / full.length) : '–', 'Average, 18')}${k(full.length ? Math.min(...full.map(f => f.g)) : '–', 'Best')}${k(n1(t.putts), 'Putts per 18')}${k(pct(t.girN, t.pt), 'Greens hit')}${k(t.missed ? `${t.saves}/${t.missed}` : '–', 'Saves')}${k(n1(t.three), 'Three-putts')}${k(pct(t.fwHit, t.fw), 'Fairways')}${k(n1(t.pen), 'Penalties')}${k(n1(t.blow == null ? null : t.blowN / t.n * 18), 'Triples or worse')}</div>
  <h2>Long game or putting?</h2><div class="card">${t.pt ? bars([['Long game', t.long], ['Putting', t.putts - 36]], Coach.sg) : ''}<p class="soft" style="margin:8px 0 0">${esc(tr.text)}${t.pt ? ' Bars show shots over par per 18 holes, allowing two putts a hole. Long first putts are partly the long game’s fault.' : ''}</p></div>
  <h2>Hole by hole</h2><p class="soft">${esc(rs.find(r => r.cid === mc).name)}, average against par.</p><div class="hm">${Array.from({ length: nm > 9 ? 18 : 9 }, (_, i) => { const x = tb[i + 1]; return `<div style="${hot(x && x.avg)}"><small>${i + 1}</small><b>${x ? (x.avg > .049 ? '+' : '') + x.avg.toFixed(1).replace('-', '−') : '–'}</b></div>`; }).join('')}</div>
  ${pb.length ? `<h2>Problem holes</h2><div class="card">${pb.map(x => `<div class="row"><span class="g"><b>Hole ${x.n}, par ${x.par}${cs.length > 1 && view === 'all' ? `, ${esc(x.name.replace(/ Golf Club$/, ''))}` : ''}</b><span class="soft">Double or worse ${x.doubles} times in ${x.plays}.${x.long == null ? '' : x.long >= x.putts - 2 ? ` Mostly getting there: ${Coach.sg(x.long)}.` : ` Mostly putting: ${x.putts.toFixed(1)} a time.`}</span></span><b class="pn">+${x.avg.toFixed(1)}</b></div>`).join('')}</div>` : ''}
  <h2>Your scores</h2><div class="card">${bars(cnt, v => pct(v, hs.length))}</div>
  <div class="kp">${[3, 4, 5].map(p => { const a = hs.filter(h => h.par === p); return k(a.length ? (a.reduce((s, h) => s + h.g, 0) / a.length).toFixed(1) : '–', 'Par ' + p + ' average'); }).join('')}</div>
  ${t.fw ? `<h2>Tee shots</h2><div class="card">${bars([['Left', t.fwL], ['Hit', t.fwHit], ['Right', t.fwR]], v => pct(v, t.fw))}</div>` : ''}
  <h2>Round reports</h2><div class="card">${[...inC].reverse().map(r => `<button class="row" data-a="round" data-v="${esc(r.id)}"><span class="g"><b>${esc(r.name)}</b><span class="soft">${new Date(r.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}, ${r.h.length} holes${r.diff != null ? `, played to ${r.diff}` : ''}</span></span><b class="pn">${r.h.reduce((s, h) => s + h.g, 0)}</b></button>`).join('')}</div>
  <div class="stack">${past}<button class="big alt" data-a="forclaude">Copy my stats for Claude</button></div>
  <p class="soft" style="margin-top:14px">The index follows the WHS sums but isn’t official: only scores submitted through your club or England Golf count. Short rounds use an estimated rating.</p>`;
}
function tot2(r) { const v = viewing; viewing = r; const o = tot(r, 0); viewing = v; return o; }

// ---------- bag, settings ----------
function bag() {
  return hero('Bag', 'Distances in ' + (S.set.unit === 'yd' ? 'yards' : 'metres')) + `<p class="soft">Starting numbers are generic. Set yours, or track 3 shots with a club and its median takes over.</p><div class="card">${clubs2().map((c, i) => `<div class="row"><button class="sw" role="switch" aria-label="${esc(c.n)} in bag" aria-checked="${c.on}" data-a="club" data-v="${i}"></button><span class="g"><b>${esc(c.n)}</b><span class="soft">${c.k >= 3 ? `Tracked: ${uy(c.avg)} from ${c.k} shots` : c.k ? `${c.k} of 3 shots tracked` : ''}</span></span><input data-c="${i}" aria-label="${esc(c.n)} distance" inputmode="numeric" value="${c.y ? uy(c.y) : ''}" style="width:78px;text-align:center"><button class="x" data-a="delclub" data-v="${i}" aria-label="Remove ${esc(c.n)}">${ic('x')}</button></div>`).join('')}</div><form class="card two" data-f="club"><input id="cn" placeholder="Add a club" aria-label="New club name"><button class="big sm alt" style="width:100%">Add</button></form>`;
}
const clubs2 = () => { const m = Object.fromEntries(clubs().map(c => [c.n, c])); return S.bag.map(b => m[b.n] || { ...b, k: 0, avg: b.y }); };
function settings() {
  const sw = (k, t, d) => `<div class="row"><span class="g"><b>${t}</b><span class="soft">${d}</span></span><button type="button" class="sw" role="switch" aria-label="${t}" aria-checked="${S.set[k]}" data-a="flip" data-v="${k}"></button></div>`;
  sheet('Settings', `<div class="stack"><div class="two"><label>Your name<input data-s="name" value="${esc(S.set.name)}"></label><label>Handicap index<input data-s="hi" inputmode="decimal" value="${S.set.hi ?? ''}" placeholder="Blank if none"></label></div>
  <div class="seg"><button data-a="unit" data-v="yd" class="${S.set.unit === 'yd' ? 'on' : ''}">Yards</button><button data-a="unit" data-v="m" class="${S.set.unit === 'm' ? 'on' : ''}">Metres</button></div>
  <div class="card">${sw('comp', 'Competition mode', 'New rounds hide slope, wind and club advice')}${sw('auto', 'Move holes automatically', 'When you walk onto the next tee')}${sw('arcs', 'Distance rings', '100, 150 and 200 from the green')}</div>
  <p class="soft">Everything is saved on this phone only. Export a backup now and then.</p><button class="big sm ghost" style="width:100%" data-a="imp">Import rounds from a code</button><div class="two"><button class="big sm alt" style="width:100%" data-a="export">Export backup</button><label class="big sm ghost" style="width:100%;color:var(--ink)">Restore<input type="file" accept=".json,application/json" data-import style="display:none"></label></div>
  <p class="soft">Plays-like uses rules of thumb: slope one for one, 1% per mph of headwind, 0.5% per mph of tailwind, and 0.1% per °F away from 70°F. Heights come from open terrain data and can be a few yards out.</p></div>`);
}
async function exportAll() {
  const blob = new File([JSON.stringify({ app: 'pinhigh', v: 1, set: S.set, bag: S.bag, rounds: S.rounds, courses: S.courses, live: S.live })], `pin-high-${new Date().toLocaleDateString('en-CA')}.json`, { type: 'application/json' });
  try { if (navigator.canShare && navigator.canShare({ files: [blob] })) return void await navigator.share({ files: [blob] }); } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = blob.name; a.click();
}

// ---------- actions ----------
const sure = {}; // two taps for anything that can't be undone
function twice(el, k, msg, fn) { if (sure[k] && Date.now() - sure[k] < 4000) { delete sure[k]; fn(); } else { sure[k] = Date.now(); el.textContent = msg; } }
const A = {
  tab: v => go(v), close: closeSheet, settings, near, setup, edit,
  add: async (v, el) => { const f = found[+v]; if (!S.courses[f.id]) { showFound(`Downloading ${esc(f.name)}…`); const c = fromCard(f.id) || { id: f.id, name: f.name, at: f.at, bbox: f.bbox, holes: [], tees: [], feats: [], mapped: 0 }; try { await fetchCourse(c); } catch { return showFound('Download failed. The map server may be busy: wait 30 seconds and try again.'); } toast(c.mapped ? `${c.mapped} greens mapped` : 'No holes mapped here yet. You can place greens yourself.'); render(); } setup(f.id); },
  refetch: async (v, el) => { el.textContent = 'Downloading…'; try { await fetchCourse(S.courses[v]); toast(`${S.courses[v].mapped} greens mapped`); render(); edit(v); } catch { el.textContent = 'Failed. Try again in 30 seconds'; } },
  addtee: v => { const c = S.courses[v]; c.tees.push({ name: 'New tee', rating: null, slope: null, y: c.tees[0].y.slice() }); put('courses'); edit(v); },
  delcourse: (v, el) => { if (S.live && S.live.cid === v) return toast('Finish your round here first'); twice(el, 'c' + v, 'Tap again to remove', () => { delete S.courses[v]; put('courses'); go('home'); }); },
  flip: (v, el) => { S.set[v] = !S.set[v]; el.setAttribute('aria-checked', S.set[v]); put('set'); draw(); },
  unit: v => { S.set.unit = v; put('set'); render(); settings(); },
  prev: () => setHole(S.live.h - 1), next: () => setHole(S.live.h + 1), hole: v => { closeSheet(); setHole(+v); },
  holes: () => sheet('Go to hole', `<div style="display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px">${S.live.holes.map((h, i) => `<div class="pick"><button data-a="hole" data-v="${i}" class="${i === S.live.h ? 'on' : ''}">${h.n}<small>${S.live.players[0].s[i] ? S.live.players[0].s[i].g : 'par ' + h.par}</small></button></div>`).join('')}</div><button class="big ghost" style="margin-top:14px" data-a="place">Re-place this green and tee</button>`),
  center: () => { target = null; greenView = false; draw(); frame(); }, green: () => { if (!hole().green) return; greenView = !greenView; draw(); frame(); },
  sat: () => { S.set.sat = !S.set.sat; put('set'); drawCourse(); }, place: () => { closeSheet(); placing = 'green'; draw(); if (map && map.ready && !hole().green) map.easeTo({ center: gps && G.dist(gps.p, course().at) < 5000 ? gps.p : course().at, zoom: 16 }); },
  wx: () => { const w = wind(), h = hole(), c = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']; getWind(); if (!w) return toast('No recent weather. It needs a signal.'); const rl = h.line && h.green ? (w.from - G.bearing(h.line[0], h.green.c) + 540) % 360 - 180 : null, d = rl == null ? '' : Math.abs(rl) < 45 ? 'into you' : Math.abs(rl) > 135 ? 'helping' : rl > 0 ? 'off the right' : 'off the left';
    sheet('Weather', `<div class="kp"><div><b>${Math.round(w.mph)}</b><small>mph from ${c[Math.round(w.from / 45) % 8]}</small></div><div><b>${Math.round(w.gust)}</b><small>mph gusts</small></div><div><b>${Math.round(w.c)}°</b><small>Celsius</small></div></div><p>${d && !S.live.comp ? `On this hole the wind is ${d}. ` : ''}Highest chance of rain in the next 4 hours: ${w.rain}%.</p><p class="soft">Weather by Open-Meteo.</p>`); },
  why: () => sheet('Club choice', `<div class="card">${clubs().filter(c => c.avg).map(c => `<div class="row"><span class="g"><b>${esc(c.n)}</b><span class="soft">${c.k >= 3 ? `median of ${c.k} tracked shots` : 'your bag number'}</span></span><b>${uy(c.avg)}</b></div>`).join('')}</div><p class="soft">The suggestion is the club whose distance is closest to the plays-like number. It doesn’t know your lie.</p>`),
  shot: () => { const l = S.live; if (!gps || gps.acc > 40) { startGPS(); return toast('Waiting for a good GPS fix'); }
    if (l.track) { const y = Math.round(G.dist(l.track.p, gps.p) * G.YD); if (y < 5) return toast('Walk to your ball first, then mark it'); l.shots.push({ club: l.track.club, h: l.track.h, y, a: l.track.p, b: gps.p }); const c = l.track.club; l.track = null; put('live'); toast(`${c}: ${uy(y)} ${un()}`); return draw(); }
    sheet('Which club?', `<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px">${S.bag.filter(b => b.on && b.y).map(b => `<div class="pick"><button data-a="hit" data-v="${esc(b.n)}">${esc(b.n)}</button></div>`).join('')}</div><p class="soft" style="margin-top:12px">Stand at your ball, choose the club, hit, then mark the ball when you reach it. ${l.shots.length ? '' : 'Partial shots skew your averages, so track full swings.'}</p>${l.shots.length ? `<button class="big ghost" data-a="undoshot">Delete last shot (${esc(l.shots.at(-1).club)}, ${uy(l.shots.at(-1).y)})</button>` : ''}`); },
  hit: v => { if (!gps) return toast('Waiting for GPS'); S.live.track = { club: v, p: gps.p, h: S.live.h }; put('live'); closeSheet(); draw(); }, undoshot: () => { S.live.shots.pop(); put('live'); closeSheet(); draw(); },
  score: () => { sd = ed = null; scoreSheet(); },
  sc: (v, el) => { const o = sd[+el.dataset.p], k = el.dataset.k; o[k] = k === 'f' ? (o.f === v ? null : v) : k === 'sand' ? v === 'true' : +v; if (o.p != null && o.g && o.p >= o.g) o.p = k === 'p' ? (o.g = o.p + 1, o.p) : o.g - 1; scoreSheet(); },
  more: (v, el) => { const o = sd[+el.dataset.p], lo = Math.max(1, E().r.holes[E().i].par - 2); o.g = Math.min(15, Math.max((o.g || 0) + 1, lo + 6)); scoreSheet(); },
  savescore: () => { if (ed) { const { r, i } = ed; r.players.forEach((p, k) => { p.s[i] = sd[k].g ? sd[k] : null; }); put('rounds'); sd = null; if (i < r.holes.length - 1) { ed = { r, i: i + 1 }; scoreSheet(); $('#sheet').scrollTop = 0; } else { ed = null; go('stats'); openRound(r); } return; }
    const l = S.live; l.players.forEach((p, i) => { p.s[l.h] = sd[i].g ? sd[i] : null; }); l.track = null; sd = null; put('live'); closeSheet(); if (l.h < l.holes.length - 1) setHole(l.h + 1); else go('card'); },
  finish: (v, el) => { const r = S.live, miss = r.players[0].s.filter(s => !s).length; const end = () => { r.t1 = Date.now(); delete r.track; S.rounds.unshift(r); S.live = null; put('rounds'); put('live'); lastWalk = null; if (lock) lock.release().catch(() => {}); go('stats'); openRound(r); toast('Round saved'); }; miss ? twice(el, 'fin', `${miss} hole${miss > 1 ? 's' : ''} blank. Tap again to finish`, end) : end(); },
  discard: (v, el) => twice(el, 'dis', 'Tap again to delete this round', () => { S.live = null; put('live'); go('home'); }),
  share: () => share(shareText(S0()), 'Scorecard'),
  round: v => openRound(S.rounds.find(r => r.id === v)),
  editround: v => { ed = { r: S.rounds.find(r => r.id === v), i: 0 }; sd = null; $('#sheet').scrollTop = 0; scoreSheet(); },
  win: v => { S.set.win = v; put('set'); render(); }, forclaude: async () => { try { await navigator.clipboard.writeText(claudeText()); toast('Copied. Paste it into a Claude chat.'); } catch { toast('Copying was blocked. Try again.'); } },
  pastround: () => { const cs = Object.values(S.courses); sheet('Add a past round', `<form class="stack" data-f="past"><label>Course<select id="pc">${cs.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select></label><label>Tee<select id="pt"></select></label><label>Date<input type="date" id="pd" value="${new Date().toLocaleDateString('en-CA')}"></label><button class="big">Enter scores</button><p class="soft">Course not listed? Find it on Home first.</p></form>`); pastTees(); },
  imp: () => sheet('Import rounds', `<form class="stack" data-f="imp"><p>Paste a Pin High code. It adds rounds and never replaces what’s here.</p><input id="ic" placeholder="Starts with PH1" aria-label="Import code" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="big">Import</button></form>`),
  delround: (v, el) => twice(el, 'r' + v, 'Tap again to delete', () => { S.rounds = S.rounds.filter(r => r.id !== v); put('rounds'); viewing = null; go('stats'); }),
  club: v => { S.bag[+v].on = !S.bag[+v].on; put('bag'); render(); }, delclub: (v, el) => { S.bag.splice(+v, 1); put('bag'); render(); }, export: exportAll
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { if (b.dataset.a === 'tab' || b.dataset.a === 'close') viewing = null; A[b.dataset.a](b.dataset.v, b); } });
document.addEventListener('submit', e => { e.preventDefault(); const f = e.target, v = f.dataset.v;
  if (f.dataset.f === 'search') { document.activeElement.blur(); const q = $('#q').value.trim(); if (q) search(q); }
  if (f.dataset.f === 'start') start(v);
  if (f.dataset.f === 'imp') { try { const n = importCode($('#ic').value); go('stats'); toast(n ? `${n} round${n > 1 ? 's' : ''} added` : 'Those rounds are already here'); } catch { toast('That code isn’t complete. Copy all of it and try again.'); } }
  if (f.dataset.f === 'past') { const c = S.courses[$('#pc').value], d = $('#pd').value; if (!d) return toast('Pick the date you played'); const r = blankRound(c, $('#pt').value, d); S.rounds.push(r); sortRounds(); put('rounds'); ed = { r, i: 0 }; sd = null; $('#sheet').hidden = true; scoreSheet(); }
  if (f.dataset.f === 'club') { const n = $('#cn').value.trim(); if (n && !S.bag.some(b => b.n === n)) { S.bag.push({ n, y: 100, on: true }); S.bag.sort((a, b) => b.y - a.y); put('bag'); render(); } }
  if (f.dataset.f === 'course') { const c = S.courses[v], si = c.holes.map((h, i) => num($('#s' + i).value)); if (c.holes.length === 18 && new Set(si).size !== 18) return toast('Each stroke index 1 to 18 must appear once');
    c.holes.forEach((h, i) => { h.par = num($('#p' + i).value) || h.par; h.si = si[i] || h.si; }); c.tees.forEach((t, k) => { t.name = $('#tn' + k).value.trim() || t.name; t.rating = num($('#tr' + k).value); t.slope = num($('#ts' + k).value); t.y = c.holes.map((h, i) => num($(`#y${k}_${i}`).value) || 0); }); c.check = c.guess = false; put('courses'); closeSheet(); toast('Card saved'); render(); }
});
document.addEventListener('change', e => { const t = e.target; if (t.id === 'pc') pastTees(); if (t.id === 'vs') { S.set.view = t.value; put('set'); render(); }
  if (t.dataset.s) { S.set[t.dataset.s] = t.dataset.s === 'hi' ? num(t.value) : t.value.trim() || 'Me'; put('set'); if (tab !== 'play') render(); }
  if (t.dataset.c) { const y = num(t.value) || 0; S.bag[+t.dataset.c].y = Math.round(S.set.unit === 'yd' ? y : y * G.YD); put('bag'); }
  if ('import' in t.dataset && t.files[0]) t.files[0].text().then(x => { const d = JSON.parse(x); if (d.app !== 'pinhigh' || !Array.isArray(d.rounds) || !d.courses) throw 0; for (const k of ['set', 'bag', 'rounds', 'courses', 'live']) save(k, d[k]); location.reload(); }).catch(() => toast('That isn’t a Pin High backup'));
});
render();
loadUK().then(() => { if (tab === 'home' && $('#sheet').hidden && !($('#q') && $('#q').value)) render(); });
if ('serviceWorker' in navigator) { navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.ready.then(r => { if (navigator.onLine) r.active.postMessage('check'); }); }
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
