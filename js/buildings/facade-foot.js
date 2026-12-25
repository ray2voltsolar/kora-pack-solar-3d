// Foot of the front wall: the planting strip with its white kerb along the lane, the AC outdoor units with their
// pipes, and the shrubs (still 11; positions also read on stills 1, 2 and 8).
import { build as electrical } from '../kit/electrical.js';
import { build as planting } from '../kit/planting.js';
import { build as surface } from '../kit/surfaces.js';
import { placeInstances } from '../kit/place.js';
import { Surface, hash, linear, scale } from './facade-geometry.js';

const UNIT_V = 0.85;                                                        // unit centre in front of the wall — from photo 11
// u and size of the AC outdoor units; 1 = the kit's 0.91 x 0.80 m unit. — from photos 1, 8, 11 (they agree within 0.6 m)
const UNITS = [[11.9, 1.3], [10.3, 1.18], [8.9, 1], [7.35, 1], [5.8, 1], [2.2, 1.32], [0.5, 1.18], [-3.9, 1], [-6.3, 1], [-7.9, 1], [-9.6, 1]];
// u, distance from the wall, height factor, spread factor. The three near u = -1 make the bush of about 2.8 m in still 8. — from photos 1, 2, 8, 11
const SHRUBS = [[16.9, 1.5, 0.75, 1], [14.1, 1.55, 0.95, 1.15], [-1.2, 1.55, 2.4, 1.75], [-1.75, 1.75, 1.7, 1.5], [-0.7, 1.8, 1.35, 1.35], [-11.9, 1.45, 1, 1.35],
  [-13.4, 1.65, 0.8, 1.3], [-14.8, 1.35, 1.45, 1.4], [-16.2, 1.7, 0.95, 1.35], [-17.8, 1.4, 1.2, 1.45], [-19.3, 1.65, 0.8, 1.3], [-20.8, 1.35, 1.6, 1.45], [-22.3, 1.7, 0.9, 1.35],
  [-23.9, 1.4, 1.15, 1.45], [-25.4, 1.65, 0.85, 1.3], [-27, 1.35, 1.5, 1.45], [-28.6, 1.7, 0.95, 1.35], [-30.2, 1.4, 1.2, 1.4], [-32.4, 1.6, 0.9, 1.35]];
const NEAR = 40;                                                            // m from the middle of the strip: beyond it the light models are drawn

// South edge of the paved lane, which the kerb follows.
function laneEdge(site) {
  const south = [...site.COMPOUND.frontLane.polygonB].sort((a, b) => a[1] - b[1]).slice(0, 2), [a, b] = south;
  return (u) => a[1] + (b[1] - a[1]) * (u - a[0]) / (b[0] - a[0]);
}

const KERB = 0.26, KERB_TOP = 0.17;                                         // from photo 11

// Earth of the strip on the kit's red soil: low clods on a gentle swell, damp and darker in the hollows and along the wall.
export async function buildSoil(ctx, wall) {
  const { THREE, site } = ctx, strip = site.BUILDING.frontWall.plantingStrip, edge = laneEdge(site), fine = ctx.quality !== 'low';
  const step = fine ? 0.4 : 1.5, rows = fine ? 6 : 2, count = Math.round((strip.u1 - strip.u0) / step), w = new Surface();
  const swell = (u, v) => Math.sin(u * 1.3 + 0.7 * Math.sin(v * 2.1)) * 0.5 + Math.sin(u * 0.47 + v * 1.6) * 0.5;
  let kit = null;
  try { kit = await surface(ctx, { item: 'redsoil', detail: ctx.quality === 'low' ? 'low' : 'high' }); }
  catch (error) { console.warn('[facade] kit surface "redsoil" is not available, plain earth used', error); }
  const tint = kit ? [0.72, 0.6, 0.5] : linear(THREE, '#6d5340'), tile = 1.5;                             // half the kit's tile: crumbs, not boulders
  w.sheet(Array.from({ length: count + 1 }, (_, i) => Array.from({ length: rows + 1 }, (__, j) => {
    const end = i === 0 || i === count, side = j === 0 || j === rows, g = hash(i * 13 + j * 91), h = hash(i * 31 + j * 7);
    const u = strip.u0 + (strip.u1 - strip.u0) * i / count + (end ? 0 : (g - 0.5) * step * 0.6), near = wall + 0.08, far = edge(u) - KERB + 0.02;
    const v = near + (far - near) * (j + (side ? 0 : (h - 0.5) * 0.5)) / rows, rise = swell(u, v);
    return { p: [u, v, 0.085 + 0.018 * rise + (fine && !side ? 0.04 * (h - 0.4) : 0)], t: [u / tile, v / tile],
      c: scale(tint, (0.94 + 0.09 * rise + 0.12 * (h - 0.5)) * (j === 0 ? 0.7 : 1)) };
  })));
  const material = kit ? kit.material.clone() : new THREE.MeshStandardMaterial({ roughness: 1 });
  if (kit) { material.onBeforeCompile = kit.material.onBeforeCompile; material.customProgramCacheKey = kit.material.customProgramCacheKey; }
  Object.assign(material, { name: 'front-planting-soil', vertexColors: true });
  return { surface: w, material };
}

export function writeKerb(ctx, w) {
  const { THREE, site } = ctx, strip = site.BUILDING.frontWall.plantingStrip, edge = laneEdge(site), fine = ctx.quality !== 'low';
  const white = linear(THREE, '#e9e7e0'), kerb = KERB, top = KERB_TOP;
  // White kerb in 1 m stones, chamfered on both edges, splashed with earth at its foot.
  const foot = scale(white, [0.62, 0.52, 0.43]), out = [[0, 1, 0], [0, 1, 1], [0, 0, 1], [0, -1, 0]];
  const section = [[0, 0, foot], [0, top - 0.03, white], [-0.03, top, white], [-kerb, top, white], [-kerb, 0.05, foot]];
  for (let u = strip.u0; u < strip.u1 - 0.01; u += 1) {
    const end = Math.min(u + 1, strip.u1), a = u + (fine ? 0.006 : 0), tone = 0.95 + 0.07 * hash(u);
    for (let k = 1; k < section.length; k++) {
      const [d0, z0, c0] = section[k - 1], [d1, z1, c1] = section[k];
      w.face([[a, edge(a) + d0, z0], [end, edge(end) + d0, z0], [end, edge(end) + d1, z1], [a, edge(a) + d1, z1]], out[k - 1],
        [c0, c0, c1, c1].map((c) => scale(c, tone)));
    }
  }
  for (const [u, s] of [[strip.u0, -1], [strip.u1, 1]]) w.face(section.map(([d, z]) => [u, edge(u) + d, z]), [s, 0, 0], section.map((x) => x[2]));
}

// Concrete pads, refrigerant pipes in black sleeves and the drain hoses of the units.
export function writeUnitPipes(ctx, w, wall) {
  const { THREE } = ctx, sides = ctx.quality === 'low' ? 4 : 6;
  const pad = linear(THREE, '#9c978c'), sleeve = linear(THREE, '#26282b'), drain = linear(THREE, '#d9d7cf'), cover = linear(THREE, '#e4e2da');
  for (const [u, k] of UNITS) {
    const v = wall + UNIT_V, half = 0.455 * k, deep = 0.2 * Math.min(k, 1.15), side = u - half - 0.08, rise = 0.62 + 0.25 * hash(u * 10);   // entry height assumed
    w.box([u - half - 0.05, v - deep - 0.08, 0.03], [u + half + 0.05, v + deep + 0.08, 0.15], pad, 'z');
    w.pipe([[side, v - 0.06, 0.34], [side, wall + 0.1, 0.34], [side, wall + 0.1, rise], [side, wall, rise]], 0.03, sleeve, sides);
    w.pipe([[side + 0.075, v - 0.1, 0.25], [side + 0.075, wall + 0.09, 0.25], [side + 0.075, wall + 0.09, rise - 0.1], [side + 0.075, wall, rise - 0.1]], 0.018, drain, sides);
    w.box([side - 0.07, wall, rise - 0.17], [side + 0.14, wall + 0.03, rise + 0.07], cover, 'v');
  }
}

// The light kit models carry Lambert materials, which take no light from the sky map: in the shade of this wall they
// would turn black beside the standard-material sheeting. They get a standard material with the same maps.
function skylit(THREE, item) {
  for (const part of item.parts) {
    const m = part.material;
    if (m.isMeshLambertMaterial) part.material = new THREE.MeshStandardMaterial({ name: `${m.name}-skylit`, color: m.color, map: m.map, alphaTest: m.alphaTest, side: m.side, vertexColors: m.vertexColors, roughness: 0.75 });
  }
  return item;
}

// Instanced kit items. Resolves to { objects, near, far }: what to add, and the load close by and from afar.
export async function placeFoot(ctx, wall) {
  const { THREE, site } = ctx, up = new THREE.Vector3(0, 1, 0), strip = site.BUILDING.frontWall.plantingStrip;
  const units = UNITS.map(([u, k]) => new THREE.Matrix4().compose(new THREE.Vector3(u, 0.15, -(wall + UNIT_V)), new THREE.Quaternion(), new THREE.Vector3(k, k, Math.min(k, 1.15))));
  const plant = ([u, d, h, k], i, turn) => new THREE.Matrix4().compose(
    new THREE.Vector3(u, 0.05, -(wall + d)), new THREE.Quaternion().setFromAxisAngle(up, 6.28 * hash(i + 3) + turn), new THREE.Vector3(k, h, k));
  const full = SHRUBS.map((x, i) => plant(x, i, 0));
  // The light shrub has few leaves: a second one, turned and a step aside, closes the hedge as in stills 1 and 2.
  const light = [...full, ...SHRUBS.map(([u, d, h, k], i) => plant([u - 0.45, d - 0.1, h * 0.85, k * 1.05], i, 2.1))];
  const level = async (detail) => {
    const group = new THREE.Group(), load = { tris: 0, drawCalls: 0 };
    group.name = `front-foot-${detail}`;
    for (const [make, item, name, matrices] of [[electrical, 'acunit', 'AC outdoor units', units], [planting, 'shrub', 'Front wall shrubs', detail === 'low' ? light : full]]) {
      try { group.add(placeInstances(ctx, skylit(THREE, await make(ctx, { item, detail })), matrices, { name })); }
      catch (error) { console.warn(`[facade] kit item "${item}" is not available and is left out`, error); }
    }
    group.traverse((o) => { if (o.isMesh) { load.tris += o.count * (o.geometry.index || o.geometry.attributes.position).count / 3; load.drawCalls += 1; } });
    return { group, load };
  };
  const far = await level('low');
  if (ctx.quality === 'low') return { objects: [far.group], near: far.load, far: far.load };
  const near = await level('high'), lod = new THREE.LOD(), centre = new THREE.Vector3((strip.u0 + strip.u1) / 2, 0, -wall);
  lod.name = 'front-foot';
  lod.position.copy(centre);
  for (const [g, from] of [[near.group, 0], [far.group, NEAR]]) { g.position.copy(centre).negate(); lod.addLevel(g, from); }
  return { objects: [lod], near: near.load, far: far.load };
}
