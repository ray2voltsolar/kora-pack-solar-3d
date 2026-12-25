// Profiled steel sheet of the main shed (roof and wall cladding), drawn from metres in the fragment shader: ribs, side
// and end laps, fixings, dust and rain streaks, each box-filtered over the pixel. It stays sharp at walking distance on
// a phone, does not shimmer from the air and needs no texture.
//   uv    = metres [across the ribs, along them]; on the roof the second value runs up the slope from the sheet edge
//   glaze = roof only: metres from the centre of a translucent sheet [along the ribs, across them], 1 inside it, else 0
const vertexPars = `
varying vec2 vSheet;
#ifdef SHEET_ROOF
attribute vec3 glaze;
varying vec3 vGlaze;
#endif
`;

const fragmentPars = `
varying vec2 vSheet;
#ifdef SHEET_ROOF
varying vec3 vGlaze;
#endif
// Share of a pixel of width w, centred at x, that a line of half width h around 0 covers.
float lineShare(float x, float h, float w) { return max(0., min(x + .5 * w, h) - max(x - .5 * w, -h)) / w; }
float sheetHash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float sheetNoise(vec2 p) {
  vec2 i = floor(p), f = smoothstep(0., 1., p - i);
  return mix(mix(sheetHash(i), sheetHash(i + vec2(1., 0.)), f.x), mix(sheetHash(i + vec2(0., 1.)), sheetHash(i + vec2(1.)), f.x), f.y);
}
// Trapezoidal rib with two shallow stiffening beads in the pan.
float ribHeight(float s) {
  float x = abs(fract(s / RIB_PITCH + .5) - .5) * RIB_PITCH;
  return RIB_RISE * clamp((RIB_FOOT - x) / (RIB_FOOT - RIB_CREST), 0., 1.) + .0016 * max(0., 1. - abs(x - .0855) / .009);
}
// Rain streaks: fine columns that start at a joint and fade over a different length each; d = metres below the joint.
float runoff(float s, float d, float reach, float seed, float w) {
  float column = smoothstep(.42, .9, .6 * sheetNoise(vec2(s / .06, seed)) + .4 * sheetNoise(vec2(s / .27, seed + 5.5)));
  column = mix(column, .3, smoothstep(.025, .11, w));
  return d < 0. ? 0. : column * exp(-d / (reach * (.3 + 1.4 * sheetNoise(vec2(s / .13, seed + 9.5)))));
}
`;

const colour = `
vec2 px = max(fwidth(vSheet), vec2(1e-4));
float ribIndex = floor(vSheet.x / RIB_PITCH + .5), rib = vSheet.x - ribIndex * RIB_PITCH;
float ribsSeen = 1. - smoothstep(.055, .125, px.x);   // gone before two pixels per rib, or they would beat with the pixel grid
#ifdef SHEET_ROOF
float shade = 1. - .2 * ribsSeen * lineShare(abs(rib) - RIB_FOOT, .006, px.x);
#else
float shade = 1. - .32 * ribsSeen * lineShare(abs(rib) - RIB_FOOT, .008, px.x);      // wall ribs read in the video — from photos 7, 8
#endif
// Sheets cover one metre; each came out of the coil, and weathered, in its own tone.
float side = vSheet.x - RIB_FOOT - .002, joint = floor(side + .5), off = side - joint, course = 0.;
#ifdef SHEET_ROOF
course = step(END_LAP_1, vSheet.y) + step(END_LAP_2, vSheet.y);
#endif
float tone = mix(sheetHash(vec2(joint - 1., course)), sheetHash(vec2(joint, course)), clamp(off / px.x + .5, 0., 1.)) - .5;
shade *= 1. + SHEET_TONE * tone * (1. - smoothstep(.3, 1.2, px.x));
shade *= 1. - .55 * lineShare(off, .0016, px.x);
shade *= .97 + .06 * sheetNoise(vSheet / vec2(4.3, 7.1));
// Fixings on the purlin and girt lines: washer, drive head and a faint stain below.
float line = floor((vSheet.y - FIXING_START) / FIXING_STEP + .5), drop = vSheet.y - FIXING_START - line * FIXING_STEP;
float grain = max(px.x, px.y), fixingSeen = (1. - smoothstep(.012, .045, grain)) * step(.25, fract(ribIndex * .5));
float screw = length(vec2(rib - FIXING_OFFSET, drop));
shade *= 1. - fixingSeen * (.34 * clamp((.0115 - screw) / grain + .5, 0., 1.) - .3 * clamp((.0055 - screw) / grain + .5, 0., 1.)
  + .09 * smoothstep(-.16, -.01, drop) * step(drop, 0.) * clamp((.007 - abs(rib - FIXING_OFFSET)) / px.x + .5, 0., 1.));
float dust = .035 * mix(.75, 1. - smoothstep(0., .5, ribHeight(vSheet.x) / RIB_RISE), ribsSeen);
#ifdef SHEET_ROOF
bool glass = vGlaze.z > .5;
float wash = runoff(vSheet.x, RIDGE_CAP - vSheet.y, 2.6, 3.5, px.x);
for (int i = 0; i < 2; i++) {
  float lap = vSheet.y - (i == 0 ? END_LAP_1 : END_LAP_2);
  if (!glass) shade *= 1. - .6 * lineShare(lap, .006, px.y) - .2 * smoothstep(-.05 - px.y, 0., lap) * step(lap, 0.);
  wash += .7 * runoff(vSheet.x, -lap, 1.1, 21.5 + float(i) * 13., px.x);
}
shade *= 1. - .3 * smoothstep(-.09, .0, vSheet.y - RIDGE_CAP);   // under the overhang of the ridge cap
shade *= 1. - .2 * min(wash, 1.2);
dust += .34 * exp(-vSheet.y / .42) + .1 * exp(-vSheet.y / 1.9);
#else
dust += .10 * exp(-(vSheet.y - SHEET_FOOT) / .5);
shade *= 1. - .035 * sheetNoise(vec2(vSheet.x / .09, vSheet.y / 5.)) * (1. - smoothstep(.03, .11, px.x));
#endif
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .37, .30), dust);   // assumed: pale yard dust
#ifdef SHEET_ROOF
if (glass) {
  float ends = GLAZE_HALF_LENGTH - abs(vGlaze.x), sides = GLAZE_HALF_WIDTH - abs(vGlaze.y);
  // The dark hall shows through; purlins, and the steel under the laps, come out paler. A film of dust lies on top.
  float over = max(1. - smoothstep(.09, .13 + px.y, ends), 1. - smoothstep(.04, .06 + px.x, sides));
  float bar = 1. - smoothstep(.022, .055 + px.y, abs(drop));
  float film = sheetNoise(vec2(vSheet.x / .035, vSheet.y / .8)) * .6 + sheetNoise(vSheet / vec2(.21, .5)) * .4;
  diffuseColor.rgb = vColor * (.75 + .5 * film);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .365, .36), .22 * over + .16 * bar * (1. - over));
  shade *= 1. - .45 * max(lineShare(ends, .006, px.y), lineShare(sides, .003, px.x));
}
#endif
diffuseColor.rgb *= shade;
`;

const relief = `
#ifdef SHEET_ROOF
#define RELIEF (glass ? .3 : 1.)   // the plastic sheet passes light through its ribs
#else
#define RELIEF 1.
#endif
{
  // Slope of the rib profile averaged over the pixel, tilted about the direction of the ribs.
  float w = max(1.3 * px.x, .004), slope = RELIEF * ribsSeen * (ribHeight(vSheet.x + .5 * w) - ribHeight(vSheet.x - .5 * w)) / w;
  vec3 across = cross(normal, dFdy(vViewPosition)) * dFdx(vSheet.x) + cross(dFdx(vViewPosition), normal) * dFdy(vSheet.x);
  normal = normalize(normal - slope * across * inversesqrt(max(dot(across, across), 1e-20)));
}
`;

export function sheetMaterial(ctx, { defines, ...props }) {
  const { THREE } = ctx;
  const material = new THREE.MeshStandardMaterial({ roughness: 0.56, metalness: 0, ...props });
  for (const key in defines) material.defines[key] = defines[key] === '' ? '' : Number(defines[key]).toFixed(5);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${vertexPars}`)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvSheet = uv;\n#ifdef SHEET_ROOF\nvGlaze = glaze;\n#endif');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${fragmentPars}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colour}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        #ifdef SHEET_ROOF
        if (glass) roughnessFactor = .34;
        #endif
        roughnessFactor = min(1., roughnessFactor + .5 * dust);`)
      .replace('#include <normal_fragment_maps>', relief);
  };
  return material;
}
