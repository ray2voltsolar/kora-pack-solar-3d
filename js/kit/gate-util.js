// Shared helpers of the gate kit file: a small vertex-colour mesh builder, a seeded random and a per-context cache.
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const stores = new WeakMap();
/** One value per THREE module (materials, textures) and key, so items in this file share materials. */
export function cached(ctx, key, make) {
  const owner = ctx.renderer || ctx.THREE;
  if (!stores.has(owner)) stores.set(owner, new Map());
  const m = stores.get(owner);
  if (!m.has(key)) m.set(key, make());
  return m.get(key);
}

/** sRGB hex to linear RGB triple, optionally multiplied by k (values stay in linear space). */
export function lin(hex, k = 1) {
  const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return [f(hex >> 16 & 255) * k, f(hex >> 8 & 255) * k, f(hex & 255) * k];
}

/**
 * Collects quads into one BufferGeometry (position, normal, uv, colour, index). Colours are linear RGB triples from lin().
 * Points are [x, y, z]; quads are counter-clockwise seen from outside.
 */
export class Geo {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.i = []; }
  get tris() { return this.i.length / 3; }
  vert(p, n, uv, c) { this.p.push(...p); this.n.push(...n); this.t.push(...uv); this.c.push(...c); return this.p.length / 3 - 1; }
  /** color: one triple or four; uv: four pairs; normals: four triples (default: flat). */
  quad(a, b, c, d, color, { uv = [[0, 0], [1, 0], [1, 1], [0, 1]], normals = null } = {}) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1; n = n.map((k) => k / l);
    const col = Array.isArray(color[0]) ? color : [color, color, color, color], P = [a, b, c, d];
    const k = P.map((q, j) => this.vert(q, normals ? normals[j] : n, uv[j], col[j]));
    this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); return this;
  }
  /**
   * Axis-aligned box from min to max. skip: faces to leave out, for example '-y+z'. scale: metres per uv unit.
   * bottom: colour of the lower vertices (gradient, for dirt at the base). uv is world-aligned: u along the face, v up.
   */
  box(min, max, color, { skip = '', bottom = null, scale = 1 } = {}) {
    const [x0, y0, z0] = min, [x1, y1, z1] = max, B = bottom || color, s = 1 / scale, side = [B, B, color, color];
    const f = (id, a, b, c, d, col, uv) => { if (!skip.includes(id)) this.quad(a, b, c, d, col, { uv: uv.map(([u, v]) => [u * s, v * s]) }); };
    f('-z', [x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], side, [[-x1, y0], [-x0, y0], [-x0, y1], [-x1, y1]]);
    f('+z', [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], side, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
    f('-x', [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], side, [[z0, y0], [z1, y0], [z1, y1], [z0, y1]]);
    f('+x', [x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], side, [[-z1, y0], [-z0, y0], [-z0, y1], [-z1, y1]]);
    f('+y', [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], color, [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]]);
    f('-y', [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], B, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]);
    return this;
  }
  /** Round or tapered tube between two points with smooth sides; caps: 'a', 'b', 'ab' or ''. */
  tube(a, b, ra, rb, seg, color, { caps = '', colorB = null } = {}) {
    let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const L = Math.hypot(...d); d = d.map((k) => k / L);
    const h = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    let u = cr(h, d); const ul = Math.hypot(...u); u = u.map((k) => k / ul); const w = cr(d, u);
    const rim = (o, r, k) => { const t = k / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), n = u.map((m, j) => m * c + w[j] * s); return [n.map((m, j) => o[j] + m * r), n]; };
    const base = this.p.length / 3, cB = colorB || color;
    for (let k = 0; k <= seg; k++) { const A = rim(a, ra, k), Q = rim(b, rb, k); this.vert(A[0], A[1], [k / seg, 0], color); this.vert(Q[0], Q[1], [k / seg, 1], cB); }
    for (let k = 0; k < seg; k++) { const o = base + k * 2; this.i.push(o, o + 2, o + 3, o, o + 3, o + 1); }
    const cap = (o, r, n, col, flip) => { const m = this.vert(o, n, [0.5, 0.5], col), q = []; for (let k = 0; k < seg; k++) q.push(this.vert(rim(o, r, k)[0], n, [0.5, 0.5], col)); for (let k = 0; k < seg; k++) { const e = q[k], g = q[(k + 1) % seg]; this.i.push(m, flip ? g : e, flip ? e : g); } };
    if (caps.includes('a')) cap(a, ra, d.map((k) => -k), color, true);
    if (caps.includes('b')) cap(b, rb, d, cB, false);
    return this;
  }
  build(THREE) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}

/** Assembles a kit item from [{ name, geo, material, castShadow, receiveShadow }]. */
export function kitItem(ctx, name, parts, size) {
  let tris = 0;
  const out = parts.filter((p) => p.geo.tris).map((p) => { tris += p.geo.tris; return { name: p.name, geometry: p.geo.build(ctx.THREE), material: p.material, castShadow: p.castShadow !== false, receiveShadow: p.receiveShadow !== false }; });
  return { name, parts: out, size, tris };
}
