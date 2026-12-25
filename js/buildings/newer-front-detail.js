// What lies against the front building: the bank of rounded brown stones with its black-and-white kerb along the south
// side, the AC outdoor units standing on it, and a short flight of steps up to the verandah on the east side.
import { build as electrical } from '../kit/electrical.js';
import { placeInstances } from '../kit/place.js';
import { KIND, toneOf } from './newer-front-material.js';

const BANK = { height: 0.55, ledge: 0.3, depth: 1.2 };                     // from picture 03, sizes +-0.2 m
const KERB = { width: 0.14, height: 0.2, block: 0.5 };                     // assumed
const AC_UNITS = [19.6, 15.2];                                             // u, from picture 03
const STEPS = { v0: 94.2, v1: 95.8, going: 0.3 };                          // assumed: where the ground is close to the floor

function random(seed) { let s = seed; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

function writeBank(ctx, w, f, fine) {
  const { THREE } = ctx, rnd = random(77), brown = toneOf(THREE, '#7d6551'), earth = toneOf(THREE, '#8e8069');
  const rows = [[0, BANK.height], [BANK.ledge, BANK.height - 0.02], [0.62, 0.4], [0.92, 0.22], [BANK.depth, 0.06]], n = fine ? 78 : 24;
  const u = (i) => f.u0 + (f.u1 - f.u0) * i / n, bump = Array.from({ length: n + 1 }, () => rows.map(([, z], j) => (j ? z + (rnd() - 0.5) * 0.09 : z)));
  // The two ends of the bank run down to the ground.
  const fade = (i) => Math.min(1, Math.min(u(i) - f.u0, f.u1 - u(i)) / 0.7 + 0.12);
  const at = (i, j) => [u(i), f.v0 - rows[j][0], Math.max(0.02, bump[i][j] * fade(i))];
  const normal = (i, j) => {
    const a = at(Math.max(i - 1, 0), j), b = at(Math.min(i + 1, n), j), c = at(i, Math.min(j + 1, 4)), d = at(i, Math.max(j - 1, 0));
    const m = [-(b[2] - a[2]) / (b[0] - a[0]), -(d[2] - c[2]) / (d[1] - c[1]), 1], l = Math.hypot(...m); return m.map((x) => x / l);
  };
  for (let i = 0; i < n; i++) for (let j = 1; j < rows.length; j++) {
    const ids = [[i, j - 1], [i + 1, j - 1], [i + 1, j], [i, j]];
    w.face(ids.map((p) => at(...p)), [0, -0.3, 1], { kind: KIND.stone, tone: ids.map(([, k]) => (k ? brown : earth)), uv: ids.map(([a, k]) => [u(a), rows[k][0] * 1.12]), normals: ids.map((p) => normal(...p)) });
  }
  // Loose stones break the outline of the bank; one tall stone stands near the AC units (picture 03).
  const stone = (cu, cv, cz, r, tall = 0.62) => {
    const g = new THREE.IcosahedronGeometry(1, fine ? 1 : 0), p = g.attributes.position, turn = rnd() * 6.28, shade = 0.5 + rnd() * 0.65, long = 1 + rnd() * 0.5;
    const phase = [rnd() * 6, rnd() * 6, rnd() * 6], c = Math.cos(turn), s = Math.sin(turn), tone = brown.map((t, k) => t * shade * (1 + (rnd() - 0.5) * 0.07 * (k + 1)));
    const pts = Array.from({ length: p.count }, (_, k) => {
      const [x, y, z] = [p.getX(k), p.getY(k), p.getZ(k)], d = 1 + 0.12 * Math.sin(2.3 * x + phase[0]) + 0.12 * Math.sin(2.7 * y + phase[1]) + 0.1 * Math.sin(2.1 * z + phase[2]);
      return { p: [cu + r * d * (x * long * c - z * s), cv + r * d * (x * long * s + z * c), cz + r * d * y * tall], n: [x * c - z * s, x * s + z * c, y / tall].map((q, _, all) => q / Math.hypot(...all)) };
    });
    for (let k = 0; k < pts.length; k += 3) { const t = pts.slice(k, k + 3); w.face(t.map((q) => q.p), t[0].n, { tone, normals: t.map((q) => q.n) }); }
    g.dispose();
  };
  const lie = (d) => { const j = rows.findIndex((r) => r[0] >= d), [a, b] = [rows[j - 1], rows[j]]; return a[1] + (b[1] - a[1]) * (d - a[0]) / (b[0] - a[0]); };
  for (let k = 0; k < (fine ? 42 : 24); k++) {
    const d = 0.36 + 0.78 * rnd();
    stone(f.u0 + 0.8 + (f.u1 - f.u0 - 1.6) * rnd(), f.v0 - d, lie(d) + 0.025, 0.1 + 0.08 * rnd());
  }
  stone(18.2, f.v0 - 0.32, BANK.height + 0.16, 0.17, 1.5);
}

function writeKerb(ctx, w, f) {
  const { THREE } = ctx, white = toneOf(THREE, '#e4e2da'), black = toneOf(THREE, '#33332f');
  const v1 = f.v0 - BANK.depth + 0.02, v0 = v1 - KERB.width, n = Math.round((f.u1 - f.u0) / KERB.block), step = (f.u1 - f.u0) / n;
  for (let i = 0; i < n; i++) w.box([f.u0 + i * step, v0, -0.05], [f.u0 + (i + 1) * step, v1, KERB.height], i % 2 ? white : black, `zV${i ? 'u' : ''}${i < n - 1 ? 'U' : ''}`);
}

function writeSteps(ctx, w, f, tones) {
  const ground = ctx.site.groundZ(f.u1 + 0.5, (STEPS.v0 + STEPS.v1) / 2), count = Math.max(2, Math.round((f.baseZ - ground) / 0.17)), rise = (f.baseZ - ground) / count;
  for (let i = 1; i < count; i++) {
    const top = f.baseZ - i * rise, u = f.u1 + (i - 1) * STEPS.going;
    w.box([u, STEPS.v0, ground - 0.25], [u + STEPS.going, STEPS.v1, top], i % 2 ? tones.nosing : tones.floor, 'uz');
  }
}

export async function writeSurroundings(ctx, w, f, tones) {
  const { THREE } = ctx, fine = ctx.quality !== 'low', none = { tris: 0, drawCalls: 0 };
  writeBank(ctx, w, f, fine);
  writeKerb(ctx, w, f);
  writeSteps(ctx, w, f, tones);
  // AC outdoor units on angle stands against the plinth, their pipes led up over the roof edge.
  const v = f.v0 - 0.42, stand = BANK.height + 0.24, dark = tones.beam, pipe = toneOf(THREE, '#4d4f50');
  for (const u of AC_UNITS) {
    for (const du of [-0.33, 0.29]) {
      w.box([u + du, v - 0.2, stand - 0.04], [u + du + 0.04, f.v0, stand], dark);
      w.box([u + du, v - 0.18, 0.2], [u + du + 0.04, v - 0.14, stand - 0.04], dark, 'zZ');
    }
    const x = u + 0.52, out = f.v0 - 0.05;
    w.box([x, out, stand + 0.1], [x + 0.035, f.v0, f.verandah.edgeTopZ + 0.02], pipe, 'z');
    w.box([x, out, f.verandah.edgeTopZ - 0.01], [x + 0.035, f.v0 + 0.9, f.verandah.edgeTopZ + 0.05], pipe, 'z');
  }
  try {
    const item = await electrical(ctx, { item: 'acunit', detail: fine ? 'high' : 'low' });
    const places = AC_UNITS.map((u) => new THREE.Matrix4().makeRotationY(Math.PI).setPosition(u, stand, -v));
    if (fine) return { group: placeInstances(ctx, item, places, { name: 'front-building-ac' }), tris: item.tris * places.length, drawCalls: item.parts.length };
    for (const place of places) for (const part of item.parts) w.append(part.geometry, place);
  } catch (error) { console.warn('[front building] kit item "acunit" is not available', error); }
  return none;
}
