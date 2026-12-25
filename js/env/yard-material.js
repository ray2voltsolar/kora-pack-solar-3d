// ============================================================================
//  YARD materials. The kit's ground surfaces, extended by one small map of the plot ("cover") that says what lies where:
//  R gravel, G dry grass, B compacted tracks and pale sand, A dust blown onto the paving. One material draws earth, grass and
//  gravel with ragged natural borders; the paving takes its dust from the same map.
// ============================================================================
import { build as surface } from '../kit/surfaces.js';
import { polygonDistance, segmentDistance } from './yard-mesh.js';

const AREA = { u0: -70, v0: -90, w: 142, h: 224 };                          // BUILDING-frame rectangle of the map: the plot and the apron outside the gate
const smooth = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** zones: [{ channel 0..3, polygon | line, reach (half width of a line), soft (m), strength }], the strongest wins; negative strength clears. */
function coverMap(ctx, zones) {
  const { THREE } = ctx, w = ctx.isPhone ? 128 : 256, h = w * 2, data = new Uint8Array(w * h * 4), du = AREA.w / w, dv = AREA.h / h;
  for (const { channel, polygon, line, reach = 0, soft, strength } of zones) {
    const pts = polygon || line, pad = reach + soft, range = (k, o, d, n) => [Math.max(0, Math.floor((Math.min(...pts.map((p) => p[k])) - pad - o) / d)), Math.min(n - 1, Math.ceil((Math.max(...pts.map((p) => p[k])) + pad - o) / d))];
    const [x0, x1] = range(0, AREA.u0, du, w), [y0, y1] = range(1, AREA.v0, dv, h);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const u = AREA.u0 + (x + 0.5) * du, v = AREA.v0 + (y + 0.5) * dv, i = (y * w + x) * 4 + channel;
      let d = Infinity;
      if (polygon) d = polygonDistance(u, v, polygon); else for (let k = 1; k < line.length; k++) d = Math.min(d, segmentDistance(u, v, line[k - 1], line[k]) - reach);
      const a = smooth(0.5 - d / (2 * soft));
      data[i] = strength < 0 ? data[i] * (1 + strength * a) : Math.max(data[i], 255 * strength * a);
    }
  }
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.name = 'yard-cover';
  return t;
}

/** A copy of a kit surface with its own switches; `patch(shader)` runs after the kit has extended the shader. */
function extend(kit, name, layer, patch, key) {
  const m = kit.clone(), before = kit.onBeforeCompile, base = kit.customProgramCacheKey;
  m.onBeforeCompile = (shader, renderer) => { before.call(m, shader, renderer); patch?.(shader); };
  m.customProgramCacheKey = () => base.call(kit) + key;
  // Higher layers win where two surfaces lie on the same level: no flicker from the air, no visible step at eye level.
  return Object.assign(m, { name, vertexColors: true, polygonOffset: layer > 0, polygonOffsetFactor: -layer, polygonOffsetUnits: -3 * layer });
}

const APPLY = 'diffuseColor *= sampledDiffuseColor;';
// Linear albedos; the means of the kit tiles, to take their colour out again. Keep in step with the land outside the wall.
const TONES = `const vec3 EARTH = vec3(.232, .150, .078), PALE = vec3(.305, .218, .126), STRAW = vec3(.218, .172, .072), OLIVE = vec3(.112, .118, .038), TRACK = vec3(.395, .285, .170),
      SOIL_MEAN = vec3(.305, .191, .114), GRASS_MEAN = vec3(.209, .195, .080);`;
const place = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vYard;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvYard = vec2(position.x, -position.z);');
};
const COVER = `vec4 cover = texture2D(yardCover, (vYard - vec2(${AREA.u0.toFixed(1)}, ${AREA.v0.toFixed(1)})) / vec2(${AREA.w.toFixed(1)}, ${AREA.h.toFixed(1)}));
    float rag = .55 * (texture2D(kitFields, vYard / 13.7).b + texture2D(kitFields, vec2(.8 * vYard.x - .6 * vYard.y, .6 * vYard.x + .8 * vYard.y) / 31.3).g - 1.), fine = texture2D(kitFields, vYard.yx / 2.1).a - .5;`;

export async function yardMaterials(ctx, zones) {
  const { THREE } = ctx, detail = ctx.quality === 'low' ? 'low' : 'high';
  const [soil, grass, gravel, paver] = await Promise.all(['redsoil', 'lawn', 'gravel', 'paver'].map(async (item) => (await surface(ctx, { item, detail })).material));
  const cover = { value: coverMap(ctx, zones) };

  const earth = extend(soil, 'yard-earth', 0, (shader) => {
    Object.assign(shader.uniforms, { yardCover: cover, yardGrass: { value: grass.map }, yardGravel: { value: gravel.map }, yardStones: { value: gravel.normalMap } });
    place(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vYard; uniform sampler2D yardCover, yardGrass, yardGravel, yardStones; float stony = 0.;
    ${TONES}`)
      .replace(APPLY, `${COVER}
    // The kit tiles give the grain only; the tone comes from here, so that the ground stays soft olive, straw and earth from the air.
    vec2 turned = vec2(.8 * vYard.x - .6 * vYard.y, .6 * vYard.x + .8 * vYard.y);
    vec3 soilGrain = mix(vec3(1.), sampledDiffuseColor.rgb / SOIL_MEAN, .8);
    vec3 blades = mix(texture2D(yardGrass, vYard / 1.6).rgb, texture2D(yardGrass, turned / 2.3).rgb, .5) / GRASS_MEAN;
    vec4 field = texture2D(kitFields, turned / 43.), patchy = texture2D(kitFields, turned.yx / 11.), clump = texture2D(kitFields, turned / 4.3);
    float blade = dot(blades, vec3(.3, .6, .1)) - 1.;
    vec3 ground = mix(EARTH, PALE, smoothstep(.36, .66, patchy.b + .45 * rag + .3 * fine)) * soilGrain;
    float tuft = smoothstep(.34, .70, cover.g + .9 * rag + 1.1 * (clump.g - .5) + .5 * fine + .22 * blade);
    float lush = smoothstep(.40, .62, field.g + .5 * rag + 1.1 * (cover.g - .60) + .6 * (patchy.g - .5));
    vec3 stalks = mix(STRAW, OLIVE, lush) * mix(vec3(1.), blades, .7) * (1. + .5 * (patchy.a - .5));
    ground = mix(ground, stalks, .88 * tuft);
    float path = smoothstep(.2, .75, cover.b + .55 * rag + .3 * fine);                                // worn paths and pale sand
    ground = mix(ground, TRACK * soilGrain * (1. + .2 * (clump.b - .5)), .76 * path);
    ground *= 1. + .22 * (clump.r - .5) + .12 * fine;                                                  // hollows and clods, about a metre
    stony = smoothstep(.36, .64, cover.r + .8 * rag + .35 * fine - .2 * (dot(soilGrain, vec3(.3, .6, .1)) - 1.)) * (1. - .25 * cover.b);
    vec3 chips = texture2D(yardGravel, vYard / 1.6).rgb;
    ground = mix(ground, chips * vec3(.84, .81, .75) * (1. + .35 * rag + .3 * (patchy.b - .5)) * (1. - .2 * cover.b), .92 * stony);
    sampledDiffuseColor.rgb = ground;
    ${APPLY}`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps)
      .replace('mapN.xy *= normalScale;', 'mapN = mix(mapN, texture2D(yardStones, vYard / 1.6).xyz * 2. - 1., stony); mapN.xy *= normalScale;');
  }, ':yard-earth');

  const paving = extend(paver, 'yard-paving', 2, (shader) => {
    shader.uniforms.yardCover = cover;
    shader.uniforms.kitFadeRange = { value: new THREE.Vector4(0.06, 0.15, 24, 75) };                // the bands stay readable about 40 m down the drive (photos 5, 6, 11)
    shader.uniforms.kitMean = { value: new THREE.Color('#a07c70') };                                // and go over to the pink-brown of photo 1 far off, not to grey
    place(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vYard; uniform sampler2D yardCover;')
      .replace(APPLY, `${COVER}
    float redness = smoothstep(1.15, 2.1, sampledDiffuseColor.r / max(.001, sampledDiffuseColor.g));
    sampledDiffuseColor.rgb *= mix(vec3(.80, .74, .72), vec3(.87, .62, .57), redness);       // darker, warmer red-brown (photos 3, 4)
    float dusty = smoothstep(.2, .95, cover.a + .9 * rag + .5 * fine);
    sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, vec3(.42, .315, .215) * (1. + .6 * fine), .8 * dusty);
    sampledDiffuseColor.rgb *= 1. - .16 * cover.b;
    sampledDiffuseColor.rgb *= 1. + .34 * (texture2D(kitFields, vec2(.8 * vYard.x - .6 * vYard.y, .6 * vYard.x + .8 * vYard.y) / 17.).b - .5) + .22 * rag;   // worn and stained unevenly
    ${APPLY}`);
  }, ':yard-paving');
  return { earth, paving };
}

/** Concrete for the aprons and, tinted by vertex colour, the limewashed kerbs. */
export async function concreteMaterial(ctx) {
  const { material } = await surface(ctx, { item: 'concreteapron', detail: ctx.quality === 'low' ? 'low' : 'high' });
  return extend(material, 'yard-concrete', 1, null, ':yard-concrete');
}
