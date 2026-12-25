// ============================================================================
//  BUILDINGS — composer. The factory is built from independent parts, each authored in the BUILDING frame
//  (site.buildingFrame: local X = u across the main shed, Y = up, Z = -v along it; see site-data.js):
//     shell.js    buildShell(ctx, frame)     main shed: walls, gable sheet roof with skylights, ridge, gutters, plain front wall mass
//     facade.js   buildFacade(ctx, frame)    front (north) elevation: cladding, bays, windows, name sign, AC units, planting strip
//     portico.js  buildPortico(ctx, frame)   entrance portico, reception front, low wall, flagpoles
//     east.js     buildEast(ctx, frame)      east wall details and the loading canopy
//     west.js     buildWest(ctx, frame)      west wall details, eave strip and the lean-to
//     newer.js    buildNewer(ctx, frame)     south extension and front building (both added after the customer's video)
//  Each part returns { group, occluders?: Mesh[], roofMesh?, finish?: async () => void, stats? } and adds nothing to the scene itself.
//  URL option  ?only=shell,facade  builds a subset (dev previews).
// ============================================================================
import * as site from '../site-data.js';

const PARTS = [
  { key: 'shell', path: './shell.js', fn: 'buildShell' },
  { key: 'facade', path: './facade.js', fn: 'buildFacade' },
  { key: 'portico', path: './portico.js', fn: 'buildPortico' },
  { key: 'east', path: './east.js', fn: 'buildEast' },
  { key: 'west', path: './west.js', fn: 'buildWest' },
  { key: 'newer', path: './newer.js', fn: 'buildNewer' },
];

export async function buildBuildings(ctx) {
  const { THREE } = ctx;
  const group = new THREE.Group(); group.name = 'buildings';
  const frame = site.buildingFrame(THREE); group.add(frame);
  let only = null;
  try { const o = new URLSearchParams(globalThis.location ? globalThis.location.search : '').get('only'); if (o) only = new Set(o.split(',')); } catch (e) { /* node */ }
  const parts = {}, occluders = [], finishers = [], stats = {};
  const wanted = PARTS.filter((p) => !only || only.has(p.key));
  const mods = await Promise.all(wanted.map((p) => import(p.path).catch((e) => ({ __error: e }))));
  for (let i = 0; i < wanted.length; i++) {
    const p = wanted[i], mod = mods[i];
    try {
      if (mod.__error) throw mod.__error;
      const r = await mod[p.fn](ctx, frame);
      if (r && r.group && !r.group.parent) frame.add(r.group);
      parts[p.key] = r || {};
      if (r && r.occluders) occluders.push(...r.occluders);
      if (r && typeof r.finish === 'function') finishers.push(r.finish);
      if (r && r.stats) stats[p.key] = r.stats;
    } catch (e) {
      console.error(`[buildings] part "${p.key}" failed:`, e);
      (globalThis.__errors || (globalThis.__errors = [])).push(`buildings/${p.key}: ${e && (e.stack || e)}`);
    }
  }
  group.updateMatrixWorld(true);
  let completion = null;
  return { group, frame, parts, occluders, stats, roofMesh: parts.shell ? parts.shell.roofMesh : null,
    finish: () => (completion ??= (async () => { for (const f of finishers) await f(); })()) };
}
