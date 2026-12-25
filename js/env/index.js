// ============================================================================
//  ENVIRONMENT — composer for the ground (WORLD frame; levels from site.groundZ):
//     terrain.js  buildTerrain(ctx)        the land OUTSIDE the boundary wall: satellite ground draped over the fall of the site,
//                                           far field, horizon, the village road, the side road and the track
//                                           -> { group, ground: Mesh, attribution, satellite: Promise, setSatelliteVisible(on), setContextVisible?(on), finish?, stats? }
//     yard.js     buildYardSurfaces(ctx)   the whole plot INSIDE the wall: earth, pavers, kerbs, aprons, gravel, lawn
//                                           -> { group, finish?, stats? }
//  The boundary wall (structures/boundary.js) stands on the seam between the two.
// ============================================================================
const PARTS = [['terrain', './terrain.js', 'buildTerrain'], ['yard', './yard.js', 'buildYardSurfaces']];

export async function buildEnvironment(ctx) {
  const group = new ctx.THREE.Group(); group.name = 'environment';
  let only = null;
  try { const o = new URLSearchParams(globalThis.location ? globalThis.location.search : '').get('eonly'); if (o) only = new Set(o.split(',')); } catch (e) { /* node */ }
  const wanted = PARTS.filter(([key]) => !only || only.has(key));
  const parts = {}, finishers = [], stats = {};
  const mods = await Promise.all(wanted.map(([, path]) => import(path).catch((e) => ({ __error: e }))));
  for (let i = 0; i < wanted.length; i++) {
    const [key, , fn] = wanted[i];
    try {
      if (mods[i].__error) throw mods[i].__error;
      const r = await mods[i][fn](ctx) || {};
      if (r.group) group.add(r.group);
      if (typeof r.finish === 'function') finishers.push(r.finish);
      if (r.stats) stats[key] = r.stats;
      parts[key] = r;
    } catch (e) {
      console.error(`[environment] part "${key}" failed:`, e);
      (globalThis.__errors || (globalThis.__errors = [])).push(`environment/${key}: ${e && (e.stack || e)}`);
    }
  }
  const t = parts.terrain || {};
  let completion = null;
  return { group, parts, stats, ground: t.ground || null, attribution: t.attribution || '', satellite: t.satellite || Promise.resolve(),
    setSatelliteVisible: (on) => t.setSatelliteVisible?.(on),
    setContextVisible: (on) => t.setContextVisible?.(on),
    finish: () => (completion ??= (async () => { for (const f of finishers) { await f(); ctx.invalidate(); } })()) };
}
