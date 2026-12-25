// ============================================================================
//  SOUTH EXTENSION (built 2024 to 2025) across the south gable of the main shed: one sheet roof falling south (roof plane S),
//  white west wall with a two-tier louvre band, south wall of patched grey and white sheets, open east side (assumed) with
//  steel columns under a deep rafter and a dim recess behind them. Built in the BUILDING frame.
//  Three meshes with one material: roof sheet, body (walls, trims, steel, recess) and, after the first picture, goods.
//  Look: road views of April 2026, picture 04 of the second survey.
// ============================================================================
import { LOUVRE, PLAIN, ROOF, WALL, Writer, extensionMaterial, rgb } from './newer-ext-mesh.js';
import { writeGoods } from './newer-ext-goods.js';

const PLINTH_Z = 1.0;                 // assumed
const LAPS = [8.0, 16.5];             // m up the slope: the two lines across the roof on the satellite image
const FLASH = { up: 0.10, down: 0.42, over: 0.24, out: 0.04 };   // white band along the verges, from picture 04 (sizes assumed)
const TRIM = 0.14;                    // width of the corner trims, assumed
const RECESS = 6.0;                   // depth of the dim space behind the open side
const FLOOR = 0.05;                   // concrete slab above the yard, assumed
const GUTTER = { width: 0.25, depth: 0.2 };                      // assumed

function shape(ctx) {
  const e = ctx.site.BUILDING.ext, fall = (e.highZ - e.lowZ) / (e.v1 - e.v0), stretch = Math.hypot(1, fall);
  return { e, crest: (v) => e.lowZ + (v - e.v0) * fall, upSlope: (v) => (v - e.v0) * stretch, backU: e.u1 - RECESS };
}

// Rectangle of wall in the plane u = at (axis 1) or v = at (axis 0); a, b along the wall; z1 may be a function of the position.
function panel(w, axis, at, [a, b], [z0, z1], out, opts) {
  const top = typeof z1 === 'function' ? z1 : () => z1, P = (s, z) => (axis ? [at, s, z] : [s, at, z]);
  w.face([P(a, z0), P(b, z0), P(b, top(b)), P(a, top(a))], out, { uv: (p) => [p[axis] + 100, p[2]], ...opts });
}

// Louvre band set 0.05 m into the wall, with frame, posts and rails.
function louvre(w, axis, at, dir, [a, b], [z0, z1], { tiers, posts, blade, frame }) {
  const out = axis ? [dir, 0, 0] : [0, dir, 0], inner = at - dir * 0.05, proud = at + dir * 0.02;
  const bar = (s0, s1, y0, y1) => {
    const lo = Math.min(inner, proud), hi = Math.max(inner, proud), skip = axis ? (dir < 0 ? 'U' : 'u') : (dir < 0 ? 'V' : 'v');
    w.box(axis ? [lo, s0, y0] : [s0, lo, y0], axis ? [hi, s1, y1] : [s1, hi, y1], { colour: frame }, skip);
  };
  panel(w, axis, inner, [a, b], [z0, z1], out, { colour: blade, finish: LOUVRE });
  bar(a, b, z0, z0 + 0.06); bar(a, b, z1 - 0.06, z1); bar(a, a + 0.06, z0, z1); bar(b - 0.06, b, z0, z1);
  for (let t = 0; t < tiers; t++) {
    const y0 = z0 + (z1 - z0) * t / tiers, y1 = z0 + (z1 - z0) * (t + 1) / tiers, n = posts[t];
    if (t) bar(a, b, y0 - 0.05, y0 + 0.05);
    for (let i = 1; i < n; i++) { const s = a + (b - a) * i / n; bar(s - 0.03, s + 0.03, y0, y1); }
  }
}

function writeWest(ctx, w, s) {
  const { THREE } = ctx, { e } = s, l = e.westWall.louvre, out = [-1, 0, 0];
  const white = { colour: rgb(THREE, e.westWall.cladding), finish: WALL, wear: 0.08 }, trim = rgb(THREE, e.flashing);
  const top = (v) => s.crest(v) - FLASH.down, v0 = e.v0 + TRIM, v1 = e.v1 - TRIM;
  panel(w, 1, e.u0, [v0, l.v0], [PLINTH_Z, top], out, white);
  panel(w, 1, e.u0, [l.v1, v1], [PLINTH_Z, top], out, white);
  panel(w, 1, e.u0, [l.v0, l.v1], [PLINTH_Z, l.z0], out, white);
  panel(w, 1, e.u0, [l.v0, l.v1], [l.z1, top], out, white);
  louvre(w, 1, e.u0, -1, [l.v0, l.v1], [l.z0, l.z1], { tiers: l.tiers, posts: [7, 9], blade: rgb(THREE, '#f3efe2'), frame: trim });
}

// South wall: light grey sheet at the west end, then grey and white sheets of all ages around one louvre band. Read off picture 04:
// [from, to] in metres from the west corner, [z from, z to] (0 = plinth, 9 = eave), tone (index into `tones`), weathering.
const BAND = [9, 40];
const SHEETS = [
  [0, 9, 0, 9, 0, 0.3],
  [9, 18.5, 4, 9, 3, 1], [18.5, 20.5, 4, 9, 2, 0.4], [20.5, 23.5, 4, 9, 1, 0.7], [23.5, 29, 4, 9, 3, 1], [29, 40, 4, 9, 2, 0.35],
  [9, 17, 0, 3.2, 0, 0.5], [17, 21, 0, 3.2, 2, 0.4], [21, 25, 0, 3.2, 1, 0.8], [25, 29, 0, 3.2, 0, 0.5], [29, 35, 1.9, 3.2, 2, 0.35], [29, 35, 0, 1.9, 1, 0.9], [35, 40, 0, 3.2, 3, 0.8],
  [40, 44, 4.1, 9, 1, 0.8], [44, 50.5, 4.1, 9, 2, 0.4], [50.5, 56, 4.1, 9, 3, 1], [56, 68, 4.1, 9, 1, 0.9], [68, 76.5, 4.1, 9, 0, 0.6],
  [40, 43, 0, 4.1, 0, 0.7], [43, 47, 0, 4.1, 3, 1], [47, 52, 2.6, 4.1, 1, 0.7], [47, 52, 0, 2.6, 2, 0.5], [52, 58, 0, 4.1, 1, 1], [58, 63, 2.2, 4.1, 2, 0.4], [58, 63, 0, 2.2, 3, 1],
  [63, 70, 0, 4.1, 1, 0.8], [70, 76.5, 0, 4.1, 0, 0.5],
];

function writeSouth(ctx, w, s) {
  const { THREE } = ctx, { e } = s, d = e.southWall, tones = [d.claddingWest, ...d.patchwork], low = e.u0 + TRIM, high = e.u1 - TRIM;
  for (const [a, b, z0, z1, tone, wear] of SHEETS) {
    panel(w, 0, e.v0, [Math.max(low, e.u0 + a), Math.min(high, e.u0 + b)], [Math.max(PLINTH_Z, z0), Math.min(e.lowZ, z1)], [0, -1, 0],
      { colour: rgb(THREE, tones[tone], 1 - 0.16 * wear), finish: WALL, wear });
  }
  louvre(w, 0, e.v0, -1, BAND.map((x) => e.u0 + x), [d.louvre.z0, d.louvre.z1], { tiers: 1, posts: [8], blade: rgb(THREE, '#82847f'), frame: rgb(THREE, '#a9aaa5') });
}

function writeTrims(ctx, w, s) {
  const { THREE, site } = ctx, { e, crest } = s, m = site.BUILDING.main, trim = rgb(THREE, e.flashing), white = { colour: trim };
  // Verge flashings: over the sheet edge and down the wall.
  for (const [edge, d] of [[e.u0, -1], [e.u1, 1]]) {
    const outer = edge + d * FLASH.out, inner = edge - d * FLASH.over;
    w.box([Math.min(outer, inner), e.v0 - 0.05, FLASH.up - 0.01], [Math.max(outer, inner), e.v1 + 0.04, FLASH.up], white, 'z', crest);
    w.box([Math.min(outer, edge), e.v0 - 0.05, -FLASH.down], [Math.max(outer, edge), e.v1 + 0.04, FLASH.up - 0.01], white, 'Z', crest);
    w.face([[inner, e.v0, crest(e.v0)], [inner, e.v1, crest(e.v1)], [inner, e.v1, crest(e.v1) + FLASH.up], [inner, e.v0, crest(e.v0) + FLASH.up]], [-d, 0, 0], white);
    const v = e.v0 - 0.05, z = crest(v);
    w.face([[inner, v, z - 0.04], [edge, v, z - 0.04], [edge, v, z + FLASH.up], [inner, v, z + FLASH.up]], [0, -1, 0], white);
  }
  // Apron against the gable wall of the main shed; west of it a cap over the north return wall.
  const wall = m.v0 - 0.012, lapV = e.v1 - 0.2, a = m.u0, joint = (v, dz) => crest(v) + dz;
  w.face([[a, lapV, joint(lapV, 0.03)], [e.u1 - FLASH.over, lapV, joint(lapV, 0.03)], [e.u1 - FLASH.over, wall, 8.26], [a, wall, 8.26]], [0, 0, 1], white);
  w.face([[m.u0, wall, 8.26], [e.u1, wall, 8.26], [e.u1, wall, 8.42], [m.u0, wall, 8.42]], [0, -1, 0], white);
  w.box([e.u0 + 0.02, lapV, e.highZ - 0.3], [m.u0, e.v1 + 0.04, e.highZ + 0.05], white, 'z');
  // Corner trims.
  for (const u of [e.u0, e.u1 - TRIM]) w.box([u - 0.012, e.v0 - 0.012, PLINTH_Z], [u + TRIM, e.v0 + TRIM, crest(e.v0) - 0.05], white, 'zZ');
  w.box([e.u0 - 0.012, e.v1 - TRIM, PLINTH_Z], [e.u0 + TRIM, e.v1 + 0.012, crest(e.v1) - 0.3], white, 'zZ');
  // North return, west of the main shed.
  panel(w, 0, e.v1, [e.u0 + TRIM, m.u0], [PLINTH_Z, e.highZ - 0.3], [0, 1, 0], { colour: rgb(THREE, e.cladding), finish: WALL, wear: 0.08 });
  // Closing sheets over the 0.5 m gap to the main shed.
  panel(w, 1, m.u0, [e.v1, m.v0], [0, e.highZ], [-1, 0, 0], white);
  panel(w, 1, e.u1, [e.v1 - 0.05, m.v0], [0, e.highZ], [1, 0, 0], white);
  // Plinth wall with a drip flashing.
  const plinth = rgb(THREE, '#cfcabd'), foot = rgb(THREE, '#a39a88'), up = { colour: (p) => (p[2] < 0.01 ? foot : plinth) };   // assumed
  panel(w, 1, e.u0, [e.v0, e.v1], [0, PLINTH_Z], [-1, 0, 0], up);
  panel(w, 0, e.v0, [e.u0, e.u1], [0, PLINTH_Z], [0, -1, 0], up);
  panel(w, 0, e.v1, [e.u0, m.u0], [0, PLINTH_Z], [0, 1, 0], up);
  w.box([e.u0 - 0.03, e.v0 - 0.03, PLINTH_Z - 0.03], [e.u0, e.v1 + 0.03, PLINTH_Z + 0.02], white, 'U');
  w.box([e.u0, e.v0 - 0.03, PLINTH_Z - 0.03], [e.u1, e.v0, PLINTH_Z + 0.02], white, 'V');
  // Eave gutter along the south with a downpipe at each end (assumed).
  const steel = { colour: rgb(THREE, '#b7b8b3') }, silt = { colour: rgb(THREE, '#a39f94') }, g0 = e.v0 - GUTTER.width, gz = e.lowZ - 0.03, low = gz - GUTTER.depth;
  w.box([e.u0, g0, low], [e.u1, e.v0, gz], steel, 'VZ');
  w.face([[e.u0, g0 + 0.02, gz - 0.06], [e.u1, g0 + 0.02, gz - 0.06], [e.u1, e.v0, gz - 0.06], [e.u0, e.v0, gz - 0.06]], [0, 0, 1], silt);
  w.box([e.u0, g0, gz - 0.06], [e.u1, g0 + 0.02, gz], steel, 'vz');
  for (const u of [e.u0 + 0.25, e.u1 - 0.3]) w.box([u - 0.06, e.v0 - 0.15, 0], [u + 0.06, e.v0 - 0.03, low], steel, 'zZ');
}

// Open east side: end frame, purlins, and the recess, darkened by hand towards the back.
function writeEast(ctx, w, s, tone) {
  const { THREE } = ctx, { e, crest, backU } = s, paint = rgb(THREE, '#8f908c');   // assumed grey primer
  const lit = (c) => (p) => c.map((x) => x * tone(p[0])), steel = { colour: lit(paint) };
  const face = e.u1 - 0.1, columns = Array.from({ length: 5 }, (_, i) => e.v0 + 0.25 + i * (e.v1 - e.v0 - 0.5) / 4);
  const hollow = (u, v, top) => {   // H-section column, flanges facing north and south
    for (const d of [-0.15, 0.135]) w.box([u - 0.2, v + d, FLOOR], [u, v + d + 0.015, top], steel, 'zZ');
    w.box([u - 0.108, v - 0.135, FLOOR], [u - 0.092, v + 0.135, top], steel, 'zZvV');
    w.box([u - 0.28, v - 0.22, FLOOR], [u + 0.06, v + 0.22, FLOOR + 0.03], steel, 'z');
  };
  for (const v of columns) hollow(face, v, crest(v) - 0.75);
  // Deep rafter following the fall of the roof: web and two flanges.
  const run = (u0, u1, z0, z1, skip) => w.box([u0, e.v0 + 0.05, z0], [u1, e.v1 - 0.05, z1], steel, skip, crest);
  run(face - 0.108, face - 0.092, -0.78, -0.26, 'zZ'); run(face - 0.2, face, -0.8, -0.78, ''); run(face - 0.2, face, -0.27, -0.25, '');
  for (const v of columns) for (const d of [-1.65, 0, 1.65]) {      // web stiffeners
    if (v + d > e.v0 && v + d < e.v1) w.box([face - 0.09, v + d - 0.006, crest(v + d) - 0.78], [face - 0.005, v + d + 0.006, crest(v + d) - 0.27], steel, 'zZu');
  }
  // Second row of columns in front of the back wall, purlins, soffit of the sheet.
  for (const v of columns) hollow(backU + 0.4, v, crest(v) - 0.3);
  for (let v = e.v0 + 0.6; v < e.v1; v += 1.5) w.box([backU, v - 0.03, crest(v) - 0.24], [e.u1 - 0.03, v + 0.03, crest(v) - 0.05], steel, 'uZ');
  const under = lit(rgb(THREE, '#b9bab4')), ribs = { finish: WALL, wear: 0 };
  w.face([[backU, e.v0 + 0.05, crest(e.v0) - 0.04], [e.u1, e.v0 + 0.05, crest(e.v0) - 0.04], [e.u1, e.v1 + 0.45, crest(e.v1) - 0.04], [backU, e.v1 + 0.45, crest(e.v1) - 0.04]], [0, 0, -1],
    { colour: under, ...ribs, uv: (p) => [p[0] + 100, p[1] + 200] });
  const inside = (v, z0, z1, out, css) => panel(w, 0, v, [backU, e.u1 - 0.02], [z0, z1], out, { colour: lit(rgb(THREE, css)), ...ribs });
  inside(e.v0 + 0.06, FLOOR, crest(e.v0) - 0.03, [0, 1, 0], '#b4b5b0');
  inside(e.v1 + 0.4, 3, crest(e.v1) - 0.05, [0, -1, 0], '#d0cdc4');
  panel(w, 0, e.v1 + 0.4, [backU, e.u1 - 0.02], [FLOOR, 3], [0, -1, 0], { colour: lit(rgb(THREE, '#c9c5b9')), finish: PLAIN });
  panel(w, 1, backU, [e.v0 + 0.06, e.v1 + 0.4], [FLOOR, (v) => crest(v) - 0.04], [1, 0, 0], { colour: (p) => lit(rgb(THREE, '#8b8d8a', p[2] > 1 ? 0.6 : 1))(p), ...ribs });
  const slab = rgb(THREE, '#a8a49a');
  w.box([backU, e.v0, 0], [e.u1 + 0.25, e.v1 + 0.45, FLOOR], { colour: lit(slab) }, 'zuv');
}

// Closed stand-in for the shading analysis.
function occluder(ctx, s) {
  const { THREE } = ctx, { e } = s, w = new Writer(THREE), c = { colour: [1, 1, 1] }, side = (u, v, z) => [u, v, z];
  w.face([side(e.u0, e.v0, e.lowZ), side(e.u1, e.v0, e.lowZ), side(e.u1, e.v1, e.highZ), side(e.u0, e.v1, e.highZ)], [0, 0, 1], c);
  panel(w, 1, e.u0, [e.v0, e.v1], [0, s.crest], [-1, 0, 0], c);
  panel(w, 0, e.v0, [e.u0, e.u1], [0, e.lowZ], [0, -1, 0], c);
  panel(w, 0, e.v1, [e.u0, ctx.site.BUILDING.main.u0], [0, e.highZ], [0, 1, 0], c);
  const g = w.geometry();
  for (const name of ['uv', 'color', 'finish']) g.deleteAttribute(name);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial());
  mesh.name = 'south-extension-occluder';
  mesh.visible = false;
  mesh.userData.occluderCategory = 'buildings';
  return mesh;
}

export async function buildExtension(ctx) {
  const { THREE } = ctx, s = shape(ctx), { e } = s;
  const group = new THREE.Group();
  group.name = 'south-extension';
  group.userData = { kind: 'building', occluderCategory: 'buildings' };
  const material = extensionMaterial(ctx, LAPS), stats = { tris: 0, drawCalls: 0 };
  const tone = (u) => 0.16 + 0.6 * Math.max(0, Math.min(1, (u - s.backU) / RECESS)) ** 1.6;   // daylight left at u, by eye
  const add = (name, label, writer) => {
    const mesh = new THREE.Mesh(writer.geometry(), material);
    mesh.name = `south-extension-${name}`;
    mesh.userData = { kind: 'building', label };
    mesh.castShadow = mesh.receiveShadow = true;
    stats.tris += writer.tris;
    stats.drawCalls++;
    group.add(mesh);
    return mesh;
  };

  const roof = new Writer(THREE), body = new Writer(THREE);
  roof.face([[e.u0, e.v0, e.lowZ], [e.u1, e.v0, e.lowZ], [e.u1, e.v1, e.highZ], [e.u0, e.v1, e.highZ]], [0, 0, 1],
    { colour: rgb(THREE, e.sheet), finish: ROOF, uv: (p) => [p[0] - e.u0, s.upSlope(p[1])] });
  writeWest(ctx, body, s);
  writeSouth(ctx, body, s);
  writeTrims(ctx, body, s);
  writeEast(ctx, body, s, tone);
  const roofMesh = add('roof', 'South extension roof sheet', roof);
  add('body', 'South extension', body);

  const proxy = occluder(ctx, s);
  group.add(proxy);
  ctx.registerOccluder(proxy);
  const finish = async () => {
    const goods = new Writer(THREE);
    writeGoods(ctx, goods, { floor: FLOOR, tone });
    add('goods', 'Cartons on pallets', goods).castShadow = false;
  };
  return { group, occluders: [proxy], roofMeshes: { S: roofMesh }, finish, stats };
}
