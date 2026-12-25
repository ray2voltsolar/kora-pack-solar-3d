// Geometry writer and the one material of the south extension.
// Points are BUILDING coordinates [u, v, z] in metres; the geometry is uploaded in the building frame (x = u, y = z, z = -v).
// `finish` tells the shader what a face is made of: PLAIN (steel, render, cartons), WALL and ROOF (ribbed sheet), LOUVRE.
export const PLAIN = 0, WALL = 1, LOUVRE = 2, ROOF = 3;

export class Writer {
  constructor(THREE) { this.T = THREE; this.pos = []; this.nrm = []; this.uv = []; this.col = []; this.fin = []; }

  // Convex polygon seen from the side `out` points to. `colour` is linear [r, g, b] or a function of the point;
  // `uv` gives metres [across the ribs, along them]; `wear` 0..1 is the amount of weathering.
  face(points, out, { colour, uv, finish = PLAIN, wear = 0 }) {
    const [a, b, c] = points;
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0;
    const k = (flip ? -1 : 1) / Math.hypot(...n), ring = flip ? points.slice().reverse() : points;
    for (let i = 1; i + 1 < ring.length; i++) {
      for (const p of [ring[0], ring[i], ring[i + 1]]) {
        this.pos.push(p[0], p[2], -p[1]);
        this.nrm.push(n[0] * k, n[2] * k, -n[1] * k);
        this.uv.push(...(uv ? uv(p) : [0, 0]));
        this.col.push(...(typeof colour === 'function' ? colour(p) : colour));
        this.fin.push(finish, wear);
      }
    }
  }

  // Box between two points of the site; its top and bottom follow `lift(v)` when given (parts under the sloping roof).
  // `skip` names the faces to leave out: u, U, v, V, z, Z (lower case = low side).
  box([u0, v0, z0], [u1, v1, z1], opts, skip = '', lift = () => 0) {
    const P = (u, v, z) => [u, v, z + lift(v)];
    const faces = {
      u: [[P(u0, v0, z0), P(u0, v1, z0), P(u0, v1, z1), P(u0, v0, z1)], [-1, 0, 0]],
      U: [[P(u1, v0, z0), P(u1, v1, z0), P(u1, v1, z1), P(u1, v0, z1)], [1, 0, 0]],
      v: [[P(u0, v0, z0), P(u1, v0, z0), P(u1, v0, z1), P(u0, v0, z1)], [0, -1, 0]],
      V: [[P(u0, v1, z0), P(u1, v1, z0), P(u1, v1, z1), P(u0, v1, z1)], [0, 1, 0]],
      z: [[P(u0, v0, z0), P(u1, v0, z0), P(u1, v1, z0), P(u0, v1, z0)], [0, 0, -1]],
      Z: [[P(u0, v0, z1), P(u1, v0, z1), P(u1, v1, z1), P(u0, v1, z1)], [0, 0, 1]],
    };
    for (const key in faces) if (!skip.includes(key)) this.face(...faces[key], opts);
  }

  get tris() { return this.pos.length / 9; }

  geometry() {
    const g = new this.T.BufferGeometry();
    for (const [name, values, size] of [['position', this.pos, 3], ['normal', this.nrm, 3], ['uv', this.uv, 2], ['color', this.col, 3], ['finish', this.fin, 2]]) {
      g.setAttribute(name, new this.T.Float32BufferAttribute(values, size));
    }
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

// Ribs, laps, fixings, louvre blades, dust and rain streaks are drawn from metres and averaged over the pixel, so they stay
// sharp at arm's length, do not shimmer from the air and need no texture.
const fragmentPars = `
varying vec2 vSheet;
varying vec2 vFinish;
float share(float x, float h, float w) { return max(0., min(x + .5 * w, h) - max(x - .5 * w, -h)) / w; }
float hash2(vec2 p) { vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise2(vec2 p) {
  vec2 i = floor(p), f = smoothstep(0., 1., p - i);
  return mix(mix(hash2(i), hash2(i + vec2(1., 0.)), f.x), mix(hash2(i + vec2(0., 1.)), hash2(i + vec2(1.)), f.x), f.y);
}
float ribRise(float s, float pitch) {
  float x = abs(fract(s / pitch + .5) - .5) * pitch;
  return .028 * clamp((.048 - x) / .029, 0., 1.) + .0016 * max(0., 1. - abs(x - .36 * pitch) / .009);
}
`;

const surface = `
vec2 px = max(fwidth(vSheet), vec2(1e-4));
bool isRoof = vFinish.x > 2.5, isLouvre = vFinish.x > 1.5 && !isRoof, isSheet = isRoof || (vFinish.x > .5 && !isLouvre);
float ribPitch = isRoof ? .25 : 1. / 3., wear = vFinish.y, dust = 0., shade = 1.;
float ribsSeen = 1. - smoothstep(.22 * ribPitch, .5 * ribPitch, px.x);
if (isSheet) {
  float ribNo = floor(vSheet.x / ribPitch + .5), rib = vSheet.x - ribNo * ribPitch;
  shade -= (isRoof ? .2 : .42) * ribsSeen * share(abs(rib) - .05, .007, px.x);
  // Sheets cover one metre: a lap line, and a tone of its own for each.
  float side = vSheet.x - .052, joint = floor(side + .5), off = side - joint;
  float course = isRoof ? step(LAP_1, vSheet.y) + step(LAP_2, vSheet.y) : 0.;
  float tone = mix(hash2(vec2(joint - 1., course)), hash2(vec2(joint, course)), clamp(off / px.x + .5, 0., 1.)) - .5;
  shade *= 1. + (.045 + .08 * wear) * tone * (1. - smoothstep(.3, 1.2, px.x));
  shade *= 1. - .45 * share(off, .0016, px.x);
  shade *= .98 + .04 * noise2(vSheet / vec2(4.3, 7.1));
  // Fixings on the purlin and girt lines.
  float line = isRoof ? 1.5 : 1.65, drop = vSheet.y - .22 - line * floor((vSheet.y - .22) / line + .5), grain = max(px.x, px.y);
  float screw = length(vec2(rib - (isRoof ? 0. : .07), drop));
  shade *= 1. - .34 * (1. - smoothstep(.012, .045, grain)) * clamp((.011 - screw) / grain + .5, 0., 1.);
  // Rain streaks: fine columns below the laps of the roof, over the whole height of a weathered wall.
  float column = mix(smoothstep(.4, .9, .6 * noise2(vec2(vSheet.x / .07, 3.5)) + .4 * noise2(vec2(vSheet.x / .3, 9.))), .35, smoothstep(.03, .14, px.x));
  if (isRoof) {
    for (int i = 0; i < 2; i++) {
      float lap = vSheet.y - (i == 0 ? LAP_1 : LAP_2);
      shade *= 1. - .5 * share(lap, .008, px.y) - step(lap, 0.) * (.07 * step(-.2, lap) + .1 * column * exp(lap / 1.2));
    }
    dust = .24 * exp(-vSheet.y / .4) + .05 * exp(-vSheet.y / 2.);
  } else {
    float blotch = noise2(vSheet / vec2(.8, 1.7) + 4.) * .6 + noise2(vSheet / vec2(.17, .9)) * .4;
    shade *= 1. - wear * (.34 * column * noise2(vec2(vSheet.x / .2, vSheet.y / 2.2)) + .34 * (blotch - .4));
    dust = .16 * exp(-max(vSheet.y - 1., 0.) / .45) + .04 * wear;
  }
}
if (isLouvre) {
  // Blades at 0.12 m: the lit face, darker under the blade above, and the open gap below the lip.
  float seen = 1. - smoothstep(.035, .075, px.y), f = fract(vSheet.y / .12);
  float gap = share((fract(f + .5) - .5) * .12, .013, px.y);
  shade = mix(.76, (1. - .22 * smoothstep(.45, 1., f)) * (1. - .7 * gap), seen);
  dust = .1;
}
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .37, .30), dust) * shade;
`;

const relief = `
if (isSheet) {   // slope of the rib profile averaged over the pixel, tilted about the direction of the ribs
  float w = max(1.3 * px.x, .004), slope = ribsSeen * (ribRise(vSheet.x + .5 * w, ribPitch) - ribRise(vSheet.x - .5 * w, ribPitch)) / w;
  vec3 across = cross(normal, dFdy(vViewPosition)) * dFdx(vSheet.x) + cross(dFdx(vViewPosition), normal) * dFdy(vSheet.x);
  normal = normalize(normal - slope * across * inversesqrt(max(dot(across, across), 1e-20)));
}
if (isLouvre) normal = normalize(normal + .3 * (viewMatrix * vec4(0., 1., 0., 0.)).xyz);
`;

/** `laps`: metres up the slope of the two end laps of the roof sheets. */
export function extensionMaterial({ THREE }, laps) {
  const material = new THREE.MeshStandardMaterial({ name: 'south-extension', vertexColors: true, roughness: 0.6, metalness: 0 });
  material.defines.LAP_1 = laps[0].toFixed(3);
  material.defines.LAP_2 = laps[1].toFixed(3);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 finish;\nvarying vec2 vSheet;\nvarying vec2 vFinish;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvSheet = uv;\nvFinish = finish;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${fragmentPars}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${surface}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = min(1., roughnessFactor + .5 * dust + .25 * wear);')
      .replace('#include <normal_fragment_maps>', relief);
  };
  return material;
}

/** Linear [r, g, b] of a CSS colour, optionally scaled. */
export function rgb(THREE, css, gain = 1) {
  const c = new THREE.Color(css);
  return [c.r * gain, c.g * gain, c.b * gain];
}
