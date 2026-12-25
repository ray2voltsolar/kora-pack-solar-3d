// ============================================================================
//  SOLAR — small geometry helpers: frame conversion, a quad writer and the module's instance matrix.
// ============================================================================
import * as THREE from 'three';

/** plan [x, y, z] -> world Vector3 (positions and directions) */
export const W = (p) => new THREE.Vector3(p[0], p[2], -p[1]);

/** Writes flat quads into a non-indexed geometry: position, normal and any extra per-vertex attributes. */
export class Quads {
  constructor(extra = {}) { this.sizes = { position: 3, normal: 3, ...extra }; this.data = Object.fromEntries(Object.keys(this.sizes).map((k) => [k, []])); }
  /** Corners in ring order; the winding follows `n`. `extra` = { name: value for all corners | (corner index) => value }. */
  quad(corners, n, extra = {}) {
    const [a, b, c] = corners, e1 = b.map((x, i) => x - a[i]), e2 = c.map((x, i) => x - a[i]);
    const facing = (e1[1] * e2[2] - e1[2] * e2[1]) * n[0] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[2];
    for (const i of facing > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
      this.data.position.push(...corners[i]); this.data.normal.push(...n);
      for (const k in extra) this.data[k].push(...(typeof extra[k] === 'function' ? extra[k](i) : extra[k]));
    }
    return this;
  }
  /** Axis-aligned box from `lo` to `hi`; `faces` names the sides to draw: x X y Y z Z (capital = positive side). */
  box(lo, hi, faces, extra) {
    for (const f of faces) {
      const axis = 'xyz'.indexOf(f.toLowerCase()), up = f < 'a', [j, k] = [(axis + 1) % 3, (axis + 2) % 3], n = [0, 0, 0];
      n[axis] = up ? 1 : -1;
      this.quad([[lo, lo], [hi, lo], [hi, hi], [lo, hi]].map(([p, q]) => { const c = []; c[axis] = (up ? hi : lo)[axis]; c[j] = p[j]; c[k] = q[k]; return c; }), n, extra);
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    for (const k in this.data) g.setAttribute(k, new THREE.Float32BufferAttribute(this.data[k], this.sizes[k]));
    return g;
  }
}

/** Answers whether a module of the same plane covers the point (s, t) of row `row`: (module, row, s, t) => boolean. */
export function coverage(modules) {
  const rows = new Map();
  for (const m of modules) { const k = `${m.plane}/${m.row}`; if (!rows.has(k)) rows.set(k, []); rows.get(k).push(m); }
  return (m, row, s, t) => (rows.get(`${m.plane}/${row}`) || []).some((o) => s > o.s0 && s < o.s1 && t > o.t0 && t < o.t1);
}

/** Module axes: X = across the short side, Y = normal, Z = along the long side; origin = centre of the top glass. */
export function moduleMatrix(m, target) {
  return (m.o === 'L' ? target.makeBasis(W(m.v), W(m.n), W(m.u)) : target.makeBasis(W(m.u), W(m.n), W(m.v).negate())).setPosition(W(m.center));
}
