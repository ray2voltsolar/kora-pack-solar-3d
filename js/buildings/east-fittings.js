// Everything fixed to the east wall and standing at the edge of the loading walkway: windows, rain-water pipes, doors, railing,
// the two rooms under the canopy, services. All of it goes into the shared writers of east.js.
import { rgb } from './shell-mesh.js';

// Prism between two points, for pipes and rails.
export function rod(w, a, b, radius, sides, colour, caps = false) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d), t = d.map((x) => x / len);
  const h = Math.abs(t[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const x = cross(t, h), k = Math.hypot(...x), p = x.map((n) => n / k), q = cross(p, t);
  const ring = (o) => Array.from({ length: sides }, (_, i) => { const f = (i + 0.5) / sides * Math.PI * 2; return o.map((n, j) => n + radius * (p[j] * Math.cos(f) + q[j] * Math.sin(f))); });
  const ra = ring(a), rb = ring(b);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides, f = (i + 1) / sides * Math.PI * 2;
    w.face([ra[i], ra[j], rb[j], rb[i]], p.map((n, e) => n * Math.cos(f) + q[e] * Math.sin(f)), { colour });
  }
  if (caps) { w.face(ra, t.map((n) => -n), { colour }); w.face(rb, t, { colour }); }
}

// Wall panel v0..v1, z0..z1 with openings [middle v, half width, z from, z to] left out: nothing lies behind the doors and windows set into it.
function around([v0, v1, z0, z1], openings, patch) {
  const put = (a, b, c, d) => { if (b > a && d > c) patch(a, b, c, d); };
  let from = v0;
  for (const [v, half, lo, hi] of [...openings].sort((p, q) => p[0] - q[0])) {
    put(from, v - half, z0, z1);
    put(v - half, v + half, z0, lo);
    put(v - half, v + half, hi, z1);
    from = v + half;
  }
  put(from, v1, z0, z1);
}

export function writeFittings(ctx, w, set) {
  const { THREE, site } = ctx, { canopy: c, floor, edge, sheet, plaster, fine, shutters, rooms, room, rails, doors, lowWindows, clear } = set;
  const b = site.BUILDING, m = b.main, wall = m.u1, tone = (css, k) => rgb(THREE, css, k);
  const trim = tone(m.trim), dark = tone(m.eastWindows.color), steel = tone('#a5a199'), galvanised = tone('#aaa8a0'), yellow = tone('#d6bd6c'), black = tone('#26272a');
  const glass = w.glass, box = (lo, hi, colour, skip) => w.trims.box(lo, hi, { colour }, skip);
  const pane = (v0, v1, z0, z1, u, colour, writer = glass) => writer.face([[u, v0, z0], [u, v1, z0], [u, v1, z1], [u, v0, z1]], [1, 0, 0], { colour });

  const plinth = plaster.tint(m.plinth), along = (axis) => (p) => [p[axis] / plaster.tile, p[2] / plaster.tile];
  // Below the canopy the wall is plastered over the foot of the cladding; it lies in shade and is clearly darker than the wall above — from photos 8, 10, 12.
  const corner = b.frontWall.v + b.frontWall.thickness - b.frontWall.returnDepth;       // where the pier of the front wall begins
  const low = 0.25, joint = m.plinthZ - 0.03, skin = (z) => wall + 0.012 + 0.038 * Math.min(1, (z - low) / (joint - low));
  const shade = (p) => plinth.map((t, i) => t * [1, 0.97, 0.89][i] * (0.86 - 0.05 * p[2]));
  const patch = (v0, v1, z0, z1) => w.render.face([[skin(z0), v0, z0], [skin(z0), v1, z0], [skin(z1), v1, z1], [skin(z1), v0, z1]], [1, 0, 0], { uv: along(1), colour: shade });
  const doorway = (d) => [d.v, 0.5, floor, floor + 2.1];
  around([c.v0, corner, low, joint], [...shutters.map((d) => [d.v, d.w / 2, low, joint]), ...doors.filter((d) => !d.u).map(doorway), ...lowWindows.map((o) => [o.v, o.half - 0.03, o.z0, o.z1 - 0.02])], patch);
  patch(c.v0, corner, joint, c.top(wall));
  w.render.face([[wall, corner, low], ...[low, joint, c.top(wall)].map((z) => [skin(z), corner, z]), [wall, corner, c.top(wall)]], [0, 1, 0], { uv: along(0), colour: shade });
  // Upper windows, one in the middle of each bay: a dark strip of 1.0 m from just above the canopy to 1.8 m below the eave — from photos 8, 10, 12.
  const bays = b.bayLines.slice(1).map((v, i) => (v + b.bayLines[i]) / 2);
  const lo = c.top(wall) + 0.2, hi = b.eaveZ - 1.85, half = 0.5, olive = tone('#3d3a2f'), bar = tone('#524f45');
  bays.forEach((v, i) => {
    const f = 0.045, u = wall + 0.07;
    pane(v - half + f, v + half - f, lo + f, hi - f, wall + 0.035, olive.map((t) => t * (0.8 + 0.12 * (i % 4))));
    box([wall, v - half, lo], [u, v - half + f, hi], trim, 'uz'); box([wall, v + half - f, lo], [u, v + half, hi], trim, 'uz');
    box([wall, v - half, hi - f], [u + 0.03, v + half, hi], trim, 'uvV'); box([wall, v - half, lo - 0.02], [u + 0.04, v + half, lo + f], trim, 'uvV');
    for (const d of [-0.17, 0.17]) box([wall + 0.036, v + d - 0.013, lo + f], [wall + 0.055, v + d + 0.013, hi - f], bar, 'uzZ');
    box([wall + 0.036, v - half + f, lo + 0.86], [wall + 0.06, v + half - f, lo + 0.9], bar, 'uvV');
  });

  // Rain-water pipes from the outlet heads of the eave gutter to the canopy roof (photos 10, 12).
  const north = corner - 0.32, pipe = tone(b.roof.gutter.color, 0.86);
  for (const line of b.bayLines) {
    const v = Math.min(Math.max(line, m.v0 + 0.3), north), z1 = b.eaveZ - b.roof.gutter.depth - 0.4, z0 = c.top(wall) + 0.26;
    box([wall + 0.062, v - 0.052, z0], [wall + 0.168, v + 0.052, z1], pipe, 'zZ');
    w.trims.face([[wall + 0.062, v - 0.052, z0], [wall + 0.062, v + 0.052, z0], [wall + 0.31, v + 0.052, z0 - 0.17], [wall + 0.31, v - 0.052, z0 - 0.17]], [-1, 0, -1], { colour: pipe });
    w.trims.face([[wall + 0.168, v - 0.052, z0], [wall + 0.168, v + 0.052, z0], [wall + 0.36, v + 0.052, z0 - 0.12], [wall + 0.36, v - 0.052, z0 - 0.12]], [1, 0, 1], { colour: pipe });
    for (const s of [-1, 1]) w.trims.face([[wall + 0.062, v + s * 0.052, z0], [wall + 0.168, v + s * 0.052, z0], [wall + 0.36, v + s * 0.052, z0 - 0.12], [wall + 0.31, v + s * 0.052, z0 - 0.17]], [0, s, 0], { colour: pipe });
    if (fine) for (const z of [z0 + 0.5, (z0 + z1) / 2, z1 - 0.45]) box([wall, v - 0.085, z - 0.02], [wall + 0.174, v + 0.085, z + 0.02], trim, 'u');
  }

  // Roller shutters: slatted curtain (the ribbed sheet at two fifths of its size), guides, hood, bottom rail, bollards.
  for (const d of shutters) {
    const v0 = d.v - d.w / 2, v1 = d.v + d.w / 2, z1 = floor + d.h, uv = (p) => [p[2] * 2.5 / sheet.tile, p[1] * 2.5 / sheet.tile];
    w.sheet.face([[wall + 0.07, v0, floor], [wall + 0.07, v1, floor], [wall + 0.07, v1, z1], [wall + 0.07, v0, z1]], [1, 0, 0], { uv, colour: sheet.tint('#98958c') });
    for (const v of [v0, v1]) box([wall, v - 0.06, floor], [wall + 0.125, v + 0.06, z1], steel, 'uzZ');
    box([wall, v0 - 0.14, z1], [wall + 0.36, v1 + 0.14, z1 + 0.34], tone('#a8a59d'), 'u');
    box([wall + 0.055, v0 + 0.06, floor + 0.01], [wall + 0.1, v1 - 0.06, floor + 0.12], tone('#75726b'), 'uz');
    if (fine) {
      for (const v of [d.v - 0.9, d.v + 0.9]) box([wall + 0.075, v - 0.09, floor + 0.55], [wall + 0.11, v + 0.09, floor + 0.6], black, 'u');
      box([wall, v1 + 0.28, floor + 1.2], [wall + 0.09, v1 + 0.44, floor + 1.45], tone('#c9c9c2'), 'u');
      for (const [z, css] of [[1.36, '#3f7a4c'], [1.28, '#a83a32']]) box([wall + 0.09, v1 + 0.335, floor + z], [wall + 0.105, v1 + 0.385, floor + z + 0.05], tone(css), 'u');
    }
    const n = fine ? 12 : 8;
    for (const v of [v0 - 0.62, v1 + 0.62]) {
      for (let i = 0; i < 5; i++) rod(w.trims, [wall + 0.85, v, floor + i * 0.19], [wall + 0.85, v, floor + (i + 1) * 0.19], 0.07, n, i % 2 ? black : tone('#e0b22c'), i === 4);
    }
  }

  // Flush steel personnel doors.
  for (const d of doors) {
    const w0 = 0.5, z1 = floor + 2.1, u = d.u ?? wall, leaf = tone('#87857d');
    for (const v of [d.v - w0, d.v + w0]) box([u, v - 0.05, floor], [u + 0.085, v + 0.05, z1 + 0.05], steel, 'uz');
    box([u, d.v - w0, z1], [u + 0.085, d.v + w0, z1 + 0.05], steel, 'uvV');
    pane(d.v - w0 + 0.05, d.v + w0 - 0.05, floor, z1, u + 0.055, leaf, w.trims);
    pane(d.v + 0.12, d.v + 0.3, floor + 1.25, floor + 1.8, u + 0.063, dark);
    box([u + 0.055, d.v - 0.4, floor + 1.0], [u + 0.115, d.v - 0.28, floor + 1.04], black, 'u');
    box([u, d.v - w0 - 0.1, floor], [u + 0.3, d.v + w0 + 0.1, floor + 0.02], tone('#94896f'), 'uz');
  }

  // Low windows under the canopy: two sashes behind a white grille — from photos 10, 12.
  for (const { v, half: h, z0, z1 } of lowWindows) {
    const f = 0.06;
    pane(v - h, v + h, z0, z1, wall + 0.045, dark);
    for (const x of [v - h, v - f / 2, v + h - f]) box([wall, x, z0], [wall + 0.075, x + f, z1], trim, 'uzZ');
    box([wall, v - h, z1 - f], [wall + 0.075, v + h, z1], trim, 'uvV'); box([wall, v - h - 0.05, z0 - 0.05], [wall + 0.11, v + h + 0.05, z0 + 0.02], trim, 'u');
    for (let i = 1; i < 10; i++) if (i !== 5) rod(w.trims, [wall + 0.085, v - h + i * h / 5, z0], [wall + 0.085, v - h + i * h / 5, z1], h > 1 ? 0.014 : 0.008, 4, trim);
  }

  // Fire-water pipe with its landing valve, and the red hose cabinet beside its riser.
  {
    const { u, v0, v1, z, end } = set.pipe, oxide = tone('#5f2f26'), r = 0.057, sides = fine ? 8 : 6;
    rod(w.trims, [u, v0, floor], [u, v0, z], r, sides, oxide);
    rod(w.trims, [u, v0 - r, z], [u, v1 + r, z], r, sides, oxide, true);
    rod(w.trims, [u, v1, end - r], [u, v1, z], r, sides, oxide, true);
    rod(w.trims, [wall, v1, z - 0.02], [u, v1, z - 0.02], r * 0.9, sides, oxide);
    rod(w.trims, [u, v1, end], [u, v1 - 0.34, end], 0.045, sides, black);
    rod(w.trims, [u, v1 - 0.34, end], [u, v1 - 0.45, end], 0.068, sides, black, true);
    if (fine) rod(w.trims, [u + 0.14, v1 - 0.17, end], [u + 0.16, v1 - 0.17, end], 0.085, 10, tone('#7c241d'), true), rod(w.trims, [u, v1 - 0.17, end], [u + 0.14, v1 - 0.17, end], 0.018, 4, black);
    for (const [a, h] of [[v0, 1.5], [v1, 2.2]]) box([wall, a - r - 0.01, h - 0.02], [u + r + 0.008, a + r + 0.01, h + 0.02], galvanised, 'u');
    for (const f of [0.3, 0.68]) box([wall, v0 + f * (v1 - v0) - 0.025, z - r - 0.03], [u + r, v0 + f * (v1 - v0) + 0.025, z - r], steel, 'u');
    box([wall, set.cabinet - 0.32, floor + 0.92], [wall + 0.2, set.cabinet + 0.32, floor + 1.72], tone('#a02b22'), 'u');
    pane(set.cabinet - 0.22, set.cabinet + 0.22, floor + 1.08, floor + 1.56, wall + 0.206, tone('#8f979a', 0.6), w.trims);
  }

  // Yellow railing on a low white kerb wall. In the stills the driveway lies lower than the walkway and shows a white face under the
  // railing; the ground of the model is level there, so the face stands above it as a kerb and reaches below ground — from photo 8.
  const kerb = plaster.tint('#eceae2'), n = fine ? 8 : 6;
  for (const [v0, v1] of rails) {
    const k = [edge - 0.09, edge + 0.09], top = floor + 0.32, foul = kerb.map((t, i) => t * [0.72, 0.66, 0.58][i]);
    w.render.face([[k[1], v0, 0.12], [k[1], v1, 0.12], [k[1], v1, top], [k[1], v0, top]], [1, 0, 0], { uv: along(1), colour: kerb });
    w.render.face([[k[1], v0, -1], [k[1], v1, -1], [k[1], v1, 0.12], [k[1], v0, 0.12]], [1, 0, 0], { uv: along(1), colour: (p) => (p[2] > 0 ? kerb : foul) });
    w.render.face([[k[0], v0, floor], [k[0], v1, floor], [k[0], v1, top], [k[0], v0, top]], [-1, 0, 0], { uv: along(1), colour: kerb.map((t) => t * 0.86) });
    w.render.face([[k[0], v0, top], [k[0], v1, top], [k[1], v1, top], [k[1], v0, top]], [0, 0, 1], { uv: (p) => [p[1] / plaster.tile, p[0] / plaster.tile], colour: kerb });
    for (const [v, s] of [[v0, -1], [v1, 1]]) w.render.face([[k[0], v, 0], [k[1], v, 0], [k[1], v, top], [k[0], v, top]], [0, s, 0], { uv: along(0), colour: kerb });
    const count = Math.max(1, Math.round((v1 - v0 - 0.2) / 3.4)), step = (v1 - v0 - 0.2) / count;       // 3.4 m between posts, 2.0 m high, one rail at 1.5 m — from photos 10, 12 (camera fits)
    for (let i = 0; i <= count; i++) {
      const v = v0 + 0.1 + i * step;
      rod(w.trims, [edge, v, top], [edge, v, 2.0], 0.026, n, yellow, true);
      if (fine) box([edge - 0.06, v - 0.06, top], [edge + 0.06, v + 0.06, top + 0.01], yellow, 'z');
    }
    for (const [z, r] of [[top + 0.1, 0.017], [1.5, 0.021]]) rod(w.trims, [edge, v0 + 0.1, z], [edge, v1 - 0.1, z], r, n, yellow, true);
  }

  // Rooms built out to the canopy edge (photos 7, 8): rendered walls, a wide opening on the walkway line at both ends.
  for (const r of rooms) {
    const { out, t, door: [d0, d1] } = room, top = c.top(out) - 0.05, white = plaster.tint('#eeece4'), inner = white.map((x) => x * 0.42), foot = white.map((x, i) => x * [0.84, 0.79, 0.72][i]);
    const slab = (u0, u1, v0, v1, z0, z1, skip, colour) => w.render.box([u0, v0, z0], [u1, v1, z1], { uv: (p) => [(p[0] + p[1]) / plaster.tile, p[2] / plaster.tile], colour }, skip);
    const cv = r.v0 + (r.v1 - r.v0) * 0.52, cz = 2.45, holes = [[cv, 0.33, cz - 0.33, cz + 0.33], ...doors.filter((d) => d.u && d.v > r.v0 && d.v < r.v1).map(doorway)];
    const outer = (v0, v1, z0, z1) => w.render.face([[out, v0, z0], [out, v1, z0], [out, v1, z1], [out, v0, z1]], [1, 0, 0], { uv: along(1), colour: (p) => (p[2] > 0 ? white : foot) });
    around([r.v0, r.v1, 0.6, top], holes, outer);
    around([r.v0, r.v1, -1, 0.6], holes.slice(1), outer);
    slab(out - t, out, r.v0, r.v1, -1, top, 'uUzZ', white);
    w.render.face([[out - t, r.v0 + t, 0], [out - t, r.v1 - t, 0], [out - t, r.v1 - t, top], [out - t, r.v0 + t, top]], [-1, 0, 0], { uv: along(1), colour: inner });
    for (const [v, s] of [[r.v0, -1], [r.v1, 1]]) {
      const zd = floor + 2.35, v0 = Math.min(v, v - s * t), v1 = Math.max(v, v - s * t), inside = s > 0 ? 'v' : 'V';
      for (const [u0, u1, z0, skip] of [[wall, d0, 0, 'uzZ'], [d1, out - t, 0, 'UzZ'], [d0, d1, zd, 'uUZ']]) {
        slab(u0, u1, v0, v1, z0, top, skip + inside, white);
        slab(u0, u1, v0, v1, z0, top, s > 0 ? 'uUVzZ' : 'uUvzZ', inner);
      }
      // Sliding door leaf in brown paint, pushed open against the outer part of the wall.
      const leaf = tone('#4a362e'), a = v + s * 0.05, e = v + s * 0.1;
      box([d1 - room.leaf, Math.min(a, e), floor + 0.02], [out - 0.2, Math.max(a, e), zd + 0.02], leaf);
      box([d0 - 0.1, Math.min(v, e), zd + 0.04], [out - 0.12, Math.max(v, e), zd + 0.12], steel);
    }
    // Exhaust fan in the outer wall: the round dark opening of photo 8.
    const sides = fine ? 16 : 8, ring = Array.from({ length: sides }, (_, i) => [Math.cos(i / sides * Math.PI * 2), Math.sin(i / sides * Math.PI * 2)]);
    box([out, cv - 0.36, cz - 0.36], [out + 0.03, cv + 0.36, cz + 0.36], steel, 'u');
    w.trims.face(ring.map(([x, y]) => [out + 0.034, cv + x * 0.3, cz + y * 0.3]), [1, 0, 0], { colour: black });
    if (fine) for (let i = 0; i < 3; i++) { const f = i / 3 * Math.PI, x = Math.cos(f) * 0.29, y = Math.sin(f) * 0.29; rod(w.trims, [out + 0.045, cv - x, cz - y], [out + 0.045, cv + x, cz + y], 0.012, 4, steel); }
  }

  // Cable tray under the beams, from the south end to the inverter station; wall lights; a switch box on its conduit near the corner.
  const tray = [c.v0 + 0.4, clear[0] - 0.2], zt = c.top(wall) - 0.86;
  box([wall + 0.06, tray[0], zt], [wall + 0.24, tray[1], zt + 0.06], galvanised);
  if (fine) for (let v = tray[0] + 0.6; v < tray[1]; v += 1.875) box([wall, v - 0.02, zt - 0.035], [wall + 0.26, v + 0.02, zt], steel, 'u');
  for (const v of bays) {
    if (rooms.some((r) => v > r.v0 && v < r.v1) || (v > clear[0] && v < clear[1]) || shutters.some((d) => Math.abs(v - d.v) < d.w / 2 + 0.4)) continue;
    box([wall, v - 0.3, 2.72], [wall + 0.09, v + 0.3, 2.82], tone('#d5d5cf'), 'u');
    box([wall + 0.09, v - 0.28, 2.73], [wall + 0.12, v + 0.28, 2.81], tone('#fbfaf2'), 'u');
  }
  if (fine) for (const d of shutters) rod(w.trims, [wall + 0.065, d.v + d.w / 2 + 0.36, floor + 1.45], [wall + 0.065, d.v + d.w / 2 + 0.36, zt], 0.013, 5, trim);
  const cv = m.v1 - 1.15;
  rod(w.trims, [wall + 0.065, cv, 2.0], [wall + 0.065, cv, c.top(wall) - 0.1], 0.013, 5, tone('#6d675c'));
  box([wall, cv - 0.07, 1.85], [wall + 0.09, cv + 0.07, 2.02], trim, 'u');
}
