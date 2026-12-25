// ============================================================================
//  PORTICO — entrance portico at the north-east corner, the reception front below it, the low wall with its posts
//  and planter, three flagpoles and the parked car. Built in the BUILDING frame.
//  The roof is a light steel one (photos 8, 12, 13): seven white beams on blue-grey posts, ribbed sheet hung between
//  them, purlins below; a white boxed column stands at the north-east corner. The low wall along the north edge carries
//  the company name in grey metal letters (photo 8), without the emblem. The line across the stills is a watermark.
// ============================================================================
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { build as gate } from '../kit/gate.js';
import { build as planting } from '../kit/planting.js';
import { build as surface } from '../kit/surfaces.js';
import { makeRng, noiseTile, sizeFor } from '../kit/surfaces-core.js';
import { build as vehicle } from '../kit/vehicles.js';
import { Writer, adopt, rgb, tintTo } from './shell-mesh.js';
import { receptionGlass } from './portico-glass.js';
import { alphabet } from './facade-sign.js';

const BEAM = { w: 0.2, sheet: 0.11 };                               // width; the sheet hangs this far below the top; from photos 12, 13
const PURLINS = [62.1, 63.75, 65.4, 67.05, 68.7];                   // v of the purlins, from photo 13
const BED = { u0: 21.2, u1: 35.5, v0: 69.0 };                       // kerbed planter on the inner side of the low wall, from photos 12, 13
const GLASS = 0.1, PLASTER = 0.17, FRAME = 0.22;                    // glass, surround and frame in front of the wall mass; the cladding there is 0.07 deep; assumed

/**
 * BUILDING.portico of site-data.js, with the values that camera fits of photos 8, 10, 12 and 13 put right (+-0.15 m): the roof is
 * a little higher and reaches a little further north, it stops short of the wall corner, the glass front ends near that corner.
 */
function dimensions({ BUILDING, HALF_L }) {
  const data = BUILDING.portico, u1 = 34.1;
  return { ...data, u1, v1: HALF_L + 10.65, topZ: 4.66, fall: 0.036,
    columns: Array.from({ length: 7 }, (_, i) => [data.u0 + 0.1 + i * (u1 - 0.18 - data.u0 - 0.1) / 6, (data.lowWall.v0 + data.lowWall.v1) / 2]),
    flagpoles: data.flagpoles.map(([u]) => [u, HALF_L + 11.9]), flagpoleH: 10.25,
    reception: { u0: 29.0, u1: 34.7, z1: 3.12 } };
}

const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const scale = (a, k) => a.map((x) => x * k);

/** Adds an indexed geometry to a writer in one colour, or with its own vertex colours. */
function append(w, geometry, matrix, uv, colour) {
  const { position: p, normal: n, color: c } = geometry.attributes, at = new w.T.Vector3(), nm = new w.T.Matrix3().getNormalMatrix(matrix);
  for (const i of geometry.index.array) {
    w.pos.push(...at.fromBufferAttribute(p, i).applyMatrix4(matrix));
    w.nrm.push(...at.fromBufferAttribute(n, i).applyNormalMatrix(nm));
    w.uv.push(...uv);
    w.col.push(...(colour || [c.getX(i), c.getY(i), c.getZ(i)]));
  }
}

/** Plants at the door and in the planter, and the two parked cars: [kit item, matrix] pairs. */
async function furniture(ctx, detail, V0) {
  const { THREE, site } = ctx, up = new THREE.Vector3(0, 1, 0);
  const stand = (u, v, z, size, turn) => new THREE.Matrix4().compose(new THREE.Vector3(u, z, -v), new THREE.Quaternion().setFromAxisAngle(up, turn), new THREE.Vector3(size, size, size));
  // A white saloon by the glass front, facing the driveway, and a silver utility car in the outer lane — from photo 13 (camera fit).
  const cars = [['saloon', 28.7, 62.55, 86], ['suv', 29.3, 68.05, 270, [0.2, 0.21, 0.23]]];
  return Promise.all([
    ['pottedplant', 1, 33.72, V0 + 0.66, 0, 1.12, 0.4],               // beside the door, from photo 15
    ['pottedplant', 2, 27.95, V0 + 0.85, 0, 1.25, 1.9],
    ['palm', 1, 34.55, 69.66, 0.09, 0.4, 0.7],                        // in the planter, from photos 12, 13; the shrubs further in are assumed
    ['shrub', 1, 33.5, 69.62, 0.09, 0.5, 2.1],
    ['shrub', 2, 31.2, 69.66, 0.09, 0.62, 0.3],
    ['shrub', 3, 28.3, 69.64, 0.09, 0.55, 4.0],
    ['shrub', 1, 24.6, 69.64, 0.09, 0.6, 5.1],
  ].map(async ([item, seed, ...at]) => [await planting(ctx, { item, seed, detail }), stand(...at)])
    .concat(cars.map(async ([item, u, v, heading, color]) => [await vehicle(ctx, { item, detail, color }), stand(u, v, 0, 1, -THREE.MathUtils.degToRad(heading))])));
}

const PAINT_TILE = 3;                                               // m covered by one repeat of the painted-wall texture

/** Painted plaster: an almost even white, faintly clouded and grained, so that no repeat can be picked out. */
function paintTexture(ctx) {
  const size = sizeFor(ctx, ctx.quality === 'low' ? 'low' : 'high') / 2;
  const cloud = noiseTile(size, { cells: 6, octaves: 3, seed: 311 }), grain = noiseTile(size, { cells: 64, octaves: 2, seed: 89 });
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const v = Math.min(255, 248 + 12 * (cloud[i] - 0.5) + 14 * (grain[i] - 0.5));
    data[i * 4] = v; data[i * 4 + 1] = v; data[i * 4 + 2] = v - 1; data[i * 4 + 3] = 255;
  }
  const T = ctx.THREE, map = new T.DataTexture(data, size, size, T.RGBAFormat);
  Object.assign(map, { colorSpace: T.SRGBColorSpace, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, magFilter: T.LinearFilter, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true });
  return map;
}

/** Roof, low wall and flagpoles as a few closed boxes for the shading analysis: the poles stand just south of the front building. */
function occluder(THREE, P, V0) {
  const { lowWall: wall } = P;
  const w = new Writer(THREE);
  w.box([P.u0, V0, P.topZ - 0.5], [P.u1, P.v1, P.topZ - 0.1]);
  w.box([wall.u0, wall.v0, 0], [wall.u1, wall.v1, wall.h]);
  for (const [u, v] of P.flagpoles) w.box([u - 0.06, v - 0.06, 0], [u + 0.06, v + 0.06, P.flagpoleH]);
  const mesh = new THREE.Mesh(w.geometry(), new THREE.MeshBasicMaterial());
  mesh.name = 'portico-occluder';
  mesh.visible = false;
  mesh.userData.occluderCategory = 'buildings';
  return mesh;
}

export async function buildPortico(ctx, frame) {
  const { THREE, site } = ctx, low = ctx.quality === 'low', detail = low ? 'low' : 'high';
  const b = site.BUILDING, V0 = b.frontWall.v + b.frontWall.thickness;
  const P = dimensions(site), { lowWall: wall, reception: door } = P;
  const group = new THREE.Group();
  group.name = 'portico';
  group.userData = { kind: 'building', label: 'Entrance portico and reception' };
  frame.add(group);

  const ribbed = await surface(ctx, { item: 'ribsheetroof', detail: 'high' });
  const C = (css) => rgb(THREE, css);
  const white = C('#f7f5ef'), post = C('#787f8c'), charcoal = C('#2b2c2f'), steel = C('#c9cbca'), chalk = C('#f2efe8');

  const s = new Writer(THREE);                                      // painted steel, plaster, the painted low wall
  const paint = { uv: () => [0, 0] };                               // one spot of the paint texture: plain colour
  const solid = (colour) => ({ ...paint, colour });
  const box = (a, c, colour, skip) => s.box(a, c, solid(colour), skip);
  const beamU = P.columns.map(([u]) => u).sort((a, c) => c - a);       // one beam over every post, from the east
  const roofZ = (v) => P.topZ - (v - V0) * P.fall;             // top of the beams
  const postV = P.columns[0][1];

  // --- roof: written level at the height of its wall end, then sheared to the fall ---
  const under = P.topZ - P.beamH, sheetZ = P.topZ - BEAM.sheet, inner = BEAM.w / 2;
  // Everything below the sheet loses daylight towards the wall and the middle of the roof.
  const dim = (tone) => ([u, v]) => scale(tone, 0.55 + 0.45 * Math.max(((v - V0) / (P.v1 - V0)) ** 2, ((u - P.u0) / (P.u1 - P.u0)) ** 3));
  const below = dim(C('#80868b'));
  beamU.forEach((u, i) => {
    box([u - inner, V0, sheetZ - 0.02], [u + inner, P.v1, P.topZ], white, 'vz');
    box([u - inner, V0, under], [u + inner, P.v1, sheetZ - 0.02], below, 'vVZ');
    box([u - inner, P.v1 - 0.01, under], [u + inner, P.v1 + 0.004, sheetZ - 0.02], white, 'vZ');
    if (i === 0) box([u, V0, under], [u + inner + 0.004, P.v1, sheetZ - 0.02], white, 'uvzZ');                 // bright outer fascias
    if (i === beamU.length - 1) box([u - inner - 0.004, V0, under], [u, P.v1, sheetZ - 0.02], white, 'UvzZ');
  });
  for (const v of PURLINS) box([P.u0 + 0.04, v - 0.03, under - 0.02], [P.u1 - 0.04, v + 0.03, sheetZ - 0.035], below, 'uUZ');
  box([P.u0 + 0.04, V0, under - 0.01], [P.u1 - 0.04, V0 + 0.11, sheetZ - 0.035], below, 'uUvZ');             // ledger on the wall
  box([P.u0 + 0.04, P.v1 - 0.14, sheetZ - 0.1], [P.u1 - 0.04, P.v1 - 0.04, sheetZ + 0.02], white, 'uUv'); // edge trim
  // Tube-light battens under the purlins, from photos 12, 13.
  for (const [u, v] of [[33.05, 63.86], [32.6, 67.16], [28.4, 63.86], [28.0, 67.16]]) box([u - 0.6, v, under - 0.02], [u + 0.6, v + 0.055, under + 0.05], C('#fbfaf4'), 'v');
  if (!low) {
    for (const u of beamU) {                                        // cleats of the beams on the wall and on the posts
      box([u - 0.12, V0, under - 0.13], [u + 0.12, V0 + 0.24, under], C('#77756d'), 'vZ');
      box([u - 0.12, postV - 0.13, under - 0.02], [u + 0.12, postV + 0.13, under], post, 'Z');
    }
  }
  const sheetW = new Writer(THREE), tile = ribbed.tileMetres;
  const tint = tintTo(THREE, ribbed.material.map, '#a7a9a8'), shade = dim(tintTo(THREE, ribbed.material.map, '#858e98'));
  const sheetUV = ([u, v]) => [u / tile, (0.15 + (v - V0) * 0.86) / tile];   // one length of sheet, no end lap
  const steps = [V0, 63.5, 67, P.v1 - 0.06];
  for (let i = 1; i < beamU.length; i++) {
    const a = beamU[i] + inner - 0.01, c = beamU[i - 1] - inner + 0.01;
    for (let j = 1; j < steps.length; j++) {
      const at = (z) => [[a, steps[j - 1], z], [c, steps[j - 1], z], [c, steps[j], z], [a, steps[j], z]];
      sheetW.face(at(sheetZ), [0, 0, 1], { uv: sheetUV, colour: tint });
      sheetW.face(at(sheetZ - 0.03), [0, 0, -1], { uv: sheetUV, colour: shade });
    }
  }
  for (const w of [s, sheetW]) for (let i = 0; i < w.pos.length; i += 3) w.pos[i + 1] += (w.pos[i + 2] + V0) * P.fall;

  // --- posts: I-sections on the low wall, one under every beam (photos 8, 13) ---
  const corner = beamU[0];                                         // the white boxed column at the north-east corner — from photos 10, 12
  box([corner - 0.17, postV - 0.2, 0], [corner + 0.17, postV + 0.2, roofZ(postV) - P.beamH], C('#f4f3ee'), 'z');
  for (const u of beamU.slice(1)) {
    const top = roofZ(postV) - P.beamH, z0 = wall.h;
    box([u - 0.1, postV - 0.11, z0], [u + 0.1, postV - 0.095, top], post, 'zZ');
    box([u - 0.1, postV + 0.095, z0], [u + 0.1, postV + 0.11, top], post, 'zZ');
    box([u - 0.006, postV - 0.095, z0], [u + 0.006, postV + 0.095, top], scale(post, 0.92), 'vVzZ');
    if (!low) box([u - 0.15, postV - 0.12, z0], [u + 0.15, postV + 0.12, z0 + 0.014], charcoal, 'z');
  }

  // --- low wall: painted white under a thin coping, a little splashed and damp at the foot only (photos 8, 12) ---
  const soil = C('#8a6a50'), body = C('#dbd9d1'), rnd = makeRng(530);
  const columns = Math.round((wall.u1 - wall.u0) / (low ? 1.5 : 0.42));
  for (const [v, out] of [[wall.v1, 1], [wall.v0, -1]]) {
    const splash = Array.from({ length: columns + 1 }, () => (out > 0 ? 0.18 : 0.27) + 0.2 * rnd()), depth = Array.from({ length: columns + 1 }, () => 0.65 + 0.25 * rnd());   // higher on the bed side: the soil stands 0.11 up
    const u = (i) => wall.u0 + (wall.u1 - wall.u0) * i / columns, face = out > 0 ? 1 : 0.82;
    for (let i = 0; i < columns; i++) {
      const rows = (k) => [[0, mix(body, soil, depth[k])], [0.13, scale(mix(body, soil, depth[k] * 0.55), 0.92)], [splash[k], mix(body, soil, 0.1)], [0.62, body], [wall.h, scale(body, 1.02)]];
      const a = rows(i), b = rows(i + 1);
      for (let j = 1; j < a.length; j++) {
        const P0 = [u(i), v, a[j - 1][0]], P1 = [u(i + 1), v, b[j - 1][0]], P2 = [u(i + 1), v, b[j][0]], P3 = [u(i), v, a[j][0]], tones = [a[j - 1][1], b[j - 1][1], b[j][1], a[j][1]].map((c) => scale(c, face));
        const points = [P0, P1, P2, P3];
        s.face(points, [0, out, 0], { uv: ([x, , z]) => [x / PAINT_TILE, z / PAINT_TILE], colour: (p) => tones[points.indexOf(p)] });
      }
    }
  }
  box([wall.u0, wall.v0, 0], [wall.u1, wall.v1, wall.h - 0.07], body, 'vVzZ');                                     // ends
  box([wall.u0 - 0.025, wall.v0 - 0.025, wall.h - 0.07], [wall.u1 + 0.025, wall.v1 + 0.025, wall.h + 0.001], scale(body, 0.93));   // coping

  // The name on the road side of the wall, read from the north (east is on the left) — from photo 8; the emblem is left out.
  const glyphs = alphabet(low ? 4 : 7), metal = C('#85888c'), cap = 0.62;
  let pen = 28.9;
  for (const letter of 'KORA PACK') {
    if (letter === ' ') { pen -= 0.45; continue; }
    let width = 0;
    for (const contours of glyphs[letter]) {
      const rings = contours.map((c) => c.map(([x, y]) => new THREE.Vector2(x, y))), all = contours.flat();
      width = Math.max(width, ...all.map(([x]) => x));
      for (const tri of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))) {
        s.face(tri.map((k) => [pen - all[k][0] * cap, wall.v1 + 0.012, 0.86 + all[k][1] * cap]), [0, 1, 0], solid(metal));
      }
    }
    pen -= (width + 0.17) * cap;
  }

  // --- planter bed along the inner side of the wall, its white kerb, the concrete pad at the wall end (photos 8, 12, 13) ---
  const kerb = [0.14, 0.17];
  box([BED.u0, BED.v0, 0], [BED.u1, BED.v0 + kerb[0], kerb[1]], chalk, 'z');
  box([BED.u1 - kerb[0], BED.v0 + kerb[0], 0], [BED.u1, wall.v1 + 0.15, kerb[1]], chalk, 'zv');
  box([BED.u0, BED.v0 + kerb[0], 0], [BED.u0 + kerb[0], wall.v0, kerb[1]], chalk, 'zvV');
  s.face([[BED.u0, BED.v0, 0.11], [BED.u1, BED.v0, 0.11], [BED.u1, wall.v0, 0.11], [BED.u0, wall.v0, 0.11]], [0, 0, 1], solid(C('#7d5a41')));
  box([35.65, 70.6, 0], [36.45, 71.2, 0.12], C('#d3cec2'), 'z');

  // --- reception: plaster surround, dark frame, threshold, glazing joints, door furniture (photos 13, 15) ---
  const face = V0 + PLASTER, glassV = V0 + GLASS, top = P.topZ - 0.14;
  const plaster = ([, , z]) => scale(C('#efece4'), z < 0.05 ? 0.42 : z > 4 ? 0.36 : 0.52);                          // shade under the roof — from photos 10, 13
  for (const [z0, z1] of [[0, door.z1], [door.z1, top]]) box([door.u0 - 0.5, V0, z0], [door.u0, face, z1], plaster, 'vzZ');
  box([door.u0, V0, door.z1], [door.u1 + 0.03, face, top], plaster, 'vuZz');
  const jamb = 0.12;
  box([door.u0, V0, 0], [door.u0 + jamb, V0 + FRAME, door.z1], charcoal, 'vz');
  box([door.u1 - jamb, V0, 0], [door.u1, V0 + FRAME, door.z1], charcoal, 'vz');
  box([door.u0 + jamb, V0, door.z1 - jamb], [door.u1 - jamb, V0 + FRAME, door.z1], charcoal, 'vuU');
  box([door.u0 - 0.02, V0, 0], [door.u1, V0 + 0.42, 0.05], C('#3a3a3b'), 'vz');
  const shift = 0.35;                                               // door fittings, moved with the glass front
  box([31.1 + shift, V0 + 0.5, 0], [33.3 + shift, V0 + 1.4, 0.04], C('#3b3533'), 'z');                                             // door mat
  const line = (u0, u1, z0, z1, colour) => s.face([[u0, glassV + 0.012, z0], [u1, glassV + 0.012, z0], [u1, glassV + 0.012, z1], [u0, glassV + 0.012, z1]], [0, 1, 0], solid(colour));
  const seal = C('#93a39b'), headZ = door.z1 - jamb;
  for (const u of [33.55, 32.2, 30.7]) line(u + shift - 0.006, u + shift + 0.006, 0.05, headZ, seal);
  for (const u of [32.63, 31.25]) line(u + shift - 0.006, u + shift + 0.006, 0.05, 2.16, seal);
  line(30.7 + shift, 33.55 + shift, 2.155, 2.167, seal);
  for (const u of [33.47, 32.2, 30.78]) for (const z of [0.05, 2.11]) line(u + shift - 0.08, u + shift + 0.08, z, z + 0.05, steel);   // patch fittings
  for (const [u, z] of [[33.39, 2.4], [29.66, 2.35]]) line(u + shift - 0.05, u + shift + 0.05, z, z + 0.1, C('#ffffff'));            // stickers
  line(30.88 + shift, 31.09 + shift, 1.62, 1.92, C('#f7f6f0'));                                                                       // notice
  for (const [u, z0, z1] of [[32.71, 0.88, 1.62], [31.33, 0.85, 1.55]]) box([u + shift - 0.014, glassV + 0.05, z0], [u + shift + 0.014, glassV + 0.078, z1], steel, low ? 'vzZ' : 'v');

  // --- water drum beside the first flagpole, from photos 8, 13 ---
  const drum = new THREE.CylinderGeometry(0.29, 0.27, 0.88, low ? 9 : 18);
  append(s, drum, new THREE.Matrix4().makeTranslation(31.92, 0.44, -71.75), paint.uv(), C('#3f8fd0'));

  // --- flagpoles ---
  const poles = P.flagpoles.map(([u, v]) => new THREE.Matrix4().makeScale(2, P.flagpoleH / 9, 2).setPosition(u, 0, -v));
  const pole = await gate(ctx, { item: 'flagpole', detail });
  if (low) for (const m of poles) for (const p of pole.parts) append(s, p.geometry, m, paint.uv());

  // --- meshes ---
  const structure = new THREE.MeshStandardMaterial({ name: 'portico-structure', map: paintTexture(ctx), vertexColors: true, roughness: 0.85 });
  const sheet = adopt(ribbed.material, { name: 'portico-sheet', vertexColors: true });
  const pane = new Writer(THREE);
  pane.face([[door.u0 + jamb, glassV, 0.05], [door.u1 - jamb, glassV, 0.05], [door.u1 - jamb, glassV, headZ], [door.u0 + jamb, glassV, headZ]], [0, 1, 0], { uv: () => [0, 0] });
  const glass = receptionGlass(ctx, {
    room: { u0: 28.3, u1: 35.0, v: glassV, ceiling: 3.3, depth: 7 }, stair: { u0: 29.4 + shift, u1: 30.75 + shift, start: 1.9, slope: 0.82, rise: 2.7 },   // from photos 15, 16
    opening: { u0: door.u0 + jamb, u1: door.u1 - jamb, top: headZ, reveal: 0.28 },
    mirror: { wallV: wall.v0, wallTop: wall.h, wallU0: wall.u0, wallU1: wall.u1, postU: beamU[0], postPitch: beamU[0] - beamU[1], soffitZ: under, slope: P.fall },
    sign: { u: 31.57 + shift, z: 2.36, w: 0.34, h: 0.11, text: 'RECEPTION' },
  });
  const stats = { tris: 0, drawCalls: 0 };
  const add = (name, geometry, material, cast) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `portico-${name}`;
    mesh.castShadow = cast; mesh.receiveShadow = true;
    stats.tris += (geometry.index ? geometry.index.count : geometry.attributes.position.count) / 3; stats.drawCalls++;
    group.add(mesh);
  };
  // One mesh per material over all kit items.
  const place = (kit) => {
    const byMaterial = new Map();
    for (const [item, matrix] of kit) for (const p of item.parts) {
      if (!byMaterial.has(p.material)) byMaterial.set(p.material, { part: p, list: [] });
      byMaterial.get(p.material).list.push(p.geometry.clone().applyMatrix4(matrix));
    }
    for (const { part, list } of byMaterial.values()) add(part.name, list.length > 1 ? mergeGeometries(list) : list[0], part.material, part.castShadow !== false);
  };
  add('structure', s.geometry(), structure, true);
  add('sheet', sheetW.geometry(), sheet, true);
  add('glass', pane.geometry(), glass, false);
  if (!low) place(poles.map((m) => [pole, m]));

  const proxy = occluder(THREE, P, V0);
  group.add(proxy);
  ctx.registerOccluder(proxy);
  return { group, occluders: [proxy], stats, finish: async () => { place(await furniture(ctx, detail, V0)); ctx.invalidate(); } };
}
