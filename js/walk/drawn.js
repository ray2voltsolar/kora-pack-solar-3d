// Free-walk colliders taken from the drawn model, for things whose size only the builders know: the west wall with its
// lean-to sheets and cartons, the portico with its cars and pots, small plants and the front building's AC units.
// Each mesh is cut at shin and hip height; the cut lines are marked on a fine plan grid and the marked cells are
// joined into boxes for the ground walker.
import * as site from '../site-data.js';

const SOLID = /^(main-shed-west-(sheet|render|trims)|portico-(structure|paint|trim|glass|pottedplant-structure|pottedplant-foliage))$|^(west-cartons|front-building-ac|east-pottedplant|Palms along the front lane)\//;
const HEIGHTS = [0.5, 1.1];
const CELL = 0.15, LONGEST = 24;                                     // grid pitch in metres; longest box in cells

export function drawnColliders(THREE, scene) {
  const marked = new Set();                                          // "column,row" in the BUILDING frame
  const instance = new THREE.Matrix4(), matrix = new THREE.Matrix4();
  const corners = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  scene.updateMatrixWorld(true);
  scene.traverse((mesh) => {
    if (!mesh.isMesh || !(SOLID.test(mesh.name) || SOLID.test(`${mesh.parent?.name}/`))) return;
    const { position } = mesh.geometry.attributes, index = mesh.geometry.index;
    const count = index ? index.count : position.count;
    for (let k = 0; k < (mesh.isInstancedMesh ? mesh.count : 1); k++) {
      matrix.copy(mesh.matrixWorld);
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(k, instance); matrix.multiply(instance); }
      for (let i = 0; i < count; i += 3) {
        corners.forEach((c, j) => c.fromBufferAttribute(position, index ? index.getX(i + j) : i + j).applyMatrix4(matrix));
        const ground = site.groundZAt((corners[0].x + corners[1].x + corners[2].x) / 3, -(corners[0].z + corners[1].z + corners[2].z) / 3);
        for (const height of HEIGHTS) cut(corners, ground + height, ground);
      }
    }
  });
  function cut(points, y, ground) {
    const ends = [];
    for (let i = 0; i < 3; i++) {
      const a = points[i], b = points[(i + 1) % 3];
      if ((a.y < y) === (b.y < y)) continue;
      const f = (y - a.y) / (b.y - a.y);
      ends.push(site.p2b(a.x + (b.x - a.x) * f, -(a.z + (b.z - a.z) * f)));
    }
    if (ends.length !== 2) return;
    const [[au, av], [bu, bv]] = ends, n = Math.ceil(Math.hypot(bu - au, bv - av) / (CELL / 2)) || 1;
    for (let i = 0; i <= n; i++) marked.add(`${Math.floor((au + (bu - au) * i / n) / CELL)},${Math.floor((av + (bv - av) * i / n) / CELL)}`);
  }
  // Runs along v first, then equal runs of neighbouring columns side by side.
  const cells = [...marked].map((key) => key.split(',').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const runs = [];
  for (const [column, row] of cells) {
    const last = runs.at(-1);
    if (last && last.column === column && last.to === row && row - last.from < LONGEST) last.to++;
    else runs.push({ column, from: row, to: row + 1 });
  }
  const boxes = [], open = new Map();
  for (const { column, from, to } of runs) {
    const key = `${from},${to}`, box = open.get(key);
    if (box && box.u1 === column && box.u1 - box.u0 < LONGEST) box.u1++;
    else { const made = { u0: column, u1: column + 1, from, to }; open.set(key, made); boxes.push(made); }
  }
  return boxes.map(({ u0, u1, from, to }) => {
    const u = (u0 + u1) / 2 * CELL, v = (from + to) / 2 * CELL, [x, , z] = site.b2w(u, v, 0), ground = site.groundZ(u, v);
    return { cx: x, cz: z, hx: (u1 - u0) / 2 * CELL, hz: (to - from) / 2 * CELL, angle: -site.ROT,
      y0: ground - 0.6, y1: ground + 1.7, level: 'ground' };
  });
}
