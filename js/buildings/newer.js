// ============================================================================
//  NEWER BUILDINGS — composer for the two buildings added after the customer's video (BUILDING frame):
//     newer-ext.js    buildExtension(ctx, frame)       south extension, roof plane S
//     newer-front.js  buildFrontBuilding(ctx, frame)   front building with its verandah, roof planes FE and FW
//  Each returns { group, occluders?: Mesh[], roofMeshes?: { S } | { FE, FW }, finish?, stats? }.
// ============================================================================
const PARTS = [['ext', './newer-ext.js', 'buildExtension'], ['front', './newer-front.js', 'buildFrontBuilding']];

export async function buildNewer(ctx, frame) {
  const group = new ctx.THREE.Group(); group.name = 'newer-buildings';
  const occluders = [], roofMeshes = {}, finishers = [], stats = { tris: 0, drawCalls: 0 }, parts = {};
  const mods = await Promise.all(PARTS.map(([, path]) => import(path).catch((e) => ({ __error: e }))));
  for (let i = 0; i < PARTS.length; i++) {
    const [key, , fn] = PARTS[i];
    try {
      if (mods[i].__error) throw mods[i].__error;
      const r = await mods[i][fn](ctx, frame) || {};
      if (r.group) group.add(r.group);
      if (r.occluders) occluders.push(...r.occluders);
      Object.assign(roofMeshes, r.roofMeshes);
      if (typeof r.finish === 'function') finishers.push(r.finish);
      if (r.stats) { stats.tris += r.stats.tris || 0; stats.drawCalls += r.stats.drawCalls || 0; }
      parts[key] = r;
    } catch (e) {
      console.error(`[buildings] part "newer/${key}" failed:`, e);
      (globalThis.__errors || (globalThis.__errors = [])).push(`buildings/newer/${key}: ${e && (e.stack || e)}`);
    }
  }
  let completion = null;
  return { group, occluders, roofMeshes, parts, stats, finish: () => (completion ??= (async () => { for (const f of finishers) await f(); })()) };
}
