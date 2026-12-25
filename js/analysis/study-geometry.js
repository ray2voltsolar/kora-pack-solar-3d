// ============================================================================
//  study-geometry.js — the site as simple solids, and the ray tracer that both the published study
//  (tools/shading-study.mjs, Node) and the interactive analysis (shading.js, browser) use.
//  PLAN coordinates (x east, y north, z up). Everything is read from site-data.js: nothing is copied here.
//    solid : convex, { id, kind, faces:[[a, b, c, d]] with a x + b y + c z <= d inside, verts:[[x, y, z]..], z1 }
//    tree  : ellipsoidal crown { id, kind:'tree', x, y, z, r, rz, z1 }
// ============================================================================
const EPS = 1e-9;

/** Convex solid on a footprint ring given in the BUILDING frame; `top` is a height or a function (u, v) that is planar over the ring. */
export function solid(site, id, kind, ringB, z0, top) {
  const topZ = typeof top === 'function' ? top : () => top;
  const low = ringB.map(([u, v]) => site.b2p(u, v, z0)), high = ringB.map(([u, v]) => site.b2p(u, v, topZ(u, v)));
  const { sub, cross, dot, mul, len } = site.vec, n = ringB.length;
  const mid = mul([...low, ...high].reduce((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]]), 1 / (2 * n));
  const face = (p, q, r) => {                                         // outward half-space through three points
    let a = cross(sub(q, p), sub(r, p)); a = mul(a, 1 / len(a));
    const d = dot(a, p); return dot(a, mid) > d ? [-a[0], -a[1], -a[2], -d] : [...a, d];
  };
  const faces = [face(high[0], high[1], high[2]), face(low[0], low[1], low[2])];
  for (let i = 0; i < n; i++) faces.push(face(low[i], low[(i + 1) % n], [low[i][0], low[i][1], low[i][2] + 1]));
  return { id, kind, faces, low, high, verts: [...low, ...high], z1: Math.max(...high.map((p) => p[2])) };
}
const rect = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
/** 12-sided footprint of a round shaft. */
const round = (u, v, r) => Array.from({ length: 12 }, (_, i) => [u + r * Math.cos(i * Math.PI / 6), v + r * Math.sin(i * Math.PI / 6)]);

/** Convex outline of a ring (building frame): an L-shaped shed counts as slightly larger than it is, never as smaller. */
function convex(ring) {
  const p = [...ring].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const half = (points) => { const h = []; for (const q of points) { while (h.length > 1 && turn(h.at(-2), h.at(-1), q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
}

/** Opaque ellipsoidal crown of a tree that stands on ground at level `base`; its vertical radius is the smaller of the plan radius and 38 % of the height (assumed). */
export function crown(tree, h = tree.h, base = 0) {
  const { id, x, y, r } = tree, rz = Math.min(r, h * 0.38);
  return { id, kind: 'tree', x, y, z: base + h - rz, r, rz, z1: base + h };
}

/** A roof given only by its height function: cut at the edges of the module planes, then in halves until every piece is planar. */
function roofSolids(site, roof, kind) {
  const us = new Set([roof.u0, roof.u1]), vs = new Set([roof.v0, roof.v1]), out = [];
  for (const P of Object.values(site.ROOF_PLANES)) for (const c of P.corners) {
    const [u, v] = site.p2b(c[0], c[1]).map((x) => +x.toFixed(6));
    if (u > roof.u0 && u < roof.u1 && v >= roof.v0 && v <= roof.v1) us.add(u);
    if (v > roof.v0 && v < roof.v1 && u >= roof.u0 && u <= roof.u1) vs.add(v);
  }
  const steps = (s) => [...s].sort((a, b) => a - b), U = steps(us), V = steps(vs), e = 1e-5;
  const piece = (u0, u1, v0, v1, depth) => {
    const at = (a, b) => roof.zAt(u0 + e + a * (u1 - u0 - 2 * e), v0 + e + b * (v1 - v0 - 2 * e));
    const c = [at(0, 0), at(1, 0), at(0, 1)], plane = (a, b) => c[0] + a * (c[1] - c[0]) + b * (c[2] - c[0]);
    const flat = [[1, 1], [0.5, 0.5], [0.25, 0.6], [0.7, 0.3]].every(([a, b]) => Math.abs(at(a, b) - plane(a, b)) < 2e-3);
    if (flat) { out.push(solid(site, roof.id, kind, rect(u0, v0, u1, v1), 0, (u, v) => plane((u - u0) / (u1 - u0), (v - v0) / (v1 - v0)))); return; }
    if (depth > 6) throw new Error(`roof ${roof.id}: the height function is not made of planes near u ${u0.toFixed(1)}, v ${v0.toFixed(1)}`);
    const um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
    piece(u0, um, v0, vm, depth + 1); piece(um, u1, v0, vm, depth + 1); piece(u0, um, vm, v1, depth + 1); piece(um, u1, vm, v1, depth + 1);
  };
  for (let i = 0; i + 1 < U.length; i++) for (let j = 0; j + 1 < V.length; j++) piece(U[i], U[i + 1], V[j], V[j + 1], 0);
  return out;
}

/**
 * Everything on the site that can stand between the sun and a module.
 * kinds: roof, parapet, chimney, tank, tree, shed, canopy, neighbour. Lightning masts, flagpoles and handrails are left out: at these
 * distances the sun's disc is wider than they are, so they cast no full shadow.
 * options for the sensitivity runs: treeRise (m), chimneyH (m), chimneyD (m), extShift (m, whole extension roof), without ([ids]).
 */
export function siteOccluders(site, { treeRise = 0, chimneyH, chimneyD, extShift = 0, without = [] } = {}) {
  const { boxes, roofs } = site.shadingSolids(), B = site.BUILDING, K = site.COMPOUND, type = Object.fromEntries(site.OBSTACLES.map((o) => [o.id, o.type]));
  const out = [];
  for (const b of boxes) {
    const kind = type[b.id] ?? 'parapet', u = (b.u0 + b.u1) / 2, v = (b.v0 + b.v1) / 2;
    if (kind === 'chimney') out.push(solid(site, b.id, kind, round(u, v, (chimneyD ?? b.u1 - b.u0) / 2), b.z0, chimneyH ?? b.z1));
    else if (kind === 'tank') out.push(solid(site, b.id, kind, round(u, v, (b.u1 - b.u0) / 2), b.z0, b.z1));
    else out.push(solid(site, b.id, kind, rect(b.u0, b.v0, b.u1, b.v1), b.z0, b.z1));
  }
  for (const r of roofs) out.push(...roofSolids(site, r.id === 'EXT' && extShift ? { ...r, zAt: (u, v) => r.zAt(u, v) + extShift } : r, 'roof'));
  const canopies = new Map(Object.entries(B).filter(([key]) => /canopy|leanto/i.test(key)).flatMap(([key, c]) => [c].flat().map((x, i) => [x, x.id ?? `${key}-${i + 1}`])));
  for (const [c, id] of canopies) {                                   // side canopies and lean-tos: flat at z, or sloping from the wall to the outer edge
    const wall = Math.abs(c.u0) < Math.abs(c.u1) ? c.u0 : c.u1, outer = wall === c.u0 ? c.u1 : c.u0, zWall = c.zWall ?? c.z, zOuter = c.zOuter ?? c.z;
    out.push(solid(site, id, 'canopy', rect(c.u0, c.v0, c.u1, c.v1), Math.min(zWall, zOuter) - (c.fascia ?? 0.2), (u) => zWall + (zOuter - zWall) * (u - wall) / (outer - wall)));
  }
  const P = B.portico;
  if (P) out.push(solid(site, 'PORTICO', 'canopy', rect(P.u0, P.v0, P.u1, P.v1), P.topZ - (P.slab ?? 0.3), P.topZ));
  // the heights of these three count from the ground they stand on
  const house = (s, kind) => solid(site, s.id, kind, convex(s.polygonB), Math.min(...s.polygonB.map((p) => site.groundZ(...p))), Math.max(...s.polygonB.map((p) => site.groundZ(...p))) + s.h);
  out.push(...K.boundarySheds.map((s) => house(s, 'shed')), ...site.NEIGHBOURS.map((s) => house(s, 'neighbour')));
  for (const t of site.TREES) out.push(crown(t, t.h + treeRise, site.groundZ(t.u, t.v)));
  return out.filter((o) => !without.includes(o.id));
}

/** Highest point of an object above the plane through `p` with the unit normal `n` (metres). */
function riseAbove(o, n, p) {
  const d = n[0] * p[0] + n[1] * p[1] + n[2] * p[2];
  if (o.kind === 'tree') return n[0] * o.x + n[1] * o.y + n[2] * o.z - d + Math.hypot(n[0] * o.r, n[1] * o.r, n[2] * o.rz);
  return Math.max(...o.verts.map((q) => n[0] * q[0] + n[1] * q[1] + n[2] * q[2])) - d;
}

/**
 * Ray tracer for modules lying in a few common planes.
 *   aim(dir)            set the sun direction (plan unit vector, dir[2] > 0)
 *   candidates(i)       the objects whose shadow can reach module i now (a reused array: read it before the next call)
 *   first(x, y, z, c)   the nearest of those objects on the ray from a point towards the sun, or null
 *   any(x, y, z, c, f)  true when one of them (for which f(object) holds) blocks the ray
 * A flush module cannot be shaded by a convex solid that lies wholly below its glass plane, so each plane keeps only the objects that rise above it.
 */
export function makeTracer(modules, objects) {
  const planes = new Map(), N = modules.length, G = new Float64Array(N * 7), listOf = new Array(N);
  modules.forEach((m, i) => {
    const [a, b, , d] = m.corners, key = m.plane;
    if (!planes.has(key)) planes.set(key, objects.filter((o) => riseAbove(o, m.n, a) > 1e-6));
    listOf[i] = planes.get(key);
    G.set([(b[0] + d[0]) / 2, (b[1] + d[1]) / 2, Math.min(...m.corners.map((p) => p[2])), (b[0] - a[0]) / 2, (b[1] - a[1]) / 2, (d[0] - a[0]) / 2, (d[1] - a[1]) / 2], i * 7);
  });
  const used = [...new Set([...planes.values()].flat())], found = [];
  let dx = 0, dy = 0, dz = 1, hx = 0, hy = 1, cot = 0;
  /** distance along the ray to the entry point, or Infinity */
  function reach(o, x, y, z) {
    if (o.kind === 'tree') {
      const px = (x - o.x) / o.r, py = (y - o.y) / o.r, pz = (z - o.z) / o.rz, vx = dx / o.r, vy = dy / o.r, vz = dz / o.rz;
      const a = vx * vx + vy * vy + vz * vz, b = px * vx + py * vy + pz * vz, c = px * px + py * py + pz * pz - 1, q = b * b - a * c;
      return q < 0 || (b >= 0 && c > 0) ? Infinity : Math.max(0, (-b - Math.sqrt(q)) / a);
    }
    let lo = 0, hi = Infinity;
    for (let k = 0; k < o.faces.length; k++) {
      const f = o.faces[k], rate = o.rates[k], gap = f[3] - f[0] * x - f[1] * y - f[2] * z;
      if (rate > EPS) { const t = gap / rate; if (t < hi) hi = t; } else if (rate < -EPS) { const t = gap / rate; if (t > lo) lo = t; } else if (gap < 0) return Infinity;
      if (hi < lo) return Infinity;
    }
    return lo;
  }
  return {
    planes,
    aim(dir) {
      [dx, dy, dz] = dir;
      const h = Math.hypot(dx, dy); hx = h > EPS ? dx / h : 0; hy = h > EPS ? dy / h : 1; cot = h / dz;
      for (const o of used) {                                        // extent across (p) and along (q) the sun's bearing
        if (o.kind === 'tree') { const p = o.y * hx - o.x * hy, q = o.x * hx + o.y * hy; o.span = [p - o.r, p + o.r, q - o.r, q + o.r]; continue; }
        const s = [Infinity, -Infinity, Infinity, -Infinity];
        for (const v of o.verts) { const p = v[1] * hx - v[0] * hy, q = v[0] * hx + v[1] * hy; if (p < s[0]) s[0] = p; if (p > s[1]) s[1] = p; if (q < s[2]) s[2] = q; if (q > s[3]) s[3] = q; }
        o.span = s; o.rates = o.faces.map((f) => f[0] * dx + f[1] * dy + f[2] * dz);
      }
    },
    candidates(i) {
      const g = i * 7, x = G[g], y = G[g + 1], z = G[g + 2], ax = G[g + 3], ay = G[g + 4], bx = G[g + 5], by = G[g + 6];
      const p = y * hx - x * hy, q = x * hx + y * hy, ph = Math.abs(ay * hx - ax * hy) + Math.abs(by * hx - bx * hy), qh = Math.abs(ax * hx + ay * hy) + Math.abs(bx * hx + by * hy);
      found.length = 0;
      const list = listOf[i];
      for (let k = 0; k < list.length; k++) {
        const o = list[k], s = o.span;
        if (s[0] <= p + ph && s[1] >= p - ph && s[3] >= q - qh && s[2] <= q + qh + (o.z1 - z) * cot && o.z1 > z) found.push(o);
      }
      return found;
    },
    first(x, y, z, list) {
      let near = Infinity, hit = null;
      for (let k = 0; k < list.length; k++) { const t = reach(list[k], x, y, z); if (t < near) { near = t; hit = list[k]; } }
      return hit;
    },
    any(x, y, z, list, filter) {
      for (let k = 0; k < list.length; k++) if ((!filter || filter(list[k])) && reach(list[k], x, y, z) < Infinity) return true;
      return false;
    },
  };
}

/** Equal-area sample points on the glass of a module, flat xyz: about 0.2 m apart, `n` along the long side and n / 2 along the short side. */
export function samplePoints(m, n = 12) {
  const [a, b, , d] = m.corners, nu = m.sizeU >= m.sizeV ? n : n / 2, nv = m.sizeU >= m.sizeV ? n / 2 : n, out = new Float64Array(nu * nv * 3);
  let k = 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) for (let c = 0; c < 3; c++) out[k++] = a[c] + (b[c] - a[c]) * (i + 0.5) / nu + (d[c] - a[c]) * (j + 0.5) / nv;
  return out;
}
