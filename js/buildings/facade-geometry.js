// Merged-geometry writer of the front elevation. Points are BUILDING coordinates [u, v, z] in metres; the buffers are
// written in the building frame (x = u, y = z, z = -v). Colours are linear [r, g, b].
export class Surface {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.col = []; this.idx = []; }

  // Convex polygon seen from the side `out`. `colour` is one colour or one per corner; `uv(p)` is optional.
  face(points, out, colour, uv) {
    const [a, b, c] = points, first = this.pos.length / 3;
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0, k = (flip ? -1 : 1) / (Math.hypot(...n) || 1);
    n = n.map((x) => x * k);
    points.forEach((p, i) => {
      this.pos.push(p[0], p[2], -p[1]);
      this.nrm.push(n[0], n[2], -n[1]);
      this.col.push(...(Array.isArray(colour[0]) ? colour[i] : colour));
      if (uv) this.uv.push(...uv(p));
    });
    for (let i = 1; i + 1 < points.length; i++) this.idx.push(first, first + (flip ? i + 1 : i), first + (flip ? i : i + 1));
  }

  // Smooth-shaded ground sheet from rows of { p: [u, v, z], c: colour, t: [s, t] }; every row has the same number of points.
  sheet(rows) {
    const first = this.pos.length / 3, n = rows[0].length, at = (i, j) => rows[Math.min(rows.length - 1, Math.max(0, i))][Math.min(n - 1, Math.max(0, j))].p;
    rows.forEach((row, i) => row.forEach(({ p, c, t }, j) => {
      const a = at(i + 1, j).map((x, k) => x - at(i - 1, j)[k]), b = at(i, j + 1).map((x, k) => x - at(i, j - 1)[k]);
      const m = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], k = (m[2] < 0 ? -1 : 1) / (Math.hypot(...m) || 1);
      this.pos.push(p[0], p[2], -p[1]);
      this.nrm.push(m[0] * k, m[2] * k, -m[1] * k);
      this.col.push(...c);
      this.uv.push(...t);
    }));
    for (let i = 1; i < rows.length; i++) {
      for (let j = 1; j < n; j++) {
        const q = first + i * n + j, u = q - n;                             // rows run along +u, points along +v
        this.idx.push(u - 1, q - 1, q, u - 1, q, u);
      }
    }
  }

  // Axis-aligned box; `skip` names faces to leave out: u U v V z Z (lower case = the low side).
  box([u0, v0, z0], [u1, v1, z1], colour, skip = '') {
    const at = { u: u0, U: u1, v: v0, V: v1, z: z0, Z: z1 };
    for (const [axis, key] of ['uU', 'vV', 'zZ'].flatMap((pair, i) => [[i, pair[0]], [i, pair[1]]])) {
      if (skip.includes(key)) continue;
      const x = at[key], out = [0, 0, 0];
      out[axis] = key === key.toLowerCase() ? -1 : 1;
      this.face([
        axis === 0 ? [x, v0, z0] : axis === 1 ? [u0, x, z0] : [u0, v0, x],
        axis === 0 ? [x, v1, z0] : [u1, axis === 1 ? x : v0, axis === 1 ? z0 : x],
        axis === 0 ? [x, v1, z1] : [u1, axis === 1 ? x : v1, axis === 1 ? z1 : x],
        axis === 0 ? [x, v0, z1] : [u0, axis === 1 ? x : v1, axis === 1 ? z1 : x],
      ], out, colour);
    }
  }

  // Round pipe through the points, mitred by letting each length run on by its radius.
  pipe(points, radius, colour, sides = 6) {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], d = b.map((x, k) => x - a[k]), l = Math.hypot(...d), t = d.map((x) => x / l);
      const p = Math.abs(t[2]) > 0.8 ? [1, 0, 0] : [0, 0, 1];
      let s = [t[1] * p[2] - t[2] * p[1], t[2] * p[0] - t[0] * p[2], t[0] * p[1] - t[1] * p[0]];
      s = s.map((x) => x / Math.hypot(...s));
      const w = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]];
      const ring = (q, run) => Array.from({ length: sides }, (_, j) => {
        const g = 2 * Math.PI * j / sides, c = Math.cos(g) * radius, h = Math.sin(g) * radius;
        return q.map((x, k) => x + t[k] * run + s[k] * c + w[k] * h);
      });
      const r0 = ring(a, i > 1 ? -radius * 0.7 : 0), r1 = ring(b, i + 1 < points.length ? radius * 0.7 : 0);
      for (let j = 0; j < sides; j++) {
        const m = (j + 1) % sides;
        this.face([r0[j], r0[m], r1[m], r1[j]], r0[j].map((x, k) => (x + r0[m][k]) / 2 - a[k]), colour);
      }
    }
  }

  get tris() { return this.idx.length / 3; }

  geometry(THREE) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (this.uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

export function linear(THREE, css, gain = 1) {
  const c = new THREE.Color(css);
  return [c.r * gain, c.g * gain, c.b * gain];
}

export const scale = (colour, k) => colour.map((x, i) => x * (Array.isArray(k) ? k[i] : k));

// Repeatable random number 0..1 for a whole number.
export function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// Daylight lost by the front wall under the portico roof (u 20.85 to 34.1, below 4.45 m), least at the two open ends — from photos 10, 12, 13.
export function porticoShade(u, z) {
  if (u < 20.85 || u > 34.1 || z > 4.45) return 1;
  const end = Math.max(0, (u - 30.5) / 3.6, (23.5 - u) / 2.65);
  return 0.34 + 0.24 * end * end + (z < 0.8 ? 0.08 : 0);
}
