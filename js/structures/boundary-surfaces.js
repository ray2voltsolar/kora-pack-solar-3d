// Boundary: drawing helpers in the BUILDING frame, the palette and the four shared materials.
//   block   grey block masonry (old and new courses, told apart by vertex colour)     render  plaster and concrete
//   sheet   ribbed metal sheet                                                         steel   everything painted or galvanised, and glass
import { Geo, lin } from '../kit/gate-util.js';
import { build as surface } from '../kit/surfaces.js';
import { makeRng, makeSurface, noiseTile, normalFromHeight, sizeFor } from '../kit/surfaces-core.js';

const BLOCK_TILE = 2.4, BLOCK_L = 0.4, BLOCK_H = 0.2;                    // 0.4 x 0.2 m blocks   // assumed
const BASE = { block: 0xc8c4ba, render: 0xe2ded4, sheet: 0xdedcd4 };      // mean colour of each texture
const TILE = { block: BLOCK_TILE, render: 2.4, sheet: 2, steel: 1 };

/** Vertex colour that turns the texture of `kind` into the wanted sRGB colour. */
export const tint = (kind, hex, k = 1) => { const c = lin(hex, k), b = BASE[kind] ? lin(BASE[kind]) : [1, 1, 1]; return c.map((v, i) => v / b[i]); };
export const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const shade = (c, k) => c.map((v) => v * k);
export const lerp = (a, b, t) => a + (b - a) * t;
/** The white paint of the north and east walls, the sheds and the security room: a mid-toned, slightly grey white. */
export const PAINT = tint('render', 0xcac9c2);   // from photos 3, 4

/** A Geo that takes BUILDING-frame points [u, v, z] and lays the texture in metres. */
export class Pen {
  constructor(kind) { this.kind = kind; this.k = 1 / TILE[kind]; this.g = new Geo(); }
  get tris() { return this.g.tris; }
  /** Any quad, counter-clockwise from outside; uv in metres. */
  quad(a, b, c, d, color, uv) {
    const w = (p) => [p[0], p[2], -p[1]], k = this.k;
    this.g.quad(w(a), w(b), w(c), w(d), color, uv ? { uv: uv.map(([x, y]) => [x * k, y * k]) } : undefined);
    return this;
  }
  /**
   * Upright strip from plan point a to b (outside on the right of a -> b). rows: [[za, zb, colour], ...] from the bottom up; s0 = metres already run.
   */
  strip(a, b, rows, s0 = 0) {
    const s1 = s0 + Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let i = 1; i < rows.length; i++) {
      const [pa, pb, pc, pd = pc] = rows[i - 1], [qa, qb, qc, qd = qc] = rows[i];
      this.quad([...a, pa], [...b, pb], [...b, qb], [...a, qa], [pc, pd, qd, qc], [[s0, pa], [s1, pb], [s1, qb], [s0, qa]]);
    }
    return this;
  }
  /** Box standing at (u, v): half length hl along the unit direction d, half width hw across it. */
  post(u, v, d, hl, hw, z0, z1, color, { top = true, bottom = false, foot = null } = {}) {
    const [x, y] = d, at = (s, t) => [u + x * s + y * t, v + y * s - x * t];   // t > 0 is the right-hand side of d
    const r = [at(-hl, hw), at(hl, hw), at(hl, -hw), at(-hl, -hw)];
    for (let i = 0; i < 4; i++) this.strip(r[i], r[(i + 1) % 4], [[z0, z0, foot || color], [z1, z1, color]], i * 0.7);
    if (top) this.quad([...r[0], z1], [...r[1], z1], [...r[2], z1], [...r[3], z1], color, [[0, 0], [2 * hl, 0], [2 * hl, 2 * hw], [0, 2 * hw]]);
    if (bottom) this.quad([...r[3], z0], [...r[2], z0], [...r[1], z0], [...r[0], z0], shade(color, 0.7), [[0, 0], [2 * hl, 0], [2 * hl, 2 * hw], [0, 2 * hw]]);
    return this;
  }
  /** Straight member between two points [u, v, z], w wide (level) and h deep, without end caps. */
  bar(a, b, w, h, color) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), flat = Math.hypot(d[0], d[1]);
    const s = flat > 1e-3 ? [d[1] / flat, -d[0] / flat, 0] : [1, 0, 0];
    const n = [s[1] * d[2] / L, -s[0] * d[2] / L, (s[0] * d[1] - s[1] * d[0]) / L];   // n = s x d
    const c = (p, i, j) => p.map((q, k) => q + s[k] * i * w / 2 + n[k] * j * h / 2), ring = [[1, -1], [1, 1], [-1, 1], [-1, -1]];
    for (let i = 0; i < 4; i++) { const [p, q] = [ring[i], ring[(i + 1) % 4]]; this.quad(c(a, ...p), c(b, ...p), c(b, ...q), c(a, ...q), color); }
    return this;
  }
  mesh(ctx, material, name, { cast = true } = {}) {
    const m = new ctx.THREE.Mesh(this.g.build(ctx.THREE), material);
    m.name = `boundary/${name}`; m.castShadow = cast; m.receiveShadow = true; return m;
  }
}

// Running bond, 6 blocks by 12 courses to the tile; joints a little recessed, every block its own tone.
function blockMaps(size) {
  const step = BLOCK_TILE / size, rng = makeRng(3107), tone = Array.from({ length: 72 }, () => rng() - 0.5);
  const rough = noiseTile(size, { cells: 48, octaves: 2, seed: 551 }), soft = noiseTile(size, { cells: 12, octaves: 3, seed: 907 });
  const color = new Uint8Array(size * size * 4), height = new Float32Array(size * size);
  for (let y = 0, p = 0; y < size; y++) for (let x = 0; x < size; x++, p++) {
    const Y = (y + 0.5) * step, course = Math.floor(Y / BLOCK_H), X = (x + 0.5) * step + (course % 2) * BLOCK_L / 2;
    const col = Math.floor(X / BLOCK_L) % 6, fx = (X / BLOCK_L % 1) * BLOCK_L, fy = Y - course * BLOCK_H;
    const edge = Math.min(fx, BLOCK_L - fx, fy, BLOCK_H - fy) + (soft[p] - 0.5) * 0.008;
    const face = Math.min(1, Math.max(0, (edge - 0.005) / Math.max(0.004, step)));   // 0 in the joint, 1 on the block
    const v = 206 + 26 * tone[course * 6 + col] + 34 * (rough[p] - 0.5) + 22 * (soft[p] - 0.5), j = 158 + 40 * (rough[p] - 0.5);
    const c = j + (v - j) * face;
    height[p] = 0.006 * face + 0.003 * rough[p];
    color[p * 4] = c + 1; color[p * 4 + 1] = c - 2; color[p * 4 + 2] = c - 11; color[p * 4 + 3] = 255;
  }
  return { color, normal: normalFromHeight(height, size, step) };
}

export async function boundaryMaterials(ctx) {
  const { THREE } = ctx, detail = ctx.quality === 'low' ? 'low' : 'high', size = sizeFor(ctx, detail);
  const [render, sheet] = await Promise.all(['whiterender', 'ribsheetwall'].map((item) => surface(ctx, { item, detail, vertexColors: true })));
  const block = makeSurface(ctx, {
    name: 'blockwall', tileMetres: BLOCK_TILE, size, ...blockMaps(size), roughness: 0.95, normalScale: 0.8,
    macro: { brightness: 0.13, streak: 0.3, dustColor: [158, 136, 106], dustStrength: 0.24, roughness: 0.02,
      patch: { color: [104, 94, 80], scale: [2.6, 0.8], threshold: [0.56, 0.74], strength: 0.36, ragged: 0.4 } },
  });
  for (const m of [block, render, sheet]) m.material.vertexColors = true;
  const compile = render.material.onBeforeCompile;   // more grime and rain streaks than the kit's fresh plaster: from pictures 06 and 07
  render.material.onBeforeCompile = (s) => { compile(s); s.uniforms.kitAmounts.value.set(0.08, 0.38, 0.025, 0.12); };
  sheet.material.side = THREE.DoubleSide; sheet.material.roughness = 0.82;   // weathered
  return { block: block.material, render: render.material, sheet: sheet.material,
    steel: new THREE.MeshStandardMaterial({ name: 'boundary-steel', vertexColors: true, roughness: 0.55, metalness: 0.1, side: detail === 'low' ? THREE.DoubleSide : THREE.FrontSide }) };   // the far-away gate bars are single faces
}
