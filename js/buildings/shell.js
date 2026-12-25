// ============================================================================
//  SHELL — the main shed: gable sheet roof with its translucent sheets, ridge cap and eave gutters, the two long
//  walls, the south gable wall and the plain flat-topped front wall mass. Built in the BUILDING frame.
//  Five meshes: roof (steel and translucent sheets), wall cladding, rendered masonry, folded-steel trims, gutter lining.
//  Openings, canopies, the dressed front elevation and the newer buildings belong to the other parts.
// ============================================================================
import { build as surface } from '../kit/surfaces.js';
import { Writer, adopt, rgb, tintTo } from './shell-mesh.js';
import { sheetMaterial } from './shell-sheet.js';
import { writeTrims } from './shell-trims.js';

// The kit's painted render; a plain material stands in if the kit item cannot be built.
// `tint(css)` is the multiplier that gives the surface the colour named in the site data.
async function renderFinish(ctx) {
  const { THREE } = ctx, props = { vertexColors: true };
  try {
    const kit = await surface(ctx, { item: 'whiterender', detail: 'high' });
    return { material: adopt(kit.material, props), tile: kit.tileMetres, tint: (css) => tintTo(THREE, kit.material.map, css) };
  } catch (error) {
    console.warn('[shell] kit surface "whiterender" is not available, plain finish used', error);
    return { material: new THREE.MeshStandardMaterial({ roughness: 0.9, ...props }), tile: 1, tint: (css) => rgb(THREE, css) };
  }
}

function roofMaterial(ctx, shed) {
  const { site } = ctx, r = site.BUILDING.roof, sheet = r.sheet;
  // The end laps of the sheets run through the two columns of translucent sheets: a faint line on the satellite image.
  // Purlins sit at both laps and at about 1.6 m between them (assumed).
  const [lap1, lap2] = [...new Set(site.SKYLIGHTS.map((k) => Math.abs(k.u)))].sort((a, b) => b - a).map(shed.upSlope);
  const step = (lap2 - lap1) / 7;
  return sheetMaterial(ctx, { vertexColors: true, defines: { SHEET_ROOF: '', RIB_PITCH: sheet.ribPitch, RIB_RISE: sheet.ribHeight,
    RIB_FOOT: 0.046, RIB_CREST: 0.017, SHEET_TONE: 0.09, END_LAP_1: lap1, END_LAP_2: lap2,
    RIDGE_CAP: shed.upSlope(r.ridgeCapWidth / 2), FIXING_OFFSET: 0, FIXING_START: lap1 - 7 * step, FIXING_STEP: step,
    GLAZE_HALF_LENGTH: site.SKYLIGHTS[0].len / 2, GLAZE_HALF_WIDTH: site.SKYLIGHTS[0].wid / 2 } });
}

function claddingMaterial(ctx) {
  const m = ctx.site.BUILDING.main;
  return sheetMaterial(ctx, { color: m.cladding, roughness: 0.6, defines: { RIB_PITCH: ctx.site.BUILDING.roof.sheet.ribPitch, RIB_RISE: 0.024,
    RIB_FOOT: 0.05, RIB_CREST: 0.022, SHEET_TONE: 0.05, SHEET_FOOT: m.plinthZ, FIXING_OFFSET: 0.068,
    FIXING_START: m.plinthZ + 0.2, FIXING_STEP: 1.8 } });                   // assumed girts
}

// Each slope is one grid cut at the edges of the translucent sheets, so that these lie in the plane of the roof.
function writeRoof(ctx, w, shed) {
  const { THREE, site } = ctx, r = site.BUILDING.roof;
  const steps = (values) => [...new Set(values.map((x) => +x.toFixed(3)))].sort((a, b) => a - b);
  // from photos 1, 2 and the satellite image: dark grey against the bright sheet; the two newer sheets are nearly white
  const tones = { translucent: rgb(THREE, '#3b3c39'), pale: rgb(THREE, '#e6e8e4') };
  for (const s of [-1, 1]) {
    const lights = site.SKYLIGHTS.filter((k) => Math.sign(k.u - r.ridgeU) === s);
    const us = steps([r.ridgeU, s < 0 ? r.u0 : r.u1, ...lights.flatMap((k) => [k.u - k.len / 2, k.u + k.len / 2])]);
    const vs = steps([r.v0, r.v1, ...lights.flatMap((k) => [k.v - k.wid / 2, k.v + k.wid / 2])]);
    const steel = rgb(THREE, s > 0 ? r.sheet.east : r.sheet.west);
    for (let i = 1; i < us.length; i++) {
      for (let j = 1; j < vs.length; j++) {
        const u = (us[i - 1] + us[i]) / 2, v = (vs[j - 1] + vs[j]) / 2;
        const light = lights.find((k) => Math.abs(k.u - u) < k.len / 2 && Math.abs(k.v - v) < k.wid / 2);
        const corner = (a, b) => [us[i - a], vs[j - b], shed.crest(us[i - a])];
        w.face([corner(1, 1), corner(0, 1), corner(0, 0), corner(1, 0)], [0, 0, 1], {
          uv: (p) => [p[1] - r.v0, shed.upSlope(p[0])],
          glaze: (p) => (light ? [(light.u - p[0]) * s, p[1] - light.v, 1] : [0, 0, 0]),
          colour: light ? tones[light.state] || tones.translucent : steel,
        });
      }
    }
  }
}

function writeWalls(ctx, cladding, render, shed, plaster) {
  const { site } = ctx, b = site.BUILDING, m = b.main, r = b.roof, fw = b.frontWall;
  const { crest, returnV0, pierU } = shed, top = fw.topZ - 0.08, north = fw.v + fw.thickness;
  const along = (axis) => (p) => [p[axis] / plaster.tile, p[2] / plaster.tile];
  const ribs = (axis) => ({ uv: (p) => [p[axis] + r.u1, p[2]] });
  const white = plaster.tint(fw.white.color), plinth = plaster.tint(m.plinth);
  const dust = [0.8, 0.74, 0.66];                                          // assumed: yard dust at the foot of the walls
  const course = plinth.map((t) => t * 0.6);                               // assumed grey base course
  const rising = (tone) => (p) => (p[2] < 0.01 ? tone.map((t, i) => t * dust[i]) : tone);
  const band = (points, out, axis, z0, z1, colour) => render.face(points(z0).concat(points(z1).reverse()), out, { uv: along(axis), colour });

  for (const s of [-1, 1]) {
    // Long wall: rendered plinth wall, ribbed cladding up to the sheet edge.
    const u = s < 0 ? m.u0 : m.u1, out = [s, 0, 0], line = (z) => [[u, m.v0, z], [u, returnV0, z]];
    band(line, out, 1, 0, 0.7, rising(plinth));
    band(line, out, 1, 0.7, m.plinthZ, plinth);
    cladding.face(line(m.plinthZ).concat(line(r.eaveZ).reverse()), out, ribs(1));
    // Throws the shadow of the gutter onto the wall; it lies hidden between the skin and the lining of the gutter.
    const outer = u + s * r.gutter.width, sole = r.eaveZ - r.gutter.depth - 0.01;
    cladding.face([[u, m.v0, sole], [outer, m.v0, sole], [outer, returnV0, sole], [u, returnV0, sole]], [0, 0, -1], ribs(1));
    render.box([Math.min(u, u + s * 0.025), m.v0, 0], [Math.max(u, u + s * 0.025), returnV0, 0.25], { uv: along(1), colour: course }, s < 0 ? 'Uz' : 'uz');
    // Corner pier of the front wall: the long wall turns into it and rises to the coping.
    const pier = (z) => [[u, returnV0, z], [u, north, z]], inner = s * pierU;
    band(pier, out, 1, 0, 0.7, rising(white));
    band(pier, out, 1, 0.7, top, white);
    // Behind the front wall, above the roof: plain ribbed sheet, as seen from the roof walkways (assumed).
    cladding.face([[inner, returnV0, crest(inner)], [inner, fw.v, crest(inner)], [inner, fw.v, top], [inner, returnV0, top]], [-s, 0, 0], ribs(1));
    cladding.face([[inner, returnV0, crest(inner)], [u, returnV0, r.eaveZ - 0.3], [u, returnV0, top], [inner, returnV0, top]], [0, -1, 0], ribs(0));
    cladding.face([[inner, fw.v, crest(inner)], [r.ridgeU, fw.v, crest(r.ridgeU)], [r.ridgeU, fw.v, top], [inner, fw.v, top]], [0, -1, 0], ribs(0));
  }
  // South gable wall up to the sheet.
  const gable = (z) => [[m.u0, m.v0, z], [m.u1, m.v0, z]];
  band(gable, [0, -1, 0], 0, 0, 0.7, rising(plinth));
  band(gable, [0, -1, 0], 0, 0.7, m.plinthZ, plinth);
  cladding.face([...gable(m.plinthZ), [m.u1, m.v0, r.eaveZ], [r.ridgeU, m.v0, r.ridgeZ], [m.u0, m.v0, r.eaveZ]], [0, -1, 0], ribs(0));
  // Front wall: one clean flat north face for the front elevation to be laid over.
  render.face([[fw.u0, north, 0], [fw.u1, north, 0], [fw.u1, north, top], [fw.u0, north, top]], [0, 1, 0], { uv: along(0), colour: white });
}

// Closed stand-in of roof, walls and front wall for the shading analysis.
function occluder(ctx, shed) {
  const { THREE, site } = ctx, b = site.BUILDING, m = b.main, r = b.roof, fw = b.frontWall, w = new Writer(THREE);
  for (const edge of [r.u0, r.u1]) {
    w.face([[edge, r.v0, r.eaveZ], [r.ridgeU, r.v0, r.ridgeZ], [r.ridgeU, r.v1, r.ridgeZ], [edge, r.v1, r.eaveZ]], [0, 0, 1]);
    w.face([[edge, m.v0, 0], [edge, m.v1, 0], [edge, m.v1, r.eaveZ], [edge, m.v0, r.eaveZ]], [edge, 0, 0]);
    const inner = Math.sign(edge) * shed.pierU;
    w.box([Math.min(edge, inner), shed.returnV0, r.eaveZ], [Math.max(edge, inner), fw.v, fw.topZ], undefined, 'zV');
  }
  w.face([[m.u0, m.v0, 0], [m.u1, m.v0, 0], [m.u1, m.v0, r.eaveZ], [r.ridgeU, m.v0, r.ridgeZ], [m.u0, m.v0, r.eaveZ]], [0, -1, 0]);
  w.box([fw.u0, fw.v, 0], [fw.u1, fw.v + fw.thickness, fw.topZ], undefined, 'z');
  const mesh = new THREE.Mesh(w.geometry(), new THREE.MeshBasicMaterial());
  mesh.name = 'main-shed-occluder';
  mesh.visible = false;
  mesh.userData.occluderCategory = 'buildings';
  return mesh;
}

export async function buildShell(ctx, frame) {
  const { THREE, site } = ctx, b = site.BUILDING, r = b.roof, fw = b.frontWall;
  const group = new THREE.Group();
  group.name = 'main-shed-shell';
  group.userData = { kind: 'building', occluderCategory: 'buildings' };
  frame.add(group);

  const plaster = await renderFinish(ctx), slope = Math.hypot(1, r.pitchRatio);
  const shed = {
    crest: (u) => r.ridgeZ - Math.abs(u - r.ridgeU) * r.pitchRatio,   // sheet crest height
    upSlope: (u) => (r.u1 - r.ridgeU - Math.abs(u - r.ridgeU)) * slope, // metres up the slope from the sheet edge
    returnV0: fw.v + fw.thickness - fw.returnDepth,                    // where the long walls turn into the corner piers
    pierU: fw.u1 - fw.thickness,                                       // inner face of the corner piers
  };
  // No depth offset: at a shallow angle it would pull the flashings behind the front wall through the wall.
  const steel = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const parts = {
    roof: { label: 'Main shed roof sheet', material: roofMaterial(ctx, shed) },
    cladding: { label: 'Wall cladding', material: claddingMaterial(ctx) },
    render: { label: 'Plinth wall and front wall', material: plaster.material },
    trims: { label: 'Ridge cap, gutters and flashings', material: steel },
    lining: { label: 'Eave gutter', material: steel },
  };
  for (const key in parts) parts[key].writer = new Writer(THREE);
  writeRoof(ctx, parts.roof.writer, shed);
  writeWalls(ctx, parts.cladding.writer, parts.render.writer, shed, plaster);
  writeTrims(ctx, parts.trims.writer, parts.lining.writer, shed);

  let tris = 0;
  for (const key in parts) {
    const { label, material, writer } = parts[key];
    const mesh = parts[key].mesh = new THREE.Mesh(writer.geometry(), material);
    mesh.name = `main-shed-${key}`;
    material.name ||= mesh.name;
    mesh.userData = { kind: 'building', label };
    mesh.receiveShadow = key !== 'lining';
    mesh.castShadow = key !== 'trims' && key !== 'lining';
    tris += writer.tris;
    group.add(mesh);
  }
  const proxy = occluder(ctx, shed);
  group.add(proxy);
  ctx.registerOccluder(proxy);
  return { group, roofMesh: parts.roof.mesh, occluders: [proxy], stats: { tris, drawCalls: Object.keys(parts).length } };
}
