// Trees of site.TREES, the palms of the front lane, low planting along the kerbs, and the scrub and plantation outside the plot.
import * as planting from '../kit/planting.js';
import { random, distToLine } from './green-place.js';

const SLIM = /^T-(DR|E)\d/;                                             // young street trees of the driveway rows (photos 1, 5, 6, 7)
const TONES = ['#ffffff', '#e9f0dc', '#fbf3e4', '#dfe8da'];              // no two neighbours quite the same green

/** Every tree of the data. Both details share one outline, so a phone draws the light one at any distance. */
export async function bigTrees(ctx, placer, parent) {
  const { site, quality } = ctx, r = random(41), detail = quality === 'low' ? 'low' : 'high';
  const kinds = { mango: [[], []], avenue: [[], []] };                   // two differently grown crowns of each kind
  const n = { mango: 0, avenue: 0 };
  for (const t of site.TREES) {
    const slim = SLIM.test(t.id), item = slim ? 'avenue' : 'mango', i = n[item]++;
    // kit sizes: the round tree is 8.0 x 7.05 m, the young one 1.3 x 4.0 m and drawn three quarters as wide as the data's circle
    const w = slim ? 1.5 * t.r / 1.3 : 2 * t.r / 8.0, high = t.h / (slim ? 4.0 : 7.05);
    kinds[item][i % 2].push({ u: t.u, v: t.v, turn: r() * 6.283, sink: 0.05, size: [w, high, w], colour: TONES[Math.floor(r() * TONES.length)] });
  }
  for (const [item, label] of [['mango', 'Trees with round crowns'], ['avenue', 'Young trees along the driveway']]) {
    for (const [i, spots] of kinds[item].entries()) await placer.far(parent, planting, item, spots, { name: `${label} ${i + 1}`, options: { detail, seed: i + 1 } });
  }
}

/** Light ellipsoids for the shading study, one for every crown within 40 m of a module roof; never drawn. */
export function treeOccluder(ctx, parent) {
  const { THREE, site } = ctx, R = site.BUILDING, roofs = [R.main, R.ext, R.front];
  const list = site.TREES.filter((t) => roofs.some((b) => Math.hypot(Math.max(b.u0 - t.u, 0, t.u - b.u1), Math.max(b.v0 - t.v, 0, t.v - b.v1)) < 40));
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial(), list.length), m = new THREE.Matrix4();
  list.forEach((t, i) => { const rz = Math.min(t.r, 0.38 * t.h); mesh.setMatrixAt(i, m.makeScale(t.r, rz, t.r).setPosition(t.u, site.groundZ(t.u, t.v) + t.h - rz, -t.v)); });
  mesh.name = 'tree-crowns-occluder'; mesh.visible = false; mesh.castShadow = false;
  Object.assign(mesh.userData, { occluderCategory: 'vegetation', occluderCount: list.length, noPick: true });
  parent.add(mesh); return mesh;
}

/** Palms of the front lane; shrubs and grass in the kerbed strip, on the verges of the driveway and on the lawn. */
export async function smallPlanting(ctx, placer, parent) {
  const { site, quality } = ctx, C = site.COMPOUND, r = random(97), phone = quality === 'low';
  const low = (u, v, k = 1) => { const s = k * (0.75 + 0.5 * r()); return { u, v, turn: r() * 6.283, sink: 0.03, size: [s, s * (0.85 + 0.3 * r()), s] }; };
  await placer.far(parent, planting, 'palm', C.palmsB.map(([u, v]) => { const s = (3.6 + 0.9 * r()) / 3.19; return { u, v, turn: r() * 6.283, sink: 0.05, size: [s, s, s] }; }), { name: 'Palms along the front lane' });

  const shrubs = [], grass = [], { beds, plantU } = C.eastKerbStrip, { bedWest, bedEast } = C.driveway.besideFront;
  beds.forEach(([v0, v1], i) => {                                       // the kerbed beds beside the loading apron, fuller near the forecourt (photo 8)
    if (phone && i > 2) return;
    const n = phone ? 2 : i < 3 ? 4 : 2, gap = (v1 - v0) / n;
    for (let k = 0; k < n; k++) {
      const v = v0 + gap * (k + 0.3 + 0.4 * r());
      shrubs.push({ ...low(plantU + 0.5 * (r() - 0.5), v, 0.95), sink: -0.08 });
      grass.push({ ...low(plantU + 0.8 * (r() - 0.5), v + Math.min(1.2, gap * 0.4), 1.1), sink: -0.08 });
    }
  });
  for (let v = 77; v < 103; v += phone ? 6.5 : 3.2) (r() < 0.6 ? shrubs : grass).push(low(bedWest[1] - 0.75 - 0.3 * r(), v + r(), 0.8));   // west bed, under the trees (photo 6)
  for (let v = 74; v < 100; v += phone ? 9.5 : 3.4) (r() < 0.5 ? shrubs : grass).push(low(bedEast[0] + 0.5 + 0.3 * r(), v + r(), 0.7));     // east bed, beside the kerb (photo 5)
  const lawn = [[5.4, 82.6], [-6.8, 89.6], [-17.4, 85.6], [-12.2, 88.0], [4.4, 84.4], [-1.5, 91.2], [7.6, 90.2]];
  for (const [u, v] of phone ? lawn.slice(0, 3) : lawn) shrubs.push(low(u, v, 1.35));   // lawn — from the satellite image
  await placer.far(parent, planting, 'shrub', shrubs, { name: 'Shrubs' });
  if (!phone) await placer.far(parent, planting, 'grassclump', grass, { name: 'Grass clumps', shadow: false });
}

/** Sparse scrub on the open land and two patches of the plantation west of the road. */
export async function openLand(ctx, placer, parent) {
  const { site, quality } = ctx, C = site.COMPOUND, r = random(2026), phone = quality === 'low';
  const roads = [[site.ROAD, 4], [site.SIDE_ROAD, 4], [site.TRACK, 5]], neighbours = site.NEIGHBOURS.map((n) => n.polygonB), edge = [...C.polygonB, C.polygonB[0]];
  const views = site.PHOTO_VIEWS.filter((p) => p.camB[2] < 12).map((p) => [p.camB, p.targetB]);   // eye-level views stay open
  const free = (u, v) => !site.insideCompound(u, v) && distToLine(u, v, edge) > (u > 0 || v < -60 ? 25 : 12)
    && roads.every(([road, clear]) => distToLine(u, v, road.centerlineB) > road.width / 2 + clear)
    && neighbours.every((n) => distToLine(u, v, [...n, n[0]]) > 7) && Math.hypot(u - C.waterTower.at[0], v - C.waterTower.at[1]) > 9
    && views.every((w) => distToLine(u, v, w) > 13);
  const scrub = [], plantation = [];
  const add = (list, u, v, lo, hi) => { if (free(u, v)) { const s = lo + (hi - lo) * r(); list.push({ u, v, turn: r() * 6.283, sink: 0.08, size: [s, s * (0.85 + 0.25 * r()), s] }); } };
  const wanted = phone ? 11 : 34;
  for (let tries = 0; scrub.length < wanted && tries < 400; tries++) {  // small loose groups
    const u = -135 + 285 * r(), v = -150 + 330 * r(), n = 1 + Math.floor(2.6 * r());
    for (let i = 0; i < n && scrub.length < wanted; i++) add(scrub, u + 9 * (r() - 0.5) * i, v + 9 * (r() - 0.5) * i, 0.6, 1.15);
  }
  if (!phone) {
    const bushes = [];                                                  // thorn bushes, 2 to 3 m high (photo 1)
    for (let tries = 0; bushes.length < 40 && tries < 300; tries++) {
      const u = -130 + 270 * r(), v = -140 + 310 * r(), n = 2 + Math.floor(3 * r());
      for (let i = 0; i < n; i++) add(bushes, u + 8 * (r() - 0.5), v + 8 * (r() - 0.5), 1.7, 2.9);
    }
    await placer.far(parent, planting, 'shrub', bushes, { name: 'Bushes on the open land' });
  }
  const step = phone ? 9 : 6.5;
  for (const [u0, v0, nu, nv] of [[-118, -4, 4, 5], [-126, 52, 3, 4]]) for (let i = 0; i < nu; i++) for (let k = 0; k < nv; k++) if (r() < (phone ? 0.5 : 0.8)) add(plantation, u0 + step * i + 5 * r(), v0 + step * k + 0.3 * step * (i % 2) + 4 * r(), 0.65, 1.3);
  await placer.far(parent, planting, 'scrubtree', scrub, { name: 'Scrub on the open land' });
  await placer.far(parent, planting, 'plantationtree', plantation, { name: 'Plantation west of the road' });
}
