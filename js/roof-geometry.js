// ============================================================================
//  ROOF GEOMETRY — frames, roof planes and skylights, derived from config.js and the satellite trace (roof-data.js).
//  Pure maths, no three.js: used by site-data.js (the app) and by tools/build-layout.mjs (the layout solver).
// ============================================================================
import { CONFIG } from './config.js';
import { SKYLIGHTS_RAW } from './roof-data.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => mul(a, 1 / len(a));
export const vec = { sub, add, mul, dot, cross, len, norm };

export const ROT = CONFIG.rotationDeg * Math.PI / 180;
const CR = Math.cos(ROT), SR = Math.sin(ROT);
/** BUILDING frame (u across, v along) -> PLAN [x east, y north, z]. */
export function b2p(u, v, z = 0) { return [u * CR + v * SR, -u * SR + v * CR, z]; }
/** PLAN (x, y) -> BUILDING frame [u, v]. */
export function p2b(x, y) { return [x * CR - y * SR, x * SR + y * CR]; }

// ---- main shed ----
export const HALF_W = CONFIG.mainWidth / 2, HALF_L = CONFIG.mainLength / 2;       // 35.0, 60.0
export const TAN_P = CONFIG.roofPitchRatio, PITCH_DEG = Math.atan(TAN_P) * 180 / Math.PI;   // 5.71 deg
export const EAVE_Z = CONFIG.eaveZ, RIDGE_Z = EAVE_Z + HALF_W * TAN_P;            // 8.70, 12.20
// ---- south extension: one slope, high along v1 (against the main shed), low eave along v0 (south) ----
const X = CONFIG.ext;
export const EXT = { ...X, lowZ: X.highZ - (X.v1 - X.v0) * X.pitchRatio, pitchDeg: Math.atan(X.pitchRatio) * 180 / Math.PI };   // lowZ 5.92
// ---- front building: low-pitch main sheet roof, ridge along v in the middle, inside a verandah roof 2 m deep on all four sides ----
const F = CONFIG.front;
const FI = { u0: F.u0 + F.fascia, u1: F.u1 - F.fascia, v0: F.v0 + F.fascia, v1: F.v1 - F.fascia };   // edges of the main sheet (the line 2 m inside the outline)
export const FRONT = { ...F, inner: FI, ridgeU: (FI.u0 + FI.u1) / 2, ridgeZ: F.eaveZ + (FI.u1 - FI.u0) / 2 * F.pitchRatio, pitchDeg: Math.atan(F.pitchRatio) * 180 / Math.PI };

/** Plane from its eave edge (two points) and the point on the high edge above eaveStart. u = along the eave, v = up-slope, n = upward normal. PLAN coordinates. */
function makePlane(def) {
  const { eaveStart, eaveEnd, highStart } = def;
  const u = norm(sub(eaveEnd, eaveStart)), v = norm(sub(highStart, eaveStart)), n = norm(cross(u, v));
  if (n[2] < 0) throw new Error(`plane ${def.id}: eave points are in the wrong order`);
  const width = len(sub(eaveEnd, eaveStart)), length = len(sub(highStart, eaveStart));
  const tiltDeg = Math.acos(n[2]) * 180 / Math.PI;
  const azimuthDeg = ((Math.atan2(n[0], n[1]) * 180 / Math.PI) + 360) % 360;
  const corners = [eaveStart, eaveEnd, add(eaveEnd, sub(highStart, eaveStart)), highStart];
  return { ...def, u, v, n, width, length, tiltDeg, azimuthDeg, corners, areaM2: width * length };
}
/** Point on a roof plane: a metres along the eave from eaveStart, b metres up the slope, `offset` along the normal. */
export function planePoint(plane, a, b, offset = 0) { return add(add(add(plane.eaveStart, mul(plane.u, a)), mul(plane.v, b)), mul(plane.n, offset)); }
/** Inverse: plan point -> plane-local {u (along eave), v (up-slope), h (above the plane)}. */
export function planeLocal(plane, p) { const d = sub(p, plane.eaveStart); return { u: dot(d, plane.u), v: dot(d, plane.v), h: dot(d, plane.n) }; }

/**
 * The five roof planes that carry modules. Plane-local axes: s (called `a` in planePoint) runs along the eave from eaveStart,
 * t (`b`) runs up the slope. `surface` says what the modules stand on.
 */
export const ROOF_PLANES = {
  // main shed, east slope: eave along the east wall, s runs south -> north
  // (the plane-local axes: s, called `a` in planePoint, runs along the eave from eaveStart; t, `b`, runs up the slope)
  E: makePlane({ id: 'E', name: 'Main shed, east slope', short: 'East slope', facing: 'E', building: 'main', surface: 'sheet',
    eaveStart: b2p(HALF_W, -HALF_L, EAVE_Z), eaveEnd: b2p(HALF_W, HALF_L, EAVE_Z), highStart: b2p(0, -HALF_L, RIDGE_Z) }),
  // main shed, west slope: eave along the west wall, s runs north -> south
  W: makePlane({ id: 'W', name: 'Main shed, west slope', short: 'West slope', facing: 'W', building: 'main', surface: 'sheet',
    eaveStart: b2p(-HALF_W, HALF_L, EAVE_Z), eaveEnd: b2p(-HALF_W, -HALF_L, EAVE_Z), highStart: b2p(0, HALF_L, RIDGE_Z) }),
  // south extension: low eave along the south boundary, s runs west -> east, t runs north towards the main shed
  S: makePlane({ id: 'S', name: 'South extension', short: 'South extension', facing: 'S', building: 'ext', surface: 'sheet', assumed: true,
    eaveStart: b2p(EXT.u0, EXT.v0, EXT.lowZ), eaveEnd: b2p(EXT.u1, EXT.v0, EXT.lowZ), highStart: b2p(EXT.u0, EXT.v1, EXT.highZ) }),
  // front building, east and west slopes (same sense as the main shed)
  FE: makePlane({ id: 'FE', name: 'Front building, east slope', short: 'Front building east', facing: 'E', building: 'front', surface: 'sheet', assumed: true,
    eaveStart: b2p(FI.u1, FI.v0, F.eaveZ), eaveEnd: b2p(FI.u1, FI.v1, F.eaveZ), highStart: b2p(FRONT.ridgeU, FI.v0, FRONT.ridgeZ) }),
  FW: makePlane({ id: 'FW', name: 'Front building, west slope', short: 'Front building west', facing: 'W', building: 'front', surface: 'sheet', assumed: true,
    eaveStart: b2p(FI.u0, FI.v1, F.eaveZ), eaveEnd: b2p(FI.u0, FI.v0, F.eaveZ), highStart: b2p(FRONT.ridgeU, FI.v1, FRONT.ridgeZ) }),
};
export const PLANE_IDS = ['E', 'W', 'S', 'FE', 'FW'];

/** Sheet crest height at a plan position; null where there is no array roof. */
export function roofZAt(x, y) {
  const [u, v] = p2b(x, y);
  if (Math.abs(u) <= HALF_W && Math.abs(v) <= HALF_L) return RIDGE_Z - Math.abs(u) * TAN_P;
  if (u >= EXT.u0 && u <= EXT.u1 && v >= EXT.v0 && v <= EXT.v1) return EXT.lowZ + (v - EXT.v0) * EXT.pitchRatio;
  if (u >= FI.u0 && u <= FI.u1 && v >= FI.v0 && v <= FI.v1) return FRONT.ridgeZ - Math.abs(u - FRONT.ridgeU) * F.pitchRatio;
  return null;                                                              // the verandah roof of the front building carries no modules
}
export function planeOf(x, y) {
  const [u, v] = p2b(x, y);
  if (Math.abs(u) <= HALF_W && Math.abs(v) <= HALF_L) return u >= 0 ? 'E' : 'W';
  if (u >= EXT.u0 && u <= EXT.u1 && v >= EXT.v0 && v <= EXT.v1) return 'S';
  if (u >= FI.u0 && u <= FI.u1 && v >= FI.v0 && v <= FI.v1) return u >= FRONT.ridgeU ? 'FE' : 'FW';
  return null;
}

const COS_P = Math.cos(Math.atan(TAN_P));
/**
 * Skylights of the main shed (translucent sheets, 3.0 m across the slope x 1.0 m along the ridge), 56 in four columns.
 * Each: { id, plane, u, v (BUILDING frame, centre), len, wid, state, z, s0, s1, t0, t1 (plane-local rectangle on the slope), corners (4 x plan xyz on the sheet) }.
 */
export const SKYLIGHTS = SKYLIGHTS_RAW.map((k) => {
  const plane = k.u >= 0 ? 'E' : 'W', P = ROOF_PLANES[plane];
  const sC = plane === 'E' ? k.v + HALF_L : HALF_L - k.v, tC = (HALF_W - Math.abs(k.u)) / COS_P, hl = k.len / 2 / COS_P, hw = k.wid / 2;
  const r = { s0: sC - hw, s1: sC + hw, t0: tC - hl, t1: tC + hl };
  return { ...k, plane, z: RIDGE_Z - Math.abs(k.u) * TAN_P, ...r,
    corners: [planePoint(P, r.s0, r.t0), planePoint(P, r.s1, r.t0), planePoint(P, r.s1, r.t1), planePoint(P, r.s0, r.t1)] };
});

/** Input of the layout solver for one plane: size, setbacks and the keep-clear rectangles (skylights with their clearance). */
export function planeInput(id) {
  const P = ROOF_PLANES[id], c = CONFIG.skylightClear;
  return { id, width: P.width, length: P.length, setback: CONFIG.setback[id],
    exclusions: SKYLIGHTS.filter((k) => k.plane === id).map((k) => ({ id: k.id, s0: k.s0 - c, s1: k.s1 + c, t0: k.t0 - c, t1: k.t1 + c })) };
}
