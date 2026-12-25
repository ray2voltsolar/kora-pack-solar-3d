// Outdoor switchyard in the north-west corner: two-bay gantry with its equipment, the transformer and the end of the incoming line.
import { build } from '../kit/electrical.js';
import { build as surface } from '../kit/surfaces.js';
import { Geo, TONE, shade, paint } from '../kit/electrical-util.js';
import { at, makeMesh, merged, wire } from './yard-mesh.js';

const DECK_RAISE = 0.5;                                   // equipment level about 3.6 m below the top (picture 07)
const clamp01 = (t) => Math.min(1, Math.max(0, t));

/** The gantry as the site data gives it; toUV: gantry frame (x along the bays, z away from the road) -> BUILDING u, v. */
function gantryPlan(site) {
  const { center, length, width, angleDeg, bays, topZ } = site.COMPOUND.switchyard.gantry, turn = angleDeg * Math.PI / 180, c = Math.cos(turn), s = Math.sin(turn);
  return { center, width, bays, topZ, turn, bay: length / bays, end: -length / 2, toUV: (x, z) => [center[0] + x * c + z * s, center[1] + x * s - z * c] };
}

export async function switchyardGeometry(ctx, detail, linePole) {
  const { THREE, site } = ctx, low = detail === 'low', { center, width, bays, topZ, turn, bay, end: endX, toUV } = gantryPlan(site);
  const base = site.groundZ(...center), H = topZ - base, deck = H * 3.8 / 7;
  const kit = await build(ctx, { item: 'switchyard', detail, bays, bayLength: bay, width, height: H, transformer: false });
  const gantry = kit.parts[0].geometry, p = gantry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    // Footings follow the ground; the equipment level is raised without stretching the equipment on it.
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const foot = (site.groundZ(...toUV(x, z)) - base) * clamp01((1.6 - y) / 1.4);
    const raise = DECK_RAISE * Math.min(clamp01((y - 1.3) / 1.2), clamp01((H - 0.95 - y) / (H - 2.15 - deck)));
    p.setY(i, y + foot + raise);
  }
  gantry.applyMatrix4(new THREE.Matrix4().makeRotationY(turn).setPosition(center[0], base, -center[1]));

  const [tu, tv] = site.COMPOUND.switchyard.transformerAtB, ground = site.groundZ(tu, tv);   // position assumed
  const transformer = (await build(ctx, { item: 'transformer', detail })).parts[0].geometry;
  transformer.applyMatrix4(new THREE.Matrix4().makeRotationY(turn + Math.PI / 2).setPosition(tu, ground, -tv));

  const g = new Geo(), column = toUV(endX, -width / 2), anchors = [0.45, 0.95, 1.4].map((d) => at(...column, topZ - d)), black = 0x2b2d2f;
  anchors.forEach((a, i) => {
    // Long-rod insulator, clamp and jumper to the string on the end beam (picture 07, right).
    const to = linePole[i], l = Math.hypot(...to.map((v, k) => v - a[k])), dir = to.map((v, k) => (v - a[k]) / l), q = (d) => a.map((v, k) => v + dir[k] * d);
    g.tube(a, q(0.32), 0.014, 4, TONE.galvDark);
    g.lathe(q(0.3), dir, Array.from({ length: 21 }, (_, k) => [k % 2 ? 0.062 : 0.02, k * 0.045]), low ? 5 : 7, 0x55585a);
    g.tube(q(1.18), q(1.42), 0.026, 5, TONE.silver);
    wire(g, q(1.4), to, 0.22, { n: low ? 4 : 8, r: 0.011 });
    const end = at(...toUV(endX, (i - 1) * width / 4), base + H - 0.92), knee = q(0.95); knee[1] -= 0.42;
    g.path([q(1.36), [q(1.2)[0], q(1.2)[1] - 0.3, q(1.2)[2]], knee, [a[0] - 0.12, a[1] - 0.62, a[2]], end], 0.009, low ? 3 : 4, TONE.conductor);
  });
  // Cables from the transformer to the ground (assumed: the picture does not show the transformer).
  const c2 = Math.cos(turn + Math.PI / 2), s2 = Math.sin(turn + Math.PI / 2), local = (x, y, z) => [tu + x * c2 + z * s2, ground + y, -tv - x * s2 + z * c2];
  for (const i of [-1, 0, 1]) {
    const x = i * 0.45;
    g.path([[x, 2.84, -0.33], [x, 2.98, -0.5], [x * 0.9, 2.8, -0.82], [x * 0.55, 2.2, -1.02], [x * 0.45, 1.0, -1.06], [x * 0.45, 0.3, -1.06]].map((q) => local(...q)), 0.026, low ? 3 : 6, [0x9a3b35, 0xc4933c, 0x2f5f86][i + 1]);
  }
  g.box(...local(0, 1.0, -1.1), 0.5, 1.4, 0.05, shade(TONE.galv, 0.9), { ry: turn + Math.PI / 2 });
  g.box(...local(0, 0.18, -1.1), 0.7, 0.4, 0.3, TONE.concrete, { ry: turn + Math.PI / 2, skip: 'y' });
  g.tone((x, y) => (y < ground + 0.6 ? 0.92 : 1));
  return merged([gantry, transformer, g.build(THREE)]);
}

/** The light grey stone floor of the yard (drone stills 01 and 02), draped just above the ground over the traced outline. */
async function gravelFloor(ctx, detail) {
  const { THREE, site } = ctx, ring = site.COMPOUND.switchyard.polygonB, n = 6, position = [], uv = [], color = [], index = [];
  for (const face of THREE.ShapeUtils.triangulateShape(ring.map(([u, v]) => new THREE.Vector2(u, v)), [])) {
    let [a, b, c] = face.map((i) => ring[i]);
    if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0) [b, c] = [c, b];   // counter-clockwise: faces up
    const rows = [];
    for (let i = 0; i <= n; i++) rows.push(Array.from({ length: n - i + 1 }, (_, j) => {
      const u = a[0] + (b[0] - a[0]) * i / n + (c[0] - a[0]) * j / n, v = a[1] + (b[1] - a[1]) * i / n + (c[1] - a[1]) * j / n;
      position.push(u, site.groundZ(u, v) + 0.025, -v); uv.push(u / 1.6, v / 1.6);
      // Trodden and dusty patches, so that the floor does not read as one slab from the air.
      const k = 1 + 0.15 * Math.sin(u * 1.3 + v * 0.7) * Math.sin(v * 1.1 - u * 0.4) + 0.08 * Math.sin(u * 3.1 - v * 2.3), dust = Math.max(0, Math.sin(u * 0.45 + 2) * Math.sin(v * 0.6));
      color.push(k * (1 + 0.05 * dust), k, k * (1 - 0.09 * dust));
      return position.length / 3 - 1;
    }));
    for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) {
      index.push(rows[i][j], rows[i + 1][j], rows[i][j + 1]);
      if (j < n - i - 1) index.push(rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  const kit = (await surface(ctx, { item: 'gravel', detail })).material, material = kit.clone();
  Object.assign(material, { name: 'switchyard-gravel', onBeforeCompile: kit.onBeforeCompile, customProgramCacheKey: kit.customProgramCacheKey, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
  material.color.setRGB(0.95, 0.91, 0.85);   // the kit's road stone, a little greyer
  return makeMesh(ctx, 'switchyard-gravel', geometry, material, { cast: false, label: 'Outdoor switchyard' });
}

export async function buildSwitchyard(ctx, linePole) {
  const detail = ctx.quality === 'low' ? 'low' : 'high';
  const [steelwork, floor] = await Promise.all([switchyardGeometry(ctx, detail, linePole), gravelFloor(ctx, detail)]);
  return [makeMesh(ctx, `switchyard-${detail}`, steelwork, paint(ctx, detail), { label: 'Outdoor switchyard' }), floor];
}
