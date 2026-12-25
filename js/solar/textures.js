// ============================================================================
//  SOLAR — surface patterns, written as filtered shader functions instead of bitmaps: every line is the exact average of its
//  width over the pixel, so it is sharp at arm's length and settles to its true mean colour in the distance (no mip levels, no moire).
// ============================================================================
import * as THREE from 'three';
import { LIP } from './module.js';

const f = (x) => x.toFixed(6);

const SPAN = /* glsl */`
// Share of a pixel of width w at x covered by the stripe a..b that repeats every p.
float pvSpan(float x, float p, float a, float b, float w) {
  vec2 e = vec2(x - 0.5 * w, x + 0.5 * w) - a, k = floor(e / p), s = k * (b - a) + min(e - k * p, b - a);
  return clamp((s.y - s.x) / w, 0.0, 1.0);
}
// The same for a close repeat: it levels out to its mean before its pitch comes near the pixel grid, where it would show rings.
float pvFine(float x, float p, float a, float b, float w) { return mix(pvSpan(x, p, a, b, w), (b - a) / p, smoothstep(0.24, 0.44, w / p)); }
// Pixel footprint in metres; widened to two pixels in the distance, where thin lines would otherwise show steps.
vec2 pvWidth(vec2 p) { vec2 dx = dFdx(p), dy = dFdy(p), w = sqrt(dx * dx + dy * dy); return max(w * (1.2 + 0.8 * smoothstep(0.03, 0.12, w)), 1e-5); }
float pvHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
`;

/**
 * Glass-glass module of 6 x 22 half-cells. The laminate quad stops under the frame lip near the camera; further away it grows over
 * the frame and, towards a neighbour, half the clamp gap, and the shader draws both as lines.
 */
export function moduleMaterial(mod, gap, near) {
  const cw = 0.182, ch = 0.1046, lane = 0.0018, split = 0.012, wires = 16;    // assumed: G12R half-cells, encapsulant lanes, middle strip, wires per cell
  const px = cw + lane, py = ch + lane, w = mod.width / 2, l = mod.length / 2, half = mod.cellRows / 2;
  const cellX = mod.cellCols / 2 * px - lane / 2, cellY = split / 2 + half * py - lane;     // edges of the cell field
  const material = new THREE.MeshStandardMaterial({ name: 'pv-glass', roughness: 0.15, metalness: 0, shadowSide: THREE.DoubleSide });
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aTint, aVar, aNext;
        varying vec4 vTint;
        varying vec3 vPv, vEye;
        varying vec2 vVar;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        mat4 pvPlace = modelMatrix * instanceMatrix;
        float pvSide = abs(dot(normalize(cameraPosition - pvPlace[3].xyz), normalize(pvPlace[1].xyz)));
        objectNormal = normalize(objectNormal + smoothstep(0.03, 0.16, pvSide) * vec3(aVar.z, 0.0, aVar.w));`)   // mounting tolerance: neighbouring modules mirror slightly different sky, except on a slope seen almost edge-on
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float pvFar = smoothstep(${f(near[0])}, ${f(near[1])}, distance(cameraPosition, pvPlace[3].xyz));
        vec2 pvNext = vec2(position.x < 0.0 ? aNext.x : aNext.y, position.z < 0.0 ? aNext.z : aNext.w);
        transformed.xz += sign(position.xz) * mix(vec2(-0.002), pvNext * ${f(gap / 2)}, pvFar);
        transformed.y += 0.004 * pvFar;
        vTint = aTint; vVar = aVar.xy; vPv = vec3(transformed.xz, pvFar);
        vEye = (isOrthographic ? pvPlace[1].xyz : cameraPosition - (pvPlace * vec4(transformed, 1.0)).xyz) * mat3(pvPlace);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vTint;
        varying vec3 vPv, vEye;
        varying vec2 vVar;
        ${SPAN}`)
      .replace('#include <map_fragment>', `
        vec2 pvP = vPv.xy, pvW = pvWidth(pvP);
        float pvY = abs(pvP.y) - ${f(split / 2)};
        vec2 pvCell = floor(vec2(pvP.x + ${f(lane / 2)}, pvP.y > 0.0 ? pvY : -pvY - 7.0) / vec2(${f(px)}, ${f(py)}));
        float pvClose = 1.0 - smoothstep(0.02, 0.09, max(pvW.x, pvW.y));
        // Cells: blue-black, each wafer a shade of its own, with fine silver wires along the module.
        vec3 pvC = vec3(0.0115, 0.0138, 0.0195) * vVar.y * (1.0 + 0.34 * pvClose * (pvHash(pvCell + vVar.y * 97.0) - 0.5));
        float pvWire = pvFine(pvP.x - (pvCell.x * ${f(px)} + ${f(lane / 2)}), ${f(cw / wires)}, ${f(cw / wires / 2 - 0.0002)}, ${f(cw / wires / 2 + 0.0002)}, pvW.x);
        pvC = mix(pvC, vec3(0.30, 0.32, 0.34), 0.75 * pvWire);
        // White lanes between the cells, the wider strip in the middle with the shadows of three junction boxes, the white border.
        float pvLane = max(pvSpan(pvP.x, ${f(px)}, ${f(-lane / 2)}, ${f(lane / 2)}, pvW.x), pvSpan(pvY, ${f(py)}, ${f(-lane)}, 0.0, pvW.y));
        float pvStrip = pvSpan(pvP.y, ${f(mod.length + gap)}, ${f(-split / 2)}, ${f(split / 2)}, pvW.y);
        float pvBorder = max(pvSpan(pvP.x, ${f(mod.width + gap)}, ${f(cellX)}, ${f(mod.width + gap - cellX)}, pvW.x), pvSpan(pvP.y, ${f(mod.length + gap)}, ${f(cellY)}, ${f(mod.length + gap - cellY)}, pvW.y));
        float pvBox = pvSpan(pvP.x, ${f(mod.width / 3)}, -0.043, 0.043, pvW.x);
        pvC = mix(pvC, vec3(0.40, 0.42, 0.43), max(pvLane, pvBorder));
        pvC = mix(pvC, mix(vec3(0.40, 0.42, 0.43), vec3(0.05), pvBox), pvStrip);
        // Dust film that settles along the low edge of the glass.
        float pvLow = vVar.x > 0.0 ? pvP.x + ${f(w)} : ${f(l)} - pvP.y;
        float pvEdge = vVar.x > 0.0 ? pvP.y : pvP.x;
        float pvDust = pvClose * abs(vVar.x) * (1.0 - smoothstep(0.010, 0.060, pvLow + 0.004 * sin(pvEdge * 17.0 + vVar.y * 90.0) + 0.003 * sin(pvEdge * 43.0)));
        pvC = mix(pvC, vec3(0.17, 0.15, 0.12), 0.22 * pvDust);
        // Frame line and the gap to the next module: the shaded sheet seen from above, the side of the next frame at a flat angle.
        vec2 pvRim = vec2(pvSpan(pvP.x, ${f(mod.width + gap)}, ${f(w - LIP)}, ${f(w + gap + LIP)}, pvW.x), pvSpan(pvP.y, ${f(mod.length + gap)}, ${f(l - LIP)}, ${f(l + gap + LIP)}, pvW.y));
        vec2 pvGap = vec2(pvSpan(pvP.x, ${f(mod.width + gap)}, ${f(w)}, ${f(w + gap)}, pvW.x), pvSpan(pvP.y, ${f(mod.length + gap)}, ${f(l)}, ${f(l + gap)}, pvW.y));
        float pvFrame = max(pvRim.x, pvRim.y);
        // From afar a mill-finish frame shows more sky than sun: a line calms down as it becomes thinner than a pixel.
        vec2 pvMetal = mix(vec2(0.40), vec2(0.11), smoothstep(0.02, 0.09, pvW));
        vec2 pvDeep = mix(vec2(0.02), 0.9 * pvMetal, min(abs(vEye.xz) / max(vEye.y, 1e-3) * ${f(mod.thickness / gap)}, 1.0));
        const vec3 ALLOY = vec3(0.92, 0.96, 1.0);
        diffuseColor.rgb = mix(mix(pvC, ALLOY * pvMetal.x, pvRim.x), ALLOY * pvMetal.y, pvRim.y);
        diffuseColor.rgb = mix(mix(diffuseColor.rgb, ALLOY * pvDeep.x, pvGap.x), ALLOY * pvDeep.y, pvGap.y);
        float pvLines = max(max(pvLane, pvBorder), pvStrip);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(roughness, 0.6, max(pvFrame, 0.7 * pvDust));`)
      .replace('#include <opaque_fragment>', `
        // Soft shoulder on the mirrored light only: sun glare keeps its colour and never burns out a whole slope.
        outgoingLight = totalDiffuse + totalSpecular / (1.0 + max3(totalSpecular) / 1.1);
        #include <opaque_fragment>`)
      .replace('#include <tonemapping_fragment>', `#include <tonemapping_fragment>
        // Survey colours are display colours: applied after exposure. Frame and cell lanes stay readable.
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vTint.rgb * (1.0 - 0.25 * pvLines), vTint.w * (1.0 - 0.75 * pvFrame));`);
  };
  material.customProgramCacheKey = () => 'pv-glass';
  return material;
}

/** Shadow caster of a module, 50 mm below its glass: the field darkens the sheet but never speckles itself. */
export function moduleShadow() {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y -= 0.05;'); };
  return material;
}

/** Contact shade on the roof sheet; it fades out from 40 to 70 m, where it would be thinner than a pixel. */
export function shadeMaterial() {
  const material = new THREE.MeshBasicMaterial({ name: 'pv-shade', color: 0x06080b, vertexColors: true, transparent: true, depthWrite: false });
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.a *= 1.0 - smoothstep(40.0, 70.0, distance(cameraPosition, position));');
  };
  return material;
}

/** Moulded FRP grating: 38 mm mesh, 20 mm deep. Attributes: aDeck = (across, along, half width, kind: 0 plain, 1 yellow edges, -1 side face), aAcross = world direction. */
export function gratingMaterial() {
  const material = new THREE.MeshStandardMaterial({ name: 'pv-walkway-grating', roughness: 0.82, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });   // stays above the ridge cap, whose steel carries an offset of its own (-1, -4)
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aDeck;
        attribute vec3 aAcross;
        varying vec4 vDeck;
        varying vec3 vEye;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 eye = isOrthographic ? vec3(0.0, 1.0, 0.0) : cameraPosition - position;
        vDeck = aDeck; vEye = vec3(dot(eye, aAcross), dot(eye, normal), dot(eye, cross(aAcross, normal)));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vDeck;
        varying vec3 vEye;
        ${SPAN}
        const float MESH = 0.038, BAR = 0.0075, DEEP = 0.020;`)
      .replace('#include <map_fragment>', `
        vec2 dW = pvWidth(vDeck.xy);
        // A line of sight that enters a hole meets the side of the next bar before the roof when the view is oblique.
        vec2 slant = clamp(-vEye.xz / max(vEye.y, 1e-3) * DEEP, vec2(BAR - MESH), vec2(MESH - BAR));
        vec2 lo = min(-slant, 0.0), hi = BAR + max(-slant, 0.0);
        float top = 1.0 - (1.0 - pvFine(vDeck.x, MESH, 0.0, BAR, dW.x)) * (1.0 - pvFine(vDeck.y, MESH, 0.0, BAR, dW.y));
        float solid = 1.0 - (1.0 - pvFine(vDeck.x, MESH, lo.x, hi.x, dW.x)) * (1.0 - pvFine(vDeck.y, MESH, lo.y, hi.y, dW.y));
        float rim = smoothstep(-0.5 * dW.x, 0.5 * dW.x, abs(vDeck.x) - vDeck.z + 0.008);
        float line = step(0.5, vDeck.w) * smoothstep(-0.5 * dW.x, 0.5 * dW.x, abs(vDeck.x) - vDeck.z + 0.055);
        float joint = pvSpan(vDeck.y, 2.4, 0.0, 0.008, dW.y);                              // assumed panel length
        vec3 frp = vec3(0.215, 0.225, 0.22);
        vec3 deck = mix(mix(vec3(0.05), frp * 0.40, solid), frp, max(top, rim));
        deck = mix(mix(deck, vec3(0.55, 0.36, 0.03), line), vec3(0.06), joint);
        diffuseColor.rgb = vDeck.w < -0.5 ? frp * 0.7 : deck;`);
  };
  material.customProgramCacheKey = () => 'pv-grating';
  return material;
}

/** String tags: number plates that face the camera, visible from about 90 m; one mesh, digits from one small glyph strip. */
export function stringTags(tags, aniso) {
  const GLYPHS = 'S0123456789', cell = 46, canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 64;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff'; g.font = '700 58px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  [...GLYPHS].forEach((c, i) => g.fillText(c, (i + 0.5) * cell, 34, cell - 4));
  const map = new THREE.CanvasTexture(canvas); map.anisotropy = aniso;
  const p = [], corner = [], glyph = [], color = [];
  for (const { at, text, colour } of tags) {
    const c = new THREE.Color(colour), digits = [...text].map((d) => GLYPHS.indexOf(d));
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { p.push(...at); corner.push(x, y); glyph.push(...digits); color.push(c.r, c.g, c.b); }
  }
  const geometry = new THREE.BufferGeometry();
  for (const [name, data, n] of [['position', p, 3], ['corner', corner, 2], ['glyph', glyph, 4], ['color', color, 3]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
  const material = new THREE.ShaderMaterial({ name: 'pv-string-tags', transparent: true, depthWrite: false, depthTest: false, vertexColors: true, uniforms: { map: { value: map } },
    vertexShader: /* glsl */`attribute vec2 corner; attribute vec4 glyph; varying vec2 vC; varying vec4 vG; varying vec3 vT; varying float vShow;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vShow = isOrthographic ? 1.0 : 1.0 - smoothstep(60.0, 90.0, -mv.z);
        mv.xy += corner * vec2(1.0, 0.46) * (isOrthographic ? 1.5 : clamp(-mv.z * 0.020, 0.30, 1.5));
        vC = corner; vG = glyph; vT = color; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`uniform sampler2D map; varying vec2 vC; varying vec4 vG; varying vec3 vT; varying float vShow;
      void main() {
        vec2 q = abs(vC) * vec2(1.0, 0.46), k = q - vec2(1.0, 0.46) + 0.2;
        float d = length(max(k, 0.0)) - 0.2, aa = fwidth(d);                                // rounded plate with a coloured rim
        float x = (vC.x + 0.82) / 1.64 * 4.0; int i = int(clamp(floor(x), 0.0, 3.0));
        float n = i == 0 ? vG.x : i == 1 ? vG.y : i == 2 ? vG.z : vG.w;
        float ink = x < 0.0 || x >= 4.0 ? 0.0 : textureGrad(map, vec2((n + fract(x)) * ${f(cell / 512)}, vC.y * 0.62 + 0.5), dFdx(vec2(x * ${f(cell / 512)}, vC.y * 0.62)), dFdy(vec2(x * ${f(cell / 512)}, vC.y * 0.62))).a;
        vec3 c = mix(mix(vec3(0.008, 0.011, 0.016), vec3(1.0), ink), vT, smoothstep(-0.09 - aa, -0.09 + aa, d));
        gl_FragColor = vec4(c, vShow * 0.92 * (1.0 - smoothstep(-aa, aa, d)));
        if (gl_FragColor.a < 0.01) discard;
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'pv-string-tags'; mesh.renderOrder = 10; mesh.frustumCulled = false; mesh.raycast = () => {};
  return mesh;
}
