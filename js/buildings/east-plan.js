// Where everything on the loading side stands: BUILDING coordinates in metres, plain numbers without three.js.
// east.js builds from eastPlan(); the free walk can take its colliders from eastSolids(), so that both always agree.
export function eastPlan(site) {
  const b = site.BUILDING, m = b.main, e = b.eastCanopy, wall = e.u0;
  // Heights from camera fits of photos 8 and 10 (+-0.3 m): the sheet meets the wall at 4.1 m, falls 0.2 m to the outer edge and is turned down to 3.05 m.
  const top = (u) => 4.1 - 0.2 * (u - wall) / (e.u1 - wall);
  const canopy = { u0: wall, u1: e.u1, v0: e.v0, v1: e.v1, colour: e.color, top, lip: 3.05, bend: 0.3, purlinDepth: 0.12,
    purlins: [0.9, 1.95, 3.0, 4.0].map((d) => wall + d), beamDepth: (k) => 0.44 - 0.27 * k };
  // The inverter station on this wall keeps its length free.
  const st = site.INVERTER_STATIONS.find((s) => s.wall === 'main-E'), clear = st ? [st.v - st.width / 2 - 0.15, st.v + st.width / 2 + 0.15] : [m.v1, m.v1];
  // Rooms built out to the canopy edge with an open loading bay between them — from photo 8 (camera fit, +-1 m).
  const rooms = [{ v0: 25.3, v1: 33.4 }, { v0: 6.5, v1: 14.7 }], bay = (rooms[0].v0 + rooms[1].v1) / 2, edge = canopy.purlins[2];
  const room = { out: canopy.u1 - 0.25, t: 0.15, door: [wall + 0.9, edge - 0.15], leaf: 0.35 };      // doorway on the walkway line; the open leaf still covers 0.35 m of it
  // Roller shutters only south of the rooms: photos 8, 10 and 12 show plain wall, a window and the fire-water pipe north of them.
  const h = 2.8, [second, third] = m.eastDoors.filter((d) => d.v < rooms[0].v0);                        // the canopy leaves room for doors of 2.8 m, not 4 m
  const shutters = [{ v: bay, w: second.w, h }, { v: third.v, w: third.w, h }], open = third.w / 2 + 0.9;
  return { canopy, clear, rooms, room, shutters, edge, floor: 0.08,                                    // walkway slab above the yard paving — from January 2023 (low lip at the north end)
    // Fire-water pipe in red oxide paint: up from the floor, along the wall, down to a landing valve — from photos 8, 10, 12 (camera fits, +-0.5 m) and January 2023.
    pipe: { u: wall + 0.15, v0: 44.1, v1: 50.2, z: 3.0, end: 1.38 }, cabinet: 45.6,
    units: [46.45, 47.6, 48.75],                                                                        // outdoor units: grey boxes below the window in photos 10, 12
    pallets: [[0.68, bay + 3.5, 0.04], [0.7, bay + 4.65, -0.03], [0.6, bay - 3.75, 1.6], [0.9, third.v + 4.7, 0.03], [0.9, third.v + 6.1, -0.05]].map(([d, v, turn]) => [wall + d, v, turn]),   // assumed: along the wall, clear of the doorways
    planter: { u0: canopy.u1 + 0.3, u1: canopy.u1 + 2.2, v0: canopy.v1 - 6.8, v1: canopy.v1 - 1.2 },     // from photo 8
    rails: [[rooms[0].v1 + 0.02, m.v1 - 0.75], [third.v + open, rooms[1].v0 - 0.02], [m.v0 + 0.4, third.v - open]],
    doors: [{ v: 41.4 }, { v: 1.8 }, { v: -16 }, { v: -46 }, { v: rooms[1].v0 + 2, u: room.out }],       // assumed
    // The first from photos 10, 12 (moved 1.5 m north, clear of the inverter station), the second inside the pipe frame from photos 8, 10, 12, the others assumed.
    lowWindows: [{ v: clear[1] + 0.95 }, { v: 48.45, half: 1.05, z0: 1.4, z1: 2.3 }, ...[37.2, -5, -21, -39, -53.5].map((v) => ({ v }))].map((o) => ({ half: 0.75, z0: 1.2, z1: 2.15, ...o })) };
}

/** Everything here that a walker cannot pass, as [u0, v0, u1, v1, height above the paving]. The doorways of the rooms and the loading bay stay open. */
export function eastSolids(site) {
  const { canopy: c, rooms, room: { out, t, door, leaf }, edge, rails, planter: p, pallets, units, shutters } = eastPlan(site), wall = c.u0, high = c.top(out), boxes = [];
  for (const r of rooms) {
    boxes.push([out - t, r.v0, out, r.v1, high]);
    for (const [v, s] of [[r.v0, -1], [r.v1, 1]]) {
      const inner = v - s * t, face = v + s * 0.1;                                                     // the leaf hangs 0.1 m in front of the wall
      boxes.push([wall, Math.min(v, inner), door[0], Math.max(v, inner), high], [door[1] - leaf, Math.min(face, inner), out, Math.max(face, inner), high]);
    }
  }
  for (const [v0, v1] of rails) boxes.push([edge - 0.09, v0, edge + 0.09, v1, 1.6]);
  boxes.push([p.u0, p.v0, p.u1, p.v1, 1], [wall, units[0] - 0.46, wall + 0.6, units.at(-1) + 0.46, 0.8]);
  for (const [u, v, turn] of pallets) { const [a, b] = turn > 1 ? [0.5, 0.6] : [0.6, 0.5]; boxes.push([u - a, v - b, u + a, v + b, 1.2]); }
  for (const d of shutters) for (const s of [-1, 1]) { const v = d.v + s * (d.w / 2 + 0.62); boxes.push([wall + 0.75, v - 0.1, wall + 0.95, v + 0.1, 1]); }
  return boxes;
}
