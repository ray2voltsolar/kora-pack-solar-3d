// ============================================================================
//  EAST — the loading side of the main shed, built in the BUILDING frame (positions: east-plan.js): the canopy along the whole east wall (east-canopy.js),
//  the walkway below it with its railing, doors, windows, pipes and the two rooms built out to the canopy edge (east-fittings.js),
//  and, after the first picture, the kit items that stand there: outdoor units, goods on pallets, the planter at the north-east corner.
//  The plain wall, the eave gutter and its outlets are the shell's; the paving is the environment's.
// ============================================================================
import { build as surface } from '../kit/surfaces.js';
import { placeInstances } from '../kit/place.js';
import { Writer, adopt, tintTo } from './shell-mesh.js';
import { eastPlan } from './east-plan.js';
import { writeCanopy } from './east-canopy.js';
import { writeFittings } from './east-fittings.js';

const CEMENT = '#b3a68d';    // smooth cement floor, a little warmer than in the stills because only skylight reaches it

// Smooth cement floor in 3.75 m panels, a dark strip along the wall foot, short ramps where the railing is open.
function writeFloor(w, set) {
  const { plaster, floor, edge, rooms, shutters, canopy: c } = set, wall = c.u0, out = edge - 0.06, v1 = c.v1 - 0.35;
  const cement = plaster.tint(CEMENT), uv = (p) => [p[1] / plaster.tile, p[0] / plaster.tile], panels = 32, len = (v1 - c.v0) / panels;
  const cols = [[wall, 0.55], [wall + 0.16, 0.8], [wall + 0.7, 1], [edge - 0.6, 1], [edge - 0.1, 0.78], [out, 0.78]];        // dirt and shade gather along the wall and the kerb
  const worn = (u) => { const j = cols.findIndex(([x]) => x > u), [[u0, a], [u1, b]] = cols.slice(j - 1, j + 1); return a + (b - a) * (u - u0) / (u1 - u0); };
  for (let i = 0; i < panels; i++) {
    const a = c.v0 + i * len, b = a + len - 0.012, mid = (a + b) / 2, k = (0.94 + 0.08 * ((i * 5) % 7) / 6) * (rooms.some((r) => mid > r.v0 && mid < r.v1) ? 0.5 : 1);
    for (let j = 1; j < cols.length; j++) {
      const [[u0, x0], [u1, x1]] = [cols[j - 1], cols[j]];
      w.render.face([[u0, a, floor], [u1, a, floor], [u1, b, floor], [u0, b, floor]], [0, 0, 1], { uv, colour: (p) => cement.map((t) => t * k * (p[0] === u1 ? x1 : x0)) });
    }
    w.render.face([[wall, b, floor - 0.001], [out, b, floor - 0.001], [out, a + len, floor - 0.001], [wall, a + len, floor - 0.001]], [0, 0, 1], { uv, colour: cement.map((t) => t * 0.3) });
  }
  // Soft dark ground under the things that stand on the slab: they are out of the sun and would seem to float.
  const standing = [...set.units.map((v) => [wall + 0.38, v, 0.18, 0.44]), ...set.pallets.map(([u, v, turn]) => (turn > 1 ? [u, v, 0.5, 0.6] : [u, v, 0.6, 0.5]))];
  for (const [u, v, du, dv] of standing) {
    const ring = (g) => [[u - du - g, v - dv - g], [u + du + g, v - dv - g], [u + du + g, v + dv + g], [u - du - g, v + dv + g]].map(([x, y]) => [Math.min(Math.max(x, wall + 0.03), out - 0.01), y, floor + 0.006, g]);
    const inner = ring(-0.02), outer = ring(0.15), colour = (p) => cement.map((t) => t * (p[3] > 0 ? 0.97 * worn(p[0]) : 0.34));
    w.render.face(inner, [0, 0, 1], { uv, colour });
    for (let i = 0; i < 4; i++) w.render.face([inner[i], inner[(i + 1) % 4], outer[(i + 1) % 4], outer[i]], [0, 0, 1], { uv, colour });
  }
  const face = (points, dir, k) => w.render.face(points, dir, { uv: (p) => [(p[0] + p[1]) / plaster.tile, p[2] / plaster.tile], colour: cement.map((t) => t * k) });
  face([[wall, v1, 0], [out, v1, 0], [out, v1, floor], [wall, v1, floor]], [0, 1, 0], 0.8);
  for (const [a, b] of [[rooms[1].v1, rooms[0].v0], [shutters[1].v - shutters[1].w / 2 - 0.9, shutters[1].v + shutters[1].w / 2 + 0.9]]) {
    w.render.face([[out, a, floor], [out, b, floor], [out + 1.3, b, 0.012], [out + 1.3, a, 0.012]], [0, 0, 1], { uv, colour: cement.map((t) => t * 0.9) });
    // worn yellow warning line behind the edge of the slab — assumed
    w.render.face([[out - 0.28, a + 0.05, floor + 0.006], [out - 0.16, a + 0.05, floor + 0.006], [out - 0.16, b - 0.05, floor + 0.006], [out - 0.28, b - 0.05, floor + 0.006]], [0, 0, 1], { uv, colour: plaster.tint('#c9a645') });
  }
  // Kerbed planter outside the canopy at the north-east corner — from photos 8, 12.
  const p = set.planter, t = 0.14, kerb = { uv: (q) => [(q[0] + q[1]) / plaster.tile, q[2] / plaster.tile], colour: plaster.tint('#f1efe8') };
  for (const [u0, a, u1, b] of [[p.u0, p.v0, p.u0 + t, p.v1], [p.u1 - t, p.v0, p.u1, p.v1], [p.u0 + t, p.v0, p.u1 - t, p.v0 + t], [p.u0 + t, p.v1 - t, p.u1 - t, p.v1]]) w.render.box([u0, a, 0], [u1, b, 0.3], kerb, 'z');
  w.render.face([[p.u0 + t, p.v0 + t, 0.2], [p.u1 - t, p.v0 + t, 0.2], [p.u1 - t, p.v1 - t, 0.2], [p.u0 + t, p.v1 - t, 0.2]], [0, 0, 1], { uv: kerb.uv, colour: plaster.tint('#6a4a35') });
}

async function furnish(ctx, group, set, stats) {
  const { THREE } = ctx, fine = set.fine, detail = fine ? 'high' : 'low', wall = set.canopy.u0, { floor, planter: p } = set;
  const at = (u, v, z, turn = 0, k = 1) => new THREE.Matrix4().compose(new THREE.Vector3(u, z, -v), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn), new THREE.Vector3(k, k, k));
  const east = -Math.PI / 2, mid = (p.u0 + p.u1) / 2;
  const items = [
    ['electrical', 'acunit', set.units.map((v) => at(wall + 0.38, v, floor, east))],
    ['planting', 'avenue', [at(mid + 0.3, p.v0 + 1.5, 0.2, 0.4), at(mid - 0.25, p.v0 + 2.9, 0.2, 2.6, 0.92)]],
    ['hall', 'palletcartons', set.pallets.map(([u, v, turn]) => at(u, v, floor, turn))],
  ];
  if (fine) items.push(
    ['planting', 'pottedplant', [at(wall + 0.5, set.canopy.v1 - 0.75, floor, 0.5, 0.8), at(wall + 0.45, set.clear[1] + 2.05, floor, 2, 0.7), at(set.edge - 0.45, set.rails[0][1] - 0.7, floor, 1, 0.75)]],
    // The shrubs stand south of the earth pit in this planter, so that its sign stays readable.
    ['planting', 'shrub', [at(mid + 0.5, p.v0 + 2.3, 0.2, 0, 0.7), at(mid - 0.35, p.v0 + 0.7, 0.2, 2, 0.6)]]);
  for (const [file, item, places] of items) {
    try {
      const kit = await (await import(`../kit/${file}.js`)).build(ctx, { item, detail });
      const placed = placeInstances(ctx, kit, places, { name: `east-${item}` });
      // The light kit items for phones have no reflected skylight and turn black in the shade of the canopy; here they get a material that has it.
      if (!fine && file !== 'planting') placed.traverse((mesh) => {
        if (mesh.isMesh) mesh.material = new THREE.MeshStandardMaterial({ name: `east-${item}`, vertexColors: true, map: mesh.material.map, color: mesh.material.color, roughness: 0.8 });
      });
      group.add(placed);
      stats.tris += kit.tris * places.length; stats.drawCalls += kit.parts.length;
    } catch (error) { console.warn(`[east] kit item "${item}" is not available and was left out`, error); }
    await ctx.breathe?.();
  }
  ctx.invalidate?.();
}

export async function buildEast(ctx, frame) {
  const { THREE } = ctx, set = { ...eastPlan(ctx.site), fine: ctx.quality !== 'low' }, c = set.canopy;
  const group = new THREE.Group();
  group.name = 'main-shed-east';
  group.userData = { kind: 'building', occluderCategory: 'buildings' };
  frame.add(group);

  const finish = async (item) => {
    const kit = await surface(ctx, { item, detail: 'high' });
    return { material: adopt(kit.material, { vertexColors: true }), tile: kit.tileMetres, tint: (css) => tintTo(THREE, kit.material.map, css) };
  };
  [set.sheet, set.plaster] = await Promise.all([finish('ribsheetwall'), finish('whiterender')]);
  const w = { sheet: new Writer(THREE), render: new Writer(THREE), trims: new Writer(THREE) };
  w.glass = set.fine ? new Writer(THREE) : w.trims;                          // on phones the panes share the paint material: one draw call less
  writeCanopy(ctx, w, set);
  writeFloor(w, set);
  writeFittings(ctx, w, set);

  // Everything here lies within centimetres of the shell's wall; the depth offsets keep the layers apart when they are seen from far away.
  // The plaster also has to stay in front of the shell's drip flashing, which is offset by its slope.
  const lift = (units, slope = 0) => ({ polygonOffset: true, polygonOffsetFactor: -slope, polygonOffsetUnits: -units });
  const paint = (props) => new THREE.MeshStandardMaterial({ vertexColors: true, ...lift(6), ...props });
  const materials = { sheet: Object.assign(set.sheet.material, lift(8)), render: Object.assign(set.plaster.material, lift(5, 1)),
    trims: paint({ roughness: 0.55, metalness: 0.08 }), glass: paint({ roughness: 0.22, envMapIntensity: 0.6 }) };
  const labels = { sheet: 'Loading canopy', render: 'Loading walkway', trims: 'Loading side: steelwork, doors and windows', glass: 'East windows' };
  const stats = { tris: 0, drawCalls: 0 };
  for (const key of ['sheet', 'render', 'trims', ...(set.fine ? ['glass'] : [])]) {
    const mesh = new THREE.Mesh(w[key].geometry(), materials[key]);
    mesh.name = mesh.material.name = `main-shed-east-${key}`;
    mesh.userData = { kind: 'building', label: labels[key] };
    mesh.castShadow = key !== 'glass'; mesh.receiveShadow = true;
    stats.tris += w[key].tris; stats.drawCalls++;
    group.add(mesh);
  }

  const block = new THREE.Mesh(new THREE.BoxGeometry(c.u1 - c.u0, c.top(c.u0) - c.lip, c.v1 - c.v0), new THREE.MeshBasicMaterial());
  block.position.set((c.u0 + c.u1) / 2, (c.top(c.u0) + c.lip) / 2, -(c.v0 + c.v1) / 2);
  block.name = 'east-canopy-occluder'; block.visible = false; block.userData.occluderCategory = 'buildings';
  group.add(block);
  ctx.registerOccluder(block);
  return { group, occluders: [block], stats, finish: () => furnish(ctx, group, set, stats) };
}
