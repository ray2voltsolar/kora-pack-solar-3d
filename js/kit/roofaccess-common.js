// Shared plumbing for the roof-access kit: a flat-shaded geometry writer with vertex colours, and shared materials.
const cache = new WeakMap();
export function sharedMaterials(ctx) {
  const T = ctx.THREE; let m = cache.get(T); if (m) return m;
  const std = (name, o) => Object.assign(new T.MeshStandardMaterial({ vertexColors: true, ...o }), { name });
  m = {
    metal: std('roofaccess-metal', { metalness: .32, roughness: .52 }),
    thin: std('roofaccess-thin-metal', { metalness: .32, roughness: .52, side: T.DoubleSide }), // open blades seen from both sides
    matte: std('roofaccess-matte', { metalness: 0, roughness: .78 }),
    low: Object.assign(new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide }), { name: 'roofaccess-low' }),
  };
  cache.set(T, m); return m;
}
export function rng(seed = 1) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => mul(a, 1 / (Math.hypot(...a) || 1));
export const vec = { sub, add, mul, dot, cross, unit };

// Colours are sRGB hex numbers. Every method accepts one colour, or one colour per corner / per ring where noted.
export class Mesher {
  constructor(ctx, seed = 7) { this.T = ctx.THREE; this.p = []; this.n = []; this.c = []; this.u = []; this.rand = rng(seed); this.memo = new Map(); }
  rgb(hex) { let v = this.memo.get(hex); if (!v) { const c = new this.T.Color(hex); this.memo.set(hex, v = [c.r, c.g, c.b]); } return v; }
  tri(a, b, c, col, nrm, uv) { // counter-clockwise from outside; col: hex | [3 hex]; nrm: optional [3 normals]; uv: optional [3 uvs]
    const f = nrm ? null : unit(cross(sub(b, a), sub(c, a)));
    [a, b, c].forEach((q, i) => { this.p.push(...q); this.n.push(...(nrm ? nrm[i] : f)); this.c.push(...this.rgb(Array.isArray(col) ? col[i] : col)); this.u.push(...(uv ? uv[i] : [0, 0])); });
  }
  quad(a, b, c, d, col, nrm, uv) { // 2 triangles
    const k = (x, i) => x && [x[0], x[i], x[i + 1]], cc = Array.isArray(col);
    this.tri(a, b, c, cc ? k(col, 1) : col, k(nrm, 1), k(uv, 1)); this.tri(a, c, d, cc ? k(col, 2) : col, k(nrm, 2), k(uv, 2));
  }
  // Oriented box between two points. w across, h along `up`. skip: string of faces to leave out from 's' start, 'e' end, 't' top, 'b' bottom, 'l' left, 'r' right. 12 triangles or fewer.
  bar(a, b, w, h, col, { up = [0, 1, 0], skip = '', shade = null } = {}) {
    const d = unit(sub(b, a)); let r = cross(d, up); if (Math.hypot(...r) < 1e-5) r = cross(d, [0, 0, 1]); r = unit(r); const v = unit(cross(r, d));
    const P = (o, i, j) => add(o, add(mul(r, i * w / 2), mul(v, j * h / 2))), dark = shade ?? col;
    if (!skip.includes('t')) this.quad(P(a, 1, 1), P(b, 1, 1), P(b, -1, 1), P(a, -1, 1), col);
    if (!skip.includes('b')) this.quad(P(a, -1, -1), P(b, -1, -1), P(b, 1, -1), P(a, 1, -1), dark);
    if (!skip.includes('r')) this.quad(P(a, 1, -1), P(b, 1, -1), P(b, 1, 1), P(a, 1, 1), col);
    if (!skip.includes('l')) this.quad(P(a, -1, 1), P(b, -1, 1), P(b, -1, -1), P(a, -1, -1), col);
    if (!skip.includes('s')) this.quad(P(a, -1, -1), P(a, 1, -1), P(a, 1, 1), P(a, -1, 1), col);
    if (!skip.includes('e')) this.quad(P(b, 1, -1), P(b, -1, -1), P(b, -1, 1), P(b, 1, 1), col);
  }
  box(c, s, col, opt = {}) { this.bar([c[0], c[1], c[2] - s[2] / 2], [c[0], c[1], c[2] + s[2] / 2], s[0], s[1], col, opt); }
  // Smooth tube along a polyline. r and col: single value or one per point. 2 * seg triangles per span, plus seg - 2 per cap.
  tube(pts, r, seg, col, { cap = false, smooth = true } = {}) {
    const N = pts.length, R = i => Array.isArray(r) ? r[i] : r, C = i => Array.isArray(col) ? col[i] : col, rings = []; let ref = null;
    for (let i = 0; i < N; i++) {
      const a = i ? unit(sub(pts[i], pts[i - 1])) : null, b = i < N - 1 ? unit(sub(pts[i + 1], pts[i])) : null, d = unit(a && b ? add(a, b) : a || b);
      const k = a && b ? 1 / Math.max(.5, dot(d, a)) : 1; ref = ref || (Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0]);
      const x = unit(sub(ref, mul(d, dot(ref, d)))), y = cross(d, x), bend = a && b ? unit(sub(b, a)) : null; ref = x;
      rings.push(Array.from({ length: seg }, (_, j) => { const t = (j + .5) / seg * Math.PI * 2, n = add(mul(x, Math.cos(t)), mul(y, Math.sin(t))); const s = bend && k > 1.001 ? add(n, mul(bend, dot(n, bend) * (k - 1))) : n; return { p: add(pts[i], mul(s, R(i))), n }; }));
    }
    for (let i = 0; i < N - 1; i++) for (let j = 0; j < seg; j++) {
      const k = (j + 1) % seg, A = rings[i][j], B = rings[i][k], Q = rings[i + 1][k], D = rings[i + 1][j];
      this.quad(A.p, B.p, Q.p, D.p, [C(i), C(i), C(i + 1), C(i + 1)], smooth ? [A.n, B.n, Q.n, D.n] : null);
    }
    if (cap) for (let j = 1; j < seg - 1; j++) { const s = rings[0], e = rings[N - 1]; this.tri(s[0].p, s[j + 1].p, s[j].p, C(0)); this.tri(e[0].p, e[j].p, e[j + 1].p, C(N - 1)); }
  }
  // Sweep an open 2D profile [[u, v], ...] straight from a to b; u along `right`, v along `up`. One face per profile segment, facing (dir x segment). col: hex or one per segment.
  sweep(profile, a, b, right, up, col, { flip = false } = {}) {
    const at = (o, q) => add(o, add(mul(right, q[0]), mul(up, q[1])));
    for (let i = 0; i < profile.length - 1; i++) { const q = [at(a, profile[i]), at(b, profile[i]), at(b, profile[i + 1]), at(a, profile[i + 1])]; const c = Array.isArray(col) ? col[i] : col; flip ? this.quad(q[3], q[2], q[1], q[0], c) : this.quad(...q, c); }
  }
  get tris() { return this.p.length / 9; }
  part(name, material, extra = {}) { // non-indexed BufferGeometry with position, normal, color, uv
    const T = this.T, g = new T.BufferGeometry(), f = (k, a, s) => g.setAttribute(k, new T.Float32BufferAttribute(a, s));
    f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('uv', this.u, 2); g.computeBoundingBox(); g.computeBoundingSphere();
    return { name, geometry: g, material, castShadow: true, receiveShadow: true, ...extra };
  }
}
export function finish(name, parts, size, extra = {}) {
  parts = parts.filter(p => p.geometry.attributes.position.count);
  return { name, parts, size, tris: parts.reduce((n, p) => n + (p.geometry.index ? p.geometry.index.count : p.geometry.attributes.position.count) / 3, 0), ...extra };
}
