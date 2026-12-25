// ============================================================================
//  BOUNDARY — wall round the plot, main gate and west gate, security room, the two north sheds, round tank, lattice mast and
//  motorcycle shelter. Positions: site.COMPOUND (BUILDING frame); levels: site.wallTopZ, wallFootZ, yardZ, outsideZ, groundZ.
//  Everything that stands still is merged into one mesh per material (boundary-surfaces.js), the security room included; only
//  the main gate leaf (it slides in the walkthrough), the small gate with its track (its own steel finish) and the room's glass
//  are meshes of their own.
// ============================================================================
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { build as gateKit } from '../kit/gate.js';
import { lin } from '../kit/gate-util.js';
import { PAINT, Pen, boundaryMaterials, lerp, mix, shade, tint } from './boundary-surfaces.js';
import { buildWalls, buildWallDetails } from './boundary-walls.js';
import { mast, roomRoof, roundTank, shedA, shedB, shedBOpenings, shelter } from './boundary-sheds.js';

const WHITE = PAINT, SOIL = tint('render', 0x9a7858), RAIL = lin(0x565b5b);
const KIT_PLASTER = lin(0xf5f3ee), LIP = lin(0x4b5052);
const PIER = 0.22;                       // half width of the east pier of the main gate

/** Adds a placed BufferGeometry to a pen: its colours times paint(y), its uv times k. */
function append(pen, geometry, paint = () => [1, 1, 1], k = 1) {
  const g = pen.g, base = g.p.length / 3, { position: p, normal: n, uv, color: c } = geometry.attributes;
  for (let i = 0; i < p.count; i++) {
    const [r, gr, bl] = paint(p.getY(i));
    g.vert([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], [uv.getX(i) * k, uv.getY(i) * k], [c.getX(i) * r, c.getY(i) * gr, c.getZ(i) * bl]);
  }
  for (const i of geometry.index.array) g.i.push(base + i);
}

/** Main gate, shown closed (still 4); the small gate joins it to the security room. The leaf is returned on its own, so that the walkthrough can slide it open; its track and guide post stay with the small gate. */
async function mainGate(ctx, pens, detail) {
  const { site, THREE } = ctx, C = site.COMPOUND, G = C.gate, [W, E] = [G.westB, G.eastB], [, ne, rear] = C.securityRoom.polygonB, R = [lerp(rear[0], ne[0], 0.18), lerp(rear[1], ne[1], 0.18)];   // the small gate meets the room 0.7 m from its rear corner and faces the road: from photo 4
  const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, l]; };
  const [x, y, L] = unit(W, E), [p, q, S] = unit(R, W), at = (m, o) => [W[0] + x * m + y * o, W[1] + y * m - x * o];   // m = along the gate from its west post, o = into the yard
  const from = 0.1, to = L - PIER, width = to - from, set = 0.37;   // set back into the yard far enough to slide past the east pier
  const [leaf, wicket] = await Promise.all([gateKit(ctx, { item: 'slidinggate', detail, width, height: G.height, color: G.colour, split: true }), gateKit(ctx, { item: 'wicketgate', detail, width: S - 0.1, height: G.height, color: G.colour })]);
  const place = (item, [u, v], turn) => { const M = new THREE.Matrix4().makeRotationY(turn).setPosition(u, site.yardZ(u, v), -v); return item.parts.map((k) => ({ ...k, geometry: k.geometry.clone().applyMatrix4(M) })); };
  const run = 2 * width, slid = place(leaf, at((from + to) / 2, set), Math.atan2(y, x)), moving = slid.filter((k) => !k.name.endsWith('-fixed'));   // guide post at the east end, where the leaf runs to
  const parts = [...place(wicket, [(R[0] + W[0]) / 2, (R[1] + W[1]) / 2], Math.atan2(q, p)), ...slid.filter((k) => k.name.endsWith('-fixed'))];
  // Ground rail under the leaf and past the east pier, where the leaf runs when open; east pier.
  const c = at(from + run / 2, set), z = site.yardZ(...c);
  pens.steel.post(c[0] - y * 0.05, c[1] + x * 0.05, [x, y], run / 2, 0.018, z, z + 0.032, RAIL);
  const g = site.groundZ(...E);
  pens.render.post(E[0], E[1], [x, y], PIER, PIER, g - 0.3, g + 0.35, mix(WHITE, SOIL, 0.12), { foot: SOIL }); pens.render.post(E[0], E[1], [x, y], PIER, PIER, g + 0.35, g + 2.72, WHITE); pens.render.post(E[0], E[1], [x, y], PIER + 0.05, PIER + 0.05, g + 2.72, g + 2.8, shade(WHITE, 0.95), { bottom: true });
  return { parts, leaf: moving, openOffset: [x * width, 0, -y * width] };   // open = slid east, behind the road-side wall
}

/** West gate: two closed leaves of weathered blue-grey bars between piers. */
function westGate(site, pens) {
  const G = site.COMPOUND.gateWest, u = G.atB[0], z = site.groundZ(u, G.atB[1]), paint = lin(parseInt(G.color.slice(1), 16)), rust = lin(0x8d5a3c), up = [0, -1];   // seen from the road: north is on the left
  for (const v of [G.v0 - 0.12, G.v1 + 0.12]) { pens.render.post(u, v, up, 0.2, 0.2, site.wallFootZ(u, v) - 0.3, z + G.height + 0.35, tint('render', 0xa9a596), { foot: tint('render', 0x8a7862) }); }
  const mid = G.atB[1], w = G.width / 2 - 0.12, y0 = z + 0.08, y1 = z + G.height;
  for (const s of [-1, 1]) {
    const v0 = mid + s * 0.03, v1 = mid + s * (0.03 + w), n = 17;
    for (const v of [v0, v1]) pens.steel.post(u, v + s * (v === v0 ? 0.03 : -0.03), up, 0.03, 0.03, y0, y1, paint);
    for (const [y, h] of [[y1 - 0.05, 0.1], [z + G.height * 0.5, 0.06], [y0 + 0.05, 0.08]]) for (let k = 0; k < 5; k++) {   // rails in five lengths, so that rust can break through here and there
      const c = mix(paint, rust, [0.05, 0.5, 0.1, 0.02, 0.35][(k * 2 + (y > z + 1 ? 1 : 3)) % 5]); pens.steel.bar([u, lerp(v0, v1, k / 5), y], [u, lerp(v0, v1, (k + 1) / 5), y], 0.05, h, c); }
    for (let i = 1; i < n; i++) pens.steel.post(u + 0.005, lerp(v0, v1, i / n), up, 0.018, 0.006, y0 + 0.06, y1 - 0.06, mix(paint, i % 6 === 2 ? rust : lin(0xa9b3b8), i % 6 === 2 ? 0.55 : 0.25 * (i % 3) / 2), { top: false });
  }
}

/** Kit parts that share a material become one mesh. */
function mergeParts(ctx, parts, name) {
  const by = new Map(); for (const p of parts) { const key = p.material; if (!by.has(key)) by.set(key, []); by.get(key).push(p); }
  return [...by].map(([material, list], i) => { const m = new ctx.THREE.Mesh(mergeGeometries(list.map((p) => p.geometry)), material); m.name = `boundary/${name}-${i}`; m.castShadow = m.receiveShadow = true; return m; });
}

export async function buildBoundary(ctx) {
  const { site, THREE } = ctx, high = ctx.quality !== 'low', detail = high ? 'high' : 'low', C = site.COMPOUND;
  const group = new THREE.Group(); group.name = 'boundary';
  const frame = site.buildingFrame(THREE); group.add(frame);
  const materials = await boundaryMaterials(ctx), stats = { tris: 0, drawCalls: 0 }, occluders = [];
  const pens = Object.fromEntries(Object.keys(materials).map((k) => [k, new Pen(k)]));
  const add = (mesh) => { frame.add(mesh); stats.tris += mesh.geometry.index.count / 3; stats.drawCalls++; return mesh; };

  const walls = buildWalls(site, pens, high);
  const S = C.securityRoom, [nw, ne, se] = S.polygonB, zRoom = site.outsideZ(...ne, 0);   // floor of the security room = the paving at the gate
  const gate = await mainGate(ctx, pens, detail); westGate(site, pens);
  shedA(site, pens); shedB(site, pens, { zEnd: zRoom + S.h, bandH: S.h - S.fasciaZ0 });
  roomRoof(S.polygonB, zRoom + S.h - 0.2, pens.sheet);
  const e = [ne[0] - nw[0], ne[1] - nw[1]], l = Math.hypot(...e), w = Math.hypot(se[0] - ne[0], se[1] - ne[1]), mid = [(nw[0] + se[0]) / 2, (nw[1] + se[1]) / 2], d = [e[0] / l, e[1] / l];
  const room = await gateKit(ctx, { item: 'securityroom', detail, w, l, height: S.h, fasciaBottom: S.fasciaZ0, join: 'rear' });
  const M = new THREE.Matrix4().makeRotationY(Math.atan2(e[1], e[0]) - Math.PI / 2).setPosition(mid[0], zRoom, -mid[1]);
  pens.render.post(mid[0], mid[1], d, l / 2 - 0.005, w / 2 - 0.005, zRoom - 0.9, zRoom + 0.02, SOIL, { top: false });   // footing down to the lower yard

  // The room's plaster goes into the boundary's plaster (the same paint and weathering as the walls), its sheet band into the steel.
  const coat = PAINT.map((c, i) => c / KIT_PLASTER[i]), dirt = SOIL.map((c, i) => c / PAINT[i]), glass = [];
  const foot = (y) => { const t = Math.max(0, 1 - (y - zRoom) / 0.7); return coat.map((c, i) => c * (1 + (dirt[i] * 0.6 - 1) * 0.75 * t)); };   // darker foot: from photo 4
  for (const p of room.parts) {
    const g = p.geometry.clone().applyMatrix4(M);
    if (p.name === 'render') append(pens.render, g, foot, 2 / 2.4);   // kit uv is metres / 2, the boundary's metres / 2.4
    else if (p.name === 'sheet' || !high) append(pens.steel, g);
    else glass.push({ ...p, geometry: g });
  }
  // Thin canopy edge at the corner of the gate face, over the yard side: from photo 4.
  const out = [d[1], -d[0]], at = (m, o, z) => [se[0] + d[0] * m + out[0] * o, se[1] + d[1] * m + out[1] * o, z], zc = zRoom + S.fasciaZ0 + 0.95;
  for (const k of [0, -0.035]) pens.steel.quad(at(-0.9, 0, zc + 0.14 + k), at(0.12, 0, zc + 0.14 + k), at(0.12, 0.62, zc + k), at(-0.9, 0.62, zc + k), LIP);
  pens.steel.strip(at(0.12, 0.62, 0), at(-0.9, 0.62, 0), [[zc - 0.04, zc - 0.04, LIP], [zc + 0.015, zc + 0.015, LIP]]);
  pens.steel.quad(at(0.12, 0, zc + 0.1), at(0.12, 0.62, zc - 0.04), at(0.12, 0.62, zc + 0.01), at(0.12, 0, zc + 0.15), LIP);

  // Leaf, then the small gate with the track and guide post: the kit's own steel nearby, one colour with the boundary far away.
  const leafParts = high ? gate.leaf : gate.leaf.map((p) => ({ ...p, material: materials.steel }));
  mergeParts(ctx, leafParts, 'gate-leaf').forEach((m, i) => { m.name = i ? `boundary/gate-leaf-${i}` : 'boundary/gate-leaf'; m.userData.openOffset = gate.openOffset; add(m); });
  if (high) { for (const m of mergeParts(ctx, gate.parts, 'small-gate')) add(m); for (const m of mergeParts(ctx, glass, 'room-glass')) add(m); }
  else for (const p of gate.parts) append(pens.steel, p.geometry);

  await ctx.breathe();
  buildWallDetails(walls, pens, high);
  shelter(site, pens); roundTank(site, pens); mast(site, pens.steel); shedBOpenings(site, pens.steel);
  for (const k of Object.keys(pens)) if (pens[k].tris) { const m = add(pens[k].mesh(ctx, materials[k], k)); if (k === 'sheet' || k === 'steel') { occluders.push(m); ctx.registerOccluder(m); } }
  return { group, occluders, stats };
}
