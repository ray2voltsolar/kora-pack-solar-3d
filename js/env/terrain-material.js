// ============================================================================
//  Materials of the land outside the wall. Both work in PLAN metres, so they need no texture coordinates, and both
//  compile to ONE shader program (uniform `isRoad`).
//    groundMaterial   the satellite image read as a map (field, scrub, bare soil, track) and painted in the dry, quiet
//                     colours of the stills; near the camera, the wall and the roads it goes over to earth, dry grass
//                     and loose stones; a few hundred loose stones of the mesh itself (zone.w < 0)
//    roadMaterial     coarse dark asphalt with a broken edge, gravelly shoulders and the earth track
// ============================================================================
import { completeMips, rng, valueNoise } from './util.js';

/** Tiling noise. R: grain, G: tufts, B: patches, A: broad drift. */
export function noiseTexture({ THREE, maxAnisotropy }) {
  const size = 256, random = rng(4187), data = new Uint8Array(size * size * 4);
  for (let y = 0, k = 0; y < size; y++) for (let x = 0; x < size; x++, k += 4) {
    const u = x / size, v = y / size, n = (f, s) => valueNoise(u * f, v * f, s, f);
    data[k] = 255 * (.55 * random() + .45 * n(96, 5));
    data[k + 1] = 255 * (.55 * n(34, 11) + .45 * n(71, 13));
    data[k + 2] = 255 * (.5 * n(9, 23) + .3 * n(21, 29) + .2 * n(47, 31));
    data[k + 3] = 255 * (.62 * n(4, 41) + .38 * n(9, 43));
  }
  const t = new THREE.DataTexture(data, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = Math.min(8, maxAnisotropy || 1);
  return completeMips(t);
}

const PARS = /* glsl */`
  varying vec2 plan;
  varying vec4 vZone;   // land: distance to road, track, wall, bareness (w < 0: a loose stone). road: offset, half width, kind, strength
  uniform float isRoad, hasTiles, hasNear, hasFar, showImage;
  uniform sampler2D noiseTile, soilTile, grassTile, asphaltTile, soilNormal, nearImage, farImage;
  uniform vec4 nearExtent, farExtent;
  // Dry season colours of stills 1, 2, 3 and 7 (linear albedo).
  const vec3 SOIL = vec3(.195, .116, .058), REDSOIL = vec3(.205, .100, .047), DRY = vec3(.160, .126, .052), OLIVE = vec3(.078, .094, .030);
  const vec3 SCRUB = vec3(.026, .040, .014), BEATEN = vec3(.345, .210, .112), EARTH = vec3(.265, .146, .066), DUST = vec3(.290, .200, .118);
  const vec3 STRAW = vec3(.180, .138, .058), GREEN = vec3(.082, .088, .030), STONE = vec3(.262, .202, .142);
  // Mean colours of the kit tiles (linear), so that a tile can modulate another colour without shifting it.
  const vec3 SOIL_MEAN = vec3(.305, .191, .114), GRASS_MEAN = vec3(.209, .195, .080), ASPHALT_MEAN = vec3(.202, .184, .159);
  const mat2 TURN = mat2(.799, .602, -.602, .799);
  float seen(float metres) { return 1. - smoothstep(metres * .45, metres * 1.1, length(vViewPosition)); }
  float luma(vec3 c) { return dot(c, vec3(.30, .59, .11)); }
  float inside(vec2 uv, vec2 metres) { vec2 d = min(uv, 1. - uv) * metres; return min(d.x, d.y); }
  // Plantation blocks west of the road, read off the satellite image: centre and half sizes, PLAN metres, +-5 m.
  float block(vec2 p, vec2 centre, vec2 half_, float ragged) {
    vec2 d = abs(p - centre) - half_;
    return 1. - smoothstep(-3., 3., max(d.x, d.y) + ragged);
  }
  vec3 hash3(vec2 cell) {
    vec3 p = fract(cell.xyx * vec3(.1031, .1030, .0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.xxy + p.yzz) * p.zyx);
  }
  // Loose stones, one in a \`share\` of the cells of \`size\` metres: crisp until they are smaller than a pixel (\`pixel\`, m).
  // x: cover, y: tone 0..1, z: shadow beside the stone, w: lit side.
  vec4 pebbles(vec2 p, float size, float share, float pixel) {
    float soft = max(pixel / size, .03);
    if (soft > .75) return vec4(0.);
    vec2 q = p / size, cell = floor(q);
    vec3 h = hash3(cell), g = hash3(cell + 71.7);
    if (g.x > share) return vec4(0.);
    float a = g.y * 6.283, r = .12 + .17 * g.z * g.z + .04 * g.z, strong = 1. - smoothstep(.35, .75, soft);
    vec2 d = fract(q) - (.34 + .32 * h.xy), e = mat2(cos(a), sin(a), -sin(a), cos(a)) * d;
    e.y *= 1.45;
    float rough = mix(length(e), max(abs(e.x), abs(e.y)) * .9 + abs(e.x + e.y) * .12, .7);
    float cover = 1. - smoothstep(r - soft, r + soft, rough);
    float shade = (1. - smoothstep(r - soft, r + soft * 1.6, length((d - vec2(.35, -.6) * r) * vec2(1., 1.2)))) * (1. - cover);
    return vec4(cover * strong, h.z, shade * strong, clamp(.5 + dot(d, vec2(-.5, .85)) / r * .6, 0., 1.));
  }
  vec3 strew(vec3 base, vec4 s, vec3 stone, float amount) {
    base *= 1. - .42 * s.z * amount;
    return mix(base, stone * (.55 + .9 * s.y) * (.72 + .56 * s.w), s.x * amount);
  }
`;

const LAND = /* glsl */`
  vec4 region = texture2D(noiseTile, TURN * plan / 470.), broad = texture2D(noiseTile, plan / 83.), mid = texture2D(noiseTile, TURN * plan / 27.), fine = texture2D(noiseTile, plan / 6.3);
  float drift = broad.b * .6 + mid.b * .4, eye = length(vViewPosition);
  float tuft = (mid.g - .5) * 1.1 + (mid.b - .5) * .7 + (broad.b - .5) * .5 + (fine.b - .5) * .7;
  float dryness = smoothstep(.36, .64, region.b * .5 + region.a * .25 + broad.a * .25);
  if (vZone.w < -.5) {
    // A loose stone of the mesh.
    diffuseColor.rgb = mix(EARTH * 1.05, STONE, smoothstep(.15, .75, vZone.x)) * (.62 + .75 * vZone.y) * (.78 + .44 * texture2D(noiseTile, plan / .9).r);
  } else {
    vec3 land = mix(SOIL, DRY, smoothstep(.36, .60, drift));
    float green = .3;
    if (showImage > .5) {
      vec2 farUV = (plan - farExtent.xy) / farExtent.zw, nearUV = (plan - nearExtent.xy) / nearExtent.zw;
      vec3 far = mix(vec3(.066, .082, .046) * (.8 + .4 * broad.a), textureLod(farImage, clamp(farUV, .03, .97), 6.).rgb, .5 * hasFar);
      float useFar = hasFar * smoothstep(0., 170., inside(farUV, farExtent.zw)), useNear = hasNear * smoothstep(0., 45., inside(nearUV, nearExtent.zw));
      vec3 image = mix(mix(far, texture2D(farImage, farUV).rgb, useFar), texture2D(nearImage, nearUV).rgb, useNear);
      vec3 soft = mix(mix(far, texture2D(farImage, farUV, 1.3).rgb, useFar), texture2D(nearImage, nearUV, 1.5).rgb, useNear);
      vec3 wide = mix(mix(far, texture2D(farImage, farUV, 3.2).rgb, useFar), texture2D(nearImage, nearUV, 4.).rgb, useNear);
      // The image is from the green season, the stills from the dry one: it only says WHAT is where. Its own colours
      // are not used, so that no blotch of it comes through as a patch of bright red or black.
      float light = luma(soft), tint = (soft.g - soft.r) / (soft.g + soft.r + .004);
      green = smoothstep(-.11, .13, tint);
      float crop = smoothstep(.02, .20, tint) * (1. - dryness);
      vec3 bare = mix(SOIL, REDSOIL, smoothstep(.12, .30, -tint) * .8);
      vec3 grass = mix(DRY, OLIVE, clamp(.12 + .9 * crop + .5 * (broad.b - .5), 0., 1.));
      land = mix(bare, grass, green);
      float dense = smoothstep(-.04, .12, tint) * (1. - smoothstep(.060, .125, light));
      land = mix(land, SCRUB * 1.25, dense * .88);
      float beaten = smoothstep(.17, .34, light) * (1. - .6 * green);
      land = mix(land, BEATEN, beaten);
      // Field edges, paths and rows of trees of the image, gently.
      land *= clamp(1. + (luma(image) / (luma(wide) + .006) - 1.) * .80, .62, 1.45);
      // Scrub and trees massed in loose stands with soft edges.
      float stand = broad.b * .38 + mid.b * .27 + region.b * .35 + (mid.g - .5) * .10;
      float scrub = smoothstep(.47, .60, stand + .07 * green - .02 - .04 * dryness) * (1. - beaten);
      // The crowns of a stand have a lit side and throw a shadow (the noise beside itself).
      float high = smoothstep(.34, .70, mid.b * .62 + mid.g * .38), beside = smoothstep(.34, .70, dot(texture2D(noiseTile, TURN * plan / 27. + vec2(.075, -.06)).bg, vec2(.62, .38)));
      float mass = max(scrub, dense * smoothstep(.42, .56, broad.b * .5 + region.b * .5));
      vec3 foliage = SCRUB * mix(.85, 2.1, high) * (1. + .9 * clamp(high - beside, -.55, .7));
      land = mix(land, foliage, .88 * mass);
      land *= 1. - .34 * clamp(beside - high, 0., 1.) * smoothstep(.40, .55, stand) * (1. - beaten);
      // Still 1: young plantations in rows, a lighter olive than the land around them.
      float wobble = (mid.b - .5) * 9. + (broad.b - .5) * 7.;
      float planted = max(max(block(plan, vec2(-212., 110.), vec2(82., 52.), wobble), block(plan, vec2(-93., 64.), vec2(30., 50.), wobble)),
        max(block(plan, vec2(-210., -130.), vec2(84., 78.), wobble), block(plan, vec2(215., -60.), vec2(55., 70.), wobble)));
      if (planted > .004) {
        // Young trees of different sizes, loosely in rows, with gaps and their shadows; soft where a pixel spans more.
        vec2 row = vec2(dot(plan, vec2(.90, .436)), dot(plan, vec2(-.436, .90))) / vec2(5.6, 6.6) + (vec2(fine.a, mid.a) - .5) * .9;
        vec3 h = hash3(floor(row));
        vec2 at = fract(row) - .5 - (h.xy - .5) * .34;
        float soft = clamp(pixel / 5.6, .09, .45), r = .18 + .24 * h.z, there = step(.20, h.x + (broad.b - .5) * .7);
        float crown = (1. - smoothstep(r - soft, r + soft, length(at) + (mid.g - .5) * .30 + (fine.b - .5) * .34)) * there;
        float shade = (1. - smoothstep(r - soft, r + soft * 1.5, length(at - vec2(.20, -.17)))) * there * (1. - crown);
        float lit = clamp(.5 + dot(at, vec2(-.7, .7)) / r * .55, 0., 1.), flat_ = smoothstep(2.2, 5.5, pixel);
        vec3 floor_ = mix(SOIL * .72, DRY * .66, broad.a);
        vec3 grove = mix(floor_ * (1. - .45 * shade), vec3(.074, .098, .024) * (.62 + .76 * lit) * (.7 + .6 * h.y) * (.7 + .6 * fine.g), crown * .92);
        grove = mix(grove, mix(floor_, vec3(.070, .092, .022), .45), flat_) * (.84 + .32 * broad.b);
        land = mix(land, grove, planted * .92);
      }
      // Fine tufts only near enough to be read as grass; from the air they would be speckle.
      // Still 1 is deep olive: away from the eye the fields are taken down (near by they are sunlit earth and straw).
      land *= mix(vec3(.90, .91, .86), vec3(.62, .67, .58), smoothstep(30., 150., eye));
      land *= 1. + tuft * mix(.55, .20, smoothstep(45., 230., eye));
      // Around the plot the earth has been turned over: bare patches between the grass.
      float turned = (1. - smoothstep(12., 70., vZone.z)) * smoothstep(.46, .62, drift + (fine.b - .5) * .12);
      land = mix(land, mix(SOIL * .95, DUST * .72, broad.a) * (1. + tuft * .25), turned * .7);
      green *= 1. - turned;
    }
    // Trodden and dumped earth beside the road, on the track and at the foot of the wall.
    float ragged = (mid.b - .5) * 6. + (fine.b - .5) * 2.;
    float verge = 1. - smoothstep(6.2, 10.4, vZone.x + ragged * .9);
    float track = 1. - smoothstep(4.8, 7.6, vZone.y + ragged * .7);
    float foot = 1. - smoothstep(3., 6.5, vZone.z + ragged * .6);
    // Stills 1 and 7: the ground north and east of the wall is scraped bare.
    float scraped = smoothstep(.55, .88, vZone.w) * (1. - smoothstep(22., 48., vZone.z + ragged * 2.4));
    float edge = max(max(verge, track), max(foot, scraped * .9));
    float bare = clamp(vZone.w + (mid.b - .5) * 2.0 + (fine.g - .5) * .5, 0., 1.);
    bare = mix(smoothstep(.20, .80, bare), 1., track);
    vec3 grass = mix(STRAW, GREEN, smoothstep(.46, .74, mid.a * .5 + fine.b * .3 + fine.g * .2) * .6);
    vec3 earth = mix(EARTH, DUST, clamp(.15 + track * .55 + (broad.b - .50) * 1.2, 0., 1.));
    // From the air the earth beside the road is one warm band (still 1).
    float band = max(verge, track) * smoothstep(45., 170., eye);
    vec3 side = mix(grass, earth, max(bare, band * .8)) * (.84 + .32 * fine.b) * (1. + .14 * band);
    land = mix(land, side, edge * mix(.90, 1., showImage));
    float exposed = mix(smoothstep(.25, .75, 1. - green + (mid.b - .5)), bare, edge);
    // Close to the camera the image is too soft: earth, dry grass and loose stones take its place and keep its tone.
    float close = hasTiles * seen(85.);
    if (close > .004) {
      vec2 q = TURN * plan;
      vec3 soil = texture2D(soilTile, plan / 2.6).rgb, blades = texture2D(grassTile, plan / 1.5).rgb;
      #if FINE
        float other = smoothstep(.40, .60, mid.b);
        soil = mix(soil, texture2D(soilTile, q / 3.7).rgb, other); blades = mix(blades, texture2D(grassTile, q / 2.1).rgb, other);
      #endif
      // From photos 3 and 7: broken tufts of dry grass on orange-brown earth, thinner where the earth is bare.
      vec4 clods = texture2D(noiseTile, q / 1.37);
      float tufts = fine.g * .50 + texture2D(noiseTile, q / 2.9).b * .34 + clods.g * .16;
      exposed = mix(exposed, 1. - smoothstep(.40 + .16 * exposed, .50 + .20 * exposed, tufts), .8);
      vec3 sward = mix(grass * .55, grass * 1.28, clamp(blades.g * 3.4 - .15, 0., 1.));
      vec3 typical = mix(sward, earth * (.82 + .36 * fine.b), exposed);
      float tone = clamp(luma(land) / .15, .66, 1.22);
      land = mix(land, typical * mix(tone, 1., edge), close * .85);
      land *= mix(vec3(1.), pow(mix(blades / GRASS_MEAN, soil / SOIL_MEAN, exposed), vec3(1.25)), close);
      // Still 7: darker damp earth in patches of a metre or two, and low clumps of dry grass standing on it.
      vec4 patch_ = texture2D(noiseTile, q / 9.7);
      land *= mix(vec3(1.), mix(vec3(.74, .68, .64), vec3(1.14, 1.12, 1.08), smoothstep(.36, .66, patch_.b * .65 + patch_.g * .35)), close * exposed);
      vec4 clump = pebbles(plan + 9.1, .85, .18 + .36 * smoothstep(.42, .66, patch_.a), pixel);
      float leaf = clamp((texture2D(noiseTile, plan / 1.9).r - .30) * 2.4, 0., 1.);
      land *= 1. - .45 * clump.z * close;
      land = mix(land, mix(STRAW * .62, GREEN * .95, clump.y) * (.30 + 4.0 * blades.g), clump.x * leaf * close);
      // Pale dry crumbs and dark hollows.
      land *= 1. + close * ((mid.g - .5) * .35 + (fine.g - .5) * .30 + (clods.b - .5) * .45 + (clods.r - .5) * .35 * seen(22.));
      float gravel = close * (.25 + .75 * exposed), heap = smoothstep(.45, .70, fine.b * .5 + mid.b * .5);
      land = strew(land, pebbles(q, .19, .10 + .30 * heap, pixel), mix(STONE, earth, .35), gravel);
      land = strew(land, pebbles(plan + 3.7, .065, .24 + .40 * heap, pixel), mix(STONE, earth, .50), gravel);
      #if FINE
        land = strew(land, pebbles(q * 1.13 + 11.3, .030, .55, pixel), mix(STONE, earth, .55), gravel * .8);
      #endif
    }
    land *= mix(vec3(1.), vec3(1.14, .88, .70), scraped);      // still 7: the scraped earth is a pinkish orange
    diffuseColor.rgb = land;
    stony = close * exposed;
  }
`;

const ROAD = /* glsl */`
  vec4 mid = texture2D(noiseTile, TURN * plan / 21.), fine = texture2D(noiseTile, plan / 4.7);
  vec4 wide = texture2D(noiseTile, plan / 71.), grit = texture2D(noiseTile, TURN * plan / 1.9);
  float off = abs(vZone.x), halfW = vZone.y, close = hasTiles * seen(90.);
  float ragged = (mid.b - .5) * 1.5 + (fine.b - .5) * .9;
  float wheel = exp(-pow((off - .85) * 2.1, 2.));   // assumed 1.7 m between the wheel paths
  vec3 tint; float cover;
  vec3 soil = mix(vec3(1.), pow(texture2D(soilTile, plan / 2.6).rgb / SOIL_MEAN, vec3(1.2)), close * .9);
  vec2 q = TURN * plan;
  if (vZone.z < .5) {
    // From photo 3: old, coarse, dark asphalt, its edge broken away, earth and loose stones running onto it.
    float age = clamp(.48 + (mid.b - .5) * 1.1 + (wide.b - .5) * .9 + (fine.b - .5) * .5, 0., 1.);
    tint = mix(vec3(.088, .061, .038), vec3(.178, .124, .076), age) * (1. - .12 * wheel);
    tint *= mix(vec3(1.), pow(texture2D(asphaltTile, plan / 1.9).rgb / ASPHALT_MEAN, vec3(1.7)), close * .95);
    tint *= 1. + ((grit.r - .5) * .55 + (grit.g - .5) * .30) * seen(45.) + (fine.g - .5) * .22;
    tint = strew(tint, pebbles(plan, .045, .42, pixel), vec3(.200, .145, .095), .85 * close);   // open aggregate
    float spill = smoothstep(.76, 1.02, off / halfW + ragged * .26 + (wide.b - .5) * .6 + (grit.b - .5) * .34);
    tint = mix(tint, mix(EARTH, DUST, .55) * soil, spill * .62);
    float tongue = smoothstep(.62, .80, mid.g * .45 + wide.b * .55) * smoothstep(.20, .85, off / halfW);
    tint = mix(tint, DUST * soil, tongue * .35);
    // From the air (still 1) the road reads as a warm, dusty band.
    tint = mix(tint, mix(EARTH, BEATEN, .7), .62 * smoothstep(45., 170., length(vViewPosition)));
    tint = strew(tint, pebbles(q + 1.9, .15, .06 + .34 * spill, pixel), STONE, close);
    // The edge: bitten out at two scales, with loose lumps left outside it.
    float brim = halfW + .02 + clamp((mid.b - .5) * 1.1 + (fine.b - .5) * .9 + (grit.b - .5) * .75 + (grit.g - .5) * .22, -.75, .22);
    float blur = max(pixel * .8, .012);
    // The broken lip stands a little proud of the earth: a dark rim on the asphalt side.
    tint *= 1. - .34 * smoothstep(brim - .16, brim - .02, off) * close;
    cover = 1. - smoothstep(brim - blur, brim + blur, off);
    float lumps = pebbles(plan + 5.3, .13, .65, pixel).x * (1. - smoothstep(brim, brim + .34, off));
    cover = max(cover, lumps);
  } else {
    if (vZone.z < 1.5) {
      // Gravelly earth shoulder.
      tint = mix(EARTH, DUST, clamp(.30 + ragged * .55 + (wide.b - .5) * 1.0 - .25 * (off - halfW) / 3.6, 0., 1.)) * soil * vec3(1.04, .93, .82);
      cover = smoothstep(0., 1.8, halfW + 2.7 - off + ragged * 1.5 + (wide.b - .5) * 2.4) * .93;
    } else {
      // The track: compacted earth, 12 m wide, two lanes with two worn lines each.
      float rut = exp(-pow((abs(off - 2.6) - .85) * 2.2, 2.));   // assumed
      tint = mix(EARTH, BEATEN, clamp(.45 + ragged * .5 + (wide.b - .5) * .8 + .24 * rut, 0., 1.)) * soil * (.94 + .12 * rut);
      cover = smoothstep(0., 1.8, halfW + .4 - off + ragged * 1.5 + (wide.b - .5) * 2.) * .92;
    }
    tint *= 1. + ((grit.r - .5) * .50 + (grit.b - .5) * .40) * seen(45.) + (fine.g - .5) * .18;
    float loose = (1. - smoothstep(halfW + .1, halfW + 1.5, off)) * step(vZone.z, 1.5);
    tint = strew(tint, pebbles(q, .17, .10 + .40 * loose, pixel), STONE, close);
    tint = strew(tint, pebbles(plan + 3.7, .060, .28 + .40 * loose, pixel), mix(STONE, EARTH, .4), close);
    #if FINE
      tint = strew(tint, pebbles(q * 1.13 + 11.3, .030, .55, pixel), mix(STONE, EARTH, .5), close * .8);
    #endif
  }
  diffuseColor = vec4(tint * (.90 + .20 * fine.g), cover * clamp(vZone.w, 0., 1.));
`;

function material(ctx, uniforms, isRoad, options) {
  const { THREE, quality } = ctx;
  const m = new THREE.MeshStandardMaterial({ envMapIntensity: .35, transparent: true, ...options });
  m.defines = { ...m.defines, FINE: quality === 'low' ? 0 : 1 };
  const own = { ...uniforms, isRoad: { value: isRoad } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, own);
    shader.vertexShader = 'attribute vec4 zone; varying vec4 vZone; varying vec2 plan;\n'
      + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n plan = vec2(position.x, -position.z); vZone = zone;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <map_fragment>', `
        float pixel = length(fwidth(plan)) * .6, stony = 0.;
        if (isRoad < .5) { ${LAND} } else { ${ROAD} }
      `).replace('#include <normal_fragment_maps>', `
        #if FINE
          if (stony > .004) {
            vec2 bump = (texture2D(soilNormal, plan / 2.6).xy * 2. - 1.) * (.35 * hasTiles + .65 * stony);
            normal = normalize(normal + (viewMatrix * vec4(bump.x, 0., -bump.y, 0.)).xyz);
          }
        #endif
      `).replace('#include <opaque_fragment>', `
        // From photos 1 and 2: the land loses its contrast and turns blue-grey towards the horizon. It hangs on the distance
        // from the plot, so that the picture baked by core/renderer.js for moving views carries the same haze.
        float away = length(plan);
        outgoingLight = mix(outgoingLight, vec3(luma(outgoingLight)) * vec3(.94, 1.01, 1.05), .28 * smoothstep(120., 700., away));
        #ifdef USE_FOG
          // Dim blue-grey seen from the air; pale at eye level and at the far rim, where the land meets the sky.
          float pale = max(1. - smoothstep(7., 45., cameraPosition.y), smoothstep(600., 1900., away));
          vec3 hazeColour = mix(fogColor * vec3(.078, .122, .178), fogColor * vec3(.34, .42, .52), pale);
          outgoingLight = mix(outgoingLight, hazeColour, .90 * (1. - exp(-pow(max(0., away - 70.) / 340., 1.25))));
        #endif
        if (isRoad < .5) diffuseColor.a = 1. - smoothstep(800., 2500., away);
        #include <opaque_fragment>
      `).replace('#include <fog_fragment>', `
        #ifdef USE_FOG
          // The scene's near-white haze, much thinner on the ground: at full strength it bleaches the fields.
          float thin = vFogDepth * fogDensity * .55, haze_ = 1. - exp(-thin * thin);
          if (fogDensity > 0.) gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, haze_);
          else {
            // Baked for moving views (core/renderer.js adds the full haze over it): take the difference off beforehand.
            float far_ = (length(plan) + 170.) * .00067, full = 1. - exp(-far_ * far_), mine = 1. - exp(-far_ * far_ * .30);
            gl_FragColor.rgb = max(vec3(0.), mix(gl_FragColor.rgb, fogColor, mine) - full * fogColor) / (1. - full + .001);
          }
        #endif
      `);
  };
  m.customProgramCacheKey = () => 'land-and-roads';
  return m;
}

export const groundMaterial = (ctx, uniforms) => material(ctx, uniforms, 0,
  { name: 'land outside the wall', roughness: 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 });
export const roadMaterial = (ctx, uniforms) => material(ctx, uniforms, 1,
  { name: 'roads outside the wall', roughness: .96, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
