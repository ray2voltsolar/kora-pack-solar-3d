// ============================================================================
//  INVERTER STATIONS — site.INVERTER_STATIONS: a galvanised wall rack with a row of string inverters (one instanced mesh, or two with
//  the bare metal on larger screens), an AC combiner panel, data logger, extinguishers, plates, and the DC and AC trays below them.
//  Wall frame of a station: a = along the wall, to the left of somebody who faces it; b = out of the wall; z = above the shed floor.
//  Sizes of the equipment are assumed: a generic wall-mounted string inverter of the 125 kW class, no particular product.
// ============================================================================
import * as THREE from 'three';
import { Batch, countOf, materials } from './bos-mesh.js';
import { drawTray } from './bos-tray.js';
import { dcRuns, floorZ } from './bos-route.js';
import { runInSlices } from './schedule.js';

const ZINC = 0xb0b7b8, EDGE = 0xc9cfcf, STEEL = 0x7f888a, SHELL = 0xc9cdca, COVER = 0xdfe1dd, FIN = 0x7d8689, DARK = 0x3b4346, RUBBER = 0x24282a, CONDUIT = 0x55595a, CABINET = 0xc6cbc6, RED = 0xb02a20, YELLOW = 0xf0b92c, TRIM = 0x565e62, CONCRETE = 0x9a9488, MAT = 0x2b2824;
const W = 1.0, H = .70, BACK = .15, FRONT = .51;                      // inverter: width, height, back and front distance from the wall
const PITCH = W + .60, DC_Z = .74, AC_Z = .40, TRAY_B = .22;          // trays below the inverters
const PANEL = { w: .72, h: .98, d: .27, z: 1.02 };

/** One inverter: bottom edge at z = 0, middle at a = 0. */
function drawInverter(metal, paint, labels, fine) {
  const mid = H / 2, steps = fine ? 3 : 2, inner = W - .10;
  // Heat sink behind the housing: fins at the back, open at the top and the sides.
  metal.box(0, BACK + .02, mid, W - .06, .04, H - .06, STEEL);
  const fins = fine ? 11 : 4;
  for (let i = 0; i < fins; i++) metal.box((i / (fins - 1) - .5) * inner, BACK + .085, mid, fine ? .009 : .02, .10, H - .05, FIN, 'bfd');
  paint.housing(0, (BACK + .13 + FRONT - .03) / 2, mid, W, FRONT - .03 - BACK - .13, H, .045, SHELL, fine ? 3 : 1);
  paint.housing(0, FRONT - .035, mid + .05, W - .03, .07, H - .13, .05, COVER, steps);
  // Vented lower cover: light ribs over a shaded recess. Heat-sink flanks in bare aluminium.
  const ribs = fine ? 17 : 8;
  paint.box(0, FRONT + .001, .26, W - .17, .002, .235, 0x929a9c, 'bdtlr');
  for (let i = 0; i < ribs; i++) paint.box((i / (ribs - 1) - .5) * (W - .20), FRONT + .010, .26, fine ? .022 : .05, .018, .22, 0xd4d7d3, fine ? 'bd' : 'bdt');
  paint.box(0, FRONT + .002, .425, W - .09, .004, .012, TRIM, 'blrdt');
  if (fine) for (const s of [-1, 1]) for (let i = 0; i < 5; i++) paint.box(s * (W / 2 + .012), BACK + .165 + i * .030, mid, .026, .011, H - .14, FIN, s > 0 ? 'ld' : 'rd');
  // Status window with three indicator lamps.
  paint.box(.24, FRONT + .003, .565, .27, .008, .085, DARK, 'b');
  paint.box(.20, FRONT + .009, .565, .13, .004, .055, 0x5d8489, 'b');
  [0x4fc878, 0x4fc878, 0x68716f].forEach((c, i) => paint.box(.30 + i * .026, FRONT + .009, .565, .011, .005, .011, c, 'b'));
  paint.plate(labels, 'rating', -.36, FRONT + .003, .56, .17, .045);
  // Wiring compartment below the cover: DC isolator handles, the row of DC connectors under it, AC gland plate.
  paint.box(0, FRONT - .030, .058, W - .05, .066, .112, TRIM, 'b');
  if (fine) for (let i = 0; i < 18; i++) { const a = .42 - i * .0345 - (i >> 1) * .004; paint.box(a, FRONT - .085, -.024, .020, .030, .048, RUBBER, 'tb'); paint.box(a, FRONT - .068, -.012, .022, .002, .012, i % 2 ? 0x23272a : 0x9d2a22, 'blrdt'); }
  else paint.box(.13, FRONT - .085, -.020, .60, .030, .040, RUBBER, 'tb');
  paint.plate(labels, 'dcHazard', -.34, FRONT + .006, .058, .085, .085);
  for (let i = 0; i < 3; i++) {
    const a = .31 - i * .17;
    if (fine) paint.rod([a, FRONT - .042, .055], [a, FRONT - .026, .055], .036, YELLOW, 9, .034, true); else paint.box(a, FRONT - .033, .055, .068, .014, .068, YELLOW, 'bdlr');
    paint.box(a, FRONT - .016, .055, .018, .024, .062, RED, fine ? 'b' : 'bdt');
  }
  if (fine) { paint.plate(labels, 'isolator', -.09, FRONT + .006, .058, .14, .036); for (const s of [-1, 1]) for (const z of [.17, .63]) metal.box(s * .455, FRONT + .002, z, .014, .005, .014, STEEL, 'blrdt'); }
  paint.box(-.33, FRONT - .10, -.018, .22, .16, .036, 0x565e60);
  metal.box(.14, .34, -.008, .60, .13, .016, STEEL, 't');
}
/** Corrugated conduits with the string cables, the AC cable and the earthing lead of one inverter at a = x. */
function drawLeads(metal, paint, x, strings, z0, fine) {
  const n = fine ? Math.ceil(strings / 2) : 2, sides = fine ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const a = x + .14 + (i - (n - 1) / 2) * (.52 / n), b = .32 + (i % 2) * .035;
    if (fine) metal.rod([a, b, z0], [a, b, z0 - .045], .021, STEEL, 5, .019);
    paint.path([[a, b, z0 - .02], [a, b, z0 - .16], [a + (i % 2 ? .012 : -.012), TRAY_B + .03, DC_Z + .06], [a, TRAY_B, DC_Z + .02]], fine ? .0135 : .02, CONDUIT, sides);
  }
  const a = x - .33, b = FRONT - .10;
  metal.rod([a, b, z0 - .03], [a, b, z0 - .085], .036, STEEL, fine ? 8 : 5, .030);
  paint.path([[a, b, z0 - .06], [a, b, AC_Z + .19], [a, b - .03, AC_Z + .11], [a, TRAY_B + .02, AC_Z + .05], [a, TRAY_B, AC_Z]], .024, RUBBER, fine ? 7 : 4);
  if (fine) paint.path([[x - .46, .30, z0 + .02], [x - .47, .26, z0 - .12], [x - .47, .10, .34], [x - .47, .03, .26]], .006, 0x4c7a45, 3);
}
function drawPanel(metal, paint, labels, x, fine) {
  const { w, h, d, z } = PANEL, back = .10, front = back + d, mid = z + h / 2;
  for (const dz of [-.32, .32]) metal.box(x, .05, mid + dz, w - .06, .10, .045, ZINC, 'b');
  paint.box(x, back + d / 2, mid, w, d, h, CABINET, 'b');
  paint.box(x, front + .004, mid, w - .02, .010, h - .02, DARK, 'b');
  paint.housing(x, front + .014, mid, w - .032, .024, h - .034, .014, 0xd3d7d2, fine ? 3 : 1);
  metal.box(x, back + d / 2 + .02, z + h + .012, w + .06, d + .09, .02, EDGE);                                   // drip hood
  for (const dz of [-.33, .33]) paint.box(x + w / 2 - .035, front + .032, mid + dz, .022, .016, .075, STEEL, 'b');     // hinges
  // Rotary handle of the main switch on its escutcheon, three phase lamps, the lock, ventilation slots.
  paint.box(x - .02, front + .031, mid + .06, .15, .012, .15, YELLOW, 'b');
  paint.rod([x - .02, front + .034, mid + .06], [x - .02, front + .052, mid + .06], .046, RED, fine ? 18 : 8, .043, true);
  paint.box(x - .02, front + .064, mid + .06, .024, .026, .105, RED, 'b');
  [0xc23a2c, 0xe0b23a, 0x3f6fa8].forEach((c, i) => paint.rod([x + .075 - i * .075, front + .026, mid + .235], [x + .075 - i * .075, front + .042, mid + .235], .016, c, fine ? 8 : 4, .013, true));
  paint.box(x - w / 2 + .06, front + .036, mid - .02, .026, .024, .12, DARK, 'b');
  if (fine) for (let i = 0; i < 6; i++) paint.box(x - .02, front + .028, z + .09 + i * .022, .30, .006, .009, DARK, 'b');
  paint.plate(labels, 'ac', x, front + .028, z + h - .115, .44, .11);
  paint.plate(labels, 'acHazard', x + .16, front + .0285, mid - .20, .17, .17);
  // Cables rise from the tray in a covered duct.
  metal.box(x, TRAY_B, (AC_Z + z) / 2, .34, .13, z - AC_Z, ZINC, 'dt');
  if (fine) for (const zz of [AC_Z + .16, z - .12]) metal.box(x, TRAY_B + .068, zz, .36, .008, .03, STEEL, 'b');
}
function extinguisher(metal, paint, labels, x, z, foam, fine) {
  const n = fine ? 14 : 5, b = .13, r = foam ? .083 : .075, c = 0xb42a21;
  metal.box(x, .025, z + .03, .07, .05, .30, STEEL, 'b');
  for (const [z0, z1, r0, r1] of [[-.24, -.215, r * .75, r], [-.215, .15, r, r], [.15, .205, r, r * .72], [.205, .23, r * .72, .026]]) paint.rod([x, b, z + z0], [x, b, z + z1], r0, c, n, r1);
  metal.rod([x, b, z + .225], [x, b, z + .27], .019, 0xb39a5c, 6, .017, true);
  paint.box(x - .02, b, z + .283, .115, .026, .018, DARK); if (fine) paint.path([[x + .035, b, z + .27], [x - .02, b, z + .315], [x - .08, b, z + .325]], .008, RED, 5);
  paint.path([[x + .015, b, z + .25], [x + .10, b, z + .23], [x + .112, b + .01, z + .05], [x + .09, b + .03, z - .13]], foam ? .009 : .012, RUBBER, fine ? 6 : 4);
  if (!foam) paint.rod([x + .09, b + .03, z - .10], [x + .07, b + .05, z - .22], .015, RUBBER, fine ? 10 : 5, .034, true);
  paint.plate(labels, foam ? 'powder' : 'co2', x, b + r + .002, z + .03, .10, .05);
}
/** Folded sheet roof on three bracket arms over a station that stands in the open. */
function rainRoof(metal, width, fine) {
  const top = 2.60, depth = 1.15, z = (b) => top - .12 * b, n = fine ? Math.round(width / .25) : Math.round(width / .5), p = width / n, lip = .028;
  for (let i = 0; i <= 3; i++) {
    const a = (i / 3 - .5) * (width - .5);
    metal.box(a, .02, top - .20, .06, .04, .52, ZINC, 'b');
    metal.path([[a, .03, top - .05], [a, depth - .05, z(depth) - .045]], .026, ZINC, 4); metal.path([[a, .03, top - .42], [a, depth * .72, z(depth * .72) - .05]], .019, ZINC, 4);
  }
  for (const b of [.22, depth - .10]) metal.box(0, b, z(b) - .022, width - .08, .05, .035, ZINC);
  for (let i = 0; i < n; i++) {
    const a = -width / 2 + i * p, at = (k, h, b) => [a + k * p, b, z(b) + h], section = [[0, 0], [.55, 0], [.65, lip], [.90, lip], [1, 0]];
    for (let j = 1; j < section.length; j++) { const [k0, h0] = section[j - 1], [k1, h1] = section[j]; metal.face([at(k0, h0, .12), at(k1, h1, .12), at(k1, h1, depth), at(k0, h0, depth)], h0 === h1 ? 0xd5d8d4 : 0xbcc1bf); }
  }
  metal.box(0, depth + .004, z(depth) - .012, width, .008, .05, EDGE);
  metal.box(0, .115, top + .012, width, .012, .09, EDGE);
}

function* stationSteps(ctx) {
  const { site } = ctx, fine = ctx.quality !== 'low', mat = materials(ctx), { labels } = mat;
  const metal = new Batch(), paint = new Batch(labels.plain), group = new THREE.Group(), places = [], runs = dcRuns(site);
  group.name = 'Inverter stations';
  for (const s of site.INVERTER_STATIONS) {
    const n = s.inverters.length, [nu, nv] = s.normalB, along = (u, v) => (u - s.u) * -nv + (v - s.v) * -nu, floor = floorZ(site, s.u + nu * .5, s.v) - s.z + .004;
    for (const batch of [metal, paint]) batch.setFrame(s.x, s.y, s.z, s.normal);
    const pad = floor < .06, base = pad ? floor + .075 : floor;            // a low concrete apron where there is no floor yet — assumed
    // The DC tray comes down between two inverters (beside a single one); the panel takes the side with more room.
    const mine = runs.filter((r) => r.serves === s.id && !r.out && r.points.at(-1)[2] < s.mountZ + 2), drop = along(...mine[0].points.at(-1)), riser = runs.find((r) => r.serves === s.id && r.out);
    const side = riser ? -Math.sign(along(...riser.points[0])) : (drop > 0 ? -1 : 1), left = Math.ceil(n / 2);
    const units = n === 1 ? [drop - side * (W / 2 + .27)] : Array.from({ length: n }, (_, i) => drop + (left - .5 - i) * PITCH);
    const end = (k) => (k > 0 ? Math.max(...units) + W / 2 : Math.min(...units) - W / 2), panel = n === 1 ? drop + side * (PANEL.w / 2 + .16) : end(side) + side * (PANEL.w / 2 + .17);
    const lo = Math.min(end(-1), panel - PANEL.w / 2), hi = Math.max(end(1), panel + PANEL.w / 2), top = s.mountZ + H + .52;
    // Rack: posts on the wall, two rails that carry the inverters, cantilever arms for the trays.
    const postAt = n === 1 ? .30 : .36, posts = [...units.flatMap((a) => [a - postAt, a + postAt])];
    for (const a of posts) {
      metal.box(a, .053, (top + base) / 2, .042, .105, top - base, ZINC, 'bd');
      if (fine) metal.box(a, .075, base + .006, .12, .15, .012, STEEL, 'd');
      for (const z of [DC_Z - .055, AC_Z - .055]) metal.box(a, .20, z, .041, .30, .035, ZINC);
    }
    const r0 = Math.min(...units) - .47, r1 = Math.max(...units) + .47;
    for (const z of [s.mountZ + .16, s.mountZ + .54, top - .02]) metal.box((r0 + r1) / 2, .126, z, r1 - r0, .041, .041, EDGE);
    // Trays: DC below the inverters, AC below that; the drop from the roof and the riser from the ground end in the DC tray.
    const options = { fine, feet: false };
    drawTray(metal, [[lo + .02, TRAY_B, DC_Z], [hi - (side > 0 ? PANEL.w + .1 : 0) - .02, TRAY_B, DC_Z]].map((p, i) => (n === 1 ? [[Math.min(drop - .12, units[0] - .42), Math.max(drop + .12, units[0] + .42)][i], p[1], p[2]] : side < 0 && !i ? [end(-1), p[1], p[2]] : p)), .20, options);
    drawTray(metal, [[lo + .04, TRAY_B, AC_Z], [hi - .04, TRAY_B, AC_Z]], .20, options);
    drawTray(metal, [[drop, .07, mine[0].points.at(-1)[2]], [drop, .07, DC_Z - .02]], mine[0].width, { fine, wall: .07 });
    if (riser) { const a = along(...riser.points[0]), z = Math.min(DC_Z, riser.points.at(-1)[2]); metal.box((a + Math.min(drop, units[0] - .42)) / 2, .12, z, Math.abs(Math.min(drop, units[0] - .42) - a) + .15, .14, .064, EDGE); }
    // AC cables leave to the ground at the start of the AC route.
    const exit = Math.max(lo + .2, Math.min(hi - .2, along(s.u, s.v)));
    metal.box(exit, TRAY_B + .02, (AC_Z + base) / 2, .30, .12, AC_Z - base, ZINC, 'dt'); metal.box(exit, TRAY_B + .02, base + .01, .38, .20, .02, STEEL, 'd');
    yield;
    units.forEach((a, i) => { const inv = site.INVERTERS.find((v) => v.id === s.inverters[i]); places.push([s, a]); paint.plate(labels, inv.id, a + .245, FRONT + .003, s.mountZ + .475, .24, .06); drawLeads(metal, paint, a, inv.strings, s.mountZ, fine); });
    yield;
    drawPanel(metal, paint, labels, panel, fine);
    // Data logger above the panel, with its aerial and lead.
    const lz = PANEL.z + PANEL.h + .22; metal.box(panel, .02, lz, .26, .04, .10, ZINC, 'b');
    paint.housing(panel, .085, lz, .30, .09, .19, .02, SHELL, fine ? 3 : 1); paint.plate(labels, 'logger', panel + .03, .132, lz + .045, .17, .043);
    paint.box(panel - .11, .133, lz - .045, .012, .004, .012, 0x4fc878, 'b'); paint.box(panel - .08, .133, lz - .045, .012, .004, .012, 0x4fc878, 'b');
    if (fine) { paint.rod([panel - .10, .085, lz + .095], [panel - .10, .085, lz + .27], .007, RUBBER, 6, .005, true); paint.path([[panel + .06, .085, lz - .09], [panel + .06, .085, lz - .15], [panel + .06, .12, lz - .20]], .009, CONDUIT, 6); }
    // Extinguishers at the far end of the row; beside the panel at a lone inverter, where they stay inside the station's cleared width.
    const far = end(-side), reds = n === 1 ? [.24, .52].map((d) => panel + side * (PANEL.w / 2 + d)) : [far - side * .22, far - side * .50];
    reds.forEach((a, i) => extinguisher(metal, paint, labels, a, .98, i === 0, fine));
    // Plates on the top rail: the name of the station and the warning signs.
    const sign = top + .06, middle = n === 1 ? units[0] : (r0 + r1) / 2 + (Math.abs(drop - (r0 + r1) / 2) < .1 ? PITCH / 2 : 0);
    paint.box(middle, .150, sign, .96, .008, .25, STEEL, 'b'); paint.plate(labels, s.id, middle, .1555, sign, .94, .235);
    const warn = n === 1 ? drop : middle - PITCH; paint.box(warn, .150, sign - .01, .27, .008, .27, STEEL, 'b'); paint.plate(labels, 'dcHazard', warn, .1555, sign - .01, .26, .26);
    // "Authorised persons only" beside the name of the station.
    const [ax, az, aw] = n === 1 ? [middle, sign - .19, .50] : [middle + .82, sign - .02, .40];
    paint.box(ax, .150, az, aw + .012, .008, aw / 4 + .012, STEEL, 'b'); paint.plate(labels, 'authorised', ax, .1555, az, aw, aw / 4);
    // Apron, insulating rubber mat along the front, yellow line at the limit of the clear space, earth bar and strip on the wall.
    const from = Math.min(lo, ...reds.map((a) => a - .14)) - .12, to = Math.max(hi, ...reds.map((a) => a + .14)) + .12, centre = (from + to) / 2;
    if (pad) {
      paint.box(centre, .58, (floor - .05 + base) / 2, to - from, 1.16, base - floor + .05, CONCRETE, 'bd');
      if (fine) paint.box(centre, 1.162, base - .012, to - from, .006, .022, 0xb4aea1, 'bdlr');
    }
    paint.box((lo + hi) / 2, .70, base + .007, hi - lo, .56, .014, MAT, 'd');
    paint.box(centre, 1.09, base + .002, to - from - .08, .05, .004, YELLOW, 'd');
    metal.box((lo + hi) / 2, .012, .26, hi - lo + .1, .006, .032, 0xa8aeac, 'b');
    for (const pit of site.BOS.earthPits.filter((p) => p.role.includes(`station ${s.id.slice(3)}`))) {
      const a = along(pit.u, pit.v), near = a < lo ? lo : a > hi ? hi : a; if (near !== a) metal.box((a + near) / 2, .012, .26, Math.abs(a - near) + .1, .006, .032, 0xa8aeac, 'b');
      metal.box(a, .012, .13 + floor / 2, .032, .006, .26 - floor, 0xa8aeac, 'b');
      const out = (pit.u - s.u) * nu + (pit.v - s.v) * nv;                       // and along the ground to the cover of the pit
      if (out > .3 && out < 2.5) metal.box(a, out / 2, floor + .004, .032, out, .006, 0x9ea4a2, 'd');
    }
    if (s.wall.startsWith('ext')) rainRoof(metal, s.width + .5, fine);
    yield;
  }
  // The inverters themselves, instanced: X = along, Y = up, Z = into the wall.
  const body = new Batch(labels.plain), bare = fine ? new Batch() : body; drawInverter(bare, body, labels, fine);
  const matrices = places.map(([s, a]) => { const [nx, ny] = s.normal; return new THREE.Matrix4().makeBasis(new THREE.Vector3(ny, 0, nx), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-nx, 0, ny)).setPosition(s.x + ny * a, s.z + s.mountZ, -s.y + nx * a); });
  for (const [batch, name, m] of fine ? [[body, 'Inverters', mat.paint], [bare, 'Inverter heat sinks', mat.metal]] : [[body, 'Inverters', mat.paint]]) {
    const mesh = new THREE.InstancedMesh(batch.geometry(), m, matrices.length); mesh.name = name; mesh.userData.noOcclusion = true;
    matrices.forEach((x, i) => mesh.setMatrixAt(i, x)); mesh.computeBoundingSphere(); mesh.castShadow = fine; mesh.receiveShadow = true; group.add(mesh);
  }
  metal.mesh(group, 'Station racks and trays', mat.metal, fine);
  paint.mesh(group, 'Station panels, cables and plates', mat.paint, fine);
  group.userData = { kind: 'inverter-station', stations: site.INVERTER_STATIONS.map((s) => ({ id: s.id, inverters: s.inverters, equipment: s.equipment })) };
  return { group, stats: countOf(group) };
}
export async function buildInverterStations(ctx) {
  return runInSlices(ctx, stationSteps(ctx));
}
