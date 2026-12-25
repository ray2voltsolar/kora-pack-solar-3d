// Geometry writer and material helpers for the west side.
// Points are [d, v, z] in metres: d = distance outwards from the west wall (u = wall - d), v and z as in the BUILDING frame.
// Faces are wound towards `out`, given in the same axes; colours are linear [r, g, b] or a function of the point.
export class WestWriter {
  constructor(THREE, wallU, plainUV = [0, 0]) { Object.assign(this, { THREE, wallU, plainUV, pos: [], nrm: [], uv: [], col: [] }); }

  // Convex polygon, flat-shaded unless `normal(p)` is given.
  face(points, out, { uv, colour, normal } = {}) {
    const P = points.map(([d, v, z]) => [this.wallU - d, z, -v]), turn = ([d, v, z]) => [-d, z, -v], o = turn(out);
    const e = [0, 1, 2].map((i) => P[1][i] - P[0][i]), f = [0, 1, 2].map((i) => P[2][i] - P[0][i]);
    let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const flip = n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0, k = (flip ? -1 : 1) / Math.hypot(...n);
    n = n.map((x) => x * k);
    for (let i = 1; i + 1 < P.length; i++) {
      for (const j of flip ? [0, i + 1, i] : [0, i, i + 1]) {
        const p = points[j];
        this.pos.push(...P[j]);
        this.nrm.push(...(normal ? turn(normal(p)) : n));
        this.uv.push(...(uv ? uv(p) : this.plainUV));
        this.col.push(...(typeof colour === 'function' ? colour(p) : colour));
      }
    }
  }

  // Axis-aligned box; `skip` names the faces to leave out: d, D, v, V, z, Z (lower case = low side, d = towards the wall).
  box([d0, v0, z0], [d1, v1, z1], opts, skip = '') {
    const faces = {
      d: [[[d0, v0, z0], [d0, v1, z0], [d0, v1, z1], [d0, v0, z1]], [-1, 0, 0]], D: [[[d1, v0, z0], [d1, v1, z0], [d1, v1, z1], [d1, v0, z1]], [1, 0, 0]],
      v: [[[d0, v0, z0], [d1, v0, z0], [d1, v0, z1], [d0, v0, z1]], [0, -1, 0]], V: [[[d0, v1, z0], [d1, v1, z0], [d1, v1, z1], [d0, v1, z1]], [0, 1, 0]],
      z: [[[d0, v0, z0], [d1, v0, z0], [d1, v1, z0], [d0, v1, z0]], [0, 0, -1]], Z: [[[d0, v0, z1], [d1, v0, z1], [d1, v1, z1], [d0, v1, z1]], [0, 0, 1]],
    };
    for (const key in faces) if (!skip.includes(key)) this.face(...faces[key], opts);
  }

  // Round pipe along a polyline with mitred joints; `mouth` colours the closed far end.
  tube(path, radius, sides, colour, mouth) {
    const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); }, along = (a, b, k) => a.map((x, i) => x + b[i] * k);
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    let side = null;
    const rings = path.map((p, i) => {
      const a = i ? unit(sub(p, path[i - 1])) : null, b = i + 1 < path.length ? unit(sub(path[i + 1], p)) : null;
      const t = a && b ? unit(along(a, b, 1)) : a || b, stretch = a && b ? 1 / Math.max(0.5, dot(t, a)) - 1 : 0, bend = stretch > 0.001 ? unit(sub(b, a)) : null;
      side ??= Math.abs(t[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
      const x = side = unit(along(side, t, -dot(side, t))), y = cross(t, x);
      return Array.from({ length: sides }, (_, j) => {
        const f = (j + 0.5) / sides * Math.PI * 2, n = x.map((c, q) => c * Math.cos(f) + y[q] * Math.sin(f));
        return along(p, bend ? along(n, bend, dot(n, bend) * stretch) : n, radius).concat([n]);
      });
    });
    for (let i = 1; i < rings.length; i++) {
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides, quad = [rings[i - 1][j], rings[i - 1][k], rings[i][k], rings[i][j]];
        this.face(quad, along(quad[0][3], quad[1][3], 1), { colour, normal: (p) => p[3] });
      }
    }
    if (mouth) this.face(rings.at(-1), sub(path.at(-1), path.at(-2)), { colour: mouth });
  }

  get tris() { return this.pos.length / 9; }

  geometry() {
    const g = new this.THREE.BufferGeometry();
    for (const [name, values, size] of [['position', this.pos, 3], ['normal', this.nrm, 3], ['uv', this.uv, 2], ['color', this.col, 3]]) {
      g.setAttribute(name, new this.THREE.Float32BufferAttribute(values, size));
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

export const scale = (tone, k) => tone.map((t, i) => t * (Array.isArray(k) ? k[i] : k));
export const linear = (THREE, css, gain = 1) => scale(new THREE.Color(css).toArray(), gain);
// Repeatable value 0..1 for the number n.
export const hash = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

// A kit surface with vertex colours: the textures stay shared, the shader patch is carried over to the copy.
// `tint(css)` is the vertex colour that turns the mean colour of the texture into the named colour.
export function kitSurface(THREE, kit, props) {
  const { material: source, tileMetres: tile } = kit, material = source.clone(), { data } = source.map.image, c = new THREE.Color(), mean = [0, 0, 0];
  material.onBeforeCompile = source.onBeforeCompile;
  material.customProgramCacheKey = source.customProgramCacheKey;
  Object.assign(material, { vertexColors: true, ...props });
  let count = 0;
  for (let i = 0; i < data.length; i += 4 * 61, count++) c.setRGB(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, THREE.SRGBColorSpace).toArray().forEach((x, k) => { mean[k] += x; });
  return { material, tile, tint: (css, gain = 1) => linear(THREE, css).map((t, k) => t * gain * count / mean[k]) };
}
