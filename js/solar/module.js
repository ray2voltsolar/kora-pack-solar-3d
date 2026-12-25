// ============================================================================
//  SOLAR — PV module geometry in the module's own axes (see geom.js moduleMatrix).
//  Laminate = one quad with the outline of the module; its shader draws cells, frame line and gap (textures.js).
//  Frame = the aluminium extrusion, drawn only near the camera.
// ============================================================================
import { Quads } from './geom.js';

export const LIP = 0.011;       // m, frame sightline on the glass — assumed

export function laminateGeometry(mod) {
  const w = mod.width / 2, l = mod.length / 2;
  return new Quads().quad([[-w, 0, l], [w, 0, l], [w, 0, -l], [-w, 0, -l]], [0, 1, 0]).build();
}

export function frameGeometry(mod, low) {
  const q = new Quads({ color: 3 }), foot = -mod.thickness;
  // Section of the extrusion from the bottom edge over the lip to the glass: [inset from the outer edge, height above the glass].
  const section = low ? [[0, foot], [0, 0.0015], [LIP, 0.0015]] : [[0, foot], [0, 0.0005], [0.001, 0.0015], [LIP - 0.0008, 0.0015], [LIP, -0.001]];   // assumed profile
  const ring = ([s, y]) => { const w = mod.width / 2 - s, l = mod.length / 2 - s; return [[-w, y, -l], [w, y, -l], [w, y, l], [-w, y, l]]; };
  const out = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
  for (let i = 1; i < section.length; i++) {
    const a = ring(section[i - 1]), b = ring(section[i]);
    const ds = section[i][0] - section[i - 1][0], dy = section[i][1] - section[i - 1][1], len = Math.hypot(ds, dy);
    for (let e = 0; e < 4; e++) {
      const n = out[e].map((x) => x * dy / len); n[1] = ds / len;
      q.quad([a[e], a[(e + 1) % 4], b[(e + 1) % 4], b[e]], n, { color: [1, 1, 1] });
    }
  }
  return q.build();
}
