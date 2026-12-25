// Broadleaf trees: a crown of several rounded boughs, closed inside by a leaf mat and clothed with camera-facing leaf clumps
// (planting-clumps.js) over a short trunk and limbs. Metres, foot at the origin. The two details differ only in how finely
// the same crown is built, so they can be exchanged at any distance.
import { CELL, leafMaterials } from './planting-clumps.js';

export const ITEMS = ['mango', 'avenue', 'scrubtree', 'plantationtree'];

const tau = 2 * Math.PI;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const mix = (a, b, t) => a + (b - a) * t;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, f) => [a[0] * f, a[1] * f, a[2] * f];
const unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function random(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let z = Math.imul(s ^ (s >>> 15), s | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
}
const linear = (c) => { const s = clamp(c / 255, 0, 1); return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const tint = (rgb, k = 1) => rgb.map((c) => linear(c * k));
const uv = (cell, u, v) => [(cell % 4 + 0.012 + 0.976 * u) / 4, ((cell >> 2) + 0.012 + 0.976 * v) / 2];

// h, w: size of the finished tree. leaf, bark: colours. cards: [how many, side in metres] at [low, high] detail.
// mat: subdivisions of the inner leaf mat at [low, high] (-1: none, a young open crown). hem: lowest leaves.
const SPECIES = {
  mango: { stray: 0.09, h: 7.05, w: 8.0, leaf: [126, 144, 118], bark: [128, 112, 92], cards: [[150, 1.55], [560, 1.02]], mat: [1, 2], cell: CELL.mango, sprig: CELL.sprig, stem: 0.24, hem: 1.7, depth: 0.62 },
  avenue: { stray: 0.2, h: 4.0, w: 1.3, leaf: [142, 160, 112], bark: [146, 134, 112], cards: [[58, 0.44], [190, 0.31]], mat: [-1, -1], cell: [CELL.young, CELL.young, ...CELL.mango], sprig: CELL.sprig, stem: 0.045, hem: 1.15 },
  scrubtree: { stray: 0.12, h: 5.25, w: 5.6, leaf: [122, 128, 98], bark: [116, 104, 84], cards: [[29, 1.55], [220, 0.80]], mat: [0, 1], cell: [CELL.small], sprig: CELL.small, stem: 0.11, hem: 1.1, depth: 0.55 },
  plantationtree: { stray: 0.12, h: 6.5, w: 2.4, leaf: [116, 130, 100], bark: [184, 176, 156], cards: [[40, 0.85], [130, 0.55]], mat: [-1, -1], cell: [CELL.narrow], sprig: CELL.narrow, stem: 0.07, hem: 1.6 },
};

// The crown as a few overlapping rounded boughs, each [centre, horizontal radius, vertical radius].
function boughs(item, cfg, r) {
  const { h, w } = cfg, out = [], phase = tau * r();
  const around = (a, d, y) => [Math.cos(a) * d, y, Math.sin(a) * d];
  if (item === 'mango') {                                               // a broad dense dome: one heart and six boughs round it
    out.push([[0, h * 0.60, 0], w * 0.34, h * 0.33]);
    for (let i = 0; i < 6; i++) {
      const a = phase + tau * i / 6 + 0.5 * (r() - 0.5), rx = w * (0.17 + 0.045 * r());
      out.push([around(a, w * 0.48 - rx - w * 0.03 * r(), h * (0.45 + 0.20 * r() + (i % 2) * 0.05)), rx, h * (0.19 + 0.04 * r())]);
    }
    out.push([around(phase + 1.3, w * 0.09, h * 0.79), w * 0.21, h * 0.18]);
  } else if (item === 'avenue') {                                       // a young tree: uneven tufts up one leader
    for (let i = 0; i < 6; i++) {
      const t = i / 5, rx = w * (0.33 + 0.07 * r()) * (1 - 0.38 * Math.max(0, t - 0.55) / 0.45), d = w * (i === 5 ? 0.02 : 0.20 * (0.6 + 0.6 * r()) * (1 - 0.4 * t));
      out.push([around(phase + 2.4 * i, d, mix(h * 0.43, h - rx, t)), rx, rx * 1.05]);
    }
  } else if (item === 'scrubtree') {
    for (let i = 0; i < 4; i++) {
      const rx = w * (0.20 + 0.07 * r());
      out.push([around(phase + tau * i / 4 + r(), i ? w * 0.27 : 0, h * (i ? 0.55 + 0.17 * r() : 0.73)), rx, h * (0.16 + 0.05 * r())]);
    }
  } else {
    for (let i = 0; i < 5; i++) {
      const t = i / 4, rx = w * (0.34 + 0.08 * r()) * (1 - 0.45 * t);
      out.push([around(phase + 2.4 * i, w * 0.10 * r(), mix(h * 0.38, h * 0.90, t)), rx, h * 0.10]);
    }
  }
  return out;
}

// How far the ray from `from` along the unit direction `d` travels before it has left every bough.
function reach(list, from, d) {
  let far = 0;
  for (const [c, rx, ry] of list) {
    const s = [rx, ry, rx], o = from.map((x, i) => (x - c[i]) / s[i]), q = d.map((x, i) => x / s[i]);
    const a = q[0] ** 2 + q[1] ** 2 + q[2] ** 2, b = o[0] * q[0] + o[1] * q[1] + o[2] * q[2], k = o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - 1, root = b * b - a * k;
    if (root > 0) far = Math.max(far, (Math.sqrt(root) - b) / a);
  }
  return far;
}

class Mesh {
  p = []; n = []; c = []; t = []; s = []; index = [];
  vertex(p, n, c, t, s = [0, 0]) { const id = this.p.length / 3; this.p.push(...p); this.n.push(...n); this.c.push(...c); this.t.push(...t); this.s.push(...s); return id; }
  geometry(T, sprites) {
    const g = new T.BufferGeometry();
    for (const [name, array, size] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ...(sprites ? [['uv', this.t, 2], ['aSprite', this.s, 2]] : [])]) g.setAttribute(name, new T.Float32BufferAttribute(array, size));
    g.setIndex(this.index); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}

function limb(mesh, points, radii, sides, bark) {
  const start = mesh.p.length / 3;
  points.forEach((p, k) => {
    const axis = unit(sub(points[Math.min(k + 1, points.length - 1)], points[Math.max(0, k - 1)]));
    const e = unit(cross(axis, Math.abs(axis[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])), f = cross(axis, e);
    for (let j = 0; j < sides; j++) {
      const a = tau * j / sides, n = add(mul(e, Math.cos(a)), mul(f, Math.sin(a)));
      mesh.vertex(add(p, mul(n, radii[k])), n, tint(bark, 0.9 + 0.16 * Math.sin(j * 32.6 + k * 2.3)), uv(CELL.bark, 0.1 + 0.8 * j / sides, k % 2 ? 0.9 : 0.1));
      if (k) { const i = start + k * sides + j, next = start + k * sides + (j + 1) % sides; mesh.index.push(i - sides, next - sides, i, next - sides, next, i); }
    }
  });
}

function trunk(mesh, item, cfg, list, fine, r) {
  const { h, stem, bark } = cfg, lean = [0.5 * stem * (r() - 0.5), 0, 0.5 * stem * (r() - 0.5)];
  if (item === 'mango' || item === 'scrubtree') {
    const forkY = item === 'mango' ? 1.55 : 0.8, fork = add(lean, [0, forkY, 0]);
    limb(mesh, [[0, -0.05, 0], add(mul(lean, 0.3), [0, forkY * 0.4, 0]), fork], [stem * 1.3, stem, stem * 0.85], fine ? 8 : 5, bark);
    const limbs = fine ? list.length - 1 : item === 'mango' ? 4 : 2;
    for (let i = 1; i <= limbs; i++) {
      const end = list[i][0], elbow = [mix(fork[0], end[0], 0.45), mix(fork[1], end[1], 0.6), mix(fork[2], end[2], 0.45)];
      limb(mesh, fine ? [fork, elbow, end] : [fork, end], fine ? [stem * 0.55, stem * 0.38, stem * 0.1] : [stem * 0.55, stem * 0.15], fine ? 5 : 3, bark);
    }
    return;
  }
  const top = add(lean, [0, h * 0.86, 0]), mid = add(mul(lean, 0.3), [0, h * 0.4, 0]);
  limb(mesh, [[0, -0.05, 0], mid, top], [stem, stem * 0.72, stem * 0.12], fine ? 7 : 3, bark);
  if (item === 'avenue') for (let i = 0; i < (fine ? 5 : 3); i++) {       // the bare young branches that show between the tufts
    const [c] = list[i], from = [mid[0] * 0.8, Math.max(h * 0.28, c[1] - h * 0.14), mid[2] * 0.8];
    limb(mesh, [from, c], [stem * 0.42, stem * 0.08], 3, bark);
  }
}

// The leaf mat: a lumpy closed skin inside the boughs, so that no gap between the clumps shows the sky or a black hole.
function mat(mesh, T, cfg, list, middle, detail, shade, normal, r) {
  const ico = new T.IcosahedronGeometry(1, detail), p = ico.attributes.position, seen = new Map();
  for (let f = 0; f < p.count; f += 3) {
    const corners = [0, 1, 2].map((k) => {
      const d = [p.getX(f + k), p.getY(f + k), p.getZ(f + k)], key = d.map((x) => x.toFixed(3)).join();
      if (!seen.has(key)) {
        const at = add(middle, mul(d, reach(list, middle, d) * cfg.depth * (1.12 + 0.2 * r())));
        at[1] = Math.max(at[1], cfg.hem + 0.55 + 0.3 * r());
        seen.set(key, at);
      }
      return seen.get(key);
    });
    // every face takes its own turned window of the mat
    const edge = Math.hypot(...sub(corners[1], corners[0])), side = clamp(edge / 3.4, 0.2, 0.7), turn = tau * r(), cu = 0.36 + 0.28 * r(), cv = 0.36 + 0.28 * r();
    corners.forEach((at, k) => {
      const a = turn + tau * k / 3;
      mesh.index.push(mesh.vertex(at, normal(at, middle), tint(cfg.leaf, 0.92 * shade(at)), uv(CELL.mat, cu + 0.55 * side * Math.cos(a), cv + 0.55 * side * Math.sin(a))));
    });
  }
  ico.dispose();
}

// One leaf card: a level square about `p`, turned by `roll` on screen.
function card(mesh, p, size, roll, n, colour, cell, flip) {
  const h = size / 2, first = mesh.p.length / 3, turn = Math.cos(roll) * h, lean = Math.sin(roll) * h;
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => {
    const x = a * turn - b * lean, y = a * lean + b * turn;
    mesh.vertex([p[0] + x, p[1], p[2] + y], n, colour, uv(cell, (flip ? -a : a) * 0.5 + 0.5, b * 0.5 + 0.5), [x, y]);
  });
  mesh.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
}

function crown(mesh, T, cfg, list, fine, r) {
  const low = Math.min(...list.map(([c, , ry]) => c[1] - ry)), high = Math.max(...list.map(([c, , ry]) => c[1] + ry));
  const middle = [0, mix(low, high, 0.45), 0], half = (high - low) / 2, spread = cfg.w / 2;
  // Light every leaf as part of the whole rounded crown: lit on top, dim underneath.
  const normal = (p, bough) => unit(add(unit([(p[0] - middle[0]) / spread, (p[1] - middle[1]) / half, (p[2] - middle[2]) / spread]), add(mul(unit(sub(p, bough)), 0.7), [0, 0.3, 0])));
  const shade = (p) => 0.68 + 0.36 * clamp((p[1] - low) / (high - low), 0, 1);
  const level = fine ? 1 : 0;
  if (cfg.mat[level] >= 0) mat(mesh, T, cfg, list, middle, cfg.mat[level], shade, normal, r);

  // Clumps over the outer face of each bough; a clump buried inside a neighbour is moved.
  const [count, size] = cfg.cards[level], area = list.map(([, rx, ry]) => rx * (rx + ry)), total = area.reduce((a, b) => a + b);
  let done = 0, sum = 0;
  list.forEach(([c, rx, ry], n) => {
    sum += area[n];
    const want = Math.round(count * sum / total) - done, phase = tau * r(); done += want;
    for (let i = 0; i < want; i++) {
      let p;
      const stray = r() < cfg.stray, inner = !stray && r() < 0.22;
      const k = stray ? 1.02 + 0.10 * r() : inner ? 0.55 + 0.2 * r() : 0.80 + 0.18 * r();
      for (let tries = 0; tries < 8; tries++) {
        const up = 1 - 2 * (i + r()) / want, a = phase + 2.39996 * i + 1.7 * tries + 0.5 * r(), f = Math.sqrt(1 - up * up);
        p = [c[0] + f * Math.cos(a) * rx * k, c[1] + up * ry * k, c[2] + f * Math.sin(a) * rx * k];
        if (list.every(([q, qx, qy]) => q === c || Math.hypot((p[0] - q[0]) / qx, (p[1] - q[1]) / qy, (p[2] - q[2]) / qx) > 0.76)) break;
      }
      const s = size * (0.78 + 0.44 * r()) * (stray ? 0.72 : 1);
      p[1] = Math.max(p[1], cfg.hem + 0.28 * s + 0.45 * r());          // a ragged lower edge, clear of the ground
      const fresh = r() < 0.1 ? [1.13, 1.09, 0.88] : [1, 1, 0.95 + 0.1 * r()];
      const tone = (0.86 + 0.28 * r()) * shade(p) * (inner ? 0.86 : 1);
      card(mesh, p, s, 0.9 * (r() - 0.5), normal(p, c), tint(cfg.leaf.map((v, j) => v * fresh[j]), tone), stray ? cfg.sprig : cfg.cell[Math.floor(r() * cfg.cell.length)], r() < 0.5);
    }
  });
}

export async function build(ctx, { item = 'mango', detail = 'high', seed = 1 } = {}) {
  const cfg = SPECIES[item];
  if (!cfg) throw new RangeError('Unknown broadleaf tree: ' + item);
  const T = ctx.THREE, mats = leafMaterials(T, ctx.isPhone), fine = detail !== 'low';
  const start = Math.imul(seed, 1597334677) + Math.imul(ITEMS.indexOf(item) + 1, 354377);
  const list = boughs(item, cfg, random(start));                        // the same boughs at both details
  const leaves = new Mesh(), wood = fine ? new Mesh() : leaves;
  trunk(wood, item, cfg, list, fine, random(start + 7));
  crown(leaves, T, cfg, list, fine, random(start + 44371));
  const parts = [{ name: 'Crown and shoots', geometry: leaves.geometry(T, true), material: mats.leaf, castShadow: true, receiveShadow: false }];
  if (fine) parts.push({ name: 'Bark and branches', geometry: wood.geometry(T, false), material: mats.wood, castShadow: true, receiveShadow: true });
  const box = new T.Box3();
  for (const p of parts) box.union(p.geometry.boundingBox);
  return { name: item, parts, size: { w: box.max.x - box.min.x, l: box.max.z - box.min.z, h: box.max.y - box.min.y }, tris: parts.reduce((s, p) => s + p.geometry.index.count / 3, 0) };
}
