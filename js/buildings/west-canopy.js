// The west canopy: one ribbed sheet on cantilever brackets, bent down over its outer edge, with sheeted ends, the raised box
// on it, and the rain-water pipes that come down the wall, cross the sheet and turn over the edge (picture 08, road views of April 2026).
import { hash, linear, scale } from './west-geometry.js';

const RIB = { pitch: 0.25, phase: 0.018, foot: 0.048, crest: 0.02, rise: 0.026 };      // section and position of the kit's ribbed sheet

function writeSheet(w, set) {
  const { canopy: c, sheet, fine, bays } = set, { depth, bend, top, lip } = c, last = depth - bend, zb = top(last) - bend;
  const white = sheet.tint(c.colour), under = scale(white, [0.17, 0.155, 0.135]), steps = fine ? 7 : 4;
  // Skin from the wall to the lip: [d, z, distance along the sheet, normal d, normal z].
  const skin = [[0, top(0), 0, 0.05, 1], [last / 2, top(last / 2), 0, 0.05, 1]];
  for (let i = 0; i <= steps; i++) { const a = Math.PI / 2 * (1 - i / steps); skin.push([last + bend * Math.cos(a), zb + bend * Math.sin(a), 0, Math.cos(a), Math.sin(a)]); }
  skin.push([depth, lip, 0, 1, 0]);
  skin.forEach((p, i) => { if (i) p[2] = skin[i - 1][2] + Math.hypot(p[0] - skin[i - 1][0], p[1] - skin[i - 1][1]); });
  const strip = (line, v0, v1, out, opts) => {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]], P = (p, v) => [p[0], v, p[1], p[2], p[3], p[4]];
      w.sheet.face([P(a, v0), P(a, v1), P(b, v1), P(b, v0)], out, { uv: (p) => [p[1] / sheet.tile, p[3] / sheet.tile], ...opts(i) });
    }
  };
  const t = 0.03, back = [[0, top(0) - t, 0], [depth - bend * 0.6, top(last) - t, last], [depth - t, zb + bend * 0.3, depth], [depth - t, lip, depth + 0.4]];
  bays.forEach(([v0, v1], k) => {
    const dust = 0.93 + 0.07 * hash(k), a = Math.max(v0, c.v0), b = Math.min(v1, c.v1);
    // Dust on the flat part, brown runs over the bend — from picture 08.
    strip(skin, a, b, [0.5, 0, 0.5], (i) => ({ normal: (p) => [p[4], 0, p[5]], colour: (p) => scale(white, i < 3 ? [dust * 0.76, dust * 0.72, dust * 0.64] : p[4] > 0.98 ? [0.86, 0.82, 0.74] : [0.92, 0.89, 0.82]) }));
    strip(back, a, b, [-1, 0, -1], () => ({ colour: under }));
  });
  // Ribs standing on the bend and the edge, on the lines of the kit sheet.
  const arc = fine ? 3 : 1, ridge = Array.from({ length: arc + 1 }, (_, i) => {
    const a = Math.PI / 2 * (1 - i / arc), far = i > 0 && i < arc ? bend / Math.cos(Math.PI / 4 / arc) : bend;
    return [last + far * Math.cos(a), zb + far * Math.sin(a), Math.cos(a), Math.sin(a)];
  });
  if (!fine) ridge[0] = [last + bend * 0.72, zb + bend * 0.72, 0.707, 0.707];             // on phones the ribs begin half-way round the bend
  ridge.push([depth, lip, 1, 0]);
  const flanks = fine ? [[0.002, -RIB.foot, RIB.rise, -RIB.crest, -1, 0.55], [RIB.rise, -RIB.crest, RIB.rise, RIB.crest, 0, 0.94], [RIB.rise, RIB.crest, 0.002, RIB.foot, 1, 0.55]]
    : [[0.002, -RIB.foot, RIB.rise, 0, -1, 0.6], [RIB.rise, 0, 0.002, RIB.foot, 1, 0.78]];
  for (let v = Math.ceil((c.v0 + RIB.phase) / RIB.pitch - 0.3); (v + 0.7) * RIB.pitch - RIB.phase < c.v1; v++) {
    const mid = (v + 0.5) * RIB.pitch - RIB.phase, at = (p, h, o) => [p[0] + p[2] * h, mid + o, p[1] + p[3] * h];
    for (let i = 1; i < ridge.length; i++) {
      const [a, b] = [ridge[i - 1], ridge[i]];
      for (const [h0, o0, h1, o1, out, k] of flanks) w.sheet.face([at(a, h0, o0), at(a, h1, o1), at(b, h1, o1), at(b, h0, o0)], [a[2] + b[2], out * 1.5, a[3] + b[3]], { uv: () => [mid / sheet.tile, 0.1], colour: scale(white, [k, k * 0.96, k * 0.88]) });
    }
  }
  // Sheeted ends with a folded edge that follows the bend.
  for (const [v, s] of [[c.v0, -1], [c.v1, 1]]) {
    const outline = [[0, lip], ...skin.map(([d, z]) => [d, z])], uv = (p) => [p[0] / sheet.tile, p[2] / sheet.tile];
    w.sheet.face(outline.map(([d, z]) => [d, v, z]), [0, s, 0], { uv, colour: scale(white, 0.8) });
    w.sheet.face(outline.map(([d, z]) => [d, v - s * 0.03, z]), [0, -s, 0], { uv, colour: under });
    for (let i = 1; i < skin.length; i++) {
      const [a, b] = [skin[i - 1], skin[i]], P = (p, h, at) => [p[0] + p[3] * h, at, p[1] + p[4] * h], face = v + s * 0.012;
      w.trims.face([P(a, 0.03, face), P(b, 0.03, face), P(b, 0.03, v - s * 0.1), P(a, 0.03, v - s * 0.1)], [a[3], 0, a[4]], { colour: set.trim });
      w.trims.face([P(a, 0.03, face), P(b, 0.03, face), P(b, -0.05, face), P(a, -0.05, face)], [0, s, 0], { colour: set.trim });
    }
  }
}

function writeSteel(w, set) {
  const { canopy: c, lines, trim, steel, fine } = set, { depth, top, lip } = c, plain = { colour: trim };
  // Flashing against the wall.
  w.trims.face([[0.03, c.v0, top(0) + 0.13], [0.03, c.v1, top(0) + 0.13], [0.04, c.v1, top(0) + 0.03], [0.04, c.v0, top(0) + 0.03]], [1, 0, 0], plain);
  w.trims.face([[0.04, c.v0, top(0) + 0.03], [0.04, c.v1, top(0) + 0.03], [0.2, c.v1, top(0.2) + 0.028], [0.2, c.v0, top(0.2) + 0.028]], [0, 0, 1], plain);
  w.trims.box([depth - 0.03, c.v0, lip - 0.002], [depth + 0.002, c.v1, lip + 0.02], { colour: scale(trim, 0.8) }, 'dvVZ');
  for (const d of [0.85, 1.7, 2.5]) w.trims.box([d - 0.03, c.v0 + 0.04, top(d) - 0.15], [d + 0.03, c.v1 - 0.04, top(d) - 0.035], { colour: steel }, 'vVZ');
  // Tapered cantilever brackets on wall plates; the last one carries the angle behind the lip.
  const tip = depth - 0.1, foot = (d) => top(d) - 0.5 + 0.26 * d / depth;
  for (const line of lines) {
    const v = Math.min(Math.max(line, c.v0 + 0.16), c.v1 - 0.16);
    for (const s of [-1, 1]) w.trims.face([[0, v + s * 0.05, top(0) - 0.15], [tip, v + s * 0.05, top(tip) - 0.15], [tip, v + s * 0.05, foot(tip)], [0, v + s * 0.05, foot(0)]], [0, s, 0], { colour: steel });
    w.trims.face([[0, v - 0.05, foot(0)], [tip, v - 0.05, foot(tip)], [tip, v + 0.05, foot(tip)], [0, v + 0.05, foot(0)]], [0, 0, -1], { colour: scale(steel, 0.8) });
    w.trims.box([tip - 0.02, v - 0.03, lip + 0.03], [tip + 0.02, v + 0.03, top(tip) - 0.15], { colour: steel }, 'zZ');
    if (fine) w.trims.box([0, v - 0.12, foot(0) - 0.06], [0.05, v + 0.12, top(0) - 0.14], { colour: steel }, 'dZ');
  }
}

// Raised box on the canopy: grey ribbed sides under a pale folded coping.
function writeBox(w, set) {
  const { canopy: c, sheet, trim } = set, b = c.box, top = c.top(0) + b.h, out = b.w, uv = (axis) => (p) => [p[axis] / sheet.tile, p[2] / sheet.tile], grey = scale(sheet.tint(b.color), [0.62, 0.57, 0.49]);
  const low = c.top(out) - 0.02, front = [[out, b.v0, low], [out, b.v1, low], [out, b.v1, top - 0.1], [out, b.v0, top - 0.1]];
  w.sheet.face(front, [1, 0, 0], { uv: uv(1), colour: grey });
  for (const [v, s] of [[b.v0, -1], [b.v1, 1]]) w.sheet.face([[0, v, c.top(0) - 0.02], [out, v, low], [out, v, top - 0.1], [0, v, top]], [0, s, 0], { uv: uv(0), colour: grey });
  w.sheet.face([[0, b.v0, top + 0.02], [0, b.v1, top + 0.02], [out, b.v1, top - 0.08], [out, b.v0, top - 0.08]], [0, 0, 1], { uv: (p) => [p[1] / sheet.tile, p[0] / sheet.tile], colour: scale(grey, 1.12) });
  const cap = { colour: scale(trim, [0.84, 0.8, 0.72]) };
  w.trims.box([out - 0.05, b.v0 - 0.03, top - 0.3], [out + 0.03, b.v1 + 0.03, top - 0.05], cap);
  for (const v of [b.v0, b.v1]) w.trims.face([[0, v + (v === b.v0 ? -0.03 : 0.03), top - 0.2], [out, v + (v === b.v0 ? -0.03 : 0.03), top - 0.3], [out, v + (v === b.v0 ? -0.03 : 0.03), top - 0.05], [0, v + (v === b.v0 ? -0.03 : 0.03), top + 0.05]], [0, v === b.v0 ? -1 : 1, 0], cap);
}

function writePipes(w, set) {
  const { canopy: c, lines, pipes, fine, eaveZ, leanTos, THREE } = set, { top, lip, depth } = c, r = 0.1, sides = fine ? 10 : 6;
  const cream = linear(THREE, '#c4bcaa'), pale = linear(THREE, '#bdb8ac'), grey = linear(THREE, '#6d7a82'), mouth = linear(THREE, '#3c3a35');
  for (const line of lines) {
    const v = Math.min(Math.max(line, set.v0 + 0.3), set.vHead), corner = v === set.vHead, onBox = v > c.box.v0 && v < c.box.v1, wall = 0.115;
    const foot = onBox ? c.top(0) + c.box.h + 0.12 : top(0) + 0.32;
    // At the north-west corner a thinner grey pipe runs on to the ground in front of the canopy end.
    w.trims.tube([[wall, v, eaveZ - 0.72], [wall, v, foot]], 0.055, sides, cream);
    if (corner) w.trims.tube([[wall, v, 6.5], [wall, v, 0.05]], 0.06, sides, grey);
    if (fine) for (const z of [7.3, 6.1, 5.0]) w.trims.box([0, v - 0.09, z], [wall + 0.065, v + 0.09, z + 0.04], { colour: cream }, 'd');
    if (onBox) { w.trims.tube([[wall, v, foot], [wall + 0.1, v, foot - 0.09]], 0.055, sides, cream, mouth); continue; }
    // Across the canopy: [shift along the wall, m] from the bay line to the edge; where a lean-to lies below, the pipe drops onto its roof.
    const over = v + (pipes[line] || 0), roof = leanTos.find((l) => over > l.v0 && over < l.v1), lie = (d) => top(d) + r + 0.03;
    const turn = Math.sign(over - v) * Math.min(1.4, Math.abs(over - v) * 0.6), path = [[wall + 0.02, v, foot + 0.02], [wall + 0.05, v, lie(0) + 0.06], [0.3, v + turn * 0.1, lie(0.3)]];
    if (turn) path.push([0.42, v + turn, lie(0.42)]);
    if (roof) path.push([depth + 0.02, over, top(0) + 0.06], [depth + 0.17, over, top(0)], [depth + 0.23, over, top(0) - 0.16], [depth + 0.23, over, roof.top(depth + 0.23) + 0.06]);
    else path.push([depth - 0.42, over, lie(depth - 0.42)], [depth - 0.12, over, lie(depth) - 0.06], [depth + 0.09, over, lie(depth) - 0.24], [depth + 0.14, over, lip + 0.16]);
    w.trims.tube(path, r, sides, pale, mouth);
    if (roof && Math.abs(over - v) > 1) for (const k of [0.45, 0.85]) {     // thin legs under the long slanting pipes
      const at = path.at(-4), from = path.at(-5), d = from[0] + (at[0] - from[0]) * k, q = from[1] + (at[1] - from[1]) * k, z = from[2] + (at[2] - from[2]) * k;
      w.trims.tube([[d, q, z - r], [d, q, top(d)]], 0.02, 4, pale);
    }
  }
}

export function writeCanopy(w, set) {
  writeSheet(w, set);
  writeSteel(w, set);
  writeBox(w, set);
  writePipes(w, set);
}
