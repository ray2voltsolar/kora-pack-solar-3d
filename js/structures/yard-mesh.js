// Shared helpers of the yard builders. Everything is built in the BUILDING frame group: local X = u, Y = up, Z = -v.
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** (u, v, height) -> local point of the building-frame group. */
export const at = (u, v, y) => [u, y, -v];
export const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

export function makeMesh(ctx, name, geometry, material, { cast = true, label = null } = {}) {
  const mesh = new ctx.THREE.Mesh(geometry, material);
  mesh.name = name; mesh.castShadow = cast; mesh.receiveShadow = true;
  if (label) mesh.userData = { kind: 'yard', label };
  return mesh;
}
/** One geometry from kit items (moved to their places) and hand-built geometry; all come from the same kit vertex format. */
export function merged(parts) {
  const geometry = parts.length > 1 ? mergeGeometries(parts) : parts[0];
  if (geometry !== parts[0]) parts.forEach((p) => p.dispose());
  geometry.computeBoundingBox(); geometry.computeBoundingSphere();
  return geometry;
}
export const triangles = (mesh) => mesh.geometry.index.count / 3;

/** Hanging conductor between two points. */
export function wire(g, a, b, drop, { r = 0.012, n = 5, sides = 3, color = 0x4d5153 } = {}) {
  g.path(Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = mix(a, b, t); p[1] -= 4 * drop * t * (1 - t); return p; }), r, sides, color);
}

const SHEET_TILE = 2;   // metres per repeat of the ribbed-sheet texture
/** Ribbed sheet on a flat quad (a, b, c, d counter-clockwise from outside); the ribs run from a towards d. */
export function sheet(g, a, b, c, d, color) {
  const e = b.map((x, i) => x - a[i]), l = Math.hypot(...e), k = e.map((x) => x / l), up = d.map((x, i) => x - a[i]);
  const along = up[0] * k[0] + up[1] * k[1] + up[2] * k[2], f = up.map((x, i) => x - along * k[i]), h = Math.hypot(...f);
  const uv = (p) => { const q = p.map((x, i) => x - a[i]); return [(q[0] * k[0] + q[1] * k[1] + q[2] * k[2]) / SHEET_TILE, (q[0] * f[0] + q[1] * f[1] + q[2] * f[2]) / h / SHEET_TILE]; };
  g.quad(a, b, c, d, color, [a, b, c, d].map(uv));
}
/** Sheet roof on four top corners (counter-clockwise from above, ribs from edge ab to edge dc) with a dark cut edge; `ribs` gives it a real profile. */
export function sheetRoof(g, [a, b, c, d], color, { ribs = false, edge = 0x40474a, under = 0x6f7371, thick = 0.035 } = {}) {
  const low = (p, h = -thick) => [p[0], p[1] + h, p[2]];
  sheet(g, low(b), low(a), low(d), low(c), under);
  const l = Math.hypot(...b.map((x, i) => x - a[i])), n = ribs ? Math.round(l / 0.25) : 0, stops = [[0, 0]];
  for (let i = 0; i < n; i++) for (const [t, h] of [[0.34, 0], [0.44, 0.032], [0.6, 0.032], [0.7, 0]]) stops.push([(i + t) / n, h]);
  stops.push([1, 0]);
  for (let i = 1; i < stops.length; i++) {
    const [[t0, h0], [t1, h1]] = [stops[i - 1], stops[i]], p = (q, r, t, h) => low(mix(q, r, t), h);
    const [a0, a1, d0, d1] = [p(a, b, t0, h0), p(a, b, t1, h1), p(d, c, t0, h0), p(d, c, t1, h1)];
    if (ribs) g.quad(a0, a1, d1, d0, color, [a0, a1, d1, d0].map(() => [0.02, 0.5])); else sheet(g, a0, a1, d1, d0, color);
    g.quad(low(mix(a, b, t0)), low(mix(a, b, t1)), a1, a0, edge);
    g.quad(low(mix(d, c, t1)), low(mix(d, c, t0)), d0, d1, edge);
  }
  g.quad(low(b), low(c), c, b, edge); g.quad(low(d), low(a), a, d, edge);
}
