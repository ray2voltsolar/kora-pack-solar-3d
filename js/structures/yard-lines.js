// Electricity poles and wires along the village road, with the tap to the switchyard.
import { Geo, shade, paint } from '../kit/electrical-util.js';
import { at, makeMesh, merged, wire } from './yard-mesh.js';

const SPACING = 35, HEIGHT = 8.2;                 // assumed; picture 05 shows a pole of about 8 m
const ARM = { low: 0.95, reach: 0.72, rise: 0.42 };   // V-shaped cross-arm below the top (picture 05)
const VERGE = 3.1;                                // offset from the middle of the road, compound side
// North of the road the line stands well back, about 15 m from it: two of its poles located in drone still 01, the rest at the
// same spacing on the same line. East to west, in u, v.
const NORTH = [[60.2, 154.7], [26.8, 142.6], [-6.6, 130.5], [-40, 118.4], [-73.4, 106.3]];   // from photo 1
const TAP_V = 78;                                 // the pole that feeds the switchyard stands on the verge beside it (assumed)
const CONCRETE = 0x99958b, STEEL = 0x5b332b, PORCELAIN = 0x33211b, WIRE = 0x54585a;

/**
 * Pole feet: the set-back line north of the road (still 01), then across the bend to the verge beside the boundary wall on the west
 * side (pictures 05 and 07). Each: { u, v, dir } with dir the direction of the line there.
 */
function poleLine(site) {
  const line = site.ROAD.centerlineB, runs = line.slice(1).map((b, i) => { const a = line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, l, d: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; });
  const total = runs.reduce((s, r) => s + r.l, 0);
  let tap = 0;
  for (const { a, l, d } of runs) { if (a[1] + d[1] * l < TAP_V) { tap += (TAP_V - a[1]) / d[1]; break; } tap += l; }
  const poles = NORTH.map(([u, v]) => ({ u, v, tap: false }));
  for (let s = tap; s < total; s += SPACING) {
    let t = s, r = runs[0];
    for (r of runs) { if (t <= r.l) break; t -= r.l; }
    poles.push({ u: r.a[0] + r.d[0] * t - r.d[1] * VERGE, v: r.a[1] + r.d[1] * t + r.d[0] * VERGE, tap: s === tap });   // the road runs south here: the wall is on its left hand
  }
  poles.forEach((p, i) => { const a = poles[i - 1] || p, b = poles[i + 1] || p, l = Math.hypot(b.u - a.u, b.v - a.v); p.dir = [(b.u - a.u) / l, (b.v - a.v) / l]; });
  return poles;
}

/** Everything the switchyard needs to know about the line: the three points its wires leave from. */
export function planLines(site) {
  const poles = poleLine(site);
  for (const p of poles) {
    const y = site.groundZ(p.u, p.v) + HEIGHT, n = [-p.dir[1], p.dir[0]], tip = (s) => at(p.u + n[0] * s * ARM.reach, p.v + n[1] * s * ARM.reach, y - ARM.low + ARM.rise + 0.3);
    p.top = y; p.n = n; p.ends = [at(p.u, p.v, y + 0.36), tip(-1), tip(1)];
  }
  const tap = poles.find((p) => p.tap);
  return { poles, tapEnds: [2.0, 2.5, 3.0].map((d) => at(tap.u + 0.16, tap.v + 0.1, tap.top - d)) };
}

export function buildLines(ctx, { poles }) {
  const { THREE } = ctx, low = ctx.quality === 'low', g = new Geo(), w = new Geo();
  for (const p of poles) {
    const foot = ctx.site.groundZ(p.u, p.v) - 0.4, turn = Math.atan2(p.dir[1], p.dir[0]), c = Math.cos(turn), s = Math.sin(turn);
    // Tapered prestressed pole: deep section across the line, a recessed web on its two wide faces.
    const ring = (y, a, b) => [[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, z]) => at(p.u + x * c - z * s, p.v + x * s + z * c, y));
    const lo = ring(foot, 0.1, 0.17), hi = ring(p.top, 0.065, 0.085);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; g.quad(lo[i], lo[j], hi[j], hi[i], i % 2 ? CONCRETE : shade(CONCRETE, 0.94)); }
    g.quad(...hi, CONCRETE);
    const collar = p.top - ARM.low;
    for (const e of [-1, 1]) {
      const a = at(p.u + p.n[0] * e * 0.1, p.v + p.n[1] * e * 0.1, collar), b = at(p.u + p.n[0] * e * ARM.reach, p.v + p.n[1] * e * ARM.reach, collar + ARM.rise);
      if (low) g.tube(a, b, 0.05, 4, STEEL); else g.steel(a, b, 'C', 0.09, 0.05, 0.008, STEEL);
    }
    if (!low) for (const y of [collar, p.top - 0.14]) g.box(p.u, y, -p.v, 0.2, 0.08, 0.27, STEEL, { ry: turn });
    for (const [x, y, z] of p.ends) {
      g.tube([x, y - 0.36, z], [x, y - 0.2, z], 0.014, 3, STEEL);
      if (low) g.tube([x, y - 0.24, z], [x, y, z], 0.065, 4, PORCELAIN, { r2: 0.035 });
      else g.lathe([x, y - 0.24, z], [0, 1, 0], [[0.03, 0], [0.085, 0.02], [0.045, 0.1], [0.075, 0.11], [0.03, 0.24]], 6, PORCELAIN);
    }
    if (p.tap) for (const d of [2.0, 2.5, 3.0]) g.box(p.u, p.top - d, -p.v, 0.36, 0.07, 0.3, STEEL, { ry: turn });
  }
  for (let i = 1; i < poles.length; i++) for (let k = 0; k < 3; k++) wire(w, poles[i - 1].ends[k], poles[i].ends[k], 0.55, { n: low ? 4 : 8, color: WIRE });
  const tap = poles.find((p) => p.tap);
  tap.ends.forEach((e, k) => wire(w, e, at(tap.u + 0.16, tap.v + 0.1, tap.top - 2 - k * 0.5), 0, { n: 1, color: WIRE }));
  g.tone((x, y) => 1 - 0.1 * Math.max(0, 1 - y / 9));
  const material = paint(ctx, low ? 'low' : 'high');
  return [makeMesh(ctx, 'electricity-poles', merged([g.build(THREE)]), material, { label: 'Electricity poles' }), makeMesh(ctx, 'electricity-wires', merged([w.build(THREE)]), material, { cast: false })];
}
