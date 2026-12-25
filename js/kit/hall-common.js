// Shared geometry builder and materials of the production-hall kit (hall-*.js). Metres, Y up.
export function rng(seed = 1) { // mulberry32
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Merges primitives into one indexed geometry with vertex colours. Colours are sRGB hex numbers.
// opts common to all primitives: ao: [bottom, top] brightness over the primitive's own height, uv: [u0,v0,u1,v1] atlas rect
// per face (default: planar UVs in metres / tile).
export class Builder {
  constructor(THREE, { tile = 1 } = {}) {
    this.T = THREE; this.tile = tile; this.p = []; this.n = []; this.t = []; this.c = []; this.i = [];
    this.stack = []; this.m = null; this.nm = null; this.cc = new Map();
    this.v = new THREE.Vector3(); this.w = new THREE.Vector3();
  }
  get tris() { return this.i.length / 3; }
  col(hex) { let c = this.cc.get(hex); if (!c) { const k = new this.T.Color(hex); c = [k.r, k.g, k.b]; this.cc.set(hex, c); } return c; }
  // Local transform for everything added until pop(): at(x,y,z, rx,ry,rz)
  at(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const T = this.T, m = new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
    this.stack.push(this.m); this.m = this.m ? this.m.clone().multiply(m) : m; this.nm = new T.Matrix3().getNormalMatrix(this.m); return this;
  }
  pop() { this.m = this.stack.pop() || null; this.nm = this.m ? new this.T.Matrix3().getNormalMatrix(this.m) : null; return this; }
  vert(x, y, z, nx, ny, nz, u, v, hex, shade = 1) {
    const a = this.v.set(x, y, z), b = this.w.set(nx, ny, nz);
    if (this.m) { a.applyMatrix4(this.m); b.applyMatrix3(this.nm).normalize(); }
    this.p.push(a.x, a.y, a.z); this.n.push(b.x, b.y, b.z); this.t.push(u, v);
    const c = this.col(hex); this.c.push(c[0] * shade, c[1] * shade, c[2] * shade);
    return this.p.length / 3 - 1;
  }
  // Four corners counter-clockwise seen from outside; shade: one number or four.
  quad(a, b, c, d, hex, { uv, shade = 1, both = false } = {}) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1; n = n.map(q => q / l);
    const s = Array.isArray(shade) ? shade : [shade, shade, shade, shade], le = Math.hypot(...e) / this.tile, lf = Math.hypot(...f) / this.tile;
    const r = uv || [0, 0, le, lf], q = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
    const k = [a, b, c, d].map((o, j) => this.vert(o[0], o[1], o[2], n[0], n[1], n[2], q[j][0], q[j][1], hex, s[j]));
    this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
    if (both) this.quad(d, c, b, a, hex, { uv, shade: [s[3], s[2], s[1], s[0]] });
    return this;
  }
  // Box: x,z centre, y BOTTOM. faces: subset of 'xXyYzZ' (lower case = negative side). bevel > 0: rounded edges, 44 triangles.
  box(x, y, z, w, h, d, hex, { faces = 'xXyYzZ', ao, uv, bevel = 0 } = {}) {
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y, y1 = y + h, z0 = z - d / 2, z1 = z + d / 2, sh = ao || [1, 1], b = Math.min(bevel, w / 2, h / 2, d / 2);
    const F = {
      z: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]], Z: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]],
      x: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]], X: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]],
      Y: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]], y: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]],
    };
    const at = {}, key = (o) => (o[0] > x ? 4 : 0) + (o[1] > y + h / 2 ? 2 : 0) + (o[2] > z ? 1 : 0);
    for (const f of b ? 'xXyYzZ' : faces) {
      const q = F[f], n = q[4], ax = n[0] ? 0 : n[1] ? 1 : 2, dim = ax === 0 ? [d, h] : ax === 1 ? [w, d] : [w, h];
      const r = uv || [0, 0, dim[0] / this.tile, dim[1] / this.tile], U = [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
      const k = q.slice(0, 4).map((o, j) => {
        const g = o.map((e, i) => (i === ax || !b ? e : e + (e > [x, y + h / 2, z][i] ? -b : b)));
        const id = this.vert(g[0], g[1], g[2], n[0], n[1], n[2], U[j][0], U[j][1], hex, o[1] > y + h / 2 ? sh[1] : sh[0]);
        if (b) at[f + key(o)] = id; return id;
      });
      this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
    }
    if (b) {
      const tri = (i, j, k, o) => { // orient outward from the box centre
        const P = (e) => [this.p[e * 3], this.p[e * 3 + 1], this.p[e * 3 + 2]], A = P(i), B = P(j), C = P(k);
        const e = B.map((q, s) => q - A[s]), f = C.map((q, s) => q - A[s]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
        const N = [0, 1, 2].map(s => this.n[i * 3 + s] + this.n[j * 3 + s] + this.n[k * 3 + s]);
        if (n[0] * N[0] + n[1] * N[1] + n[2] * N[2] < 0) this.i.push(i, k, j); else this.i.push(i, j, k);
      };
      const S = { x: 'x', X: 'X', y: 'y', Y: 'Y', z: 'z', Z: 'Z' }, sx = ['x', 'X'], sy = ['y', 'Y'], sz = ['z', 'Z'];
      const id = (f, i, j, k) => at[S[f] + (i * 4 + j * 2 + k)];
      for (const i of [0, 1]) for (const j of [0, 1]) {
        tri(id(sx[i], i, j, 0), id(sy[j], i, j, 0), id(sy[j], i, j, 1)); tri(id(sx[i], i, j, 0), id(sy[j], i, j, 1), id(sx[i], i, j, 1));
        tri(id(sx[i], i, 0, j), id(sz[j], i, 0, j), id(sz[j], i, 1, j)); tri(id(sx[i], i, 0, j), id(sz[j], i, 1, j), id(sx[i], i, 1, j));
        tri(id(sy[i], 0, i, j), id(sz[j], 0, i, j), id(sz[j], 1, i, j)); tri(id(sy[i], 0, i, j), id(sz[j], 1, i, j), id(sy[i], 1, i, j));
        for (const k of [0, 1]) tri(id(sx[i], i, j, k), id(sy[j], i, j, k), id(sz[k], i, j, k));
      }
    }
    return this;
  }
  // Round bar or tapered cylinder between two points. caps: true | false. 2*seg triangles without caps, 4*seg-4 with.
  cyl(a, b, r, hex, { seg = 10, caps = true, r2 = r, shade = 1 } = {}) {
    const T = this.T, d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(); d.divideScalar(len || 1);
    const u = new T.Vector3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(), v = d.clone().cross(u), k = (r - r2) / (len || 1), base = this.p.length / 3;
    for (let s = 0; s <= seg; s++) {
      const q = s / seg * Math.PI * 2, c = Math.cos(q), n = Math.sin(q), X = u.x * c + v.x * n, Y = u.y * c + v.y * n, Z = u.z * c + v.z * n;
      this.vert(a[0] + X * r, a[1] + Y * r, a[2] + Z * r, X + d.x * k, Y + d.y * k, Z + d.z * k, s / seg, 0, hex, shade);
      this.vert(b[0] + X * r2, b[1] + Y * r2, b[2] + Z * r2, X + d.x * k, Y + d.y * k, Z + d.z * k, s / seg, len / this.tile, hex, shade);
    }
    for (let s = 0; s < seg; s++) { const o = base + s * 2; this.i.push(o, o + 2, o + 3, o, o + 3, o + 1); }
    if (caps) for (const [c, R, g] of [[a, r, -1], [b, r2, 1]]) {
      if (R < 1e-5) continue; const o = this.p.length / 3;
      for (let s = 0; s < seg; s++) { const q = s / seg * Math.PI * 2 * g, C = Math.cos(q) * R, N = Math.sin(q) * R; this.vert(c[0] + u.x * C + v.x * N, c[1] + u.y * C + v.y * N, c[2] + u.z * C + v.z * N, d.x * g, d.y * g, d.z * g, .5 + C / this.tile, .5 + N / this.tile, hex, shade); }
      for (let s = 1; s < seg - 1; s++) this.i.push(o, o + s, o + s + 1);
    }
    return this;
  }
  // Polygon in the XY plane (counter-clockwise, may be concave) extruded from z0 to z1. smooth: rounded normals between sides
  // whose angle is under `smooth` radians. sides/caps can be switched off.
  extrude(poly, z0, z1, hex, { smooth = 0, caps = true, sides = true, ao } = {}) {
    const T = this.T, N = poly.length, ys = poly.map(q => q[1]), lo = Math.min(...ys), hi = Math.max(...ys), sh = y => ao ? ao[0] + (ao[1] - ao[0]) * (y - lo) / (hi - lo || 1) : 1;
    const nor = poly.map((q, i) => { const r = poly[(i + 1) % N], dx = r[0] - q[0], dy = r[1] - q[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
    const mix = (i, j) => { const a = nor[i], b = nor[j]; if (Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1]))) > smooth) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; };
    if (sides) { let run = 0; for (let i = 0; i < N; i++) {
      const a = poly[i], b = poly[(i + 1) % N], len = Math.hypot(b[0] - a[0], b[1] - a[1]), na = mix(i, (i + N - 1) % N), nb = mix(i, (i + 1) % N), t = this.tile;
      const k = [this.vert(a[0], a[1], z1, na[0], na[1], 0, run / t, z1 / t, hex, sh(a[1])), this.vert(a[0], a[1], z0, na[0], na[1], 0, run / t, z0 / t, hex, sh(a[1])), this.vert(b[0], b[1], z0, nb[0], nb[1], 0, (run + len) / t, z0 / t, hex, sh(b[1])), this.vert(b[0], b[1], z1, nb[0], nb[1], 0, (run + len) / t, z1 / t, hex, sh(b[1]))];
      this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); run += len;
    } }
    if (caps) { const f = T.ShapeUtils.triangulateShape(poly.map(q => new T.Vector2(q[0], q[1])), []);
      for (const [z, g] of [[z1, 1], [z0, -1]]) { const o = this.p.length / 3; for (const q of poly) this.vert(q[0], q[1], z, 0, 0, g, q[0] / this.tile * g, q[1] / this.tile, hex, sh(q[1])); for (const q of f) g > 0 ? this.i.push(o + q[0], o + q[1], o + q[2]) : this.i.push(o + q[0], o + q[2], o + q[1]); } }
    return this;
  }
  geometry() {
    const T = this.T, g = new T.BufferGeometry(), F = (a, n) => new T.Float32BufferAttribute(a, n);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.t, 2)); g.setAttribute('color', F(this.c, 3));
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

// Procedural canvas texture. draw(g2d, size, random). In Node (no document) returns a plain white texture so checks can run.
export function canvasTexture(ctx, size, draw, { repeat = true, seed = 7 } = {}) {
  const T = ctx.THREE, s = ctx.isPhone || ctx.textureQuality === 'low' ? Math.min(256, size) : Math.min(512, size);
  if (typeof document === 'undefined') { const t = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; }
  const c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d'); g.scale(s / size, s / size); draw(g, size, rng(seed));
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping; t.anisotropy = 6; return t;
}

// Shared materials, one set per THREE instance. All use vertex colours.
//   paint: powder-coated or painted surfaces, faint dust mottling (UVs in metres, texture covers 2 m: use Builder tile = 2)
//   steel: bare or plated metal (kept half metallic because the scene may have no environment map)
//   glow : unlit bright surfaces (tubes, daylight through translucent sheet)
const cache = new WeakMap();
export function materials(ctx, detail = 'high') {
  const T = ctx.THREE; let all = cache.get(T); if (!all) cache.set(T, all = {});
  const lite = detail === 'low'; if (all[detail]) return all[detail];
  const dust = all.dust || (all.dust = canvasTexture(ctx, 256, (g, s, r) => {
    g.fillStyle = '#f5f5f3'; g.fillRect(0, 0, s, s);
    for (let k = 0; k < 90; k++) { // soft blotches drawn nine times so the tile wraps
      const x = r() * s, y = r() * s, q = 14 + r() * 46, a = .018 + r() * .024, dark = r() < .6;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const X = x + i * s, Y = y + j * s; if (X < -q || Y < -q || X > s + q || Y > s + q) continue; const e = g.createRadialGradient(X, Y, 0, X, Y, q); e.addColorStop(0, dark ? `rgba(116,110,98,${a})` : `rgba(255,255,255,${a * 2})`); e.addColorStop(1, 'rgba(160,150,135,0)'); g.fillStyle = e; g.fillRect(X - q, Y - q, q * 2, q * 2); }
    }
    for (let k = 0; k < 500; k++) { g.fillStyle = `rgba(90,82,70,${.02 + r() * .04})`; g.fillRect(r() * s, r() * s, 1, 1 + r() * 2); }
  }));
  const std = (o) => lite ? new T.MeshStandardMaterial({ vertexColors: true, map: o.map || null }) : new T.MeshStandardMaterial({ vertexColors: true, ...o });
  const paint = std({ map: dust, roughness: .62, metalness: .04 }), steel = std({ roughness: .36, metalness: .5 }), glow = new T.MeshBasicMaterial({ vertexColors: true, color: new T.Color(1.9, 1.9, 1.9) });
  paint.name = 'hall-paint'; steel.name = 'hall-steel'; glow.name = 'hall-glow';
  return all[detail] = { paint, steel, glow };
}

// Turns { partName: [Builder, material, shadowFlags] } into the kit contract's return value.
export function finish(name, parts, size) {
  const out = [];
  for (const [n, [b, material, o = {}]] of Object.entries(parts)) if (b.tris) out.push({ name: n, geometry: b.geometry(), material, castShadow: o.cast !== false, receiveShadow: o.receive !== false });
  return { name, parts: out, size, tris: out.reduce((s, p) => s + p.geometry.index.count / 3, 0) };
}
