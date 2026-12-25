// The reception behind its glass front, drawn on the pane itself: the wall behind is solid, so the fragment shader follows the
// line of sight into a room (floor, walls, desk, stair) and mixes in what the glass mirrors (low wall, posts, sky, soffit).
// One quad, one draw call, correct parallax from every eye position.

const f = (x) => (Number.isInteger(x) ? `${x}.` : String(+x.toFixed(4)));

/**
 * `room`: { u0, u1, v, ceiling, depth } behind the pane, `opening`: { u0, u1, top, reveal } clear size of the frame and its depth, `stair`: { u0, u1, start, slope, rise }, `mirror`: { wallV, wallTop,
 * wallU0, wallU1, postU, postPitch, soffitZ, slope }, `sign`: { u, z, w, h, text }. BUILDING metres.
 */
export function receptionGlass(ctx, { room: r, opening: o, stair: s, mirror: m, sign }) {
  const { THREE } = ctx;
  const lin = (css, gain = 1) => { const c = new THREE.Color(css); return `vec3(${[c.r, c.g, c.b].map((x) => f(x * gain)).join(',')})`; };
  const samples = ctx.quality === 'low' ? [[-0.25, -0.25], [0.25, 0.25]] : [[-0.375, -0.125], [0.125, -0.375], [0.375, 0.125], [-0.125, 0.375]];
  const far = m.wallV - r.v;
  const material = new THREE.MeshStandardMaterial({ name: 'reception-glass', roughness: 1, metalness: 0 });
  const plate = signTexture(ctx, sign);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.signMap = { value: plate };
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPane, vEye;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPane = position; vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vPane, vEye;
      uniform sampler2D signMap;
      float inside(float x, float a, float b) { return step(a, x) * step(x, b); }
      // p: point on the pane (u, height, 0); d: direction, d.z > 0 into the room.
      vec3 room(vec3 p, vec3 d) {
        float side = d.x < 0. ? (${f(r.u0)} - p.x) / min(d.x, -1e-4) : (${f(r.u1)} - p.x) / max(d.x, 1e-4);
        float level = d.y < 0. ? p.y / max(-d.y, 1e-4) : (${f(r.ceiling)} - p.y) / max(d.y, 1e-4);
        float back = ${f(r.depth)} / d.z, t = min(side, min(level, back));
        vec3 q = p + d * t, c;
        if (t == level) c = d.y < 0.
          ? ${lin('#77766a')} * (1. - .25 * max(step(.985, fract(q.x / .6)), step(.985, fract(q.z / .6))))
          : ${lin('#b8b49c')};
        else c = t == back ? mix(${lin('#cfc7ab')}, ${lin('#4d3b30')}, inside(q.x, 32.1, 33.1) * step(q.y, 2.1)) : ${lin('#cdc6ae')};
        // Reception desk: a grey front with a pale top band.
        float desk = (3.1 - p.z) / d.z; vec3 k = p + d * desk;
        if (desk < t && k.x > 31.7 && k.x < 34. && k.y < 1.08) { t = desk; q = k; c = mix(${lin('#4c5054')}, ${lin('#dcdad2')}, inside(k.y, .72, .9)); }
        // Side walls of the stair, each with a steel handrail above the line of the steps.
        for (int i = 0; i < 2; i++) {
          float u = i == 0 ? ${f(s.u1)} : ${f(s.u0)}, h = (u - p.x) / d.x;
          vec3 w = p + d * h;
          float line = (w.z - ${f(s.start)}) * ${f(s.slope)};
          if (h > 0. && h < t && line > -.2 && line < ${f(s.rise)}) {
            float rail = max(inside(w.y - line, .93, .985), inside(w.y - line, 0., .95) * step(.965, fract(w.z / .9)));
            bool solid = i == 0 ? w.y < line + .12 : w.y < 2.5;             // low string wall; full wall on the far side
            if (solid || rail > .5) { t = h; q = w; c = rail > .5 ? ${lin('#776f62')} : i == 0 ? ${lin('#d9d4c4')} : ${lin('#a48b62')}; }
          }
        }
        // The flight: dark granite steps with a pale shadow gap.
        float rise = (p.y + ${f(s.slope)} * (${f(s.start)} - p.z)) / (${f(s.slope)} * d.z - d.y);
        vec3 a = p + d * rise;
        if (rise > 0. && rise < t && a.y > 0. && a.y < ${f(s.rise)} && a.x > ${f(s.u0)} && a.x < ${f(s.u1)}) {
          float n = fract(a.y / .175);
          t = rise; q = a; c = n < .62 ? ${lin('#2b1d19')} * (1. + .8 * step(.5, n)) : ${lin('#a1967c')};
        }
        return c * mix(.3, .08, smoothstep(0., 6., q.z)) + ${lin('#ffd9a0', 0.05)} * step(2.4, q.y);
      }
      // What the pane mirrors: d.z > 0 now points out to the forecourt.
      vec3 mirrored(vec3 p, vec3 d) {
        vec3 q = p + d * (${f(far)} / max(d.z, 1e-3));
        float overWall = inside(q.x, ${f(m.wallU0)}, ${f(m.wallU1)});
        if (q.y > ${f(m.soffitZ - m.slope * far)}) return ${lin('#77746a')} * .55;
        if (q.y < 0.) return ${lin('#a2968a')} * mix(1.25, .6, step(p.y * d.z / max(-d.y, 1e-3), 7.));
        if (overWall > .5 && q.y < ${f(m.wallTop)}) return mix(${lin('#5b6b3c')}, ${lin('#d9d4c8')}, smoothstep(.25, .7, q.y + .18 * sin(q.x * 3.1) * sin(q.x * 7.3)));
        float post = overWall * step(abs(fract((q.x - ${f(m.postU)}) / ${f(m.postPitch)} + .5) - .5), ${f(0.1 / m.postPitch)});
        vec3 open = mix(${lin('#5f6f45')}, vec3(1.2, 1.55, 2.), smoothstep(.0, .06, d.y + .02 * sin(q.x * 1.7)));
        return mix(open, ${lin('#4a505a')}, post);
      }
      vec3 pane(vec3 at) {
        vec3 d = normalize(at - vEye), p = vec3(at.xy, 0.), q = p + d * (${f(o.reveal)} / d.z);
        if (q.x < ${f(o.u0)} || q.x > ${f(o.u1)} || q.y > ${f(o.top)}) return ${lin('#232427')};      // inner faces of the deep frame
        float fresnel = .14 + .65 * pow(1. - abs(d.z), 4.);                  // the glass reads near black — from photos 10, 13
        vec3 c = room(p, d) * vec3(.86, .93, .84) * (1. - fresnel) + mirrored(p, d) * fresnel;
        vec2 s = (at.xy - vec2(${f(sign.u - sign.w / 2)}, ${f(sign.z - sign.h / 2)})) / vec2(${f(sign.w)}, ${f(sign.h)});
        return mix(c, texture2D(signMap, vec2(1. - s.x, s.y)).rgb, inside(s.x, 0., 1.) * inside(s.y, 0., 1.));
      }`)
      .replace('#include <map_fragment>', `
        vec3 px = dFdx(vPane), py = dFdy(vPane);
        diffuseColor.rgb = (${samples.map(([x, y]) => `pane(vPane + px * ${f(x)} + py * ${f(y)})`).join(' + ')}) / ${f(samples.length)};`);
  };
  material.customProgramCacheKey = () => `reception-glass-${samples.length}`;
  return material;
}

function signTexture({ THREE }, { text, w, h }) {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = Math.round((256 * h) / w);
  const g = canvas.getContext('2d');
  g.fillStyle = '#e9e63a'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#16140f'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `700 ${Math.round(canvas.height * 0.5)}px Arial, sans-serif`;
  g.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width * 0.88);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
