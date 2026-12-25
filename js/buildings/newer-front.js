// ============================================================================
//  FRONT BUILDING — single-storey block north of the portico (BUILDING frame): white plinth, verandah all round under a
//  white ribbed sheet that curves down at the edge, pale panel walls with white windows and brown doors, and inside the
//  line 2 m from the edge a low gable roof: exactly the planes FE and FW, which carry modules.
//  Three meshes with one material: the two slopes, and the rest. finish() adds the stone bank, kerb, steps and AC units.
//  "picture 03" is the public video of January 2023 (seen from the south-east and south only).
// ============================================================================
import { KIND, Mesher, RIB, frontMaterial, toneOf } from './newer-front-material.js';
import { writeSurroundings } from './newer-front-detail.js';

// Distance of the post line from the roof edge. In picture 03 the corner post stands where the two walls meet and the roof
// runs out over it on cantilever beams; 0.15 would put the posts at the outer edge instead.
const POST_INSET = 1.97;
const BAY = 5.2;                                                           // from picture 03 (four bays along the east wall)
const BEND = 0.28;                                                         // radius of the curved edge — assumed
const SILL = 0.62, HEAD = 2.28, REVEAL = 0.07;                             // above the floor, from picture 03

// Openings per side: [kind, centre u (south, north) or v (east, west), width]. South and east from picture 03, the rest assumed.
const OPENINGS = {
  E: [['window', 78.4, 0.94], ['door', 79.6, 0.84], ['window', 80.93, 0.94], ['door', 82.05, 0.84], ['window', 83.95, 0.94], ['door', 85.4, 0.84]],
  S: [['window', 24.15, 1.2], ['window', 18.75, 1.2]],
  N: [['window', 29.3, 1.2], ['door', 24.1, 0.84], ['window', 18.9, 1.2]],
  W: [['window', 80.0, 1.2], ['window', 85.2, 1.2], ['window', 95.6, 1.2]],
};

// The four sides share one description: s = metres along the side from its middle, d = metres in from the outline.
function sidesOf(f) {
  const cu = (f.u0 + f.u1) / 2, cv = (f.v0 + f.v1) / 2, w = f.u1 - f.u0, l = f.v1 - f.v0;
  const side = (key, length, mid, at, out) => ({ key, half: length / 2, mid, at, out, way: (o, up) => [out[0] * o, out[1] * o, up] });
  return [side('S', w, cu, (s, d, z) => [cu + s, f.v0 + d, z], [0, -1]), side('E', l, cv, (s, d, z) => [f.u1 - d, cv + s, z], [1, 0]),
    side('N', w, cu, (s, d, z) => [cu + s, f.v1 - d, z], [0, 1]), side('W', l, cv, (s, d, z) => [f.u0 + d, cv + s, z], [-1, 0])];
}

// Section of the verandah sheet from the bend to the lip: [d, z, normal outwards, normal up, metres along the sheet].
function bendSection(f, steps) {
  const top = f.verandah.edgeTopZ, rows = [];
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI / 2 * (1 - i / steps), c = Math.cos(a), s = Math.sin(a);
    rows.push([BEND - BEND * c, top - BEND + BEND * s, c, s, BEND * (Math.PI / 2 - a)]);
  }
  return rows.concat([[0, f.verandah.soffitZ, 1, 0, BEND * Math.PI / 2 + top - BEND - f.verandah.soffitZ]]);
}

function writeVerandahRoof(w, f, sides, tones, fine) {
  const depth = f.verandah.depth, bend = bendSection(f, fine ? 3 : 2), ribs = bendSection(f, fine ? 3 : 1), slope = (f.verandah.innerZ - f.verandah.edgeTopZ) / (depth - BEND);
  const pitchUp = 1 / Math.hypot(1, slope), rows = [[depth, f.verandah.innerZ, slope * pitchUp, pitchUp, BEND - depth], ...bend];
  for (const side of sides) {
    const { at, way, half } = side;
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i], ha = half - a[0], hb = half - b[0], nb = i === 1 ? a : b;   // the flat part keeps its own normal
      w.face([at(-ha, a[0], a[1]), at(ha, a[0], a[1]), at(hb, b[0], b[1]), at(-hb, b[0], b[1])], way(b[2] + 0.01, b[3] + 0.01), {
        kind: KIND.sheet, tone: i === 1 ? tones.sheetTop : tones.edge, uv: [[-ha, a[4]], [ha, a[4]], [hb, b[4]], [-hb, b[4]]],
        normals: [a, a, nb, nb].map((r) => way(r[2], r[3])) });
    }
    // Returned lip: the thin dark line under the edge.
    w.face([at(-half, 0, f.verandah.soffitZ), at(half, 0, f.verandah.soffitZ), at(half - 0.04, 0.04, f.verandah.soffitZ), at(-half + 0.04, 0.04, f.verandah.soffitZ)], [0, 0, -1], { tone: tones.lip });
    w.face([at(-half + 0.04, 0.04, f.verandah.soffitZ), at(half - 0.04, 0.04, f.verandah.soffitZ), at(half - 0.04, 0.04, f.verandah.soffitZ + 0.02), at(-half + 0.04, 0.04, f.verandah.soffitZ + 0.02)], way(-1, 0), { tone: tones.lip });
    // Raised ribs over the bend: they give the edge its striped look and its scalloped outline.
    const seenClose = fine && (side.key === 'S' || side.key === 'E');
    const strips = seenClose ? [[-RIB.foot, 0.001, -RIB.crest, RIB.rise, -1, 0.45, 0.9], [-RIB.crest, RIB.rise, RIB.crest, RIB.rise, 0, 1.03, 1.03], [RIB.crest, RIB.rise, RIB.foot, 0.001, 1, 0.9, 0.45]]
      : [[-RIB.foot, 0.001, 0, RIB.rise, -1, 0.5, 1.04], [0, RIB.rise, RIB.foot, 0.001, 1, 1.04, 0.5]];
    const profile = seenClose ? ribs : bendSection(f, 2).slice(0, 3).map((r, i) => (i === 2 ? [0, f.verandah.soffitZ, 1, 0] : r));
    const across = side.at(1, 0, 0).map((x, i) => x - side.at(0, 0, 0)[i]);
    for (let k = -Math.floor((half - 0.36) / RIB.pitch); k * RIB.pitch <= half - 0.36; k++) {
      const p = (r, o, h) => at(k * RIB.pitch + o, r[0] - r[2] * h, r[1] + r[3] * h);
      for (let i = 1; i < profile.length; i++) {
        const a = profile[i - 1], b = profile[i];
        for (const [o0, h0, o1, h1, lean, g0, g1] of strips) {
          const n = (r) => way(r[2], r[3]).map((x, j) => (x + across[j] * lean * 0.86) / Math.hypot(1, lean * 0.86));
          w.face([p(a, o0, h0), p(a, o1, h1), p(b, o1, h1), p(b, o0, h0)], n([0, 0, a[2] + b[2], a[3] + b[3]]), { tone: [g0, g1, g1, g0].map((g) => tones.edge.map((t) => t * g)), normals: [n(a), n(a), n(b), n(b)] });
        }
      }
    }
    // Hip caps: a folded strip on each side of the mitre, down over the bend (picture 03, south-east corner).
    for (const e of [-1, 1]) {
      for (let i = 1; i < rows.length; i++) {
        const lift = 0.034, wide = 0.27, end = (r, inner) => at(e * (half - r[0] + r[2] * lift - inner), r[0] - r[2] * lift, r[1] + r[3] * lift);
        const a = rows[i - 1], b = rows[i];
        w.face([end(a, 0), end(a, wide), end(b, wide), end(b, 0)], way(b[2] + 0.01, b[3] + 0.01), { tone: tones.cap, normals: [a, a, b, b].map((r) => way(r[2], r[3])) });
      }
    }
  }
}

function writeCeiling(w, f, sides, tones) {
  const z = f.verandah.soffitZ, depth = f.verandah.depth, dark = tones.ceiling.map((t) => t * 0.74);
  const q = f.sheet;                                                       // closes the rooms from above: no sun falls through the hollow walls
  w.face([[q.u0, q.v0, z + 0.02], [q.u1, q.v0, z + 0.02], [q.u1, q.v1, z + 0.02], [q.u0, q.v1, z + 0.02]], [0, 0, -1], { tone: dark });
  for (const { at, half, way } of sides) {
    const o = half - 0.04, i = half - depth;
    w.face([at(-o, 0.04, z + 0.02), at(o, 0.04, z + 0.02), at(i, depth, z + 0.02), at(-i, depth, z + 0.02)], [0, 0, -1],
      { kind: KIND.ceiling, tone: [tones.ceiling, tones.ceiling, dark, dark], uv: [[-o, 0], [o, 0], [i, depth], [-i, depth]] });
    // Posts at the corners and every bay, a cantilever beam from each to the roof edge, diagonal beams at the corners.
    const size = f.verandah.postSize / 2, reach = half - POST_INSET, stations = [-reach];
    for (let s = reach; s > -reach + 1.5; s -= BAY) stations.push(s);
    for (const s of stations) {
      const corner = Math.abs(s) > reach - 0.01;
      const [p, q] = [at(s - size, POST_INSET - size, 0), at(s + size, POST_INSET + size, 0)];
      if (!corner || s > 0) w.box([Math.min(p[0], q[0]), Math.min(p[1], q[1]), f.baseZ], [Math.max(p[0], q[0]), Math.max(p[1], q[1]), z + 0.02], tones.post, 'zZ');
      const [a, b] = [at(s - 0.045, 0.05, 0), at(s + 0.045, depth, 0)];
      w.box([Math.min(a[0], b[0]), Math.min(a[1], b[1]), z - 0.08], [Math.max(a[0], b[0]), Math.max(a[1], b[1]), z + 0.02], tones.beam, 'Z');
    }
    const diagonal = (d, o, h) => at(half - d - o, d - o, h), t = 0.034;     // the diagonal at the far end of this side
    for (const o of [-t, t]) w.face([diagonal(0.09, o, z - 0.08), diagonal(depth, o, z - 0.08), diagonal(depth, o, z + 0.02), diagonal(0.09, o, z + 0.02)], diagonal(0, o, 0).map((x, i) => x - diagonal(0, 0, 0)[i]), { tone: tones.beam });
    w.face([diagonal(0.09, -t, z - 0.08), diagonal(depth, -t, z - 0.08), diagonal(depth, t, z - 0.08), diagonal(0.09, t, z - 0.08)], [0, 0, -1], { tone: tones.beam });
    w.face([diagonal(0.09, -t, z - 0.08), diagonal(0.09, t, z - 0.08), diagonal(0.09, t, z + 0.02), diagonal(0.09, -t, z + 0.02)], way(1, 0), { tone: tones.beam });
  }
}

function writeWalls(w, f, sides, tones, fine) {
  const base = f.baseZ, top = f.verandah.soffitZ + 0.02, depth = f.verandah.depth, height = top - base;
  const toneAt = (h) => tones.wall.map((t) => t * (h > height - 0.01 ? 0.72 : h < 0.01 ? 0.86 : 0.93));
  for (const { key, mid, half, at, way } of sides) {
    const reach = half - depth, start = key === 'S' || key === 'E' ? (key === 'S' ? reach + 0.25 : -reach + 0.52) : 0;   // first joint, from picture 03
    const wall = (s0, s1, h0, h1) => w.face([[s0, h0], [s1, h0], [s1, h1], [s0, h1]].map(([s, h]) => at(s, depth, base + h)), way(1, 0),
      { kind: KIND.panel, tone: [h0, h0, h1, h1].map(toneAt), uv: [[s0 - start, h0], [s1 - start, h0], [s1 - start, h1], [s0 - start, h1]] });
    const holes = OPENINGS[key].map(([kind, c, wide]) => ({ door: kind === 'door', s0: c - mid - wide / 2, s1: c - mid + wide / 2 })).sort((a, b) => a.s0 - b.s0);
    let from = -reach;
    for (const { door, s0, s1 } of holes) {
      const sill = door ? 0 : SILL, r = depth + REVEAL;
      wall(from, s0, 0, height); wall(s0, s1, HEAD, height); if (!door) wall(s0, s1, 0, sill);
      from = s1;
      const rect = (a, b, h0, h1, d, tone, kind) => w.face([at(a, d, base + h0), at(b, d, base + h0), at(b, d, base + h1), at(a, d, base + h1)], way(1, 0), { tone, kind, uv: [[0, h0 - sill], [b - a, h0 - sill], [b - a, h1 - sill], [0, h1 - sill]] });
      const frame = door ? 0.05 : 0.085, out = depth - (door ? 0.012 : 0.03), tone = door ? tones.doorFrame : tones.window, foot = door ? 0 : frame;
      // Frame proud of the wall, a leaf or two panes set back in it.
      rect(s0, s1, HEAD - frame, HEAD, out, tone); rect(s0, s0 + frame, sill, HEAD - frame, out, tone); rect(s1 - frame, s1, sill, HEAD - frame, out, tone);
      if (!door) rect(s0 + frame, s1 - frame, sill, sill + frame, out, tone);
      for (const [s, dir] of [[s0, -1], [s1, 1]]) {
        const jamb = (a, d0, d1, h0, h1, sign, t) => w.face([at(a, d0, base + h0), at(a, d1, base + h0), at(a, d1, base + h1), at(a, d0, base + h1)], at(sign, 0, 0).map((x, i) => x - at(0, 0, 0)[i]), { tone: t });
        jamb(s, out, depth, sill, HEAD, dir, tone);
        jamb(s - dir * frame, out, r, sill + foot, HEAD - frame, -dir, tone.map((t) => t * 0.8));
      }
      const ledge = (h, d0, d1, a, b, up, t) => w.face([at(a, d0, base + h), at(b, d0, base + h), at(b, d1, base + h), at(a, d1, base + h)], [0, 0, up], { tone: t });
      ledge(HEAD - frame, out, r, s0 + frame, s1 - frame, -1, tone.map((t) => t * 0.6));
      if (door) { rect(s0 + frame, s1 - frame, 0, HEAD - frame, r, tones.door); if (fine) rect(s1 - frame - 0.12, s1 - frame - 0.07, 0.95, 1.12, r - 0.02, tones.lip); continue; }
      ledge(HEAD, out, depth, s0, s1, 1, tone); ledge(sill + frame, out, r, s0 + frame, s1 - frame, 1, tone);
      const c = (s0 + s1) / 2;
      for (const [a, b, d] of [[s0 + frame, c + 0.03, r], [c - 0.03, s1 - frame, r - 0.02]]) rect(a, b, sill + frame, HEAD - frame, d, tones.glass, KIND.glass);
      rect(c - 0.03, c + 0.03, sill + frame, HEAD - frame, depth, tones.window);
    }
    wall(from, reach, 0, height);
  }
}

// Plinth over the whole outline: white, a cement-grey foot that follows the ground, the verandah floor on top.
function writePlinth(ctx, w, f, sides, tones) {
  const { groundZ } = ctx.site, z = f.baseZ;
  for (const { at, half, way } of sides) {
    const n = 6;
    for (let i = 0; i < n; i++) {
      const s = [-half + 2 * half * i / n, -half + 2 * half * (i + 1) / n], foot = s.map((x) => { const p = at(x, -0.1, 0); return Math.min(groundZ(p[0], p[1]) + 0.14, z - 0.1); });
      const strip = (lo, hi, tone) => w.face([at(s[0], 0, lo[0]), at(s[1], 0, lo[1]), at(s[1], 0, hi[1]), at(s[0], 0, hi[0])], way(1, 0), { tone, uv: [[s[0], lo[0]], [s[1], lo[1]], [s[1], hi[1]], [s[0], hi[0]]] });
      strip([-0.2, -0.2], foot, tones.foot); strip(foot, [z - 0.05, z - 0.05], tones.plinth);
    }
    // Thin nosing of the floor, then the floor itself as far as the wall.
    w.face([at(-half - 0.02, -0.02, z - 0.05), at(half + 0.02, -0.02, z - 0.05), at(half + 0.02, -0.02, z), at(-half - 0.02, -0.02, z)], way(1, 0), { tone: tones.nosing });
    w.face([at(-half - 0.02, -0.02, z - 0.05), at(half + 0.02, -0.02, z - 0.05), at(half, 0, z - 0.05), at(-half, 0, z - 0.05)], [0, 0, -1], { tone: tones.nosing });
    const o = half + 0.02, i = half - f.verandah.depth;
    w.face([at(-o, -0.02, z), at(o, -0.02, z), at(i, f.verandah.depth, z), at(-i, f.verandah.depth, z)], [0, 0, 1], { tone: tones.floor, uv: [[-o, 0], [o, 0], [i, 2], [-i, 2]] });
  }
}

// Flashing band between the verandah roof and the main roof, edge trims and ridge cap.
function writeMainRoofTrims(w, f, tones) {
  const q = f.sheet, low = f.verandah.innerZ, eave = f.eaveZ, ridge = f.ridgeZ, mid = f.ridgeU, o = 0.035, h = 0.06;
  for (const [edge, s] of [[q.u0, -1], [q.u1, 1]]) {
    const out = edge + s * o, line = (u, z) => [[u, q.v0 - o, z], [u, q.v1 + o, z]], quad = (a, b, way, tone) => w.face([...a, ...b.reverse()], way, { tone });
    quad([[edge, q.v0, low], [edge, q.v1, low]], [[edge, q.v0, eave], [edge, q.v1, eave]], [s, 0, 0], tones.band);
    quad(line(out, eave - h), line(out, eave), [s, 0, 0], tones.cap);
    quad(line(edge, eave), line(out, eave), [0, 0, 1], tones.cap);
    quad(line(edge, eave - h), line(out, eave - h), [0, 0, -1], tones.lip);
    quad(line(edge, low + 0.03), line(edge + s * 0.13, low + 0.02), [0, 0, 1], tones.cap);
    // Ridge cap over the ribs of this slope.
    const fall = (u) => ridge - Math.abs(u - mid) * (ridge - eave) / (q.u1 - mid), cap = mid + s * 0.21;
    quad([[mid, q.v0 - o, ridge + 0.04], [mid, q.v1 + o, ridge + 0.04]], [[cap, q.v0 - o, fall(cap) + 0.03], [cap, q.v1 + o, fall(cap) + 0.03]], [0, 0, 1], tones.cap);
    quad([[cap, q.v0 - o, fall(cap) + 0.03], [cap, q.v1 + o, fall(cap) + 0.03]], [[cap, q.v0 - o, fall(cap)], [cap, q.v1 + o, fall(cap)]], [s, 0, 0], tones.under);
    for (const [v, t] of [[q.v0, -1], [q.v1, 1]]) {
      const n = v + t * o;
      w.face([[edge, v, low], [mid, v, low], [mid, v, ridge], [edge, v, eave]], [0, t, 0], { tone: tones.band });
      w.face([[out, n, eave - h], [mid, n, ridge - h], [mid, n, ridge], [out, n, eave]], [0, t, 0], { tone: tones.cap });
      w.face([[out, n, eave], [mid, n, ridge], [mid, v, ridge], [out, v, eave]], [0, 0, 1], { tone: tones.cap });
      w.face([[edge, v, low + 0.03], [mid, v, low + 0.03], [mid, v + t * 0.13, low + 0.02], [edge, v + t * 0.13, low + 0.02]], [0, 0, 1], { tone: tones.cap });
      w.face([[mid, n, ridge], [cap, n, fall(cap)], [cap, n, fall(cap) + 0.03], [mid, n, ridge + 0.04]], [0, t, 0], { tone: tones.cap });
    }
  }
}

function slopeMesh(ctx, id, material, tone) {
  const { THREE, site } = ctx, w = new Mesher(THREE), plane = site.ROOF_PLANES[id], ring = plane.corners.map((c) => [...site.p2b(c[0], c[1]), c[2]]);
  const mid = plane.width / 2;
  w.face(ring, [0, 0, 1], { kind: KIND.sheet, tone, uv: [[-mid, 0], [mid, 0], [mid, plane.length], [-mid, plane.length]] });
  const mesh = new THREE.Mesh(w.geometry(), material);
  mesh.name = `front-building-roof-${id}`;
  mesh.userData = { kind: 'building', label: plane.name };
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// Light closed stand-in of both roofs for the shading analysis.
function occluder(ctx, f, sides) {
  const { THREE } = ctx, w = new Mesher(THREE), q = f.sheet, tone = [1, 1, 1], va = f.verandah;
  for (const { at, half, way } of sides) {
    const rows = [[va.depth, va.innerZ], [BEND, va.edgeTopZ], [0, va.edgeTopZ - BEND], [0, va.soffitZ]];
    for (let i = 1; i < rows.length; i++) {
      const [[d0, z0], [d1, z1]] = [rows[i - 1], rows[i]];
      w.face([at(d0 - half, d0, z0), at(half - d0, d0, z0), at(half - d1, d1, z1), at(d1 - half, d1, z1)], way(1, i === 3 ? 0 : 1), { tone });
    }
  }
  for (const [edge, s] of [[q.u0, -1], [q.u1, 1]]) {
    w.face([[edge, q.v0, f.eaveZ], [edge, q.v1, f.eaveZ], [f.ridgeU, q.v1, f.ridgeZ], [f.ridgeU, q.v0, f.ridgeZ]], [0, 0, 1], { tone });
    w.face([[edge, q.v0, va.innerZ], [edge, q.v1, va.innerZ], [edge, q.v1, f.eaveZ], [edge, q.v0, f.eaveZ]], [s, 0, 0], { tone });
    for (const [v, t] of [[q.v0, -1], [q.v1, 1]]) w.face([[edge, v, va.innerZ], [f.ridgeU, v, va.innerZ], [f.ridgeU, v, f.ridgeZ], [edge, v, f.eaveZ]], [0, t, 0], { tone });
  }
  const mesh = new THREE.Mesh(w.geometry(), new THREE.MeshBasicMaterial());
  mesh.name = 'front-building-occluder';
  mesh.visible = false;
  mesh.userData.occluderCategory = 'buildings';
  return mesh;
}

export async function buildFrontBuilding(ctx) {
  const { THREE, site } = ctx, f = site.BUILDING.front, sides = sidesOf(f), fine = ctx.quality !== 'low', c = (css, gain) => toneOf(THREE, css, gain);
  // The walls are grey against the white plinth, as in the January 2023 pictures.
  const tones = { edge: c('#d2d1ca'), sheetTop: c(f.sheet.color), cap: c('#e3e2dc'), band: c('#d4d3cd'), lip: c('#6f716f'), under: c('#b9b9b4'), ceiling: c('#d3d8da', 0.86), post: c(f.verandah.post), beam: c(f.verandah.beam),
    wall: c(f.wall).map((t, i) => t * 0.78 * [1.02, 1, 0.94][i]), window: c(f.openings.window), glass: c('#2c302e'), door: c(f.openings.door, 0.7), doorFrame: c(f.openings.door), plinth: c(f.plinth.color), foot: c('#9a9890'), nosing: c('#c9c8c2'), floor: c('#a5a39b') };
  const group = new THREE.Group();
  group.name = 'front-building';
  group.userData = { kind: 'building', occluderCategory: 'buildings' };
  const material = frontMaterial(ctx), w = new Mesher(THREE);
  writeVerandahRoof(w, f, sides, tones, fine);
  writeCeiling(w, f, sides, tones);
  writeWalls(w, f, sides, tones, fine);
  writePlinth(ctx, w, f, sides, tones);
  writeMainRoofTrims(w, f, tones);

  const body = new THREE.Mesh(w.geometry(), material);
  body.name = 'front-building-body';
  body.userData = { kind: 'building', label: 'Front building' };
  body.castShadow = body.receiveShadow = true;
  const roofMeshes = { FE: slopeMesh(ctx, 'FE', material, tones.sheetTop), FW: slopeMesh(ctx, 'FW', material, tones.sheetTop) };
  const proxy = occluder(ctx, f, sides);
  group.add(body, roofMeshes.FE, roofMeshes.FW, proxy);
  ctx.registerOccluder(proxy);

  const stats = { tris: w.tris + 4, drawCalls: 3 };
  const finish = async () => {
    await ctx.breathe();
    // The surroundings join the body mesh, so they cost no draw call.
    const extra = await writeSurroundings(ctx, w, f, tones);
    body.geometry.dispose();
    body.geometry = w.geometry();
    if (extra.group) group.add(extra.group);
    stats.tris = w.tris + 4 + extra.tris;
    stats.drawCalls = 3 + extra.drawCalls;
    ctx.invalidate();
  };
  return { group, occluders: [proxy], roofMeshes, finish, stats };
}
