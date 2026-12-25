// What the walkthrough needs of the production hall before its model is loaded: the tour stops, the walkable floor
// and the shell that the tour check tests against. Plain numbers from site-data.js, no three.js, no geometry.
export const DOOR_V = 20;                     // the loading bay in the east wall that stands open

/**
 * Two stops at eye height: in through the open bay, down the hall and back out. from / to (world points): where the
 * stop before ends and the stop after begins. `need` makes the walkthrough load the hall before the camera gets there.
 */
export function hallStops(site, from, to) {
  const u = site.BUILDING.main.u1, v = DOOR_V;
  const eye = (a, b) => site.b2w(a, b, 1.65), aim = (a, b, z) => site.b2w(a, b, z), porch = site.b2w(u + 4.6, v + 0.5, 1.9);
  return [
    { id: 'hall', need: 'hall', title: 'Production hall', seconds: 17, still: 0.72,
      caption: 'Inside the production hall: steel portal frames and translucent sheets in the roof.',
      path: [from, porch, eye(u + 1.5, v), eye(u - 4, v), eye(u - 13, v + 0.2), eye(u - 22, v + 0.6)],
      look: [aim(u - 2, v, 1.8), aim(u - 20, v, 2.6), aim(u - 36, v - 3, 3.4), aim(u - 45, v - 8, 3.2)] },
    { id: 'hall-aisle', need: 'hall', title: 'Aisles and stock', seconds: 25, still: 0.2,
      caption: 'Aisles lead between machines and pallets of cartons. The layout shown is illustrative.',
      path: [eye(u - 22, v + 0.6), eye(6, v + 1.6), eye(2.5, v), eye(6, v - 1.5), eye(16, v - 0.6), eye(u - 8, v), eye(u + 1.5, v), porch, to],
      look: [aim(-22, 6, 2.6), aim(-20, -4, 2), aim(-6, -20, 2), aim(16, -8, 2), aim(u, v - 3, 2), aim(u + 8, v + 1, 1.8), aim(u + 8, v + 8, 2.4)] },
  ];
}

/** The floor a visitor can walk on inside, BUILDING frame [u0, v0, u1, v1]. */
export function hallFloor(site) {
  const M = site.BUILDING.main;
  return [M.u0 + 0.5, M.v0 + 0.5, M.u1 - 0.5, site.BUILDING.frontWall.v - 0.5];
}

/** The outer walls with the open bay, as [u0, v0, u1, v1, height]: what the tour must not pass through. */
export function hallWalls(site) {
  const M = site.BUILDING.main, h = site.EAVE_Z, d = M.eastDoors.find((x) => x.v === DOOR_V) ?? M.eastDoors[0];
  return [
    [M.u0, M.v0, M.u0 + 0.25, M.v1, h], [M.u0, M.v0, M.u1, M.v0 + 0.25, h], [M.u0, site.BUILDING.frontWall.v - 0.15, M.u1, M.v1 + 0.35, h],
    [M.u1 - 0.25, M.v0, M.u1, d.v - d.w / 2, h], [M.u1 - 0.25, d.v + d.w / 2, M.u1, M.v1, h],
  ];
}
