// All generated images use bottom-up rows and linear metre-valued heights.
export const clamp01 = x => Math.min(1, Math.max(0, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => t * t * (3 - 2 * t);
export const sizeFor = (ctx, detail) => ctx.isPhone || detail === 'low' ? 256 : 512;

export function makeRng(seed) {
  let state = seed >>> 0;
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
}

export function noiseTile(size, {cells, octaves = 4, gain = .5, seed}) {
  const out = new Float32Array(size * size), rng = makeRng(seed);
  let total = 0, weight = 1;
  for (let o = 0; o < octaves && cells <= size; o++, cells *= 2, weight *= gain) {
    total += weight;
    const stride = cells + 1, grid = new Float32Array(stride * stride);
    for (let y = 0; y < cells; y++) {
      const row = y * stride;
      for (let x = 0; x < cells; x++) grid[row + x] = rng();
      grid[row + cells] = grid[row];
    }
    grid.copyWithin(cells * stride, 0, stride);
    const ix = new Int32Array(size), blend = new Float32Array(size);
    for (let x = 0; x < size; x++) {
      const pos = (x + .5) * cells / size;
      ix[x] = Math.floor(pos);
      blend[x] = smooth(pos - ix[x]);
    }
    // Consecutive output rows reuse the same two horizontal interpolants.
    // Double precision here keeps the original tile bytes at every resolution.
    const lower = new Float64Array(size), upper = new Float64Array(size);
    let previous = -1;
    for (let y = 0; y < size; y++) {
      if (ix[y] !== previous) {
        previous = ix[y];
        const row = previous * stride;
        for (let x = 0; x < size; x++) {
          const i = row + ix[x], u = blend[x];
          lower[x] = lerp(grid[i],grid[i+1],u);
          upper[x] = lerp(grid[i+stride],grid[i+stride+1],u);
        }
      }
      const v = blend[y], start = y * size;
      for (let x = 0; x < size; x++) out[start+x] += weight * lerp(lower[x],upper[x],v);
    }
  }
  let sum = 0;
  for (let i = 0; i < out.length; i++) sum += out[i];
  const bias = .5 - sum / (out.length * total);
  for (let i = 0; i < out.length; i++) out[i] = clamp01(out[i] / total + bias);
  return out;
}

function sumTileChannel(data, size, stride, channel, grid, rows, cols, shift) {
  let sum = 0;
  for (let y = 0; y < size; y++) {
    const row = (y >> shift) * 16;
    let rowSum = 0, offset = y * size * stride + channel;
    for (let x = 0; x < size; x++, offset += stride) {
      const value = data[offset];
      grid[row + (x >> shift)] += value;
      cols[x] += value;
      rowSum += value;
    }
    rows[y] = rowSum / size;
    sum += rowSum;
  }
  return sum / (size * size);
}

function subtractField(data, size, stride, channel, across, left, weights, rows, cols, mean) {
  for (let y = 0; y < size; y++) {
    const a = left[y]*size, b = ((left[y]+1)&15)*size;
    const v = weights[y], rowBias = rows[y] - mean;
    let offset = y * size * stride + channel;
    for (let x = 0; x < size; x++, offset += stride) {
      data[offset] -= rowBias + cols[x] + lerp(across[a+x],across[b+x],v);
    }
  }
}

// Suppress landmarks while retaining the physical grain. Interpolate from the
// centres of 16 x 16 box averages across the repeat seam. The correction field
// has zero row/column DC, so the independent stripe correction can be folded
// into the final write (one quantisation for byte images).
export function removeLowFrequencies(data, size, stride, channels) {
  const width = size / 16, shift = Math.log2(width);
  const weights = new Float32Array(size), left = new Int32Array(size);
  for (let x = 0; x < size; x++) {
    const cell = (x + .5) / width - .5;
    left[x] = Math.floor(cell) & 15;
    weights[x] = smooth(cell - Math.floor(cell));
  }
  const grid = new Float64Array(256), across = new Float32Array(size * 16);
  const rows = new Float64Array(size), cols = new Float64Array(size);
  const blockRows = new Float64Array(16), blockCols = new Float64Array(16);
  const output = data.BYTES_PER_ELEMENT === 1
    ? new Uint8ClampedArray(data.buffer, data.byteOffset, data.length) : data;
  for (let c = 0; c < channels; c++) {
    grid.fill(0); cols.fill(0); blockRows.fill(0); blockCols.fill(0);
    const mean = sumTileChannel(data, size, stride, c, grid, rows, cols, shift);
    for (let x = 0; x < size; x++) cols[x] = cols[x] / size - mean;
    for (let k = 0; k < 256; k++) {
      grid[k] /= width * width;
      blockRows[k >> 4] += grid[k] / 16;
      blockCols[k & 15] += grid[k] / 16;
    }
    for (let k = 0; k < 256; k++) grid[k] += mean - blockRows[k >> 4] - blockCols[k & 15];
    // Compensate the slight attenuation from smoothly interpolating neighbouring
    // box centres. This keeps the subtractive field continuous at all edges.
    const coeff = new Float64Array(256);
    for (let k = 0; k < 256; k++) {
      const j = k & 15, i = k - j;
      coeff[k] = grid[k] + .13 * (4*grid[k] - grid[i+((j+1)&15)] - grid[i+((j-1)&15)]
        - grid[(k+16)&255] - grid[(k-16)&255]);
    }
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < size; x++) {
        const j = left[x];
        across[y*size+x] = lerp(coeff[y*16+j], coeff[y*16+((j+1)&15)], weights[x]);
      }
    }
    subtractField(output, size, stride, c, across, left, weights, rows, cols, mean);
  }
}

export function normalFromHeight(h, size, metresPerPixel, strength = 1) {
  const out = new Uint8Array(h.length * 4), scale = strength / (2 * metresPerPixel), mask = size - 1;
  for (let y = 0; y < size; y++) {
    const row = y * size, down = ((y - 1) & mask) * size, up = ((y + 1) & mask) * size;
    for (let x = 0; x < size; x++) {
      const nx = (h[row + ((x-1)&mask)] - h[row + ((x+1)&mask)]) * scale;
      const ny = (h[down+x] - h[up+x]) * scale;
      const k = 127.5 / Math.sqrt(1 + nx*nx + ny*ny), i = (row+x)*4;
      out[i] = 128 + k*nx; out[i+1] = 128 + k*ny; out[i+2] = 128 + k; out[i+3] = 255;
    }
  }
  return out;
}

function texture(ctx, size, data, color = false) {
  const T = ctx.THREE, t = new T.DataTexture(data, size, size, T.RGBAFormat);
  t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter;
  t.generateMipmaps = true; t.flipY = false;
  t.anisotropy = Math.min(ctx.isPhone ? 4 : 8, ctx.renderer.capabilities.getMaxAnisotropy());
  t.needsUpdate = true;
  return t;
}

const macroCache = new WeakMap();
function macroTexture(ctx) {
  let maps = macroCache.get(ctx.renderer);
  if (!maps) macroCache.set(ctx.renderer, maps = new Map());
  const n = ctx.isPhone ? 128 : 256;
  if (!maps.has(n)) {
    const data = new Uint8Array(n*n*4);
    for (let c = 0; c < 4; c++) {
      const channel = noiseTile(n, {cells: 4+c, octaves: 3, seed: 7867*(c+1)});
      for (let i = 0; i < channel.length; i++) data[i*4+c] = channel[i]*255+.5;
    }
    maps.set(n, texture(ctx,n,data));
  }
  return maps.get(n);
}

const linearByte = Float64Array.from({length:256}, (_, i) =>
  i <= 10 ? i / 3294.6 : ((i / 255 + .055) / 1.055) ** 2.4);

function meanAlbedo(T, bytes) {
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < bytes.length; i += 4) {
    r += linearByte[bytes[i]];
    g += linearByte[bytes[i+1]];
    b += linearByte[bytes[i+2]];
  }
  return new T.Color(r, g, b).multiplyScalar(4 / bytes.length);
}

const hashPars = `
  float kitHash(vec2 cell) {
    uvec2 p = uvec2(mod(cell, 8191.0));
    uint h = p.x * 1597334677u ^ p.y * 3812015801u;
    h = (h ^ (h >> 16u)) * 2246822519u;
    return float(h >> 8u) / 16777216.0;
  }
`;
const streakPars = `
  float kitColumn(float x, float y) {
    y += 7.3 * kitHash(vec2(x, 137.0));
    float j = floor(y);
    return mix(kitHash(vec2(x,j)), kitHash(vec2(x,j+1.0)), smoothstep(0.,1.,fract(y)));
  }
  float kitRunoff(vec2 p) {
    float x = floor(p.x);
    return mix(kitColumn(x,p.y),kitColumn(x+1.,p.y),smoothstep(0.,1.,fract(p.x)));
  }
`;

const patchPars = `
  float kitValueNoise(vec2 p) {
    vec2 cell = floor(p), w = smoothstep(vec2(0.),vec2(1.),fract(p));
    return mix(mix(kitHash(cell),kitHash(cell + vec2(1.,0.)),w.x),
               mix(kitHash(cell + vec2(0.,1.)),kitHash(cell + vec2(1.)),w.x), w.y);
  }
  vec3 kitPatch(vec3 base, vec2 metres, vec4 shape, vec2 amounts, vec3 tint,
                float grain, float ratio) {
    vec2 p = mat2(.8,.6,-.6,.8) * metres;
    float n = .54 * kitValueNoise(p / shape.x)
            + .30 * kitValueNoise(mat2(.6,.8,-.8,.6) * p / shape.y + vec2(17.3,41.9))
            + .16 * kitValueNoise(mat2(-.28,.96,-.96,-.28) * p / (.36 * shape.y) + vec2(71.1,5.7));
    float cover = smoothstep(shape.z,shape.w,n + amounts.y * grain);
    return mix(base,tint * ratio,amounts.x * cover);
  }
`;

// macro: brightness, dustColor (sRGB bytes or THREE color literal), dustStrength,
// roughness, streak, detile. extra hooks receive ordinary three.js uniforms.
// patternFade {pixel, distance}: a regular pattern goes over to its mean colour between two pixel sizes on the ground
// (root of the pixel's area) or two viewing distances, both in metres, whichever comes first.
// blocks: GLSL that works on sampledDiffuseColor before that fade, with kitM, kitMean and kitHash at hand.
export function makeSurface(ctx, {name, tileMetres, size, color, normal, rough, roughness = .9,
  metalness = 0, normalScale = 1, macro, extra = {}}) {
  const T = ctx.THREE;
  const material = new T.MeshStandardMaterial({name, map: texture(ctx,size,color,true),
    metalness, roughness: rough ? 1 : roughness});
  if (normal) {
    material.normalMap = texture(ctx,size,normal);
    material.normalScale.setScalar(normalScale);
  }
  if (rough) {
    const rgba = new Uint8Array(rough.length*4);
    for (let i = 0; i < rough.length; i++) {
      rgba[i*4] = rgba[i*4+1] = rgba[i*4+2] = rough[i]; rgba[i*4+3] = 255;
    }
    material.roughnessMap = texture(ctx,size,rgba);
  }
  const detile = !!macro?.detile && size > 256;
  const fade = macro?.patternFade;
  const patches = macro?.patch ? [macro.patch].flat().slice(0,2) : [];
  const pars = [
    macro ? 'uniform sampler2D kitFields; uniform vec3 kitDust; uniform vec3 kitShade; uniform vec4 kitAmounts;' : '',
    fade || patches.length || macro?.blocks ? 'uniform vec3 kitMean;' : '',
    fade ? 'uniform vec4 kitFadeRange;' : '',
    macro?.streak || macro?.blocks || patches.length ? hashPars : '',
    patches.length ? patchPars : '',
    ...patches.map((_,i) => `uniform vec4 kitPatchShape${i}; uniform vec2 kitPatchMix${i}; uniform vec3 kitPatchColor${i};`),
    macro?.streak ? streakPars : '',
    extra.fragmentPars || ''
  ].join('\n');
  const rotation = 'mat2(0.798636,0.601815,-0.601815,0.798636)';
  const sample = macro ? `
    vec2 kitM = vMapUv * ${Number(tileMetres).toFixed(6)};
    mat2 kitRot = ${rotation};
    vec2 kitWarp = .073 * sin(kitM.yx * vec2(.031,.043));
    vec4 kitNoise = .60 * texture2D(kitFields,kitM / 83.0 + kitWarp)
                  + .40 * texture2D(kitFields,kitRot * kitM / 19.7);
    float kitDrift = clamp((kitNoise.r - 0.5) * 3.3,-1.0,1.0);
    ${detile ? `vec2 kitAlt = kitRot * vMapUv * 0.73 + vec2(.371,.629);
    float kitBlend = smoothstep(0.39,0.61,kitNoise.a);
    ${name === 'concreteapron' ? 'vec2 kitEdge = min(abs(fract(vMapUv+.5)-.5),abs(fract(kitAlt+.5)-.5)); kitBlend *= smoothstep(.003,.012,min(kitEdge.x,kitEdge.y)) * .55;' : ''}
    sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb,texture2D(map,kitAlt).rgb,kitBlend); ` : ''}
    ${macro.blocks || ''}${fade ? `vec2 kitRight = dFdx(kitM), kitUp = dFdy(kitM);
    float kitPixel = sqrt(abs(kitRight.x*kitUp.y - kitRight.y*kitUp.x));
    float kitFade = max(smoothstep(kitFadeRange.x,kitFadeRange.y,kitPixel),
                        smoothstep(kitFadeRange.z,kitFadeRange.w,length(vViewPosition)));
    sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb,kitMean,kitFade);` : ''}
    ${patches.length ? `vec3 kitLuma = vec3(.2126,.7152,.0722);
    float kitL = dot(sampledDiffuseColor.rgb,kitLuma), kitMeanL = dot(kitMean,kitLuma);
    vec2 kitFoot = fwidth(kitM);
    float kitGrain = (kitL-kitMeanL) * (1.-smoothstep(.012,.12,max(kitFoot.x,kitFoot.y)));
    float kitRatio = kitL / max(.0001,kitMeanL);
    ${patches.map((_,i) => `sampledDiffuseColor.rgb = kitPatch(sampledDiffuseColor.rgb,
      kitM + ${i ? 'vec2(37.7,19.3)' : 'vec2(0.)'},kitPatchShape${i},kitPatchMix${i},kitPatchColor${i},kitGrain,kitRatio);`).join('\n')}` : ''}
    ${macro.shadeColor ? `sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb,kitShade,${(macro.shadeStrength ?? .4).toFixed(4)}*smoothstep(.46,.74,kitNoise.b));` : ''}
    sampledDiffuseColor.rgb *= 1.0 + kitAmounts.x * kitDrift;
    sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb,kitDust,kitAmounts.y*smoothstep(${macro.thinDust ? ".53,.71" : ".28,.72"},kitNoise.g));
    ${macro.streak ? `float kitWet = .63 * kitRunoff(kitM / vec2(.55,9.0))
                         + .37 * kitRunoff(kitM / vec2(1.7,21.0) + 29.3);
    sampledDiffuseColor.rgb *= 1.0 - kitAmounts.w * smoothstep(.30,.88,kitWet)
                                    * (1.0 - smoothstep(.25,.70,fwidth(kitM.x)));` : ''}

  ` : '';
  const mapChunk = T.ShaderChunk.map_fragment.replace('diffuseColor *= sampledDiffuseColor;',sample+'\ndiffuseColor *= sampledDiffuseColor;');
  const mixNormals = detile ? `
    vec3 otherN = texture2D(normalMap,kitRot*vNormalMapUv*0.73+vec2(.371,.629)).xyz*2.0-1.0;
    otherN.xy = otherN.xy * kitRot;
    mapN = normalize(mix(mapN,otherN,kitBlend));` : '';
  const normalChunk = detile || fade ? T.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;',
    mixNormals + (fade ? 'mapN.xy *= normalScale * (1.0 - kitFade);' : 'mapN.xy *= normalScale;')
  ) : '#include <normal_fragment_maps>';
  const roughPatch = (macro ? 'roughnessFactor = clamp(roughnessFactor + kitAmounts.z*kitDrift, 0.04, 1.0);\n' : '') + (extra.afterRoughness || '');
  const afterMap = extra.afterMap || '';
  const uniforms = {...extra.uniforms};
  patches.forEach(({color:rgb, scale, threshold, strength, ragged = 0},i) => {
    uniforms[`kitPatchShape${i}`] = {value:new T.Vector4(...scale,...threshold)};
    uniforms[`kitPatchMix${i}`] = {value:new T.Vector2(strength,ragged)};
    uniforms[`kitPatchColor${i}`] = {value:new T.Color().setRGB(...rgb.map(v => v/255),T.SRGBColorSpace)};
  });
  if (fade || patches.length || macro?.blocks) uniforms.kitMean = {value:meanAlbedo(T,color)};
  if (fade) {
    uniforms.kitFadeRange = {value:new T.Vector4(...fade.pixel,...fade.distance)};
  }
  if (macro) {
    const c = macro.dustColor ?? [178,160,136];
    if (macro.shadeColor) {
      const [r,g,b] = macro.shadeColor;
      uniforms.kitShade = {value:new T.Color().setRGB(r/255,g/255,b/255,T.SRGBColorSpace)};
    }
    uniforms.kitFields = {value: macroTexture(ctx)};
    uniforms.kitDust = {value: Array.isArray(c) ? new T.Color().setRGB(c[0]/255,c[1]/255,c[2]/255,T.SRGBColorSpace) : new T.Color(c)};
    uniforms.kitAmounts = {value: new T.Vector4(macro.brightness ?? .08,macro.dustStrength ?? .12,macro.roughness ?? .025,macro.streak ?? 0)};
  }
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>','#include <common>\n'+pars)
      .replace('#include <map_fragment>',mapChunk+'\n'+afterMap)
      .replace('#include <normal_fragment_maps>',normalChunk)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+roughPatch);
  };
  material.customProgramCacheKey = () => JSON.stringify([pars,mapChunk,afterMap,normalChunk,roughPatch]);
  return {name,material,tileMetres};
}
