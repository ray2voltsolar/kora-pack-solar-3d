// ============================================================================
//  BALANCE OF SYSTEM — the routes of site.BOS made buildable. Pure maths in the BUILDING frame, points [u, v, z]; used by bos.js and
//  by the check in bos-route-check.js. Every plan position comes from site.BOS; added here are only the bends round gutters and
//  roof edges, and the places where people step over a tray. Allowances in metres are assumed.
// ============================================================================
const xyz = ({ u, v, z }) => [u, v, z];
const near = (a, b, e = .05) => Math.abs(a - b) < e;

/** Level of the roof sheet at (u, v), the verandah roof of the front building included; null beside the roofs. */
export function sheetZ(site, u, v) {
  const [x, y] = site.b2p(u, v), z = site.roofZAt(x, y), f = site.BUILDING.front, q = f.verandah;
  if (z !== null || u < f.u0 || u > f.u1 || v < f.v0 || v > f.v1) return z;
  const edge = Math.min(u - f.u0, f.u1 - u, v - f.v0, f.v1 - v) / q.depth;
  return q.edgeTopZ + (q.innerZ - q.edgeTopZ) * Math.min(1, edge);
}

/** Level people walk on at (u, v): the ground, or the concrete floors that lie on it under the western lean-tos and along the loading side (levels as built, assumed). */
export function floorZ(site, u, v) {
  const { main, westLeanTos } = site.BUILDING, west = main.u0 - u, ground = site.groundZ(u, v);
  if (westLeanTos.some((l) => v > l.v0 && v < l.v1 && west > 0 && u > l.u0 - .25)) return Math.max(ground, .036);
  return u > main.u1 && u < main.u1 + 2 && v < main.v1 - 1 ? Math.max(ground, .081) : ground;
}

/** The way from the main roof over the eave gutter to the wall below: [out over the gutter, below it, on the wall]; `off` = distance from the wall. */
function roundGutter(site, sign, v, z, off) {
  const r = site.BUILDING.roof, u = r.u1 + r.gutter.width + .12, low = r.eaveZ - r.gutter.depth;
  return [[sign * u, v, z], [sign * u, v, low - .06], [sign * (r.u1 + off), v, low - .36]];
}

/**
 * Visible runs of the DC trays: [{ id, serves, width, points, out }], `out` = direction out of the wall where a run starts on one.
 * Buried parts are left out (see buriedRoutes).
 */
export function dcRuns(site) {
  const runs = [];
  for (const tray of site.BOS.dcTrays) {
    const points = tray.route.map(xyz);                                    // the data holds every bend, gable edge and gutter included
    const base = { id: tray.id, serves: tray.serves, width: tray.width }, buried = points.map((p) => p[2] < 0);
    if (!buried.includes(true)) { runs.push({ ...base, points }); continue; }
    const first = buried.indexOf(true), last = buried.lastIndexOf(true), down = points.slice(0, first), up = points.slice(last + 1), foot = (p) => [p[0], p[1], floorZ(site, p[0], p[1]) + .03];
    down[down.length - 1] = foot(down.at(-1)); up[0] = foot(up[0]);
    const normal = site.INVERTER_STATIONS.find((s) => s.id === tray.serves).normalB;
    runs.push({ ...base, points: down }, { ...base, points: up, out: [...normal, 0] });
  }
  // A run that ends on another tray joins it: the length they would share is drawn once.
  for (const run of runs) for (const other of runs) {
    const end = run.points.at(-1), before = run.points.at(-2);
    if (other === run || !near(end[1], before[1])) continue;
    const leg = other.points.findIndex((p, i) => i && near(p[1], end[1]) && near(other.points[i - 1][1], end[1]) && Math.abs(p[2] - end[2]) < .1);
    if (leg > 0) end[0] = other.points[leg - 1][0] - Math.sign(end[0] - before[0]) * (other.width / 2 + .01);
  }
  return runs;
}

/** Straight roof legs of the runs as plan rectangles { id, u0, u1, v0, v1, along: 'u' | 'v', at (centre line) }. */
export function roofLegs(site) {
  return dcRuns(site).flatMap(({ id, width, points }) => points.slice(1).flatMap((b, i) => {
    const a = points[i], along = near(a[1], b[1]) ? 'u' : near(a[0], b[0]) ? 'v' : null, w = width / 2, mid = sheetZ(site, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    if (!along || mid === null || Math.abs((a[2] + b[2]) / 2 - mid) > .4) return [];
    const [du, dv] = along === 'u' ? [0, w] : [w, 0];
    return [{ id, along, at: along === 'u' ? a[1] : a[0], u0: Math.min(a[0], b[0]) - du, u1: Math.max(a[0], b[0]) + du, v0: Math.min(a[1], b[1]) - dv, v1: Math.max(a[1], b[1]) + dv }];
  }));
}

/** Walkway rectangles in the BUILDING frame: { plane, kind, u0, u1, v0, v1, along, at }. */
export function walkRects(site) {
  return site.walkways().map(({ plane, kind, corners }) => {
    const q = corners.map((c) => site.p2b(c[0], c[1])), [u0, u1, v0, v1] = [0, 1].flatMap((k) => [Math.min(...q.map((c) => c[k])), Math.max(...q.map((c) => c[k]))]), along = u1 - u0 > v1 - v0 ? 'u' : 'v';
    return { plane, kind, u0, u1, v0, v1, along, at: along === 'u' ? (v0 + v1) / 2 : (u0 + u1) / 2 };
  });
}

/** Places where a walking line crosses a tray: { u, v, along (of the tray), half (width of the way) }. The top of the steel steps is one of them (bos-access.js). */
export function stepOvers(site) {
  const legs = roofLegs(site), ways = walkRects(site).filter((w) => w.kind !== 'edge'), roof = site.BUILDING.roof, spine = site.LAYOUT.planes.E.setback.top, out = [];
  ways.push({ along: 'v', at: roof.ridgeU, u0: roof.ridgeU - spine, u1: roof.ridgeU + spine, v0: roof.v0 + 1, v1: roof.v1 - 1, spine: true });
  for (const l of legs) for (const w of ways) {
    if (w.along === l.along) continue;
    const [a, b] = l.along === 'u' ? ['u', 'v'] : ['v', 'u'];               // the tray runs along a, the way along b
    if (w.at > l[`${a}0`] && w.at < l[`${a}1`] && l.at > w[`${b}0`] && l.at < w[`${b}1`]) out.push({ [a]: w.at, [b]: l.at, along: l.along, half: (w[`${a}1`] - w[`${a}0`]) / 2 - .04, spine: !!w.spine });
  }
  return out;
}

/** Bare conductor from the west slope down the west wall at `v`, starting at `u`. */
function downWest(site, u, v) {
  const at = (x) => [x, v, sheetZ(site, x, v) + .012], eave = -site.BUILDING.roof.u1;
  return [at(u), at(eave + .02), ...roundGutter(site, -1, v, site.BUILDING.roof.eaveZ + .01, .035), [eave - .035, v, site.groundZ(eave - .5, v)]];
}
/** Bare conductor along the west verge of the extension at (u, v) and down its wall. */
function downExt(site, v) {
  const e = site.BUILDING.ext, z = sheetZ(site, e.u0 + .1, v);
  return [[e.u0 + .14, v, z + .012], [e.u0 + .10, v, z + .13], [e.u0 - .07, v, z + .12], [e.u0 - .07, v, z - .45], [e.u0 - .04, v, z - .5], [e.u0 - .04, v, site.groundZ(e.u0 - .5, v)]];
}

/** Down conductors of the lightning arresters and of the module frames: [{ id, pit, kind, points }]. */
export function conductors(site) {
  const { lightningArresters, earthPits } = site.BOS, { ext, front } = site.BUILDING, lay = (u, v) => [u, v, sheetZ(site, u, v) + .012];
  const lightning = lightningArresters.map((m) => {
    const to = m.downTo; let points;
    if (Math.abs(m.v) < site.BUILDING.roof.v1) points = near(m.v, to.v) ? downWest(site, m.u, to.v) : [lay(m.u, m.v), ...downWest(site, m.u - .3, to.v)];
    else if (m.v < ext.v1) { const v = m.v - .4, u = ext.u0 + .14; points = [lay(m.u, m.v), lay(m.u, v), lay(u, v), ...downExt(site, to.v)]; }
    else {
      const e = front.sheet.u0, foot = site.groundZ(to.u, to.v);
      const over = (u, v) => [u, v, sheetZ(site, u, v) + .05];              // over the ribs of the verandah roof, then round its rolled lip
      points = [lay(m.u, m.v), lay(e + .05, m.v), [e - .05, m.v, front.verandah.innerZ + .05], over(front.u0 + .6, to.v), over(front.u0 + .22, to.v), [front.u0 - .03, to.v, front.verandah.edgeTopZ - .02], [to.u + .08, to.v, front.verandah.soffitZ + .1], [to.u + .08, to.v, foot]];
    }
    return { id: m.id, pit: m.pit, kind: 'lightning', points };
  });
  // frame bonds: the pits that serve the module frames beside the west walls
  const frames = earthPits.filter((p) => /^Module frames and rails/.test(p.role)).map((p) => ({ id: p.id, pit: p.id, kind: 'frames', points: p.v < ext.v1 ? downExt(site, p.v) : downWest(site, -site.BUILDING.roof.u1 + 1, p.v) }));
  return [...lightning, ...frames];
}

/** Buried routes: `lane` = legs under removable covers along the west service lane and from the stations to it; `marked` = the rest, [{ id, points [[u, v]..] }]. */
export function buriedRoutes(site) {
  const lane = [], marked = [], west = site.BUILDING.main.u0 - 1;
  for (const { id, route } of site.BOS.acRoutes) {
    let open = null;
    route.slice(1).forEach((b, i) => {
      const a = route[i], covered = Math.max(a.v, b.v) <= site.BUILDING.main.v1 + 3 && b.u < west && (Math.abs(b.v - a.v) > 1 ? a.u < west : true) && !/N$/.test(id);
      if (covered) { lane.push({ id, a: [a.u, a.v], b: [b.u, b.v] }); open = null; } else if (open) open.push([b.u, b.v]); else marked.push({ id, points: open = [[a.u, a.v], [b.u, b.v]] });
    });
  }
  for (const { id, route } of site.BOS.dcTrays) { const deep = route.filter((p) => p.z < 0); if (deep.length) marked.push({ id, points: deep.map((p) => [p.u, p.v]) }); }
  return { lane, marked };
}

/**
 * Cleaning water: the taps and their feed pipes. The supply comes up beside the ladder,
 * along the top strip of the extension roof and over the gable to the ridge; the front building has its own riser.
 */
export function water(site) {
  const { access, waterPoints } = site.BOS, roof = site.BUILDING.roof, { ext, front } = site.BUILDING, lift = .03, side = .20;   // `side` = from a tap on the ridge to its feed pipe
  const lay = (u, v) => [u, v, sheetZ(site, u, v) + lift], verge = ext.u1 - .05, strip = ext.v1 - 1.1;
  const taps = waterPoints.map((p) => {
    const on = Math.abs(p.u) < 1 && Math.abs(p.v) < roof.v1 ? 'spine' : p.v < ext.v1 ? 'ext' : 'front';
    return on === 'spine' ? { id: p.id, on, u: p.u, v: p.v, z: roof.ridgeZ + .09, turn: 'v' } : { id: p.id, on, u: p.u, v: p.v, z: sheetZ(site, p.u, p.v), turn: 'u' };   // on the ridge it stands on the walkway
  });
  // The supply rises beside the southern post of the ladder frame (bos-access.js), clipped to it, from a stop valve above the floor.
  const post = access.ladder.u - .26, leg = access.ladder.v - .23, out = post, base = leg - .075, slab = site.groundZ(out, base) + .05;
  const of = (on) => taps.filter((t) => t.on === on), pipes = [];
  const clips = [.45, 2.2, 3.9, 5.5].map((h) => [post, (leg + base) / 2 - .01, slab + h, .06, leg - base + .06]), valve = [out, base, slab + .9];
  const turn = access.ladder.v - .75, edgeZ = sheetZ(site, verge, turn), face = ext.u1 + .03;              // along the roof edge below the ladder landing, then up onto the roof
  clips.push([ext.u1 + .012, (base + turn) / 2, edgeZ - .14, .04, .05]);
  pipes.push([[out, base, slab], [out, base, edgeZ - .14], [face, base, edgeZ - .14], [face, turn, edgeZ - .14], [face, turn, edgeZ + .16], [verge - .06, turn, edgeZ + .16], lay(verge - .06, turn + .12), lay(verge - .06, strip), ...of('ext').flatMap((t) => [lay(t.u - .45, strip), lay(t.u - .45, t.v)])]);
  if (of('spine').length) { 
    const line = of('spine')[0].u + side;
    for (const h of [.5, 1.6, 2.7]) if (ext.highZ + h < roof.ridgeZ - .3) clips.push([line, roof.v0 - .08, ext.highZ + h, .09, .05]);
    pipes.push([lay(line, strip), lay(line, ext.v1 - .12), [line, roof.v0 - .1, ext.highZ + .1], [line, roof.v0 - .1, roof.ridgeZ + .02], [line, roof.v0 + .15, sheetZ(site, line, roof.v0 + .1) + lift], lay(line, Math.max(...of('spine').map((t) => t.v)) - .45)]);
    for (const t of of('spine')) { const v = t.v - .45; pipes.push([lay(line, v), [line, v, t.z + .031], [t.u, v, t.z + .031]]); }   // over the edge of the walkway to the tap
  }
  for (const t of of('front')) {
    const f = front, u = t.u - .45;
    pipes.push([[u, f.v0 - .1, site.groundZ(u, f.v0 - .1)], [u, f.v0 - .1, f.verandah.soffitZ + .05], [u, f.v0 + .3, f.verandah.edgeTopZ + lift + .02], [u, f.sheet.v0 - .06, f.verandah.innerZ + lift], [u, f.sheet.v0 - .06, sheetZ(site, u, f.sheet.v0) + lift + .02], lay(u, t.v)]);
  }
  return { taps, pipes, clips, valve };
}
