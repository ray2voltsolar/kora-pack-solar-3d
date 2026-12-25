// ============================================================================
//  SITE DATA — the single source of truth for the 3D model.
//  Kora Pack Private Limited, packaging factory, Chinna Jambada, Vijayapuram Mandal, Chittoor District — rooftop solar PV
// ----------------------------------------------------------------------------
//  TWO FRAMES
//  1. PLAN (true compass): x = East (m), y = North (m), z = Up (m) above the floor of the main shed (= the paving beside it).
//     THE GROUND IS NOT FLAT: groundZ(u, v) gives its level anywhere (see GROUND LEVELS below).
//     Origin = centre of the main shed roof.  three.js WORLD: X = East, Y = Up, Z = South  ->  planToWorld(THREE, x, y, z) = (x, z, -y).
//     Sun, compass, satellite ground, roads, trees and every module corner are in PLAN.
//  2. BUILDING frame: u = across the main shed (towards its east wall), v = along it (towards the front, which faces north), z = Up.
//     Same origin. The long axis points 9.5 deg east of north:  x = u cos(R) + v sin(R),  y = -u sin(R) + v cos(R).
//     Everything on the site is GIVEN in the BUILDING frame (all buildings and the compound are square to the main shed).
//     Helpers: b2p(u, v, z) -> plan [x, y, z];  p2b(x, y) -> [u, v];  buildingFrame(THREE) -> a THREE.Group whose local axes are
//     X = u, Y = up, Z = -v (author parts inside it with bw(THREE, u, v, z)).
//
//  WHERE THE NUMBERS COME FROM
//    * Roof outlines, skylights, yard, walls, roads, trees: satellite imagery of 2026 (see roof-data.js). +-0.5 m on roof edges, +-1.5 m on yard features.
//    * Heights of the main shed: camera fits of the drone frames of the customer's video (+-0.5 m). The video is older than the satellite
//      image: the FRONT BUILDING (2021 to 2023) and the SOUTH EXTENSION (2024 to 2025) were added later. Their heights, the west side, the
//      north sheds, the switchyard, the stack and the ground levels come from a second survey of 25 December 2026 (road views of April 2026,
//      a public video of January 2023, dated satellite captures): `measured` and `estimated` are marked; everything else is `assumed`.
//    * PV layout and stringing: layout-solver.js via tools/build-layout.mjs -> layout-data.js.
//  Pure data + pure maths: NO three.js import, so this also runs under Node.
// ============================================================================
import { CONFIG, MODULE_PRESETS, MOUNTING_PRESETS } from './config.js';
import { ROOF_TRACE_META, CONTEXT_RAW } from './roof-data.js';
import { LAYOUTS, BUILD_INFO } from './layout-data.js';
import { vec, ROT, b2p, p2b, HALF_W, HALF_L, TAN_P, PITCH_DEG, EAVE_Z, RIDGE_Z, EXT, FRONT, ROOF_PLANES, PLANE_IDS, SKYLIGHTS, planePoint, planeLocal, roofZAt, planeOf } from './roof-geometry.js';

export { CONFIG, MODULE_PRESETS, MOUNTING_PRESETS, ROOF_TRACE_META, BUILD_INFO };
export { vec, ROT, b2p, p2b, HALF_W, HALF_L, TAN_P, PITCH_DEG, EAVE_Z, RIDGE_Z, ROOF_PLANES, PLANE_IDS, SKYLIGHTS, planePoint, planeLocal, roofZAt, planeOf };

// ---------------------------------------------------------------------------
// Project / location
// ---------------------------------------------------------------------------
export const PROJECT = {
  customer: 'Kora Pack Private Limited',
  building: 'Packaging factory',
  businessType: 'Packaging factory',
  address: 'Chinna Jambada, Vijayapuram Mandal, Chittoor District, Andhra Pradesh',
  subtitle: 'Packaging factory, Chinna Jambada, Vijayapuram Mandal, Chittoor District',
  preparedBy: 'Ray2Volt Solar',
  systemLabel: '', // filled below from the layout
};

export const SITE = {
  lat: 13.2394, lng: 79.7244, utcOffsetHours: 5.5,
  originGeo: ROOF_TRACE_META.originGeo,          // geographic position of the plan origin (+-3 m)
  center: { x: b2p(0, -5)[0], y: b2p(0, -5)[1] },   // middle of the whole roofscape (main shed + extension + front building), plan
  detailBounds: { minX: -110, maxX: 110, minY: -125, maxY: 165 },
  photoTime: '2026-12-10T10:30',                 // the stills were taken on a clear winter morning with the sun in the south-east (shadows of stills 5 to 8)
};

// ---------------------------------------------------------------------------
// Helpers (pure maths)
// ---------------------------------------------------------------------------
export function planToWorldArray(x, y, z = 0) { return [x, z, -y]; }
export function planToWorld(THREE, x, y, z = 0) { return new THREE.Vector3(x, z, -y); }
/** A THREE.Group whose local axes are the BUILDING frame: local X = u, Y = up, Z = -v. Add it to your group and build inside it. */
export function buildingFrame(THREE) { const g = new THREE.Group(); g.name = 'building-frame'; g.rotation.y = -ROT; return g; }
/** Position inside a buildingFrame() group for BUILDING coordinates (u, v, z). */
export function bw(THREE, u, v, z = 0) { return new THREE.Vector3(u, z, -v); }
/** BUILDING coordinates -> three.js WORLD array [X, Y, Z]. */
export function b2w(u, v, z = 0) { const p = b2p(u, v, z); return [p[0], p[2], -p[1]]; }
/** BUILDING-frame rectangle (u0..u1, v0..v1) -> PLAN polygon [[x,y]..] counter-clockwise. */
export function rectB(u0, v0, u1, v1) { return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => b2p(u, v).slice(0, 2)); }
/** BUILDING-frame polygon [[u,v]..] -> PLAN polygon. */
export function polyB(pts) { return pts.map(([u, v]) => b2p(u, v).slice(0, 2)); }
export function ringArea(r) { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
export function pointInRing(x, y, r) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ---------------------------------------------------------------------------
// BUILDINGS — all coordinates in the BUILDING frame (u, v, z).
// ---------------------------------------------------------------------------
const WALL_U = HALF_W;                                            // 35.0  outer face of the long walls (the eave gutter hangs outside it)
const BAY = CONFIG.mainLength / CONFIG.mainBays;                  // 7.5 m
const bayLines = Array.from({ length: CONFIG.mainBays + 1 }, (_, i) => +(-HALF_L + i * BAY).toFixed(3));
const FI = FRONT.inner;

export const BUILDING = {
  name: 'Kora Pack Private Limited', rotationDeg: CONFIG.rotationDeg,
  roofZ: EAVE_Z, eaveZ: EAVE_Z, ridgeZ: RIDGE_Z, wallTopZ: EAVE_Z - 0.10, pitchDeg: PITCH_DEG,
  heightConfidence: 'Main shed: eave 8.7 m, ridge 12.2 m, pitch 1 in 10 and the front wall level with the ridge, from camera fits of the drone frames (+-0.5 m). South extension: 8.2 m falling south to 6.3 m, measured from road views (+-0.3 m). Front building: plinth, verandah and roof edge estimated from a public video (+-0.4 m); its main roof behind the edge was not seen (assumed).',
  bay: BAY, bayLines,                                               // portal frames at these v
  // --- main production shed (pre-engineered steel building, existing in the customer's video) ---
  main: {
    u0: -WALL_U, u1: WALL_U, v0: -HALF_L, v1: HALF_L,               // outer wall faces
    plinthZ: 3.0,                                                   // plastered masonry wall up to here, ribbed cladding above — from photos 8, 10
    cladding: '#e8e5dc', plinth: '#e3dfd3', trim: '#f4f2ec',        // off-white vertical ribbed sheet; photos 8, 10, 12
    eastWindows: { everyBay: true, w: 0.55, z0: 5.6, z1: 8.2, color: '#2a2d30', note: 'one narrow dark vertical window strip per bay in the upper cladding (photos 7, 8)' },
    eastDoors: [{ v: 20.0, w: 4.5, h: 2.8 }, { v: -30.0, w: 4.5, h: 2.8 }],   // openings under the canopy: the open loading bay between the two rooms (camera fit of photo 8, +-1 m) and one roller shutter further south (assumed). North of the rooms photos 8, 10 and 12 show plain wall
    eastRooms: [{ v0: 25.3, v1: 33.4 }, { v0: 6.5, v1: 14.7 }],          // rooms built out under the canopy to its edge — camera fit of photo 8, +-1 m
    downpipes: 'one per bay on both long walls (dots at the eave on the satellite image)',
  },
  roof: {
    u0: -HALF_W, u1: HALF_W, v0: -HALF_L, v1: HALF_L, ridgeU: 0, pitchDeg: PITCH_DEG, pitchRatio: TAN_P, eaveZ: EAVE_Z, ridgeZ: RIDGE_Z,
    sheet: { profile: 'trapezoidal', ribPitch: 0.25, ribHeight: 0.030, east: '#c9c9c3', west: '#b9bab6', underside: '#d8d8d4',
      note: 'weathered light-grey colour-coated sheet, ribs run up the slope; in the video it is nearly white, on the 2026 satellite image the west slope reads a little darker' },
    ridgeCapWidth: 0.6, gutter: { width: CONFIG.eaveGutter, depth: 0.25, color: '#d9d9d5' },
    westEaveStrip: { u0: -HALF_W - CONFIG.eaveGutter - CONFIG.westEaveStrip, u1: -HALF_W - CONFIG.eaveGutter, z: EAVE_Z - 0.35, color: '#f1f0ea', superseded: true, note: 'SUPERSEDED, do not build: the white strip outside the west eave on the satellite image is the west canopy (BUILDING.westCanopy)' },
  },
  // --- front (north) wall: flat-topped, higher than the roof, hides the gable (photos 1, 2, 8, 10, 12) ---
  frontWall: {
    v: HALF_L, thickness: 0.35, topZ: CONFIG.parapetTopZ, u0: -HALF_W, u1: HALF_W,
    returnDepth: 0.9,                                               // the high front wall turns the corners by about this much (photos 10, 12) — from photos
    white: { u0: 5.5, u1: HALF_W, color: '#ecebe6', windows: [{ u: 30.6, w: 0.8, z0: 6.0, z1: 9.0 }, { u: 13.5, w: 0.8, z0: 5.0, z1: 7.9 }, { u: 9.8, w: 0.8, z0: 3.9, z1: 6.2 }], note: 'eastern 30 m: off-white panels with narrow dark vertical windows (photo 8)' },
    darkStrip: { u0: 7.2, u1: 8.0, color: '#2b2e33', note: 'full-height dark vertical strip where the white part ends (photo 8)' },
    dark: { u0: -HALF_W, u1: 5.5, z0: 5.3, z1: CONFIG.parapetTopZ, color: '#2f3237', note: 'western 41 m: dark grey cladding band above' },
    bays: { u0: -HALF_W, u1: 5.5, count: 5, z1: 5.3, color: '#f0efea', pier: '#2f3237', note: 'five large white panelled bays between dark piers below the band (photos 1, 2)' },
    acUnits: { u0: -33, u1: 18, v: HALF_L + 0.75, spacing: 2.6, note: 'row of AC outdoor units on the ground along the front wall (photo 11)' },
    plantingStrip: { u0: -35, u1: 20.5, v0: HALF_L + 0.4, v1: HALF_L + 3.2 },
  },
  // --- name sign on the front wall, top left as seen from the forecourt (photos 9, 14). No lion mark. ---
  sign: { u0: 28.2, u1: 34.3, z0: 9.3, z1: 12.1, v: HALF_L + 0.42, panel: '#2a2c3d',
    lines: [{ text: 'KORA', color: '#d7262b' }, { text: 'PACK', color: '#ffffff' }, { text: 'voion', color: '#f0a51e' }],
    note: 'dark navy-grey panel with KORA in red, PACK in white and voion in orange-yellow, bold sans-serif capitals for the first two; the lion mark of the original is left out' },
  // --- entrance portico at the north-east corner: thin white slab with upstand beams on dark columns (photos 8, 10, 12, 13) ---
  // Camera fits of photos 8, 10, 12, 13 and 15 against the front wall (+-0.2 m). It is a ribbed sheet roof on seven steel beams and slim posts, not a slab.
  portico: { u0: 20.85, u1: 34.3, v0: HALF_L, v1: HALF_L + 10.55, topZ: 4.42, fall: 0.0275, slab: 0.30, beams: 7, beamH: 0.24, soffit: '#e9e7df', column: '#2d2f33',
    columns: Array.from({ length: 7 }, (_, i) => [20.95 + i * 13.25 / 6, HALF_L + 10.325]),
    lowWall: { u0: 20.4, u1: 35.35, v0: HALF_L + 10.2, v1: HALF_L + 10.45, v: HALF_L + 10.325, h: 2.08, color: '#f2f1ec', text: 'KORA PACK PRIVATE LIMITED' },
    flagpoles: [24.6, 27.9, 31.2].map((u) => [u, HALF_L + 11.6]), flagpoleH: 10.1,
    reception: { u0: 28.78, u1: 34.24, z1: 3.17, note: 'glass reception front with a dark frame under the portico (outside of the frame), a stair visible behind it (photos 13, 15, 16)' } },
  // --- continuous loading canopy along the whole east wall (photos 8, 10, 12; 4.6 m deep on the satellite image) ---
  eastCanopy: { u0: WALL_U, u1: 39.6, v0: -HALF_L, v1: HALF_L, zWall: 4.7, zOuter: 4.0, fascia: 0.55, color: '#eeede8',
    note: 'white sheet canopy sloping outwards with a curved (bull-nose) fascia, cantilevered on brackets at every bay; rain-water downpipes below' },
  // --- west (service) side, road views of April 2026: a white curved canopy along the whole wall and two lower lean-tos outside it ---
  westCanopy: { u0: -WALL_U - 3.0, u1: -WALL_U, v0: -HALF_L, v1: HALF_L, zWall: 4.15, zOuter: 3.4, postSpacing: BAY, color: '#e9e7df', assumed: false,
    box: { v0: 22.8, v1: 30.4, w: 2.0, h: 1.5, color: '#a9aba8', note: 'raised grey sheet box on the canopy (about 1.5 m high in the road view)' },
    note: 'white ribbed sheet canopy about 3 m deep along the whole west wall (2.8 m on the satellite image, 3.4 m in the road view), 4.0 to 4.3 m at the wall, curved (bull-nose) lower edge at 3.4 m; large pale pipes lie on it with bends over the edge — heights estimated' },
  westLeanTos: [
    { id: 'LT-N', u0: -41.7, u1: -WALL_U - 3.0, v0: -15, v1: 46, z: 2.8, color: '#a7a9a6', note: 'north lean-to: flat grey sheet below the canopy, its front partly closed — height assumed' },
    { id: 'LT-S', u0: -42.3, u1: -WALL_U - 3.0, v0: -59, v1: -32, z: 2.8, color: '#c3c3bd', note: 'south lean-to: mixed white and grey sheet — height assumed' },
  ],                                                                // between them (v -32 to -15) there is the canopy only
  westWall: { louvre: { z0: 6.85, z1: 7.85, none: [-37, -15] }, windows: { everyBay: true, w: 0.9, z0: 4.3, z1: 6.8, color: '#4a3a2c', replacedV: 11.25 }, downpipes: 'one per bay',   // scaled on the road view between the eave and the canopy, +-0.15 m; `replacedV`: the bay (v 7.5..15) whose strip is pale sheet; no louvres between v -37 and -15
    north: 'at the north end, under the canopy: a white wall with a row of small square dark openings and a dark doorway at the corner',
    note: 'white ribbed sheet with a louvre band under the eave, one dark brown window strip per bay (one replaced by pale sheet) and a downpipe per bay — road views of April 2026' },
  westLeanTo: null,                                                 // set below: the first contract's name for the west canopy (same object as westCanopy)
  // --- south extension (not in the video; built between March 2024 and September 2025; roof from the satellite image, heights from road views) ---
  ext: { u0: EXT.u0, u1: EXT.u1, v0: EXT.v0, v1: EXT.v1, lowZ: EXT.lowZ, highZ: EXT.highZ, pitchDeg: EXT.pitchDeg, assumed: false,
    sheet: '#dedcd4', cladding: '#ecebe6', flashing: '#f4f3ee', plinthZ: 1.0, eastSideOpen: true, doors: [],
    westWall: { cladding: '#ecebe6', louvre: { z0: 3.6, z1: 5.2, tiers: 2, v0: -84.5, v1: -70.5 }, note: 'white vertical ribbed sheet with white flashing along the sloping top and a two-tier louvre band at mid height' },
    southWall: { claddingWest: '#c9cac6', patchwork: ['#b9bab6', '#e4e2da', '#a9aaa6'], louvre: { z0: 3.2, z1: 4.0 }, lightGreyM: 9, louvreFromM: 9, louvreToM: 40, note: 'light grey ribbed sheet for the western 9 m, then a patchwork of weathered grey and white sheets with one louvre band from 9 to 40 m from the west corner (perspective reading of the road view); no windows. The boundary wall stands 1.5 m south of it' },
    note: 'extension across the whole south gable, single slope falling south: flashing 8.3 m at the main shed and 6.4 m at the south eave in four road views (sheet 8.2 to 6.3 m, 4.1 deg) — measured. The east side cannot be seen from any road: it is taken as open towards the lorry yard (steel columns, no cladding) — assumed' },
  // --- front building (not in the video; built between June 2021 and January 2023) ---
  front: { u0: FRONT.u0, u1: FRONT.u1, v0: FRONT.v0, v1: FRONT.v1, eaveZ: FRONT.eaveZ, ridgeZ: FRONT.ridgeZ, ridgeU: FRONT.ridgeU, fasciaTopZ: FRONT.fasciaTopZ, pitchDeg: FRONT.pitchDeg, floors: 1, assumed: true,
    baseZ: FRONT.baseZ, plinth: { h: 1.0, color: '#f1f0ec', bank: 'bank of rounded brown stones along the south side, plain earth slope on the east, black-and-white kerb' },
    verandah: { depth: FRONT.fascia, edgeTopZ: FRONT.fasciaTopZ, soffitZ: FRONT.edgeSoffitZ, innerZ: FRONT.verandahInnerZ, edge: 'white ribbed sheet curving down (bull-nose) all round',
      post: '#27314d', postSize: 0.15, postSpacing: 5.0, postInset: FRONT.fascia, beam: '#2b2f3a', ceiling: '#dcdcd6', note: 'dark-blue square posts on the WALL line (2 m in), the roof carried 2 m beyond them on dark cantilever beams with a diagonal at each corner, flat pale ceiling (all four frames of the January 2023 video)' },
    sheet: { u0: FI.u0, u1: FI.u1, v0: FI.v0, v1: FI.v1, color: '#e6e4dc' }, wall: '#c8c9c5', band: '#c8c9c5',
    openings: { window: '#f4f4f0', door: '#3a2a20', east: 'white two-pane windows and dark brown doors alternate (three windows and at least three doors)', south: 'blank near the south-east corner, then two windows further west; two AC outdoor units on stands on the stone bank against the plinth near its west end', north: 'not seen', west: 'not seen' },
    note: 'single storey on a white plinth 1 m high with a verandah about 2 m deep; smooth pale grey-white wall panels with visible joints; white ribbed sheet roof that curves down at the edge (NO raised fascia and NO dark band). Plinth, roof-edge and verandah heights estimated from a public video of January 2023 (+-0.4 m). The main roof inside the 2 m line (taken 0.3 m above the verandah roof, low gable falling east and west at 1 in 30) was not seen — assumed' },
};

// ---------------------------------------------------------------------------
// ROOF outline for engine code that wants polygons (plan, CCW, no holes) and the per-plane report blocks
// ---------------------------------------------------------------------------
export const ROOF = {
  polygons: [
    { id: 'MAIN', outer: rectB(-HALF_W, -HALF_L, HALF_W, HALF_L), holes: [] },
    { id: 'EXT', outer: rectB(EXT.u0, EXT.v0, EXT.u1, EXT.v1), holes: [] },
    { id: 'FRONT', outer: rectB(FI.u0, FI.v0, FI.u1, FI.v1), holes: [] },
  ],
  z: EAVE_Z, ridgeZ: RIDGE_Z,
  grossAreaM2: PLANE_IDS.reduce((a, id) => a + ROOF_PLANES[id].areaM2, 0),
};
BUILDING.westLeanTo = BUILDING.westCanopy;
const PLANE_STYLE = { E: '#d98a1f', W: '#2f7fd0', S: '#2fa36b', FE: '#a05ad0', FW: '#d05a9a' };
export const BLOCKS = Object.fromEntries(PLANE_IDS.map((id) => {
  const P = ROOF_PLANES[id];
  return [id, { id, name: P.name, short: P.short, color: PLANE_STYLE[id], polygon: P.corners.map((c) => [c[0], c[1]]), azimuthDeg: P.azimuthDeg, tiltDeg: P.tiltDeg, areaM2: P.areaM2,
    center: planePoint(P, P.width / 2, P.length / 2), assumed: !!P.assumed }];
}));
export function blockOf(x, y) { return planeOf(x, y); }

/**
 * Things that stand above a module roof and can shade it. Boxes in the BUILDING frame (z above ground; `polygon` = plan footprint).
 * The roofs themselves shade each other too (the main shed's south gable stands 0.5 to 4.0 m above the extension roof): use
 * shadingSolids() for the complete list.
 */
const box = (id, type, u0, v0, u1, v1, z0, zTop, note) => ({ id, type, u0, v0, u1, v1, z0, zTop, h: zTop - z0, polygon: rectB(u0, v0, u1, v1), note });
const CH = CONTEXT_RAW.chimney, WT = CONTEXT_RAW.waterTower;
export const OBSTACLES = [
  box('FRONT-WALL', 'parapet', -HALF_W, HALF_L, HALF_W, HALF_L + 0.35, 0, CONFIG.parapetTopZ, 'front wall: 3.6 m above the eaves, level with the ridge, across the north end of the main roof'),
  box('FRONT-RETURN-E', 'parapet', WALL_U - 0.35, HALF_L - 0.9, WALL_U, HALF_L, 0, CONFIG.parapetTopZ, 'east return of the front wall'),
  box('FRONT-RETURN-W', 'parapet', -WALL_U, HALF_L - 0.9, -WALL_U + 0.35, HALF_L, 0, CONFIG.parapetTopZ, 'west return of the front wall'),
  box('CHIMNEY', 'chimney', CH.at[0] - CH.d / 2, CH.at[1] - CH.d / 2, CH.at[0] + CH.d / 2, CH.at[1] + CH.d / 2, 0, CH.h, 'steel boiler stack beside the north-east corner of the extension — 30 to 31 m, measured from four road views (+-2 m)'),
  box('WATER-TOWER', 'tank', WT.at[0] - WT.r, WT.at[1] - WT.r, WT.at[0] + WT.r, WT.at[1] + WT.r, 0, WT.h, 'overhead water tank north of the road — height assumed'),
];
/**
 * Every solid that can cast a shadow on a module, for the shading study (Node and browser): boxes {u0,v0,u1,v1,z0,z1} and
 * `wedges` (roof prisms given by their top surface function). Trees are in TREES.
 */
export function shadingSolids() {
  return {
    boxes: OBSTACLES.map((o) => ({ id: o.id, u0: o.u0, v0: o.v0, u1: o.u1, v1: o.v1, z0: o.z0, z1: o.zTop })),
    roofs: [
      { id: 'MAIN', u0: -HALF_W, u1: HALF_W, v0: -HALF_L, v1: HALF_L, zAt: (u) => RIDGE_Z - Math.abs(u) * TAN_P },
      { id: 'EXT', u0: EXT.u0, u1: EXT.u1, v0: EXT.v0, v1: EXT.v1, zAt: (u, v) => EXT.lowZ + (v - EXT.v0) * EXT.pitchRatio },
      { id: 'FRONT', u0: FRONT.u0, u1: FRONT.u1, v0: FRONT.v0, v1: FRONT.v1, zAt: (u, v) => ((u < FI.u0 || u > FI.u1 || v < FI.v0 || v > FI.v1) ? FRONT.verandahInnerZ : FRONT.ridgeZ - Math.abs(u - FRONT.ridgeU) * FRONT.pitchRatio) },
    ],
  };
}

// ---------------------------------------------------------------------------
// SURROUNDINGS — given in the BUILDING frame as read off the satellite image (`...B`), with PLAN copies for the engine.
// ---------------------------------------------------------------------------
const C = CONTEXT_RAW;
const line = (d) => ({ ...d, centerlineB: d.centerline, centerline: polyB(d.centerline) });
export const ROAD = line(C.road);                                   // village road: {name, width, centerline (plan), centerlineB}
export const SIDE_ROAD = line(C.roadNorth);                         // branch to the north at the junction opposite the gate
export const TRACK = line(C.track);                                 // earth track south of the plot
export const TREES = C.trees.map((t) => ({ ...t, u: t.at[0], v: t.at[1], x: b2p(...t.at)[0], y: b2p(...t.at)[1], note: t.inside ? 'inside the compound' : 'outside the compound' }));   // heights assumed (h above the ground at the tree: add groundZ(u, v))
export const NEIGHBOURS = [{ id: 'OUT-1', polygon: polyB(C.outbuilding.polygon), polygonB: C.outbuilding.polygon, h: C.outbuilding.h, kind: 'shed', note: C.outbuilding.note }];
const P2 = (o) => ({ ...o, polygonB: o.polygon, polygon: polyB(o.polygon) });
// ---------------------------------------------------------------------------
// GROUND LEVELS (m above the floor of the main shed) — estimated from road-view altitudes, +-1 m; the fall on the east side is assumed.
//   The land falls from north to south. The shed, the extension and the yards beside them stand on one level platform (0).
//   * Outside the boundary wall the ground follows the road profile LEVELS.profile (by v): +2.7 m along the north boundary, +1.4 m at
//     the west gate, 0 near v = 23, -2.8 m at the south-west yard, -4.4 m at the south-west corner. Where it is below the platform it
//     is banked up against the wall (55 % of the difference at the wall foot, the full difference 12 m away).
//   * Inside the wall the ground is 0 everywhere south of v = 72; north of that it rises to meet the road at the north boundary and at
//     the main gate (the driveway climbs about 2.7 m from the forecourt to the gate), and the front lane climbs 1.4 m to the west gate.
//   * The boundary wall takes up the difference (it retains the yard on the west and south): wallTopZ().
//   groundZ(u, v) is the ONE function everything on the ground uses: terrain, paving, walls, gates, sheds, trees, vehicles, walk paths.
// ---------------------------------------------------------------------------
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const LEVELS = { profile: C.levels.profile, platformNorthV: 72, meetRoadV: 118, bank: { atWall: 0.55, width: 12 }, wall: { above: C.boundary.height, parapet: 1.0 },
  westGateRamp: { u0: -38, u1: C.gateWest.at[0], v0: 58, v1: 73, feather: 6 }, estimated: true, note: C.levels.note };
/** Level of the road and the open land at v (the natural fall of the site). */
export function roadZ(v) {
  const p = LEVELS.profile; if (v <= p[0][0]) return p[0][1]; if (v >= p[p.length - 1][0]) return p[p.length - 1][1];
  let i = 1; while (p[i][0] < v) i++; const a = p[i - 1], b = p[i]; return a[1] + (b[1] - a[1]) * (v - a[0]) / (b[0] - a[0]);
}
const BOUNDARY_B = C.boundary.points;
/** Is the BUILDING-frame point inside the boundary wall? */
export function insideCompound(u, v) { return pointInRing(u, v, BOUNDARY_B); }
function distToBoundary(u, v) {
  let d = Infinity;
  for (let i = 0; i < BOUNDARY_B.length; i++) { const a = BOUNDARY_B[i], b = BOUNDARY_B[(i + 1) % BOUNDARY_B.length], ex = b[0] - a[0], ey = b[1] - a[1];
    const k = Math.min(1, Math.max(0, ((u - a[0]) * ex + (v - a[1]) * ey) / (ex * ex + ey * ey))); d = Math.min(d, Math.hypot(u - a[0] - k * ex, v - a[1] - k * ey)); }
  return d;
}
/** Ground level of the yard at (u, v), as if the point were inside the wall. */
export function yardZ(u, v) {
  const n = roadZ(v); if (n <= 0) return 0;
  const r = LEVELS.westGateRamp, ramp = smooth(r.u0, r.u1, u) * smooth(r.v0 - r.feather, r.v0, v) * (1 - smooth(r.v1, r.v1 + r.feather, v));
  return n * Math.max(smooth(LEVELS.platformNorthV, LEVELS.meetRoadV, v), ramp);
}
/** Ground level outside the wall at (u, v), `d` metres from the wall (default: far from it). */
export function outsideZ(u, v, d = Infinity) { const n = roadZ(v); return n >= 0 ? n : n * (LEVELS.bank.atWall + (1 - LEVELS.bank.atWall) * smooth(0, LEVELS.bank.width, d)); }
/** GROUND LEVEL at a BUILDING-frame point: the yard inside the boundary wall, the natural ground outside it. */
export function groundZ(u, v) { return insideCompound(u, v) ? yardZ(u, v) : outsideZ(u, v, distToBoundary(u, v)); }
/** The same for a PLAN point. */
export function groundZAt(x, y) { const [u, v] = p2b(x, y); return groundZ(u, v); }
/** BUILDING coordinates -> WORLD array [X, Y, Z] standing `h` metres above the ground at that point. */
export function b2g(u, v, h = 0) { return b2w(u, v, groundZ(u, v) + h); }
/** Top of the boundary wall at a point ON the wall line: 2.5 m above the outside ground, and at least 1.0 m above the yard where it retains it. */
export function wallTopZ(u, v) { return Math.max(outsideZ(u, v, 0) + LEVELS.wall.above, yardZ(u, v) + LEVELS.wall.parapet); }
/** Foot of the boundary wall (lowest ground on either side) at a point on the wall line. */
export function wallFootZ(u, v) { return Math.min(outsideZ(u, v, 0), yardZ(u, v)); }

{ const o = OBSTACLES.find((q) => q.id === 'WATER-TOWER'), g0 = groundZ(WT.at[0], WT.at[1]); o.z0 += g0; o.zTop += g0; }   // the water tower stands on the higher ground north of the road

export const COMPOUND = {
  polygonB: C.boundary.points, polygon: polyB(C.boundary.points),   // the whole plot inside the boundary wall
  wall: { height: C.boundary.height, color: '#f1efe9', block: '#9c9a92', blockNew: '#cfcabb', note: C.boundary.note,
    north: 'the road-side walls of the two boundary sheds and of the security room ARE the boundary there: build no second wall behind them',
    finish: 'white plaster along the north and east sides (v > 60 on the west side: grey plaster, then bare block at the switchyard); grey block with concrete posts, raised with paler blocks, along the rest of the west side and the south side',
    levels: 'top = wallTopZ(u, v), foot = wallFootZ(u, v): the wall is a retaining wall where the yard is higher than the land outside' },
  gate: { westB: C.gate.west, eastB: C.gate.east, west: b2p(...C.gate.west).slice(0, 2), east: b2p(...C.gate.east).slice(0, 2), height: C.gate.h, color: C.gate.colour, outerWallB: C.gate.outerWall, note: C.gate.note },
  gateWest: { atB: C.gateWest.at, width: C.gateWest.width, v0: C.gateWest.at[1] - C.gateWest.width / 2, v1: C.gateWest.at[1] + C.gateWest.width / 2, height: C.gateWest.h, color: C.gateWest.colour, assumedWidth: true, note: C.gateWest.note },
  securityRoom: P2(C.securityRoom), boundarySheds: C.boundarySheds.map(P2), roundTank: C.roundTank, mast: { ...C.mast, assumed: true },
  motorcycleShelter: (() => { const m = C.motorcycleShelter, [a, b] = [m.from, m.to], L = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L;   // n points from its road-side edge back to the boundary wall
    const polygonB = [a, b, [b[0] + nx * m.depth, b[1] + ny * m.depth], [a[0] + nx * m.depth, a[1] + ny * m.depth]];
    return { ...m, fromB: a, toB: b, length: L, polygonB, polygon: polyB(polygonB) }; })(),
  driveway: P2(C.driveway), openStrip: P2(C.openStrip), frontLane: P2(C.frontLane), eastKerbStrip: P2(C.eastKerbStrip), eastYard: P2(C.eastYard), sheetStack: P2(C.sheetStack),
  lawn: P2(C.lawn), westLane: P2(C.westLane), serviceYard: { ...P2(C.serviceYard), padB: C.serviceYard.pad, pad: polyB(C.serviceYard.pad) },
  switchyard: { ...P2(C.switchyard), equipmentB: C.switchyard.equipment, transformerAtB: C.switchyard.transformerAt, fence: false },
  palmsB: C.palms, vehicles: C.vehicles, chimney: C.chimney, waterTower: C.waterTower,
  apronEast: { polygonB: [[WALL_U, -HALF_L], [44.7 - 2.7, -HALF_L], [44.7 - 2.7, HALF_L], [WALL_U, HALF_L]], note: 'concrete apron under and beside the east canopy' },
  forecourt: { polygonB: [[18.3, HALF_L], [43.4, HALF_L], [43.4, HALF_L + 12.9], [18.3, HALF_L + 12.9]], note: 'paved forecourt under and around the portico (photos 10, 12); it ends 2.5 m short of the front building, with a kerb and an earth margin beyond' },
};
export const SURROUNDINGS = { note: C.surroundings };

// ---------------------------------------------------------------------------
// MODULE, MOUNTING, LAYOUT
// ---------------------------------------------------------------------------
export const VARIANT = { m: CONFIG.modulePreset, t: CONFIG.mountingPreset, key: `${CONFIG.modulePreset}|${CONFIG.mountingPreset}` };
export const VARIANT_KEYS = [VARIANT.key];
export const MODULE = { ...MODULE_PRESETS[VARIANT.m], model: MODULE_PRESETS[VARIANT.m].label, frame: { width: MODULE_PRESETS[VARIANT.m].frameWidth, color: '#c9ccd0' } };
export const MOUNTING = { ...MOUNTING_PRESETS[VARIANT.t], gap: CONFIG.moduleGap, moduleUnderside: CONFIG.moduleUnderside, walkway: CONFIG.walkway, crossWalkway: CONFIG.crossWalkway,
  bySurface: { sheet: 'Flush on the metal sheet: aluminium mini-rails on the sheet crests, mid and end clamps' } };
export const LAYOUT = LAYOUTS[VARIANT.key];
export const CAPACITY_STUDY = [];
export const TABLES = [];

let _modules = null;
/**
 * Every PV module, in stringing order (instance i of the module mesh = module i):
 * { index, id:'M0001', plane:'E'|'W'|'S'|'FE'|'FW', block (= plane), o:'L'|'P' (landscape: long side along the eave; portrait: long side up the slope),
 *   group, fireBlock, row, col, corners:[4 x plan xyz] top-glass corners in the order eave-left, eave-right, high-right, high-left (left/right along plane.u),
 *   center:[x,y,z], u (unit, along the eave), v (unit, up-slope), n (unit normal), sizeU (m along u), sizeV (m along v),
 *   string:'S001', stringIndex, mppt, inverter:'INV-01', station, tiltDeg, azimuthDeg, wp }
 */
export function computeLayout() {
  if (_modules) return _modules;
  const top = MOUNTING.moduleUnderside + MODULE.thickness, out = [];
  const strOf = new Array(LAYOUT.order.length); for (const st of LAYOUT.strings) for (let k = 0; k < st.modules; k++) strOf[st.first + k] = st;
  const stationOf = Object.fromEntries(LAYOUT.inverters.map((v) => [v.id, v.station]));
  LAYOUT.order.forEach((q, i) => {
    const [pid, s0, t0, o, group, fireBlock, row, col] = q; const plane = ROOF_PLANES[pid];
    const sizeU = o === 'L' ? MODULE.length : MODULE.width, sizeV = o === 'L' ? MODULE.width : MODULE.length, s1 = s0 + sizeU, t1 = t0 + sizeV;
    const st = strOf[i];
    out.push({ index: i, id: `M${String(i + 1).padStart(4, '0')}`, plane: pid, block: pid, o, group, fireBlock, row, col, s0, s1, t0, t1,
      corners: [planePoint(plane, s0, t0, top), planePoint(plane, s1, t0, top), planePoint(plane, s1, t1, top), planePoint(plane, s0, t1, top)],
      center: planePoint(plane, (s0 + s1) / 2, (t0 + t1) / 2, top), u: plane.u, v: plane.v, n: plane.n, sizeU, sizeV,
      string: st.id, stringIndex: st.index, mppt: st.mppt, inverter: st.inverter, station: stationOf[st.inverter], tiltDeg: plane.tiltDeg, azimuthDeg: plane.azimuthDeg, wp: MODULE.wp });
  });
  _modules = out; return out;
}
/**
 * Walkways of every plane as plane-local rectangles {plane, kind, s0, s1, t0, t1, corners (plan, on the sheet)}:
 * kind 'clean' = 0.5 m cleaning walkway between row groups; 'cross' = 1.0 m fire and access route across the slope;
 * 'edge' = the clear strips along the eave, the top and both ends (the ridge strips of E and W together form the 1.0 m spine route).
 */
export function walkways() {
  const out = [];
  for (const id of PLANE_IDS) {
    const P = ROOF_PLANES[id], L = LAYOUT.planes[id], sb = L.setback;
    const rect = (kind, s0, s1, t0, t1) => out.push({ plane: id, kind, s0, s1, t0, t1, corners: [planePoint(P, s0, t0), planePoint(P, s1, t0), planePoint(P, s1, t1), planePoint(P, s0, t1)] });
    for (const w of L.walkways) rect('clean', sb.start, P.width - sb.end, w.t0, w.t1);
    for (const c of L.cross) rect('cross', c.s0, c.s1, 0, P.length);
    rect('edge', 0, P.width, 0, sb.eave); rect('edge', 0, P.width, L.usedT, P.length); rect('edge', 0, sb.start, 0, P.length); rect('edge', P.width - sb.end, P.width, 0, P.length);
  }
  return out;
}

// ---------------------------------------------------------------------------
// ELECTRICAL AND BALANCE OF SYSTEM — every position and route below is ASSUMED (to be fixed at the detailed survey)
// ---------------------------------------------------------------------------
/** [{id:'S001', index, plane, inverter, mppt (input number on its inverter, 1 to 9), mpptStrings (1, or 2 where two strings of the same plane and length share the input), modules (19; 16 on the front building), first (index of its first module), vocStcV, vocColdV, vmpV, impA, iscA, kwp, u, v (centroid)}] */
export const STRINGS = LAYOUT.strings;
/** [{id:'INV-01', kw:125, station, strings, mppts (inputs used, at most 9), mpptDoubled (inputs with two strings), modules, dcKwp, dcAc, perPlane:{E:..}, stage}] */
export const INVERTERS = LAYOUT.inverters;
/** First stage of at most 500 kW AC (report and data file only; NOT shown in the interface). */
export const STAGE1 = LAYOUT.stage1;

const pt = (u, v, z) => ({ u, v, z, p: b2p(u, v, z) });
const zMain = (u) => RIDGE_Z - Math.abs(u) * TAN_P, zExt = (v) => EXT.lowZ + (v - EXT.v0) * EXT.pitchRatio;
const invOf = (st) => INVERTERS.filter((v) => v.station === st).map((v) => v.id);
const crossV = (i) => { const e = LAYOUT.planes.E.cross[i], w = LAYOUT.planes.W.cross[1 - i]; return +(((e.s0 + e.s1) / 2 - HALF_L + HALF_L - (w.s0 + w.s1) / 2) / 2).toFixed(2); };
const CROSS_V = { S: crossV(0), N: crossV(1) };                    // the two cross routes of the main roof (the east and west planes agree within 0.5 m)
/**
 * Inverter stations: wall-mounted rows of 125 kW string inverters with their AC combiner panel, in shade, at the edge of the building.
 * x, y = plan position of the centre of the equipment wall; normal = direction the equipment faces (plan); u, v, z = BUILDING frame, z = floor level.
 */
const station = (id, wall, u, v, normalB, where) => { const ids = invOf(id); return { id, wall, inverters: ids, assumed: true, u, v, z: 0, x: b2p(u, v)[0], y: b2p(u, v)[1], normal: b2p(...normalB).slice(0, 2), normalB,
  width: Math.max(2.4, ids.length * 1.62 + 1.2), frontClearM: 1.2, mountZ: 1.1,
  equipment: [`${ids.length} × 125 kW string inverter${ids.length > 1 ? 's' : ''}`, 'AC combiner panel with isolator', 'data logger', 'fire extinguishers', 'safety signage'], where }; };
export const INVERTER_STATIONS = [
  station('ST-1', 'ext-W', EXT.u0 - 0.05, -66.0, [-1, 0], 'west wall of the south extension, in the service yard'),
  station('ST-2', 'main-W', -WALL_U - 0.05, CROSS_V.S, [-1, 0], 'west wall of the main shed, under the lean-to, below the southern cross route'),
  station('ST-3', 'main-W', -WALL_U - 0.05, CROSS_V.N, [-1, 0], 'west wall of the main shed, under the lean-to, below the northern cross route'),
  station('ST-4', 'main-E', WALL_U + 0.05, 55.0, [1, 0], 'east wall of the main shed near the front, under the loading canopy'),
].filter((s) => s.inverters.length);
/** Everything else of the balance of system. Routes are polylines of BUILDING-frame points {u, v, z, p:[plan xyz]} (z = centre line of the tray or cable). */
export const BOS = (() => {
  const T = 0.16;                                                    // tray centre line above the sheet crest
  const ridgeW = (v) => pt(-0.25, v, zMain(0.25) + T), eaveW = (v) => pt(-HALF_W + 0.35, v, zMain(HALF_W - 0.35) + T), eaveE = (v) => pt(HALF_W - 0.35, v, zMain(HALF_W - 0.35) + T);
  const vS = -HALF_L + 0.3, vN = HALF_L - 0.45;                      // in the gable strips, clear of the walking line
  // from the main roof over the eave gutter to the wall below it: out past the gutter, down, back to the wall (sign: -1 west, +1 east)
  const overGutter = (sign, v) => [pt(sign * (HALF_W + 0.72), v, zMain(HALF_W - 0.35) + T - 0.03), pt(sign * (HALF_W + 0.72), v, EAVE_Z - 0.31), pt(sign * (WALL_U + 0.12), v, EAVE_Z - 0.61)];
  const crossTray = (id, v, st) => ({ id, serves: st, width: 0.20, note: 'lidded tray along the south edge of the cross route, both slopes, down the west wall to the station',
    route: [eaveE(v - 0.35), pt(0.25, v - 0.35, zMain(0.25) + T), ridgeW(v - 0.35), eaveW(v - 0.35), ...overGutter(-1, v - 0.35), pt(-WALL_U - 0.12, v - 0.35, 2.6)] });
  const LTP = pt(-33.6, 79.2, 0);                                     // main LT panel beside the switchyard
  return {
    dcTrays: [
      { id: 'DC-1', serves: 'ST-1', width: 0.20, note: 'south gable strip of the main roof and the west edge of the extension roof, down the extension wall to the station',
        route: [eaveE(vS), pt(0, vS, RIDGE_Z + T), eaveW(vS),
          // square over the gable edge of the main roof, down to the extension, then west along its top strip
          pt(-HALF_W + 0.35, -HALF_L - 0.12, zMain(HALF_W - 0.35) + T - 0.015), pt(-HALF_W + 0.35, -HALF_L - 0.62, zExt(EXT.v1 - 0.4) + T), pt(-HALF_W + 0.35, EXT.v1 - 0.4, zExt(EXT.v1 - 0.4) + T), pt(EXT.u0 + 0.35, EXT.v1 - 0.4, zExt(EXT.v1 - 0.4) + T), pt(EXT.u0 + 0.35, -66.0, zExt(-66.0) + T), pt(EXT.u0 - 0.12, -66.0, zExt(-66.0) - 0.3), pt(EXT.u0 - 0.12, -66.0, 2.6)] },
      { id: 'DC-1S', serves: 'ST-1', width: 0.15, note: 'along the top strip of the extension roof to the west edge',
        route: [pt(EXT.u1 - 1.0, EXT.v1 - 0.4, EXT.highZ - 0.04 + T), pt(-HALF_W + 0.46, EXT.v1 - 0.4, EXT.highZ - 0.04 + T)] },   // ends where it joins DC-1
      crossTray('DC-2', CROSS_V.S, 'ST-2'), crossTray('DC-3', CROSS_V.N, 'ST-3'),
      { id: 'DC-4', serves: 'ST-4', width: 0.15, note: 'north end strip of the east slope to the east eave, down the wall under the canopy',
        route: [pt(1.0, vN, zMain(1.0) + T), eaveE(vN), pt(HALF_W - 0.35, 55.0, zMain(HALF_W - 0.35) + T), ...overGutter(1, 55.0), pt(WALL_U + 0.12, 55.0, 2.6)] },
      { id: 'DC-4F', serves: 'ST-4', width: 0.15, note: 'front building: along its ridge to the south end, across the verandah roof, down a verandah post, in a buried duct across the forecourt, up to the station',
        route: [pt(FRONT.ridgeU, FI.v1 - 0.5, FRONT.ridgeZ + T), pt(FRONT.ridgeU, FI.v0 + 0.2, FRONT.ridgeZ + T), pt(FRONT.ridgeU, FI.v0 - 0.2, FRONT.verandahInnerZ + T), pt(FRONT.ridgeU, FRONT.v0 + 0.3, FRONT.fasciaTopZ + T), pt(FRONT.ridgeU, FRONT.v0 - 0.12, FRONT.edgeSoffitZ), pt(FRONT.ridgeU, FRONT.v0 - 0.12, 0.05), pt(FRONT.ridgeU, FRONT.v0 - 1.0, -0.4), pt(36.6, 74.0, -0.4), pt(36.6, 56.2, -0.4), pt(WALL_U + 0.12, 56.2, 0.1), pt(WALL_U + 0.12, 56.2, 1.2)] },
    ],
    acRoutes: [
      { id: 'AC-W', from: 'ST-1', to: 'LT', cable: 'armoured aluminium cables in a covered trench along the west service lane', route: [pt(EXT.u0 - 0.6, -66.0, 0.4), pt(-43.0, -66.0, -0.5), pt(-43.0, -44.0, -0.5), pt(-42.6, CROSS_V.S, -0.5), pt(-42.6, CROSS_V.N, -0.5), pt(-42.6, 62.5, -0.5), pt(-36.0, 72.0, -0.5), pt(LTP.u, LTP.v - 1.0, -0.5), pt(LTP.u, LTP.v - 0.4, 0.4)] },
      { id: 'AC-2', from: 'ST-2', to: 'AC-W', cable: 'armoured cable, wall to trench', route: [pt(-WALL_U - 0.3, CROSS_V.S, 0.4), pt(-42.6, CROSS_V.S, -0.5)] },
      { id: 'AC-3', from: 'ST-3', to: 'AC-W', cable: 'armoured cable, wall to trench', route: [pt(-WALL_U - 0.3, CROSS_V.N, 0.4), pt(-42.6, CROSS_V.N, -0.5)] },
      { id: 'AC-N', from: 'ST-4', to: 'LT', cable: 'armoured aluminium cable in a buried duct along the front planting strip', route: [pt(WALL_U + 0.3, 55.0, 0.4), pt(36.4, 62.3, -0.5), pt(-36.0, 62.3, -0.5), pt(-36.0, 72.0, -0.5)] },
    ],
    ltPanel: { ...LTP, size: [3.6, 0.9, 2.1], note: 'main solar LT panel and metering cubicle beside the outdoor switchyard — position assumed' },
    lightningArresters: [
      { id: 'LA-1', ...pt(-0.42, 34.0, zMain(0.42)), mast: 4.0, pit: 'EP-1', downTo: pt(-WALL_U - 0.2, 34.35, 0) },      // at the west edge of the ridge walkway, not on its walking line; the conductor clears the window strip of that bay
      { id: 'LA-2', ...pt(-0.42, -27.0, zMain(0.42)), mast: 4.0, pit: 'EP-2', downTo: pt(-WALL_U - 0.2, -27.0, 0) },
      { id: 'LA-3', ...pt(-9.0, EXT.v1 - 0.6, EXT.highZ), mast: 4.0, pit: 'EP-3', downTo: pt(EXT.u0 - 0.2, -85.7, 0) },   // clear of the cross route of the extension roof; down the west wall south of its louvre band
      { id: 'LA-4', ...pt(FRONT.ridgeU, FI.v1 - 0.3, FRONT.ridgeZ), mast: 4.0, pit: 'EP-4', downTo: pt(FRONT.u0 - 0.2, FRONT.v1 - 0.2, 0) },
    ],
    earthPits: [
      { id: 'EP-1', role: 'Lightning arrester 1', ...pt(-43.6, 34.0, 0) }, { id: 'EP-2', role: 'Lightning arrester 2', ...pt(-43.6, -27.0, 0) },
      { id: 'EP-3', role: 'Lightning arrester 3', ...pt(EXT.u0 - 1.6, -85.7, 0) }, { id: 'EP-4', role: 'Lightning arrester 4', ...pt(FRONT.u0 - 1.6, FRONT.v1 - 0.2, 0) },
      { id: 'EP-5', role: 'Module frames and rails, south', ...pt(EXT.u0 - 1.6, -62.0, 0) }, { id: 'EP-6', role: 'Inverters and AC panel, station 1', ...pt(EXT.u0 - 1.6, -70.5, 0) },
      { id: 'EP-7', role: 'Module frames and rails, centre', ...pt(-43.6, CROSS_V.S - 3, 0) }, { id: 'EP-8', role: 'Inverters and AC panel, station 2', ...pt(-43.6, CROSS_V.S + 3, 0) },
      { id: 'EP-9', role: 'Module frames and rails, north', ...pt(-43.6, CROSS_V.N - 3, 0) }, { id: 'EP-10', role: 'Inverters and AC panel, station 3', ...pt(-43.6, CROSS_V.N + 3, 0) },
      { id: 'EP-11', role: 'Module frames, front building, and station 4', ...pt(WALL_U + 5.6, 57.6, 0) }, { id: 'EP-12', role: 'Main solar LT panel', ...pt(LTP.u + 2.6, LTP.v - 1.2, 0) },
    ],
    waterPoints: [pt(0.33, -50, zMain(0.33)), pt(0.33, -10, zMain(0.33)), pt(0.33, 30, zMain(0.33)), pt(-20, EXT.v1 - 0.7, EXT.highZ - 0.07), pt(FRONT.ridgeU + 0.32, FI.v0 + 0.3, FRONT.ridgeZ)].map((p, i) => ({ id: `WP-${i + 1}`, ...p })),
    // roof access: a caged ladder on the east wall of the extension near its south-east corner, a handrailed walkway up the east edge of the
    // extension roof, a short stair onto the main roof, then the south gable strip and the ridge spine
    access: {
      ladder: { ...pt(EXT.u1 + 0.45, -84.0, 0), topZ: zExt(-84.0), wall: 'ext-E', note: 'caged steel ladder with a landing, about 6.5 m' },
      route: [pt(EXT.u1 - 0.5, -84.0, zExt(-84.0)), pt(EXT.u1 - 0.5, EXT.v1 - 0.6, zExt(EXT.v1 - 0.6)), pt(EXT.u1 - 0.5, -HALF_L + 0.5, zMain(EXT.u1 - 0.5)), pt(0, -HALF_L + 0.5, RIDGE_Z), pt(0, HALF_L - 0.75, RIDGE_Z)],
      stair: { ...pt(EXT.u1 - 0.5, EXT.v1 + 0.2, EXT.highZ), rise: zMain(EXT.u1 - 0.5) - EXT.highZ, note: 'steel steps from the extension roof onto the main roof' },
      width: 0.75, handrail: true,
    },
    earthStrip: 'galvanised earth strip from the rails and the equipment to the pits',
    levels: 'z of everything on the roofs and walls is absolute (above the shed floor). z of things on or in the ground (earth pits, the LT panel, buried routes, the feet of down conductors) is relative to the ground there: add groundZ(u, v). It is 0 at all of them except near the LT panel (about 0.1 m) and at the front building (EP-4: about 1.5 m).',
    note: 'Inverter stations, cable routes, lightning arresters, earth pits, water points and the access ladder are shown at assumed positions.',
  };
})();

export const STRING_COLORS = ['#e6194b', '#ffe119', '#f58231', '#d6249f', '#8c2d04', '#1f6fff', '#46e6f0', '#2fb84a', '#8a3ffc', '#00a6a6',
  '#b8d200', '#ff6f91', '#7b5cff', '#00c2ff', '#ff9e44', '#59c36a', '#c44dff', '#f2c230', '#3d8bfd', '#e2547a'];
export const INVERTER_COLORS = Object.fromEntries(INVERTERS.map((v, i) => [v.id, STRING_COLORS[(i * 3) % STRING_COLORS.length]]));
export const PLANE_COLORS = Object.fromEntries(PLANE_IDS.map((id) => [id, BLOCKS[id].color]));

// ---------------------------------------------------------------------------
// ENERGY — an ESTIMATE. Year-1 specific yield per roof plane from NASA POWER irradiance (2001-2025) transposed to each plane,
// cross-checked against PVGIS 5.3 results for two places 55 km away; prudent level (about 3.5 % under the best estimate).
// ---------------------------------------------------------------------------
export const MONTH_SHARE = {   // share of the year per month, per cent
  E: [8.3, 8.8, 10.5, 10.3, 10.1, 8.3, 7.4, 7.7, 7.8, 7.7, 6.3, 6.7], W: [8.2, 8.8, 10.4, 10.3, 10.2, 8.3, 7.5, 7.8, 7.9, 7.7, 6.3, 6.7],
  S: [8.6, 9.0, 10.5, 10.1, 9.9, 8.0, 7.3, 7.6, 7.8, 7.8, 6.5, 7.0], FE: [8.3, 8.8, 10.5, 10.3, 10.1, 8.3, 7.4, 7.7, 7.8, 7.7, 6.3, 6.7], FW: [8.2, 8.8, 10.4, 10.3, 10.2, 8.3, 7.5, 7.8, 7.9, 7.7, 6.3, 6.7],
};
export const ENERGY_BASIS = {
  label: 'Estimate', specificYield: CONFIG.specificYield, degradationPctPerYear: CONFIG.degradationPctPerYear, projectionYears: CONFIG.projectionYears, gridEmissionFactor: CONFIG.gridEmissionFactor, gridEmissionSource: CONFIG.gridEmissionSource,
  irradiationHorizontal: 1949, performanceRatio: 0.73,
  note: 'Estimated from NASA POWER long-term irradiance for the site, transposed to each roof plane, with a performance ratio of 0.73. Bifacial gain is taken as zero for modules flush on a roof.',
};
export const PVGIS = Object.fromEntries(PLANE_IDS.map((id) => [id, { annual: CONFIG.specificYield[id], monthly: MONTH_SHARE[id].map((s) => CONFIG.specificYield[id] * s / MONTH_SHARE[id].reduce((a, b) => a + b, 0)), source: 'NASA POWER estimate' }]));   // name kept for engine code: {annual kWh/kWp, monthly[12]}
export const GRID_EMISSION_FACTOR = CONFIG.gridEmissionFactor;
/** Source of the emission factor, to be shown beside every CO2 figure. */
export const GRID_EMISSION_SOURCE = CONFIG.gridEmissionSource;
/** Technical description the app may quote. No commercial figures. */
export const PROPOSAL = {
  specificYield: null, degradationPctPerYear: CONFIG.degradationPctPerYear, gridEmissionFactor: CONFIG.gridEmissionFactor, projectionYears: CONFIG.projectionYears,
  installation: 'Metal-sheet rooftop, flush mounted', inverter: `${INVERTERS.length} × 125 kW class three-phase string inverters`,
  structure: 'Aluminium mini-rails on the sheet crests, mid and end clamps',
  dcCable: '6 sq mm solar cable, UV resistant, double insulated, 1500 V DC, in lidded trays', acCable: 'Armoured aluminium cables in a covered trench',
  earthing: `${12} earth pits with maintenance-free electrodes`, lightning: '4 lightning arresters with dedicated earth pits',
  monitoring: 'Data logger with the inverter manufacturer\'s monitoring platform', safety: 'Fire extinguishers at every inverter station, DC and AC hazard signage, handrailed roof access',
  warranties: { module: '12 years product / 30 years performance' },
};

export function systemSummary(modules = computeLayout()) {
  const n = modules.length, kwp = n * MODULE.wp / 1000;
  const perBlock = {}; for (const b of PLANE_IDS) perBlock[b] = { modules: 0, kwp: 0, strings: STRINGS.filter((s) => s.plane === b).length };
  for (const m of modules) { perBlock[m.block].modules++; perBlock[m.block].kwp += MODULE.wp / 1000; }
  // Near shading, from the stored study (string by string, per roof plane and per month), is deducted. `before` keeps the figures without it.
  const shade = LAYOUT.shading, keep = (pct) => 1 - (pct ?? 0) / 100;
  const monthlyKwh = new Array(12).fill(0), before = { annualKwh: 0, monthlyKwh: new Array(12).fill(0), perPlane: {} }; let annual = 0;
  for (const b of PLANE_IDS) { const p = perBlock[b]; const free = PVGIS[b].monthly.map((e) => e * p.kwp), left = keep(shade?.perPlane?.[b]?.electricalLossPct);
    before.perPlane[b] = { annualKwh: free.reduce((a, c) => a + c, 0) }; before.annualKwh += before.perPlane[b].annualKwh; free.forEach((e, i) => { before.monthlyKwh[i] += e; });
    p.monthlyKwh = free.map((e) => e * left); p.annualKwh = Math.round(before.perPlane[b].annualKwh * left / 100) * 100; p.specificYield = CONFIG.specificYield[b] * left; annual += p.annualKwh; }
  const annualKwh = annual;                                         // each roof plane is rounded to the nearest 100 kWh (it is an estimate) and the total is their sum
  before.monthlyKwh.forEach((e, i) => { monthlyKwh[i] = e * keep(shade?.monthly?.[i]?.electricalLossPct); });
  const k = annualKwh / monthlyKwh.reduce((a, c) => a + c, 0); for (let i = 0; i < 12; i++) monthlyKwh[i] *= k;
  const whole = Math.round(before.annualKwh / 100) * 100, kb = whole / before.annualKwh; before.annualKwh = whole; before.monthlyKwh = before.monthlyKwh.map((e) => e * kb);
  // ageing: a straight line of 0.40 points of the original rating a year (99.0 % after year 1, 87.4 % after year 30), relative to year 1
  const ageing = (y) => (CONFIG.firstYearPct - CONFIG.degradationPctPerYear * y) / CONFIG.firstYearPct; const yearly = [];
  for (let y = 0; y < CONFIG.projectionYears; y++) yearly.push(Math.round(annualKwh * ageing(y)));
  const acKw = INVERTERS.reduce((s, v) => s + v.kw, 0);
  const shadingLossPct = LAYOUT.shading ? LAYOUT.shading.electricalLossPct : null;
  return { modules: n, kwp, perBlock, perPlane: perBlock, strings: STRINGS.length, stringLength: LAYOUT.stringLength, inverters: INVERTERS.length, inverterKw: CONFIG.inverterKw, acKw, dcAcRatio: kwp / acKw,
    annualKwh, year1Kwh: annualKwh, annualBeforeDegradationKwh: annualKwh, monthlyKwh, specificYield: annualKwh / kwp, specificYieldYear1: annualKwh / kwp,
    yearlyKwh: yearly, lifetimeKwh: yearly.reduce((a, b) => a + b, 0), yearNKwh: yearly[yearly.length - 1], projectionYears: CONFIG.projectionYears,
    degradationPctPerYear: CONFIG.degradationPctPerYear, capacityFactorPct: annualKwh / (kwp * 8760) * 100,
    shadingLossPct, before, shadingInsideSystemLoss: false,
    energyBasisNote: 'Estimate. Year-1 generation from NASA POWER long-term irradiance transposed to each roof plane (performance ratio 0.73); the loss to near shading is deducted.',
    co2TonnesPerYear: annualKwh * GRID_EMISSION_FACTOR / 1000, solarSharePct: null,
    moduleAreaM2: n * MODULE.length * MODULE.width, roofAreaM2: ROOF.grossAreaM2, tiltDeg: PITCH_DEG, azimuthDeg: Object.fromEntries(PLANE_IDS.map((id) => [id, ROOF_PLANES[id].azimuthDeg])),
    vocColdV: STRINGS[0].vocColdV, vocStcV: STRINGS[0].vocStcV, vmpV: STRINGS[0].vmpV, inverterMaxDcV: CONFIG.inverterMaxDcV, variant: VARIANT.key };
}
PROJECT.systemLabel = `${(LAYOUT.modules * MODULE.wp / 1000).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kWp Rooftop Solar PV`;

// ---------------------------------------------------------------------------
// CAMERA: viewpoints of the customer's stills (BUILDING frame), each a camera fit on the 848 px still. photo1 and photo2: roof
// corners (rms 1.2 and 3.5 px); photo3 and photo4: security room, front wall and gate feet (mean 8 px). photo5 to photo14: the
// front wall, name sign, dark band, portico, low wall and flagpoles (mean 2 to 4 px; photo5, which shows little of the factory,
// also uses the driveway kerb). photo8 and photo14 are drone positions; photo8 is 2 m higher and further back than
// its fit (4 px), so that the portico is seen over the front building, which is newer than the video.
// photo14 matches still 9, the close view of the name sign. roll in degrees (the drone frames are tilted).
// Cameras on the rising ground north of the forecourt give their height above groundZ.
// ---------------------------------------------------------------------------
const view = (id, name, photo, cam, target, fov, roll = 0, note = '') => ({ id, name, photo, fov, roll, note, cam: b2p(...cam), target: b2p(...target), camB: cam, targetB: target });
const onGround = ([u, v, h]) => [u, v, +(groundZ(u, v) + h).toFixed(2)];   // a camera held h metres above the ground at (u, v)
export const PHOTO_VIEWS = [
  view('photo1', 'Aerial from the north-east', '01-drone-from-north-east-a.png', [79.6, 205.1, 104.7], [24.6, 86.5, 31.2], 35.6, -2.3, 'solved'),
  view('photo2', 'Aerial from the north-west', '02-drone-from-north-west-a.png', [-81.5, 159.8, 96.5], [-9.3, 53.3, 21.3], 38.4, 1.8, 'solved'),
  view('photo3', 'Road and gate', '03-road-and-gate-entrance.png', [54.27, 139.85, 4.73], [45.84, 121.72, 4.40], 54.0, 0.46, 'solved'),
  view('photo4', 'Gate and security room', '04-main-gate-and-security-room.png', [43.07, 126.38, 4.25], [36.98, 107.59, 7.40], 60.2, 1.43, 'solved'),
  view('photo5', 'Driveway from the gate', '05-driveway-from-gate.png', onGround([40.1, 116.3, 0.95]), [32.19, 87.58, 7.10], 55, 0.2, 'solved'),
  view('photo6', 'Driveway looking south', '06-driveway-paved-looking-south.png', onGround([42.01, 110.8, 1.6]), [28.7, 73.14, 6.05], 43.9, 2, 'solved'),
  view('photo7', 'Front corner from the east', '07-front-corner-from-east-side.png', onGround([59.47, 96.98, 1.86]), [22.71, 64.15, 11.52], 58.5, 0.7, 'solved'),
  view('photo8', 'Front and east elevation', '08-front-and-east-elevation.png', [51.25, 102.84, 9.74], [35.20, 70.64, 8.45], 33.1, 1.3, 'solved'),
  view('photo10', 'Portico and corner', '10-portico-and-corner.png', [45.09, 69.64, 1.31], [32.29, 61.56, 6.51], 53.9, -0.1, 'solved'),
  view('photo11', 'Front lane looking west', '11-front-road-looking-west-ac-units.png', [19.53, 67.93, 1.77], [-10.43, 67.1, 3.06], 56.3, -2.2, 'solved'),
  view('photo12', 'Portico, wide', '12-portico-wide.png', [44.36, 71.63, 0.71], [32.53, 60.91, 6.56], 54.8, -2.1, 'solved'),
  view('photo14', 'Name sign', '09-name-sign-close.png', [36, 66.8, 8.65], [30.79, 60.28, 12.01], 40.5, 2, 'solved'),
];

// ---------------------------------------------------------------------------
// LABELS (CSS2D) — plan position + text
// ---------------------------------------------------------------------------
export const LABELS = (() => {
  const L = []; const s = LAYOUT.perBlock;
  for (const b of PLANE_IDS) { const c = BLOCKS[b].center; L.push({ id: `block-${b}`, kind: 'roof', x: c[0], y: c[1], z: c[2] + 4, title: BLOCKS[b].name, sub: `${s[b].modules.toLocaleString('en-IN')} modules · ${s[b].kwp.toLocaleString('en-IN', { minimumFractionDigits: 2 })} kWp`, block: b }); }
  for (const st of INVERTER_STATIONS) L.push({ id: st.id, kind: 'equipment', x: st.x, y: st.y, z: 4.2, title: `Inverter station ${st.id.slice(3)}`, sub: `${st.inverters.length} × ${CONFIG.inverterKw} kW` });
  const lt = BOS.ltPanel; L.push({ id: 'lt', kind: 'equipment', x: lt.p[0], y: lt.p[1], z: 3.4 + groundZ(lt.u, lt.v), title: 'Solar LT panel', sub: 'beside the switchyard' });
  const r = ROAD.centerline[4]; L.push({ id: 'road', kind: 'context', x: r[0], y: r[1], z: 1 + groundZAt(r[0], r[1]), title: 'Village road', sub: '' });
  return L;
})();
