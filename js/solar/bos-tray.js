// ============================================================================
//  BALANCE OF SYSTEM — lidded cable trays along a polyline, their feet and wall brackets, and flat earthing strip.
// ============================================================================
import { add, cross, distance, shade, unit } from './bos-mesh.js';

const ZINC = 0xb3babb, LID = 0xc3c9ca, STEEL = 0x858e90, DARK = 0x50585a;
export const HALF_DEPTH = .032;                                      // a tray 64 mm deep — assumed
const LID_LENGTH = 3, FOOT = 1.8;                                  // m — assumed

/** Section frame of every leg. `out` = direction out of the wall for a route that starts on it; the side of a leg that dips is carried over from the leg before. */
function legs(points, out) {
  let side = null;
  return points.slice(1).map((end, i) => {
    const t = unit(add(end, points[i], -1));
    if (!side) side = Math.abs(t[2]) > .7 ? unit(cross(out, t)) : unit(cross([0, 0, 1], t));
    else if (Math.abs(t[2]) < .3 || Math.abs(side[0] * t[0] + side[1] * t[1]) > .05) side = unit(cross([0, 0, 1], t));
    return { a: points[i], b: end, t, side, up: cross(t, side), length: distance(points[i], end) };
  });
}
const mitre = (a, b) => { const k = 1 + a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; return a.map((x, i) => (x + b[i]) / Math.max(.4, k)); };
function nodes(run, points) {
  return points.map((p, i) => {
    const a = run[Math.max(0, i - 1)], b = run[Math.min(i, run.length - 1)], side = mitre(a.side, b.side), up = mitre(a.up, b.up);
    return (w, h) => add(add(p, side, w), up, h);
  });
}

/**
 * Tray along `points` (centre line). `surface(a, b)` = level of the sheet below a point: the feet stand on it.
 * `wall`: distance from the centre line back to the wall for the vertical legs. `feet` = false for trays held by their equipment.
 */
export function drawTray(metal, points, width, { fine, surface = null, wall = .07, out = [0, 1, 0], feet = true, colour = LID }) {
  const w = width / 2, d = HALF_DEPTH, run = legs(points, out), node = nodes(run, points);
  const section = fine ? [[w, -d], [w, d - .014], [w + .004, d - .014], [w + .004, d], [-w - .004, d], [-w - .004, d - .014], [-w, d - .014], [-w, -d], [w, -d]] : [[w, -d], [w, d], [-w, d], [-w, -d], [w, -d]];
  const lidFace = fine ? 3 : 1, hidden = fine ? [1, 5, 7] : [3];                 // the 4 mm lip undersides and the underside of the tray
  run.forEach((leg, i) => {
    const pieces = fine ? Math.max(1, Math.round(leg.length / LID_LENGTH)) : Math.max(1, Math.round(leg.length / 12));
    const at = (k) => (k === 0 ? node[i] : k === pieces ? node[i + 1] : (x, h) => add(add(add(leg.a, leg.t, leg.length * k / pieces), leg.side, x), leg.up, h));
    for (let k = 0; k < pieces; k++) {
      const p = at(k), q = at(k + 1), tone = .95 + .1 * ((k * 7 + i * 3) % 5) / 4;
      for (let j = 1; j < section.length; j++) if (!hidden.includes(j - 1)) metal.face([p(...section[j - 1]), p(...section[j]), q(...section[j]), q(...section[j - 1])], shade(j - 1 === lidFace ? colour : ZINC, tone));
      if (fine && k) { const s = at(k), e = (h, x) => add(s(x, h), leg.t, .035); metal.face([s(w + .006, d + .003), s(-w - .006, d + .003), e(d + .003, -w - .006), e(d + .003, w + .006)], STEEL); }   // joint strap over two lids
    }
    if (!feet) return;
    const upright = Math.abs(leg.t[2]) > .7, step = fine || upright ? FOOT : FOOT * 2;
    if (upright && leg.length < .5) return;
    for (let s = Math.min(.45, leg.length / 2); s < leg.length - .1; s += step) {
      const [x, y, z] = add(leg.a, leg.t, s);
      if (upright) {
        const [ox, oy] = leg.up, reach = wall - d, across = Math.abs(ox) > .5;
        metal.box(x - ox * (d + reach / 2), y - oy * (d + reach / 2), z, across ? reach : width + .07, across ? width + .07 : reach, .041, STEEL);
      } else if (surface) {
        const base = surface(x, y), along = Math.abs(leg.t[0]) > .5, top = z - d, h = top - base; if (h > .5 || h < .02) continue;
        const cross1 = (o, len, dep, zz, hh, c, skip) => (along ? metal.box(x, y + o, zz, dep, len, hh, c, skip) : metal.box(x + o, y, zz, len, dep, hh, c, skip));
        if (!fine) { cross1(0, width + .04, .04, base + h / 2, h, STEEL, 'td'); continue; }
        cross1(0, width + .07, .041, top - .012, .024, ZINC, 'dt');
        for (const o of [-w + .012, w - .012]) cross1(o, .034, .05, base + h / 2 - .01, h - .02, STEEL, 'td');
      }
    }
  });
  for (const [n, flip] of [[node[0], false], [node.at(-1), true]]) { const ring = [n(w, -d), n(-w, -d), n(-w, d), n(w, d)]; metal.face(flip ? ring.reverse() : ring, ZINC); }
}

/** Flat strip (earthing, lightning conductor) with its broad face along `normal(i)` of each leg. */
export function drawStrip(metal, points, width, colour, normal = () => [0, 0, 1], saddles = 0) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], t = unit(add(b, a, -1)), n = normal(i - 1, t), side = unit(cross(n, t)), w = width / 2, p = (q, x, h = 0) => add(add(q, side, x), n, h);
    metal.face([p(a, -w), p(a, w), p(b, w), p(b, -w)].reverse(), colour);
    if (saddles) for (let s = saddles / 2; s < distance(a, b); s += saddles) { const c = add(a, t, s), k = .025; metal.face([p(add(c, t, -k), -w - .012, .004), p(add(c, t, k), -w - .012, .004), p(add(c, t, k), w + .012, .004), p(add(c, t, -k), w + .012, .004)], STEEL); }
  }
}
