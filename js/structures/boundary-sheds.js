// The two sheds on the north boundary (their road-side walls are the boundary), the round tank, the lattice mast and the motorcycle shelter.
import { lin } from '../kit/gate-util.js';
import { PAINT, lerp, mix, shade, tint } from './boundary-surfaces.js';

const SILVER = tint('sheet', 0xcbcac5), SILVER_LOW = tint('sheet', 0xb2afa6), INSIDE = tint('sheet', 0x77756f), ROOF_A = tint('sheet', 0xcdccc6), ROOF_B = tint('sheet', 0xd2d0c8), ROOF_LOW = tint('sheet', 0xa8a08e);
const WHITE = PAINT, SOIL = tint('render', 0x9a7858), FLOOR = tint('render', 0xa79f90);
const OCHRE = lin(0xb06e2c), DARK = lin(0x5c5850), BLUE = lin(0x55697e), RIB = lin(0xaaaca5), ZINC = lin(0xc4c4bf), ZINC_LOW = lin(0xa6a297), CAP = lin(0xd6d7d1), CAP_DARK = lin(0x8d8d86);
const GLASS = lin(0x39433f), FRAME = lin(0xd5d6d0), DOOR = lin(0x8a9498), RED = lin(0x8a3d2c), PIPE = lin(0xb4b6b4), TANK = tint('render', 0xf0efe9);

const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const unit = (a, b) => { const L = len(a, b); return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
const mid = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** Ribbed edge of a sheet seen end-on: a zigzag strip hanging from the line a -> b (outside on the right). */
function ribEdge(pen, a, b, za, zb, color, pitch = 0.25, rise = 0.035) {
  const n = Math.round(len(a, b) / pitch);
  for (let i = 0; i < n; i++) {
    const p = (k) => mid(a, b, (i + k) / n), z = (k) => lerp(za, zb, (i + k) / n), cut = [[0, 0], [0.3, 0], [0.45, rise], [0.75, rise], [0.9, 0], [1, 0]];
    for (let j = 1; j < cut.length; j++) { const [k0, h0] = cut[j - 1], [k1, h1] = cut[j]; if (h0 + h1 === 0) continue;
      pen.quad([...p(k0), z(k0) - 0.012], [...p(k1), z(k1) - 0.012], [...p(k1), z(k1) + h1], [...p(k0), z(k0) + h0], color); }
  }
}

/** Real ribs on a sheet wall a -> b (outside on the right). z0, z1: level of the lower and upper edge at m metres from a. */
function ribs(steel, a, b, z0, z1, pitch, low, high, deep = 1) {   // deep > 1: stronger shading of the ribs
  const L = len(a, b), d = unit(a, b), n = Math.round(L / pitch), w = L / n, p = (m, o) => [a[0] + d[0] * m + d[1] * o, a[1] + d[1] * m - d[0] * o];
  const prof = [[0, 0.044], [0.27, 0.044], [0.41, 0.079], [0.73, 0.079], [0.87, 0.044], [1, 0.044]];
  for (let i = 0; i < n; i++) for (let k = 1; k < prof.length; k++) {
    const [t0, o0] = prof[k - 1], [t1, o1] = prof[k], m0 = (i + t0) * w, m1 = (i + t1) * w, f = 1 - deep * (o0 !== o1 ? 0.1 : o0 > 0.05 ? 0 : 0.2);
    steel.quad([...p(m0, o0), z0(m0)], [...p(m1, o1), z0(m1)], [...p(m1, o1), z1(m1)], [...p(m0, o0), z1(m0)], [shade(low, f), shade(low, f), shade(high, f), shade(high, f)]);
  }
}

/** West shed: silver ribbed sheet on an ochre steel frame, a wide opening above the wall on the road side, mono-pitch roof falling south. */
export function shedA(site, pens) {
  const S = site.COMPOUND.boundarySheds[0], [W, E, EB, WB] = S.polygonB, L = len(W, E), fall = S.h - S.hLow, { sheet, render, steel } = pens;
  const d = unit(W, E), out = [-d[1], d[0]];
  const at = (s, t, o = 0) => { const p = mid(mid(W, E, s), mid(WB, EB, s), t); return [p[0] + out[0] * o, p[1] + out[1] * o]; };
  const road = [site.outsideZ(...W, 0), site.outsideZ(...E, 0)], ground = (s) => lerp(road[0], road[1], s), top = (s, t) => ground(s) + S.h - fall * t;
  const s0 = 1 - 12 / L, s1 = 1 - 4.3 / L, sill = 2.5, wallH = 2.36;   // opening 4.3 to 12 m from the east end: from picture 06
  const yard = (s) => site.yardZ(...at(s, 1)) - 0.3;
  const wall = (pen, a, b, rows, o = 0) => pen.strip(a, b, rows, o);
  // Road side, seen from the road: west is on the right, so walls run from east to west.
  const lower = (s, h) => ground(s) + h;
  for (let i = 0; i < 6; i++) { const a = 1 - i / 6, b = 1 - (i + 1) / 6;
    wall(render, at(a, 0, 0.02), at(b, 0, 0.02), [[lower(a, -0.3), lower(b, -0.3), SOIL], [lower(a, 0.02), lower(b, 0.02), shade(mix(WHITE, SOIL, 0.85), 0.72)], [lower(a, 0.3), lower(b, 0.3), shade(mix(WHITE, SOIL, 0.36), 0.8)], [lower(a, sill), lower(b, sill), shade(WHITE, 0.96)]], i * L / 6);
    wall(render, at(b, 0, -0.12), at(a, 0, -0.12), [[lower(b, -1), lower(a, -1), WHITE], [lower(b, sill), lower(a, sill), WHITE]]);
    render.quad([...at(a, 0, 0.02), lower(a, sill)], [...at(b, 0, 0.02), lower(b, sill)], [...at(b, 0, -0.12), lower(b, sill)], [...at(a, 0, -0.12), lower(a, sill)], shade(WHITE, 0.9), [[0, 0], [1, 0], [1, 0.2], [0, 0.2]]); }
  for (const [a, b] of [[1, s1], [s0, 0]]) {
    ribs(steel, at(a, 0, 0.03), at(b, 0, 0.03), (m) => lower(a - m / L, wallH), (m) => top(a - m / L, 0) - 0.02, 0.25, ZINC_LOW, ZINC);
    wall(sheet, at(b, 0, 0.05), at(a, 0, 0.05), [[lower(b, wallH), lower(a, wallH), INSIDE], [top(b, 0) - 0.02, top(a, 0) - 0.02, INSIDE]]);
    const e = a === 1 ? b : a, dir = out, p = at(e, 0, -0.02);   // folded edge at the opening
    steel.post(p[0], p[1], dir, 0.09, 0.03, lower(e, wallH), top(e, 0) - 0.06, lin(0xc9cccd));
  }
  // Ends and yard side; the yard side is open for the middle third, above a low wall.
  const end = (a, b, sa, ta, tb) => wall(sheet, a, b, [[site.yardZ(...a) - 0.3, site.yardZ(...b) - 0.3, SILVER_LOW], [site.yardZ(...a) + 0.6, site.yardZ(...b) + 0.6, SILVER], [top(sa, ta), top(sa, tb), SILVER]]);
  ribs(steel, at(0, 0), at(0, 1), (m) => site.yardZ(...at(0, m / 7.2)) - 0.3, (m) => top(0, m / 7.2), 0.25, ZINC_LOW, ZINC);   // west end, seen from the road
  end(at(0, 0), at(0, 1), 0, 0, 1); end(at(1, 1), at(1, 0), 1, 1, 0);
  const back = (a, b, zt) => wall(sheet, at(a, 1), at(b, 1), [[yard(a), yard(b), SILVER_LOW], [yard(a) + 0.9, yard(b) + 0.9, SILVER], [zt ? yard(a) + zt : top(a, 1), zt ? yard(b) + zt : top(b, 1), SILVER]], a * L);
  back(0, 0.52); back(0.52, 0.92, 2.6); back(0.92, 1);   // assumed
  // Roof: ribs down the slope, dark underside and edge.
  const R = [[0, 0, 0.32], [1, 0, 0.32], [1, 1, -0.2], [0, 1, -0.2]].map(([s, t, o]) => { const p = at(s, t, o), k = s ? 0.18 : -0.18; return [p[0] + d[0] * k, p[1] + d[1] * k]; });   // road-west, road-east, yard-east, yard-west
  const zr = [top(0, -0.04) + 0.04, top(1, -0.04) + 0.04, top(1, 1.03) + 0.04, top(0, 1.03) + 0.04], depth = len(R[0], R[3]);
  const mids = [mid(R[0], R[3], 0.5), mid(R[1], R[2], 0.5)], zm = [(zr[0] + zr[3]) / 2, (zr[1] + zr[2]) / 2], uv = [[0, 0], [L, 0], [L, depth / 2], [0, depth / 2]];
  sheet.quad([...R[3], zr[3]], [...R[2], zr[2]], [...mids[1], zm[1]], [...mids[0], zm[0]], [shade(ROOF_A, 0.93), shade(ROOF_A, 0.95), ROOF_A, ROOF_A], uv);
  sheet.quad([...mids[0], zm[0]], [...mids[1], zm[1]], [...R[1], zr[1]], [...R[0], zr[0]], ROOF_A, uv);
  steel.quad([...R[0], zr[0] - 0.03], [...R[1], zr[1] - 0.03], [...R[2], zr[2] - 0.03], [...R[3], zr[3] - 0.03], shade(DARK, 0.8));
  ribEdge(steel, R[1], R[0], zr[1], zr[0], DARK); ribEdge(steel, R[3], R[2], zr[3], zr[2], DARK);
  for (const [p, q, a, b] of [[R[0], R[3], zr[0], zr[3]], [R[2], R[1], zr[2], zr[1]]]) steel.strip(p, q, [[a - 0.07, b - 0.07, DARK], [a + 0.03, b + 0.03, DARK]]);
  // Ochre frame: posts, rafters and purlins where the opening shows them.
  const F = [s0, (s0 + s1) / 2 + 0.03, s1, 0.02, 0.29, 0.98];
  for (const s of F) {
    for (const t of [0.03, 0.97]) { const p = at(s, t); steel.post(p[0], p[1], d, 0.07, 0.07, (t < 0.5 ? ground(s) + 0.3 : yard(s)), top(s, t) - 0.1, OCHRE, { top: false }); }
    steel.bar([...at(s, 0), top(s, 0) - 0.14], [...at(s, 1), top(s, 1) - 0.14], 0.08, 0.14, OCHRE);
  }
  for (const t of [0.02, 0.26, 0.5, 0.74, 0.98]) steel.bar([...at(s0 - 0.12, t), top(s0 - 0.12, t) - 0.05], [...at(s1 + 0.06, t), top(s1 + 0.06, t) - 0.05], 0.06, 0.06, t < 0.1 ? OCHRE : shade(OCHRE, 0.7));
  for (const h of [sill + 0.16, S.h - 0.42]) steel.bar([...at(s0, 0.01), ground(s0) + h], [...at(s1, 0.01), ground(s1) + h], 0.05, 0.07, OCHRE);
}

/** Ribbed fascia with a white cap between a and b (outside on the right), like that of the security room. base, top: [at a, at b]. */
function fascia(steel, a, b, base, top, pitch) {
  const L = len(a, b), d = unit(a, b), p = (m, o) => [a[0] + d[0] * m + d[1] * o, a[1] + d[1] * m - d[0] * o], z = (q, m) => lerp(q[0], q[1], m / L);
  const face = (m0, o0, m1, o1, h0, h1, c) => steel.quad([...p(m0, o0), z(base, m0) + h0], [...p(m1, o1), z(base, m1) + h0], [...p(m1, o1), h1 > 0 ? z(base, m1) + h1 : z(top, m1) + h1], [...p(m0, o0), h1 > 0 ? z(base, m0) + h1 : z(top, m0) + h1], c);
  ribs(steel, a, b, (m) => z(base, m) + 0.04, (m) => z(top, m) - 0.36, pitch, RIB, RIB, 1.5);
  face(0, 0.085, L, 0.085, 0, 0.045, CAP);
  const hi = (o, h0, h1, c) => steel.quad([...p(0, o), top[0] + h0], [...p(L, o), top[1] + h0], [...p(L, o), top[1] + h1], [...p(0, o), top[0] + h1], c);
  hi(0.095, -0.36, -0.13, shade(CAP, 0.97)); hi(0.112, -0.13, 0, CAP);
  steel.quad([...p(0, 0.112), top[0]], [...p(L, 0.112), top[1]], [...p(L, -0.065), top[1]], [...p(0, -0.065), top[0]], CAP);
  steel.quad([...p(0, 0.044), top[0] - 0.36], [...p(L, 0.044), top[1] - 0.36], [...p(L, 0.095), top[1] - 0.36], [...p(0, 0.095), top[0] - 0.36], CAP_DARK);
  steel.quad([...p(L, -0.065), top[1] - 0.6], [...p(0, -0.065), top[0] - 0.6], [...p(0, -0.065), top[0]], [...p(L, -0.065), top[1]], shade(CAP, 0.8));
}

/** East shed: white plastered walls, the fascia of the security room carried on along the road, a low sheet roof behind it. zEnd: top of the security room. */
export function shedB(site, pens, { zEnd, bandH }) {
  const P = site.COMPOUND.boundarySheds[1].polygonB, H = site.COMPOUND.boundarySheds[1].h, { sheet, render, steel } = pens;
  const a = P[0], b = P[1], L = len(a, b), d = unit(a, b), inn = [d[1], -d[0]], loc = (x, y) => [a[0] + d[0] * x + inn[0] * y, a[1] + d[1] * x + inn[1] * y];
  const topW = site.outsideZ(...a, 0) + H, top = (x) => lerp(topW, zEnd, Math.min(1, Math.max(0, x / L))), roof = (x, y) => top(x) - 0.42 - 0.07 * y;   // roof slope assumed
  const X = (q) => (q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1], Y = (q) => (q[0] - a[0]) * inn[0] + (q[1] - a[1]) * inn[1];
  const plaster = (p, q, zp, zq, yardSide, s = 0) => {
    const n = Math.max(1, Math.round(len(p, q) / 3.5));
    for (let i = 0; i < n; i++) { const e = mid(p, q, i / n), f = mid(p, q, (i + 1) / n), g = (r) => (yardSide ? site.yardZ(...r) : site.outsideZ(r[0], r[1], 0)), ge = g(e), gf = g(f), m = len(p, q) / n;
      render.strip(e, f, [[ge - 0.35, gf - 0.35, SOIL], [ge + 0.02, gf + 0.02, shade(mix(WHITE, SOIL, 0.85), 0.72)], [ge + 0.32, gf + 0.26, shade(mix(WHITE, SOIL, 0.36), 0.8)], [ge + 0.75, gf + 0.75, shade(WHITE, 0.95)], [lerp(zp, zq, i / n), lerp(zp, zq, (i + 1) / n), shade(WHITE, 0.9 + 0.04 * (i % 2))]], s + i * m); }
  };
  // Seen from the road the wall runs from east to west.
  plaster(b, a, zEnd - bandH, topW - bandH, false);
  fascia(steel, b, a, [zEnd - bandH, topW - bandH], [zEnd, topW], 0.28);
  const f = P[5];
  plaster(a, f, topW - bandH, topW - bandH, true); fascia(steel, a, f, [topW - bandH, topW - bandH], [topW, topW], 0.28);
  for (let i = 5; i > 2; i--) plaster(P[i], P[i - 1], roof(X(P[i]), Y(P[i])), roof(X(P[i - 1]), Y(P[i - 1])), true);
  plaster(P[2], b, roof(X(P[2]), Y(P[2])), zEnd - 0.4, true);
  plaster(P[3], P[2], roof(X(P[3]), Y(P[3])), roof(X(P[2]), Y(P[2])), true);
  // Two roof sheets falling to the yard, with an overhang there.
  const x4 = X(P[4]) + 0.25, y4 = Math.max(Y(P[4]), Y(f)) + 0.35, y2 = Y(P[2]) + 0.35;
  for (const [x0, x1, y1] of [[X(f) + 0.05, x4, y4], [x4, L + 0.05, y2]]) {
    const q = (x, y, z = 0) => [...loc(x, y), roof(x, y) + 0.03 + z];
    sheet.quad(q(x0, y1), q(x1, y1), q(x1, 0.06), q(x0, 0.06), [shade(ROOF_B, 0.9), shade(ROOF_B, 0.9), ROOF_B, ROOF_B], [[x0, y1], [x1, y1], [x1, 0], [x0, 0]]);
    sheet.quad(q(x0, 0.06, -0.03), q(x1, 0.06, -0.03), q(x1, y1, -0.03), q(x0, y1, -0.03), INSIDE, [[x0, 0], [x1, 0], [x1, y1], [x0, y1]]);
    ribEdge(steel, loc(x0, y1), loc(x1, y1), roof(x0, y1) + 0.02, roof(x1, y1) + 0.02, lin(0x8f8d86));
    steel.strip(loc(x1, y1), loc(x1, 0.06), [[roof(x1, y1) - 0.06, roof(x1, 0) - 0.06, CAP_DARK], [roof(x1, y1) + 0.05, roof(x1, 0) + 0.05, CAP]]);
  }
}

/** The sheet roof runs on over the security room, just below its cap. corners: [road west, road east, yard east, yard west]. */
export function roomRoof(corners, z, sheet) {
  const [a, b, c, d] = corners, e = (p, q, m) => { const L = len(p, q); return mid(p, q, m / L); }, A = e(a, d, 0.08), D = e(d, a, 0.08), B = e(e(b, a, 0.08), e(c, d, 0.08), 0.08), C = e(e(c, d, 0.08), e(b, a, 0.08), 0.08), w = len(a, b), l = len(a, d);
  sheet.quad([...D, z], [...C, z], [...B, z], [...A, z], ROOF_B, [[0, l], [w, l], [w, 0], [0, 0]]);
}

/** Doors and windows on the yard side of the east shed (assumed: not seen in any picture). */
export function shedBOpenings(site, steel) {
  const P = site.COMPOUND.boundarySheds[1].polygonB, d = unit(P[5], P[4]), out = [d[1], -d[0]];
  const flat = (m, w, h0, h1, kind) => {
    const p = [P[5][0] + d[0] * m + out[0] * 0.02, P[5][1] + d[1] * m + out[1] * 0.02], g = site.yardZ(...p), q = (k, o = 0) => [p[0] + d[0] * k + out[0] * o, p[1] + d[1] * k + out[1] * o];
    steel.strip(q(0), q(w), [[g + h0, g + h0, FRAME], [g + h1, g + h1, FRAME]]);
    for (const [k0, k1] of kind === 'door' ? [[0.06, w - 0.06]] : [[0.05, w / 2 - 0.02], [w / 2 + 0.02, w - 0.05]]) steel.strip(q(k0, 0.012), q(k1, 0.012), [[g + h0 + (kind === 'door' ? 0 : 0.05), g + h0 + (kind === 'door' ? 0 : 0.05), kind === 'door' ? DOOR : GLASS], [g + h1 - 0.05, g + h1 - 0.05, kind === 'door' ? DOOR : shade(GLASS, 1.6)]]);
  };
  flat(1.2, 1.5, 1, 2.2); flat(4.2, 1, 0.05, 2.15, 'door'); flat(6.2, 1.5, 1, 2.2); flat(9, 1.5, 1, 2.2);
}

/** White round tank between the sheds, on a low plinth. */
export function roundTank(site, pens) {
  const { at: [u, v], r, h } = site.COMPOUND.roundTank, z = site.yardZ(u, v), g = pens.render.g, n = 20, P = (k) => [u, z + k, -v];
  g.tube(P(-0.3), P(0.15), r + 0.12, r + 0.12, n, FLOOR, { caps: 'b' });
  g.tube(P(0.15), P(h - 0.12), r, r, n, shade(TANK, 0.94), { colorB: TANK });
  g.tube(P(h - 0.12), P(h + 0.08), r + 0.03, 0.35, n, TANK, { caps: 'b' });
}

/** Red lattice mast with two pale flue pipes inside it: from photo 3 (width assumed). */
export function mast(site, steel) {
  const { at: [u, v], h } = site.COMPOUND.mast, z = site.yardZ(u, v), w = 0.55, bay = 1.12, n = Math.round((h - 1.2) / bay), c = [[-w, -w], [w, -w], [w, w], [-w, w]];
  for (const [x, y] of c) steel.post(u + x, v + y, [1, 0], 0.045, 0.045, z - 0.2, z + n * bay, RED);
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) {
    const [p, q] = [c[k], c[(k + 1) % 4]], z0 = z + i * bay, z1 = z0 + bay, at = (e, zz) => [u + e[0], v + e[1], zz];
    steel.bar(at(p, z1), at(q, z1), 0.04, 0.05, RED);
    steel.bar(at(i % 2 ? p : q, z0), at(i % 2 ? q : p, z1), 0.035, 0.035, shade(RED, 0.9));
  }
  for (const f of [0.5, 1]) { const zz = z + Math.round(n * f) * bay; steel.post(u, v, [1, 0], w + 0.22, w + 0.22, zz, zz + 0.05, shade(RED, 0.8), { bottom: true }); }   // two small platforms
  for (const [x, y] of [[-0.24, 0.1], [0.24, -0.1]]) {
    const t = z + h - (x > 0 ? 0.35 : 0), P = (a, b, zz) => [u + a, zz, -(v + b)];
    steel.g.tube(P(x, y, z), P(x, y, t), 0.13, 0.13, 8, PIPE); steel.g.tube(P(x, y, t - 0.02), P(x + 0.5, y, t + 0.12), 0.13, 0.13, 8, shade(PIPE, 0.8), { caps: 'ab' });
  }
}

/** Motorcycle shelter outside the north wall: grey sheet falling to the road on blue-grey posts. */
export function shelter(site, pens) {
  const M = site.COMPOUND.motorcycleShelter, [A, B, BW, AW] = M.polygonB, n = Math.round(M.length / 4), { sheet, steel, render } = pens, d = unit(A, B), out = [-d[1], d[0]];
  const g = (p) => site.outsideZ(p[0], p[1], 0), lift = 0.03;
  for (let i = 0; i < n; i++) {
    const a = mid(A, B, i / n), b = mid(A, B, (i + 1) / n), c = mid(AW, BW, (i + 1) / n), e = mid(AW, BW, i / n), z = (p, h) => g(p) + h, s = M.length / n, o = i * s;
    const q = [[...a, z(a, M.zRoad)], [...b, z(b, M.zRoad)], [...c, z(b, M.zWall)], [...e, z(a, M.zWall)]], k = 0.95 + 0.1 * ((i * 7) % 5) / 5;   // the wall edge stays level with the road edge of its bay
    sheet.quad(q[1], q[0], q[3], q[2], [shade(ROOF_LOW, k * 0.94), shade(ROOF_LOW, k * 0.94), shade(ROOF_LOW, k), shade(ROOF_LOW, k)], [[-o - s, 0], [-o, 0], [-o, M.depth], [-o - s, M.depth]]);
    const down = (p) => [p[0], p[1], p[2] - lift];
    sheet.quad(down(q[0]), down(q[1]), down(q[2]), down(q[3]), INSIDE, [[o, 0], [o + s, 0], [o + s, M.depth], [o, M.depth]]);
    ribEdge(steel, b, a, q[1][2] - 0.01, q[0][2] - 0.01, lin(0x9a978d), 0.2, 0.03);
  }
  for (let i = 0; i <= n; i++) {
    const t = Math.min(0.998, Math.max(0.002, i / n)), p = mid(A, B, t), w = mid(AW, BW, t), f = [p[0] - out[0] * 0.3, p[1] - out[1] * 0.3], z = g(p);
    render.post(f[0], f[1], d, 0.14, 0.14, z - 0.2, z + 0.22, FLOOR);
    steel.post(f[0], f[1], d, 0.035, 0.035, z + 0.2, z + M.zRoad - 0.05, BLUE, { top: false });
    steel.bar([...p, z + M.zRoad - 0.08], [...w, z + M.zWall - 0.08], 0.05, 0.08, BLUE);
  }
  for (const [p, q, h] of [[A, B, M.zRoad - 0.02], [AW, BW, M.zWall - 0.02]]) { const o = h < M.zWall - 0.1 ? -0.3 : 0.12, m = (e) => [e[0] + out[0] * o, e[1] + out[1] * o, g(e) + h - 0.03];
    let prev = m(p); for (let i = 1; i <= n; i++) { const e = mid(p, q, i / n), t = mid(A, B, i / n), c = [e[0] + out[0] * o, e[1] + out[1] * o, g(t) + h - 0.03]; steel.bar(i === 1 ? [prev[0], prev[1], g(A) + h - 0.03] : prev, c, 0.05, 0.06, BLUE); prev = c; } }
}
