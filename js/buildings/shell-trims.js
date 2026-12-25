// Folded-steel trims of the main shed: ridge cap, eave gutters with their outlet heads, gable and wall flashings,
// corner trims and the coping of the front wall. One merged vertex-coloured mesh, and the lining of the gutters apart (`lining`):
// its narrow shadow line would only show the steps of the shadow map, so that mesh receives none and its tone is given here.
import { rgb } from './shell-mesh.js';

export function writeTrims(ctx, w, lining, shed) {
  const { THREE, site } = ctx, b = site.BUILDING, r = b.roof, m = b.main, fw = b.frontWall;
  const { crest, returnV0, pierU } = shed, fine = ctx.quality !== 'low';
  const gableV = r.v0 - 0.06;   // front of the gable flashing; at 30 mm it breaks up from the ground at 130 m
  const trim = rgb(THREE, m.trim), gutter = rgb(THREE, r.gutter.color);
  const silt = rgb(THREE, '#7d786c'), sides = rgb(THREE, '#97948a');   // assumed: dust settled inside the gutters
  const cap = rgb(THREE, r.sheet.east, 1.08), capLap = rgb(THREE, r.sheet.east, 0.9);

  // Ridge cap: shallow fold with a rolled crown and hemmed edges, in 3 m lengths with lapped joints (assumed).
  const half = r.ridgeCapWidth / 2, crown = [[-half, 0.004], [-half, 0.026], [-0.075, 0.03], [-0.032, 0.058],
    [0.032, 0.058], [0.075, 0.03], [half, 0.026], [half, 0.004]].map(([u, dz]) => [u + r.ridgeU, crest(u + r.ridgeU) + dz]);
  const inside = [r.ridgeU, r.ridgeZ - 0.2];
  w.sweep(crown, gableV, r.v1, inside, cap);
  w.face(crown.map(([u, z]) => [u, gableV, z]), [0, -1, 0], { colour: cap });
  if (fine) {
    const joint = crown.map(([u, z]) => [u + Math.sign(u - r.ridgeU) * 0.004, z + 0.005]);
    for (let v = r.v0 + 3; v < r.v1 - 1; v += 3) w.sweep(joint, v - 0.03, v + 0.03, inside, capLap);
  }

  for (const s of [-1, 1]) {
    const edge = s < 0 ? r.u0 : r.u1, at = ([x, dz]) => [edge + s * x, r.eaveZ + dz];
    // Box gutter outside the sheet edge, open to the sky: an outer skin and a dusty lining.
    const width = r.gutter.width, low = -0.02 - r.gutter.depth, v0 = r.v0, v1 = returnV0 - 0.02;
    const skin = [[0, low], [width - 0.04, low], [width, low + 0.04], [width, -0.02], [width - 0.025, -0.02]].map(at);
    const liner = [[width - 0.025, -0.02], [width - 0.025, low + 0.025], [0.015, low + 0.025], [0.015, -0.04]].map(at);
    const hollow = at([width / 2, low / 2]);
    w.sweep(skin, v0, v1, hollow, gutter);
    lining.sweep(liner, v0, v1, hollow, [sides, silt, sides], true);
    for (const [v, out] of [[v0, -1], [v1, 1]]) {
      w.face([...skin.slice(0, 4), at([0, -0.02])].map(([u, z]) => [u, v, z]), [0, out, 0], { colour: gutter });
    }
    if (fine) { // support straps (assumed 2.5 m centres)
      const strap = skin.slice(0, 4).map(([u, z], i) => [u + s * (i > 1 ? 0.005 : 0), z - (i < 2 ? 0.005 : 0)]);
      for (let v = v0 + 1.25; v < v1; v += 2.5) w.sweep(strap, v - 0.02, v + 0.02, hollow, trim);
    }
    // Outlet heads under the gutter, one per bay line; the downpipes below them belong to the side walls.
    for (const line of b.bayLines) {
      const v = Math.min(Math.max(line, v0 + 0.3), v1 - 0.3);
      const ring = (x0, x1, dv, dz) => [[x0, -dv], [x1, -dv], [x1, dv], [x0, dv]].map(([x, o]) => [edge + s * x, v + o, r.eaveZ + dz]);
      const rings = [ring(0.04, 0.32, 0.14, low), ring(0.06, 0.17, 0.055, low - 0.24), ring(0.06, 0.17, 0.055, low - 0.5)];
      for (let k = 1; k < rings.length; k++) {
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4, lower = rings[k], upper = rings[k - 1];
          const centre = [edge + s * 0.115, v, lower[i][2]];
          w.face([upper[i], upper[j], lower[j], lower[i]],
            [(lower[i][0] + lower[j][0]) / 2 - centre[0], (lower[i][1] + lower[j][1]) / 2 - centre[1], k === 1 ? -0.4 : 0], { colour: gutter });
        }
      }
    }

    // Barge flashing over the sheet edge on the south gable.
    const ridge = r.ridgeU, lift = 0.032, colour = { colour: trim };
    const run = (v, dz) => [[edge, v, crest(edge) + dz], [ridge, v, crest(ridge) + dz]];
    const [a, d] = run(gableV, lift), [e, f] = run(r.v0 + 0.16, lift), [g, h] = run(r.v0 + 0.16, 0), [i, j] = run(gableV, -0.2), [k, l] = run(r.v0, -0.2);
    w.face([a, d, f, e], [0, 0, 1], colour);
    w.face([e, f, h, g], [0, 1, 0], colour);
    w.face([a, d, j, i], [0, -1, 0], colour);
    w.face([i, j, l, k], [0, 0, -1], colour);
    w.face([a, i, k, [edge, r.v0, crest(edge) + lift]], [s, 0, 0], colour);
    // Apron flashing where the sheet meets the back of the front wall, and the side of each corner pier.
    const inner = s * pierU, [p, q] = [[inner, fw.v - 0.18], [ridge, fw.v - 0.18]], top = (u, v, dz) => [u, v, crest(u) + dz];
    w.face([top(p[0], p[1], lift), top(q[0], q[1], lift), top(ridge, fw.v - 0.012, lift), top(inner, fw.v - 0.012, lift)], [0, 0, 1], colour);
    w.face([top(p[0], p[1], 0), top(q[0], q[1], 0), top(q[0], q[1], lift), top(p[0], p[1], lift)], [0, -1, 0], colour);
    w.face([top(inner, fw.v - 0.012, lift), top(ridge, fw.v - 0.012, lift), top(ridge, fw.v - 0.012, 0.2), top(inner, fw.v - 0.012, 0.2)], [0, -1, 0], colour);
    w.box([Math.min(inner, inner - s * 0.012), returnV0, crest(inner) - 0.02], [Math.max(inner, inner - s * 0.012), fw.v, crest(inner) + 0.2], colour, 'vVz');

    // Corner trim at the south end, drip flashing over the plinth wall, coping of the corner pier.
    const proud = 0.03, face = edge + s * proud, lo = Math.min(edge, face), hi = Math.max(edge, face);
    w.box([lo, r.v0 - proud, m.plinthZ], [hi, r.v0 + 0.13, r.eaveZ + low], colour, s < 0 ? 'U' : 'u');
    w.box([Math.min(edge - s * 0.13, face), r.v0 - proud, m.plinthZ], [Math.max(edge - s * 0.13, face), r.v0, r.eaveZ - 0.05], colour, 'V');
    const drip = edge + s * 0.035;
    w.box([Math.min(edge, drip), r.v0 - 0.035, m.plinthZ - 0.025], [Math.max(edge, drip), returnV0, m.plinthZ + 0.03], colour, s < 0 ? 'U' : 'u');
    const outer = edge + s * 0.07, back = inner - s * 0.07;
    w.box([Math.min(outer, back), returnV0 - 0.07, fw.topZ - 0.08], [Math.max(outer, back), fw.v - 0.07, fw.topZ], colour, 'V');
  }
  w.box([r.u0, r.v0 - 0.035, m.plinthZ - 0.025], [r.u1, r.v0, m.plinthZ + 0.03], { colour: trim }, 'V');
  w.box([fw.u0 - 0.07, fw.v - 0.07, fw.topZ - 0.08], [fw.u1 + 0.07, fw.v + fw.thickness + 0.07, fw.topZ], { colour: trim });
}
