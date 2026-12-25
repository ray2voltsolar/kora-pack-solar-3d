// Ribbed sheeting of the front wall: the kit's relief and weathering with a colour map of this part's own, in which
// the foot of every rib, the side laps and the screws read clearly on a wall that mostly lies in its own shade (April
// 2026 street picture). Colours come from the vertices.
import { build as surface } from '../kit/surfaces.js';
import { hash, linear } from './facade-geometry.js';

const TILE = 2, PITCH = 0.25, PHASE = 0.018;                                // section of the kit's wall sheet
export const LAP = 0.1565;                                                  // side laps fall here, every metre

// Brightness across the sheet: crest, flanks, the shadow line in each corner, a fine lap every fourth rib.
function section(x) {
  const rib = Math.floor((x + PHASE) / PITCH), d = Math.abs(x + PHASE - (rib + 0.5) * PITCH);
  if (((rib % 4) + 4) % 4 === 0 && Math.abs(x + PHASE - (rib + 0.5) * PITCH - 0.05) < 0.004) return 0.6;
  if (d < 0.02) return 1.03;
  if (d < 0.044) return 0.88;
  return d < 0.056 ? 0.68 : d < 0.075 ? 0.68 + 0.32 * (d - 0.056) / 0.019 : 1;
}

function colourMap(ctx) {
  const { THREE } = ctx, w = ctx.isPhone ? 256 : 512, h = w / 2, data = new Uint8Array(w * h * 4), row = new Float32Array(w), sum = { n: 0, v: 0 };
  for (let x = 0; x < w; x++) for (let s = 0; s < 16; s++) row[x] += section((x + (s + 0.5) / 16) * TILE / w) / 16;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Two rows of screws in the pans, a pale head over a dark washer.
      const px = ((x + 0.5) * TILE / w + PHASE + 0.06) % PITCH - PITCH / 2, py = ((y + 0.5) * TILE / h) % 1 - 0.42, r = Math.hypot(px, py);
      const value = 226 * row[x] * (r < 0.007 ? 1.05 : r < 0.014 ? 0.8 : 1) + (hash(x + y * w) - 0.5) * 4;
      data.set([value, value, value, 255], (y * w + x) * 4);
      sum.v += ((value / 255 + 0.055) / 1.055) ** 2.4; sum.n += 1;
    }
  }
  const map = new THREE.DataTexture(data, w, h);
  Object.assign(map, { colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter,
    minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: Math.min(8, ctx.maxAnisotropy || 1), needsUpdate: true });
  return { map, mean: sum.v / sum.n };
}

// { make(name, props) -> material, uv(metres along, z), tint(css) -> vertex colour that gives the named colour }
export async function sheeting(ctx) {
  const { THREE } = ctx, { map, mean } = colourMap(ctx);
  let kit = null;
  try { kit = (await surface(ctx, { item: 'ribsheetwall', detail: 'high' })).material; }
  catch (error) { console.warn('[facade] kit surface "ribsheetwall" is not available, plain relief used', error); }
  const make = (name, props) => {
    const m = kit ? kit.clone() : new THREE.MeshStandardMaterial();
    if (kit) { m.onBeforeCompile = kit.onBeforeCompile; m.customProgramCacheKey = kit.customProgramCacheKey; }
    return Object.assign(m, { name, map, vertexColors: true, ...props });
  };
  return { make, uv: (along, z) => [along / TILE, z / TILE], tint: (css) => linear(THREE, css, 1 / mean) };
}
