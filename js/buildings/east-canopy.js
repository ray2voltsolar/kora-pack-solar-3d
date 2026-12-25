// The loading canopy: one ribbed sheet that runs out from the wall and is curved down over the outer edge, sheeted ends,
// cantilever beams at every bay line, purlins. No gutter: the sheet itself turns down and the water drips off its lip (photos 10, 12).
import { rgb } from './shell-mesh.js';

const RIB = { pitch: 0.25, phase: 0.018, foot: 0.048, crest: 0.02, rise: 0.024 };      // section of the kit's ribbed sheet

export function writeCanopy(ctx, w, set) {
  const { THREE, site } = ctx, { canopy: c, sheet, fine } = set, m = site.BUILDING.main;
  const white = sheet.tint(c.colour), under = white.map((t) => t * 0.5), trim = rgb(THREE, m.trim), steel = rgb(THREE, '#b9b0a2', 0.62);
  const scale = (tone, k) => tone.map((t) => t * k);

  // Outer skin from the wall to the lip as [u, z, distance along the sheet]; the ribs of the kit sheet follow that distance.
  const arc = fine ? 4 : 3, steps = arc * 2, bend = c.bend, last = c.u1 - bend, skin = [[c.u0, c.top(c.u0)], [(c.u0 + last) / 2, c.top((c.u0 + last) / 2)]];
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI / 2 * (1 - i / steps);
    skin.push([last + bend * Math.cos(a), c.top(last) - bend + bend * Math.sin(a)]);
  }
  skin.push([c.u1, c.lip]);
  let run = 0;
  skin.forEach((p, i) => { if (i) run += Math.hypot(p[0] - skin[i - 1][0], p[1] - skin[i - 1][1]); p[2] = run; });
  const uv = (p) => [p[1] / sheet.tile, p[3] / sheet.tile];
  // The ribs follow every second point of the bend as [u, z, normal u, normal z, rise]: their chords lie inside the curve of the sheet, so no
  // gap can open below them. They grow out of the flat roof sheet and reach their full height one step further down.
  const ridge = Array.from({ length: arc + 1 }, (_, i) => {
    const a = Math.PI / 2 * (1 - i / arc), n = [Math.cos(a), Math.sin(a)];
    return [last + bend * n[0], c.top(last) - bend + bend * n[1], ...n, i ? RIB.rise : 0];
  }).concat([[c.u1, c.lip, 1, 0, RIB.rise]]);
  const lengths = site.BUILDING.bayLines;
  for (let k = 1; k < lengths.length; k++) {
    const v0 = lengths[k - 1], v1 = lengths[k], dust = 0.93 + 0.05 * ((k * 7) % 5) / 4;       // assumed: dust and small differences between sheets
    for (let i = 1; i < skin.length; i++) {
      const [a, b] = [skin[i - 1], skin[i]], flat = i < 3, tone = white.map((t, n) => t * (flat ? dust * [1, 0.98, 0.92][n] : 0.99));
      w.sheet.face([[a[0], v0, a[1], a[2]], [a[0], v1, a[1], a[2]], [b[0], v1, b[1], b[2]], [b[0], v0, b[1], b[2]]], [flat ? 0.1 : 1, 0, flat ? 1 : 0.2], { uv, colour: tone });
    }
    // Ribs standing on the turned-down edge, on the lines of the kit sheet: they give it the striped look of photos 10, 12.
    for (let v = Math.ceil((v0 + RIB.phase) / RIB.pitch - 0.5); (v + 0.5) * RIB.pitch - RIB.phase < v1; v++) {
      const mid = (v + 0.5) * RIB.pitch - RIB.phase, line = (p, crest, o) => { const d = crest ? p[4] : -0.004; return [p[0] + p[2] * d, mid + o, p[1] + p[3] * d]; };
      for (let i = 1; i < ridge.length; i++) {
        const [a, b] = [ridge[i - 1], ridge[i]];
        for (const [d0, o0, d1, o1, out, k] of [[0, -RIB.foot, 1, -RIB.crest, -1, 0.84], [1, -RIB.crest, 1, RIB.crest, 0, 1], [1, RIB.crest, 0, RIB.foot, 1, 0.84]]) {
          w.sheet.face([line(b, d0, o0), line(b, d1, o1), line(a, d1, o1), line(a, d0, o0)], [a[2] + b[2], out * 1.5, a[3] + b[3]], { uv: () => [mid / sheet.tile, 0.1], colour: scale(white, k) });
        }
      }
    }
    // Underside: the bare back of the same sheet, and the back of the turned-down edge.
    const t = 0.03, back = [[c.u0, c.top(c.u0) - t, 0], [c.u1 - bend * 0.6, c.top(last) - t, last - c.u0], [c.u1 - t, c.top(last) - bend * 0.7, last - c.u0 + bend], [c.u1 - t, c.lip, run]];
    for (let i = 1; i < back.length; i++) {
      const [a, b] = [back[i - 1], back[i]];
      w.sheet.face([[a[0], v0, a[1], a[2]], [a[0], v1, a[1], a[2]], [b[0], v1, b[1], b[2]], [b[0], v0, b[1], b[2]]], [-1, 0, -1], { uv, colour: under });
    }
  }
  w.trims.face([[c.u1 - 0.03, c.v0, c.lip], [c.u1 - 0.03, c.v1, c.lip], [c.u1 - 0.004, c.v1, c.lip + 0.001], [c.u1 - 0.004, c.v0, c.lip + 0.001]], [0, 0, -1], { colour: trim });

  // Sheeted ends with a folded cap over the cut edge of the roof sheet; short dark slots show between cap and ribs.
  for (const [v, s] of [[c.v0, -1], [c.v1, 1]]) {
    const outline = [[c.u0, c.lip], ...skin.slice(0, -1).map(([u, z]) => [u, z]), [c.u1, c.lip]];
    const end = (at) => outline.map(([u, z]) => [u, at, z]), endUV = (p) => [p[0] / sheet.tile, p[2] / sheet.tile];
    w.sheet.face(end(v), [0, s, 0], { uv: endUV, colour: scale(white, 0.97) });
    w.sheet.face(end(v - s * 0.03), [0, -s, 0], { uv: endUV, colour: under });
    w.trims.face([[c.u0, v, c.lip], [c.u1, v, c.lip], [c.u1, v - s * 0.03, c.lip], [c.u0, v - s * 0.03, c.lip]], [0, 0, -1], { colour: trim });
    const cap = skin.slice(0, -1), lift = 0.018, face = v + s * 0.012;
    for (let i = 1; i < cap.length; i++) {
      const [a, b] = [cap[i - 1], cap[i]], n = [b[1] - a[1], b[0] - a[0]].map((x) => x / Math.hypot(b[0] - a[0], b[1] - a[1]));
      const up = (p, d) => [p[0] - n[0] * d, p[1] + n[1] * d], [a1, b1, a2, b2] = [up(a, lift), up(b, lift), up(a, -0.075), up(b, -0.075)];
      w.trims.face([[a1[0], face, a1[1]], [b1[0], face, b1[1]], [b1[0], v - s * 0.14, b1[1]], [a1[0], v - s * 0.14, a1[1]]], [-n[0], 0, n[1]], { colour: trim });
      w.trims.face([[a1[0], face, a1[1]], [b1[0], face, b1[1]], [b2[0], face, b2[1]], [a2[0], face, a2[1]]], [0, s, 0], { colour: trim });
    }
    if (fine) {
      const dark = rgb(THREE, '#85847f');
      for (let u = c.u0 + 0.12; u < last - 0.1; u += 0.25) {
        const z = c.top(u) - 0.079;
        w.trims.face([[u, face, z], [u + 0.15, face, z - 0.007], [u + 0.15, face, z - 0.02], [u, face, z - 0.013]], [0, s, 0], { colour: dark });
      }
    }
  }

  // Apron flashing against the wall.
  w.trims.sweep([[c.u0 + 0.012, c.top(c.u0) + 0.13], [c.u0 + 0.03, c.top(c.u0) + 0.12], [c.u0 + 0.035, c.top(c.u0) + 0.035], [c.u0 + 0.2, c.top(c.u0 + 0.2) + 0.03], [c.u0 + 0.2, c.top(c.u0 + 0.2)]],
    c.v0, c.v1, [c.u0, c.top(c.u0) - 0.4], trim);

  // Purlins and the angle behind the lip.
  for (const u of c.purlins) {
    const z = c.top(u) - 0.035;
    w.trims.box([u - 0.03, c.v0 + 0.03, z - c.purlinDepth], [u + 0.03, c.v1 - 0.03, z], { colour: steel }, 'vVZ');
  }
  w.trims.box([c.u1 - 0.09, c.v0 + 0.03, c.lip + 0.02], [c.u1 - 0.035, c.v1 - 0.03, c.lip + 0.08], { colour: steel }, 'vVU');

  // Tapered cantilever beams on wall plates (photo 12 and January 2023), with a hanger that carries the turned-down edge.
  const tip = c.u1 - 0.12, hung = 0.035 + c.purlinDepth;
  for (const line of lengths) {
    const v = Math.min(Math.max(line, c.v0 + 0.16), c.v1 - 0.16), at = (u, k) => c.top(u) - hung - c.beamDepth(k);
    for (const s of [-1, 1]) {
      w.trims.face([[c.u0, v + s * 0.006, c.top(c.u0) - hung], [tip, v + s * 0.006, c.top(tip) - hung], [tip, v + s * 0.006, at(tip, 1)], [c.u0, v + s * 0.006, at(c.u0, 0)]], [0, s, 0], { colour: steel });
      if (fine) w.trims.face([[c.u0, v + s * 0.075, at(c.u0, 0)], [tip, v + s * 0.075, at(tip, 1)], [tip, v + s * 0.075, at(tip, 1) - 0.012], [c.u0, v + s * 0.075, at(c.u0, 0) - 0.012]], [0, s, 0], { colour: steel });
    }
    w.trims.face([[c.u0, v - 0.075, at(c.u0, 0) - 0.012], [tip, v - 0.075, at(tip, 1) - 0.012], [tip, v + 0.075, at(tip, 1) - 0.012], [c.u0, v + 0.075, at(c.u0, 0) - 0.012]], [0, 0, -1], { colour: scale(steel, 0.9) });
    w.trims.box([c.u0, v - 0.12, at(c.u0, 0) - 0.06], [c.u0 + 0.07, v + 0.12, c.top(c.u0) - hung], { colour: steel }, 'uZ');
    w.trims.box([tip - 0.03, v - 0.03, c.lip + 0.05], [tip + 0.02, v + 0.03, c.top(tip) - hung], { colour: steel }, 'zZU');
  }
}
