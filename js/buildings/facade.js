// ============================================================================
//  FACADE — dress of the front (north) wall, laid over the plain wall mass of shell.js, in the BUILDING frame:
//  white ribbed cladding with narrow dark strips, the boxed-out dark cladding band over the white bays,
//  the name sign, flashings, and the foot of the wall (planting strip, AC outdoor units).
//  Colours and overall extents come from site.BUILDING; the measured opening positions are listed in OPENINGS.
//  Meshes: cladding, dark translucent strips, flashings with sign and kerb; in finish() the soil, the fittings (one
//  mesh with the flashings on phones) and the instanced kit items.
// ============================================================================
import { Surface, hash, linear, porticoShade, scale } from './facade-geometry.js';
import { LAP, sheeting } from './facade-sheet.js';
import { writeSign } from './facade-sign.js';
import { buildSoil, placeFoot, writeKerb, writeUnitPipes } from './facade-foot.js';

// Read on stills 1a, 2a and 8 by projecting the picture edges onto the wall plane (the three agree within 0.6 m).
// The frame of the front wall has columns every 7 m; the dark strips below the band stand on them.
const BAND = { u1: 7.05, z0: 4.5, proud: 0.25 };                             // from photos 1, 2, 8; depth from photo 11
const PIERS = [4, -3, -10, -17, -24, -31].map((u) => [u - 0.45, u + 0.45]);  // from photos 1, 2, 8
const OPENINGS = [
  { u0: 32.25, u1: 33.3, z0: 5.35, z1: 8.8 },                                // from photos 1, 2, 8
  { u0: 19.2, u1: 20.15, z0: 0.6, z1: 8.5 },                                 // from photos 2, 8; sill assumed
  { u0: 15.1, u1: 16.05, z0: 2.2, z1: 6.95 },                                // from photos 1, 2, 8
  { u0: 11.1, u1: 12.05, z0: 0.3, z1: 12.1 },                                // the full-height dark strip — from photos 1, 2, 8
];
const SIGN = { u0: 29.55, u1: 34.5, z0: 9.93, z1: 12.4 };                    // from photos 1, 8; 2:1 as on photo 9
const RECEPTION = { u0: 28.8, u1: 34.6 };                                    // within the built surround, u 28.5 to 34.73 — from photos 10, 12, 13
const NORTH = 0.6;                                                          // the north face sees no direct sun for most of the day — from photos 8, 12
const SKIN = 0.06, RECESS = 0.02, PLINTH = 0.3;                              // assumed

const between = (list, a, b) => [...new Set([a, ...list.filter((x) => x > a + 0.02 && x < b - 0.02), b])].sort((x, y) => x - y);
const laps = (a, b) => Array.from({ length: Math.ceil(b - a) + 1 }, (_, i) => Math.floor(a) + i + LAP);

export async function buildFacade(ctx, frame) {
  const { THREE, site } = ctx, b = site.BUILDING, fw = b.frontWall, fine = ctx.quality !== 'low';
  const wall = fw.v + fw.thickness, top = fw.topZ, back = wall - fw.returnDepth;
  const group = new THREE.Group();
  group.name = 'front-elevation';
  group.userData = { kind: 'building', occluderCategory: 'buildings' };
  frame.add(group);
  const { make, uv: sheetUV, tint } = await sheeting(ctx);
  const skin = new Surface(), dark = new Surface(), trims = new Surface();

  // One rectangle of sheeting on a plane; `axis` 0 runs along the front wall, 1 along a corner return.
  const sheet = (w, axis, at, out, [a0, a1], zs, tone, holes = []) => {
    const as = between([...laps(a0, a1), ...holes.flatMap((h) => [h.u0, h.u1])], a0, a1);
    const cuts = between([...zs, ...holes.flatMap((h) => [h.z0, h.z1])], zs[0], zs[zs.length - 1]);
    const P = (a, z) => (axis ? [at, a, z] : [a, at, z]), uv = (p) => sheetUV(p[axis], p[2]);
    for (let i = 1; i < as.length; i++) {
      const a = as[i - 1], c = as[i], mid = (a + c) / 2, n = Math.floor(mid - LAP);
      for (let j = 1; j < cuts.length; j++) {
        const lo = cuts[j - 1], hi = cuts[j], z = (lo + hi) / 2;
        if (holes.some((h) => mid > h.u0 && mid < h.u1 && z > h.z0 && z < h.z1)) continue;
        const [t0, t1] = [tone(lo, n), tone(hi, n)];
        w.face([P(a, lo), P(c, lo), P(c, hi), P(a, hi)], out, [t0, t0, t1, t1], uv);
      }
    }
  };
  const ramp = (x, a, c) => Math.min(1, Math.max(0, (x - a) / (c - a)));
  // White sheets: small differences from sheet to sheet, yard dust low down, shade under the band and the coping.
  const white = tint(fw.white.color), bay = tint(fw.bays.color), earth = [0.86, 0.79, 0.7];
  const north = (colour) => colour.map((x) => x * NORTH);
  const pale = (colour, soffit) => (z, n) => {
    const dust = 1 - ramp(z, PLINTH, 1.3), shade = soffit > 0 ? 1 - 0.34 * ramp(z, soffit - 0.9, soffit) ** 2 : 1 - 0.08 * ramp(z, top - 0.5, top);
    const roofed = soffit === 'portico' ? porticoShade(n + LAP + 0.5, z) : 1;
    return colour.map((x, i) => x * (0.975 + 0.04 * hash(n)) * (1 - dust * (1 - earth[i])) * shade * roofed);
  };
  const whiteRows = [PLINTH, 0.7, 0.85, 1.3, 4.45, 4.55, top - 0.5, top - 0.08], bayRows = [PLINTH, 0.7, 1.3, BAND.z0 - 0.9, BAND.z0 - 0.45, BAND.z0 + 0.05];
  const strips = PIERS.map(([u0, u1]) => ({ u0, u1, z0: PLINTH, z1: BAND.z0 + 0.05 }));
  sheet(skin, 0, wall + SKIN, [0, 1, 0], [BAND.u1, fw.u1 + SKIN], whiteRows, pale(north(white), 'portico'), OPENINGS);
  sheet(skin, 0, wall + SKIN, [0, 1, 0], [fw.u0 - SKIN, BAND.u1], bayRows, pale(north(bay), BAND.z0), strips);
  sheet(skin, 1, fw.u1 + SKIN, [1, 0, 0], [back, wall + SKIN], whiteRows, pale(white));
  sheet(skin, 1, fw.u0 - SKIN, [-1, 0, 0], [back, wall + SKIN], bayRows, pale(bay, BAND.z0));

  // Dark band: a box of ribbed sheet standing proud of the bays, turned round the north-west corner.
  const slate = tint(fw.dark.color), face = wall + BAND.proud, west = fw.u0 - 0.09;
  const deep = (gain) => (z, n) => slate.map((x) => x * gain * (0.93 + 0.14 * hash(n + 0.5)) * (1.06 - 0.1 * ramp(z, BAND.z0, top)));
  const bandRows = [BAND.z0, top];
  sheet(skin, 0, face, [0, 1, 0], [west, BAND.u1], bandRows, deep(NORTH));
  sheet(skin, 1, west, [-1, 0, 0], [back - 0.01, face], bandRows, deep(0.9));
  sheet(skin, 1, BAND.u1, [1, 0, 0], [wall + SKIN, face], bandRows, deep(0.7));

  // Dark translucent strips, set back between the white sheets; the wall rails show through as faint bars.
  const smoke = tint(fw.darkStrip.color);
  for (const o of [...OPENINGS, ...strips]) {
    const rails = [];
    for (let z = 1.55; z < o.z1 - 0.3; z += 1.5) if (z > o.z0 + 0.3) rails.push(z);    // rail spacing assumed
    const zs = [o.z0, ...rails.flatMap((z) => [z - 0.05, z + 0.05]), o.z1];
    const lit = (z) => (rails.some((r) => Math.abs(z - r) < 0.05) ? scale(smoke, [1.7, 1.55, 1.35]) : smoke);
    for (let j = 1; j < zs.length; j++) {
      const c = lit((zs[j] + zs[j - 1]) / 2);
      dark.face([[o.u0, wall + RECESS, zs[j - 1]], [o.u1, wall + RECESS, zs[j - 1]], [o.u1, wall + RECESS, zs[j]], [o.u0, wall + RECESS, zs[j]]],
        [0, 1, 0], c, (p) => sheetUV(p[0], p[2]));
    }
  }

  // Flashings: reveals and edge strips of the openings, corner trims, band edges, plinth course.
  const trim = linear(THREE, b.main.trim), reveal = scale(trim, 0.5), edge = scale(linear(THREE, fw.dark.color), 0.75);
  const x0 = wall + RECESS, x1 = wall + SKIN + 0.008;
  for (const o of [...OPENINGS, ...strips]) {
    const under = strips.includes(o) || o.z1 > top - 0.3;                                // these run up behind the band or the coping
    for (const [u, s] of [[o.u0, 1], [o.u1, -1]]) {
      trims.face([[u, x0, o.z0], [u, x1, o.z0], [u, x1, o.z1], [u, x0, o.z1]], [s, 0, 0], reveal);
      trims.box([Math.min(u, u - s * 0.045), wall + SKIN, o.z0], [Math.max(u, u - s * 0.045), x1, o.z1], trim, 'vzZ');
    }
    if (o.z0 > PLINTH) {
      trims.box([o.u0 - 0.06, x0, o.z0 - 0.05], [o.u1 + 0.06, x1 + 0.03, o.z0], trim, 'v');
      trims.face([[o.u0, x0, o.z0 + 0.001], [o.u1, x0, o.z0 + 0.001], [o.u1, x1, o.z0 + 0.001], [o.u0, x1, o.z0 + 0.001]], [0, 0, 1], reveal);
    }
    if (!under) {
      trims.box([o.u0 - 0.045, wall + SKIN, o.z1], [o.u1 + 0.045, x1 + 0.012, o.z1 + 0.05], trim, 'v');
      trims.face([[o.u0, x0, o.z1], [o.u1, x0, o.z1], [o.u1, x1, o.z1], [o.u0, x1, o.z1]], [0, 0, -1], scale(reveal, 0.5));
    }
  }
  const s0 = SKIN - 0.02, s1 = SKIN + 0.012;
  const corner = (u, s, zTop) => {
    trims.box([Math.min(u - s * 0.11, u + s * s1), wall + s0, PLINTH], [Math.max(u - s * 0.11, u + s * s1), wall + s1, zTop], trim, 'vzZ');
    trims.box([Math.min(u + s * s0, u + s * s1), wall - 0.11, PLINTH], [Math.max(u + s * s0, u + s * s1), wall + s1, zTop], trim, s > 0 ? 'uVzZ' : 'UVzZ');
    trims.box([Math.min(u, u + s * s1), back - 0.012, PLINTH], [Math.max(u, u + s * s1), back + 0.05, zTop], trim, s > 0 ? 'uzZ' : 'UzZ');
  };
  corner(fw.u1, 1, top - 0.08);
  corner(fw.u0, -1, BAND.z0);
  // Band: folded edges in the darker tone, soffit, and a pale cap along the top (still 2).
  trims.face([[west, wall, BAND.z0], [BAND.u1, wall, BAND.z0], [BAND.u1, face, BAND.z0], [west, face, BAND.z0]], [0, 0, -1], scale(edge, 0.6));
  trims.box([west - 0.012, face - 0.04, BAND.z0 - 0.03], [BAND.u1 + 0.012, face + 0.014, BAND.z0 + 0.09], edge);
  trims.box([west - 0.012, back - 0.01, BAND.z0 - 0.03], [west + 0.03, face, BAND.z0 + 0.09], edge);
  for (const [a, c] of [[west - 0.012, west + 0.1], [BAND.u1 - 0.1, BAND.u1 + 0.012]]) trims.box([a, face - 0.1, BAND.z0 + 0.09], [c, face + 0.014, top], edge, 'zZ');
  trims.box([west - 0.03, wall + 0.05, top - 0.03], [BAND.u1 + 0.03, face + 0.04, top + 0.035], trim);
  trims.box([west - 0.03, back - 0.02, top - 0.03], [west + 0.12, wall + 0.05, top + 0.035], trim, 'V');
  // Dark plinth course up to the reception front of portico.js; its ends are hidden inside the plaster surround and the door frame.
  const base = linear(THREE, '#4a4b4d');                                                                 // colour assumed
  for (const [a, c] of [[fw.u0 - 0.085, RECEPTION.u0], [RECEPTION.u1, fw.u1 + 0.085]]) trims.box([a, wall, 0], [c, wall + 0.085, PLINTH], base, 'vz');
  for (const s of [-1, 1]) {
    const u = s < 0 ? fw.u0 : fw.u1;
    trims.box([Math.min(u, u + s * 0.085), back - 0.02, 0], [Math.max(u, u + s * 0.085), wall, PLINTH], base, s < 0 ? 'UVz' : 'uVz');
  }
  writeSign(ctx, trims, { ...b.sign, ...SIGN }, wall + SKIN);
  writeKerb(ctx, trims);
  if (!fine) writeUnitPipes(ctx, trims, wall + SKIN);                                                     // saves a draw call on phones

  const stats = { tris: 0, drawCalls: 0 };
  const plain = new THREE.MeshStandardMaterial({ name: 'front-flashings', vertexColors: true, roughness: 0.65, metalness: 0 });
  const add = (w, material, name, label, castShadow) => {
    const mesh = new THREE.Mesh(w.geometry(THREE), material);
    Object.assign(mesh, { name, castShadow, receiveShadow: true });
    mesh.userData = { kind: 'building', label };
    stats.tris += w.tris;
    stats.drawCalls += 1;
    group.add(mesh);
  };
  add(skin, make('front-cladding', { roughness: 0.62 }), 'front-cladding', 'Front wall cladding', true);
  add(dark, make('front-dark-strips', { roughness: 0.32, envMapIntensity: 0.7, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 }), 'front-dark-strips', 'Translucent wall strips', false);
  add(trims, plain, 'front-flashings-and-sign', 'Front wall flashings, name sign and kerb', true);

  const finish = async () => {
    const soil = await buildSoil(ctx, wall);
    add(soil.surface, soil.material, 'front-planting-soil', 'Planting strip along the front wall', false);
    if (fine) {
      // AC pipes, lapped joints of the pale cap and the two brackets below the sign (still 9).
      const fittings = new Surface();
      writeUnitPipes(ctx, fittings, wall + SKIN);
      for (let u = fw.u0 + 3; u < BAND.u1; u += 3) fittings.box([u - 0.05, wall + 0.04, top - 0.034], [u + 0.05, face + 0.045, top + 0.041], scale(trim, 0.9));
      for (const u of [SIGN.u1 - 0.7, SIGN.u0 + 0.7]) fittings.box([u - 0.03, wall + SKIN, SIGN.z0 - 0.07], [u + 0.03, wall + SKIN + 0.16, SIGN.z0], linear(THREE, '#1d1e22'), 'v');
      add(fittings, plain, 'front-fittings', 'AC refrigerant pipes', false);
    }
    await ctx.breathe();
    const foot = await placeFoot(ctx, wall + SKIN);
    group.add(...foot.objects);
    stats.tris += foot.near.tris;
    stats.drawCalls += foot.near.drawCalls;
    stats.beyond40m = { tris: stats.tris - foot.near.tris + foot.far.tris, drawCalls: stats.drawCalls - foot.near.drawCalls + foot.far.drawCalls };
    ctx.invalidate();
  };
  return { group, occluders: [], finish, stats };
}
