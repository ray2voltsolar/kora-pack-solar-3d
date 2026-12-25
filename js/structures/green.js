// ============================================================================
//  GREEN — trees, palms, planting, vehicles, bollard lights and the open land round the plot (WORLD frame).
//     green-place.js   helpers: matrices in the BUILDING frame on site.groundZ, near and far detail, edges of the paving
//     green-plants.js  group `trees` (everything planted inside and at the plot) and group `context` (scrub, plantation)
//     green-yard.js    group `vehicles` and group `details` (bollard lights, speed breaker)
//  Every plant, vehicle and light comes from the asset kit and is instanced, mostly one low-detail batch a kind; the motorcycles
//  on the driveway change to the full model when the visitor stands beside them.
// ============================================================================
import { createPlacer } from './green-place.js';
import { bigTrees, treeOccluder, smallPlanting, openLand } from './green-plants.js';
import { vehicles, details } from './green-yard.js';

export async function buildGreen(ctx) {
  const { THREE, site } = ctx, group = new THREE.Group(); group.name = 'green';
  const frame = site.buildingFrame(THREE); group.add(frame);
  const set = Object.fromEntries(['trees', 'vehicles', 'context', 'details'].map((name) => {
    const g = new THREE.Group(); g.name = name; frame.add(g); return [name, g];
  }));
  const stats = { tris: 0, drawCalls: 0 }, placer = createPlacer(ctx, stats);
  await bigTrees(ctx, placer, set.trees);
  const occluder = treeOccluder(ctx, set.trees);
  ctx.registerOccluder(occluder);
  const finish = async () => {
    for (const [build, target] of [[vehicles, set.vehicles], [smallPlanting, set.trees], [openLand, set.context], [details, set.details]]) {
      await build(ctx, placer, target); ctx.invalidate(); await ctx.breathe();
    }
    await placer.addNearDetail(); ctx.invalidate();
  };
  return { group, occluders: [occluder], finish, stats };
}
