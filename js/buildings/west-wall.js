// Everything fixed to the west wall: the louvre band, the window strips, the trims at the bay lines, and the rendered room that is
// built out under the north end of the canopy (picture 08, road views of April 2026).
import { linear, scale } from './west-geometry.js';

const PANEL = 2.08;                                                           // louvre panels between two uprights — from picture 08

// Louvre blades in the lower part of a small texture, plain white above them for everything else that is painted.
export const LOUVRE = { blades: 11, share: 0.875, plainUV: [0.5, 0.95] };
export function louvreTexture(ctx) {
  const { THREE } = ctx, h = ctx.isPhone || ctx.textureQuality === 'low' ? 256 : 512, canvas = document.createElement('canvas');
  canvas.width = 32; canvas.height = h;
  const g = canvas.getContext('2d'), y0 = h * (1 - LOUVRE.share), step = h * LOUVRE.share / LOUVRE.blades;
  g.fillStyle = '#fff'; g.fillRect(0, 0, 32, h);
  for (let i = 0; i < LOUVRE.blades; i++) {
    const y = y0 + i * step, blade = g.createLinearGradient(0, y, 0, y + step);
    // lit blade, its folded lip, the shadow it throws, the next blade seen through the slot
    for (const [at, css] of [[0, '#d9d5ca'], [0.08, '#fbf9f2'], [0.5, '#efece2'], [0.56, '#c4beb0'], [0.6, '#4a463c'], [0.8, '#5f5a4d'], [1, '#8b8473']]) blade.addColorStop(at, css);
    g.fillStyle = blade; g.fillRect(0, y, 32, step + 1);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; map.anisotropy = Math.min(8, ctx.maxAnisotropy || 1);
  return map;
}

function writeLouvres(w, set) {
  const { trim, fine } = set, { z0, z1 } = set.wall.louvre, ledge = { colour: scale(trim, [0.93, 0.9, 0.83]) }, tone = scale(trim, 0.98);
  for (const [v0, v1] of set.louvres) {
    w.trims.face([[0.035, v0, z0], [0.035, v1, z0], [0.035, v1, z1], [0.035, v0, z1]], [1, 0, 0], { colour: tone, uv: (p) => [p[1], (p[2] - z0) / (z1 - z0) * LOUVRE.share] });
    w.trims.box([0, v0, z1 - 0.03], [0.085, v1, z1 + 0.05], ledge, 'd');
    w.trims.box([0, v0, z0 - 0.07], [0.1, v1, z0 + 0.01], ledge, 'd');
    const n = Math.round((v1 - v0) / PANEL);
    for (let i = 0; i <= n; i++) { const v = v0 + 0.03 + (v1 - v0 - 0.06) * i / n; w.trims.box([0.03, v - 0.03, z0], [0.06, v + 0.03, z1], { colour: trim }, fine ? 'dzZ' : 'dzZv'); }
  }
}

// Brown translucent strips of the same ribbed sheet; the wall rails show through as paler bars.
function writeWindows(w, set) {
  const { bays, sheet, trim, THREE, fine, canopy } = set, { w: width, z0, z1, color } = set.wall.windows, half = width / 2, rail = linear(THREE, '#6b5a40');
  const uv = (p) => [p[1] / sheet.tile, p[2] / sheet.tile];
  bays.forEach(([a, b], i) => {
    const v = (a + b) / 2, pale = v === set.replaced, brown = pale ? sheet.tint('#b59f7c', 0.85) : sheet.tint(color, 0.45 + 0.15 * ((i * 5) % 4) / 3);
    w.sheet.face([[0.03, v - half, z0], [0.03, v + half, z0], [0.03, v + half, z1], [0.03, v - half, z1]], [1, 0, 0], { uv, colour: (p) => scale(brown, p[2] === z0 && !pale ? 1.25 : 1) });
    for (const s of [-1, 1]) w.trims.box([0, v + s * half - 0.025, z0], [0.05, v + s * half + 0.025, z1], { colour: trim }, 'dzZ');
    w.trims.box([0, v - half - 0.02, z0 - 0.05], [0.06, v + half + 0.02, z0], { colour: trim }, 'dvV');
    if (!pale) for (const z of [0.2, 0.7]) w.trims.box([0.03, v - half + 0.025, z0 + (z1 - z0) * z], [0.036, v + half - 0.025, z0 + (z1 - z0) * z + 0.05], { colour: rail }, fine ? 'dvV' : 'dvVzZ');
  });
  // Sheet patch and small cowl just above the canopy — from picture 08.
  const z = canopy.top(0) + 0.16;
  w.trims.box([0, -35.9, z], [0.04, -34.8, z + 0.85], { colour: linear(THREE, '#8b7350') }, 'd');
  w.trims.box([0.9, -5.4, canopy.top(1)], [1.35, -4.9, canopy.top(1) + 0.42], { colour: linear(THREE, '#7f786a') }, 'z');
}

// Plastered room under the north end of the canopy: small square dark openings high in its wall, a dark doorway at the corner.
function writeRoom(w, set) {
  const { room, plaster, canopy: c, THREE } = set, { v0, v1, depth, windows, door } = room, top = c.top(depth) - 0.04;
  const white = plaster.tint('#f3f0e8'), inner = scale(white, [0.1, 0.09, 0.075]), dark = linear(THREE, '#0d0d0c');
  const uv = (axis) => (p) => [p[axis] / plaster.tile, p[2] / plaster.tile], stained = (p) => scale(white, p[2] < 0.1 ? [0.74, 0.68, 0.58] : 1);
  const front = (a, b, lo, hi) => { if (b > a && hi > lo) w.render.face([[depth, a, lo], [depth, b, lo], [depth, b, hi], [depth, a, hi]], [1, 0, 0], { uv: uv(1), colour: stained }); };
  const [lo, hi] = windows.z, half = windows.w / 2, sash = depth - 0.16;
  front(v0, door[0], 0.8, lo); front(v0, v1, hi, top); front(v0, door[0], 0, 0.8); front(door[1], v1, 0, hi);
  let from = v0;
  for (const v of [...windows.at, null]) {
    front(from, v === null ? door[0] : v - half, lo, hi);
    if (v === null) break;
    from = v + half;
    w.trims.face([[sash, v - half, lo], [sash, v + half, lo], [sash, v + half, hi], [sash, v - half, hi]], [1, 0, 0], { colour: dark });
    for (const s of [-1, 1]) w.render.face([[sash, v + s * half, lo], [depth, v + s * half, lo], [depth, v + s * half, hi], [sash, v + s * half, hi]], [0, -s, 0], { uv: uv(0), colour: scale(white, 0.8) });
    w.render.face([[sash, v - half, lo], [sash, v + half, lo], [depth, v + half, lo], [depth, v - half, lo]], [0, 0, 1], { uv: uv(1), colour: scale(white, 0.9) });
  }
  // Doorway recess with a closed brown door at its back.
  const back = depth - 1.2, [a, b] = door;
  w.render.face([[back, a, 0], [back, b, 0], [back, b, hi], [back, a, hi]], [1, 0, 0], { uv: uv(1), colour: scale(inner, 1.5) });
  for (const [v, s] of [[a, 1], [b, -1]]) w.render.face([[back, v, 0], [depth, v, 0], [depth, v, hi], [back, v, hi]], [0, s, 0], { uv: uv(0), colour: (p) => (p[0] === depth ? scale(white, 0.4) : inner) });
  w.render.face([[back, a, hi], [back, b, hi], [depth, b, hi], [depth, a, hi]], [0, 0, -1], { uv: uv(1), colour: inner });
  w.trims.box([back, a + 0.12, 0], [back + 0.05, a + 0.95, 2.1], { colour: linear(THREE, '#241b14') }, 'dz');
  // Ends: the north one stands in shade and is streaked by rain.
  for (const [v, s] of [[v0, -1], [v1, 1]]) w.render.face([[0, v, 0], [depth, v, 0], [depth, v, top], [0, v, c.top(0) - 0.04]], [0, s, 0], { uv: uv(0), colour: (p) => scale(stained(p), s > 0 ? [0.62, 0.62, 0.6] : 1) });
}

// Below the canopy the wall never sees the sky: a skin of the same plaster carries that shade — from picture 08.
function writeShade(w, set) {
  const { plaster, bays, canopy: c, room } = set, tone = plaster.tint('#d8d2c4'), top = c.top(0) - 0.05, rows = [0, 0.4, 1.6, 2.7, top], depth = [0.2, 0.27, 0.26, 0.18, 0.07];
  for (const [a, b] of bays) {
    const v1 = Math.min(b, room.v0);
    if (a < v1) for (let i = 1; i < rows.length; i++) {
      w.render.face([[0.042, a, rows[i - 1]], [0.042, v1, rows[i - 1]], [0.042, v1, rows[i]], [0.042, a, rows[i]]], [1, 0, 0], { uv: (p) => [p[1] / plaster.tile, p[2] / plaster.tile],
        colour: (p) => scale(tone, [1, 0.93, 0.82].map((t) => t * depth[p[2] === rows[i] ? i : i - 1])) });
    }
  }
}

export function writeWall(w, set) {
  const { lines, trim, canopy: c, eaveZ } = set;
  writeLouvres(w, set);
  writeWindows(w, set);
  writeRoom(w, set);
  writeShade(w, set);
  for (const line of lines) if (line > set.v0 && line < set.vHead) w.trims.box([0, line - 0.07, c.top(0) + 0.1], [0.028, line + 0.07, eaveZ - 0.28], { colour: trim }, 'dzZ');
}
