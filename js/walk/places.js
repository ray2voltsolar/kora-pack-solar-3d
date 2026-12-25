// What the walkthrough changes in the model while it runs, and only then: the main gate slides open for the camera, and the
// production hall is loaded when the visitor comes to it, with the loading bay opened in the building's east wall.
// Everything is put back, and the hall's memory given back, when the walkthrough is left.
import { DOOR_V } from './hall-tour.js';

export function createPlaces({ ctx, results, labels, compile, changed, shadows }) {
  const { site, scene } = ctx, M = site.BUILDING.main;
  let hall = null, loading = null, session = 0;
  let door = null, doorOpen = false, indoors = null, leaves = null, slid = 0;

  /** Resolves with the hall's colliders once its model is in the scene and its shaders are ready. */
  function load() {
    if (hall) return Promise.resolve(hall.colliders);
    const mine = session;
    return loading ??= import('../buildings/hall.js').then(async (H) => {
      const built = await H.buildHall(ctx);
      scene.add(built.group);
      try { await compile(built.group); } catch (e) { console.warn('[walk] hall shaders', e); }
      built.group.visible = false;
      if (mine !== session) { built.dispose(); throw new Error('The walkthrough was closed.'); }
      hall = built;
      changed();
      return built.colliders;
    }).finally(() => { if (mine === session) loading = null; });
  }

  // ------------------------------------------------------------ the open bay
  // The building is drawn with this door closed. While the hall is shown from outside, its curtain is rolled up into
  // the hood and the plaster wall behind it is cut out: copies of the geometry, the originals come back afterwards.
  function doorwayParts() {
    const d = M.eastDoors.find((x) => x.v === DOOR_V) ?? M.eastDoors[0], root = results.buildings?.group;
    if (!root) return null;
    const v0 = d.v - d.w / 2, v1 = d.v + d.w / 2, top = d.h + 0.08, u = M.u1, parts = [];
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const fitting = o.name.startsWith('main-shed-east'), wall = o.name === 'main-shed-render';
      if (!o.isMesh || (!fitting && !wall) || o.geometry.groups.length > 1) return;
      const made = fitting ? rolled(o, v0, v1, top, u) : cut(o, v0, v1, top, u);
      if (made) parts.push({ mesh: o, closed: o.geometry, open: made });
    });
    return parts.length ? parts : null;
  }
  // [u, v, z] of every vertex of a mesh in the BUILDING frame.
  function places(mesh, geometry) {
    const p = geometry.attributes.position, v = new ctx.THREE.Vector3(), out = [];
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
      out.push([...site.p2b(v.x, -v.z), v.y]);
    }
    return out;
  }
  function rolled(mesh, v0, v1, top, u) {
    const at = places(mesh, mesh.geometry), local = new ctx.THREE.Vector3();
    const low = at.map(([a, b, z]) => a > u + 0.04 && a < u + 0.12 && b >= v0 - 0.001 && b <= v1 + 0.001 && z > -0.1 && z < top - 0.01);
    if (!low.includes(true)) return null;
    const g = mesh.geometry.clone(), p = g.attributes.position;
    low.forEach((yes, i) => {
      if (!yes) return;
      local.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); local.y = top - 0.02;
      mesh.worldToLocal(local); p.setXYZ(i, local.x, local.y, local.z);
    });
    return g;
  }
  // Cuts the rectangle v0..v1, below top, out of the triangles that lie on the wall plane u.
  function cut(mesh, v0, v1, top, u) {
    const source = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry, at = places(mesh, source);
    const names = Object.keys(source.attributes), data = names.map(() => []);
    let holes = 0;
    const emit = (first, weights) => names.forEach((name, n) => {
      const a = source.attributes[name];
      for (let k = 0; k < a.itemSize; k++) data[n].push(weights.reduce((sum, w, j) => sum + w * a.getComponent(first + j, k), 0));
    });
    // Sutherland-Hodgman on barycentric weights; side(point) >= 0 is kept.
    const clip = (points, side) => points.flatMap((p, i) => {
      const q = points[(i + 1) % points.length], a = side(p), b = side(q);
      const mix = () => ({ w: p.w.map((x, k) => x + (q.w[k] - x) * a / (a - b)), v: p.v + (q.v - p.v) * a / (a - b), z: p.z + (q.z - p.z) * a / (a - b) });
      return a >= 0 ? (b >= 0 ? [p] : [p, mix()]) : b >= 0 ? [mix()] : [];
    });
    for (let i = 0; i < at.length; i += 3) {
      const tri = [0, 1, 2].map((j) => ({ w: [j === 0 ? 1 : 0, j === 1 ? 1 : 0, j === 2 ? 1 : 0], v: at[i + j][1], z: at[i + j][2] }));
      const hit = [0, 1, 2].every((j) => Math.abs(at[i + j][0] - u) < 0.02) && Math.max(...tri.map((p) => p.v)) > v0 &&
        Math.min(...tri.map((p) => p.v)) < v1 && Math.min(...tri.map((p) => p.z)) < top;
      if (!hit) { for (let j = 0; j < 3; j++) emit(i, [0, 1, 2].map((k) => (k === j ? 1 : 0))); continue; }
      holes++;
      const inside = clip(clip(tri, (p) => p.v - v0), (p) => v1 - p.v);
      for (const piece of [clip(tri, (p) => v0 - p.v), clip(tri, (p) => p.v - v1), clip(inside, (p) => p.z - top)]) {
        for (let k = 2; k < piece.length; k++) for (const p of [piece[0], piece[k - 1], piece[k]]) emit(i, p.w);
      }
    }
    if (source !== mesh.geometry) source.dispose();
    if (!holes) return null;
    const g = new ctx.THREE.BufferGeometry();
    names.forEach((name, n) => g.setAttribute(name, new ctx.THREE.Float32BufferAttribute(data[n], source.attributes[name].itemSize)));
    g.computeBoundingSphere();
    return g;
  }
  function openDoor(on) {
    if (on === doorOpen) return false;
    door ??= doorwayParts();
    if (!door) return false;
    for (const part of door) part.mesh.geometry = on ? part.open : part.closed;
    doorOpen = on;
    return true;
  }

  // ------------------------------------------------------------ under the hall roof
  function setIndoors(inside) {
    if (inside === !!indoors) return false;
    if (inside) {
      const outside = [results.solar?.group, results.buildings?.group, labels()?.group,
        ...(results.structures?.group?.children.filter((c) => c.name !== 'boundary') ?? [])];
      indoors = outside.filter(Boolean).map((o) => [o, o.visible]);
      for (const [o] of indoors) o.visible = false;
    } else {
      for (const [o, was] of indoors) o.visible = was;
      indoors = null;
      shadows();
    }
    return true;
  }

  // ------------------------------------------------------------ main gate
  // Shown closed; it slides open as the camera comes up to it and closes again behind it.
  function slideGate(camera) {
    if (!leaves) {
      const found = [];
      results.structures?.group?.traverse((o) => { if (o.userData.openOffset) found.push(o); });
      if (!found.length) return false;
      leaves = found.map((o) => ({ mesh: o, shut: o.position.clone() }));
    }
    let open = 0;
    if (camera) {
      const [u, v] = site.p2b(camera.position.x, -camera.position.z), g = site.COMPOUND.gate;
      const far = Math.hypot(u - (g.westB[0] + g.eastB[0]) / 2, v - (g.westB[1] + g.eastB[1]) / 2);
      open = camera.position.y < 12 ? Math.min(1, Math.max(0, (11.5 - far) / 5)) : 0;
    }
    if (open === slid) return false;
    slid = open;
    for (const { mesh, shut } of leaves) {
      const [x, y, z] = mesh.userData.openOffset;
      mesh.position.set(shut.x + x * open, shut.y + y * open, shut.z + z * open);
    }
    shadows();
    return true;
  }

  /** Every frame while the walkthrough runs. doors: the visitor may go into the hall (the tour, or the Hall level). */
  function step(camera, doors) {
    const gate = slideGate(camera);
    const p = camera.position;
    const inside = !!hall && doors && hall.contains(p);
    const [u, v] = site.p2b(p.x, -p.z);
    const near = !!hall && doors && !inside && u > M.u1 - 0.1 && Math.hypot(u - M.u1, v - DOOR_V) < 60 && p.y < 16;
    let dirty = setIndoors(inside) || gate;
    dirty = openDoor(near) || dirty;
    if (hall) {
      if (hall.group.visible !== (inside || near)) { hall.group.visible = inside || near; dirty = true; }
      hall.porch.visible = inside;                                  // outside, the building has its own walkway and canopy
    }
    if (dirty) changed();
  }

  /** Puts the model back and frees the hall. */
  function release() {
    session++;
    loading = null;
    setIndoors(false);
    openDoor(false);
    for (const part of door ?? []) part.open.dispose();
    door = null;
    slideGate(null);
    leaves = null;
    hall?.dispose();
    hall = null;
    changed();
  }

  return { load, ready: () => !!hall, step, release };
}
