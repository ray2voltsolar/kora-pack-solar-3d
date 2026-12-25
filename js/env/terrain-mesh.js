// ============================================================================
//  Geometry of the land outside the boundary wall (BUILDING frame in, WORLD positions out).
//    ringGeometry    rings around the plot: ring 0 is the wall line itself, the last one lies in the haze
//    ribbonGeometry  village road, side road and earth track with their shoulders
//    treelineGeometry  low woodland silhouette in the haze
// ============================================================================
import { rng, valueNoise } from './util.js';

const WALL_RINGS = [0, 1.5, 3, 4.5, 6, 7.5, 9, 10.5, 12.5, 18];   // distance from the wall, m: close together where the ground is banked up
const FAR_RINGS = [170, 230, 320, 480, 800, 1500, 2700];   // distance from the middle of the plot, m
const SHOULDER = 2.4;                                    // width over which the edge of the road runs out into the bank, m (assumed; the wall is 4.4 m from the centre line)
const SAND = 3.6;                                        // from photos 1 and 2: width of the sandy strip beside the asphalt, m
const MIDDLE = [4, -36];                                 // every wall point is in sight of this one (checked: no triangle is folded over)
// The two roads beyond the trace of site-data.js, PLAN metres, read off the satellite image, +-3 m.
const ROAD_EAST = [[121, 134.6], [146, 136], [169, 130], [210, 111], [250, 87], [292, 56]];
const ROAD_SOUTH = [[-117, -117], [-130, -141], [-144, -187], [-163, -233], [-190, -284]];
const ROAD_NORTH = [[62, 181], [68, 203], [82, 234], [94, 268], [97, 290]];

function nearest(u, v, line, closed = false) {
  let best = [Infinity];
  for (let i = closed ? 0 : 1; i < line.length; i++) {
    const a = line[(i || line.length) - 1], b = line[i], x = b[0] - a[0], y = b[1] - a[1];
    const k = Math.min(1, Math.max(0, ((u - a[0]) * x + (v - a[1]) * y) / (x * x + y * y)));
    const p = a[0] + k * x, q = a[1] + k * y, d = Math.hypot(u - p, v - q);
    if (d < best[0]) best = [d, p, q];
  }
  return best;
}
const toPolyline = (u, v, line, closed) => nearest(u, v, line, closed)[0];

function resample(line, step, closed = false) {
  const out = [];
  for (let i = 0; i < line.length - (closed ? 0 : 1); i++) {
    const a = line[i], b = line[(i + 1) % line.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
    for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  if (!closed) out.push(line.at(-1));
  return out;
}

function geometry(THREE, position, index, extra) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  for (const [name, [data, size]] of Object.entries(extra)) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
  g.setIndex(index);
  if (!extra.normal) g.computeVertexNormals();
  return g;
}

/** Attribute `zone`: distance to the road, to the track and to the wall (m), and how bare the earth is there (0..1). */
export function ringGeometry({ THREE, site, quality }) {
  const wall = site.COMPOUND.polygonB, box = site.SITE.detailBounds;
  const start = resample(wall, quality === 'low' ? 5 : 2.6, true), n = start.length;
  const position = [], normal = [], zone = [], index = [];
  const distance = (p) => toPolyline(p[0], p[1], wall, true), slope = (u, v) => site.outsideZ(u, v, distance([u, v])), h = 2.5;
  // The bank at the wall would tip the village road by up to 14 %: across the road the land keeps the level of its centre line.
  const half = site.ROAD.width / 2, level = (u, v) => {
    const [c, p, q] = nearest(u, v, site.ROAD.centerlineB), z = slope(u, v);
    return c < half + SHOULDER ? THREE.MathUtils.lerp(slope(p, q), z, THREE.MathUtils.smoothstep(c, half + .4, half + SHOULDER)) : z;
  };
  const roads = [site.ROAD.centerlineB, site.SIDE_ROAD.centerlineB];
  let rows = 0;
  const addRow = (at) => {
    for (let i = 0; i < n; i++) {
      const [u, v, d] = at(i);
      position.push(...site.b2w(u, v, d ? level(u, v) : site.outsideZ(u, v, 0)));
      // Shaded from the wider slope: the creases of the bank at the corners of the wall do not show.
      const su = (level(u - h, v) - level(u + h, v)) / (2 * h), sv = (level(u, v - h) - level(u, v + h)) / (2 * h), l = Math.hypot(su, sv, 1), [x, y] = site.b2p(su / l, sv / l);
      normal.push(x, 1 / l, -y);
      // from photos 1, 2 and 7: orange earth along the north wall and in front of the gate; dry grass on the west verge
      // Only on the plot's side of the village road: beyond it the scrub begins again.
      const plotSide = 1 - THREE.MathUtils.smoothstep(v - nearest(u, v, site.ROAD.centerlineB)[2], 4, 14);
      const north = plotSide * THREE.MathUtils.smoothstep(v, 78, 96), east = plotSide * THREE.MathUtils.smoothstep(u, 38, 48) * THREE.MathUtils.smoothstep(v, 45, 75);
      zone.push(Math.min(...roads.map((r) => toPolyline(u, v, r))), toPolyline(u, v, site.TRACK.centerlineB), d, Math.max(.36, .92 * north, .90 * east));
    }
    if (rows++) for (let i = 0; i < n; i++) {
      const b = (rows - 1) * n + i, a = b - n, j = (i + 1) % n - i;
      index.push(a, b, b + j, a, b + j, a + j);
    }
  };
  const rays = start.map(([u, v]) => {
    const x = u - MIDDLE[0], y = v - MIDDLE[1], r = Math.hypot(x, y), dir = [x / r, y / r];
    const at = (t) => [MIDDLE[0] + dir[0] * t, MIDDLE[1] + dir[1] * t];
    const [px, py] = site.b2p(...at(0)), [qx, qy] = site.b2p(...at(1)), dx = qx - px, dy = qy - py;
    const edge = Math.min(((dx > 0 ? box.maxX : box.minX) - px) / dx, ((dy > 0 ? box.maxY : box.minY) - py) / dy);
    return { at, r, edge };
  });
  addRow((i) => [...start[i], 0]);                        // exactly the wall line
  let last = rays;
  for (const d of WALL_RINGS.slice(1)) {
    const t = rays.map(({ at, r, edge }) => {
      let a = r, b = edge;
      for (let k = 0; k < 18; k++) { const m = (a + b) / 2; if (distance(at(m)) < d) a = m; else b = m; }
      return b;
    });
    addRow((i) => [...rays[i].at(t[i]), d]);
    last = t;
  }
  for (const k of [.33, .66, 1]) addRow((i) => { const p = rays[i].at(last[i] + (rays[i].edge - last[i]) * k); return [...p, distance(p)]; });
  for (const r of FAR_RINGS) addRow((i) => { const p = rays[i].at(Math.max(r, rays[i].edge * (1 + r / 2700))); return [...p, distance(p)]; });
  return geometry(THREE, position, index, { zone: [zone, 4], normal: [normal, 3] });
}

/** Height of the drawn land (not of the exact slope) at a PLAN point, so that nothing laid on it dips below a flat triangle. */
function levelOf(land) {
  const p = land.attributes.position.array, index = land.index.array;
  return (x, y) => {
    for (let i = 0; i < index.length; i += 3) {
      const a = 3 * index[i], b = 3 * index[i + 1], c = 3 * index[i + 2], ax = p[a] - x, az = p[a + 2] + y, bx = p[b] - x, bz = p[b + 2] + y, cx = p[c] - x, cz = p[c + 2] + y;
      const wa = bx * cz - bz * cx, wb = cx * az - cz * ax, wc = ax * bz - az * bx, sum = wa + wb + wc;
      if (sum && wa / sum >= -1e-6 && wb / sum >= -1e-6 && wc / sum >= -1e-6) return (wa * p[a + 1] + wb * p[b + 1] + wc * p[c + 1]) / sum;
    }
    return null;
  };
}

/** Attribute `zone`: metres from the centre line, half width, kind (0 asphalt, 1 loose earth, 2 earth track) and strength. */
export function ribbonGeometry({ THREE, site, quality }, land) {
  const position = [], lane = [], index = [];
  const near = quality === 'low' ? 4 : 2, level = levelOf(land);
  function ribbon(line, half, reach, kind, columns, strength = () => 1, step = near) {
    const pts = resample(line, step), length = [0];
    for (let i = 1; i < pts.length; i++) length.push(length[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const base = position.length / 3, w = columns + 1;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 2)], b = pts[Math.min(pts.length - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      for (let k = 0; k < w; k++) {
        const c = reach * (2 * k / columns - 1), u = p[0] + nx * c, v = p[1] + ny * c;
        const hidden = site.insideCompound(u, v);           // the shoulder ends at the wall
        position.push(...site.b2w(u, v, (hidden ? site.outsideZ(u, v, 0) : level(...site.b2p(u, v)) ?? site.groundZ(u, v)) + .03));
        lane.push(c, half, kind, hidden ? -.6 : strength(length[i], length.at(-1)));
      }
      if (i) for (let k = 0; k < columns; k++) { const q = base + i * w + k; index.push(q - w, q + 1, q - w + 1, q - w, q, q + 1); }
    });
  }
  const { ROAD, SIDE_ROAD, TRACK } = site, toB = (line) => line.map(([x, y]) => site.p2b(x, y));
  const end = (s, L) => Math.min(1, (L - s) / 30), half = ROAD.width / 2;
  const far = [[ROAD.centerlineB[0], ...toB(ROAD_EAST)], [ROAD.centerlineB.at(-1), ...toB(ROAD_SOUTH)], [SIDE_ROAD.centerlineB.at(-1), ...toB(ROAD_NORTH)]];
  const roads = [SIDE_ROAD.centerlineB, ROAD.centerlineB];
  ribbon(TRACK.centerlineB, TRACK.width / 2, TRACK.width / 2 + 1.6, 2, 4, (s, L) => Math.min(1, (L - s) / 14));   // 1.6: assumed spread of the loose edge
  for (const line of roads) ribbon(line, half, half + SAND, 1, 4);
  for (const line of far) ribbon(line, half, half + SAND, 1, 2, end, 9);
  for (const line of far) ribbon(line, half, half + .3, 0, 2, end, 9);
  for (const line of roads) ribbon(line, half, half + .3, 0, 2);
  return geometry(THREE, position, index, { zone: [lane, 4] });
}

/** From photo 3: loose stones along both edges of the village road before the gate. They join the land mesh (same draw
 *  call and material; zone.w = -1, zone.x and .y are the tones of the stone). Sizes and counts assumed. */
export function strewStones({ THREE, site, quality }, land) {
  const random = rng(9127), level = levelOf(land), { ROAD, SIDE_ROAD, COMPOUND } = site;
  const { westB, eastB } = COMPOUND.gate, mid = [(westB[0] + eastB[0]) / 2, (westB[1] + eastB[1]) / 2];
  const half = ROAD.width / 2, position = [], normal = [], zone = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), x = new THREE.Vector3();
  const face = (p, q, r, tone) => {
    a.fromArray(p); n.subVectors(b.fromArray(q), a).cross(x.subVectors(c.fromArray(r), a)).normalize();
    for (const v of [p, q, r]) { position.push(...v); normal.push(n.x, n.y, n.z); zone.push(tone[0], tone[1], 0, -1); }
  };
  const stone = (u, v, r, tone) => {
    if (site.insideCompound(u, v) || toPolyline(u, v, SIDE_ROAD.centerlineB) < half - .1 || toPolyline(u, v, ROAD.centerlineB) < half - .4) return false;
    const y = level(...site.b2p(u, v));
    if (y === null) return false;
    // A flat-topped, lopsided chunk: five corners on the ground, three on top (9 triangles).
    const [cx, , cz] = site.b2w(u, v, 0), turn = random() * 6.283, long = .55 + .35 * random();
    const ex = Math.cos(turn), ez = Math.sin(turn), at = (w, q, h) => {
      const i = Math.cos(w) * q, j = Math.sin(w) * q * long;
      return [cx + ex * i - ez * j, y + h, cz - ez * i - ex * j];
    };
    const foot = [], top = [], lean = random() * 6.283;
    for (let s = 0; s < 5; s++) foot.push(at((s + .5 * random()) * 6.283 / 5, r * (.75 + .5 * random()), .014));
    for (let s = 0; s < 3; s++) top.push(at((s + .2 + .6 * random()) * 6.283 / 3, r * (.3 + .35 * random()), .03 + r * (.18 + .24 * random() + .12 * Math.cos(s * 2.09 + lean))));
    const up = (p, q, w) => {                             // wound so that the face looks up and out
      n.subVectors(b.fromArray(q), a.fromArray(p)).cross(x.subVectors(c.fromArray(w), a));
      if (n.y > 0) face(p, q, w, tone); else face(q, p, w, tone);
    };
    up(...top);
    for (let s = 0, t = 0; s < 5 || t < 3;) {             // the band between the two rings, walked round by angle
      if (t >= 3 || (s < 5 && (s + 1) / 5 <= (t + 1) / 3)) { up(foot[s % 5], foot[(s + 1) % 5], top[t % 3]); s++; }
      else { up(top[t % 3], top[(t + 1) % 3], foot[s % 5]); t++; }
    }
    return true;
  };
  // Points along the road, every 0.5 m, close enough to the gate to be seen from the ground. Stones lie in small groups.
  const line = resample(ROAD.centerlineB, .5).filter((p) => Math.hypot(p[0] - mid[0], p[1] - mid[1]) < 30);
  const count = quality === 'low' ? 40 : 75;
  for (let i = 0, made = 0; made < count && i < count && line.length > 2; i++) {
    const k = 1 + Math.floor(random() * (line.length - 2)), p = line[k], d = [line[k + 1][0] - line[k - 1][0], line[k + 1][1] - line[k - 1][1]];
    const l = Math.hypot(...d), side = random() < .5 ? -1 : 1, off = side * (half - .3 + 1.3 * random() ** 1.6);
    const u = p[0] - d[1] / l * off, v = p[1] + d[0] / l * off, group = 1 + Math.floor(3.4 * random() * random());
    for (let g = 0; g < group && made < count; g++) {
      const r = random() < .10 ? .11 + .05 * random() : .045 + .055 * random() ** 1.4;
      if (stone(u + (g ? (random() - .5) * .7 : 0), v + (g ? (random() - .5) * .7 : 0), r, [random(), random()])) made++;
    }
  }
  // From photo 3: a small heap of grey rubble on the shoulder in the foreground. Place read off the still, +-1 m.
  for (let i = 0; i < (quality === 'low' ? 10 : 22); i++) {
    const t = random() * 6.283, q = Math.sqrt(random()), r = .06 + .10 * random() ** 2;
    stone(55.3 + Math.cos(t) * q * 1.5, 134.6 + Math.sin(t) * q * .8, r * .9, [.50 + .3 * random(), .15 + .4 * random()]);
  }
  const old = land.attributes, join = (name, more, size) => {
    const data = new Float32Array(old[name].array.length + more.length);
    data.set(old[name].array); data.set(more, old[name].array.length);
    return new THREE.Float32BufferAttribute(data, size);
  };
  const base = old.position.count, g = new THREE.BufferGeometry();
  g.setAttribute('position', join('position', position, 3));
  g.setAttribute('normal', join('normal', normal, 3));
  g.setAttribute('zone', join('zone', zone, 4));
  g.setIndex([...land.index.array, ...Array.from({ length: position.length / 3 }, (_, i) => base + i)]);
  land.dispose();
  return g;
}

/** From photos 1, 2 and 7: flat country, woodland to the horizon. Distances and heights assumed. */
export function treelineGeometry({ THREE, site, quality }) {
  const position = [], color = [], index = [], n = quality === 'low' ? 220 : 420;
  for (const [radius, height, seed] of [[640, 8, 3], [1050, 13, 7]]) {
    const base = position.length / 3;
    for (let i = 0; i <= n; i++) {
      const a = 2 * Math.PI * (i % n) / n, x = Math.cos(a), y = Math.sin(a);
      const stand = valueNoise(x * 9 + 20, y * 9 + 20, seed), crown = valueNoise(x * 60 + 90, y * 60 + 90, seed + 1);
      const r = radius * (1 + .16 * (stand - .5)), h = height * (.25 + .8 * stand + .5 * crown), z = site.groundZAt(x * r, y * r);
      position.push(x * r, z - 2, -y * r, x * r, z + h, -y * r);
      const s = .8 + .4 * crown;
      color.push(.088 * s, .094 * s, .056 * s, .135 * s, .147 * s, .082 * s);
      if (i) { const q = base + 2 * i; index.push(q - 2, q, q + 1, q - 2, q + 1, q - 1); }
    }
  }
  const g = geometry(THREE, position, index, { color: [color, 3] });
  const normal = g.attributes.normal;
  for (let i = 0; i < normal.count; i++) normal.setXYZ(i, 0, 1, 0);   // crowns are lit from the sky, whichever way they face
  return g;
}
