// Boundary wall: white plaster on the north and east, grey plaster then bare block at the switchyard, old block raised with paler
// block on the rest of the west side and on the south side. Top and foot come from site.wallTopZ / wallFootZ.
import { lin } from '../kit/gate-util.js';
import { makeRng } from '../kit/surfaces-core.js';
import { PAINT, lerp, mix, shade, tint } from './boundary-surfaces.js';

const HALF = 0.1, BAY = 3, BELOW = 0.3, COURSE = 0.2;
const WHITE = PAINT, GREY = tint('render', 0xaeada7), COPING = tint('render', 0xbdbab0), CONCRETE = tint('render', 0xb4a593), CEMENT = tint('render', 0x9d9789);
const SOIL = tint('render', 0x9a7858), OLD = tint('block', 0xa28e7a), OLD_DARK = tint('block', 0x7a6858), OLD_PALE = tint('block', 0xb8ab9a), NEW = tint('block', 0xd9c9b4), EARTH = tint('block', 0x84694e), HOLE = lin(0x2b2620);

const unit = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / L, (b[1] - a[1]) / L, L]; };
const along = (a, b, m) => { const [x, y] = unit(a, b); return [a[0] + x * m, a[1] + y * m]; };

/** The runs of wall to build, in the order of the polygon (outside on the right). Gates, sheds and security room are left out. */
export function wallRuns(site) {
  const C = site.COMPOUND, p = C.polygonB, G = C.gateWest, u = p[7][0], turn = [lerp(p[6][0], p[7][0], 0.55), lerp(p[6][1], p[7][1], 0.55)];   // from picture 07: plaster gives way to block along the switchyard
  const seen = 5;               // the west wall is raised with paler block south of this v   // from picture 08
  return [
    { style: 'white', pts: [p[3], p[4]] },
    { style: 'white', pts: [p[5], p[6]] },
    { style: 'grey', pts: [p[6], turn] },
    { style: 'old', pts: [turn, p[7], [u, G.v1]] },
    { style: 'old', pts: [[u, G.v0], [u, seen]] },
    { style: 'raised', pts: [[u, seen], ...p.slice(8, 15)] },
    { style: 'white', pts: p.slice(14, 28) },                                             // east wall, to the neighbouring building
    { style: 'white', pts: [p[29], p[30], along(p[31], p[30], 0.25)] },                    // road side, from that building to the east pier of the gate
  ];
}

/** Sides of a run cut into bays: { a, b, d, s, zT: [top a, top b], zF: [foot a, foot b], in: [yard a, b], out: [outside a, b] }. */
function bays(site, run) {
  const out = []; let s = 0;
  const levels = (q) => ({ top: site.wallTopZ(...q), foot: site.wallFootZ(...q), yard: site.yardZ(...q), land: site.outsideZ(q[0], q[1], 0) });
  for (let i = 1; i < run.pts.length; i++) {
    const A = run.pts[i - 1], B = run.pts[i], [x, y, L] = unit(A, B), n = Math.max(1, Math.round(L / BAY));
    for (let k = 0; k < n; k++) {
      const a = [A[0] + x * L * k / n, A[1] + y * L * k / n], b = [A[0] + x * L * (k + 1) / n, A[1] + y * L * (k + 1) / n], p = levels(a), q = levels(b);
      const zT = [p.top, q.top];
      if (run.style === 'old' || run.style === 'raised') zT[0] = zT[1] = Math.round((p.top + q.top) / 2 / COURSE) * COURSE;   // block walls step by whole courses
      out.push({ a, b, d: [x, y], s, len: L / n, first: k === 0, last: k === n - 1, zT, zF: [p.foot, q.foot], yard: [p.yard, q.yard], land: [p.land, q.land] });
      s += L / n;
    }
  }
  return out;
}

/** First picture: faces, tops, posts of the block walls. pens: { block, render }. Returns what the later details need. */
export function buildWalls(site, pens, high) {
  const rnd = makeRng(881), later = [];
  for (const run of wallRuns(site)) {
    const masonry = run.style === 'old' || run.style === 'raised', pen = masonry ? pens.block : pens.render, list = bays(site, run);
    list.forEach((w, i) => {
      const [x, y] = w.d, side = (q, k) => [q[0] + y * HALF * k, q[1] - x * HALF * k], tone = 0.93 + 0.14 * rnd();
      const split = run.style === 'raised' ? [0, 1].map((k) => Math.round(lerp(w.zF[k], w.zT[k], 0.52) / COURSE) * COURSE) : null;
      if (split) split[0] = split[1] = Math.min(...split);
      for (const k of [1, -1]) {   // 1 = outside, -1 = yard side
        const ground = k > 0 ? w.land : w.yard, ends = k > 0 ? [0, 1] : [1, 0], P = side(k > 0 ? w.a : w.b, k), Q = side(k > 0 ? w.b : w.a, k);
        const row = (f, c, d) => [f(ends[0]), f(ends[1]), c, d], rows = [row((e) => w.zF[e] - BELOW, masonry ? EARTH : SOIL)];
        const g = (h) => (e) => Math.max(w.zF[e] - BELOW + 0.01, ground[e] + h), t = (h) => (e) => w.zT[e] - h;
        if (masonry) {
          const base = shade(OLD, tone), low = shade(rnd() < 0.3 && k > 0 ? OLD_PALE : OLD, tone), top = split ? shade(NEW, 0.94 + 0.1 * rnd()) : shade(OLD_DARK, tone);
          rows.push(row(g(0.05), mix(low, EARTH, 0.6)), row(g(0.4), low));
          if (split && split[0] > ground[0] + 0.45) rows.push(row(() => split[0] - 0.35, base), row(() => split[0], shade(base, 0.86)));
          if (split) rows.push(row(() => Math.max(split[0], ground[0] + 0.41), top), row(t(0.02), top));
          else rows.push(row(t(0.75), base), row(t(0.12), top));
          rows.push(row(t(0), split ? shade(top, 0.9) : shade(top, 0.8)));
        } else {
          const c = shade(run.style === 'grey' ? GREY : WHITE, 0.975 + 0.04 * rnd()), stain = run.style === 'grey' ? 0.78 : 0.86, soil = k > 0 ? 0.85 : 0.65;
          rows.push(row(g(0.02), shade(mix(c, SOIL, soil), 0.72)), row(g(0.3), shade(mix(c, SOIL, 0.42), 0.8)), row(g(0.72), shade(c, 0.95)), row(t(0.4), c), row(t(0), shade(c, stain), shade(c, stain + 0.07 * rnd())));
        }
        pen.strip(P, Q, rows, k > 0 ? w.s : -w.s - w.len);
      }
      const o = masonry ? HALF : HALF + 0.045, A = [w.a[0] + y * o, w.a[1] - x * o], B = [w.b[0] + y * o, w.b[1] - x * o], C = [w.b[0] - y * o, w.b[1] + x * o], D = [w.a[0] - y * o, w.a[1] + x * o];
      const h = masonry ? 0 : 0.055, cap = masonry ? shade(CEMENT, 0.9) : run.style === 'grey' ? shade(GREY, 0.94) : COPING;
      if (h) for (const [p, q, za, zb] of [[A, B, w.zT[0], w.zT[1]], [C, D, w.zT[1], w.zT[0]]]) pens.render.strip(p, q, [[za - 0.02, zb - 0.02, shade(cap, 0.82)], [za + h, zb + h, cap]], w.s);
      pens.render.quad([...A, w.zT[0] + h], [...B, w.zT[1] + h], [...C, w.zT[1] + h], [...D, w.zT[0] + h], cap, [[w.s, 0], [w.s + w.len, 0], [w.s + w.len, 2 * o], [w.s, 2 * o]]);
      // posts: concrete, on both faces of the block walls; on the plastered walls they show in the yard only (later)
      const prev = list[i - 1], corner = w.first && prev && Math.abs(prev.d[0] * w.d[0] + prev.d[1] * w.d[1]) < 0.995;
      const zt = Math.max(w.zT[0], prev ? prev.zT[1] : -9), item = { w, zt, split, corner, style: run.style };
      if (masonry) post(pens, item, high);
      later.push(item);
      if (i === list.length - 1) {
        const end = { ...item, w: { ...w, a: w.b, zF: [w.zF[1], w.zF[1]] }, zt: w.zT[1], corner: true, split: null };
        if (masonry) post(pens, end, high); else pier(pens, end);
      }
      if (!masonry && (corner || i === 0)) { pier(pens, { ...item, corner: true }); item.corner = true; }
    });
  }
  return later;
}

function post(pens, { w, zt, corner }) {
  const r = corner ? 0.17 : 0.125;
  pens.render.post(w.a[0], w.a[1], w.d, r, HALF + 0.03, w.zF[0] - BELOW, zt + 0.02, CONCRETE, { foot: mix(CONCRETE, SOIL, 0.5) });
}
function pier(pens, { w, zt, style }) {
  const c = style === 'grey' ? GREY : WHITE;
  pens.render.post(w.a[0], w.a[1], w.d, 0.17, HALF + 0.07, w.zF[0] - BELOW, zt + 0.1, c, { foot: mix(c, SOIL, 0.5) });
}

/** Later details: yard-side piers of the plastered walls, cement band and ventilation gaps of the raised block walls. pens: { render, steel }. */
export function buildWallDetails(items, pens, high) {
  const rnd = makeRng(417);
  for (const { w, zt, split, corner, style } of items) {
    const [x, y] = w.d;
    if ((style === 'white' || style === 'grey') && !corner) {
      const c = style === 'grey' ? GREY : WHITE;
      pens.render.post(w.a[0] - y * (HALF + 0.03), w.a[1] + x * (HALF + 0.03), w.d, 0.115, 0.035, w.yard[0] - BELOW, zt, c, { top: false, foot: mix(c, SOIL, 0.5) });
    }
    if (!split) continue;
    const z = split[0], at = (m, k, o) => [w.a[0] + x * m + y * k * (HALF + o), w.a[1] + y * m - x * k * (HALF + o)];
    for (const k of [1, -1]) {
      if (k < 0 && z < w.yard[0] + 0.02) continue;
      const P = k > 0 ? at(0.12, k, 0.012) : at(w.len - 0.12, k, 0.012), Q = k > 0 ? at(w.len - 0.12, k, 0.012) : at(0.12, k, 0.012);
      if (high || k > 0) pens.render.strip(P, Q, [[z - 0.09, z - 0.06, CEMENT], [z + 0.02, z + 0.015, shade(CEMENT, 1.1)]], w.s);
      for (let m = 0.4 + 0.2 * rnd(); m < w.len - 0.35; m += 0.62 + 0.22 * rnd()) {
        const a = at(m, k, 0.006), b = at(m + 0.075, k, 0.006);
        pens.steel.strip(k > 0 ? a : b, k > 0 ? b : a, [[z + 0.03, z + 0.03, HOLE], [z + COURSE - 0.01, z + COURSE - 0.01, HOLE]]);
      }
    }
  }
}
