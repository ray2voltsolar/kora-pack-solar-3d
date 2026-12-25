// Lorries, motorcycles, bollard lights and the speed breaker. No badges, no plates.
import * as kitVehicles from '../kit/vehicles.js';
import * as gate from '../kit/gate.js';
import { random, spanAt } from './green-place.js';

const RED = '#b0483c';                                                  // weathered lorry red — from the satellite image
const LORRY = { l: 7.05 };

export async function vehicles(ctx, placer, parent) {
  const { site, quality } = ctx, C = site.COMPOUND, r = random(7), phone = quality === 'low', rad = Math.PI / 180;
  const lorries = C.vehicles.filter((v) => v.kind === 'lorry' || v.kind === 'smallTruck').map((v) => {
    const k = v.len / LORRY.l, body = v.kind === 'smallTruck' ? 0.76 : Math.min(1.08, k);
    return { u: v.at[0], v: v.at[1], turn: v.headingDeg * rad, size: [body, body, k], colour: v.colour === 'red' ? RED : null };
  });
  await placer.far(parent, kitVehicles, 'lorry', lorries, { name: 'Lorries in the east yard' });

  // Driveway: a row along the west kerb, front wheels to it (photo 5).
  const row = C.vehicles.find((v) => v.kind === 'motorcycles'), parked = [];
  for (let i = 0; i < row.count; i++) {
    parked.push({ u: row.at[0] + 0.15 * (r() - 0.5), v: row.at[1] + ((row.count - 1) / 2 - i) * 1.05 + 0.15 * (r() - 0.5), turn: (-90 + 16 * (r() - 0.5)) * rad });
  }
  // Shelter outside the north wall: two loose groups between the posts, front wheels to the wall.
  const s = C.motorcycleShelter, [a, b] = [s.fromB, s.toB], eu = (b[0] - a[0]) / s.length, ev = (b[1] - a[1]) / s.length, facing = Math.atan2(ev, -eu), sheltered = [];
  for (const at of phone ? [22.5, 23.6, 35.3, 36.5] : [18.4, 19.5, 22.5, 23.6, 24.9, 34.2, 35.3, 36.5, 38.6, 39.7]) {   // metres from its west end — assumed
    const d = 1.45 + 0.2 * r();
    sheltered.push({ u: a[0] + eu * at + ev * d, v: a[1] + ev * at - eu * d, turn: facing + 0.2 * (r() - 0.5) });
  }
  if (phone) return placer.far(parent, kitVehicles, 'motorcycle', [...parked, ...sheltered], { name: 'Motorcycles' });
  await placer.nearAndFar(parent, kitVehicles, 'motorcycle', parked, { name: 'Motorcycles on the driveway', within: 14, full: 3 });
  await placer.far(parent, kitVehicles, 'motorcycle', sheltered, { name: 'Motorcycles under the shelter' });
}

export async function details(ctx, placer, parent) {
  const { THREE, site, quality } = ctx, C = site.COMPOUND, D = C.driveway, drive = D.polygonB, phone = quality === 'low';
  // bollard lights: both verges beside the front building, then the east verge along the shed (photo 8)
  const spots = (phone ? [76, 90, 103] : [75, 82, 89, 96, 103]).flatMap((v) => D.besideFront.bollardsU.map((u) => ({ u, v })))
    .concat((phone ? [42, 20] : [48, 36, 24, 12]).map((v) => ({ u: spanAt(drive, v)[1] + 0.35, v })));
  await placer.far(parent, gate, 'bollardlight', spots, { name: 'Bollard lights', shadow: false });

  // speed breaker across the driveway, 6 m inside the gate: low rounded hump in worn yellow and dark blocks — assumed
  const v0 = (C.gate.westB[1] + C.gate.eastB[1]) / 2 - 6, [west, east] = spanAt(drive, v0), u0 = west + 0.15, u1 = east - 0.15;
  const blocks = 12, arc = [[-0.2, 0], [-0.11, 0.035], [0, 0.05], [0.11, 0.035], [0.2, 0]];
  const position = [], colour = [], index = [], paint = ['#a88f4e', '#47443f'].map((c) => new THREE.Color(c));
  for (let i = 0; i < blocks; i++) for (let k = 0; k < 4; k++) {
    const n = position.length / 3, c = paint[i % 2];
    for (const [j, q] of [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]]) {
      const u = u0 + (u1 - u0) * j / blocks, [dv, h] = arc[q], v = v0 + dv;
      position.push(u, site.groundZ(u, v) + h + 0.012, -v); colour.push(c.r, c.g, c.b);
    }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3)); g.setIndex(index); g.computeVertexNormals();
  const hump = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })); hump.name = 'Speed breaker'; hump.receiveShadow = true;
  parent.add(hump);
  placer.count(hump);
}
