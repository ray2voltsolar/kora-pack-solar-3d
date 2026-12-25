// ============================================================================
//  HALL — the inside of the production hall, seen only from the walkthrough (from photos 17, 18 and the site video,
//  24 s to 45 s). Built from the hall kit and merged into about sixteen meshes, the light baked into the vertex colours
//  and a floor light map: no scene light, no shadow map and no fog reach it, so it looks the same at every hour.
//  Geometry is laid out in the BUILDING frame (local X = u, Y = up, Z = -v).
//  buildHall(ctx) -> { group, porch, colliders, dispose, stats, contains(worldPosition) }; group.visible is the caller's.
//  porch: the walkway and canopy piece outside the open bay, for when the building itself is hidden.
// ============================================================================
import { build as kit } from '../kit/hall.js';
import { build as surface } from '../kit/surfaces.js';
import { Builder, rng } from '../kit/hall-common.js';
import { DOOR_V } from '../walk/hall-tour.js';

const EXPOSURE = 0.68;                    // the app's day exposure; other hours are compensated
const COLUMNS = [-11.7, 11.7];            // assumed: two rows of slender props under the 70 m rafters
const POOL_CELL = 1;                      // metres, grid of the daylight under the skylights
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export async function buildHall(ctx) {
  const { THREE, site } = ctx, B = site.BUILDING, M = B.main;
  const low = ctx.quality !== 'high', detail = low ? 'low' : 'high';                // only computers get the fine kit models
  const U = M.u1 - 0.02, VN = B.frontWall.v - 0.15, VS = M.v0 + 0.15;               // inner faces of the walls
  const eave = site.EAVE_Z - 0.3, ridge = site.RIDGE_Z - 0.3;                        // purlin base: the lining lies under the real roof
  const WALL = eave + 0.21, PLINTH = M.plinthZ;
  const sheetZ = (u) => WALL + (U - Math.abs(u)) * (ridge - eave) / M.u1;            // underside of the roof at u
  const lines = B.bayLines;
  const doors = M.eastDoors, open = doors.find((d) => d.v === DOOR_V) ?? doors[0];
  const random = rng(41);

  const group = new THREE.Group(); group.name = 'hall';
  const frame = site.buildingFrame(THREE); group.add(frame);

  // ---------------------------------------------------------------- daylight
  const nu = Math.ceil(2 * M.u1 / POOL_CELL) + 1, nv = Math.ceil((M.v1 - M.v0) / POOL_CELL) + 1;
  const pools = new Float32Array(nu * nv);
  for (const k of site.SKYLIGHTS) {
    for (let j = 0; j < nv; j++) {
      const dv = Math.max(0, Math.abs(M.v0 + j * POOL_CELL - k.v) - k.wid / 2);
      if (dv > 6) continue;
      for (let i = 0; i < nu; i++) {
        const du = Math.max(0, Math.abs(-M.u1 + i * POOL_CELL - k.u) - k.len / 2);
        if (du < 6) pools[j * nu + i] += Math.exp(-(du * du + dv * dv) / 6.5);
      }
    }
  }
  const poolAt = (u, v) => {
    const x = clamp((u + M.u1) / POOL_CELL, 0, nu - 1.001), y = clamp((v - M.v0) / POOL_CELL, 0, nv - 1.001);
    const i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * nu + i;
    return Math.min(1, (pools[k] * (1 - a) + pools[k + 1] * a) * (1 - b) + (pools[k + nu] * (1 - a) + pools[k + nu + 1] * a) * b);
  };
  const doorGlow = (u, v) => Math.exp(-((U - u) ** 2 / 40 + (v - open.v) ** 2 / 14));

  // ---------------------------------------------------------------- merged buckets
  // Stock and fittings are bucketed by sixth of the floor, so that what lies behind the visitor is not drawn.
  const sinks = new Map();
  const bucket = (key) => sinks.get(key) ?? sinks.set(key, { pos: [], nor: [], uv: [], col: [], idx: [] }).get(key);
  const zone = (u, v) => `${u < 0 ? 'w' : 'e'}${v < -20 ? 's' : v < 20 ? 'm' : 'n'}`;
  const maps = { paint: null, goods: null, roof: null };
  let glowGain = 1.9;

  // Light on a surface at (x, y, z) with normal n: fill from all round, floor bounce, skylight pools and the open door.
  function light(x, y, z, nx, ny, nz) {
    const v = -z, pool = poolAt(x, v);
    let k = 1.02 + 0.66 * Math.max(0, ny) + 0.06 * Math.min(0, ny) + 0.2 * nx - 0.12 * nz;
    k += pool * (0.1 + 0.34 * Math.max(0, ny)) + 0.5 * doorGlow(x, v);
    if (ny < 0.7 && y < 1.3) k *= 0.7 + 0.3 * Math.max(0, y) / 1.3;                 // contact shade above the floor
    return k;
  }
  // Bakes one geometry, placed by `m`, into a bucket. tone: [r, g, b] factor; flat: no light (glowing surfaces).
  function bake(name, geometry, m, tone = [1, 1, 1], flat = false) {
    const e = m.elements, s = bucket(name === 'goods' || name === 'paint' ? `${name}:${e[12] || e[14] ? zone(e[12], -e[14]) : 'all'}` : name);
    const p = geometry.attributes.position.array, n = geometry.attributes.normal.array;
    const t = geometry.attributes.uv.array, c = geometry.attributes.color.array, index = geometry.index.array;
    const base = s.pos.length / 3;
    for (let i = 0, j = 0; i < p.length; i += 3, j += 2) {
      const x = e[0] * p[i] + e[4] * p[i + 1] + e[8] * p[i + 2] + e[12], y = e[1] * p[i] + e[5] * p[i + 1] + e[9] * p[i + 2] + e[13];
      const z = e[2] * p[i] + e[6] * p[i + 1] + e[10] * p[i + 2] + e[14];
      let nx = e[0] * n[i] + e[4] * n[i + 1] + e[8] * n[i + 2], ny = e[1] * n[i] + e[5] * n[i + 1] + e[9] * n[i + 2];
      let nz = e[2] * n[i] + e[6] * n[i + 1] + e[10] * n[i + 2];
      const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
      const swatch = name === 'roof' && t[j] > 0.9 ? 1.95 : 1;                        // the purlins of the kit's lining
      const k = flat ? 1 : light(x, y, z, nx, ny, nz) * swatch;
      s.pos.push(x, y, z); s.nor.push(nx, ny, nz); s.uv.push(t[j], t[j + 1]);
      s.col.push(c[i] * k * tone[0], c[i + 1] * k * tone[1], c[i + 2] * k * tone[2]);
    }
    for (let i = 0; i < index.length; i++) s.idx.push(base + index[i]);
  }

  const cache = new Map();
  async function item(name, options = {}, level = detail) {
    const key = JSON.stringify([name, level, options]);
    if (!cache.has(key)) cache.set(key, await kit(ctx, { item: name, detail: level, ...options }));
    return cache.get(key);
  }
  const at = (u, y, v, turn = 0, k = 1) => new THREE.Matrix4().compose(new THREE.Vector3(u, y, -v),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(k, k, k));
  function put(built, m, { tone, skip } = {}) {
    for (const part of built.parts) {
      const mat = part.material.name;
      if (mat === skip || !mat) continue;                                            // unnamed: clear guards of the machines
      if (mat === 'hall-glow') { glowGain = part.material.color.r; bake('glow', part.geometry, m, tone ?? [0.92, 0.94, 0.93], true); continue; }
      if (mat.startsWith('goods')) { maps.goods ??= part.material.map; bake('goods', part.geometry, m, tone); continue; }
      if (mat === 'hall-ribbed-roof') { maps.roof ??= part.material.map; bake('roof', part.geometry, m, [0.69, 0.645, 0.585]); continue; }
      maps.paint ??= part.material.map;
      bake('paint', part.geometry, m, tone);
    }
  }

  // ---------------------------------------------------------------- frames, purlins, roof lining, skylights
  const portal = await item('portalframe', { span: 2 * M.u1, eave, ridge, columns: COLUMNS });
  for (const v of lines) put(portal, at(0, 0, clamp(v, VS + 0.3, VN - 0.3)), { tone: [0.93, 0.92, 0.85] });
  await ctx.breathe?.();
  for (let i = 1; i < lines.length; i++) {
    const v0 = (lines[i - 1] + lines[i]) / 2, half = (lines[i] - lines[i - 1]) / 2;
    const skylights = site.SKYLIGHTS.filter((k) => Math.abs(k.v - v0) < half)
      .map((k) => ({ side: k.u < 0 ? 'left' : 'right', fromRidge: Math.abs(k.u), z: v0 - k.v, length: k.len, width: k.wid * 1.6 }));
    const roof = await item('purlinbay', { span: 2 * M.u1, eave, ridge, bay: 2 * half, girts: false, skylights });
    put(roof, at(0, 0, v0), { skip: 'hall-roof-exterior', tone: [1.45, 1.5, 1.5] });          // the sheets shine
  }
  await ctx.breathe?.();

  // ---------------------------------------------------------------- walls, doors, fittings (own geometry)
  const own = new Builder(THREE, { tile: 2 }), ribs = new Builder(THREE, { tile: 2 }), lit = new Builder(THREE, { tile: 2 });   // lit: what glows
  const bp = (u, y, v) => [u, y, -v];
  // A flat piece of wall: corners as [along, height]; place() turns them into points; uv runs along the wall for the ribs.
  const panel = (b, place, pts, hex, shade = 1) => {
    const uv = [pts[0][0] / 2, 0.02 + pts[0][1] / 20, pts[2][0] / 2, 0.02 + pts[2][1] / 20];
    const P = pts.map(([a, y]) => place(a, y));
    if (b === ribs) {                                                               // ribs stand upright: swap the texture axes
      const k = P.map((o, j) => b.vert(o[0], o[1], o[2], ...place.n, 0.02 + pts[j][1] / 14, pts[j][0] / 2, hex, Array.isArray(shade) ? shade[j] : shade));
      b.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
    } else b.quad(P[0], P[1], P[2], P[3], hex, { uv, shade });
  };
  const wallOf = (n, fn) => Object.assign(fn, { n });
  // Each wall is looked at from inside: `along` increases to the viewer's right.
  const east = wallOf([-1, 0, 0], (a, y) => bp(U, y, -a));
  const west = wallOf([1, 0, 0], (a, y) => bp(-U, y, a));
  const north = wallOf([0, 0, 1], (a, y) => bp(a, y, VN));
  const south = wallOf([0, 0, -1], (a, y) => bp(-a, y, VS));
  const CLAD = 0xc3c7bd, PLASTER = 0xccc8b8, BASE = 0x7d796e, GIRT = 0x8f9188;
  function strip(place, a0, a1, from = 0) {
    if (a1 - a0 < 0.01) return;
    const rect = (b, y0, y1, hex, s0 = 1, s1 = 1) => y1 > y0 && panel(b, place, [[a0, y0], [a1, y0], [a1, y1], [a0, y1]], hex, [s0, s0, s1, s1]);
    rect(own, from, 0.28, BASE);
    rect(own, Math.max(from, 0.28), PLINTH, PLASTER, 0.92, 1);
    rect(ribs, Math.max(from, PLINTH), 6, CLAD, 1.02, 0.98);
    rect(ribs, Math.max(from, 6), WALL, CLAD, 0.98, 0.84);
    const n = place.n;                                                               // wall girts stand proud of the sheet
    for (const y of [PLINTH, 5.45, 8.3]) if (y >= from) {
      const [p0, p1] = [place(a0, y), place(a1, y)], mid = [0, 1, 2].map((i) => (p0[i] + p1[i]) / 2 + n[i] * 0.05);
      own.box(mid[0], y, mid[2], n[0] ? 0.09 : a1 - a0, 0.11, n[0] ? a1 - a0 : 0.09, GIRT, { faces: 'xXyzZ' });
    }
  }
  for (let i = 1; i < lines.length; i++) {
    const a = Math.max(lines[i - 1], VS), b = Math.min(lines[i], VN);
    strip(west, a, b);
    let from = -b;                                                                 // the east wall runs the other way, cut at the doors
    for (const d of [...doors].sort((p, q) => q.v - p.v)) {
      const d0 = -d.v - d.w / 2, d1 = -d.v + d.w / 2, lo = Math.max(from, d0), hi = Math.min(-a, d1);
      if (hi <= lo) continue;
      strip(east, from, lo); strip(east, lo, hi, d.h); from = hi;
    }
    strip(east, from, -a);
  }
  for (const place of [north, south]) {
    for (let a = -U; a < U - 0.01; a += U / 5) {
      const b = Math.min(a + U / 5, U);
      strip(place, a, b);
      panel(ribs, place, [[a, WALL], [b, WALL], [b, sheetZ(b)], [a, sheetZ(a)]], CLAD, 0.84);
    }
  }
  // Door frames; the closed shutters are a ribbed curtain with a hood.
  for (const d of doors) {
    for (const s of [-1, 1]) own.box(U - 0.09, 0, -(d.v + s * (d.w / 2 + 0.06)), 0.18, d.h, 0.12, 0x8d8c84);
    own.box(U - 0.19, d.h, -d.v, 0.38, 0.34, d.w + 0.3, 0xa9a79e);
    if (d !== open) {
      for (let j = 0; j < 14; j++) own.box(U - 0.05, j * d.h / 14, -d.v, 0.04, d.h / 14 - 0.014, d.w, j % 2 ? 0x9a9a92 : 0xa6a69d, { faces: 'xY' });
    } else {
      own.box(U - 0.17, d.h - 0.22, -d.v, 0.06, 0.22, d.w, 0x8f8f87);                  // rolled-up curtain's bottom rail
      own.box(U - 0.02, 0, -d.v, 0.04, 0.045, d.w, 0x77756d);                       // floor track
    }
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      own.cyl(bp(U - 0.55, i * 0.22, d.v + s * (d.w / 2 + 0.35)), bp(U - 0.55, (i + 1) * 0.22, d.v + s * (d.w / 2 + 0.35)), 0.065, i % 2 ? 0x2a2b2a : 0xd9aa2c, { seg: 6, caps: i === 3 });
    }
  }
  // Just outside the open bay: the walkway slab and the canopy overhead, so that the east side may stay hidden.
  const reach = B.eastCanopy.u1 - M.u1, out = M.u1 + reach / 2;
  const outside = new Builder(THREE, { tile: 2 });
  outside.box(out, 0, -open.v, reach, 0.075, open.w + 5, 0xb3a68d, { faces: 'XzZY' });
  outside.box(out, 3.9, -open.v, reach, 0.12, open.w + 9, 0x8d918c, { faces: 'XzZyY' });

  // White partitioned room in the north-east corner (from photo 17; size assumed).
  const room = { u0: 24.5, u1: U, v0: 46.5, v1: VN, h: 3.3 };
  own.box((room.u0 + room.u1) / 2, 0, -(room.v0 + room.v1) / 2, room.u1 - room.u0, room.h, room.v1 - room.v0, 0xe9e8e1, { faces: 'xZY', ao: [0.92, 1] });
  for (let u = room.u0 + 1.2; u < room.u1 - 1.4; u += 2.1) own.box(u + 0.7, 1.15, -room.v0 + 0.01, 1.5, 1.2, 0.02, 0x4d5a5e, { faces: 'Z' });
  own.box(room.u0 - 0.01, 0, -(room.v0 + 2), 0.02, 2.2, 1.1, 0x6f6a60, { faces: 'x' });
  own.box((room.u0 + room.u1) / 2, room.h, -room.v0 - 0.02, room.u1 - room.u0, 0.12, 0.1, 0x9b3f31, { faces: 'xyZY' });

  // Red-oxide service pipes under the eaves and across two bays, and the cable tray (from photos 17, 18).
  const red = 0xa9503a;
  for (const [u, y] of [[-U + 0.45, 6.5], [U - 0.45, 7.35]]) own.cyl(bp(u, y, VS + 0.2), bp(u, y, VN - 0.2), 0.075, red, { seg: 5, caps: false });
  for (const v of [-18.4, 36.9]) own.cyl(bp(-U + 0.45, 6.5, v), bp(U - 0.45, 6.5, v), 0.06, red, { seg: 5, caps: false });
  for (const u of [-20.3, 8.1]) {
    own.box(u, 5.7, -(VS + VN) / 2, 0.34, 0.035, VN - VS - 3, 0xb9bbb2, { faces: 'xXyY' });
    for (const v of lines.slice(1, -1)) own.cyl(bp(u, 5.73, v + 0.25), bp(u, sheetZ(u) - 0.3, v + 0.25), 0.012, 0x8c8e86, { seg: 3, caps: false });
  }
  // Column guards.
  for (const u of COLUMNS) for (const v of lines.slice(1, -1)) {
    for (let i = 0; i < 4; i++) own.box(u, i * 0.24, -v, 0.5, 0.24, 0.36, i % 2 ? 0x2b2c2b : 0xd8a92b, { faces: i === 3 ? 'xXzZY' : 'xXzZ' });
  }

  // LED high bays.
  const lampU = [-29, -17.5, -5.8, 5.8, 17.5, 29], lampY = 6.7;
  for (const u of lampU) for (let v = -52.5; v <= 52.5; v += 15) {
    own.cyl(bp(u, lampY + 0.2, v), bp(u, sheetZ(u) - 0.25, v), 0.012, 0x777970, { seg: 3, caps: false });
    own.cyl(bp(u, lampY, v), bp(u, lampY + 0.2, v), 0.3, 0x565a5a, { seg: 8, caps: false, r2: 0.11 });
    const q = [[-0.21, -0.21], [-0.21, 0.21], [0.21, 0.21], [0.21, -0.21]].map(([a, b]) => [u + a, lampY + 0.015, -v + b]);
    own.quad(q[0], q[3], q[2], q[1], 0x6d7070);
    lit.quad(...[0, 3, 2, 1].map((i) => [q[i][0], q[i][1] - 0.008, q[i][2]]), 0xfbfcf4);
  }

  // Yellow lane lines.
  const LANE = 0xe0b12f;
  const line = (u0, v0, u1, v1) => own.quad(bp(u0, 0.045, v0), bp(u1, 0.045, v0), bp(u1, 0.045, v1), bp(u0, 0.045, v1), LANE);
  const along = (u, v0, v1) => line(u - 0.075, v0, u + 0.075, v1), across = (v, u0, u1) => line(u0, v - 0.075, u1, v + 0.075);
  const crossV = [[17, 23], [-33, -27]];
  for (const u of [1.6, 6.4, -21, -17, 29.2]) {
    let v0 = VS + 2;
    for (const [a, b] of [...crossV].sort((p, q) => p[0] - q[0])) { along(u, v0, a); v0 = b; }
    along(u, v0, u > 24 ? room.v0 - 1 : VN - 2);
  }
  for (const [a, b] of crossV) for (const v of [a, b]) {
    let u0 = -U + 1.2;
    for (const [g0, g1] of [[-21, -17], [1.6, 6.4], [29.2, 32.4]]) { across(v, u0, g0); u0 = g1; }
    across(v, u0, U - 0.8);
  }

  // ---------------------------------------------------------------- windows
  const windowAt = async (width, height, m) => put(await item('highwindow', { width, height }), m);
  const ew = M.eastWindows, ww = B.westWall.windows;
  for (let i = 1; i < lines.length; i++) {
    const v = (lines[i - 1] + lines[i]) / 2;
    await windowAt(ew.w * 1.8, ew.z1 - ew.z0, at(U - 0.09, ew.z0, v, Math.PI / 2));
    if (Math.abs(v - ww.replacedV) > 1) await windowAt(ww.w * 1.3, ww.z1 - ww.z0, at(-U + 0.09, ww.z0, v, -Math.PI / 2));
  }
  for (const w of B.frontWall.white.windows) await windowAt(w.w * 1.3, w.z1 - w.z0, at(w.u, w.z0, VN - 0.09, 0));
  for (const u of [-24, -8, 8, 24]) await windowAt(1.6, 2.2, at(u, 5.2, VS + 0.09, Math.PI));
  // Daylight through the louvre band of the west wall.
  const lv = B.westWall.louvre;
  for (let i = 1; i < lines.length; i++) {
    const a = lines[i - 1] + 0.5, b = lines[i] - 0.5;
    if (b > lv.none[0] && a < lv.none[1]) continue;
    lit.quad(bp(-U + 0.02, lv.z0, a), bp(-U + 0.02, lv.z0, b), bp(-U + 0.02, lv.z1, b), bp(-U + 0.02, lv.z1, a), 0x767c78);
    for (let j = 1; j < 4; j++) own.box(-U + 0.05, lv.z0 + j * (lv.z1 - lv.z0) / 4, -(a + b) / 2, 0.05, 0.06, b - a, 0x8e918a, { faces: 'XyY' });
  }

  // ---------------------------------------------------------------- goods and machines
  const solids = [], shadows = [];                                                  // [u0, v0, u1, v1, height]
  const extra = new Builder(THREE, { tile: 2 });                                    // own goods and machines
  const shade = (u, v, du, dv, k = 0.5) => shadows.push([u - du, v - dv, u + du, v + dv, k]);
  const TOURED = [[31, 20], [23, 20], [15, 20], [8, 21], [1, 21.6], [-7, 21.7], [-12, 19], [3, 18.5]];
  const offTour = (u, v) => Math.min(...TOURED.map(([a, b]) => Math.hypot(u - a, v - b)));
  const level = (u, v) => (!low && offTour(u, v) < 9 ? 'high' : 'low');
  const tint = () => { const k = 0.7 + random() * 0.24; return [k, k * (0.98 + random() * 0.04), k * (0.97 + random() * 0.1)]; };
  async function goods(u, v, turn, type, variant, k = 1) {
    const white = type === 'sheetstack' && variant < 2 ? 1.3 : 1;                  // wrapped and coated board is pale
    put(await item(type, { variant, seed: variant + 3 }, level(u, v)), at(u, 0, v, turn, k), { tone: tint().map((t) => t * white) });
    shade(u, v, 0.62 * k, 0.56 * k);
  }
  // A field of pallets: files run along v; whole files or runs are left empty so that the floor shows between the stacks.
  async function field(u0, v0, u1, v1, { fill = 0.88, sheets = 0.15, board = 0.05 } = {}) {
    const du = 1.42, dv = 1.3, nx = Math.floor((u1 - u0) / du), ny = Math.floor((v1 - v0) / dv);
    for (let i = 0; i < nx; i++) {
      const u = u0 + (i + 0.5) * (u1 - u0) / nx;
      let start = null, type = 'palletcartons', variant = 0, k = 1;
      for (let j = 0; j <= ny; j++) {
        const v = v0 + (j + 0.5) * dv;
        if (j % 3 === 0) {                                                           // a lot of three pallets of one kind
          const roll = random();
          type = roll < board + sheets ? 'sheetstack' : 'palletcartons';
          variant = type === 'sheetstack' ? (roll < board ? 2 : roll < board + sheets / 2 ? 0 : 1) : (random() * 3) | 0;
          k = 0.74 + random() * 0.28;
          if (random() > fill) type = null;
        }
        const filled = j < ny && type !== null && random() > 0.04;
        if (filled) {
          // Away from the tour, part of the cartons is shown as the kit's lighter board bundle.
          const far = offTour(u, v), bundle = type === 'palletcartons' && (far > 13 || (far > 8 && (variant !== 0 || (i + j) % 2 === 0)));
          await goods(u + (random() - 0.5) * 0.1, v, (random() - 0.5) * 0.12, bundle ? 'sheetstack' : type, bundle ? 2 : variant, k);
          start ??= j;
        }
        else if (start !== null) { solids.push([u - 0.62, v0 + start * dv, u + 0.62, v0 + j * dv, 1.5]); start = null; }
      }
    }
  }
  // East of the main aisle: cartons waiting for dispatch.
  for (const [a, b] of [[-57, -34.5], [-25.5, 15], [25, 39]]) {
    await field(7.4, a, 11, b);
    await field(12.6, a, 28.2, b, { fill: 0.76 });
    await ctx.breathe?.();
  }
  await field(7.4, 44, 11, 57);
  await field(12.6, 44, 23.5, 57, { fill: 0.82, sheets: 0.3 });
  // South end and the far north-west: board and printed sheet stocks.
  await field(-16, -57, -13, -36, { sheets: 0.7, board: 0.25 });
  await field(-10, -57, 0.6, -36, { fill: 0.74, sheets: 0.6, board: 0.2 });
  await field(-33.8, -57, -30.6, -36, { sheets: 0.6, board: 0.3 });
  await field(-33.8, 45, -28.2, 57, { sheets: 0.5, board: 0.2 });
  await field(-16, 44, -13, 57, { sheets: 0.4 });
  await ctx.breathe?.();

  // Printing presses along the west side, the folder-gluer lines in the middle.
  const press = await item('offsetpress', {}, detail);
  for (const v of [-46, -18, -2, 33]) {
    put(press, at(-27, 0, v, -Math.PI / 2));
    solids.push([-28.7, v - 6.2, -25.2, v + 6.2, 2.2]); shade(-27, v, 1.3, 6.2, 0.55);
    for (const [u, dv] of [[-23.3, -4.5], [-23.4, -3.1], [-23.3, 4.6]]) await goods(u, v + dv, 0.06, 'sheetstack', (random() * 2) | 0);
    solids.push([-24, v - 5.1, -22.6, v - 2.5, 1.5], [-24, v + 4, -22.6, v + 5.2, 1.5]);
  }
  const gluer = await item('foldergluer', {}, detail);
  for (const [u, v] of [[-7, -17], [-7, 6], [-14.6, -10]]) {
    put(gluer, at(u, 0, v, Math.PI / 2));
    solids.push([u - 1, v - 7.1, u + 1, v + 7.1, 1.7]); shade(u, v, 0.8, 7, 0.62);
    for (const [du, dv] of [[1.8, -5.5], [1.8, 5]]) { await goods(u + du, v + dv, 0, 'palletcartons', (random() * 3) | 0, 0.85); solids.push([u + du - 0.6, v + dv - 0.6, u + du + 0.6, v + dv + 0.6, 1.4]); }
  }
  await field(-3, -24, 0.4, 13, { fill: 0.6, sheets: 0.4 });

  // Finishing and packing benches.
  const bench = await item('worktable', { length: 2.6, stools: 4 }, detail);
  for (const v of [26.6, 30.6, 34.6, 38.2]) {
    for (const u of [-14.3, -8.4, -5.2, -2]) { put(bench, at(u, 0, v)); shade(u, v, 1.35, 0.75, 0.66); }
    solids.push([-15.7, v - 0.8, -12.9, v + 0.8, 1.1], [-9.8, v - 0.8, -0.6, v + 0.8, 1.1]);
  }
  for (const v of [-22, -16, -10, -4]) { put(bench, at(-32, 0, v + 16, Math.PI / 2)); shade(-32, v + 16, 0.75, 1.35, 0.66); solids.push([-32.8, v + 14.6, -31.2, v + 17.4, 1.1]); }

  // Orange racking along the east wall and across the south end.
  const rack = await item('rackbay', { height: 3.3, levels: 3 }, detail);
  async function racks(u, v, turn, du, dv) {
    put(rack, at(u, 0, v, turn), { tone: tint() });
    for (const y of [0.17, 1.48]) for (const k of [-0.62, 0.66]) {                    // cartons on the two lower decks
      const w = 0.8 + random() * 0.4, h = 0.4 + random() * 0.55, [x, z] = du < dv ? [0, k] : [k, 0];
      extra.box(u + x, y, -v - z, du < dv ? 0.7 : w, h, du < dv ? w : 0.7, [0x9c7c55, 0xab8a60, 0x8e714e, 0xc9c6bc][(random() * 4) | 0], { faces: 'xXzZY', ao: [0.82, 1] });
    }
    shade(u, v, du, dv, 0.62); solids.push([u - du, v - dv, u + du, v + dv, 3.3]);
  }
  for (const [a, b] of [[-56, -35], [-25.5, 15.5], [24.5, 44]]) for (let v = a + 1.4; v < b - 1.3; v += 2.75) await racks(U - 0.75, v, -Math.PI / 2, 0.55, 1.38);
  for (let u = 9; u < 25; u += 2.75) await racks(u, VS + 0.75, 0, 1.38, 0.55);

  // Cabinet machines (die cutters, laminators): feeder pile, enclosed body with windows, delivery table (site video).
  function cabinet(u, v, turn) {
    const b = extra.at(u, 0, -v, 0, turn);
    const body = random() < 0.6 ? 0xe4e4de : 0xc9d0cc;
    b.box(0, 0, 0, 4.4, 0.18, 1.7, 0x3f4344, { faces: 'xXzZY' });
    b.box(0.2, 0.18, 0, 2.1, 1.55, 1.6, body, { faces: 'xXzZY', ao: [0.86, 1] });
    b.box(-0.1, 1.73, 0, 1.2, 0.3, 1.3, body, { faces: 'xXzZY' });
    for (const s of [-1, 1]) {
      b.box(0.55, 0.98, s * 0.806, 0.85, 0.5, 0.012, 0x46545a, { faces: s > 0 ? 'Z' : 'z' });
      b.box(-0.45, 0.55, s * 0.806, 0.5, 0.8, 0.012, 0xa9adaa, { faces: s > 0 ? 'Z' : 'z' });
    }
    b.box(-1.55, 0.75, 0, 1.4, 0.09, 1.25, 0x80898b);                               // feed table
    b.box(-1.7, 0.18, 0, 1.0, 0.57, 1.15, 0xd8d6cc, { faces: 'xXzZ' });
    b.box(1.75, 0.6, 0, 1.0, 0.08, 1.3, 0x80898b);
    b.box(1.8, 0.18, 0, 0.8, 0.42, 1.05, 0xe2e0d6, { faces: 'xXzZ' });
    b.box(0.95, 1.73, 0.55, 0.3, 0.26, 0.1, 0x2c3032);                               // control screen
    b.pop();
    const half = Math.abs(Math.cos(turn)) > 0.5 ? [2.3, 0.9] : [0.9, 2.3];
    shade(u, v, half[0], half[1], 0.58); solids.push([u - half[0], v - half[1], u + half[0], v + half[1], 2]);
  }
  const half = Math.PI / 2;
  for (const [u, v, turn] of [[-14.4, 6.5, half], [-14.4, -23, half], [-10.1, -22.5, half], [-27, -55, 0], [-27, 46, half],
    [-10.7, 8, half]]) cabinet(u, v, turn);
  // Stacks of blue and green trays beside the machines, and white screens at the finishing benches.
  for (const [u, v, n] of [[-23.6, -25.8, 9], [-23.6, 1.5, 7], [-23.6, 25.6, 9], [-12.6, 0.5, 8], [-4.4, -1, 10], [-12.5, 14, 6], [-17.6, 27, 7], [-30, -25, 8], [-22.8, -34.8, 8]]) {
    const hex = random() < 0.65 ? 0x2f6fa8 : 0x4c8a66;
    for (let i = 0; i < n; i++) {
      const x = u + (i % 2) * 0.62, z = -(v + ((i >> 1) % 2) * 0.46), tall = 1 + ((i * 7 + n) % 4);
      for (let j = 0; j < tall; j++) extra.box(x, j * 0.25, z, 0.58, 0.23, 0.4, hex, { faces: j === tall - 1 ? 'xXzZY' : 'xXzZ' });
    }
    shade(u + 0.3, v + 0.2, 0.75, 0.55, 0.62); solids.push([u - 0.3, v - 0.25, u + 0.95, v + 0.7, 1.1]);
  }
  for (const [u, v, len] of [[-12, 42.3, 7], [-3.5, 42.3, 6], [-33.4, 41, 3]]) {
    extra.box(u, 0.25, -v, len, 1.3, 0.07, 0xd9dbd5);
    for (let a = -len / 2; a <= len / 2 + 0.01; a += len / 4) extra.box(u + a, 0, -v, 0.06, 1.6, 0.09, 0x80868a);
    shade(u, v, len / 2, 0.2, 0.7); solids.push([u - len / 2, v - 0.15, u + len / 2, v + 0.15, 2]);
  }
  // Further stocks on the free floor of the western half.
  await field(-33.8, -26.5, -30.4, -9, { fill: 0.8, sheets: 0.6 });
  await field(-33.8, 25, -30.4, 39, { fill: 0.8, sheets: 0.4 });
  await field(-24.6, 44, -21.8, 57, { sheets: 0.5 });
  await field(-21.6, -57, -18.6, -36, { sheets: 0.6, board: 0.3 });
  await field(-25, 7, -22.4, 15.8, { sheets: 0.5 });

  // ---------------------------------------------------------------- floor
  const floorMap = await surface(ctx, { item: 'concreteapron', detail: 'low' }).then((s) => ({ map: s.material.map, tile: s.tileMetres }), () => ({ map: null, tile: 3 }));
  const W = 256, H = 512, cell = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const v = VS + (y + 0.5) * (VN - VS) / H;
    for (let x = 0; x < W; x++) {
      const u = -U + (x + 0.5) * 2 * U / W;
      const edge = Math.min(u + U, U - u, v - VS, VN - v);
      cell[y * W + x] = (1.3 + 0.66 * poolAt(u, v) + 0.9 * doorGlow(u, v)) * (0.72 + 0.28 * clamp(edge / 2.2, 0, 1));
    }
  }
  const sx = W / (2 * U), sy = H / (VN - VS), SOFT = 0.45;
  for (const [u0, v0, u1, v1, k] of shadows) {
    for (let y = Math.max(0, ((v0 - SOFT - VS) * sy) | 0); y <= Math.min(H - 1, (v1 + SOFT - VS) * sy); y++) {
      const v = VS + (y + 0.5) / sy, dv = Math.max(v0 - v, v - v1, 0);
      for (let x = Math.max(0, ((u0 - SOFT + U) * sx) | 0); x <= Math.min(W - 1, (u1 + SOFT + U) * sx); x++) {
        const u = -U + (x + 0.5) / sx, d = Math.hypot(Math.max(u0 - u, u - u1, 0), dv);
        if (d < SOFT) cell[y * W + x] *= k + (1 - k) * d / SOFT;
      }
    }
  }
  const texels = new Uint8Array(W * H * 4);
  for (let i = 0; i < cell.length; i++) { texels.fill(Math.min(255, Math.round(cell[i] * 255 / 4)), i * 4, i * 4 + 3); texels[i * 4 + 3] = 255; }
  const lightMap = new THREE.DataTexture(texels, W, H);
  lightMap.channel = 1; lightMap.magFilter = THREE.LinearFilter; lightMap.minFilter = THREE.LinearMipmapLinearFilter;
  lightMap.generateMipmaps = true; lightMap.anisotropy = Math.min(4, ctx.maxAnisotropy || 1); lightMap.needsUpdate = true;
  const floorGeometry = new THREE.BufferGeometry();
  const corners = [[-U, VS], [U, VS], [U, VN], [-U, VN]];
  floorGeometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(([u, v]) => bp(u, 0.03, v)), 3));
  floorGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(corners.flatMap(() => [0, 1, 0]), 3));
  floorGeometry.setAttribute('uv', new THREE.Float32BufferAttribute(corners.flatMap(([u, v]) => [u / floorMap.tile, v / floorMap.tile]), 2));
  floorGeometry.setAttribute('uv1', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
  floorGeometry.setIndex([0, 1, 2, 0, 2, 3]);

  // ---------------------------------------------------------------- meshes
  const identity = new THREE.Matrix4();
  bake('paint', own.geometry(), identity);
  if (ribs.tris) bake('roof', ribs.geometry(), identity, [0.86, 0.87, 0.85]);
  bake('paint', extra.geometry(), identity);
  bake('glow', lit.geometry(), identity, [1, 1, 1], true);
  bake('porch', outside.geometry(), identity);
  maps.porch = maps.paint;

  const materials = [];
  const material = (name, options, gain = 1) => {
    const m = new THREE.MeshBasicMaterial({ fog: false, ...options });
    m.name = name; m.userData.gain = gain; materials.push(m); return m;
  };
  function mesh(name, geometry, m) {
    const o = new THREE.Mesh(geometry, m);
    o.name = `hall-${name}`; o.raycast = () => {};
    // The exposure changes with the hour outside; the hall keeps its own light.
    o.onBeforeRender = (renderer) => m.color.setScalar(m.userData.gain * EXPOSURE / renderer.toneMappingExposure);
    frame.add(o);
    return o;
  }
  const shared = {};
  for (const [key, s] of sinks) {
    const name = key.split(':')[0];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(s.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(s.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(s.col, 3));
    g.setIndex(s.idx); g.computeBoundingSphere();
    shared[name] ??= material(`hall-baked-${name}`, { vertexColors: true, map: maps[name] || null }, name === 'glow' ? glowGain : 1);
    mesh(key.replace(':', '-'), g, shared[name]);
  }
  const floor = material('hall-baked-floor', { map: floorMap.map, lightMap, lightMapIntensity: 4 * Math.PI });
  mesh('floor', floorGeometry, floor);

  // ---------------------------------------------------------------- walk: colliders
  const collider = ([u0, v0, u1, v1, h]) => {
    const [cx, , cz] = site.b2w((u0 + u1) / 2, (v0 + v1) / 2, 0);
    return { cx, cz, hx: Math.abs(u1 - u0) / 2, hz: Math.abs(v1 - v0) / 2, angle: -site.ROT, y0: -1.5, y1: h, level: 'ground', b: [u0, v0, u1, v1] };
  };
  const walls = [
    [M.u0, M.v0, M.u0 + 0.25, M.v1], [M.u0, M.v0, M.u1, M.v0 + 0.25], [M.u0, VN, M.u1, M.v1 + 0.35],
  ];
  let from = M.v0;
  for (const d of [open]) { walls.push([M.u1 - 0.25, from, M.u1, d.v - d.w / 2]); from = d.v + d.w / 2; }
  walls.push([M.u1 - 0.25, from, M.u1, M.v1]);
  const colliders = [
    ...walls.map((w) => collider([...w, site.EAVE_Z])),
    ...COLUMNS.flatMap((u) => lines.slice(1, -1).map((v) => collider([u - 0.3, v - 0.22, u + 0.3, v + 0.22, 3]))),
    collider([room.u0, room.v0, room.u1, room.v1, room.h]),
    ...solids.map(collider),
  ];

  // Is this world position under the hall roof? The caller shows the hall (and may hide the rest) while it is.
  const axisU = site.b2w(1, 0, 0), axisV = site.b2w(0, 1, 0), origin = site.b2w(0, 0, 0);
  const contains = (p) => {
    const d = [p.x - origin[0], p.y - origin[1], p.z - origin[2]];
    const along = (axis) => d[0] * (axis[0] - origin[0]) + d[1] * (axis[1] - origin[1]) + d[2] * (axis[2] - origin[2]);
    const u = along(axisU), v = along(axisV);
    return Math.abs(u) < M.u1 + 0.05 && v > M.v0 && v < B.frontWall.v && p.y < eave;
  };

  const meshes = frame.children;
  const stats = {
    tris: meshes.reduce((n, o) => n + o.geometry.index.count / 3, 0), drawCalls: meshes.length,
  };
  return {
    group, colliders, stats, contains, porch: frame.getObjectByName('hall-porch'),
    dispose() {
      group.removeFromParent();
      for (const o of meshes) o.geometry.dispose();
      for (const m of materials) m.dispose();                                       // the textures of the kit are shared
      lightMap.dispose();
      frame.clear();
    },
  };
}
