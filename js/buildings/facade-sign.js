// The factory's name sign: a dark panel with raised letters. The letters are cut as shapes (outlines measured on the
// rectified still 9), so they are the same on every device and stay sharp at any distance.
import { linear, scale } from './facade-geometry.js';

// Points on an ellipse from angle a0 to a1 (degrees), both ends included.
const arc = (cx, cy, rx, ry, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => {
  const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
  return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
});

// Outlines [outer, ...holes]; portico.js writes its wall lettering with them too. Capitals: height 1. Lower case: x-height 1, with slab serifs. — from photo 9
export function alphabet(n) {
  const ring = (cx, cy, rx, ry, hx, hy) => [arc(cx, cy, rx, ry, 0, 360 - 360 / (4 * n), 4 * n - 1), arc(cx, cy, hx, hy, 0, 360 - 360 / (4 * n), 4 * n - 1)];
  return {
    K: [[[[0, 0], [0, 1], [0.23, 1], [0.23, 0.6], [0.5, 1], [0.77, 1], [0.44, 0.54], [0.8, 0], [0.53, 0], [0.285, 0.38], [0.23, 0.31], [0.23, 0]]]],
    O: [ring(0.525, 0.5, 0.525, 0.52, 0.295, 0.29)],
    R: [[[[0, 0], [0, 1], [0.41, 1], ...arc(0.41, 0.7, 0.3, 0.3, 80, -50, 2 * n), [0.78, 0], [0.505, 0], [0.32, 0.395], [0.23, 0.395], [0.23, 0]],
      [[0.23, 0.8], [0.39, 0.8], ...arc(0.39, 0.695, 0.105, 0.105, 60, -60, n), [0.39, 0.59], [0.23, 0.59]]]],
    A: [[[[0, 0], [0.385, 1], [0.615, 1], [1, 0], [0.75, 0], [0.675, 0.2], [0.325, 0.2], [0.25, 0]], [[0.4, 0.385], [0.6, 0.385], [0.5, 0.67]]]],
    P: [[[[0, 0], [0, 1], [0.37, 1], ...arc(0.37, 0.685, 0.315, 0.315, 80, -80, 2 * n), [0.37, 0.37], [0.23, 0.37], [0.23, 0]],
      [[0.23, 0.8], [0.355, 0.8], ...arc(0.355, 0.685, 0.115, 0.115, 60, -60, n), [0.355, 0.57], [0.23, 0.57]]]],
    C: [[[...arc(0.525, 0.5, 0.525, 0.52, 48, 312, 3 * n), ...arc(0.525, 0.5, 0.295, 0.29, 312, 48, 3 * n)]]],
    v: [[[[0, 1], [0.56, 1], [0.56, 0.87], [0.45, 0.84], [0.64, 0.33], [0.82, 0.84], [0.72, 0.87], [0.72, 1], [1.24, 1], [1.24, 0.87], [1.12, 0.84], [0.78, 0], [0.45, 0], [0.12, 0.84], [0, 0.87]]]],
    o: [ring(0.525, 0.5, 0.525, 0.53, 0.225, 0.38)],
    i: [[[[0, 0], [0, 0.13], [0.13, 0.17], [0.13, 0.81], [0, 0.85], [0, 0.97], [0.44, 1.02], [0.44, 0.17], [0.57, 0.13], [0.57, 0]]],
      [arc(0.285, 1.26, 0.18, 0.18, 0, 360 - 360 / (2 * n), 2 * n - 1)]],
    n: [[[[0, 0], [0, 0.13], [0.12, 0.17], [0.12, 0.81], [0, 0.85], [0, 0.97], [0.4, 1.02], [0.42, 0.87], [0.58, 0.99], [0.76, 1.03], [0.95, 0.98], [1.07, 0.84], [1.1, 0.64],
      [1.1, 0.17], [1.22, 0.13], [1.22, 0], [0.68, 0], [0.68, 0.13], [0.79, 0.17], [0.79, 0.62], [0.77, 0.74], [0.68, 0.8], [0.55, 0.77], [0.43, 0.68], [0.43, 0.17], [0.54, 0.13], [0.54, 0]]]],
  };
}

// Rows on a 1000 x 500 grid over the panel (y downwards): baseline, letter height, letter starts. — from photo 9
const ROWS = [
  { baseline: 162, height: 126, starts: [0, 98, 243, 363], width: 489 },
  { baseline: 320, height: 126, starts: [0, 100, 250, 392], width: 493 },
  { baseline: 465, height: 96, starts: [0, 116, 214, 280, 384], width: 501 },
];
const RELIEF = 0.055;                                                       // standing depth of the letters — from photo 9

export function writeSign(ctx, w, sign, back) {
  const { THREE, quality } = ctx, glyphs = alphabet(quality === 'low' ? 5 : 8);
  const { u0, u1, z0, z1 } = sign, front = back + 0.12, du = (u1 - u0) / 1000, dz = (z1 - z0) / 500;
  const panel = linear(THREE, sign.panel), rim = scale(panel, 0.6);
  w.box([u0, back, z0], [u1, front, z1], panel, 'v');
  // Joints of the composite sheets and a folded rim. — from photo 9
  for (const x of [0.12, 0.375, 0.7]) w.box([u1 - x * (u1 - u0) - 0.004, front, z0], [u1 - x * (u1 - u0) + 0.004, front + 0.002, z1], rim, 'vzZ');
  for (const [a, b] of [[z0, z0 + 0.025], [z1 - 0.025, z1]]) w.box([u0, front, a], [u1, front + 0.004, b], rim, 'v');

  sign.lines.forEach((line, i) => {
    const row = ROWS[i], left = 500 - row.width / 2, face = linear(THREE, line.color), side = scale(face, 0.42);
    [...line.text].forEach((letter, j) => {
      const at = ([x, y]) => [u1 - (left + row.starts[j] + x * row.height) * du, z1 - (row.baseline - y * row.height) * dz];
      for (const contours of glyphs[letter]) {
        const rings = contours.map((c) => c.map((p) => new THREE.Vector2(...p)));
        const all = contours.flat().map(at);
        for (const tri of THREE.ShapeUtils.triangulateShape(rings[0], rings.slice(1))) {
          w.face(tri.map((k) => [all[k][0], front + RELIEF, all[k][1]]), [0, 1, 0], face);
        }
        contours.forEach((contour, hole) => {
          const ring = contour.map(at), turn = THREE.ShapeUtils.area(rings[hole]) > 0 ? 1 : -1;
          ring.forEach((p, k) => {
            const q = ring[(k + 1) % ring.length], s = turn * (hole ? -1 : 1);
            // Outward of the letter in (u, z); u runs against the reading direction.
            w.face([[p[0], front, p[1]], [q[0], front, q[1]], [q[0], front + RELIEF, q[1]], [p[0], front + RELIEF, p[1]]],
              [-s * (q[1] - p[1]), 0, s * (q[0] - p[0])], side);
          });
        });
      }
    });
  });
}
