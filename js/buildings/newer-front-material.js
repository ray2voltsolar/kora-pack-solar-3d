// Mesh writer and the one material of the front building.
// Every finish is drawn in the fragment shader from metres, box-filtered over the pixel: sharp at walking distance,
// quiet from the air, no textures. `uv` is in metres on the surface, `kind` picks the finish.
export const KIND = { plain: 0, sheet: 1, panel: 2, stone: 3, glass: 4, ceiling: 5 };
export const RIB = { pitch: 0.25, foot: 0.048, crest: 0.02, rise: 0.028 };

// Points are BUILDING coordinates [u, v, z]; the geometry is uploaded in the building frame (x = u, y = z, z = -v).
export class Mesher {
  constructor(THREE) { this.THREE = THREE; this.pos = []; this.nrm = []; this.uv = []; this.kind = []; this.col = []; }

  // Convex polygon wound towards `out`. `tone`, `uv` and `normals` may be given per point; without uv the finish has no pattern.
  face(points, out, { tone, uv, kind = KIND.plain, normals } = {}) {
    const [a, b, c] = points, e = b.map((x, i) => x - a[i]), f = c.map((x, i) => x - a[i]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    const flip = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0, k = (flip ? -1 : 1) / Math.hypot(...n);
    const put = (i) => {
      const p = points[i], m = normals ? normals[i] : n.map((x) => x * k), t = Array.isArray(tone[0]) ? tone[i] : tone;
      this.pos.push(p[0], p[2], -p[1]); this.nrm.push(m[0], m[2], -m[1]);
      this.uv.push(...(uv ? uv[i] : [0, 0])); this.kind.push(kind); this.col.push(...t);
    };
    for (let i = 1; i + 1 < points.length; i++) for (const j of flip ? [0, i + 1, i] : [0, i, i + 1]) put(j);
  }

  // Axis-aligned box; `skip` names the faces to leave out: u, U, v, V, z, Z (lower case = low side).
  box([u0, v0, z0], [u1, v1, z1], tone, skip = '') {
    const q = (key, pts, out) => { if (!skip.includes(key)) this.face(pts, out, { tone }); };
    q('u', [[u0, v0, z0], [u0, v1, z0], [u0, v1, z1], [u0, v0, z1]], [-1, 0, 0]);
    q('U', [[u1, v0, z0], [u1, v1, z0], [u1, v1, z1], [u1, v0, z1]], [1, 0, 0]);
    q('v', [[u0, v0, z0], [u1, v0, z0], [u1, v0, z1], [u0, v0, z1]], [0, -1, 0]);
    q('V', [[u0, v1, z0], [u1, v1, z0], [u1, v1, z1], [u0, v1, z1]], [0, 1, 0]);
    q('z', [[u0, v0, z0], [u1, v0, z0], [u1, v1, z0], [u0, v1, z0]], [0, 0, -1]);
    q('Z', [[u0, v0, z1], [u1, v0, z1], [u1, v1, z1], [u0, v1, z1]], [0, 0, 1]);
  }

  // Vertex-coloured geometry of a kit item, placed by a matrix of the building frame.
  append(geometry, matrix) {
    const g = (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(matrix), count = g.attributes.position.count;
    this.pos.push(...g.attributes.position.array); this.nrm.push(...g.attributes.normal.array);
    for (let i = 0; i < count; i++) {
      this.uv.push(0, 0); this.kind.push(KIND.plain);
      const c = g.attributes.color; this.col.push(...(c ? [c.getX(i), c.getY(i), c.getZ(i)] : [0.7, 0.7, 0.68]));
    }
    g.dispose();
  }

  get tris() { return this.pos.length / 9; }

  geometry() {
    const g = new this.THREE.BufferGeometry();
    for (const [name, values, size] of [['position', this.pos, 3], ['normal', this.nrm, 3], ['uv', this.uv, 2], ['kind', this.kind, 1], ['color', this.col, 3]]) {
      g.setAttribute(name, new this.THREE.Float32BufferAttribute(values, size));
    }
    g.computeBoundingSphere();
    return g;
  }
}

export function toneOf(THREE, css, gain = 1) { const c = new THREE.Color(css); return [c.r * gain, c.g * gain, c.b * gain]; }

const pars = `
varying vec2 vMetres;
varying float vKind;
// Share of a pixel of width w, centred at x, that a line of half width h around 0 covers.
float lineShare(float x, float h, float w) { return max(0., min(x + .5 * w, h) - max(x - .5 * w, -h)) / w; }
float hash(vec2 p) { vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = smoothstep(0., 1., p - i);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y);
}
float offLine(float x, float pitch) { return x - pitch * floor(x / pitch + .5); }
float ribHeight(float x) { return RIB_RISE * clamp((RIB_FOOT - abs(offLine(x, RIB_PITCH))) / (RIB_FOOT - RIB_CREST), 0., 1.); }
`;

const colour = `
vec2 px = max(fwidth(vMetres), vec2(1e-4)), tilt = vec2(0.);   // tilt: slope of the surface along the two uv axes
float grain = max(px.x, px.y), gloss = roughness, shade = 1.;
int kind = int(vKind + .5);
if (kind == 1) {
  // Ribbed sheet: x across the ribs, y along them. Cover width one metre, each sheet in its own tone.
  float seen = 1. - smoothstep(.055, .125, px.x), w = max(1.3 * px.x, .004);
  shade = 1. - .16 * seen * lineShare(abs(offLine(vMetres.x, RIB_PITCH)) - RIB_FOOT, .006, px.x);
  shade *= 1. + .05 * (hash(vec2(floor(vMetres.x + .5), 3.)) - .5) * (1. - smoothstep(.3, 1.2, px.x));
  shade *= 1. - .4 * lineShare(offLine(vMetres.x + .44, 1.), .0016, px.x);
  shade *= .97 + .05 * noise(vMetres / vec2(1.7, 3.1)) - .04 * noise(vec2(vMetres.x / .07, vMetres.y / 2.6)) * (1. - smoothstep(.03, .1, px.x));
  float screw = length(vec2(offLine(vMetres.x, .5), offLine(vMetres.y - .35, 1.45)));
  shade *= 1. - .3 * (1. - smoothstep(.012, .045, grain)) * clamp((.011 - screw) / grain + .5, 0., 1.);
  tilt.x = seen * (ribHeight(vMetres.x + .5 * w) - ribHeight(vMetres.x - .5 * w)) / w;
} else if (kind == 2) {
  // Smooth sandwich panels 1.2 m wide with an open groove between them.
  float groove = offLine(vMetres.x, 1.2);
  shade = 1. - .5 * lineShare(groove, .004, px.x) - .07 * lineShare(groove, .022, px.x);
  shade *= 1. + .035 * (hash(vec2(floor(vMetres.x / 1.2), 7.)) - .5);
  shade *= .97 + .05 * noise(vMetres / vec2(.9, 1.4));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .31, .26), .22 * exp(-vMetres.y / .22));   // assumed: splash and dust at the floor
} else if (kind == 3) {
  // Rounded stones laid as a rough pitching: each a flattened dome of its own size, deep shade between them.
  vec2 q = vMetres / vec2(.23, .155), cell = floor(q), nearest = vec2(0.), id = vec2(0.);
  float d1 = 9., d2 = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = cell + vec2(float(i), float(j)), r = c + .2 + .6 * vec2(hash(c), hash(c + 19.7)) - q;
    float d = length(r) / (.8 + .4 * hash(c + 63.));
    if (d < d1) { d2 = d1; d1 = d; nearest = r; id = c; } else if (d < d2) d2 = d;
  }
  float seen = 1. - smoothstep(.09, .24, grain), body = smoothstep(.0, .2, d2 - d1) * (1. - smoothstep(.5, .78, d1));
  float tone = hash(id + 5.3), warm = hash(id + 41.);
  vec3 stone = mix(vec3(.6), vec3(1.5), tone * tone) * mix(vec3(1.1, .97, .86), vec3(.94, 1.02, 1.12), warm);
  stone *= .84 + .32 * noise(vMetres / .03 + id * 7.);
  diffuseColor.rgb *= mix(vec3(.6), mix(vec3(.16, .15, .14), stone, body), seen);
  tilt = seen * normalize(nearest + 1e-4) * 1.5 * smoothstep(.08, .7, d1);
} else if (kind == 4) {
  // Dark sliding panes: sky at the top, a pale curtain behind part of them.
  shade = .7 + .5 * smoothstep(.2, 1.7, vMetres.y) * noise(vec2(vMetres.x / .05, 2.));
  gloss = .16;
} else if (kind == 5) {
  // Flat ceiling boards with faint joints and water marks.
  shade = 1. - .22 * lineShare(offLine(vMetres.x, 1.2), .003, px.x) - .16 * lineShare(offLine(vMetres.y - .8, 1.2), .003, px.y);
  shade *= .93 + .1 * noise(vMetres / vec2(1.1, .6)) - .05 * smoothstep(.62, .8, noise(vMetres / .31));
} else {
  shade = .985 + .03 * noise(vMetres / .6);
}
diffuseColor.rgb *= shade;
`;

const relief = `
{
  vec3 a = cross(normal, dFdy(vViewPosition)), b = cross(dFdx(vViewPosition), normal);
  vec3 s = a * dFdx(vMetres.x) + b * dFdy(vMetres.x), t = a * dFdx(vMetres.y) + b * dFdy(vMetres.y);
  normal = normalize(normal - tilt.x * s * inversesqrt(max(dot(s, s), 1e-20)) - tilt.y * t * inversesqrt(max(dot(t, t), 1e-20)));
}
`;

export function frontMaterial({ THREE }) {
  const material = new THREE.MeshStandardMaterial({ name: 'front-building', vertexColors: true, roughness: 0.68 });
  for (const [key, value] of [['RIB_PITCH', RIB.pitch], ['RIB_FOOT', RIB.foot], ['RIB_CREST', RIB.crest], ['RIB_RISE', RIB.rise]]) material.defines[key] = value.toFixed(4);
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind;\nvarying vec2 vMetres;\nvarying float vKind;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMetres = uv; vKind = kind;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${pars}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${colour}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gloss;')
      .replace('#include <normal_fragment_maps>', relief);
  };
  material.customProgramCacheKey = () => 'front-building';
  return material;
}
