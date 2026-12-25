// ============================================================================
//  SOLAR — what carries and surrounds the modules: walkway gratings, the shade under the arrays (both one merged mesh, built at once),
//  and the detail that only exists near the camera: module frames, mini-rails and clamps, in instanced patches of about 12 m.
// ============================================================================
import * as THREE from 'three';
import { Quads, W, coverage, moduleMatrix } from './geom.js';
import { frameGeometry } from './module.js';
import { gratingMaterial, shadeMaterial } from './textures.js';

const DECK_TOP = 0.040, DECK_DEPTH = 0.025;                         // walkway top above the sheet crest
const SPINE_TOP = 0.090;                                            // the ridge spine lies on feet over the ridge cap — assumed
const CLEAN_WIDTH = 0.42, CROSS_MARGIN = 0.03;                      // clear of the clamps and rail ends — assumed
// Near detail comes in patches of the roof (m); 'frames' and 'mounts' are the distances from the camera to the middle of a patch at which it is drawn.
const REACH = { low: { patch: 21, frames: 32, mounts: 18 }, medium: { patch: 14, frames: 46, mounts: 20 }, high: { patch: 14, frames: 60, mounts: 26 } };

/** Walkways, one mesh: cleaning walkways, cross routes beside their cable trays, ridge spine. */
export function buildWalkways(ctx) {
  const { site } = ctx, q = new Quads({ aDeck: 4, aAcross: 3 });
  /** Flat deck: `at(across, along, height)` -> plan point; across = -half..half, along = 0..length. */
  function deck(at, half, length, top, yellow) {
    const P = (a, l, h) => W(at(a, l, h)).toArray(), dir = (p, o) => new THREE.Vector3(...p).sub(new THREE.Vector3(...o)).normalize();
    const o = P(0, 0, top), across = dir(P(1, 0, top), o), up = dir(P(0, 0, top + 1), o), along = across.clone().cross(up), aAcross = across.toArray();
    const ring = (h) => [[-half, 0], [half, 0], [half, length], [-half, length]].map(([a, l]) => P(a, l, h)), t = ring(top), b = ring(top - DECK_DEPTH);
    const sign = dir(P(0, 1, top), o).dot(along);
    q.quad(t, up.toArray(), { aAcross, aDeck: (i) => [i === 1 || i === 2 ? half : -half, i > 1 ? length * sign : 0, half, yellow ? 1 : 0] });
    [across.clone().negate(), along.clone().multiplyScalar(-sign), across, along.clone().multiplyScalar(sign)].forEach((n, e) => {
      const i = [3, 0, 1, 2][e], j = (i + 1) % 4;
      q.quad([t[i], t[j], b[j], b[i]], n.toArray(), { aAcross, aDeck: [0, 0, half, -1] });
    });
  }
  const routes = site.walkways(), main = site.LAYOUT.planes.E.setback.top - CROSS_MARGIN;
  for (const w of routes) {
    const plane = site.ROOF_PLANES[w.plane];
    if (w.kind === 'clean') {
      // Cut where a cross route passes; the grating bridges the translucent sheets that lie on its way.
      const mid = (w.t0 + w.t1) / 2; let s = w.s0;
      const stops = routes.filter((c) => c.kind === 'cross' && c.plane === w.plane).sort((a, b) => a.s0 - b.s0);
      for (const c of [...stops, { s0: w.s1 }]) { const from = s; deck((a, l, h) => site.planePoint(plane, from + l, mid + a, h), CLEAN_WIDTH / 2, c.s0 - from, DECK_TOP, false); s = c.s1; }
    } else if (w.kind === 'cross') {
      let [a0, a1] = [w.s0 + CROSS_MARGIN, w.s1 - CROSS_MARGIN];
      for (const tray of site.BOS.dcTrays) {                        // the cable tray shares the route: the grating takes the free side
        const run = tray.route.slice(1).map((r, i) => [r, tray.route[i]].map((e) => site.planeLocal(plane, e.p))).find(([p, r]) => Math.abs(p.u - r.u) < 0.1 && Math.abs(p.v - r.v) > 5 && p.u > w.s0 - 0.2 && p.u < w.s1 + 0.2);
        if (!run) continue;
        const s = run[0].u, clear = tray.width / 2 + 0.03;
        if (s < (w.s0 + w.s1) / 2) a0 = Math.max(a0, s + clear); else a1 = Math.min(a1, s - clear);
      }
      const from = 0.12, to = plane.building === 'main' ? plane.length - main - 0.02 : plane.length - 0.12;
      deck((a, l, h) => site.planePoint(plane, (a0 + a1) / 2 + a, from + l, h), (a1 - a0) / 2, to - from, DECK_TOP, true);
    }
  }
  const roof = site.BUILDING.roof, v0 = roof.v0 + 0.55, v1 = roof.v1 - 0.6;
  deck((a, l, h) => site.b2p(roof.ridgeU + a, v0 + l, roof.ridgeZ + h), main, v1 - v0, SPINE_TOP, true);
  const mesh = new THREE.Mesh(q.build(), gratingMaterial());
  mesh.name = 'pv-walkways'; mesh.receiveShadow = true;
  return mesh;
}

/**
 * Deep shade on the sheet under the arrays: seen through the clamp gaps, under the low edges and as a soft contact line round every
 * field. One patch per unbroken stretch of a module row; it fades out at the ends of the stretch and at the outer rows of a row group.
 */
export function buildShade(ctx, modules) {
  const { site } = ctx, { gap } = site.MOUNTING, dark = 0.80, q = new Quads({ color: 4 }), rows = new Map();
  for (const m of modules) { const k = `${m.plane}/${m.row}`; if (!rows.has(k)) rows.set(k, []); rows.get(k).push(m); }
  const fade = (a, b, soft0, soft1) => [soft0 ? [[a - 0.05, 0], [a + 0.10, dark]] : [[a - gap / 2, dark]], soft1 ? [[b - 0.10, dark], [b + 0.05, 0]] : [[b + gap / 2, dark]]].flat();
  for (const row of rows.values()) {
    const { plane: id, group, row: r } = row[0], plane = site.ROOF_PLANES[id], inside = (n) => rows.get(`${id}/${n}`)?.[0].group === group;
    const T = fade(row[0].t0, row[0].t1, !inside(r - 1), !inside(r + 1)), runs = [];
    for (const m of row.sort((x, y) => x.s0 - y.s0)) {
      const last = runs[runs.length - 1];
      if (last && m.s0 - last[1] < gap * 1.5) last[1] = m.s1; else runs.push([m.s0, m.s1]);
    }
    for (const [s0, s1] of runs) {
      const S = fade(s0, s1, true, true);
      for (let i = 1; i < S.length; i++) for (let j = 1; j < T.length; j++) {
        const ring = [[S[i - 1], T[j - 1]], [S[i], T[j - 1]], [S[i], T[j]], [S[i - 1], T[j]]];
        q.quad(ring.map(([s, t]) => W(site.planePoint(plane, s[0], t[0], 0.010)).toArray()), W(plane.n).toArray(), { color: (k) => [1, 1, 1, Math.min(ring[k][0][1], ring[k][1][1])] });
      }
    }
  }
  const mesh = new THREE.Mesh(q.build(), shadeMaterial());
  mesh.name = 'pv-shade'; mesh.raycast = () => {};
  return mesh;
}

/** Mini-rail with clamp. X along the module edge, Y up from the sheet crest, Z along the rail towards the module (end clamp) or across the gap (mid clamp). */
function mountGeometry(site, end, low) {
  const { railWidth: w, railHeight: h, railLength: len, moduleUnderside: under, gap } = site.MOUNTING, top = under + site.MODULE.thickness;
  const q = new Quads({ color: 3 }), alloy = { color: [0.93, 0.93, 0.92] }, dark = { color: [0.05, 0.05, 0.05] }, bright = { color: [1, 1, 1] }, steel = { color: [0.7, 0.7, 0.7] };
  const pad = 0.004, x = w / 2, z0 = end ? gap / 2 - 0.035 : -len / 2, z1 = z0 + len;     // an end rail stands 35 mm proud of the field — assumed
  if (low) q.box([-x, 0, z0], [x, h, z1], 'xXzZ', alloy);
  else {
    // Rail on its rubber pad: two walls with a slot between inturned lips (assumed profile).
    q.box([-x, 0, z0], [x, pad, z1], 'xXzZ', dark);
    q.box([-x, pad, z0], [x, h, z1], 'xX', alloy);
    for (const [a, b, c, d] of [[-x, -x + 0.004, pad, h], [x - 0.004, x, pad, h], [-x + 0.004, x - 0.004, pad, pad + 0.004], [-x + 0.004, -0.007, h - 0.004, h], [0.007, x - 0.004, h - 0.004, h]]) q.box([a, c, z0], [b, d, z1], 'zZ', bright);
    q.box([-x + 0.004, pad + 0.004, z0 + 0.03], [x - 0.004, h - 0.004, z1 - 0.03], 'zZ', dark);
    q.box([-x, h - 0.001, z0], [-0.007, h, z1], 'Y', alloy); q.box([0.007, h - 0.001, z0], [x, h, z1], 'Y', alloy);
    q.box([-0.007, h - 0.02, z0], [0.007, h - 0.02, z1], 'Y', dark);
    q.box([-0.03, h, end ? z0 + 0.012 : -0.04], [0.03, under, end ? z0 + 0.082 : 0.04], 'xXzZ', steel);     // seat between rail and frame — assumed
  }
  const lip = 0.012, zA = end ? -gap / 2 + 0.002 : -gap / 2 - lip, zB = gap / 2 + lip, half = 0.025;
  q.box([-half, top + 0.0016, zA], [half, top + 0.006, zB], 'xXYzZ', bright);
  if (end) q.box([-half, under - 0.02, zA], [half, top + 0.0016, zA + 0.004], low ? 'z' : 'xXz', bright);
  if (!low) {                                                       // hexagon socket bolt
    const hex = (r, y) => Array.from({ length: 6 }, (_, i) => [r * Math.cos(i * Math.PI / 3), y, r * Math.sin(i * Math.PI / 3)]), a = hex(0.0075, top + 0.006), b = hex(0.0075, top + 0.013);
    for (let i = 0; i < 6; i++) { const j = (i + 1) % 6, m = (i + 0.5) * Math.PI / 3; q.quad([a[i], a[j], b[j], b[i]], [Math.cos(m), 0, Math.sin(m)], steel); }
    q.quad([b[0], b[1], b[2], b[3]], [0, 1, 0], steel).quad([b[3], b[4], b[5], b[0]], [0, 1, 0], steel);
  }
  return q.build();
}

/** Where the clamps sit: on both long edges of every module, a mid clamp where a neighbour lies across the gap, else an end clamp. */
function clampPoints(site, modules) {
  const { gap } = site.MOUNTING, rib = site.BUILDING.roof.sheet.ribPitch, covered = coverage(modules), seen = new Map();
  for (const m of modules) for (const part of [0.22, 0.78]) for (const side of [-1, 1]) {     // clamp zones — assumed
    let s, t, end;
    if (m.o === 'L') {
      s = (Math.floor((m.s0 + part * m.sizeU) / rib) + 0.5) * rib;  // the rail follows a sheet crest up the slope
      t = side < 0 ? m.t0 - gap / 2 : m.t1 + gap / 2; end = !covered(m, m.row + side, s, t + side * gap);
    } else {
      s = side < 0 ? m.s0 - gap / 2 : m.s1 + gap / 2; t = m.t0 + part * m.sizeV; end = !covered(m, m.row, s + side * gap, t);
    }
    const key = `${m.plane}/${s.toFixed(2)}/${t.toFixed(2)}`;
    if (!seen.has(key)) seen.set(key, { plane: m.plane, o: m.o, s, t, end, side });
  }
  return [...seen.values()];
}

/** Instanced patches that switch themselves on and off by their distance to the camera whenever the scene is drawn. */
class NearDetail extends THREE.LOD {
  update(camera) {
    const eye = NearDetail.eye.setFromMatrixPosition(camera.matrixWorld);
    for (const c of this.children) c.visible = !camera.isOrthographicCamera && eye.distanceTo(c.boundingSphere.center) < c.userData.reach;
  }
}
NearDetail.eye = new THREE.Vector3();

export async function buildNearDetail(ctx, modules) {
  const { site } = ctx, low = ctx.quality === 'low', reach = REACH[ctx.quality] || REACH.high;
  const group = new NearDetail(); group.name = 'pv-near-detail';
  const metal = new THREE.MeshStandardMaterial({ name: 'pv-aluminium', color: 0xc9ccd0, vertexColors: true, metalness: 0.72, roughness: 0.42 });
  /** items {plane, s, t}; place(item, matrix) */
  function scatter(name, geometry, items, distance, place) {
    const patches = new Map(), matrix = new THREE.Matrix4();
    for (const i of items) { const k = `${i.plane}/${Math.floor(i.s / reach.patch)}/${Math.floor(i.t / reach.patch)}`; if (!patches.has(k)) patches.set(k, []); patches.get(k).push(i); }
    for (const list of patches.values()) {
      const mesh = new THREE.InstancedMesh(geometry, metal, list.length);
      list.forEach((i, n) => mesh.setMatrixAt(n, place(i, matrix)));
      mesh.name = name; mesh.receiveShadow = true; mesh.visible = false; mesh.raycast = () => {};
      mesh.computeBoundingSphere(); mesh.userData.reach = distance;
      group.add(mesh);
    }
  }
  scatter('pv-frames', frameGeometry(site.MODULE, low), modules.map((m) => ({ plane: m.plane, s: (m.s0 + m.s1) / 2, t: (m.t0 + m.t1) / 2, m })), reach.frames, (i, matrix) => moduleMatrix(i.m, matrix));
  await ctx.breathe();
  const clamps = clampPoints(site, modules);
  await ctx.breathe();
  for (const end of [false, true]) {
    scatter(end ? 'pv-rails-end-clamps' : 'pv-rails-mid-clamps', mountGeometry(site, end, low), clamps.filter((c) => c.end === end), reach.mounts, (c, matrix) => {
      const plane = site.ROOF_PLANES[c.plane], up = W(plane.n), z = W(c.o === 'L' ? plane.v : plane.u).multiplyScalar(-c.side);
      return matrix.makeBasis(up.clone().cross(z), up, z).setPosition(W(site.planePoint(plane, c.s, c.t)));
    });
  }
  return group;
}
