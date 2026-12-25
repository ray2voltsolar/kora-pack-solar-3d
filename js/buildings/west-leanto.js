// The two lean-tos outside and below the west canopy: ribbed sheet on slim posts, a gutter along the outer edge, fronts partly
// closed with sheet, and the worn concrete floor with what is stored there (picture 08 and the satellite image).
import { hash, linear, scale } from './west-geometry.js';

function writeRoof(w, set, l) {
  const { sheet, fine, trim, steel } = set, uv = (p) => [p[1] / sheet.tile, p[0] / sheet.tile], step = fine ? 1 : 2;
  const pale = sheet.tint('#dcdad2', 0.85), grey = sheet.tint(l.colour, 0.7), P = (d, v, dz = 0) => [d, v, l.top(d) + dz];
  for (let v = l.v0, n = 0; v < l.v1 - 0.01; v += step, n++) {
    const b = Math.min(v + step, l.v1), tone = scale(l.mixed && hash(n + 3) > 0.5 ? pale : grey, 0.9 + 0.14 * hash(n * 1.7 + l.v0));
    w.sheet.face([P(l.d0, v), P(l.d0, b), P(l.d1, b), P(l.d1, v)], [0, 0, 1], { uv, colour: (p) => scale(tone, p[0] === l.d1 ? [0.92, 0.88, 0.8] : 1) });
  }
  w.sheet.face([P(l.d0, l.v0, -0.025), P(l.d0, l.v1, -0.025), P(l.d1, l.v1, -0.025), P(l.d1, l.v0, -0.025)], [0, 0, -1], { uv, colour: scale(grey, 0.2) });
  for (const [v, s] of [[l.v0, -1], [l.v1, 1]]) w.trims.face([P(l.d0, v, 0.03), P(l.d1, v, 0.03), P(l.d1, v, -0.12), P(l.d0, v, -0.12)], [0, s, 0], { colour: scale(trim, 0.86) });
  // Gutter: outer face, sole, and the dusty inside.
  const g0 = l.d1 - 0.02, g1 = l.d1 + 0.14, z = l.top(l.d1), skin = scale(trim, [0.5, 0.48, 0.44]);
  w.trims.box([g0, l.v0, z - 0.17], [g1, l.v1, z - 0.03], { colour: skin }, 'dZ');
  w.trims.face([[g0, l.v0, z - 0.1], [g0, l.v1, z - 0.1], [g1, l.v1, z - 0.1], [g1, l.v0, z - 0.1]], [0, 0, 1], { colour: scale(skin, 0.45) });
  // Frame: posts and rafters at the bay lines, one beam along each side, purlins.
  const post = (d, v) => w.trims.box([d - 0.045, v - 0.045, 0], [d + 0.045, v + 0.045, l.top(d) - 0.1], { colour: (p) => scale(steel, p[2] < 0.1 ? [0.75, 0.62, 0.5] : 1) }, 'zZ');
  for (const v of l.posts) {
    for (const d of [l.d0 + 0.3, l.d1 - 0.1]) post(d, v);
    for (const s of [-1, 1]) w.trims.face([P(l.d0 + 0.1, v + s * 0.03, -0.03), P(l.d1, v + s * 0.03, -0.03), P(l.d1, v + s * 0.03, -0.17), P(l.d0 + 0.1, v + s * 0.03, -0.17)], [0, s, 0], { colour: steel });
  }
  for (const d of [l.d0 + 0.3, (l.d0 + l.d1) / 2, l.d1 - 0.1]) w.trims.box([d - 0.03, l.v0, l.top(d) - 0.13], [d + 0.03, l.v1, l.top(d) - 0.03], { colour: steel }, 'vVZ');
  // Front sheets.
  for (const [a, b, css] of l.closed) {
    const front = (d, s, k) => w.sheet.face([[d, a, 0.12], [d, b, 0.12], [d, b, z - 0.14], [d, a, z - 0.14]], [s, 0, 0], { uv: (p) => [p[1] / sheet.tile, p[2] / sheet.tile], colour: (p) => scale(sheet.tint(css, k), p[2] < 0.2 ? [0.82, 0.74, 0.62] : 1) });
    front(l.d1 - 0.03, 1, 0.8); front(l.d1 - 0.05, -1, 0.3);
    for (const v of [a, b]) w.trims.box([l.d1 - 0.055, v - 0.03, 0.1], [l.d1 - 0.015, v + 0.03, z - 0.14], { colour: trim }, 'dzZ');
  }
}

function writeFloor(w, set) {
  const { plaster } = set, cement = plaster.tint('#978671'), z = 0.035;
  for (const l of set.leanTos) {
    const out = l.d1 + 0.25, n = Math.round((l.v1 - l.v0) / 3.75), step = (l.v1 - l.v0) / n;
    for (let i = 0; i < n; i++) {
      const a = l.v0 + i * step, tone = scale(cement, 0.86 + 0.16 * hash(i + l.d1));
      for (const [d0, d1, k0, k1] of [[0.045, 0.8, 0.28, 0.36], [0.8, out - 1.4, 0.36, 0.5], [out - 1.4, out, 0.5, 0.95]]) {
        w.render.face([[d0, a, z], [d0, a + step - 0.015, z], [d1, a + step - 0.015, z], [d1, a, z]], [0, 0, 1], { uv: (p) => [p[1] / plaster.tile, p[0] / plaster.tile], colour: (p) => scale(tone, p[0] === d0 ? k0 : k1) });
      }
      const q = a + step;                                                     // open joint
      w.render.face([[0.045, q - 0.015, z], [0.045, q, z], [out, q, z], [out, q - 0.015, z]], [0, 0, 1], { colour: scale(cement, 0.3) });
    }
    w.render.box([0.045, l.v0, 0], [out, l.v1, z], { uv: (p) => [(p[0] + p[1]) / plaster.tile, 0], colour: scale(cement, 0.45) }, 'dzZ');
  }
}

// Empty pallets and steel drums — assumed.
function writeStores(w, set) {
  const { THREE, fine, stores } = set, floor = 0.035, wood = linear(THREE, '#a88a62');
  for (const [d, v, count] of stores.pallets) {
    for (let i = 0; i < count; i++) {
      const z = floor + i * 0.145, o = (hash(d + v + i) - 0.5) * 0.08, tone = { colour: scale(wood, 0.8 + 0.35 * hash(i + v)) };
      for (const b of [-0.44, 0, 0.44]) w.trims.box([d + o + b - 0.05, v - 0.6, z], [d + o + b + 0.05, v + 0.6, z + 0.12], { colour: scale(tone.colour, 0.62) }, 'zZ');
      for (let k = 0; k < (fine ? 6 : 1); k++) { const q = fine ? v - 0.6 + k * 0.22 : v - 0.6; w.trims.box([d + o - 0.5, q, z + 0.12], [d + o + 0.5, q + (fine ? 0.1 : 1.2), z + 0.142], tone); }
    }
  }
  const sides = fine ? 14 : 8;
  for (const [d, v, css] of stores.drums) {
    const body = linear(THREE, css);
    w.trims.tube([[d, v, floor], [d, v, floor + 0.88]], 0.29, sides, body, scale(body, 0.8));
    if (fine) for (const z of [0.02, 0.3, 0.58, 0.85]) w.trims.tube([[d, v, floor + z], [d, v, floor + z + 0.03]], 0.3, sides, scale(body, 1.15));
  }
}

export function writeLeanTos(w, set) {
  for (const l of set.leanTos) writeRoof(w, set, l);
  writeFloor(w, set);
  writeStores(w, set);
}
