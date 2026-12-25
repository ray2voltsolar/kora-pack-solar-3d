// Service yard in the south-west corner (picture 05) and the sheet-roofed building outside the gate.
import { build as surface } from '../kit/surfaces.js';
import { Geo, rng, shade, paint } from '../kit/electrical-util.js';
import { at, makeMesh, merged, mix, sheet, sheetRoof } from './yard-mesh.js';

const CONCRETE = 0xb3aea3, DAMP = 0x77766c, STEEL = 0x8d9596, DARK = 0x33393b, PLASTER = 0xe6e0d3;
const SILVER = 0xf1f6fa, GREY_ROOF = 0xb4b7b7;

const bounds = (ring) => { const u = ring.map((p) => p[0]), v = ring.map((p) => p[1]); return [Math.min(...u), Math.min(...v), Math.max(...u), Math.max(...v)]; };
/** Counter-clockwise rounded rectangle in u, v. */
function rounded([u0, v0, u1, v1], r, n, grow = 0) {
  const R = Math.max(0.02, r + grow), out = [];
  [[u1 - r, v1 - r, 0], [u0 + r, v1 - r, 1], [u0 + r, v0 + r, 2], [u1 - r, v0 + r, 3]].forEach(([u, v, q]) => {
    for (let i = 0; i <= n; i++) { const a = (q + i / n) * Math.PI / 2; out.push([u + R * Math.cos(a), v + R * Math.sin(a)]); }
  });
  return out;
}

/** Flat opening on a wall seen from (nu, nv): dark reveal, then the leaf. */
function door(g, [u, v], [nu, nv], width, y0, y1, color) {
  for (const [o, w, h, c] of [[0.02, width + 0.12, y1 + 0.06, 0x5b5a55], [0.035, width, y1, color]]) {
    const du = -nv * w / 2, dv = nu * w / 2, p = (s, y) => at(u + nu * o + du * s, v + nv * o + dv * s, y);
    g.quad(p(-1, y0), p(1, y0), p(1, h), p(-1, h), c);
  }
}

/** Sheet-clad walls round a counter-clockwise ring; top(u, v) gives the height of the wall head. */
function cladding(s, ring, foot, top, color) {
  ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; sheet(s, at(...a, foot(...a)), at(...b, foot(...b)), at(...b, top(...b)), at(...a, top(...a)), color); });
}

function silverShed(site, g, s, item, ribs) {
  // Its west side stands on the line of the boundary wall, which is not square to the yard.
  const [, v0, u1, v1] = bounds(item.polygon), wall = site.COMPOUND.polygonB, i = wall.findIndex(([, v], k) => v > v1 && wall[k + 1]?.[1] <= v1);
  const west = (v) => { const k = v < wall[i + 1][1] ? i + 1 : i, [a, b] = [wall[k], wall[k + 1]]; return a[0] + (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]) + 0.04; };
  const ring = [[west(v0), v0], [u1, v0], [u1, v1], [west(v1), v1]], y0 = site.groundZ(u1, (v0 + v1) / 2);
  const top = (u) => y0 + item.h - 0.05 - 0.05 * (u - ring[0][0]);
  cladding(s, ring, () => y0 - 0.05, top, SILVER);
  const o = 0.16, r = (u, v) => at(u, v, top(u) + 0.05);
  sheetRoof(s, [r(west(v1) - o, v1 + o), r(west(v0) - o, v0 - o), r(u1 + o, v0 - o), r(u1 + o, v1 + o)], 0xe9e7e2, { ribs, edge: DARK });
  door(g, [u1, v0 + 1.35], [1, 0], 1.5, y0 + 0.02, y0 + 2.05, 0x7c8a8e);
}

function blueBox(site, g, item) {
  const [u0, v0, u1, v1] = bounds(item.polygon), y = site.groundZ(u0, v0), u = (u0 + u1) / 2, v = (v0 + v1) / 2;
  g.box(u, y + item.h / 2, -v, u1 - u0, item.h, v1 - v0, 0xb6cbd0, { skip: 'yY' });
  g.box(u, y + item.h + 0.03, -v, u1 - u0 + 0.24, 0.09, v1 - v0 + 0.24, 0x35524c);
  door(g, [u1, v], [1, 0], 0.7, y + 0.1, y + item.h - 0.12, 0x8fa9b0);
}

function tank(site, g, item, low) {
  const box = bounds(item.polygon), r = item.corner || 0.12, n = item.corner ? (low ? 3 : 6) : 1, y = site.groundZ(box[0], box[1]), green = item.id === 'SY-TANK-G';
  const top = y + item.h, level = top - 0.24, outer = rounded(box, r, n), inner = rounded(box, r, n, -0.2);
  const skin = green ? 0x9ea096 : CONCRETE, [cu, cv] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
  outer.forEach((a, i) => {
    const j = (i + 1) % outer.length, b = outer[j], c = inner[j], d = inner[i];
    g.quad(at(...a, y - 0.1), at(...b, y - 0.1), at(...b, top), at(...a, top), skin);
    g.quad(at(...a, top), at(...b, top), at(...c, top), at(...d, top), shade(CONCRETE, 1.12));
    g.quad(at(...c, level - 0.02), at(...d, level - 0.02), at(...d, top), at(...c, top), green ? 0x3c4a3c : DAMP);
    g.tri(at(...d, level), at(...c, level), at(cu, cv, level), green ? 0x1d3a2b : 0x68675c);
  });
}

function longRoof(site, g, s, item, low, ribs) {
  const [u0, v0, u1, v1] = bounds(item.polygon), y = site.groundZ(u0, v0), high = y + item.h, eave = high - 0.28, bays = 4;
  for (let i = 0; i <= bays; i++) {
    const u = u0 + 0.25 + (u1 - u0 - 0.5) * i / bays;
    for (const [v, h] of [[v0 + 0.2, eave], [v1 - 0.2, high]]) g.tube(at(u, v, y - 0.05), at(u, v, h - 0.08), 0.05, low ? 4 : 8, STEEL);
    g.tube(at(u, v0, eave - 0.09), at(u, v1, high - 0.09), 0.035, 4, STEEL);
  }
  for (const [v, h] of [[v0 + 0.2, eave], [v1 - 0.2, high]]) g.box((u0 + u1) / 2, h - 0.05, -v, u1 - u0, 0.06, 0.05, STEEL);
  sheetRoof(s, [at(u0, v0, eave), at(u1, v0, eave), at(u1, v1, high), at(u0, v1, high)], GREY_ROOF, { ribs, edge: 0x7d8283 });
  g.box((u0 + u1) / 2, y + 0.45, -v1 + 0.25, u1 - u0 - 0.4, 0.9, 0.15, CONCRETE, { skip: 'y' });   // low block wall on the north side (assumed)
}

function rooms(site, g, s, item, ribs) {
  const [u0, v0, u1, v1] = bounds(item.polygon), y = site.groundZ(u0, v0);
  // Shares of the row, height below the tallest, roof and wall colours: pink at both ends, white in the middle (picture 05).
  const row = [[0.19, 0, 0xe2b3a2, PLASTER], [0.2, 0.18, 0xe9c4b4, 0xd9dcd6], [0.22, 0.05, 0xf4f2ec, PLASTER], [0.17, 0.22, 0xefebe2, 0xdfe3e2], [0.22, 0.1, 0xe4b9a9, PLASTER]];
  let u = u0;
  row.forEach(([share, drop, roof, wall], i) => {
    const w = (u1 - u0) * share, h = y + item.h - drop, e = u + w - 0.06;
    g.box((u + e) / 2, (y + h - 0.12) / 2 - 0.05, -(v0 + v1) / 2, e - u, h - y - 0.02, v1 - v0, wall, { skip: 'yY' });
    sheetRoof(s, [at(u - 0.02, v0 - 0.3, h - 0.14), at(e + 0.04, v0 - 0.3, h - 0.14), at(e + 0.04, v1 + 0.12, h), at(u - 0.02, v1 + 0.12, h)], roof, { ribs, edge: shade(roof, 0.72) });
    const m = u + w * (i % 2 ? 0.32 : 0.36);
    door(g, [m, v0], [0, -1], 0.8, y + 0.04, y + 1.95, [0x55707a, 0x6d5a48, 0x55707a, 0x7b8482, 0x6d5a48][i]);
    const k = u + w * 0.76, p = (du, z) => at(k + du, v0 - 0.02, z);
    g.quad(p(-0.25, y + 1.35), p(0.25, y + 1.35), p(0.25, y + 1.8), p(-0.25, y + 1.8), DARK);
    u += w;
  });
}

function scrap(site, g, item, low) {
  const [u0, v0, u1, v1] = bounds(item.polygon), y = site.groundZ(u1, v0), random = rng(812), size = 0.8;
  const inside = (u, v) => site.pointInRing(u, v, item.polygon), pick = (list) => shade(list[Math.floor(random() * list.length)], 0.86 + random() * 0.16);
  const heap = (u, v) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => inside(u + a * 0.6, v + b * 0.6)) ? item.h * (0.42 + 0.26 * Math.sin(u * 1.7 + 1) * Math.sin(v * 1.15)) : 0;
  // The heap itself, in the dull colours of pressed waste ...
  const nu = Math.ceil((u1 - u0) / size), nv = Math.ceil((v1 - v0) / size), p = (i, j) => { const u = Math.min(u1, u0 + i * size), v = Math.min(v1, v0 + j * size); return at(u, v, y + heap(u, v) - 0.02); };
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (!inside(Math.min(u1 - 0.05, u0 + (i + 0.5) * size), Math.min(v1 - 0.05, v0 + (j + 0.5) * size))) continue;
    g.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), pick([0x8a7a66, 0x9c8c76, 0x6f6257]));
  }
  // ... covered with loose board, paper and film lying at all angles.
  const count = low ? 260 : 560;
  for (let k = 0; k < count;) {
    const u = u0 + random() * (u1 - u0), v = v0 + random() * (v1 - v0);
    if (!inside(u, v)) continue;
    k++;
    const a = random() * Math.PI, l = 0.12 + random() * 0.26, w = l * (0.35 + random() * 0.6), c = Math.cos(a), s = Math.sin(a), tilt = (random() - 0.5) * 1.1, roll = (random() - 0.5) * 0.9, h = y + heap(u, v) + 0.05 + random() * 0.16;
    const q = (e, f) => at(u + e * l * c - f * w * s, v + e * l * s + f * w * c, h + e * l * tilt + f * w * roll);
    g.quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), pick([0xe6dfd0, 0xddd3c0, 0xcfc4b0, 0xb9aa92, 0xb0936c, 0xa0835c, 0x5a5250, 0x4b4546, 0x99958c]));
  }
  // Pressed bales, stacked along the lane.
  const bale = (u, v, h, turn) => {
    const c = [0xb49a77, 0xdedad1, 0x68626a, 0xa48a69, 0xcfcac0][Math.floor(random() * 5)];
    g.box(u, y + h + 0.31, -v, 1.02, 0.62, 0.7, c, { ry: turn, skip: 'y' });
    if (!low) for (const d of [-0.25, 0.25]) g.box(u + d * Math.cos(turn), y + h + 0.31, -v - d * Math.sin(turn), 0.025, 0.635, 0.715, shade(c, 0.6), { ry: turn, skip: 'yxX' });
  };
  for (let i = 0; i < 9; i++) {
    const v = v0 + 0.6 + i * 0.86;
    bale(u1 - 0.6, v, 0, (random() - 0.5) * 0.18);
    if (i % 3) bale(u1 - 0.62, v + 0.1, 0.62, (random() - 0.5) * 0.3);
    if (i < 6) bale(u1 - 1.8, v + 0.2, 0, (random() - 0.5) * 0.4);
  }
}

/** The building outside the gate: plain sheet shed, one slope (still 01 does not show it: form assumed). */
function outsideShed(site, g, s, { polygonB: poly, h }, ribs) {
  const ring = site.ringArea(poly) > 0 ? poly : [...poly].reverse(), foot = (u, v) => site.groundZ(u, v) - 0.15, base = Math.max(...ring.map((p) => site.groundZ(...p)));
  const [, v0, , v1] = bounds(ring), top = (u, v) => base + h - 0.7 * (v1 - v) / (v1 - v0), c = ring.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
  cladding(s, ring, foot, (u, v) => top(u, v) - 0.04, 0xdfe0db);
  let q = ring.map((p) => mix(c, p, 1.07)).map(([u, v]) => at(u, v, top(u, v) + 0.04));
  const south = q.map((p) => p[2]).indexOf(Math.max(...q.map((p) => p[2])));            // the ribs run up the slope from the south edge
  const first = q[(south + 1) % 4][2] > q[(south + 3) % 4][2] ? south : (south + 3) % 4;
  q = q.map((_, i) => q[(first + i) % 4]);
  sheetRoof(s, q, 0xc3c6c5, { ribs, edge: 0x5d6466 });
  const i = ring.reduce((m, p, k) => { const e = ring[(k + 1) % 4]; return p[0] + e[0] < m[1] ? [k, p[0] + e[0]] : m; }, [0, Infinity])[0], [a, b] = [ring[i], ring[(i + 1) % 4]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const m = mix(a, b, 0.4), y = site.groundZ(...m);
  door(g, m, [(b[1] - a[1]) / l, (a[0] - b[0]) / l], 2.6, y, y + 2.7, 0x6f7c80);
}

export async function buildService(ctx) {
  const { THREE, site } = ctx, low = ctx.quality === 'low', ribs = !low, g = new Geo(), s = new Geo();
  const kit = await surface(ctx, { item: 'ribsheetwall', detail: low ? 'low' : 'high' }), item = Object.fromEntries(site.COMPOUND.serviceYard.items.map((i) => [i.id, i]));
  silverShed(site, g, s, item['SY-SHED'], ribs);
  blueBox(site, g, item['SY-BOX']);
  for (const id of ['SY-TANK-G', 'SY-TANK-1', 'SY-TANK-2']) tank(site, g, item[id], low);
  await ctx.breathe();
  longRoof(site, g, s, item['SY-ROOF'], low, ribs);
  rooms(site, g, s, item['SY-ROOMS'], ribs);
  scrap(site, g, item['SY-SCRAP'], low);
  for (const n of site.NEIGHBOURS) outsideShed(site, g, s, n, ribs);
  // Pipe from tank to tank along their north side (assumed).
  const y = item['SY-TANK-1'].h + 0.12, pipe = [[-59.6, -65.9, 1.02], [-59.6, -65.2, 1.02], [-55.6, -65.2, y], [-55.6, -66.5, y]];
  g.path(pipe.map((p) => at(...p)), 0.06, low ? 4 : 8, 0xc9cdcd);
  g.path([[-55.6, -65.2, y], [-50.7, -65.2, y], [-50.7, -66.7, y]].map((p) => at(...p)), 0.06, low ? 4 : 8, 0xc9cdcd);
  const skin = kit.material.clone();
  Object.assign(skin, { name: 'yard-sheet', vertexColors: true, onBeforeCompile: kit.material.onBeforeCompile, customProgramCacheKey: kit.material.customProgramCacheKey });
  const label = 'Service yard';
  return [
    makeMesh(ctx, 'service-yard', merged([g.build(THREE)]), paint(ctx, low ? 'low' : 'high'), { label }),
    makeMesh(ctx, 'service-yard-sheet', merged([s.build(THREE)]), skin, { label }),
  ];
}
