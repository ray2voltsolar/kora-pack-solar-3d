import { clamp01, makeRng, makeSurface, noiseTile, normalFromHeight, sizeFor } from './surfaces-core.js';

export const SHEET_ITEMS = ['ribsheetwall', 'ribsheetdark', 'ribsheetroof', 'whiterender'];
const pitch = 0.25;
const phase = 0.018;
const finishes = {
  ribsheetwall: { tile: 2, rgb: [222, 220, 212], roughness: 0.63 },
  ribsheetdark: { tile: 2, rgb: [60, 64, 73], roughness: 0.62 },
  ribsheetroof: { tile: 4, rgb: [204, 202, 196], roughness: 0.68 },
  whiterender: { tile: 2.4, rgb: [226, 222, 212], roughness: 0.9 },
};

// Circular bend tangent to both the pan and the straight flank.
function lowerBend(inset, slope) {
  const radius = 0.0055;
  const hyp = Math.hypot(1, slope);
  const tangent = radius * slope / (hyp + 1);
  if (inset <= -tangent) return 0;
  if (inset >= tangent / hyp) return inset * slope;
  const dx = inset + tangent;
  return radius - Math.sqrt(radius * radius - dx * dx);
}

function ribSection(u, roof) {
  const rib = Math.floor(u / pitch);
  const x = u - (rib + 0.5) * pitch;
  const distance = Math.abs(x);
  const foot = roof ? 0.046 : 0.048;
  const crest = roof ? 0.017 : 0.020;
  const rise = roof ? 0.025 : 0.024;
  const slope = rise / (foot - crest);
  const height = distance > (foot + crest) / 2
    ? lowerBend(foot - distance, slope)
    : rise - lowerBend(distance - crest, slope);
  const pan = pitch / 2 - distance;
  const beadOffset = roof ? pan : pan - 0.034;
  const bead = Math.abs(beadOffset) < 0.012 ? 0.00075 * (1 + Math.cos(Math.PI * beadOffset / 0.012)) : 0;
  const offset = (distance - foot) / 0.0125;
  const pocket = Math.abs(offset) < 1 ? 0.5 * (1 + Math.cos(Math.PI * offset)) : 0;
  const joint = rib % 4 === 0 && Math.abs(x - foot - 0.0015) < 0.0015 ? 1 : 0;
  return [height + bead, pocket, joint];
}

function sheetMaps(size, item, finish) {
  const { tile, rgb } = finish;
  const roof = item === 'ribsheetroof';
  const dark = item === 'ribsheetdark';
  const step = tile / size;
  const height = new Float32Array(size * size);
  const color = new Uint8ClampedArray(4 * height.length);
  const rng = makeRng(9417);
  const section = new Float32Array(size);
  const shade = new Float32Array(size);
  for (let x = 0; x < size; ++x) {
    // Integrate the cross-section across the texel, also at phone resolution.
    for (let sample = 0; sample < 32; ++sample) {
      const u = (x + (sample + 0.5) / 32) * step;
      const [h, pocket, joint] = ribSection(u + phase, roof);
      section[x] += h / 32;
      const recess = rgb[0] * (0.06 * pocket + 0.18 * joint);
      const dust = dark ? 5.0 * pocket : 0;
      shade[x] += (rgb[0] * 0.0065 - recess + dust) / 32;
    }
  }
  for (let y = 0; y < size; ++y) {
    height.set(section, y * size);
    for (let x = 0; x < size; ++x) {
      const i = 4 * (y * size + x);
      const a = shade[x] + (rng() - 0.5) * (dark ? 1.6 : 2.4);
      color[i] = rgb[0] + a;
      color[i + 1] = rgb[1] + a;
      color[i + 2] = rgb[2] + a;
      color[i + 3] = 255;
    }
  }

  // Bonded washer with a raised drive head. Each stamp is area filtered
  // because a real screw occupies less than a texel on the low-detail roof.
  const rows = roof ? 3 : 2;
  const radius = roof ? 0.011 : 0.006;
  for (let row = 0; row < rows; ++row) {
    for (let rib = 0; rib < tile / pitch; rib += roof ? 1 : 2) {
      const cx = ((rib + 0.5) * pitch - phase + (roof ? 0 : 0.065)) / step;
      const cy = (row + 0.42) * size / rows;
      for (let y = Math.floor(cy - (roof ? 0.067 : radius) / step); y <= cy + radius / step + 1; ++y) {
        for (let x = Math.floor(cx - radius / step - 1); x <= cx + radius / step + 1; ++x) {
          const dx = (x + 0.5 - cx) * step, dy = (y + 0.5 - cy) * step;
          const r = Math.hypot(dx, dy);
          const washer = clamp01(0.5 + (radius - r) / step);
          const head = clamp01(0.5 + (radius * 0.53 - r) / step);
          const stain = roof && dy < 0 ? clamp01(1 + dy / 0.066) * clamp01(1 - Math.abs(dx) / 0.009) : 0;
          const p = y * size + x;
          height[p] += 0.0012 * washer + 0.002 * head;
          const tint = roof ? -0.2 * rgb[0] * washer + (0.2 * rgb[0] + 12) * head - 4 * stain
            : (dark ? 6 : -24) * washer + 7 * head;
          for (let c = 0; c < 3; ++c) color[4 * p + c] += tint;
        }
      }
    }
  }
  return { color: new Uint8Array(color.buffer), normal: normalFromHeight(height, size, step) };
}

function renderMaps(size, finish) {
  const height = new Float32Array(size * size);
  const color = new Uint8ClampedArray(4 * height.length);
  const rng = makeRng(27043);
  const float = noiseTile(size, { cells: 40, octaves: 2, seed: 2401, gain: 0.4 });
  for (let p = 0; p < height.length; ++p) {
    const grain = rng() - 0.5;
    const plaster = float[p] - 0.5;
    height[p] = grain * 0.00045 + plaster * 0.0014;
    const tint = 4.6 * plaster + 2.6 * grain;
    for (let c = 0; c < 3; ++c) color[4 * p + c] = finish.rgb[c] + tint;
    color[4 * p + 3] = 255;
  }
  // Small, broken float scores just under the paint film.
  for (let mark = 0; mark < 125; ++mark) {
    const cx = rng() * size, cy = rng() * size;
    const len = (0.013 + 0.027 * rng()) * size / finish.tile;
    const slope = (rng() - 0.5) * 1.5;
    for (let x = Math.floor(cx - len); x <= cx + len; ++x) {
      const t = (x + 0.5 - cx) / len;
      const v = cy + slope * t * len + 0.10 * t * t * len;
      for (let y = Math.floor(v) - 1; y <= v + 1; ++y) {
        const cover = clamp01(1 - Math.abs(y + 0.5 - v)) * clamp01(1 - t * t);
        const p = ((y + size) % size) * size + (x + size) % size;
        height[p] -= cover * 0.00032;
        for (let c = 0; c < 3; ++c) color[4 * p + c] -= 2.4 * cover;
      }
    }
  }
  return { color: new Uint8Array(color.buffer), normal: normalFromHeight(height, size, finish.tile / size) };
}

const panelHash = `
float sheetWhiteness(vec2 cell) {
  vec3 p = fract(cell.xyx * vec3(.1031,.1030,.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x+p.y)*p.z) - .5;
}
`;

const roofColour = `
  // The finish follows a one-metre cover width and changes at its side lap.
  vec2 sheetPixel = fwidth(sheetMetres);
  float column = sheetMetres.x - .1545;
  float edge = floor(column + .5);
  float filterWidth = max(.012, sheetPixel.x * .7);
  float whiteFilm = mix(sheetWhiteness(vec2(edge - 1.,0.)), sheetWhiteness(vec2(edge,0.)),
    smoothstep(-filterWidth, filterWidth, column - edge));
  diffuseColor.rgb *= 1. + .025 * whiteFilm * (1. - smoothstep(.35, 1., max(sheetPixel.x, sheetPixel.y)));
  float lapV = (fract(sheetMetres.y / 9. + .5) - .5) * 9.;
  float lapAA = max(.001, .5 * sheetPixel.y);
  float lapEdge = 1. - smoothstep(max(0., .005-lapAA), .005+lapAA, abs(lapV));
  float lapDust = smoothstep(-lapAA, .008+lapAA, lapV) * (1. - smoothstep(.009,.047+lapAA,lapV));
  diffuseColor.rgb *= 1. - (.12 * lapEdge + .035 * lapDust) * (1. - smoothstep(.020,.060,sheetPixel.y));
`;

export function buildSheet(ctx, { item, detail = 'high', splash = false }) {
  const finish = finishes[item];
  if (!finish) throw new Error('Unknown sheet finish ' + item);
  const size = sizeFor(ctx, detail);
  const render = item === 'whiterender', roof = item === 'ribsheetroof';
  const maps = render ? renderMaps(size, finish) : sheetMaps(size, item, finish);
  const splashHeight = render ? '.35' : '.50';
  const afterMap = `vec2 sheetMetres = vMapUv * ${finish.tile.toFixed(1)};
    ${roof ? roofColour : ''}
    ${splash && !roof ? `float splashReach = ${splashHeight} * mix(.57, 1., smoothstep(.18,.82,kitNoise.g));
      float splashWeight = 1. - smoothstep(0., splashReach, sheetMetres.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.30,.15,.085), (.16 + .14 * kitNoise.a) * splashWeight);` : ''}`;
  const result = makeSurface(ctx, {
    name: item, tileMetres: finish.tile, size, ...maps, rough: null, roughness: finish.roughness,
    normalScale: render ? 0.72 : item === 'ribsheetdark' ? 0.55 : 0.68,
    macro: {
      brightness: render ? 0.035 : 0.016, streak: render ? 0.09 : roof ? 0.07 : 0.055,
      dustColor: render ? [171, 162, 148] : item === 'ribsheetdark' ? [88, 87, 84] : [200, 194, 181],
      dustStrength: render ? 0.055 : 0.022, roughness: 0.025, detile: false,
    },
    extra: {
      fragmentPars: roof ? panelHash : '', afterMap,
      afterRoughness: render ? '' : `
        vec2 sheetNormalScale = normalScale * (1. - smoothstep(.035, .125, fwidth(sheetMetres.x)));
        #define normalScale sheetNormalScale
      `,
    },
  });
  return { ...result, ribAxis: 'v' };
}
