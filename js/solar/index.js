// ============================================================================
//  SOLAR — the module field: one instanced laminate per module of site.computeLayout() (instance i = module i), colour modes,
//  picking and highlighting. Walkways and the shade under the arrays come with the first picture; frames, rails, clamps, string
//  tags, inverter stations and the balance of system follow in finish().
// ============================================================================
import { laminateGeometry } from './module.js';
import { moduleMaterial, moduleShadow, stringTags } from './textures.js';
import { W, coverage, moduleMatrix } from './geom.js';
import { buildWalkways, buildShade, buildNearDetail } from './structure.js';

const NEAR = { low: [9, 15], medium: [12, 19], high: [14, 22] };       // m: the frame changes from geometry to a line in the glass shader
const HEAT_STEPS = [0.05, 0.10, 0.15, 0.20, 0.25, 0.30, 0.40, 0.50, 0.75, 1.0];
// 5-stop ramp (sRGB): 0 green, 0.25 yellow-green, 0.5 yellow, 0.75 orange, 1 red
const HEAT_RAMP = [[0.13, 0.66, 0.29], [0.62, 0.80, 0.16], [1.0, 0.84, 0.10], [1.0, 0.50, 0.06], [0.88, 0.10, 0.12]];
const HEAT_TICKS = [0, 0.25, 0.5, 0.75, 1];
const WORST_N = 8;

export async function buildSolar(ctx) {
  const { THREE, site } = ctx, { MODULE, MOUNTING } = site, quality = NEAR[ctx.quality] ? ctx.quality : 'high';
  const modules = site.computeLayout(), N = modules.length;
  const group = new THREE.Group(); group.name = 'solar';

  // ---------------------------------------------------------------- modules
  const geometry = laminateGeometry(MODULE);
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), vary = new Float32Array(N * 4);
  let seed = 42;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const scatter = 0.0045;                                                // rad, mounting tolerance of about 0.25 degrees — assumed
  // dust (negative: the low edge is a short side), tone, and tilt about both axes
  modules.forEach((m, i) => vary.set([(0.55 + 0.45 * random()) * (m.o === 'L' ? 1 : -1), 0.90 + 0.20 * random(), (random() - 0.5) * 2 * scatter, (random() - 0.5) * 2 * scatter], i * 4));
  geometry.setAttribute('aTint', tint); geometry.setAttribute('aVar', new THREE.InstancedBufferAttribute(vary, 4));
  // Where a module lies across the clamp gap (1) or the field ends (0), in module axes: -x, +x, -z, +z.
  const next = new Uint8Array(N * 4), covered = coverage(modules), step = MOUNTING.gap * 2;
  modules.forEach((m, i) => {
    const at = (a, b, k) => a + (b - a) * k, along = (s) => [0.3, 0.7].some((k) => covered(m, m.row, s, at(m.t0, m.t1, k))), up = (row, t) => [0.3, 0.7].some((k) => covered(m, row, at(m.s0, m.s1, k), t));
    const s = [along(m.s0 - step), along(m.s1 + step)], t = [up(m.row - 1, m.t0 - step), up(m.row + 1, m.t1 + step)];
    next.set(m.o === 'L' ? [...t, ...s] : [...s, t[1], t[0]], i * 4);
  });
  geometry.setAttribute('aNext', new THREE.InstancedBufferAttribute(next, 4));
  const moduleMesh = new THREE.InstancedMesh(geometry, moduleMaterial(MODULE, MOUNTING.gap, NEAR[quality]), N);
  moduleMesh.name = 'pv-modules';
  const matrix = new THREE.Matrix4();
  modules.forEach((m, i) => moduleMesh.setMatrixAt(i, moduleMatrix(m, matrix)));
  moduleMesh.castShadow = quality !== 'low';                             // on phones buildShade() alone darkens the sheet under the arrays
  moduleMesh.customDepthMaterial = moduleShadow();
  moduleMesh.receiveShadow = true;
  group.add(moduleMesh, buildWalkways(ctx), buildShade(ctx, modules));

  const parts = { nearDetail: null, bos: null, inverter: null };
  let finished, tags = null, mode = 'normal';
  const finish = () => (finished ??= finishDetails());
  async function finishDetails() {
    await ctx.breathe();
    group.add(parts.nearDetail = await buildNearDetail(ctx, modules));
    await ctx.breathe();
    try {
      parts.inverter = await (await import('./inverter.js')).buildInverterStations(ctx);
      group.add(parts.inverter.group);
    } catch (error) { console.warn('Solar inverter detail unavailable', error); }
    await ctx.breathe();
    try {
      parts.bos = await (await import('./bos.js')).buildBOS(ctx, modules);
      group.add(parts.bos.group);
    } catch (error) { console.warn('Solar electrical detail unavailable', error); }
    ctx.invalidate();
  }

  // ---------------------------------------------------------------- string colours and tags
  let stringColours = null;
  /** The palette in string order; a string that would match a string next to it takes the next free colour. */
  function coloursOfStrings() {
    if (stringColours) return stringColours;
    const palette = site.STRING_COLORS, near = 0.7, beside = site.STRINGS.map(() => new Set()), rects = new Map();
    for (const m of modules) {
      if (!rects.has(m.plane)) rects.set(m.plane, []);
      const list = rects.get(m.plane);
      for (const o of list) if (o.stringIndex !== m.stringIndex && o.s0 < m.s1 + near && o.s1 > m.s0 - near && o.t0 < m.t1 + near && o.t1 > m.t0 - near) { beside[m.stringIndex].add(o.stringIndex); beside[o.stringIndex].add(m.stringIndex); }
      list.push(m);
    }
    const taken = [];
    beside.forEach((others, i) => {
      let c = i % palette.length;
      while ([...others].some((o) => taken[o] === c)) c = (c + 1) % palette.length;
      taken[i] = c;
    });
    return (stringColours = taken.map((c) => palette[c]));
  }
  function showTags(on) {
    if (on && !tags) {
      const colours = coloursOfStrings(), lists = site.STRINGS.map(() => []);
      for (const m of modules) lists[m.stringIndex].push(m);
      tags = stringTags(lists.map((list, i) => {
        const mean = [0, 1, 2].map((k) => list.reduce((a, m) => a + m.center[k], 0) / list.length), off = (m) => Math.hypot(m.center[0] - mean[0], m.center[1] - mean[1]);
        const m = list.reduce((a, b) => (off(b) < off(a) ? b : a));      // the tag stands on the module nearest to the middle of its string
        return { at: W(m.center).addScaledVector(W(m.n), 0.35).toArray(), text: m.string, colour: colours[i] };
      }), Math.min(ctx.maxAnisotropy || 1, 8));
      group.add(tags);
    }
    if (tags) tags.visible = on;
  }

  // ---------------------------------------------------------------- colour modes: 'normal' | 'strings' | 'planes' | 'inverters' | 'heatmap'
  const colour = new THREE.Color();
  function heatColor(t, out) {
    const x = Math.max(0, Math.min(1, t)) * 4, k = Math.min(3, Math.floor(x)), a = HEAT_RAMP[k], b = HEAT_RAMP[k + 1];
    return out.setRGB(...a.map((c, i) => c + (b[i] - c) * (x - k)), THREE.SRGBColorSpace);
  }
  let heatScale = 1, worstList = [];
  function setColorMode(next, values) {
    mode = next || 'normal';
    const heat = mode === 'heatmap', value = (i) => (values && +values[i]) || 0;
    showTags(mode === 'strings');
    let worst = 0;
    if (heat) {                                                          // the scale spans 0 … a round ceiling above this run's worst module
      for (let i = 0; i < N; i++) worst = Math.max(worst, value(i));
      heatScale = HEAT_STEPS.find((s) => s >= worst - 1e-6) || 1;
    }
    const strings = mode === 'strings' ? coloursOfStrings() : null;
    const paint = { strings: (m) => colour.set(strings[m.stringIndex]), planes: (m) => colour.set(site.PLANE_COLORS[m.plane]),
      inverters: (m) => colour.set(site.INVERTER_COLORS[m.inverter]), heatmap: (m) => heatColor(value(m.index) / heatScale, colour) }[mode];
    modules.forEach((m, i) => { if (paint) { paint(m); tint.setXYZW(i, colour.r, colour.g, colour.b, 1); } else tint.setXYZW(i, 0, 0, 0, 0); });
    tint.needsUpdate = true;
    worstList = heat && worst > 0.005 ? modules.map((m) => m.index).filter((i) => value(i) >= Math.max(0.005, worst * 0.5)).sort((a, b) => value(b) - value(a)).slice(0, WORST_N) : [];
    drawRings(worstList, 0.08);
    if (heat) window.dispatchEvent(new CustomEvent('pv-heatscale', { detail: { max: heatScale, ticks: HEAT_TICKS.map((t) => t * heatScale), worst: worstList } }));
    ctx.invalidate();
  }

  // ---------------------------------------------------------------- markers: selected module, most shaded modules
  const markers = (name, color, count) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 24 * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ name, color, side: THREE.DoubleSide, toneMapped: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    mesh.name = name; mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.raycast = () => {};
    group.add(mesh);
    /** Flat band of width w (m) along the outline of every listed module. */
    return (list, w) => {
      let n = 0;
      for (const i of list) {
        const m = modules[i], ring = (d) => [[-d, -d], [m.sizeU + d, -d], [m.sizeU + d, m.sizeV + d], [-d, m.sizeV + d]].map(([a, b]) => W(site.planePoint(site.ROOF_PLANES[m.plane], m.s0 + a, m.t0 + b, MOUNTING.moduleUnderside + MODULE.thickness + 0.012)));
        const out = ring(0.02), inner = ring(0.02 - w);
        for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; for (const p of [out[e], out[f], inner[f], out[e], inner[f], inner[e]]) g.attributes.position.setXYZ(n++, p.x, p.y, p.z); }
      }
      g.attributes.position.needsUpdate = true; g.setDrawRange(0, n); mesh.visible = n > 0;
    };
  };
  const drawRings = markers('pv-worst-rings', 0xffffff, WORST_N), drawOutline = markers('pv-selected-outline', 0x62e9ff, 1);
  function highlight(index) { drawOutline(modules[index] ? [index] : [], 0.045); ctx.invalidate(); }

  /** Index of the module under the ray, or null: the ray is cut with the five module planes, so no instance is tested one by one. */
  function pick(raycaster) {
    if (!group.visible) return null;
    const { origin: o, direction: d } = raycaster.ray, from = [o.x, -o.z, o.y], along = [d.x, -d.z, d.y];
    let found = null, reach = raycaster.far;
    for (const id of site.PLANE_IDS) {
      const plane = site.ROOF_PLANES[id], eye = site.planeLocal(plane, from), fall = -site.vec.dot(along, plane.n), k = (eye.h - MOUNTING.moduleUnderside - MODULE.thickness) / fall;
      if (!(fall > 0 && k > 0 && k < reach)) continue;
      const s = eye.u + k * site.vec.dot(along, plane.u), t = eye.v + k * site.vec.dot(along, plane.v);
      const hit = modules.find((m) => m.plane === id && s >= m.s0 && s <= m.s1 && t >= m.t0 && t <= m.t1);
      if (hit) { found = hit.index; reach = k; }
    }
    return found;
  }
  function info(index) {
    const m = modules[index]; if (!m) return null;
    const { id, string, inverter, plane, block, mppt, azimuthDeg, tiltDeg, wp, row, col } = m;
    return { id, string, inverter, plane, block, mppt, azimuthDeg, tiltDeg, wp, row, col, roof: site.BLOCKS[block].name };
  }
  function setVisible(v) { group.visible = !!v; ctx.invalidate(); }

  group.userData.solarApi = { setColorMode, highlight, worstModules: () => worstList.slice(), get heatScale() { return heatScale; } };
  const triangles = (o) => (o.geometry.index || o.geometry.attributes.position).count / 3 * (o.isInstancedMesh ? o.count : 1);
  return {
    group, finish, modules, moduleMesh, setColorMode, setVisible, highlight, pick, info, parts,
    // shading scale for the legend: the ramp spans 0 … heatScale (fraction shaded)
    get heatScale() { return heatScale; },
    heatTicks: () => HEAT_TICKS.map((t) => t * heatScale),
    heatColorCss: (t) => '#' + heatColor(t, new THREE.Color()).getHexString(THREE.SRGBColorSpace),
    worstModules: () => worstList.slice(),
    stringColors: () => site.STRING_COLORS.slice(),
    stringColor: (index) => coloursOfStrings()[index],
    // plant as drawn from a distance (frames, rails and clamps appear only near the camera)
    get stats() { const far = group.children.filter((o) => o.isMesh && o.visible); return { tris: far.reduce((a, o) => a + triangles(o), 0), drawCalls: far.length }; },
  };
}
