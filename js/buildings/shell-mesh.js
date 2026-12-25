// Geometry writer and material helpers for the main shed.
// Points are BUILDING coordinates [u, v, z] in metres (a point may carry extra values after z for the uv callbacks);
// the geometry is uploaded in the building frame (x = u, y = z, z = -v). Faces are flat-shaded and wound towards `out`.
export class Writer {
  constructor(THREE) { this.T = THREE; this.pos = []; this.nrm = []; this.uv = []; this.glaze = []; this.col = []; }

  // Convex polygon. `out` is any vector on the visible side; colour is [r, g, b] (linear) or a function of the point.
  face(points, out, { uv, glaze, colour } = {}) {
    const [a, b, c] = points;
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
    const k = (flip ? -1 : 1) / Math.hypot(...n);
    const ring = flip ? points.slice().reverse() : points;
    for (let i = 1; i + 1 < ring.length; i++) {
      for (const p of [ring[0], ring[i], ring[i + 1]]) {
        this.pos.push(p[0], p[2], -p[1]);
        this.nrm.push(n[0] * k, n[2] * k, -n[1] * k);
        if (uv) this.uv.push(...uv(p));
        if (glaze) this.glaze.push(...glaze(p));
        if (colour) this.col.push(...(typeof colour === 'function' ? colour(p) : colour));
      }
    }
  }

  // Axis-aligned box; `skip` names the faces to leave out: u, U, v, V, z, Z (lower case = low side).
  box([u0, v0, z0], [u1, v1, z1], opts, skip = '') {
    const P = (u, v, z) => [u, v, z];
    const faces = {
      u: [[P(u0, v0, z0), P(u0, v1, z0), P(u0, v1, z1), P(u0, v0, z1)], [-1, 0, 0]],
      U: [[P(u1, v0, z0), P(u1, v1, z0), P(u1, v1, z1), P(u1, v0, z1)], [1, 0, 0]],
      v: [[P(u0, v0, z0), P(u1, v0, z0), P(u1, v0, z1), P(u0, v0, z1)], [0, -1, 0]],
      V: [[P(u0, v1, z0), P(u1, v1, z0), P(u1, v1, z1), P(u0, v1, z1)], [0, 1, 0]],
      z: [[P(u0, v0, z0), P(u1, v0, z0), P(u1, v1, z0), P(u0, v1, z0)], [0, 0, -1]],
      Z: [[P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)], [0, 0, 1]],
    };
    for (const key in faces) if (!skip.includes(key)) this.face(...faces[key], opts);
  }

  // Fold a section [[u, z], ...] along v. Each strip faces away from `ref` ([u, z] inside the section), or towards it.
  // `colours` is one colour or one per strip.
  sweep(section, v0, v1, ref, colours, towards = false) {
    for (let i = 1; i < section.length; i++) {
      const [ua, za] = section[i - 1], [ub, zb] = section[i], s = towards ? -1 : 1;
      const out = [s * ((ua + ub) / 2 - ref[0]), 0, s * ((za + zb) / 2 - ref[1])];
      this.face([[ua, v0, za], [ua, v1, za], [ub, v1, zb], [ub, v0, zb]], out,
        { colour: Array.isArray(colours[0]) ? colours[i - 1] : colours });
    }
  }

  get tris() { return this.pos.length / 9; }

  geometry() {
    const g = new this.T.BufferGeometry();
    for (const [name, values, size] of [['position', this.pos, 3], ['normal', this.nrm, 3], ['uv', this.uv, 2],
      ['glaze', this.glaze, 3], ['color', this.col, 3]]) {
      if (values.length) g.setAttribute(name, new this.T.Float32BufferAttribute(values, size));
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

// Linear [r, g, b] of a CSS colour, optionally scaled.
export function rgb(THREE, css, gain = 1) {
  const c = new THREE.Color(css);
  return [c.r * gain, c.g * gain, c.b * gain];
}

// A kit surface with this builder's own colour handling. The kit shares its materials between crews, so the
// shed works on a copy: the textures stay shared, the shader patch is carried over by hand.
export function adopt(source, props) {
  const material = source.clone();
  material.onBeforeCompile = source.onBeforeCompile;
  material.customProgramCacheKey = source.customProgramCacheKey;
  return Object.assign(material, props);
}

// Multiplier that brings the mean colour of a kit colour map to the colour named in the site data.
export function tintTo(THREE, map, css) {
  const { data } = map.image, mean = [0, 0, 0], target = new THREE.Color(css), c = new THREE.Color();
  let count = 0;
  for (let i = 0; i < data.length; i += 4 * 61, count++) {
    c.setRGB(data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, THREE.SRGBColorSpace);
    mean[0] += c.r; mean[1] += c.g; mean[2] += c.b;
  }
  return [target.r, target.g, target.b].map((t, k) => t * count / mean[k]);
}
