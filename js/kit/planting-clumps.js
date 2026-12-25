// Foliage of the broadleaf trees: one painted atlas of leaf clumps and the material that turns every leaf card to the camera.
//
// A card is stored as a flat, level square (so that the shadow map and the bounds see real leaves) with `aSprite`, the corner's
// offset from the middle of the square in local x and z. The visible pass moves the corner back to the middle and sets it out again
// across the screen: a crown then has the same soft, leafy outline from every side and no card is ever seen edge-on.
// Bark and the leaf mat inside a crown have aSprite = 0 and stay where they are.

// Atlas cells (4 x 2): 0 and 1 mango clumps, 2 young broad leaves, 3 small leaves, 4 narrow hanging leaves, 5 closed leaf mat,
// 6 open mango sprig for the outline, 7 bark.
export const CELL = { mango: [0, 0, 1], sprig: 6, young: 2, small: 3, narrow: 4, mat: 5, bark: 7 };
const tau = 2 * Math.PI, CUT = 108;

function random(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

function paint(size) {
  const data = new Uint8Array(size * size * 4), w = size / 4, h = size / 2, r = random(58211);

  // Fill a convex polygon given in cell coordinates (0..1), kept a little inside its cell.
  function polygon(cell, points, rgb) {
    const x0 = (cell % 4) * w, y0 = (cell >> 2) * h, m = cell === 5 || cell === 7 ? 0 : 0.02;
    const pts = points.map(([x, y]) => [x0 + w * (m + (1 - 2 * m) * Math.min(1, Math.max(0, x))), y0 + h * (m + (1 - 2 * m) * Math.min(1, Math.max(0, y)))]);
    const ys = pts.map((p) => p[1]);
    for (let y = Math.max(y0, Math.ceil(Math.min(...ys) - 0.5)); y < Math.min(y0 + h, Math.max(...ys) - 0.5); y++) {
      let left = Infinity, right = -Infinity;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const a = pts[j], b = pts[i], scan = y + 0.5;
        if ((a[1] > scan) === (b[1] > scan)) continue;
        const x = a[0] + (scan - a[1]) * (b[0] - a[0]) / (b[1] - a[1]); left = Math.min(left, x); right = Math.max(right, x);
      }
      for (let x = Math.max(x0, Math.ceil(left - 0.5)); x < Math.min(x0 + w, right - 0.5); x++) {
        const k = 4 * (x + y * size); data[k] = rgb[0]; data[k + 1] = rgb[1]; data[k + 2] = rgb[2]; data[k + 3] = 255;
      }
    }
  }
  // A pointed leaf from (x, y) along angle a; its two halves differ a little, which reads as the fold of the midrib.
  function leaf(cell, x, y, a, length, width, value, warm = 0) {
    const dx = Math.cos(a) * length, dy = Math.sin(a) * length, nx = -Math.sin(a) * length * width, ny = Math.cos(a) * length * width;
    const at = (t, s) => [x + dx * t + nx * s, y + dy * t + ny * s];
    const green = [150 + 34 * warm, 170 + 16 * warm, 104 - 10 * warm], colour = (k) => green.map((c) => Math.min(255, c * value * k));
    polygon(cell, [at(0, 0), at(0.3, 0.9), at(0.66, 0.82), at(1, 0), at(0.5, 0)], colour(1.1));
    polygon(cell, [at(0, 0), at(0.5, 0), at(1, 0), at(0.66, -0.82), at(0.3, -0.9)], colour(0.9));
  }

  // A round, ragged clump: rosettes of small leaves in three depths, dark at the back and lit at the front.
  function clump(cell, { rosettes, leaves, length, width, droop, reach, warm = 0 }) {
    const phase = tau * r(), edge = (a) => reach * (0.84 + 0.11 * Math.sin(3 * a + phase) + 0.10 * Math.sin(5 * a + 2 * phase));
    for (const [value, share, out] of [[0.54, 0.8, 0.82], [0.79, 1, 0.94], [1.04, 0.9, 1]]) {
      const n = Math.round(rosettes * share);
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996 + 0.9 * r(), f = Math.sqrt((i + 0.6) / n) * out * Math.max(0, edge(a) - length * 0.55);
        const x = 0.5 + f * Math.cos(a), y = 0.5 + f * Math.sin(a), turn = tau * r(), tone = value * (0.84 + 0.32 * r()), fresh = warm + (r() < 0.12 ? 0.7 : 0);
        for (let k = 0; k < leaves; k++) {
          let b = turn + 4.4 * ((k + r()) / leaves - 0.5);                // a fan from one twig, not a full star
          b = Math.atan2(Math.sin(b) - droop, Math.cos(b));
          const along = 0.05 * r();
          leaf(cell, x + along * Math.cos(turn), y + along * Math.sin(turn), b, length * (0.72 + 0.5 * r()), width, tone * (0.86 + 0.28 * r()), fresh);
        }
      }
    }
  }
  clump(0, { rosettes: 26, leaves: 8, length: 0.150, width: 0.17, droop: 0.25, reach: 0.50 });
  clump(1, { rosettes: 25, leaves: 8, length: 0.142, width: 0.18, droop: 0.20, reach: 0.49, warm: 0.22 });
  clump(2, { rosettes: 15, leaves: 8, length: 0.175, width: 0.19, droop: 0.45, reach: 0.50, warm: 0.45 });
  clump(3, { rosettes: 40, leaves: 8, length: 0.085, width: 0.27, droop: 0.05, reach: 0.48 });
  clump(4, { rosettes: 26, leaves: 6, length: 0.200, width: 0.085, droop: 1.3, reach: 0.49, warm: 0.15 });
  clump(6, { rosettes: 13, leaves: 9, length: 0.175, width: 0.15, droop: 0.3, reach: 0.48, warm: 0.1 });

  // The mat: the same small leaves, many deep, on a shaded green. It closes the middle of a crown without a dark hole.
  polygon(5, [[0, 0], [1, 0], [1, 1], [0, 1]], [88, 104, 62]);
  for (let i = 0; i < 1100; i++) leaf(5, r(), r(), tau * r(), 0.055 + 0.04 * r(), 0.22, 0.5 + 0.5 * (i / 1100) + 0.16 * r(), r() < 0.1 ? 0.6 : 0);
  polygon(7, [[0, 0], [1, 0], [1, 1], [0, 1]], [214, 204, 184]);
  for (let i = 0; i < 60; i++) { const x = r(), y = r(), v = 150 + 90 * r(); polygon(7, [[x, y], [x + 0.03, y], [x + 0.03, y + 0.16], [x, y + 0.16]], [v, v * 0.95, v * 0.85]); }

  // Carry leaf colour a few texels under the cut-out, so that filtering never brings in black.
  for (let pass = 0; pass < 4; pass++) {
    const from = data.slice();
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const k = 4 * (x + y * size);
      if (from[k + 3] || from[k] || from[k + 1]) continue;
      for (const j of [k - 4, k + 4, k - 4 * size, k + 4 * size]) if (from[j] || from[j + 1]) { data[k] = from[j]; data[k + 1] = from[j + 1]; data[k + 2] = from[j + 2]; break; }
    }
  }
  for (let k = 0; k < data.length; k += 4) if (!data[k + 3] && !data[k] && !data[k + 1]) { data[k] = 104; data[k + 1] = 122; data[k + 2] = 72; }
  return data;
}

// Mip levels that keep each cell's share of leaf pixels, so that a distant crown neither thins out nor fills in to a disc.
function mipChain(base, size) {
  const levels = [{ data: base, width: size, height: size }], cover = new Float64Array(8);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (base[4 * (x + y * size) + 3] >= CUT) cover[(y >= size / 2 ? 4 : 0) + Math.floor(x * 4 / size)]++;
  for (let c = 0; c < 8; c++) cover[c] /= size * size / 8;
  let source = base;
  for (let n = size / 2; n >= 1; n /= 2) {
    const plain = new Uint8Array(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = 4 * (x + y * n), a = 8 * (x + 2 * y * n), at = [a, a + 4, a + 8 * n, a + 8 * n + 4];
      const alpha = at.reduce((s, k) => s + source[k + 3], 0);
      for (let ch = 0; ch < 3; ch++) plain[i + ch] = alpha ? at.reduce((s, k) => s + source[k + ch] * source[k + 3], 0) / alpha : at.reduce((s, k) => s + source[k + ch], 0) / 4;
      plain[i + 3] = Math.round(alpha / 4);
    }
    const out = plain.slice();
    if (n >= 8) for (let cell = 0; cell < 8; cell++) {
      const hist = new Uint32Array(256), alphaAt = [];
      for (let y = (cell >> 2) * n / 2; y < ((cell >> 2) + 1) * n / 2; y++) for (let x = (cell % 4) * n / 4; x < (cell % 4 + 1) * n / 4; x++) { const i = 4 * (y * n + x) + 3; hist[plain[i]]++; alphaAt.push(i); }
      let count = 0, cutoff = 256;
      while (cutoff > 1 && count < cover[cell] * alphaAt.length) count += hist[--cutoff];
      for (const i of alphaAt) out[i] = Math.min(255, Math.round(plain[i] * CUT / Math.max(1, cutoff)));
    }
    levels.push({ data: out, width: n, height: n });
    source = plain;
  }
  return levels;
}

const caches = new WeakMap();
/** { leaf, wood } shared by every tree of one build. */
export function leafMaterials(T, phone) {
  let kit = caches.get(T);
  if (kit) return kit;
  const size = phone ? 256 : 512, data = paint(size), map = new T.DataTexture(data, size, size);
  Object.assign(map, { mipmaps: mipChain(data, size), generateMipmaps: false, colorSpace: T.SRGBColorSpace, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 4, needsUpdate: true });
  // Standard, not Lambert: only the standard material receives the sky light of scene.environment.
  const leaf = new T.MeshStandardMaterial({ name: 'tree-leaves', map, vertexColors: true, alphaTest: CUT / 255, side: T.DoubleSide, roughness: 0.95 });
  leaf.onBeforeCompile = (shader) => {
    shader.vertexShader = 'attribute vec2 aSprite;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.x -= aSprite.x; transformed.z -= aSprite.y;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          float spread = 1.0;
          #ifdef USE_INSTANCING
            spread = 0.5 * (length(instanceMatrix[0].xyz) + length(instanceMatrix[1].xyz));
          #endif
          mvPosition.xy += aSprite * spread;
          gl_Position = projectionMatrix * mvPosition;
        }`);
    // The normals describe the rounded crown, whichever way a card happens to face.
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += 0.08 * diffuseColor.rgb;');   // light through the leaves
  };
  leaf.customProgramCacheKey = () => 'tree-leaf-cards';
  const wood = new T.MeshStandardMaterial({ name: 'tree-bark', roughness: 0.95, vertexColors: true });
  kit = { leaf, wood };
  caches.set(T, kit);
  return kit;
}
