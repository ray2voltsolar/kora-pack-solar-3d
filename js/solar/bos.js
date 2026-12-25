// ============================================================================
//  BALANCE OF SYSTEM — site.BOS drawn: DC cable trays with step-over plates, the covered AC trench and cable markers, the solar LT
//  panel, lightning masts with their down conductors, earth pits, cleaning water, and the roof access (bos-access.js).
//  Everything is written into two meshes, bare metal and painted or cast parts. Sizes that site.BOS does not give are assumed.
//  Routes: bos-route.js. Inverter stations: inverter.js.
// ============================================================================
import * as THREE from 'three';
import { build } from '../kit/roofaccess.js';
import { Batch, add, countOf, distance, materials, shade, unit } from './bos-mesh.js';
import { drawAccess, stepOver } from './bos-access.js';
import { buriedRoutes, conductors, dcRuns, floorZ, sheetZ, stepOvers, water } from './bos-route.js';
import { drawStrip, drawTray } from './bos-tray.js';
import { runInSlices } from './schedule.js';

const ZINC = 0xb3b9ba, EDGE = 0xc9cecd, STEEL = 0x7f888a, TAPE = 0xa9afad, CONCRETE = 0x9b9486, DARK = 0x3a4144, CABINET = 0xc9cdc8;

function drawTrays({ metal, paint, labels, site, fine }) {
  const surface = (u, v) => sheetZ(site, u, v), runs = dcRuns(site);
  let metres = 0;
  for (const run of runs) {
    const down = run.points.at(-1)[2] < 2 && !run.out;                                  // the front building's run ends at the ground in front of the plinth
    drawTray(metal, run.points, run.width, { fine, surface, out: run.out, wall: down ? .10 : .12 });
    if (down) { const [u, v, z] = run.points.at(-1), top = run.points.at(-2)[2]; metal.box(u, v + .10, (z + top) / 2, .07, .07, top - z + .06, STEEL, 'd'); paint.box(u, v, z + .02, .36, .34, .14, CONCRETE, 'd'); }   // its own slim post: no verandah post stands here
    // Warning plates on the lids of the long roof legs.
    run.points.slice(1).forEach((b, i) => {
      const a = run.points[i], length = distance(a, b), t = unit(add(b, a, -1)); metres += length; if (length < 6 || Math.abs(t[2]) > .5) return;
      const n = Math.round(length / 12), across = Math.abs(t[0]) > .5;
      for (let k = 0; k < n; k++) {
        const c = add(a, t, length * (k + .5) / n + .45), w = .30, h = Math.min(.09, run.width * .55), P = (p, q) => (across ? [c[0] + p, c[1] + q, c[2] + .043 + t[2] / t[0] * p] : [c[0] - q, c[1] + p, c[2] + .043 + t[2] / t[1] * p]);
        paint.face([P(-w / 2, -h / 2), P(w / 2, -h / 2), P(w / 2, h / 2), P(-w / 2, h / 2)], 0xffffff, labels.uv('dc'));
      }
    });
  }
  const ridge = site.BUILDING.roof.ridgeZ;
  for (const s of stepOvers(site)) stepOver(metal, s, s.spine ? () => ridge : surface, s.spine ? { rise: .215, foot: .092, reach: .50, flat: .18 } : {});
  return metres;
}

function drawBuried({ metal, paint, labels, site, fine }) {
  const { lane, marked } = buriedRoutes(site), width = .50, slab = fine ? .62 : 1.24, panel = site.BOS.ltPanel, g = (u, v) => floorZ(site, u, v);
  for (const { a, b } of lane) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = Math.max(1, Math.round(L / slab)), at = (s, x, h) => { const u = a[0] + t[0] * s + t[1] * x, v = a[1] + t[1] * s - t[0] * x; return [u, v, g(u, v) + h]; };
    const step = L / n, w = width / 2, k = w + .07;
    // Concrete kerbs of the trench with the dark joint between the covers.
    const pieces = Math.ceil(L / 6);
    for (let i = 0; i < pieces; i++) { const s0 = L * i / pieces, s1 = L * (i + 1) / pieces; paint.face([at(s0, k, .012), at(s1, k, .012), at(s1, w, .012), at(s0, w, .012)], 0x857f72); paint.face([at(s0, -w, .012), at(s1, -w, .012), at(s1, -k, .012), at(s0, -k, .012)], 0x857f72); paint.face([at(s0, w, .014), at(s1, w, .014), at(s1, -w, .014), at(s0, -w, .014)], 0x4a4842); }
    for (let i = 0; i < n; i++) {
      const s0 = i * step + .008, s1 = (i + 1) * step - .008, x = w - .008, tone = shade(CONCRETE, .76 + .24 * ((i * 7) % 5) / 4), top = [at(s0, x, .030), at(s1, x, .030), at(s1, -x, .030), at(s0, -x, .030)];
      paint.face(top, tone);
      if (!fine) continue;
      for (const [p, q] of [[0, 1], [2, 3]]) paint.face([[...top[p].slice(0, 2), top[p][2] - .02], [...top[q].slice(0, 2), top[q][2] - .02], top[q], top[p]].reverse(), shade(CONCRETE, .75));
      for (const y of [-.16, .16]) paint.face([at((s0 + s1) / 2 - .035, y + .011, .0315), at((s0 + s1) / 2 + .035, y + .011, .0315), at((s0 + s1) / 2 + .035, y - .011, .0315), at((s0 + s1) / 2 - .035, y - .011, .0315)], DARK);
    }
  }
  // Marker posts along planted ground, flush marker plates where vehicles and people pass.
  const strip = site.BUILDING.frontWall.plantingStrip, soft = (u, v) => (u > strip.u0 && u < strip.u1 && v > strip.v0 && v < strip.v1) || (u < strip.u0 && v > strip.v1 + 4);
  for (const { points } of marked) for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 9));
    for (let k = i > 1 ? 0 : .5; k < n; k++) {
      const u = a[0] + (b[0] - a[0]) * k / n, v = a[1] + (b[1] - a[1]) * k / n, z = g(u, v);
      if (Math.hypot(u - panel.u, v - panel.v) < 1.5) continue;
      if (soft(u, v)) { paint.box(u, v, z + .22, .10, .10, .44, 0xd9d6cc, 'd'); paint.box(u, v, z + .46, .115, .115, .05, 0xe3b52f, 'd'); paint.face([[u - .048, v - .052, z + .28], [u + .048, v - .052, z + .28], [u + .048, v - .052, z + .32], [u - .048, v - .052, z + .32]], 0xffffff, labels.uv('cable')); }
      else { paint.box(u, v, z + .016, .30, .16, .032, 0x8e8a80, 'd'); paint.plate(labels, 'cable', u, v, z + .0335, .24, .06, true); }
    }
  }
}

/** Floor-standing outdoor switchboard on a plinth under a small canopy; it faces south, where the cables arrive. */
function drawLtPanel({ metal, paint, labels, site, fine }) {
  const { u, v, size: [w, d, h] } = site.BOS.ltPanel, z0 = site.groundZ(u, v), p = site.b2p(u, v), face = d / 2, base = .20, sections = [.92, .90, .90, .88].map((x) => x * w / 3.6), n = site.b2p(0, -1);
  for (const b of [metal, paint]) b.setFrame(p[0], p[1], z0, n.slice(0, 2));
  paint.box(0, .10, .02, w + 1.0, d + .85, .32, CONCRETE, 'd');
  metal.box(0, 0, base + .04, w - .04, d - .06, .08, DARK, 'td');
  const z = base + .08, height = h - .08; paint.box(0, 0, z + height / 2, w, d, height, CABINET, 'fd');
  metal.box(0, 0, z + height + .012, w + .06, d + .08, .024, EDGE);
  paint.face([[w / 2, face, z], [-w / 2, face, z], [-w / 2, face, z + height], [w / 2, face, z + height]], DARK);
  let a = w / 2;
  sections.forEach((s, i) => {
    const x = a - s / 2; a -= s; const door = s - .022, main = i === 0, split = z + .62;
    const leaf = (z0_, z1_) => paint.housing(x, face + .014, (z0_ + z1_) / 2, door, .028, z1_ - z0_, .012, 0xd6dad5, fine ? 2 : 1);
    leaf(z + .015, split - .008); leaf(split + .008, z + height - .015);
    for (const zz of [z + .16, split + .14, z + height - .20]) paint.box(x + door / 2 - .02, face + .033, zz, .022, .014, .075, STEEL, 'b');
    paint.box(x - door / 2 + .06, face + .040, split + .50, .026, .026, .15, DARK, 'b');
    if (fine) for (let k = 0; k < 7; k++) paint.box(x, face + .031, z + .20 + k * .026, door * .55, .006, .010, DARK, 'b');
    if (main) {   // main switch: rotary handle and a wide window
      paint.box(x, face + .032, split + .52, .22, .014, .22, 0xe3b52f, 'b'); paint.rod([x, face + .036, split + .52], [x, face + .058, split + .52], .062, 0xb02a20, fine ? 16 : 7, .058, true); paint.box(x, face + .070, split + .52, .03, .028, .14, 0xb02a20, 'b');
    } else if (i === 3) {   // metering: a wide window on the energy meter
      paint.box(x, face + .031, split + .48, .34, .012, .30, 0x8d9694, 'b'); paint.box(x, face + .038, split + .48, .29, .004, .25, 0x2e3a3e, 'b'); paint.box(x, face + .041, split + .52, .17, .003, .07, 0x9db59a, 'b');
    } else for (let k = 0; k < 2; k++) {   // incoming switches, one for each inverter station
      const zz = split + .38 + k * .26; paint.box(x, face + .031, zz, .20, .010, .15, 0xb9beb9, 'b'); paint.box(x + .02, face + .040, zz, .11, .020, .07, DARK, 'b'); paint.box(x + .02, face + .056, zz, .022, .024, .05, 0x9ea6a4, 'b');
    }
    // Meter behind a small window in every section, phase lamps above it.
    const mz = split + .92; paint.box(x, face + .031, mz, .25, .012, .19, 0x8d9694, 'b'); paint.box(x, face + .038, mz, .20, .004, .14, 0x2e3a3e, 'b'); paint.box(x, face + .041, mz + .012, .12, .003, .05, 0x9db59a, 'b');
    [0xc23a2c, 0xe0b23a, 0x3f6fa8].forEach((c, k) => paint.rod([x + .07 - k * .07, face + .028, mz + .17], [x + .07 - k * .07, face + .044, mz + .17], .015, c, fine ? 8 : 4, .012, true));
  });
  let edge = w / 2;
  ['lt-out', 'lt-in-a', 'lt-in-b', 'lt-meter'].forEach((id, i) => { paint.plate(labels, id, edge - sections[i] / 2, face + .0295, z + height - .12, .48, .12); edge -= sections[i]; });
  for (const x of [w / 2 - sections[0] / 2, -w / 2 + sections[3] / 2]) paint.plate(labels, 'acHazard', x, face + .0295, z + .488, .20, .20);
  // Canopy on four posts.
  const top = 2.75, deep = 1.05, cz = (b) => top - .07 * b, half = w / 2 + .42;
  for (const x of [-half + .08, half - .08]) for (const b of [-.62, .82]) metal.box(x, b, (.17 + cz(b)) / 2, .07, .07, cz(b) - .17, STEEL, 'td');
  for (const b of [-.62, .82]) metal.box(0, b, cz(b) - .03, half * 2, .05, .07, STEEL);
  for (const x of [-half + .08, half - .08]) for (const b of [-.62, .82]) metal.box(x, b, .186, .18, .18, .012, STEEL, 'd');
  for (const x of [-half, half]) metal.face([[x, -.80, cz(-.80) - .07], [x, deep, cz(deep) - .07], [x, deep, cz(deep) + .03], [x, -.80, cz(-.80) + .03]], EDGE);
  const ribs = fine ? 18 : 6, q = half * 2 / ribs;
  for (let i = 0; i < ribs; i++) { const x = -half + i * q, at = (k, h1, b) => [x + k * q, b, cz(b) + h1]; for (const [k0, h0, k1, h1] of [[0, .01, .6, .01], [.6, .01, .7, .038], [.7, .038, .9, .038], [.9, .038, 1, .01]]) metal.face([at(k0, h0, -.80), at(k1, h1, -.80), at(k1, h1, deep), at(k0, h0, deep)], h0 === h1 ? 0xd3d7d3 : 0xb7bdbb); }
  metal.box(0, deep, cz(deep) - .03, half * 2, .012, .12, EDGE);
  paint.plate(labels, 'lt', 0, deep + .008, cz(deep) - .03, .46, .115);                // the name, on the front edge of the canopy
  // Insulating rubber mat in front of the doors, and the earth strip from the frame to its pit.
  paint.box(0, face + .30, .187, w - .1, .52, .014, 0x2b2824, 'd');
  const pit = site.BOS.earthPits.find((q) => q.role === 'Main solar LT panel');
  if (pit) {
    const a = u - pit.u, b = v - pit.v, side = Math.sign(a), end = side * (w / 2 + .50);      // wall frame: a = u - pit.u is measured from the panel to the pit
    metal.box(side * (w + .5) / 2 + 0, -.30, .186, .50, .032, .006, TAPE, 'd');
    metal.box(end, -.30, .10, .006, .032, .18, TAPE);
    metal.box(side * (Math.abs(a) + w / 2 + .50) / 2, -.30, .012, Math.max(.05, Math.abs(a) - w / 2 - .50), .032, .006, TAPE, 'd');
    metal.box(side * Math.abs(a), (-.30 + b) / 2, .012, .032, Math.abs(b + .30), .006, TAPE, 'd');
  }
}

/** Tapered mast with an air terminal on a gusseted base plate; free-standing, so that nothing is stayed over the modules or across the ridge walkway. */
function drawMast({ metal, fine, site }, { u, v, z: roofZ, mast }) {
  const deck = site.BUILDING.roof.ridgeZ + .09, z = Math.abs(u) < .6 && roofZ > deck - .2 ? deck - .03 : roofZ;     // the two on the ridge stand on the walkway
  const n = fine ? 10 : 5, tube = (a, b, r0, r1, c = ZINC) => metal.rod([u, v, z + a], [u, v, z + b], r0, c, n, r1);
  metal.box(u, v, z + .055, .26, .26, .05, STEEL, 'd');
  if (fine) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { metal.face([[u + x * .03, v + y * .03, z + .08], [u + x * .13, v + y * .13, z + .08], [u + x * .03, v + y * .03, z + .26]], STEEL); for (const s of [-1, 1]) metal.box(u + x * .10 + y * s * .10, v + y * .10 + x * s * .10, z + .09, .022, .022, .022, EDGE, 'd'); }
  tube(.08, mast * .5, .036, .034); tube(mast * .5, mast * .5 + .06, .041, .041, STEEL); tube(mast * .5 + .06, mast * .86, .027, .024); tube(mast * .86, mast * .86 + .04, .031, .031, STEEL); tube(mast * .86 + .04, mast, .011, .002, 0xb58a5e);
}

function drawEarthing({ metal, paint, labels, site, fine }) {
  const west = [-1, 0, 0];
  for (const run of conductors(site)) {
    const wallwards = run.id === 'LA-4' || run.points.at(-1)[0] < 0 ? west : [1, 0, 0];
    drawStrip(metal, run.points, .032, TAPE, (i, t) => (Math.abs(t[2]) > .6 ? wallwards : [0, 0, 1]), fine ? 2.4 : 0);
    const foot = run.points.at(-1); metal.box(foot[0] - .012, foot[1], foot[2] + 1.4, .03, .075, .12, 0xb58a5e);       // test joint at hand height
    metal.box(foot[0] - .02, foot[1], foot[2] + .55, .035, .06, 1.1, 0x8f9694, 'd');                                   // guard over the lowest metre
  }
  for (const pit of site.BOS.earthPits) {
    const { u, v } = pit, z = site.groundZ(u, v);
    paint.box(u, v, z + .015, .56, .56, .07, CONCRETE, 'd'); metal.box(u, v, z + .054, .42, .42, .012, 0x5d6362, 'd');
    if (fine) { for (const s of [-1, 1]) metal.box(u + s * .13, v, z + .064, .02, .09, .012, 0x8b9291, 'd'); for (let k = -2; k <= 2; k++) metal.box(u, v + k * .07, z + .0615, .36, .012, .004, 0x757c7b, 'd'); }
    const x = u + .20, y = v + .36; metal.box(x, y, z + .27, .04, .04, .54, STEEL, 'd'); paint.box(x, y, z + .55, .19, .022, .115, 0x1f5a3a);
    for (const s of [-1, 1]) { const q = [[x + s * .088, y + s * .0125, z + .50], [x - s * .088, y + s * .0125, z + .50], [x - s * .088, y + s * .0125, z + .60], [x + s * .088, y + s * .0125, z + .60]]; paint.face(q, 0xffffff, labels.uv(pit.id)); }
  }
}

async function drawWater({ metal, paint, site, fine }, ctx) {
  const { taps, pipes, clips, valve } = water(site), item = await build(ctx, { item: 'watertap', detail: 'low' }), up = new THREE.Vector3(0, 1, 0);
  for (const points of pipes) paint.path(points, .019, 0x6f8494, fine ? 5 : 3);
  for (const [u, v, z, w, d] of clips) metal.box(u, v, z, w, d, .035, ZINC);
  paint.box(valve[0], valve[1], valve[2], .075, .075, .075, 0x6f8494); paint.box(valve[0], valve[1] - .02, valve[2] + .062, .03, .14, .022, 0xb02a20, 'd');   // stop valve with its lever
  for (const { u, v, z, turn } of taps) {   // the feed comes in on the kit item's -X side: from the south on the ridge, from the west elsewhere
    const [x, y] = site.b2p(...(turn === 'v' ? [0, 1] : [1, 0])), X = new THREE.Vector3(x, 0, -y);
    metal.kit(item, new THREE.Matrix4().makeBasis(X, up, X.clone().cross(up)).setPosition(...site.b2w(u, v, z)));
  }
}

/** The masts are the only part of the balance of system tall enough to matter for the shading analysis: a light stand-in, never drawn. */
function mastOccluder(ctx, group) {
  const { site } = ctx, b = new Batch(); b.setFrame(0, 0, 0, site.b2p(0, 1).slice(0, 2));
  for (const m of site.BOS.lightningArresters) b.rod([m.u, m.v, m.z], [m.u, m.v, m.z + m.mast * .86], .035, 0xffffff, 4, .025);
  const mesh = new THREE.Mesh(b.geometry(), new THREE.MeshBasicMaterial()); mesh.name = 'lightning-masts-occluder'; mesh.visible = false; mesh.userData.occluderCategory = 'solar';
  group.add(mesh); ctx.registerOccluder?.(mesh);
}

function* parts(kit, report) {
  const { site, metal, paint } = kit, frame = () => { for (const b of [metal, paint]) b.setFrame(0, 0, 0, site.b2p(0, 1).slice(0, 2)); };
  frame(); report.dcTrayM = Math.round(drawTrays(kit)); yield;
  drawBuried(kit); yield;
  drawLtPanel(kit); frame(); yield;
  for (const m of site.BOS.lightningArresters) drawMast(kit, m);
  drawEarthing(kit); yield;
}

/** `modules` = site.computeLayout(); the routes of site.BOS already keep clear of them (bos-route-check.js). */
export async function buildBOS(ctx, modules) {
  const { site } = ctx, fine = ctx.quality !== 'low', mat = materials(ctx), metal = new Batch(), paint = new Batch(mat.labels.plain), kit = { metal, paint, labels: mat.labels, site, fine }, group = new THREE.Group();
  group.name = 'Solar balance of system';
  const report = { modules: modules.length, strings: site.STRINGS.length, dcTrayM: 0, earthPits: site.BOS.earthPits.length, lightningArresters: site.BOS.lightningArresters.length };
  await runInSlices(ctx, parts(kit, report));
  await drawWater(kit, ctx);
  await drawAccess(ctx, metal);
  metal.mesh(group, 'Cable trays, masts, earthing and roof access', mat.metal, fine);
  paint.mesh(group, 'LT panel, trench covers, markers and earth pits', mat.paint, fine);
  mastOccluder(ctx, group);
  group.userData = { kind: 'balance-of-system', report };
  return { group, report, stats: countOf(group) };
}
