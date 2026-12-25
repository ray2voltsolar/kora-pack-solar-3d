// Placing kit items in the BUILDING frame (local X = u, Y = up, Z = -v), always on site.groundZ.
import { placeInstances } from '../kit/place.js';

export function random(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let z = Math.imul(s ^ (s >>> 15), s | 1); z ^= z + Math.imul(z ^ (z >>> 7), z | 61); return ((z ^ (z >>> 14)) >>> 0) / 4294967296; };
}

/** [smallest, largest] u where the BUILDING-frame ring crosses the line v = const. */
export function spanAt(ring, v) {
  const us = [];
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; if ((a[1] > v) !== (b[1] > v)) us.push(a[0] + (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1])); });
  return [Math.min(...us), Math.max(...us)];
}

export function distToLine(u, v, line) {
  let d = Infinity;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], eu = b[0] - a[0], ev = b[1] - a[1];
    const k = Math.min(1, Math.max(0, ((u - a[0]) * eu + (v - a[1]) * ev) / (eu * eu + ev * ev)));
    d = Math.min(d, Math.hypot(u - a[0] - k * eu, v - a[1] - k * ev));
  }
  return d;
}

/**
 * spot = { u, v, turn (radians clockwise from the front, v+), size: [across, up, along] scale, sink (m) }.
 * far(...)  one low-detail batch.   nearAndFar(...)  the same, plus the full model within `within` metres (built last, in addNearDetail)
 * for the first `full` spots; the others keep the light model.
 */
export function createPlacer(ctx, stats) {
  const { THREE, site } = ctx, pending = [], up = new THREE.Vector3(0, 1, 0);
  const matrix = (s, o) => new THREE.Matrix4().compose(
    new THREE.Vector3(s.u, site.groundZ(s.u, s.v) - (s.sink || 0), -s.v).sub(o),
    new THREE.Quaternion().setFromAxisAngle(up, -(s.turn || 0)), new THREE.Vector3(...(s.size || [1, 1, 1])));
  const batch = (item, spots, o, name, shadow) => {
    const g = placeInstances(ctx, item, spots.map((s) => matrix(s, o)), { name });
    if (spots.some((s) => s.colour)) for (const m of g.children) spots.forEach((s, i) => m.setColorAt(i, new THREE.Color(s.colour || '#ffffff')));
    if (!shadow) for (const m of g.children) m.castShadow = false;
    return g;
  };
  const count = (g) => { for (const m of g.children) { stats.tris += m.geometry.index.count / 3 * (m.count || 1); stats.drawCalls++; } };
  const far = async (parent, kit, item, spots, { name = item, shadow = true, options = {} } = {}) => {
    const g = batch(await kit.build(ctx, { item, detail: 'low', ...options }), spots, new THREE.Vector3(), name, shadow);
    count(g); parent.add(g);
  };
  const nearAndFar = async (parent, kit, item, spots, { name = item, within, full = spots.length, options = {} }) => {
    const lod = new THREE.LOD(); lod.name = `${name} (near and far)`;
    for (const s of spots) lod.position.add(new THREE.Vector3(s.u, site.groundZ(s.u, s.v), -s.v));
    lod.position.divideScalar(spots.length);
    const light = await kit.build(ctx, { item, detail: 'low', ...options }), low = batch(light, spots, lod.position, name, true);
    lod.addLevel(low, within); count(low); parent.add(lod);
    pending.push(async () => {
      const near = batch(await kit.build(ctx, { item, detail: 'high', ...options }), spots.slice(0, full), lod.position, `${name}, full model`, true);
      if (full < spots.length) near.add(...batch(light, spots.slice(full), lod.position, name, true).children);
      lod.addLevel(near, 0);
    });
  };
  return { far, nearAndFar, count: (m) => count({ children: [m] }), addNearDetail: async () => { for (const add of pending.splice(0)) { await add(); await ctx.breathe(); } } };
}
