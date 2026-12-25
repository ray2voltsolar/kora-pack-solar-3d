// ============================================================================
//  STRUCTURES — composer for everything that stands in the yard and round it (WORLD frame; positions from site-data.js,
//  levels from site.groundZ):
//     boundary.js  buildBoundary(ctx)   boundary wall, both gates, security room, the two north sheds, round tank, lattice mast, motorcycle shelter
//     yard.js      buildYard(ctx)       switchyard, boiler stack, water tower, service-yard items, the building outside the gate, electricity poles
//     green.js     buildGreen(ctx)      trees, palms, scrub outside, vehicles, bollard lights and small yard details
//  Each returns { group, occluders?: Mesh[], finish?, stats? }. The layer switches of the app look for child groups named
//  `trees`, `vehicles` and `context` (green.js makes them).
// ============================================================================
const PARTS = [['boundary', './boundary.js', 'buildBoundary'], ['yard', './yard.js', 'buildYard'], ['green', './green.js', 'buildGreen']];

export async function buildStructures(ctx) {
  const group = new ctx.THREE.Group(); group.name = 'structures';
  let only = null;
  try { const o = new URLSearchParams(globalThis.location ? globalThis.location.search : '').get('sonly'); if (o) only = new Set(o.split(',')); } catch (e) { /* node */ }
  const wanted = PARTS.filter(([key]) => !only || only.has(key));
  const occluders = [], finishers = [], stats = {}, parts = {};
  const mods = await Promise.all(wanted.map(([, path]) => import(path).catch((e) => ({ __error: e }))));
  for (let i = 0; i < wanted.length; i++) {
    const [key, , fn] = wanted[i];
    try {
      if (mods[i].__error) throw mods[i].__error;
      const r = await mods[i][fn](ctx) || {};
      if (r.group) group.add(r.group);
      if (r.occluders) occluders.push(...r.occluders);
      if (typeof r.finish === 'function') finishers.push(r.finish);
      if (r.stats) stats[key] = r.stats;
      parts[key] = r;
    } catch (e) {
      console.error(`[structures] part "${key}" failed:`, e);
      (globalThis.__errors || (globalThis.__errors = [])).push(`structures/${key}: ${e && (e.stack || e)}`);
    }
  }
  let completion = null;
  return { group, occluders, parts, stats, finish: () => (completion ??= (async () => { for (const f of finishers) { await f(); ctx.invalidate(); } })()) };
}
