// ============================================================================
//  BALANCE OF SYSTEM — the way up to the roofs from site.BOS.access: caged ladder on its own steel frame at the open east side of the
//  extension, handrailed walkway up the east edge, steel steps over the cable tray onto the main roof, handrail along the gable to
//  the ridge. The ladder is a kit item. The kit's guardrail has stays 0.6 m deep that would stand on modules or in the way, so the
//  handrail here is a slim one clamped to the walkway and to the gable flashing. Sizes are assumed.
// ============================================================================
import * as THREE from 'three';
import { build } from '../kit/roofaccess.js';
import { shade } from './bos-mesh.js';
import { sheetZ } from './bos-route.js';

const ZINC = 0xb3b9ba, EDGE = 0xc6cbcb, STEEL = 0x868e90, GRATE = 0x6d7575, YELLOW = 0xd9ab2f, LADDER = 0xd6a21e;
const DECK = .115, RAIL = 1.05;                                       // walking surface and handrail above it, m

/** Handrail through `points` (feet): posts, top and middle rail. */
function handrail(metal, points, fine, { spacing = fine ? 1.9 : 2.6, height = RAIL, toe = true } = {}) {
  const sides = fine ? 5 : 3, lift = (p, h) => [p[0], p[1], p[2] + h];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / spacing)), at = (k) => a.map((x, j) => x + (b[j] - x) * k / n);
    for (const h of [height, height * .53]) metal.path([lift(a, h), lift(b, h)], .021, EDGE, sides);
    for (let k = i > 1 ? 1 : 0; k <= n; k++) { const p = at(k); metal.path([lift(p, -.06), lift(p, height)], .021, ZINC, sides); if (fine) metal.box(p[0], p[1], p[2] - .03, .09, .09, .012, STEEL, 'd'); }
    if (toe && fine) metal.face([lift(a, .02), lift(b, .02), lift(b, .12), lift(a, .12)], shade(ZINC, .94));
  }
}

/** Open steel grating as bearing bars in a frame, along v from v0 to v1 on the sheet. */
function grating(metal, site, u, half, v0, v1, fine) {
  const z = (v) => sheetZ(site, u, v) + DECK, bay = 1.15, n = Math.round((v1 - v0) / bay), quad = (u0, u1, a, b, dz, c) => metal.face([[u0, a, z(a) + dz], [u1, a, z(a) + dz], [u1, b, z(b) + dz], [u0, b, z(b) + dz]], c);
  quad(u - half, u + half, v0, v1, -.022, 0x3f4545);
  for (const s of [-1, 1]) { quad(u + s * half - .018, u + s * half + .018, v0, v1, 0, ZINC); const e = u + s * (half + .018); metal.face([[e, v0, z(v0) - .045], [e, v1, z(v1) - .045], [e, v1, z(v1)], [e, v0, z(v0)]], STEEL); }
  for (let i = 0; i <= n; i++) {
    const v = v0 + (v1 - v0) * i / n; quad(u - half, u + half, v - .012, v + .012, .001, ZINC);
    metal.box(u, v, z(v) - .045 - .035, half * 2, .041, .07, STEEL, 'td');                         // foot channel on the sheet crests
  }
  if (!fine) { quad(u - half, u + half, v0, v1, -.004, GRATE); return; }
  for (let i = 1; i < 17; i++) { const a = u - half + i * half / 8.5; quad(a - .0035, a + .0035, v0, v1, 0, EDGE); }
  for (let v = v0 + .1; v < v1; v += .1) quad(u - half, u + half, v - .004, v + .004, -.003, ZINC);
}

/** Plate on two ramps over a tray: `along` = direction of the tray, `half` = half the width of the way, `base`(across) = level the ramps start on. */
export function stepOver(metal, { u, v, along, half }, level, { rise = .215, foot = .045, reach = .42, flat = .16 } = {}) {
  const P = (a, b, h) => { const q = along === 'u' ? [u + a, v + b] : [u + b, v + a]; return [...q, level(...q) + h]; }, across = [[-reach, foot], [-flat, rise], [flat, rise], [reach, foot]], turn = along === 'u';
  for (let i = 1; i < across.length; i++) {
    const [b0, h0] = across[i - 1], [b1, h1] = across[i], q = [P(-half, b0, h0), P(half, b0, h0), P(half, b1, h1), P(-half, b1, h1)];
    metal.face(turn ? q : q.reverse(), i === 2 ? 0x9aa2a3 : STEEL);
  }
  for (const s of [-1, 1]) { const b = s * flat, q = [P(-half, b - .02, rise + .002), P(half, b - .02, rise + .002), P(half, b + .02, rise + .002), P(-half, b + .02, rise + .002)]; metal.face(turn ? q : q.reverse(), YELLOW); }
  for (const a of [-half, half]) metal.face([P(a, -flat, .02), P(a, flat, .02), P(a, flat, rise), P(a, -flat, rise)], ZINC);
}

export async function drawAccess(ctx, metal) {
  const { site } = ctx, fine = ctx.quality !== 'low', { ladder, route, stair, width } = site.BOS.access, ext = site.BUILDING.ext, roof = site.BUILDING.roof;
  const u = route[0].u, half = width / 2, foot = site.groundZ(ladder.u, ladder.v), height = ladder.topZ + .28 - foot;
  // Ladder: the kit item faces away from the building; its landing reaches back over the roof edge.
  const item = await build(ctx, { item: 'catladder', detail: fine ? 'high' : 'low', height }), out = site.b2p(1, 0), side = site.b2p(0, 1);
  const world = (p) => new THREE.Vector3(p[0], p[2] || 0, -p[1]), back = world(out).negate(), up = new THREE.Vector3(0, 1, 0);
  metal.kit(item, new THREE.Matrix4().makeBasis(up.clone().cross(back), up, back).setPosition(...site.b2w(ladder.u, ladder.v, foot)), LADDER);   // painted safety yellow, like the site's guard rails
  metal.setFrame(0, 0, 0, side.slice(0, 2));
  // Steel frame between the ladder and the edge of the roof: the east side of the extension has no wall to fix it to.
  const post = ladder.u - .26, tie = ladder.topZ - .55, slab = foot + .05;        // the floor of the extension runs out to just beyond the posts, 0.05 m high (as built)
  for (const s of [-1, 1]) { metal.box(post, ladder.v + s * .23, (slab + tie) / 2, .08, .08, tie - slab, STEEL, 'd'); metal.box((post + ext.u1 - .1) / 2, ladder.v + s * .23, tie - .04, post - ext.u1 + .1, .07, .08, STEEL); metal.box(post - .03, ladder.v + s * .23, slab + .01, .16, .2, .02, STEEL, 'd'); }
  for (const h of [1.6, 3.4, 5.0]) metal.box(post, ladder.v, h, .06, .46, .06, STEEL);
  // Walkway up the east edge, rails on both sides, open only towards the landing.
  const v0 = ladder.v - .42, stairFoot = roof.v0 - 1.16, at = (x, v, h = DECK) => [x, v, sheetZ(site, x, v) + h];
  grating(metal, site, u, half, v0, stairFoot, fine);
  const west = u - half - .02, east = u + half + .02;
  handrail(metal, [at(ladder.u - .98, v0), at(west, v0), at(west, stairFoot)], fine);
  handrail(metal, [at(east, ladder.v + .48), at(east, stairFoot)], fine);
  // Steps: four rises onto a small platform that bridges the cable tray inside the gable edge.
  const top = roof.v0 + .62, platform = sheetZ(site, u, roof.v0 + .3) + .235, low = sheetZ(site, u, stairFoot) + DECK, n = 4, going = (roof.v0 - .05 - stairFoot) / (n - 1), rise = (platform - low) / n;
  for (let i = 1; i < n; i++) { const v = stairFoot + (i - .5) * going; metal.box(u, v, low + i * rise - .018, width, going + .02, .036, 0x8f9798); metal.box(u, v - going / 2 - .002, low + i * rise - .018, width, .012, .038, YELLOW, 'fd'); }
  metal.box(u, (roof.v0 - .05 + top) / 2, platform - .018, width, top - roof.v0 + .05, .036, 0x9aa2a3); metal.box(u, roof.v0 - .057, platform - .018, width, .012, .038, YELLOW, 'fd');
  for (const s of [-1, 1]) {
    const x = u + s * (half + .012), a = [x, stairFoot, low], b = [x, roof.v0 - .05, platform], c = [x, top, platform];
    for (const [p, q] of [[a, b], [b, c]]) metal.face([[p[0], p[1], p[2] - .12], [q[0], q[1], q[2] - .12], [q[0], q[1], q[2] + .02], [p[0], p[1], p[2] + .02]], STEEL);
    metal.box(x, top - .04, platform - .115, .04, .04, .20, STEEL, 'td');
    handrail(metal, s < 0 ? [a, b] : [a, b, c], fine, { spacing: 1.2, toe: false });
  }
  // Gable strip: handrail on the open edge up to the ridge walkway.
  const edge = roof.v0 + .06, zAt = (x) => [x, edge, sheetZ(site, x, edge) + .05];
  handrail(metal, [zAt(west), zAt(roof.ridgeU + .75)], fine, { toe: false });
}
