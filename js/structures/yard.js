// ============================================================================
//  YARD — outdoor switchyard, boiler stack, water tower, service yard, the building outside the gate, electricity poles.
//  Built in the BUILDING frame (group rotated by site.buildingFrame); every foot stands on site.groundZ, the gantry top is absolute.
// ============================================================================
import { buildSwitchyard } from './yard-switchyard.js';
import { buildLandmarks } from './yard-landmarks.js';
import { buildLines, planLines } from './yard-lines.js';
import { buildService } from './yard-service.js';
import { triangles } from './yard-mesh.js';

export async function buildYard(ctx) {
  const group = ctx.site.buildingFrame(ctx.THREE), stats = { tris: 0, drawCalls: 0 };
  group.name = 'yard';
  const add = (mesh) => { group.add(mesh); stats.tris += triangles(mesh); stats.drawCalls++; };
  const lines = planLines(ctx.site);
  const [gantry, tall] = await Promise.all([buildSwitchyard(ctx, lines.tapEnds), buildLandmarks(ctx)]);
  gantry.forEach(add);
  add(tall.mesh);
  group.add(...tall.occluders);
  return {
    group, occluders: tall.occluders, stats,
    finish: async () => {
      buildLines(ctx, lines).forEach((m) => add(m));
      await ctx.breathe();
      (await buildService(ctx)).forEach((m) => add(m));
    },
  };
}
