// ============================================================================
//  Walkthrough data: the stops of the guided tour, the walkable areas and the colliders of the free walk,
//  derived from site-data.js. three.js WORLD coordinates (X east, Y up, Z south), metres.
//  Contract of the consumers: js/walk/index.js (createWalkthrough), js/walk/tour.js, js/walk/collide.js.
// ============================================================================
import * as site from './site-data.js';
import { eastSolids } from './buildings/east-plan.js';
import { hallStops, hallFloor, hallWalls } from './walk/hall-tour.js';

const { b2w, b2g, groundZ, HALF_L, EAVE_Z, RIDGE_Z, TAN_P } = site;
const B = site.BUILDING, C = site.COMPOUND, X = B.ext, F = B.front, EYE = 1.65;
const W = b2w;                                                            // BUILDING frame -> world, z = level above the shed floor
const G = (u, v, h = EYE) => b2g(u, v, h);                                // the same, h above the ground there
const xz = (u, v) => { const p = b2w(u, v, 0); return [p[0], p[2]]; };
const zMain = (u) => RIDGE_Z - Math.abs(u) * TAN_P, zExt = (v) => X.lowZ + (v - X.v0) * (X.highZ - X.lowZ) / (X.v1 - X.v0);
const [gu, gv] = [0, 1].map((k) => (C.gate.westB[k] + C.gate.eastB[k]) / 2);   // middle of the gate opening
const station = site.INVERTER_STATIONS.find((s) => s.id === 'ST-2');      // west wall, in the open gap between the two lean-tos, below the southern cross route
const lt = site.BOS.ltPanel, ladder = site.BOS.access.ladder;
const crossV = station.v;
const driveU = 40.6;                                                      // centre line of the driveway beside the front building
const eaveU = B.eastCanopy.u1, wallV = B.main.v1, extU = X.u1;
const sum = site.systemSummary();
const n = (x) => x.toLocaleString('en-IN');

/**
 * Guided tour, about three minutes: on foot from the road to the portico, along the loading side and through the
 * production hall, up beside the ladder, over the roofs and down to the electrical equipment. Each stop has a camera path (eye positions) and points
 * to look at, spread evenly over its time. Check: node _work/checks/tour-stops.mjs
 */
export const TOUR_STOPS = [
  { id: 'approach', title: 'Approach from the village road', seconds: 9, still: 0.45,
    caption: 'The factory of Kora Pack Private Limited in Chinna Jambada, seen from the north-east.',
    path: [G(gu + 16, gv + 27, 8), G(gu + 11, gv + 22, 4.5), G(gu + 6, gv + 18, 2)], look: [W(20, 62, 7), W(24, 70, 6), G(gu - 3, gv, 2)] },
  { id: 'gate', title: 'Main gate', seconds: 9, still: 0.2,
    caption: 'The entrance: a sliding gate and the security room in the boundary wall.',
    path: [G(gu + 6, gv + 18, 2), G(gu + 4, gv + 12), G(gu + 0.4, gv + 4), G(gu, gv - 3)],
    look: [G(gu - 3, gv, 2), G(gu - 3, gv - 1, 1.9), G(gu - 2, gv - 6, 1.8), G(driveU, gv - 25, 1.4)] },
  { id: 'driveway', title: 'Paved driveway', seconds: 9, still: 0.45,
    caption: 'The paved driveway runs south from the gate, past the front building, to the entrance forecourt.',
    path: [G(gu, gv - 3), G(driveU, 104), G(driveU + 1.6, 80)], look: [G(driveU, 96, 1.4), W(driveU - 3, 74, 3), W(29, wallV, 7)] },
  { id: 'front', title: 'Front elevation', seconds: 8.5, still: 0.55,
    caption: 'The front wall stands as high as the roof ridge and carries the name of the company.',
    path: [G(driveU + 1.6, 80), G(40.6, 77.5)], look: [W(29, wallV, 7), W(B.sign.u0 + 2, wallV, 8.4)] },
  { id: 'portico', title: 'Portico and reception', seconds: 7, still: 0.75,
    caption: 'Visitors arrive under the portico at the reception entrance.',
    path: [G(40.6, 77.5), G(39.6, 71), G(37.6, 66.8)], look: [W(30, wallV, 5), W(28.5, wallV, 2.6), W(28.5, wallV, 2.2)] },
  { id: 'east', title: 'East side and loading canopy', seconds: 11, still: 0.6,
    caption: 'Goods are loaded along the east side, under a continuous canopy.',
    path: [G(37.6, 66.8), G(43.2, 62.5), G(eaveU + 5, 48, 3.4), G(eaveU + 5, 27, 3)], look: [W(38, 46, 3), W(eaveU - 2, 28, 2.4), W(eaveU - 3, 0, 2.6)] },
  ...hallStops(site, G(eaveU + 5, 27, 3), G(eaveU + 5, 27, 3)),
  { id: 'ladder', title: 'Roof access', seconds: 15, still: 0.78,
    caption: 'The design has a caged ladder to the roof of the south extension, and steel steps to the main roof.',
    path: [G(eaveU + 5, 27, 3), G(eaveU + 6, 18, 4.8), W(eaveU + 10, -8, 8.6), W(eaveU + 8.5, -52, 8.6), W(ladder.u + 4.6, ladder.v + 14, 6), W(ladder.u + 5, ladder.v + 9, 5.4), W(ladder.u + 4, ladder.v - 1.6, ladder.topZ + 2.2)],
    look: [W(eaveU - 2, 4, 3.6), W(eaveU - 2, -20, 4), W(extU, -60, 6), W(ladder.u, ladder.v, 5), W(ladder.u, ladder.v, 5), W(ladder.u, ladder.v, 5), W(ladder.u, ladder.v, 5), W(ladder.u - 5, ladder.v + 5, ladder.topZ)] },
  { id: 'arrays', title: 'Between the arrays', seconds: 12, still: 0.75,
    caption: `The design places ${n(sum.modules)} modules of ${site.MODULE.wp} Wp on five roof planes, with walkways for cleaning.`,
    path: [W(ladder.u + 4, ladder.v - 1.6, ladder.topZ + 2.2), W(extU - 8, -76, zExt(-76) + 3.4), W(11, -59, RIDGE_Z + 2.6), W(1.2, -44, RIDGE_Z + 2), W(0, crossV - 6, RIDGE_Z + EYE)],
    look: [W(18, -72, zExt(-72)), W(4, -54, RIDGE_Z - 1), W(3, -26, RIDGE_Z - 1), W(2.5, crossV + 10, RIDGE_Z - 0.6)] },
  { id: 'mounting', title: 'Mounting detail', seconds: 8, still: 0.72,
    caption: 'Each module lies flush on short rails fixed to the crests of the roof sheet.',
    path: [W(0, crossV - 6, RIDGE_Z + EYE), W(0, crossV - 0.9, RIDGE_Z + 1.3), W(-1.5, crossV - 0.4, zMain(1.5) + 0.95)],
    look: [W(2, crossV + 9, RIDGE_Z - 0.4), W(-1.6, crossV + 3, zMain(1.6) + 0.1), W(-3, crossV + 1.4, zMain(3) + 0.1), W(-3.6, crossV + 1.2, zMain(3.6) + 0.1)] },
  { id: 'station', title: 'Inverter station', seconds: 11, still: 0.86,
    caption: `${site.INVERTERS.length} string inverters of ${site.CONFIG.inverterKw} kW, mounted on the walls in four groups.`,
    path: [W(-1.5, crossV - 0.4, zMain(1.5) + 0.95), W(-14, crossV - 1, zMain(14) + 2.6), W(-36, crossV - 3, 11), G(station.u - 14, station.v - 3.5, 5), G(station.u - 11.5, station.v - 0.8), G(station.u - 10.5, station.v)],
    look: [W(-14, crossV + 2, zMain(14)), W(-34, crossV, 7), W(station.u, station.v, 3), W(station.u, station.v, 1.7), W(station.u, station.v, 1.6)] },
  { id: 'electrical', title: 'Electrical area', seconds: 24, still: 0.96,
    caption: 'The inverter output is collected at the solar LT panel beside the outdoor switchyard.',
    path: [G(station.u - 10.5, station.v), G(station.u - 13, station.v + 9, 4), G(-49, 24, 8), G(-46, 48, 7), G(-38, 62, 3.6), G(lt.u + 0.3, lt.v - 6.8, 1.9)],
    look: [W(station.u - 2, station.v + 12, 2.2), W(-42, 30, 3), W(-40, 66, 3), W(-36, 80, 2.6), G(lt.u, lt.v, 1.7), G(lt.u, lt.v, 1.6)] },
  { id: 'aerial', title: 'The complete plant', seconds: 24.8, still: 1,
    caption: `${n(+sum.kwp.toFixed(2))} kWp of solar on the factory roofs. Estimated generation in the first year: ${n(sum.annualKwh)} kWh.`,
    path: [G(lt.u + 0.3, lt.v - 6.8, 1.9), G(lt.u + 2.6, lt.v - 10.5, 5), W(-22, 73, 15), W(-6, 102, 38), W(16, 130, 70), W(54, 154, 106)],
    look: [G(lt.u, lt.v, 1.6), W(lt.u, 80, 2), W(-28, 58, 5), W(-4, 36, 2), W(8, 40, -4), W(12, 42, -8)] },
];

// ---------------------------------------------------------------------------
// Free walk
// ---------------------------------------------------------------------------
const ring = (points) => points.map(([u, v]) => xz(u, v));
const road = site.ROAD.centerlineB.slice(0, 6), half = site.ROAD.width / 2 + 1;
const roadSide = (k) => road.map((p, i) => { const a = road[Math.max(0, i - 1)], b = road[Math.min(road.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - k * (b[1] - a[1]) / d, p[1] + k * (b[0] - a[0]) / d]; });
/** Ground: the whole plot inside the boundary wall, the apron in front of the gate and the village road beside it. */
const { westB, eastB } = C.gate;
const GROUND = [
  ring(C.polygonB),
  ring([[westB[0] + 0.3, westB[1] - 1.5], [eastB[0] - 0.3, eastB[1] - 1.5], [eastB[0] + 4, gv + 13], [westB[0] - 4, gv + 9]]),
  ring([...roadSide(half), ...roadSide(-half).reverse()]),
];
/** Roof: every walkway and clear strip of the five roof planes, plus the steps between the extension and the main roof. */
const STEPS = { u0: extU - 1.6, u1: extU, v0: X.v1 - 1.2, v1: -HALF_L + 1 };
const ROOF = [...site.walkways().map((w) => w.corners.map(([x, y]) => [x, -y])), ring([[STEPS.u0, STEPS.v0], [STEPS.u1, STEPS.v0], [STEPS.u1, STEPS.v1], [STEPS.u0, STEPS.v1]])];
function roofHeightAt(x, z) {
  const [u, v] = site.p2b(x, -z);
  if (u >= STEPS.u0 - 0.2 && u <= STEPS.u1 + 0.2 && v >= STEPS.v0 && v <= STEPS.v1) { const k = (v - STEPS.v0) / (STEPS.v1 - STEPS.v0); return zExt(STEPS.v0) + k * (zMain(u) - zExt(STEPS.v0)); }
  const h = site.roofZAt(x, -z); return h == null ? NaN : h + 0.04;
}
const [fu0, fv0, fu1, fv1] = hallFloor(site);
const HALL = {
  polygons: [ring([[fu0, fv0], [fu1, fv0], [fu1, fv1], [fu0, fv1]])],
  /** Is this world position under the hall roof, over its floor? */
  contains(p) { const [u, v] = site.p2b(p.x, -p.z); return u > fu0 - 0.5 && u < fu1 + 0.5 && v > fv0 && v < fv1 && p.y < EAVE_Z; },
};
export const WALK_AREAS = {
  ground: GROUND, groundHeightAt: (x, z) => site.groundZAt(x, -z), roof: { polygons: ROOF, heightAt: roofHeightAt }, hall: HALL,
  start: { ground: { at: xz(gu, gv - 4), look: xz(driveU, 90) }, roof: { at: xz(0, -HALF_L + 0.5), look: xz(0, 0) },
    hall: { at: xz(fu1 - 3, 20), look: xz(0, 18) } },
};

/** A box that stands on the ground of its middle; h = height above that ground (or above the shed floor with floor = true). */
function box(u0, v0, u1, v1, h, floor = false) {
  const u = (u0 + u1) / 2, v = (v0 + v1) / 2, c = xz(u, v), z = floor ? 0 : groundZ(u, v);
  return { cx: c[0], cz: c[1], hx: Math.abs(u1 - u0) / 2, hz: Math.abs(v1 - v0) / 2, angle: -site.ROT, y0: z - 1.5, y1: z + h, level: 'ground' };
}
/** A wall of thickness t between two BUILDING-frame points, up to the level top (absolute). */
function wall([au, av], [bu, bv], t, top) {
  const c = xz((au + bu) / 2, (av + bv) / 2);
  return { cx: c[0], cz: c[1], hx: Math.hypot(bu - au, bv - av) / 2, hz: t / 2, angle: -site.ROT + Math.atan2(bv - av, bu - au), y0: -6, y1: top, level: 'ground' };
}
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
/** The outline of a turned or irregular building as walls. */
const outline = (points, h) => points.map((p, i) => { const q = points[(i + 1) % points.length], m = mid(p, q); return wall(p, q, 0.4, groundZ(...m) + h); });
const around = (points, h) => { const u = points.map((p) => p[0]), v = points.map((p) => p[1]); return box(Math.min(...u), Math.min(...v), Math.max(...u), Math.max(...v), h); };
const post = ([u, v], r, h) => box(u - r, v - r, u + r, v + r, h);
const P = B.portico, bp = C.polygonB, items = C.serviceYard.items, posts = [];
for (let v = B.westCanopy.v0; v <= B.westCanopy.v1; v += B.westCanopy.postSpacing) posts.push(post([B.westCanopy.u0, v], 0.12, 3));
/** A thin run on the ground between two BUILDING-frame points, h above the ground of its middle. */
const run = (a, b, t, h) => wall(a, b, t, groundZ(...mid(a, b)) + h);
/** A rectangle of length (along heading, degrees from +v towards +u) by width about a point. */
const turned = ([u, v], deg, len, width, h) => { const a = deg * Math.PI / 180, k = len / 2; return run([u - k * Math.sin(a), v - k * Math.cos(a)], [u + k * Math.sin(a), v + k * Math.cos(a)], width, h); };
const shelter = C.motorcycleShelter, gantry = C.switchyard.gantry;
const shelterPosts = Array.from({ length: 14 }, (_, i) => post(shelter.fromB.map((a, k) => a + (shelter.toB[k] - a) * i / 13), 0.15, 1.9));
// The planting strip along the front wall, with its shrubs and AC units, ends at the south edge of the front lane.
const strip = B.frontWall.plantingStrip;
const [la, lb] = [...C.frontLane.polygonB].sort((a, b) => a[1] - b[1]);
const laneEdge = (u) => la[1] + (u - la[0]) * (lb[1] - la[1]) / (lb[0] - la[0]);
const kerb = [[strip.u0, wallV], [strip.u0, laneEdge(strip.u0)], [strip.u1, laneEdge(strip.u1)], [strip.u1, wallV]];
const SHED = box(B.main.u0, B.main.v0, B.main.u1, B.main.v1, EAVE_Z - 0.1, true);             // main shed, up to the eaves (the roof walk is above)
export const WALK_COLLIDERS = [
  SHED,
  box(B.main.u0, B.main.v1, B.main.u1, B.main.v1 + 0.35, B.frontWall.topZ, true),             // front wall
  box(X.u0, X.v0, X.u1, X.v1, X.lowZ - 0.1, true),                                            // south extension
  box(F.u0, F.v0, F.u1, F.v1, F.ridgeZ, true),                                                // front building with its plinth
  ...P.columns.map((p) => post(p, 0.3, 5)), ...P.flagpoles.map((p) => post(p, 0.2, 3)), ...posts,
  box(P.lowWall.u0, P.lowWall.v - 0.15, P.lowWall.u1, P.lowWall.v + 0.15, P.lowWall.h),
  ...kerb.slice(1).map((b, i) => run(kerb[i], b, 0.1, 1)),
  ...C.boundarySheds.flatMap((s) => outline(s.polygonB, s.h)), ...outline(C.securityRoom.polygonB, C.securityRoom.h),
  around(C.switchyard.equipmentB, 4), post(C.switchyard.transformerAtB, 1.4, 3), post(C.roundTank.at, C.roundTank.r, C.roundTank.h), post(C.mast.at, 0.6, 3),
  ...items.filter((i) => i.kind !== 'scrap').map((i) => around(i.polygon, i.h)), ...items.filter((i) => i.kind === 'scrap').flatMap((i) => outline(i.polygon, i.h)),
  post(C.chimney.at, 1.2, C.chimney.h),
  ...C.vehicles.filter((c) => c.kind !== 'car').map((c) => (c.count ? turned(c.at, 0, c.count * 1.1, 2, 1.3)                  // a row of parked motorcycles
    : turned(c.at, c.headingDeg, c.len ?? 4.4, c.len > 6 ? 2.5 : 1.9, c.len > 6 ? 3 : 1.6))),
  ...site.TREES.map((t) => post([t.u, t.v], 0.3, 3)),
  ...site.INVERTER_STATIONS.map((s) => box(s.u + 0.5 * s.normalB[0], s.v - s.width / 2, s.u, s.v + s.width / 2, 2.6)),
  box(lt.u - lt.size[0] / 2, lt.v - lt.size[1] / 2, lt.u + lt.size[0] / 2, lt.v + lt.size[1] / 2, lt.size[2]),
  ...eastSolids(site).map(([u0, v0, u1, v1, h]) => box(u0, v0, u1, v1, h)),
  ...C.gate.outerWallB.slice(1).map((b, i) => run(C.gate.outerWallB[i], b, 0.3, 2.5)),
  ...shelterPosts,
  turned(gantry.center, 90 - gantry.angleDeg, gantry.length, gantry.width, gantry.topZ),
  box(ladder.u - 0.3, ladder.v - 0.45, ladder.u + 1.1, ladder.v + 0.45, 6.8),
  // boundary wall; the gate opening lies between the last and the first point of the polygon
  ...bp.slice(0, -1).map((a, i) => { const b = bp[i + 1], m = mid(a, b); return wall(a, b, 0.3, Math.max(site.wallTopZ(...m), site.wallTopZ(...a), site.wallTopZ(...b))); }),
];
// The car at the entrance is drawn with the portico; walk/drawn.js takes its outline from the model.
/** For the tour check: the tour walks into the hall, so the solid main shed gives way to its walls. */
export const TOUR_COLLIDERS = [...WALK_COLLIDERS.filter((c) => c !== SHED), ...hallWalls(site).map(([u0, v0, u1, v1, h]) => box(u0, v0, u1, v1, h, true))];
