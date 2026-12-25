// ============================================================================
//  WEST — the service side of the main shed, built in the BUILDING frame: the curved canopy along the west wall with its rain-water
//  pipes (west-canopy.js), louvres, window strips and the rendered room at the north end (west-wall.js), the two lean-tos outside the
//  canopy (west-leanto.js) and, after the first picture, stacked cartons from the kit.
//  The plain wall, the eave gutter and its outlets are the shell's; the brown edge at the north-west corner is the front elevation's.
// ============================================================================
import { build as surface } from '../kit/surfaces.js';
import { placeInstances } from '../kit/place.js';
import { WestWriter, kitSurface, linear } from './west-geometry.js';
import { writeCanopy } from './west-canopy.js';
import { writeLeanTos } from './west-leanto.js';
import { LOUVRE, louvreTexture, writeWall } from './west-wall.js';

function plan(ctx) {
  const { THREE, site } = ctx, b = site.BUILDING, m = b.main, c = b.westCanopy, fw = b.frontWall, wall = m.u0, lines = b.bayLines;
  const corner = fw.v + fw.thickness - fw.returnDepth, vHead = corner - 0.32;    // where the wall turns into the front wall; the last gutter outlet of the shell
  // The canopy ends just south of that outlet: its pipe runs down in front of the canopy end — from picture 08.
  const depth = wall - c.u0, canopy = { v0: c.v0, v1: vHead - 0.13, depth, bend: 0.32, lip: c.zOuter, colour: c.color, box: c.box, top: (d) => c.zWall - 0.14 * d / depth };
  const leanTos = b.westLeanTos.map((l, i) => {
    const d0 = depth - 0.35, d1 = wall - l.u0, top = (d) => l.z + 0.1 - 0.16 * (d - d0) / (d1 - d0);        // slight fall outwards — assumed
    // Front sheets [from, to, colour]: the southern ones from picture 08, the northern ones assumed; the length of station ST-3 stays open.
    const closed = i ? [[l.v0, -50, '#e6e4dc'], [-44.5, -43.4, '#e6e4dc'], [-43.4, -42.4, '#c8b493']] : [[-7.5, 0, l.color], [7.5, 13.4, l.color], [30, 37.5, l.color], [41.5, l.v1, l.color]];
    return { v0: l.v0, v1: l.v1, d0, d1, top, closed, colour: l.color, mixed: i === 1, posts: [l.v0 + 0.1, ...lines.filter((v) => v > l.v0 + 1 && v < l.v1 - 0.6), l.v1 - 0.1] };
  });
  return {
    THREE, canopy, leanTos, lines, vHead, v0: m.v0, eaveZ: b.eaveZ, wall: b.westWall, fine: ctx.quality !== 'low',
    trim: linear(THREE, m.trim), steel: linear(THREE, '#a39e92', 0.4), bays: lines.slice(1).map((v, i) => [lines[i], v]),
    replaced: 11.25,                                                          // middle of the bay whose strip was replaced by pale sheet — from picture 08, two bays south of the raised box; `replacedBay` does not say from which end it counts
    louvres: [[m.v0 + 0.1, -37.1], [-15.3, corner - 0.05]],                     // three bays have none — from picture 08
    // Shift of each rain-water pipe between the wall and the canopy edge, by bay line — from picture 08, 45 and -60 assumed.
    pipes: { 60: -2.3, 45: -2.6, 15: 2.4, 7.5: -0.4, 0: -3, '-7.5': -3.2, '-15': 3, '-37.5': -0.3, '-45': -2.7, '-52.5': -2.8 },
    room: { v0: leanTos[0].v1, v1: canopy.v1 - 0.05, depth: 2, windows: { at: [47.2, 48.4, 49.9, 51.5, 53.4, 55, 56], w: 0.53, z: [2.84, 3.38] }, door: [57.4, 58.6] },   // from picture 08, the three southern openings assumed
    stores: { pallets: [[4.6, 9.4, 6], [5.75, 9.5, 2], [4.7, 33, 4], [5, -57.5, 4]], drums: [[5.9, 35.4, '#33536d'], [5.3, 35.9, '#33536d'], [5.85, 36.3, '#6e3a2e'], [5.6, -53.2, '#46563f'], [5.05, -52.8, '#33536d']] },
    cartons: [[4.7, -3.2, 0.05], [4.75, -4.9, -0.04], [5.9, -4.1, 0.1], [4.7, 43.4, 0], [4.8, -46.6, 1.6]],                                                                  // assumed
  };
}

export async function buildWest(ctx, frame) {
  const { THREE, site } = ctx, wallU = site.BUILDING.main.u0, set = plan(ctx), group = new THREE.Group();
  group.name = 'main-shed-west';
  group.userData = { kind: 'building', occluderCategory: 'buildings' };
  frame.add(group);

  // Everything lies within centimetres of the shell's wall; the depth offsets keep the layers apart from far away.
  const lift = (units) => ({ polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -units });
  const [sheet, plaster] = await Promise.all(['ribsheetwall', 'whiterender'].map((item) => surface(ctx, { item, detail: 'high' })));
  set.sheet = kitSurface(THREE, sheet, lift(6));
  set.plaster = kitSurface(THREE, plaster, lift(5));
  const parts = [
    { key: 'sheet', label: 'West canopy and lean-to sheets', material: set.sheet.material },
    { key: 'render', label: 'West room and floor', material: set.plaster.material },
    { key: 'trims', label: 'West side: louvres, steelwork and rain-water pipes', material: new THREE.MeshStandardMaterial({ vertexColors: true, map: louvreTexture(ctx), roughness: 0.6, metalness: 0.05, ...lift(8) }) },
  ];
  const w = Object.fromEntries(parts.map(({ key }) => [key, new WestWriter(THREE, wallU, key === 'trims' ? LOUVRE.plainUV : undefined)]));
  writeCanopy(w, set);
  writeWall(w, set);
  writeLeanTos(w, set);

  const stats = { tris: 0, drawCalls: 0 };
  for (const { key, label, material } of parts) {
    const mesh = new THREE.Mesh(w[key].geometry(), material);
    mesh.name = material.name = `main-shed-west-${key}`;
    mesh.userData = { kind: 'building', label };
    mesh.castShadow = mesh.receiveShadow = true;
    stats.tris += w[key].tris; stats.drawCalls++;
    group.add(mesh);
  }

  const c = set.canopy, solids = [[0, c.depth, c.v0, c.v1, c.lip, c.top(0)], [0, c.box.w, c.box.v0, c.box.v1, c.top(0), c.top(0) + c.box.h], ...set.leanTos.map((l) => [l.d0, l.d1, l.v0, l.v1, l.top(l.d1) - 0.1, l.top(l.d0)])];
  const hidden = new THREE.MeshBasicMaterial(), occluders = solids.map(([d0, d1, v0, v1, z0, z1]) => {
    const block = new THREE.Mesh(new THREE.BoxGeometry(d1 - d0, z1 - z0, v1 - v0), hidden);
    block.position.set(wallU - (d0 + d1) / 2, (z0 + z1) / 2, -(v0 + v1) / 2);
    block.name = 'west-occluder'; block.visible = false; block.userData.occluderCategory = 'buildings';
    group.add(block);
    ctx.registerOccluder(block);
    return block;
  });

  // Stacked cartons on pallets, after the first picture.
  const finish = async () => {
    try {
      const kit = await (await import('../kit/hall.js')).build(ctx, { item: 'palletcartons', detail: 'low' }), up = new THREE.Vector3(0, 1, 0);
      const places = set.cartons.map(([d, v, turn]) => new THREE.Matrix4().makeRotationAxis(up, turn).setPosition(wallU - d, 0.035, -v)), placed = placeInstances(ctx, kit, places, { name: 'west-cartons' });
      // The kit's light material has no reflected skylight and turns black in the shade of the roofs.
      placed.traverse((mesh) => { if (mesh.isMesh) mesh.material = new THREE.MeshStandardMaterial({ name: 'west-cartons', vertexColors: true, map: mesh.material.map, color: mesh.material.color, roughness: 0.8 }); });
      group.add(placed);
      stats.tris += kit.tris * places.length; stats.drawCalls += kit.parts.length;
      ctx.invalidate?.();
    } catch (error) { console.warn('[west] kit item "palletcartons" is not available and was left out', error); }
  };
  return { group, occluders, stats, finish };
}
