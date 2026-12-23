/* Pin High: turns saved rounds into reports and practice priorities. No DOM, no network.
   A round here is {id, t, cid, name, h:[{n, par, si, g, p, f, pen}], diff, before, after, count}, oldest first.
   Only holes that were played are in h. p, f and pen are null when they weren't recorded. */
(function (root) {
  const sum = a => a.reduce((x, y) => x + y, 0), avg = a => a.length ? sum(a) / a.length : null, r1 = x => Math.round(x * 10) / 10;
  const over = h => h.g - h.par, list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  const s = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, sg = x => (x = r1(x)) > 0 ? '+' + x : x < 0 ? '−' + -x : 'level';
  const holes = rs => rs.flatMap(r => r.h.map(h => ({ ...h, cid: r.cid, r })));
  const gir = h => h.p != null && h.g - h.p <= h.par - 2;

  function totals(hs) {
    const pt = hs.filter(h => h.p != null), miss = pt.filter(h => !gir(h)), fw = hs.filter(h => h.par > 3 && h.f), pn = hs.filter(h => h.pen != null), per = (x, n) => n ? x / n * 18 : null;
    return {
      n: hs.length, over: per(sum(hs.map(over)), hs.length), pt: pt.length, gir: pt.length ? pt.filter(gir).length / pt.length : null, girN: pt.filter(gir).length,
      putts: per(sum(pt.map(h => h.p)), pt.length), three: per(pt.filter(h => h.p >= 3).length, pt.length), long: per(sum(pt.map(h => h.g - h.p - (h.par - 2))), pt.length),
      saves: miss.filter(h => h.g <= h.par).length, missed: miss.length, fw: fw.length, fwHit: fw.filter(h => h.f === 'H').length, fwL: fw.filter(h => h.f === 'L').length, fwR: fw.filter(h => h.f === 'R').length,
      pen: pn.length ? per(sum(pn.map(h => h.pen)), pn.length) : null, blow: per(sum(hs.map(h => Math.max(0, over(h) - 2))), hs.length), blowN: hs.filter(h => over(h) > 2).length
    };
  }
  // One row per hole you've played, with how it compares with your usual hole of that par.
  function holeTable(rs) {
    const hs = holes(rs), M = {}, base = {};
    for (const p of [3, 4, 5, 6]) base[p] = avg(hs.filter(h => h.par === p).map(over)) || 0;
    for (const h of hs) (M[h.cid + '/' + h.n] = M[h.cid + '/' + h.n] || { cid: h.cid, name: h.r.name, n: h.n, par: h.par, si: h.si, all: [] }).all.push(h);
    return Object.values(M).map(x => { const pt = x.all.filter(h => h.p != null); return { ...x, plays: x.all.length, avg: avg(x.all.map(over)), best: Math.min(...x.all.map(h => h.g)), extra: avg(x.all.map(over)) - base[x.par], doubles: x.all.filter(h => over(h) >= 2).length, long: avg(pt.map(h => h.g - h.p - (h.par - 2))), putts: avg(pt.map(h => h.p)) }; });
  }
  const problems = rs => holeTable(rs).filter(x => x.plays >= 3 && x.avg > .05 && x.extra >= .15).sort((a, b) => b.extra - a.extra).slice(0, 5);

  function report(r, prev) {
    const t = totals(r.h), good = [], bad = [], ov = sum(r.h.map(over)), g = sum(r.h.map(h => h.g)), k = r.h.length, out = { good, bad };
    if (!k) return { headline: 'No scores entered.', good, bad, next: null };
    const pd = prev.filter(q => q.diff != null).map(q => q.diff), pa = totals(holes(prev));
    // Headline: how it compared, on the fairest measure we have
    const what = `${g} for ${k === 18 ? '18 holes' : s(k, 'hole')}, ${ov > 0 ? ov + ' over par' : ov ? -ov + ' under par' : 'level par'}.`;
    if (r.diff != null && pd.length) { const lo = Math.min(...pd), hi = Math.max(...pd), d = r.diff - avg(pd); out.headline = `${what} ${r.diff < lo ? 'Your best round so far once course difficulty is taken into account' : r.diff > hi ? 'Your toughest day so far once course difficulty is taken into account' : Math.abs(d) < 1.5 ? 'About your usual level' : d < 0 ? 'Better than your usual' : 'Below your usual'}: you played to ${r1(r.diff)}, against an average of ${r1(avg(pd))}.`; }
    else out.headline = `${what} ${r.diff != null ? `You played to ${r1(r.diff)}.` : 'Too short or no course rating, so it counts for stats but not your handicap.'}`;
    // Index movement
    if (r.after != null && r.before != null) { const m = r1(r.after - r.before); out.index = m === 0 ? `Your index stays at ${r.after}.` : `Your index goes from ${r.before} to ${r.after}.` + (m > 0 && r.count >= 4 && r.count <= 7 ? ' That rise is mostly the rules, not this round: the allowance for having only a few scores shrinks as you add more.' : ''); }
    else if (r.after != null) out.index = `This gives you your first estimated index: ${r.after}.`;
    // Nines
    const a = r.h.filter(h => h.n <= 9), b = r.h.filter(h => h.n > 9);
    if (a.length === 9 && b.length === 9) { const x = sum(a.map(over)), y = sum(b.map(over)); if (Math.abs(x - y) >= 4) (x > y ? good : bad).push(x > y ? `Strong finish: ${sg(y)} on the back nine after ${sg(x)} going out.` : `It slipped after the turn: ${sg(x)} on the front nine, ${sg(y)} on the back.`); }
    // Big numbers
    const blow = r.h.filter(h => over(h) > 2), dbl = r.h.filter(h => over(h) === 2);
    if (blow.length) bad.push(`${s(blow.length, 'hole')} at triple bogey or worse (${list(blow.map(h => h.n))}) cost ${sum(blow.map(over))} of your ${ov} shots over par.`);
    else if (k >= 9) good.push(dbl.length ? 'No triple bogeys or worse.' : 'Nothing worse than a bogey all day.');
    const pars = r.h.filter(h => over(h) <= 0); if (pars.length) good.push(`${s(pars.length, 'hole')} in par or better: ${list(pars.map(h => h.n))}.`);
    // Putting and greens
    const pt = r.h.filter(h => h.p != null);
    if (pt.length === k) {
      const p = sum(pt.map(h => h.p)), three = pt.filter(h => h.p >= 3), lg = ov - (p - 2 * k);
      out.split = { long: lg, putt: p - 2 * k, putts: p, gir: pt.filter(gir).length, k };
      if (three.length) bad.push(`${s(three.length, 'three-putt')}${three.some(h => h.p > 3) ? ' or worse' : ''} (${list(three.map(h => h.n))}), ${p} putts in all.`); else if (k >= 9) good.push(`No three-putts, ${p} putts in all.`);
      if (pa.pt >= 27 && k >= 9 && t.gir >= pa.gir + .08) good.push(`${pt.filter(gir).length} greens in regulation, better than your usual ${r1(pa.gir * k)}.`);
    } else out.gap = pt.length ? 'Putts are missing on some holes, so this can’t split long game from putting.' : 'No putts recorded, so this can’t tell whether shots went in the long game or on the greens. You can still add them with Edit scores.';
    if (sum(r.h.map(h => h.pen || 0))) bad.push(`${s(sum(r.h.map(h => h.pen || 0)), 'penalty shot')} on ${list(r.h.filter(h => h.pen).map(h => h.n))}.`);
    // Against your own record on these holes
    const T = Object.fromEntries(holeTable(prev).filter(x => x.plays >= 2).map(x => [x.cid + '/' + x.n, x])), cmp = r.h.map(h => { const x = T[r.cid + '/' + h.n]; return x ? { h, d: over(h) - x.avg, x } : null; }).filter(Boolean);
    const up = cmp.filter(c => c.d <= -1).sort((x, y) => x.d - y.d)[0]; if (up) good.push(`Hole ${up.h.n}: a ${up.h.g}, where you’d averaged ${r1(up.x.avg + up.h.par)}.`);
    const same = cmp.filter(c => over(c.h) >= 2 && c.x.avg >= 1.8).map(c => c.h.n); if (same.length) bad.push(`${same.length > 1 ? 'Holes' : 'Hole'} ${list(same)} caught you out again.`);
    // One thing for next time
    const three = pt.filter(h => h.p >= 3).length, waste = sum(blow.map(h => over(h) - 2));
    out.next = waste >= 2 && waste >= three ? `Cap the damage: once you’re in trouble, take the shot that gets you back in play. Turning those triples or worse into doubles would have saved ${waste}.` : three >= 2 ? `Think only about distance on long putts. One putt fewer on each three-putt would have saved ${three}.` : out.split && out.split.long > out.split.putt + 4 ? 'Take one more club into greens and aim for the middle. Most of your shots went getting there.' : !pt.length ? 'Put putts and fairways in as you go. Two taps a hole is enough to show what to practise.' : 'Same again. No single leak stood out.';
    return out;
  }

  // What to work on, ranked by shots it could save per 18 holes in your recent golf.
  function plan(rs) {
    const rec = rs.slice(-10), hs = holes(rec), t = totals(hs), P = []; if (hs.length < 27) return { items: [], need: 'Play a couple more rounds and your priorities appear here.' };
    const bl = hs.filter(h => over(h) > 2), by = {}; bl.forEach(h => { const k = h.cid + '/' + h.n; (by[k] = by[k] || { h, c: 0 }).c++; });
    const rep = Object.values(by).filter(x => x.c > 1).sort((a, b) => b.c - a.c).slice(0, 3), many = new Set(rec.map(r => r.cid)).size > 1;
    if (t.blow >= .7) P.push({ k: 'big', save: t.blow, title: 'Cut out the big numbers', why: `You’ve had ${s(bl.length, 'hole')} at triple bogey or worse in ${s(rec.length, 'round')}.${rep.length ? ` Repeat offenders: ${list(rep.map(x => `hole ${x.h.n}${many ? ' at ' + x.h.r.name.replace(/ (Castle )?Golf Club$/, '') : ''} (${x.c} times)`))}.` : ''}`, do: 'From trouble, play the shot that gets back on the fairway, even sideways. On the repeat offenders, plan for a bogey: hit the club you trust off the tee and lay up short of the hazard.', target: 'No more than one triple a round.' });
    if (t.pt >= 27 && t.three >= .8) P.push({ k: 'putt', save: t.three, title: 'Fewer three-putts', why: `You average ${r1(t.three)} three-putts and ${r1(t.putts)} putts per 18 holes.`, do: 'Practise pace, not line. Putt three balls each from 10, 15 and 20 paces, and don’t move on until all three finish within a putter’s length. Do it for ten minutes before you play.', target: 'One three-putt a round or fewer.' });
    if (t.pt >= 27 && t.missed >= 12) { const rate = t.saves / t.missed, sv = .15 * t.missed / t.pt * 18; if (rate < .35) P.push({ k: 'short', save: sv, title: 'Save more missed greens', why: `You miss ${Math.round(100 * (1 - t.gir))}% of greens and still make par on ${t.saves} of ${t.missed}.`, do: 'Pick one chipping club and one landing spot a pace onto the green. Drop ten balls in different lies and count how many you hole out in two.', target: `Par from ${Math.round(100 * (rate + .15))}% of missed greens, up from ${Math.round(100 * rate)}%.` }); }
    if (t.pen != null && t.pen >= 1) P.push({ k: 'pen', save: t.pen, title: 'Keep the ball in play', why: `Penalties cost you ${r1(t.pen)} shots per 18 holes.`, do: 'Where there’s water or out of bounds in range, take the club that can’t reach it.', target: 'One penalty a round or fewer.' });
    if (t.fw >= 25) { const m = t.fwL + t.fwR, side = t.fwL >= 2 * t.fwR ? 'left' : t.fwR >= 2 * t.fwL ? 'right' : ''; if (t.fwHit / t.fw < .45 && m) P.push({ k: 'tee', save: .8, rough: true, title: side ? `Fix the miss to the ${side}` : 'Hit more fairways', why: `You hit ${t.fwHit} of ${t.fw} fairways${side ? `, and ${side === 'left' ? t.fwL : t.fwR} of your ${m} misses go ${side}` : ''}.`, do: side ? `Tee up on the ${side} side of the box and aim away from the trouble. If the pattern holds, it’s worth one lesson on it.` : 'Take the club you hit straightest on tight holes, even if it leaves a longer second.', target: 'Half your fairways.' }); }
    const items = P.sort((a, b) => b.save - a.save).slice(0, 3), gaps = [];
    if (t.fw < hs.filter(h => h.par > 3).length * .4) gaps.push('fairways'); if (t.pen == null || hs.filter(h => h.pen != null).length < hs.length * .4) gaps.push('penalties'); if (t.pt < hs.length * .7) gaps.push('putts');
    return { items, gaps, rounds: rec.length, holes: hs.length };
  }
  // Is it the long game or the putting that's moving? Needs putts on every hole of 9+ hole rounds.
  function trend(rs) {
    const d = rs.filter(r => r.h.length >= 9 && r.h.every(h => h.p != null)).map(r => { const t = totals(r.h); return { r, long: t.long, putt: t.putts - 36 }; });
    if (d.length < 4) return { d, text: d.length ? `${s(4 - d.length, 'more round')} with putts on every hole will show whether your long game or putting is improving.` : 'Record putts on every hole to split your score into long game and putting.' };
    const n = Math.floor(d.length / 2), e = d.slice(0, n), l = d.slice(-n), dl = avg(l.map(x => x.long)) - avg(e.map(x => x.long)), dp = avg(l.map(x => x.putt)) - avg(e.map(x => x.putt)), w = x => Math.abs(x) < .5 ? 'about the same' : `${r1(Math.abs(x))} shots ${x < 0 ? 'better' : 'worse'}`;
    return { d, text: `Your last ${n} rounds against the ${n} before: long game ${w(dl)}, putting ${w(dp)}, per 18 holes.${d.length < 8 ? ' That’s a small sample, so treat it as a hint.' : ''}` };
  }
  const api = { totals, holeTable, problems, report, plan, trend, holes, r1, sg, list };
  if (typeof module !== 'undefined') module.exports = api; else root.Coach = api;
})(this);
