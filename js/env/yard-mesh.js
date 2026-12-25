// ============================================================================
//  YARD geometry: flat polygons draped over the levels of the yard, and kerbs swept along a line. BUILDING frame in, local
//  coordinates of site.buildingFrame() out (X = u, Y = up, Z = -v). Everything is cut at the same lines of v and u where the
//  ground climbs, so paving, earth and kerbs stay parallel to each other without steps.
// ============================================================================
const STEP = 2;                                                            // m between cut lines on climbing ground
const lines = (a, b) => Array.from({ length: Math.round((b - a) / STEP) + 1 }, (_, i) => a + i * STEP);
const RISE = lines(72, 136), RAMP_V = lines(52, 80), RAMP_U = lines(-54, -38);

/** Where the ground is flat a polygon stays in large pieces; the cells below cover the climbing parts. */
function cells() {
  const far = 1e3, out = [[-far, -far, far, 52], [-38, 52, far, 72], [-far, 52, -54, 72]], strip = (us, vs) => {
    for (let i = 1; i < us.length; i++) for (let j = 1; j < vs.length; j++) out.push([us[i - 1], vs[j - 1], us[i], vs[j]]);
  };
  strip(RAMP_U, RAMP_V.filter((v) => v <= 72));
  strip([-far, ...RAMP_U, far], RISE.filter((v) => v <= 80));
  strip([-far, far], [...RISE.filter((v) => v >= 80), far]);
  return out;
}
const CELLS = cells();

// Keeps the part of a convex polygon where sign * (p[axis] - at) >= 0.
function clip(poly, axis, at, sign) {
  const out = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], da = sign * (a[axis] - at), db = sign * (b[axis] - at);
    if (da >= 0) out.push(a);
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db), p = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; p[axis] = at; out.push(p); }
  }
  return out;
}

export class Sheet {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.i = []; }
  get tris() { return this.i.length / 3; }
  vert(u, v, z, n, uv, c) { this.p.push(u, z, -v); this.n.push(n[0], n[2], -n[1]); this.t.push(uv[0], uv[1]); this.c.push(...c); return this.p.length / 3 - 1; }

  /** A polygon [[u, v]..] with optional holes on the ground level(u, v) + h. uv(u, v) in texture repeats. */
  lay(THREE, polygon, { level, h = 0, uv, color = [1, 1, 1], holes = [] }) {
    const V = (r) => r.map(([u, v]) => new THREE.Vector2(u, v)), ring = V(polygon), inner = holes.map(V);
    if (THREE.ShapeUtils.isClockWise(ring)) ring.reverse();
    for (const r of inner) if (!THREE.ShapeUtils.isClockWise(r)) r.reverse();
    const all = [ring, ...inner].flat();
    for (const f of THREE.ShapeUtils.triangulateShape(ring, inner)) {
      const tri = f.map((k) => [all[k].x, all[k].y]), box = [0, 1].map((k) => [Math.min(...tri.map((p) => p[k])), Math.max(...tri.map((p) => p[k]))]);
      for (const [u0, v0, u1, v1] of CELLS) {
        if (box[0][1] <= u0 || box[0][0] >= u1 || box[1][1] <= v0 || box[1][0] >= v1) continue;
        const piece = clip(clip(clip(clip(tri, 0, u0, 1), 0, u1, -1), 1, v0, 1), 1, v1, -1);
        if (piece.length < 3) continue;
        const ids = piece.map(([u, v]) => {
          const du = (level(u + 0.5, v) - level(u - 0.5, v)), dv = (level(u, v + 0.5) - level(u, v - 0.5)), k = 1 / Math.hypot(du, dv, 1);
          return this.vert(u, v, level(u, v) + h, [-du * k, -dv * k, k], uv(u, v), color);
        });
        for (let j = 2; j < ids.length; j++) this.i.push(ids[0], ids[j - 1], ids[j]);
      }
    }
    return this;
  }

  /**
   * Sweeps a profile along a line. line: [[u, v, r?]..] is the edge of the paving, r the corner radius; profile: [[d, z, colour]..]
   * from the paving side over the top to the far side, d metres to the RIGHT of the direction of travel. stone(i): tone of stone i.
   */
  sweep(line, profile, { level, step = 0, closed = false, stone = () => 1 }) {
    const pts = subdivide(rounded(line, closed), step, closed), count = pts.length, spans = closed ? count : count - 1;
    const dir = (a, b) => { const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); return [d[0] / l, d[1] / l]; };
    const rings = pts.map((p, i) => {
      const before = i || closed ? dir(pts[(i + count - 1) % count], p) : null, after = i < count - 1 || closed ? dir(p, pts[(i + 1) % count]) : null;
      const a = before || after, b = after || before, m = [a[1] + b[1], -(a[0] + b[0])], k = 2 / (m[0] ** 2 + m[1] ** 2);      // mitre: right-hand normal, stretched at corners
      return profile.map(([d, z]) => { const q = [p[0] + m[0] * k * d, p[1] + m[1] * k * d]; return [...q, level(...p) + z]; });
    });
    let along = 0;
    for (let i = 0; i < spans; i++) {
      const A = rings[i], B = rings[(i + 1) % count], t = dir(pts[i], pts[(i + 1) % count]), right = [t[1], -t[0]], tone = stone(i);
      const next = along + Math.hypot(pts[(i + 1) % count][0] - pts[i][0], pts[(i + 1) % count][1] - pts[i][1]);
      let across = 0.12;
      for (let j = 1; j < profile.length; j++) {
        const [d0, z0, c0] = profile[j - 1], [d1, z1, c1] = profile[j], w = Math.hypot(d1 - d0, z1 - z0), n = [(z0 - z1) / w * right[0], (z0 - z1) / w * right[1], (d1 - d0) / w];
        const paint = (c) => c.map((x) => x * tone);
        const ids = [[A[j - 1], along, across, c0], [B[j - 1], next, across, c0], [B[j], next, across + w, c1], [A[j], along, across + w, c1]]
          .map(([q, s, a, c]) => this.vert(q[0], q[1], q[2], n, [s, a], paint(c)));
        this.i.push(ids[0], ids[2], ids[1], ids[0], ids[3], ids[2]);
        across += w;
      }
      along = next;
    }
    if (!closed) for (const [ring, s, a, b] of [[rings[0], -1, pts[0], pts[1]], [rings[count - 1], 1, pts[count - 2], pts[count - 1]]]) {
      const t = dir(a, b), ids = ring.map((q, j) => this.vert(q[0], q[1], q[2], [t[0] * s, t[1] * s, 0], [0.3 + profile[j][0], 0.3 + profile[j][1]], profile[j][2]));
      for (let j = 2; j < ids.length; j++) this.i.push(ids[0], ids[s > 0 ? j - 1 : j], ids[s > 0 ? j : j - 1]);
    }
    return this;
  }

  build(THREE, name, material) {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.t, 2)); g.setAttribute('color', f(this.c, 3));
    g.setIndex(this.i); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material); mesh.name = name; mesh.receiveShadow = true;
    return mesh;
  }
}

// Replaces the corners that carry a radius by short arcs (quadratic curves are close enough at these sizes).
export function rounded(line, closed = false) {
  const out = [];
  line.forEach((p, i) => {
    if (!p[2] || (!closed && (i === 0 || i === line.length - 1))) { out.push([p[0], p[1]]); return; }
    const a = line[(i + line.length - 1) % line.length], b = line[(i + 1) % line.length];
    const toward = (q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.min(p[2], l * 0.49) / l; return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; };
    const s = toward(a), e = toward(b), n = Math.max(3, Math.min(8, Math.round(p[2] * 2)));
    for (let k = 0; k <= n; k++) { const t = k / n; out.push([0, 1].map((x) => (1 - t) ** 2 * s[x] + 2 * t * (1 - t) * p[x] + t * t * e[x])); }
  });
  return out;
}

// Extra points on climbing ground (every STEP metres) and, with step, one per kerb stone.
function subdivide(pts, step, closed) {
  const out = [];
  for (let i = 0; i < pts.length - (closed ? 0 : 1); i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const climbs = Math.max(a[1], b[1]) > 72 || (Math.min(a[0], b[0]) < -38 && Math.max(a[1], b[1]) > 52);
    const n = Math.max(1, Math.round(l / (step || (climbs ? STEP : l))));
    for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  if (!closed) out.push(pts[pts.length - 1]);
  return out;
}

/**
 * Grass tufts and stones, [u, v, size, kind] (kind 0 straw, 1 green, 2 stone), in one Sheet. Every blade is one triangle that
 * faces the middle of its tuft, so that front faces alone read from the air and from the ground. Normals point up: a tuft is
 * lit like the ground it stands on and never turns into a dark speck.
 */
export function scatter(spots, level, high) {
  const sheet = new Sheet(), up = [0, 0, 1], none = [0, 0];
  const TONE = [[[0.17, 0.125, 0.052], [0.31, 0.245, 0.105]], [[0.062, 0.076, 0.022], [0.135, 0.160, 0.048]]];
  let seed = 4421;
  const r = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const [u, v, size, kind] of spots) {
    const z = level(u, v), turn = r() * 6.283, tone = 0.82 + 0.36 * r();
    if (kind === 2) {                                                        // a low three-sided stone
      const top = sheet.vert(u, v, z + size * 0.75, up, none, [0.36 * tone, 0.30 * tone, 0.215 * tone]);
      const foot = [0, 1, 2].map((k) => sheet.vert(u + size * Math.cos(turn + k * 2.094), v + size * Math.sin(turn + k * 2.094), z - 0.005, up, none, [0.20 * tone, 0.155 * tone, 0.10 * tone]));
      for (let k = 0; k < 3; k++) sheet.i.push(top, foot[k], foot[(k + 1) % 3]);
      continue;
    }
    const n = high ? 7 : 5, [root, tip] = TONE[kind].map((c) => c.map((x) => x * tone));
    for (let k = 0; k < n; k++) {
      const a = turn + (k + 0.5 * r()) * 6.283 / n, cu = Math.cos(a), cv = Math.sin(a), w = size * (high ? 0.14 : 0.18), foot = size * 0.22, lean = size * (0.35 + 0.85 * r()), h = size * (0.45 + 1.05 * r());
      const b0 = sheet.vert(u + cu * foot - cv * w, v + cv * foot + cu * w, z - 0.01, up, none, root);
      const b1 = sheet.vert(u + cu * foot + cv * w, v + cv * foot - cu * w, z - 0.01, up, none, root);
      sheet.i.push(b0, b1, sheet.vert(u + cu * lean, v + cv * lean, z + h, up, none, tip));
    }
  }
  return sheet;
}

export function polylineDistance(u, v, line) {
  let d = Infinity;
  for (let i = 1; i < line.length; i++) d = Math.min(d, segmentDistance(u, v, line[i - 1], line[i]));
  return d;
}

/** Signed distance from (u, v) to a polygon, negative inside. */
export function polygonDistance(u, v, ring) {
  let d = Infinity, inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if ((ay > v) !== (by > v) && u < (bx - ax) * (v - ay) / (by - ay) + ax) inside = !inside;
    d = Math.min(d, segmentDistance(u, v, ring[i], ring[j]));
  }
  return inside ? -d : d;
}
export function segmentDistance(u, v, a, b) {
  const ex = b[0] - a[0], ey = b[1] - a[1], k = Math.min(1, Math.max(0, ((u - a[0]) * ex + (v - a[1]) * ey) / (ex * ex + ey * ey || 1)));
  return Math.hypot(u - a[0] - k * ex, v - a[1] - k * ey);
}
