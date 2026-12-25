// Shared geometry builder and materials for the electrical kit. Metres, Y up. Vertex colours are authored in sRGB hex.
// Every primitive writes outward normals, per-vertex colour and UVs in metres / UV_TILE for the shared wear map.
export const UV_TILE = 1.6;

const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }

export function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Scales a hex colour: shade(0x808080, .9) */
export function shade(hex, k) {
  const f = s => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * k)));
  return (f(16) << 16) | (f(8) << 8) | f(0);
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** Right-handed frame (u, v) perpendicular to unit axis w. u stays horizontal unless the axis is vertical. `roll` in radians. */
function frame(w, roll = 0) {
  let u = Math.abs(w[1]) > 0.999 ? [1, 0, 0] : norm(cross([0, 1, 0], w)), v = cross(w, u);
  if (roll) { const c = Math.cos(roll), s = Math.sin(roll), u0 = u, v0 = v; u = u0.map((x, i) => x * c + v0[i] * s); v = v0.map((x, i) => x * c - u0[i] * s); }
  return [u, v];
}

export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.t = []; this.i = []; }
  get tris() { return this.i.length / 3; }
  vert(x, y, z, nx, ny, nz, hex, u, v) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.t.push(u, v);
    this.c.push(LIN[(hex >> 16) & 255], LIN[(hex >> 8) & 255], LIN[hex & 255]);
    return this.p.length / 3 - 1;
  }
  /** Flat quad, corners counter-clockwise seen from outside. uv: optional [[u,v] x4], else metres. 2 triangles. */
  quad(a, b, c, d, hex, uv) {
    const e = sub(b, a), n = norm(cross(e, sub(d, a))), k = 1 / UV_TILE;
    const f = norm(e), g = cross(n, f), q = [a, b, c, d];
    const id = q.map((p, j) => { const r = sub(p, a); return this.vert(p[0], p[1], p[2], n[0], n[1], n[2], hex, uv ? uv[j][0] : (r[0] * f[0] + r[1] * f[1] + r[2] * f[2] + a[0] + a[2]) * k, uv ? uv[j][1] : (r[0] * g[0] + r[1] * g[1] + r[2] * g[2] + a[1]) * k); });
    this.i.push(id[0], id[1], id[2], id[0], id[2], id[3]);
    return this;
  }
  tri(a, b, c, hex) {
    const n = norm(cross(sub(b, a), sub(c, a))), k = 1 / UV_TILE;
    this.i.push(...[a, b, c].map(p => this.vert(p[0], p[1], p[2], n[0], n[1], n[2], hex, (p[0] + p[2]) * k, p[1] * k)));
    return this;
  }
  /** Axis-aligned box by centre and size, turned `ry` about its own vertical axis. skip: string of faces to leave out
   *  from 'x' (-X) 'X' (+X) 'y' (bottom) 'Y' (top) 'z' (-Z) 'Z' (+Z). 12 triangles, 2 fewer for each skipped face. */
  box(cx, cy, cz, w, h, d, hex, { ry = 0, skip = '' } = {}) {
    const x = w / 2, y = h / 2, z = d / 2, C = Math.cos(ry), S = Math.sin(ry);
    const P = (a, b, e) => [cx + a * x * C + e * z * S, cy + b * y, cz - a * x * S + e * z * C];
    const F = { X: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], x: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
      Y: [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], y: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
      Z: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], z: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] };
    for (const k in F) if (!skip.includes(k)) this.quad(...F[k].map(q => P(...q)), hex);
    return this;
  }
  /** Box with 45 degree chamfers `b` on all edges; edge colour a little lighter by default. 44 triangles. skipBottom saves 2. */
  bevelBox(cx, cy, cz, w, h, d, b, hex, { edge = shade(hex, 1.1), skipBottom = false } = {}) {
    const X = w / 2, Y = h / 2, Z = d / 2, o = [cx, cy, cz], H = [X, Y, Z];
    const at = (s, ax) => s.map((k, j) => o[j] + k * (j === ax ? H[j] : H[j] - b)); // corner s on the face of axis ax
    const face = (pts, hexv, out) => { // orient by outward direction
      const n = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
      if (n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0) pts.reverse();
      pts.length === 4 ? this.quad(...pts, hexv) : this.tri(...pts, hexv);
    };
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      if (skipBottom && ax === 1 && s < 0) continue;
      const u = (ax + 1) % 3, v = (ax + 2) % 3, q = (a, c) => { const k = [0, 0, 0]; k[ax] = s; k[u] = a; k[v] = c; return at(k, ax); }, out = [0, 0, 0]; out[ax] = s;
      face([q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], hex, out);
    }
    for (let ax = 0; ax < 3; ax++) { const u = (ax + 1) % 3, v = (ax + 2) % 3; // edges running along ax
      for (const a of [-1, 1]) for (const c of [-1, 1]) {
        const k = e => { const r = [0, 0, 0]; r[ax] = e; r[u] = a; r[v] = c; return r; }, out = k(0);
        face([at(k(-1), u), at(k(1), u), at(k(1), v), at(k(-1), v)], edge, out);
      } }
    for (const a of [-1, 1]) for (const c of [-1, 1]) for (const e of [-1, 1]) face([at([a, c, e], 0), at([a, c, e], 1), at([a, c, e], 2)], edge, [a, c, e]);
    return this;
  }
  /** Round bar, pipe or cone between two points, smooth sides. r2: end radius. caps: '' | 'a' | 'b' | 'ab'. 2*sides + cap triangles. */
  tube(a, b, r, sides, hex, { r2 = r, caps = '', roll = 0, hex2 = hex } = {}) {
    const d = sub(b, a), L = Math.hypot(...d), w = norm(d), [u, v] = frame(w, roll), k = 1 / UV_TILE, s0 = this.p.length / 3, sl = (r - r2) / (L || 1);
    for (let j = 0; j <= sides; j++) {
      const t = j / sides * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = [0, 1, 2].map(q => u[q] * c + v[q] * s), n = norm(e.map((x, q) => x + w[q] * sl));
      this.vert(a[0] + e[0] * r, a[1] + e[1] * r, a[2] + e[2] * r, ...n, hex, j / sides * Math.max(1, Math.round(6.283 * r * k * 4)) / 4, a[1] * k);
      this.vert(b[0] + e[0] * r2, b[1] + e[1] * r2, b[2] + e[2] * r2, ...n, hex2, j / sides * Math.max(1, Math.round(6.283 * r * k * 4)) / 4, a[1] * k + L * k);
    }
    for (let j = 0; j < sides; j++) { const q = s0 + j * 2; this.i.push(q, q + 2, q + 3, q, q + 3, q + 1); }
    for (const [ch, o, rr, sg, hx] of [['a', a, r, -1, hex], ['b', b, r2, 1, hex2]]) if (caps.includes(ch)) {
      const id = []; for (let j = 0; j < sides; j++) { const t = j / sides * Math.PI * 2, c = Math.cos(t) * rr, s = Math.sin(t) * rr; id.push(this.vert(o[0] + u[0] * c + v[0] * s, o[1] + u[1] * c + v[1] * s, o[2] + u[2] * c + v[2] * s, w[0] * sg, w[1] * sg, w[2] * sg, hx, c * k, s * k)); }
      for (let j = 1; j < sides - 1; j++) sg > 0 ? this.i.push(id[0], id[j], id[j + 1]) : this.i.push(id[0], id[j + 1], id[j]);
    }
    return this;
  }
  /** Continuous pipe through a list of points with mitred joints (cables, jumpers, bends). 2*sides per segment. */
  path(pts, r, sides, hex, { caps = '' } = {}) {
    const N = pts.length, dir = pts.map((p, j) => norm(sub(pts[Math.min(N - 1, j + 1)], pts[Math.max(0, j - 1)]))), k = 1 / UV_TILE, s0 = this.p.length / 3;
    let [u] = frame(dir[0]), len = 0;
    const rings = pts.map((p, j) => { const w = dir[j], dt = u[0] * w[0] + u[1] * w[1] + u[2] * w[2]; u = norm(u.map((x, q) => x - w[q] * dt)); const v = cross(w, u);
      if (j) len += Math.hypot(...sub(p, pts[j - 1]));
      for (let m = 0; m <= sides; m++) { const t = m / sides * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = [0, 1, 2].map(q => u[q] * c + v[q] * s); this.vert(p[0] + e[0] * r, p[1] + e[1] * r, p[2] + e[2] * r, ...e, hex, m / sides, len * k); }
      return u; });
    const R = sides + 1;
    for (let j = 0; j < N - 1; j++) for (let m = 0; m < sides; m++) { const q = s0 + j * R + m; this.i.push(q, q + 1, q + R + 1, q, q + R + 1, q + R); }
    if (caps.includes('b')) { const w = dir[N - 1], b = s0 + (N - 1) * R, id = []; for (let m = 0; m < sides; m++) id.push(this.vert(...this.p.slice((b + m) * 3, (b + m) * 3 + 3), ...w, hex, 0, 0)); for (let m = 1; m < sides - 1; m++) this.i.push(id[0], id[m], id[m + 1]); }
    if (caps.includes('a')) { const w = dir[0].map(x => -x), id = []; for (let m = 0; m < sides; m++) id.push(this.vert(...this.p.slice((s0 + m) * 3, (s0 + m) * 3 + 3), ...w, hex, 0, 0)); for (let m = 1; m < sides - 1; m++) this.i.push(id[0], id[m + 1], id[m]); }
    return this;
  }
  /** Surface of revolution from `a` along unit `axis`: profile [[radius, distance], ...] ordered from start to end. Flat-shaded
   *  between rings along the profile, smooth around (right for insulator sheds). Radius 0 closes. 2*sides per profile step. */
  lathe(a, axis, profile, sides, hex, { hexes = null } = {}) {
    const w = norm(axis), [u, v] = frame(w), k = 1 / UV_TILE;
    for (let q = 0; q < profile.length - 1; q++) {
      const [r0, h0] = profile[q], [r1, h1] = profile[q + 1], l = Math.hypot(r1 - r0, h1 - h0) || 1, nr = (h1 - h0) / l, nh = -(r1 - r0) / l, s0 = this.p.length / 3, hx = hexes ? hexes[q] : hex;
      for (let j = 0; j <= sides; j++) {
        const t = j / sides * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = [0, 1, 2].map(z => u[z] * c + v[z] * s), n = e.map((x, z) => x * nr + w[z] * nh);
        for (const [r, h] of [[r0, h0], [r1, h1]]) this.vert(a[0] + e[0] * r + w[0] * h, a[1] + e[1] * r + w[1] * h, a[2] + e[2] * r + w[2] * h, ...n, hx, j / sides, h * k);
      }
      for (let j = 0; j < sides; j++) { const z = s0 + j * 2; if (r0 > 0) this.i.push(z, z + 2, r1 > 0 ? z + 3 : z + 1); if (r1 > 0) this.i.push(z, z + 3, z + 1); }
    }
    return this;
  }
  /** Rolled steel member between two points. type (triangles without caps + caps): 'I' (24+12) | 'L' (12+8) | 'C' (16+12) | 'flat' (8+4, solid bar b x t).
   *  h: depth, b: flange width, t: thickness. For horizontal members depth is vertical; `roll` turns the section about its axis. */
  steel(a, b, type, h, bf, t, hex, { roll = 0, caps = true } = {}) {
    const w = norm(sub(b, a)), [u, v] = frame(w, roll), x = bf / 2, y = h / 2, m = t / 2;
    const O = { I: [[-x, -y], [x, -y], [x, -y + t], [m, -y + t], [m, y - t], [x, y - t], [x, y], [-x, y], [-x, y - t], [-m, y - t], [-m, -y + t], [-x, -y + t]],
      L: [[-x, -y], [x, -y], [x, -y + t], [-x + t, -y + t], [-x + t, y], [-x, y]], C: [[-x, -y], [x, -y], [x, -y + t], [-x + t, -y + t], [-x + t, y - t], [x, y - t], [x, y], [-x, y]],
      flat: [[-x, -m], [x, -m], [x, m], [-x, m]] }[type];
    const P = (o, q) => [0, 1, 2].map(j => o[j] + u[j] * q[0] + v[j] * q[1]), N = O.length;
    for (let j = 0; j < N; j++) { const q = O[j], r = O[(j + 1) % N]; this.quad(P(a, q), P(a, r), P(b, r), P(b, q), hex); }
    if (caps) { // rectangles covering the section, both ends
      const R = type === 'I' ? [[-x, -y, x, -y + t], [-m, -y + t, m, y - t], [-x, y - t, x, y]] : type === 'L' ? [[-x, -y, x, -y + t], [-x, -y + t, -x + t, y]] : type === 'C' ? [[-x, -y, x, -y + t], [-x, -y + t, -x + t, y - t], [-x, y - t, x, y]] : [[-x, -m, x, m]];
      for (const [x0, y0, x1, y1] of R) { this.quad(P(b, [x0, y0]), P(b, [x1, y0]), P(b, [x1, y1]), P(b, [x0, y1]), hex); this.quad(P(a, [x1, y0]), P(a, [x0, y0]), P(a, [x0, y1]), P(a, [x1, y1]), hex); }
    }
    return this;
  }
  /** Appends a copy of another Geo moved by (x, y, z), turned ry about Y, scaled s. */
  add(g, x = 0, y = 0, z = 0, ry = 0, s = 1) {
    const C = Math.cos(ry), S = Math.sin(ry), o = this.p.length / 3;
    for (let j = 0; j < g.p.length; j += 3) {
      const a = g.p[j], b = g.p[j + 1], c = g.p[j + 2], n = g.n[j], e = g.n[j + 2];
      this.p.push(x + (a * C + c * S) * s, y + b * s, z + (-a * S + c * C) * s); this.n.push(n * C + e * S, g.n[j + 1], -n * S + e * C);
    }
    for (const q of g.c) this.c.push(q); for (const q of g.t) this.t.push(q); for (const q of g.i) this.i.push(q + o);
    return this;
  }
  /** Multiplies vertex colours by fn(x, y, z, nx, ny, nz) -> number or [r, g, b]: dust near the ground, streaks, shade under lids. */
  tone(fn) {
    for (let j = 0; j < this.p.length; j += 3) { const k = fn(this.p[j], this.p[j + 1], this.p[j + 2], this.n[j], this.n[j + 1], this.n[j + 2]), a = Array.isArray(k) ? k : [k, k, k]; for (let q = 0; q < 3; q++) this.c[j + q] = Math.min(1, this.c[j + q] * a[q]); }
    return this;
  }
  build(THREE) {
    const g = new THREE.BufferGeometry(), nv = this.p.length / 3, col = new Uint16Array(this.c.length), nor = new Int8Array(this.n.length);
    for (let j = 0; j < col.length; j++) { col[j] = Math.round(this.c[j] * 65535); nor[j] = Math.round(this.n[j] * 127); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.t), 2));
    g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  }
}

/** Canvas texture helper: draw(g2d, size). 512 at most, 256 on phones. */
export function canvasTexture(ctx, draw, { size = 512, srgb = true, repeat = true, aniso = 8 } = {}) {
  const { THREE } = ctx, s = ctx.isPhone ? Math.min(256, size) : size, c = document.createElement('canvas'); c.width = c.height = s;
  draw(c.getContext('2d'), s);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = ctx.isPhone ? 4 : aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

const cache = new WeakMap();
/** Memoises anything (materials, textures) per THREE + phone flag, so items share it. */
export function shared(ctx, key, make) {
  let m = cache.get(ctx.THREE); if (!m) cache.set(ctx.THREE, m = new Map());
  const k = key + (ctx.isPhone ? ':p' : ''); if (!m.has(k)) m.set(k, make()); return m.get(k);
}

/** Near-white wear map (soft uneven dust from periodic value noise, very faint runs), multiplied over the vertex colours. Tileable. */
function wearMap(ctx) {
  return canvasTexture(ctx, (g, s) => {
    const r = rng(77), oct = [[3, 0.5], [7, 0.3], [17, 0.2]].map(([n, a]) => ({ n, a, v: Float32Array.from({ length: n * n }, () => r()) }));
    const img = g.createImageData(s, s), d = img.data, S = t => t * t * (3 - 2 * t);
    for (let y = 0, k = 0; y < s; y++) for (let x = 0; x < s; x++, k += 4) {
      let q = 0;
      for (const { n, a, v } of oct) { const fx = x / s * n, fy = y / s * n, i = fx | 0, j = fy | 0, u = S(fx - i), w = S(fy - j), i1 = (i + 1) % n, j1 = ((j + 1) % n) * n, j0 = j * n; q += a * ((v[j0 + i] * (1 - u) + v[j0 + i1] * u) * (1 - w) + (v[j1 + i] * (1 - u) + v[j1 + i1] * u) * w); }
      const e = 1 - 0.13 * q + (r() - 0.5) * 0.012; d[k] = 250 * e; d[k + 1] = 248 * (e - 0.012 * q); d[k + 2] = 245 * (e - 0.035 * q); d[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    for (let i = 0; i < 34; i++) { const x = r() * s, l = (0.08 + r() * 0.22) * s, y = r() * (s - l), e = g.createLinearGradient(0, y, 0, y + l); e.addColorStop(0, 'rgba(110,96,80,0)'); e.addColorStop(0.25, `rgba(110,96,80,${0.02 + r() * 0.035})`); e.addColorStop(1, 'rgba(110,96,80,0)'); g.fillStyle = e; g.fillRect(x, y, 1 + r() * s / 90, l); }
  }, { size: 256 });
}

/** The one opaque material of the electrical kit: vertex colour x wear map. Lambert without the map for low detail. */
export function paint(ctx, detail = 'high') {
  const { THREE } = ctx;
  return detail === 'low'
    ? shared(ctx, 'paint-low', () => new THREE.MeshStandardMaterial({ name: 'electrical-paint-low', vertexColors: true, color: new THREE.Color(0.87, 0.85, 0.8) })) // average of the wear map and the metalness it stands in for
    : shared(ctx, 'paint', () => new THREE.MeshStandardMaterial({ name: 'electrical-paint', vertexColors: true, map: wearMap(ctx), roughness: 0.6, metalness: 0.12 }));
}

/** Wraps up a finished item from {name: {geo, material, castShadow, receiveShadow}}. Empty parts are dropped. */
export function finish(ctx, name, parts, size) {
  const out = []; let tris = 0;
  for (const [n, p] of Object.entries(parts)) { if (!p || !p.geo.i.length) continue; tris += p.geo.tris; out.push({ name: n, geometry: p.geo.build(ctx.THREE), material: p.material, castShadow: p.castShadow !== false, receiveShadow: p.receiveShadow !== false }); }
  return { name, parts: out, size, tris };
}

/** Colours sampled from the site stills and usual Indian practice (sRGB). */
export const TONE = {
  galv: 0xa9adad, galvDark: 0x868b8c, steelGrey: 0x7d8486, txGrey: 0x7e8689, txDark: 0x5f686b, porcelain: 0x4c2d20, porcelainLight: 0x6a4230,
  conductor: 0x9a9c9b, concrete: 0xb0aaa0, plinth: 0xa59e93, black: 0x24272a, rubber: 0x303335, primerRust: 0x7a4634, rust: 0x6d4a37, silver: 0xa7a59f,
  acWhite: 0xe4e4de, acShadow: 0xb9bab5, enclosure: 0xcfcdc2, copper: 0x86644c, earthStrip: 0x8b8d8a, dangerYellow: 0xc4a03a, dangerRed: 0x8f382d,
};
