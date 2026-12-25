// The two tall things: the boiler stack beside the south extension and the overhead water tank north of the road.
import { build } from '../kit/electrical.js';
import { Geo, rng, shade, paint } from '../kit/electrical-util.js';
import { at, makeMesh, merged } from './yard-mesh.js';

const CREAM = 0xe6d3ab, SLAB = 0xe3cda2, SOOT = 0x5c564c;

/** Pale concrete tank on a braced frame of eight columns (stills 01 a and b). Heights above its own ground. */
function waterTower(site, low) {
  const { at: [u, v], h, r } = site.COMPOUND.waterTower, g = new Geo(), sides = low ? 20 : 36, n = 8;
  const y0 = site.groundZ(u, v), floor = h - 5.1, rim = h - 0.35, axis = [0, 1, 0], ring = r - 0.28;
  const column = (i, y) => { const a = (i + 0.5) / n * Math.PI * 2; return at(u + ring * Math.cos(a), v + ring * Math.sin(a), y0 + y); };
  g.lathe(at(u, v, y0 + floor), axis, [[0, 0], [r, 0]], sides, shade(CREAM, 0.62));
  const wall = low ? 1 : 4;
  g.lathe(at(u, v, y0 + floor), axis, Array.from({ length: wall + 1 }, (_, i) => [r, (rim - floor) * i / wall]), sides, CREAM);
  g.lathe(at(u, v, y0 + rim), axis, [[r, 0], [r + 0.09, 0], [r + 0.09, 0.15], [r - 0.12, 0.15], [0, 0.33]], sides, SLAB, { hexes: [shade(SLAB, 0.7), SLAB, SLAB, SLAB] });
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * Math.PI * 2, foot = site.groundZ(u + ring * Math.cos(a), v + ring * Math.sin(a)) - y0, p = column(i, 0);
    g.box(p[0], y0 + (floor + foot - 0.4) / 2, p[2], 0.36, floor - foot + 0.4, 0.36, CREAM, { ry: a, skip: 'yY' });
    for (const y of [floor * 0.33, floor * 0.66, floor - 0.18]) g.steel(column(i, y), column(i + 1, y), 'flat', 0, 0.24, 0.34, shade(CREAM, 0.96), { caps: false });
  }
  // Man-hole, overflow stubs, delivery pipe and ladder.
  g.box(u + 0.3, y0 + h + 0.03, -v - 0.2, 0.8, 0.16, 0.8, SOOT, { ry: 0.4, skip: 'y' });
  for (const a of [2.1, 4.2]) g.box(...at(u + (r - 0.35) * Math.cos(a), v + (r - 0.35) * Math.sin(a), y0 + h - 0.08), 0.36, 0.26, 0.36, 0x9b8f7b, { skip: 'y' });
  g.tube(at(u, v, y0 - 0.2), at(u, v, y0 + floor), 0.11, low ? 5 : 8, 0x8d9395);
  const a = Math.PI * 0.75, side = (d, w, y) => at(u + d * Math.cos(a) - w * Math.sin(a), v + d * Math.sin(a) + w * Math.cos(a), y0 + y);
  for (const w of [-0.22, 0.22]) g.tube(side(r + 0.24, w, -0.1), side(r + 0.24, w, h + 0.9), 0.028, 4, 0xc9c6bb);
  if (!low) for (let y = 0.3; y < h; y += 0.32) g.tube(side(r + 0.24, -0.22, y), side(r + 0.24, 0.22, y), 0.014, 3, 0xb5b2a8);
  // Weathering: runs below the slab, damp at the floor of the tank and at the feet.
  const random = rng(31), runs = Array.from({ length: 24 }, () => random());
  return g.tone((x, y, z, nx, ny) => {
    const k = y - y0, run = runs[Math.floor((Math.atan2(-z - v, x - u) / Math.PI + 1) * 12) % 24];
    if (ny > 0.8) return 0.97;
    return k > floor - 0.1 ? 0.9 + 0.1 * run : 0.86 + 0.12 * Math.min(1, k / 3);
  });
}

export async function buildLandmarks(ctx) {
  const { THREE, site } = ctx, low = ctx.quality === 'low', detail = low ? 'low' : 'high', c = site.COMPOUND.chimney, foot = site.groundZ(...c.at);
  const stack = (await build(ctx, { item: 'stack', detail, height: c.h, diameter: c.d, ladderSide: 'north' })).parts[0].geometry;
  stack.translate(...at(...c.at, foot));
  const mesh = makeMesh(ctx, 'stack-and-water-tower', merged([stack, waterTower(site, low).build(THREE)]), paint(ctx, detail), { label: 'Boiler stack and water tower' });
  // Light stand-ins for the shading study.
  const proxy = (name, radius, h, [u, v], y) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, h, 12), new THREE.MeshBasicMaterial());
    m.name = name; m.visible = false; m.userData.occluderCategory = 'surroundings'; m.position.set(...at(u, v, y + h / 2));
    ctx.registerOccluder(m);
    return m;
  };
  const w = site.COMPOUND.waterTower;
  return { mesh, occluders: [proxy('stack-occluder', c.d / 2, c.h, c.at, foot), proxy('water-tower-occluder', w.r, 5.1, w.at, site.groundZ(...w.at) + w.h - 5.1)] };
}
