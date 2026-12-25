// ============================================================================
//  YARD — the ground inside the boundary wall: earth with dry grass and gravel, the paved driveway, forecourt and front lane,
//  concrete aprons and all kerbs. Built in the BUILDING frame on site.yardZ(u, v).
//  Every line comes from site.COMPOUND; only the rounding of the corners, the nose of the bed at the gate and the apron outside
//  the gate are added here.
// ============================================================================
import { Sheet, rounded, scatter, polygonDistance, polylineDistance } from './yard-mesh.js';
import { yardMaterials, concreteMaterial } from './yard-material.js';

const PAVER = 1.8, CONCRETE = 3;                                            // m per texture repeat (kit)
const KERB = { w: 0.24, h: 0.19 };                                          // from photos 6, 11
const PATH = [[52, 123], [50.8, 112], [51.6, 100], [53.2, 90], [51.4, 80], [50.6, 68], [51.8, 55], [50.8, 40], [52.6, 22], [52, 8], [51, -3]];   // worn earth path, from the satellite image
const EAST_ROUND = { 77: 6, 62: 6 }, WEST_ROUND = { 111.7: 2.4, 104: 5, 72.9: 0.8 };   // corner radius by v, from photo 5

function plan(site) {
  const C = site.COMPOUND, { westB: w, eastB: e } = C.gate, lane = C.frontLane.polygonB, room = C.securityRoom.polygonB, d = C.driveway.polygonB;
  const north = (u) => lane[3][1] + (lane[2][1] - lane[3][1]) * (u - lane[3][0]) / (lane[2][0] - lane[3][0]), south = (u) => lane[0][1] + (lane[1][1] - lane[0][1]) * (u - lane[0][0]) / (lane[1][0] - lane[0][0]);
  const round = (points, radii) => points.map(([u, v]) => [u, v, radii[v] || 0]), beds = C.eastKerbStrip.polygonB, us = beds.map(([u]) => u);
  // The driveway runs [gate west, east edge down to the south end, back up along the planter strip, forecourt, west edge up to the bed at the gate].
  const end = d.reduce((k, p, i) => (p[1] < d[k][1] ? i : k), 1), corner = d.findIndex(([u, v], i) => i > end && v === C.forecourt.polygonB[2][1]);
  const east = round(d.slice(1, end), EAST_ROUND), south0 = d[end][1];
  const west = [[32.3, d.at(-1)[1]], ...round(d.slice(corner).reverse(), WEST_ROUND)];                                // from photo 5: the bed west of the driveway ends in a rounded nose
  return { C, lane, north, south, east, nose: west, southEnd: south0, strip: { u0: Math.min(...us), u1: Math.max(...us) }, inner: d.slice(end + 1, corner), room,
    drive: [w, e, ...rounded(east), ...d.slice(end, corner), ...rounded(west).reverse(), room[3], room[2]],
    west: [[-52.35, 62.9], [-50.2, south(-50.2)], [18.3, south(18.3)], [18.3, north(18.3)], [-50.8, north(-50.8)], [-52.35, 67.9]],
    outer: [w, room[2], room[1], [33.7, 122.6], [33.2, 127.2], [48.4, 133.2], [47.4, 127.2], [45, 122], e] };         // from photo 3: paved apron up to the shoulder of the road
}

function coverZones(site, p) {
  const { C, strip, southEnd } = p, f = site.BUILDING.front, side = C.driveway.besideFront, R = 0, G = 1, B = 2, A = 3, ring = C.polygonB;
  const wheels = (path) => ((line) => [-0.95, 0.95].map((s) => ({ channel: B, soft: 0.4, reach: 0.28, strength: 1, line: line.map(([u, v], i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [u + s * (b[1] - a[1]) / l, v - s * (b[0] - a[0]) / l]; }) })))(rounded(path.map(([u, v]) => [u, v, 9])));
  return [
    { channel: G, polygon: ring, soft: 1, strength: 0.37 },
    { channel: G, polygon: C.lawn.polygonB, soft: 5, strength: 0.64 },
    { channel: G, line: [[-30, 73.4], [-6, 74], [9, 74.2]], reach: 2, soft: 3, strength: 0.9 },   // greener beside the front lane, from photo 1
    // Open strip east of the driveway: dry grass and bare soil, greener by the kerb, one worn path (still 7, satellite image).
    { channel: G, polygon: C.openStrip.polygonB, soft: 1.2, strength: 0.52 },
    { channel: G, line: [[49, 8], [48.8, 52], [48, 62], [46.2, 74], [45.8, 82]], reach: 1.6, soft: 2.5, strength: 0.86 },
    { channel: G, line: [[55, 90], [56.5, 101], [55, 108]], reach: 2.2, soft: 3.5, strength: 0.84 },
    { channel: G, line: [[52.5, 18], [55, 34]], reach: 1.8, soft: 3, strength: 0.8 },
    { channel: G, line: [[53, 62], [55, 72]], reach: 1.2, soft: 2.5, strength: 0.82 },
    { channel: G, polygon: box(side.bedWest[0], 74, side.bedWest[1], 111.5), soft: 0.8, strength: 0.42 },
    { channel: G, polygon: C.serviceYard.polygonB, soft: 2, strength: 0.42 },
    { channel: G, line: ring.filter(([u]) => u < -39), reach: 0.8, soft: 1.2, strength: 0.6 },                 // weeds along the foot of the wall
    { channel: G, line: ring.filter(([u, v]) => u > 50 && v < 121), reach: 1, soft: 1.6, strength: 0.72 },
    ...[[[49.5, 86], [49, 103]], [[57, 64], [58.5, 75]], [[55, 40], [56.5, 8]], [[50, 122], [56, 125]], [[60, 96], [61.5, 112]]].map((line) => ({ channel: G, line, reach: 1.2, soft: 3, strength: -0.72 })),   // bare ground
    { channel: R, polygon: C.eastYard.polygonB, soft: 1.5, strength: 1 },
    { channel: R, polygon: C.switchyard.polygonB, soft: 0.7, strength: 1 },
    { channel: R, polygon: box(f.u0 - 1.5, f.v0 - 1.5, f.u1 + 1.5, f.v1 + 1.5), soft: 0.5, strength: 0.75 },
    { channel: R, polygon: C.serviceYard.polygonB, soft: 2, strength: 0.42 },
    { channel: R, line: [[57, -84], [54, -79]], reach: 3, soft: 3, strength: -0.85 },              // bare red earth beside the lorries, from the satellite image
    { channel: G, line: [[46, -30], [50, -60], [49, -80]], reach: 5, soft: 4, strength: -0.8 },
    { channel: B, line: PATH, reach: 0.55, soft: 0.7, strength: 0.95 },
    { channel: B, line: [[52, 100], [57, 106], [62, 116]], reach: 0.3, soft: 0.7, strength: 0.8 },
    { channel: B, line: [[50.5, 58], [52.5, 61]], reach: 1.5, soft: 2.5, strength: 0.7 },
    { channel: B, polygon: box(-47.5, 69.2, 17.8, 71.3), soft: 0.5, strength: 0.85 },              // pale sand of the palm strip, from photo 11
    { channel: B, polygon: box(24, 101.8, 33, 113), soft: 1.5, strength: 0.6 },
    { channel: B, polygon: box(-51.5, -44, -43, 61), soft: 1.5, strength: 0.4 },
    ...[[[-49.5, 62], [-47.4, 40], [-47.6, -30], [-49, -46], [-52, -54]], [[47, -12], [50, -34], [53.5, -58], [53, -84]], [[46.5, -57], [44.6, -70], [44, -84]], [[47, 2], [54, -8], [56.5, -30], [55, -56]],
      [[45.5, -58], [49, -67], [58, -72]]].flatMap(wheels),
    ...[p.east, p.nose, [[strip.u1, 53], [strip.u1, southEnd]], [p.lane[3], p.lane[2]], [p.lane[0], p.lane[1]]].map((line) => ({ channel: A, line, reach: 0.05, soft: 0.7, strength: 0.75 })),   // sand against the kerbs
    { channel: A, line: [[32, 127.5], [49, 133.8]], reach: 0.6, soft: 2, strength: 0.9 },             // the shoulder of the road
    { channel: A, line: [[33.6, 121], [33, 128]], reach: 0.4, soft: 1.5, strength: 1 },
    { channel: A, line: [[45, 121.5], [47.6, 128], [48.6, 134]], reach: 0.4, soft: 1.5, strength: 1 },
    { channel: A, line: [[30.8, 111], [31.4, 114]], reach: 1, soft: 2, strength: 0.95 },
    { channel: A, line: [[-52.5, 61], [-52.5, 69]], reach: 1, soft: 3, strength: 0.8 },
    { channel: A, line: [[-36, 62.4], [-51, 62.2]], reach: 0.3, soft: 1.2, strength: 1 },
    { channel: A, line: [[41, southEnd], [48, southEnd]], reach: 0.6, soft: 2.5, strength: 1 },
    { channel: A, line: [[47, 5], [47, southEnd]], reach: 0.1, soft: 0.9, strength: 0.95 },
    ...wheels([[41.6, 125], [40.8, 117.7], [40.4, 100], [40.6, 76], [43, 64], [44.4, 50], [44.4, southEnd]]).map((z) => ({ ...z, reach: 0.25, soft: 0.5, strength: 0.6 })),
  ];
}

const box = (u0, v0, u1, v1) => [[u0, v0], [u0, v1], [u1, v1], [u1, v0]];      // clockwise: a kerb swept along it lies inside

// A line with its first `d` metres cut off.
function from(line, d) {
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > d) return [[a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l], ...line.slice(i)];
    d -= l;
  }
  return line;
}

// Every run keeps the planted side on its right; the first point of the profile is the edge of the paving.
function kerbs(ctx, sheet, p, high) {
  const { C, strip, southEnd } = p;
  const lin = (css, k = 2.05) => { const c = new ctx.THREE.Color(css); return [c.r * k, c.g * k, c.b * k]; };           // k lifts the concrete texture to limewash
  const white = lin('#f4f1ea'), foot = lin('#b89a7c');
  const section = (top, width) => (high
    ? [[0, -0.02, foot], [0, 0.05, white], [0, top - 0.035, white], [0.035, top, white], [width - 0.035, top, white], [width, top - 0.035, white], [width, -0.04, foot]]
    : [[0, -0.02, foot], [0, top, white], [width, top, white], [width, -0.04, foot]]);
  const tone = (i) => 0.93 + 0.1 * Math.abs((Math.sin(i * 12.99) * 437.5) % 1);
  const run = (line, { h = KERB.h, w = KERB.w, closed = false } = {}) => sheet.sweep(line, section(h, w), { level: ctx.site.yardZ, closed, step: high ? 1 : 0, stone: high ? tone : undefined });
  run(from([...p.east], 1.1).reverse());                                     // stops short of the sliding gate's run (the open leaf passes just inside the gate line)
  run([...p.nose, [18.3, p.north(18.3)], [-50.8, p.north(-50.8)]]);           // bed west of the driveway, north edge of the forecourt, north edge of the lane
  run([[18, 71.95], [-46, 71.1]], { h: 0.27, w: 0.3 });                      // second kerb, towards the old lawn, from photo 11
  for (const [v0, v1] of C.eastKerbStrip.beds) run(box(strip.u0, v0, strip.u1, v1), { w: 0.18, closed: true });
  const edging = lin('#a79f92', 1.6), flush = [[0, 0, edging], [0, 0.02, edging], [0.15, 0.02, edging], [0.15, 0, edging]];
  for (const line of [[[p.east.at(-1)[0], southEnd], p.east.at(-1)], [p.room[3], p.nose[0]], [[-35.2, p.south(-35.2)], [-50.2, p.south(-50.2)], [-52.35, 62.9]].reverse()]) sheet.sweep(line, flush, { level: ctx.site.yardZ });   // vehicles cross here: level with the paving
}

// Loose dry grass and stones, so that the bare ground has some height at eye level. [u, v, size, kind]: 0 straw, 1 green, 2 stone.
function litter(p, high) {
  const { C } = p, strip = C.openStrip.polygonB, ring = C.polygonB, out = [];
  let seed = 911;
  const r = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const clear = (u, v) => polygonDistance(u, v, ring) < -0.25;
  const patch = (u, v, n, spread, size, green) => {
    for (let k = 0; k < n; k++) { const a = r() * 6.283, d = spread * r(), x = u + d * Math.cos(a), y = v + d * Math.sin(a);
      if (clear(x, y) && polylineDistance(x, y, PATH) > 0.75 && polylineDistance(x, y, p.east) > 0.55) out.push([x, y, size * (0.45 + 1.1 * r() * r() + 0.2 * r()), r() < green ? 1 : 0]); }
  };
  const [us, vs] = [0, 1].map((k) => strip.map((q) => q[k])), lo = [Math.min(...us), Math.min(...vs)], span = [Math.max(...us) - lo[0], Math.max(...vs) - lo[1]];
  for (let n = 0, tries = 0; n < (high ? 220 : 60) && tries < 4000; tries++) {
    const u = lo[0] + r() * span[0], v = lo[1] + r() * span[1];
    if (polygonDistance(u, v, strip) < -0.5) { patch(u, v, high ? 4 : 3, 1.1, high ? 0.24 : 0.3, polylineDistance(u, v, p.east) < 5 && v < 85 ? 0.65 : 0.2); n++; }
  }
  // Taller weeds along the foot of the east wall.
  const wall = ring.filter(([u, v]) => u > 50 && v < 121);
  for (let i = 1; i < wall.length; i++) {
    const a = wall[i - 1], b = wall[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 0; d < l; d += (high ? 1.7 : 5) * (0.5 + r())) patch(a[0] + (b[0] - a[0]) * d / l - 0.8, a[1] + (b[1] - a[1]) * d / l, 3, 0.7, 0.36, 0.35);
  }
  for (let i = 1; i < PATH.length; i++) for (let k = 0; k < (high ? 14 : 3); k++) {                  // stones kicked to the sides of the path
    const t = r(), side = (r() < 0.5 ? -1 : 1) * (0.6 + 1.3 * r()), u = PATH[i - 1][0] + (PATH[i][0] - PATH[i - 1][0]) * t + side, v = PATH[i - 1][1] + (PATH[i][1] - PATH[i - 1][1]) * t;
    if (clear(u, v)) out.push([u, v, 0.05 + 0.09 * r() * r(), 2]);
  }
  return out;
}

export async function buildYardSurfaces(ctx) {
  const { THREE, site } = ctx, high = ctx.quality !== 'low', p = plan(site), { C, strip } = p, m = site.BUILDING.main, level = site.yardZ;
  const group = new THREE.Group(), frame = site.buildingFrame(THREE); group.name = 'yard'; group.add(frame);
  const stats = { tris: 0, drawCalls: 0 };
  const add = (sheet, name, material, cast = false) => { const mesh = sheet.build(THREE, name, material); mesh.castShadow = cast; frame.add(mesh); stats.tris += sheet.tris; stats.drawCalls++; return mesh; };
  const mat = await yardMaterials(ctx, coverZones(site, p));

  const metres = (k) => (u, v) => [u / k, v / k], inset = 0.4;
  const earth = new Sheet(), soil = { level, uv: metres(3), color: [0.96, 0.82, 0.72] };
  earth.lay(THREE, C.polygonB, { ...soil, h: -0.01, holes: [box(m.u0 + inset, m.v0 + inset, m.u1 - inset, m.v1 - inset)] });
  for (const [v0, v1] of C.eastKerbStrip.beds) earth.lay(THREE, box(strip.u0 + 0.1, v0 + 0.1, strip.u1 - 0.1, v1 - 0.1), { ...soil, h: 0.11 });
  add(earth, 'yard-earth', mat.earth);
  const loose = new THREE.MeshStandardMaterial({ name: 'yard-tufts', vertexColors: true, roughness: 1, envMapIntensity: 0.35 });
  add(scatter(litter(p, high), level, high), 'yard-tufts-and-stones', loose);

  // The colour bands of the pavers fall to the right in the direction of travel: south on the driveway, west on the lane (photos 5, 6, 11).
  const paving = new Sheet(), brick = [0.9, 0.79, 0.72], south = (u, v) => [-u / PAVER, -v / PAVER], west = (u, v) => [v / PAVER, -u / PAVER];
  paving.lay(THREE, p.drive, { level, uv: south, color: brick }).lay(THREE, p.west, { level, uv: west, color: brick });
  paving.lay(THREE, p.outer, { level: (u, v) => site.outsideZ(u, v), h: 0.03, uv: south, color: brick.map((c) => c * 0.84) });   // browner at the gate (photos 3, 4)
  add(paving, 'yard-paving', mat.paving);

  const finish = async () => {
    const material = await concreteMaterial(ctx), sheet = new Sheet(), slab = { level, h: -0.004, uv: metres(CONCRETE), color: [0.92, 0.9, 0.86] };
    sheet.lay(THREE, [[35, -60], [strip.u1, -60], ...p.inner.slice(1, 3), [35, 60]], slab).lay(THREE, C.serviceYard.padB, slab);
    kerbs(ctx, sheet, p, high);
    add(sheet, 'yard-concrete-and-kerbs', material, high);
    ctx.invalidate();
  };
  return { group, finish, stats };
}
