// ============================================================================
//  LAYOUT SOLVER — the largest buildable array on each roof plane.
//  Pure maths (Node and browser). Used by tools/build-layout.mjs, which writes layout-data.js.
//  Plane-local metres: s = along the eave from the plane's eaveStart, t = up the slope from the eave edge.
//
//  Rules (CONFIG): edge setbacks per plane; row groups of at most 4 landscape or 2 portrait rows between cleaning walkways,
//  so that every module is within 2.4 m of a walkway; cross routes 1.0 m wide so that no array block is longer than 40 m;
//  nothing within 0.30 m of a skylight. Within those rules the solver tries every stacking of landscape and portrait row
//  groups up the slope and keeps the one with the most modules.
// ============================================================================

const EPS = 1e-6;
const hit = (a, b) => a.s0 < b.s1 - EPS && a.s1 > b.s0 + EPS && a.t0 < b.t1 - EPS && a.t1 > b.t0 + EPS;

/** Cross routes: evenly spaced, each moved to the nearest place where it crosses no skylight. Returns [{s0, s1}]. */
export function crossRoutes(plane, CONFIG) {
  const sb = plane.setback, s0 = sb.start, s1 = plane.width - sb.end, w = CONFIG.crossWalkway;
  let k = 0; while ((s1 - s0 - k * w) / (k + 1) > CONFIG.maxBlock + EPS) k++;
  const blockLen = (s1 - s0 - k * w) / (k + 1), out = [];
  for (let i = 1; i <= k; i++) {
    const ideal = s0 + i * blockLen + (i - 1) * w; let best = null;
    for (let d = 0; d <= 4; d += 0.05) for (const sg of [1, -1]) {
      const a = ideal + sg * d, r = { s0: a, s1: a + w, t0: -1e9, t1: 1e9 };
      if (!plane.exclusions.some((e) => hit(r, e))) { best = a; break; }
      if (best !== null) break;
    }
    if (best === null) best = ideal;
    // take the first clear offset in either direction
    for (let d = 0; d <= 4; d += 0.05) { let found = false; for (const sg of [1, -1]) { const a = ideal + sg * d, r = { s0: a, s1: a + w, t0: -1e9, t1: 1e9 }; if (!plane.exclusions.some((e) => hit(r, e))) { best = a; found = true; break; } } if (found) break; }
    out.push({ s0: +best.toFixed(3), s1: +(best + w).toFixed(3) });
  }
  return out;
}

/** One row of modules between t0 and t1: greedy packing along s inside every block, stepping over keep-clear rectangles. */
function packRow(plane, blocks, along, t0, t1, gap) {
  const out = []; const ex = plane.exclusions.filter((e) => e.t0 < t1 - EPS && e.t1 > t0 + EPS);
  blocks.forEach((b, bi) => {
    let s = b.s0;
    while (s + along <= b.s1 + EPS) {
      const blocker = ex.filter((e) => e.s0 < s + along - EPS && e.s1 > s + EPS);
      if (blocker.length) { s = Math.max(...blocker.map((e) => e.s1)); continue; }
      out.push({ s0: s, s1: s + along, t0, t1, block: bi }); s += along + gap;
    }
  });
  return out;
}

/**
 * Solve one plane. plane = { id, width, length, setback:{eave, top, start, end}, exclusions:[{s0,s1,t0,t1}] }.
 * Returns { slots (ordered for stringing), groups, walkways:[{t0,t1}], cross:[{s0,s1}], blocks, stack, usedT }.
 */
export function solvePlane(plane, CONFIG, MODULE, opts = {}) {
  const g = CONFIG.moduleGap, ww = CONFIG.walkway, sb = plane.setback;
  const cross = crossRoutes(plane, CONFIG);
  const blocks = []; { let a = sb.start; for (const c of cross) { blocks.push({ s0: a, s1: c.s0 }); a = c.s1; } blocks.push({ s0: a, s1: plane.width - sb.end }); }
  const tMax = plane.length - sb.top;
  const types = [];
  const allow = opts.orientations || ['L', 'P'];
  if (allow.includes('L')) for (let r = CONFIG.rowsPerGroup.landscape; r >= 1; r--) types.push({ o: 'L', rows: r, up: MODULE.width, along: MODULE.length });
  if (allow.includes('P')) for (let r = CONFIG.rowsPerGroup.portrait; r >= 1; r--) types.push({ o: 'P', rows: r, up: MODULE.length, along: MODULE.width });
  for (const ty of types) ty.h = ty.rows * ty.up + (ty.rows - 1) * g;
  const cache = new Map();
  const groupAt = (ty, t0) => {
    const key = `${ty.o}${ty.rows}@${t0.toFixed(3)}`; let v = cache.get(key);
    if (!v) { const rows = []; for (let r = 0; r < ty.rows; r++) { const a = t0 + r * (ty.up + g); rows.push(packRow(plane, blocks, ty.along, a, a + ty.up, g)); } v = { rows, n: rows.reduce((x, y) => x + y.length, 0) }; cache.set(key, v); }
    return v;
  };
  const minH = Math.min(...types.map((t) => t.h));
  let best = { n: -1, seq: [] };
  // depth-first over stackings; a partial group (fewer rows than the full group) may be used only once, so that walkways are not wasted
  const walk = (t, seq, n, partialUsed) => {
    if (n > best.n || (n === best.n && seq.length < best.seq.length)) best = { n, seq: seq.slice() };
    if (t + minH > tMax + EPS) return;
    for (const ty of types) {
      if (t + ty.h > tMax + EPS) continue;
      const full = ty.rows === (ty.o === 'L' ? CONFIG.rowsPerGroup.landscape : CONFIG.rowsPerGroup.portrait);
      if (!full && partialUsed) continue;
      const gr = groupAt(ty, t); seq.push({ ty, t0: t }); walk(t + ty.h + ww, seq, n + gr.n, partialUsed || !full); seq.pop();
    }
  };
  walk(sb.eave, [], 0, false);
  // build the result
  const groups = [], walkways = []; let row = 0; const slots = [];
  best.seq.forEach((q, gi) => {
    const gr = groupAt(q.ty, q.t0); const t1 = q.t0 + q.ty.h;
    groups.push({ index: gi, o: q.ty.o, rows: q.ty.rows, t0: +q.t0.toFixed(4), t1: +t1.toFixed(4), modules: gr.n });
    if (gi < best.seq.length - 1) walkways.push({ t0: +t1.toFixed(4), t1: +(t1 + ww).toFixed(4) });
    gr.rows.forEach((mods, r) => { mods.forEach((m, c) => slots.push({ ...m, plane: plane.id, group: gi, row: row + r, rowInGroup: r, col: c, o: q.ty.o })); });
    row += q.ty.rows;
  });
  // stringing order: block by block along the eave, group by group up the slope, rows serpentine, so that a string is one compact patch
  const order = []; const blockOrder = opts.reverseBlocks ? blocks.map((_, i) => blocks.length - 1 - i) : blocks.map((_, i) => i);
  for (const bi of blockOrder) for (let gi = 0; gi < groups.length; gi++) {
    const inG = slots.filter((s) => s.block === bi && s.group === gi); const rows = [...new Set(inG.map((s) => s.row))].sort((a, b) => a - b);
    rows.forEach((r, k) => { const line = inG.filter((s) => s.row === r).sort((a, b) => a.s0 - b.s0); if ((k % 2 === 1) !== !!opts.reverseBlocks) line.reverse(); order.push(...line); });
  }
  const usedT = best.seq.length ? best.seq[best.seq.length - 1].t0 + best.seq[best.seq.length - 1].ty.h : sb.eave;
  return { id: plane.id, slots: order, groups, walkways, cross, blocks: blocks.map((b) => ({ s0: +b.s0.toFixed(3), s1: +b.s1.toFixed(3) })),
    stack: best.seq.map((q) => `${q.ty.o}${q.ty.rows}`).join(' '), usedT: +usedT.toFixed(3), topClear: +(plane.length - usedT).toFixed(3), placed: order.length };
}

/** String length on a plane. */
export function stringLengthOf(id, CONFIG) { return (CONFIG.stringLengthByPlane && CONFIG.stringLengthByPlane[id]) || CONFIG.stringLength; }

/** Cut a plane's ordered slots into whole strings; the modules left over at the end of the order are not built. */
export function stringsOf(planeSol, CONFIG) {
  const L = stringLengthOf(planeSol.id, CONFIG), n = Math.floor(planeSol.slots.length / L);
  return { used: planeSol.slots.slice(0, n * L), unused: planeSol.slots.slice(n * L), count: n, length: L };
}

/** Cold open-circuit, STC and operating voltage of one string of L modules. */
export function stringVoltages(CONFIG, MODULE, L = CONFIG.stringLength) {
  const cold = 1 + (MODULE.tempCoeffVocPctPerK / 100) * (CONFIG.siteMinTempC - 25);
  return { vocStcV: +(L * MODULE.voc).toFixed(1), vocColdV: +(L * MODULE.voc * cold).toFixed(1), vmpV: +(L * MODULE.vmp).toFixed(1), impA: MODULE.imp, iscA: MODULE.isc, kwp: +(L * MODULE.wp / 1000).toFixed(2) };
}

/** Split N strings over 125 kW-class inverters with 13 strings each, 12 where N does not divide. Returns the string count of each inverter. */
export function inverterSplit(N, CONFIG) {
  const [hi, lo] = CONFIG.stringsPerInverter; const k = Math.ceil(N / hi); let nHi = N - lo * k;
  if (nHi < 0) return null;
  return Array.from({ length: k }, (_, i) => (i < nHi ? hi : lo));
}
