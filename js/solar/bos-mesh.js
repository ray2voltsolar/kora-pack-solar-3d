// ============================================================================
//  BALANCE OF SYSTEM — the mesh writer, the two shared materials and the sheet of equipment plates.
//  A Batch takes positions [a, b, z] in the frame set with setFrame(): the BUILDING frame (u, v, z) for routes, or a wall frame
//  (a = along the wall, to the left of somebody who faces it; b = out of the wall; z = up) for equipment.
// ============================================================================
import * as THREE from 'three';

const colours = new Map();
export const add = (a, b, k = 1) => a.map((x, i) => x + k * b[i]);
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const n = Math.hypot(...a) || 1; return a.map((x) => x / n); };
export const distance = (a, b) => Math.hypot(...add(a, b, -1));
/** The colour a little lighter or darker: neighbouring sheets are never quite the same. */
export const shade = (hex, k) => [16, 8, 0].reduce((v, s) => v | Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * k))) << s, 0);

export class Batch {
  /** `plainUV`: a white texel of the plate sheet; batches without it carry no uv. */
  constructor(plainUV = null) { this.plainUV = plainUV; this.positions = []; this.normals = []; this.colours = []; this.uv = []; this.indices = []; this.setFrame(); }
  /** Origin (plan x, y and level z) and the plan direction of the b axis. */
  setFrame(x = 0, y = 0, z = 0, normal = [0, 1]) { this.origin = [x, y, z]; this.outward = normal; return this; }
  vertex(p, n, c, uv) {
    const [x, y, z] = this.origin, [nx, ny] = this.outward;
    this.positions.push(x + ny * p[0] + nx * p[1], z + p[2], -y + nx * p[0] - ny * p[1]);
    this.normals.push(ny * n[0] + nx * n[1], n[2], nx * n[0] - ny * n[1]);
    if (!colours.has(c)) colours.set(c, new THREE.Color(c));
    const k = colours.get(c); this.colours.push(k.r, k.g, k.b);
    if (this.plainUV) this.uv.push(...(uv || this.plainUV));
  }
  /** Flat polygon, counter-clockwise seen from outside. */
  face(points, c, uv, normals) {
    const k = this.positions.length / 3, n = normals ? null : unit(cross(add(points[1], points[0], -1), add(points[2], points[0], -1)));
    points.forEach((p, i) => this.vertex(p, normals ? normals[i] : n, c, uv && uv[i]));
    for (let i = 1; i < points.length - 1; i++) this.indices.push(k, k + i, k + i + 1);
  }
  /** Box round its centre; `skip` leaves out faces: l r (a), b f (b: back, front), d t (z: bottom, top). */
  box(x, y, z, w, d, h, c, skip = '') {
    const a = x - w / 2, b = x + w / 2, l = y - d / 2, r = y + d / 2, f = z - h / 2, t = z + h / 2;
    const p = [[a, l, f], [b, l, f], [b, r, f], [a, r, f], [a, l, t], [b, l, t], [b, r, t], [a, r, t]];
    for (const [key, ...face] of [['t', 4, 5, 6, 7], ['b', 0, 1, 5, 4], ['r', 1, 2, 6, 5], ['f', 2, 3, 7, 6], ['l', 3, 0, 4, 7], ['d', 3, 2, 1, 0]]) if (!skip.includes(key)) this.face(face.map((i) => p[i]), c);
  }
  rod(a, b, r, c, sides = 8, r2 = r, cap = false) {
    const delta = add(b, a, -1), length = Math.hypot(...delta); if (length < 1e-7) return;
    const axis = unit(delta), u = unit(cross(axis, Math.abs(axis[2]) > .9 ? [0, 1, 0] : [0, 0, 1])), v = cross(axis, u), lower = [], upper = [], norm = [];
    for (let i = 0; i < sides; i++) {
      const t = 2 * Math.PI * (i + .5) / sides, n = u.map((e, j) => e * Math.cos(t) + v[j] * Math.sin(t));
      norm.push(unit(n.map((e, j) => e + axis[j] * (r - r2) / length))); lower.push(add(a, n, r)); upper.push(add(b, n, r2));
    }
    for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; this.face([lower[i], lower[j], upper[j], upper[i]], c, null, sides > 4 ? [norm[i], norm[j], norm[j], norm[i]] : null); }
    if (cap) { this.face(lower.reverse(), c); this.face(upper, c); }
  }
  /** Cable or pipe along a polyline, closed at the bends. */
  path(points, r, c, sides = 6) {
    let u, ring0, normal0;
    points.forEach((p, i) => {
      const before = unit(add(p, points[Math.max(0, i - 1)], -1)), after = unit(add(points[Math.min(i + 1, points.length - 1)], p, -1)), t = unit(add(before, after));
      if (!u) u = unit(cross(t, Math.abs(t[2]) > .9 ? [0, 1, 0] : [0, 0, 1]));
      const v = unit(cross(t, u)); u = cross(v, t);
      const ring = [], normal = [];
      for (let j = 0; j < sides; j++) { const a = j * 2 * Math.PI / sides, n = u.map((k, m) => k * Math.cos(a) + v[m] * Math.sin(a)); normal.push(n); ring.push(add(p, n, r)); }
      if (ring0) for (let j = 0; j < sides; j++) { const k = (j + 1) % sides; this.face([ring0[j], ring0[k], ring[k], ring[j]], c, null, [normal0[j], normal0[k], normal[k], normal[j]]); }
      ring0 = ring; normal0 = normal;
    });
  }
  /** Cast housing: rounded corners and a second radius on the lid. */
  housing(x, y, z, w, d, h, r, c, steps = 4) {
    const rings = [[-d / 2, .012], [-d / 2 + Math.min(.014, d * .18), 0], [d / 2 - Math.min(.025, d * .36), 0], [d / 2 - Math.min(.008, d * .12), .007], [d / 2, .023]].filter((_, i) => steps > 2 || i % 4 === 0 || i === 2).map(([offset, bevel]) => {
      const inset = Math.min(bevel, r * .72), ring = [];
      for (let k = 0; k < 4; k++) for (let j = 0; j <= steps; j++) {
        const a = (k + j / steps) * Math.PI / 2;
        ring.push([x + (k === 0 || k === 3 ? 1 : -1) * (w / 2 - r) + (r - inset) * Math.cos(a), y + offset, z + (k < 2 ? 1 : -1) * (h / 2 - r) + (r - inset) * Math.sin(a)]);
      }
      return ring;
    });
    for (let k = 1; k < rings.length; k++) for (let i = 0; i < rings[k].length; i++) { const j = (i + 1) % rings[k].length; this.face([rings[k - 1][i], rings[k][i], rings[k][j], rings[k - 1][j]], c); }
    this.face(rings.at(-1).slice().reverse(), c);
  }
  /** Plate of the sheet `labels`, facing out of the wall (or, with `flat`, lying on the ground, read from the b = -infinity side). */
  plate(labels, id, x, y, z, w, h, flat = false) {
    const at = (p, q) => (flat ? [x + p, y + q, z] : [x - p, y, z + q]);
    this.face([at(-w / 2, -h / 2), at(w / 2, -h / 2), at(w / 2, h / 2), at(-w / 2, h / 2)], 0xffffff, labels.uv(id));
  }
  /** Merges a part of the asset kit (vertex colours, Y up), placed by a WORLD matrix. `paint` (hex): every surface in this coating. */
  kit(item, matrix, paint = null) {
    const coat = paint === null ? null : new THREE.Color(paint);
    const p = new THREE.Vector3(), turn = new THREE.Matrix3().getNormalMatrix(matrix);
    for (const { geometry } of item.parts) {
      const { position, normal, color } = geometry.attributes, k = this.positions.length / 3, count = geometry.index ? geometry.index.count : position.count;
      for (let i = 0; i < position.count; i++) {
        this.positions.push(...p.fromBufferAttribute(position, i).applyMatrix4(matrix)); this.normals.push(...p.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize());
        if (coat) { const k = Math.min(1.15, color.getY(i) / .42); this.colours.push(coat.r * k, coat.g * k, coat.b * k); } else this.colours.push(color.getX(i), color.getY(i), color.getZ(i));
        if (this.plainUV) this.uv.push(...this.plainUV);
      }
      for (let i = 0; i < count; i++) this.indices.push(k + (geometry.index ? geometry.index.getX(i) : i));
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    for (const [key, values, size] of [['position', this.positions, 3], ['normal', this.normals, 3], ['color', this.colours, 3], ['uv', this.uv, 2]]) if (values.length) g.setAttribute(key, new THREE.Float32BufferAttribute(values, size));
    g.setIndex(this.indices); g.computeBoundingSphere(); return g;
  }
  mesh(group, name, material, shadow) {
    if (!this.indices.length) return null;
    const mesh = new THREE.Mesh(this.geometry(), material);
    mesh.name = name; mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.userData.noOcclusion = true;   // the masts alone count in the shading analysis (bos.js)
    group.add(mesh); return mesh;
  }
}

export const countOf = (group) => {
  let tris = 0, drawCalls = 0;
  group.traverse((o) => { if (o.isMesh && o.visible) { drawCalls++; tris += o.geometry.index.count / 3 * (o.isInstancedMesh ? o.count : 1); } });
  return { tris, drawCalls };
};

const cache = new WeakMap();
/** { metal, paint, labels } of this scene: bare metal, and paint, plastic and concrete together with the printed plates. */
export function materials(ctx) {
  if (cache.has(ctx)) return cache.get(ctx);
  const labels = plateSheet(ctx);
  const m = { labels,
    metal: new THREE.MeshStandardMaterial({ name: 'bos-galvanised', vertexColors: true, roughness: .50, metalness: .42, side: THREE.DoubleSide }),
    paint: new THREE.MeshStandardMaterial({ name: 'bos-paint-and-plates', vertexColors: true, roughness: .55, metalness: .04, map: labels.map }) };
  cache.set(ctx, m); return m;
}

/** One drawing sheet for every plate: { map, uv(id), plain }. Ids: station ids, inverter ids, earth pit ids and the names below. */
function plateSheet(ctx) {
  const { site } = ctx, K = site.CONFIG, S = ctx.isPhone ? 256 : 512, cv = document.createElement('canvas'), cells = {};
  cv.width = cv.height = S;
  const c = cv.getContext('2d'); c.scale(S / 512, S / 512); c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 512); c.textAlign = 'center'; c.textBaseline = 'middle';
  const plate = (id, x, y, w, h, back, ink, lines) => {
    cells[id] = [x, y, w, h]; c.fillStyle = back; c.fillRect(x, y, w, h); c.strokeStyle = c.fillStyle = ink; c.lineWidth = h > 40 ? 2 : 1; c.strokeRect(x + 2.5, y + 2.5, w - 5, h - 5);
    for (const [text, size, at] of lines) { c.font = `bold ${size}px Arial, Helvetica, sans-serif`; c.fillText(text, x + w / 2, y + at, w - 12); }
  };
  const NAVY = '#20384f', PAPER = '#f6f6f2', YELLOW = '#ffc42e', INK = '#191919', span = (ids) => (ids.length > 1 ? `${ids[0]} to ${ids.at(-1)}` : ids[0]);
  site.INVERTER_STATIONS.forEach((s, i) => plate(s.id, i % 2 * 256, (i >> 1) * 64, 256, 64, NAVY, PAPER, [[`Inverter station ${s.id.slice(3)}`, 27, 23], [span(s.inverters), 19, 47]]));
  plate('lt', 0, 128, 256, 64, NAVY, PAPER, [['Solar LT panel', 31, 33]]);
  plate('ac', 256, 128, 256, 64, PAPER, NAVY, [['AC combiner panel', 26, 33]]);
  const hazard = (id, x, title, sub) => {
    plate(id, x, 192, 128, 128, YELLOW, INK, [[title, 19, 92], [sub, 16, 112]]);
    c.lineWidth = 5; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x + 64, 203); c.lineTo(x + 100, 267); c.lineTo(x + 28, 267); c.closePath(); c.stroke();
    c.beginPath(); c.moveTo(x + 69, 220); c.lineTo(x + 53, 243); c.lineTo(x + 63, 242); c.lineTo(x + 57, 260); c.lineTo(x + 76, 236); c.lineTo(x + 66, 237); c.fill();
  };
  hazard('dcHazard', 0, 'DANGER', `Up to ${K.inverterMaxDcV.toLocaleString('en-IN')} V DC`); hazard('acHazard', 128, 'DANGER', '415 V AC');
  plate('logger', 256, 192, 128, 32, PAPER, NAVY, [['Data logger', 17, 17]]);
  plate('powder', 384, 192, 64, 32, PAPER, '#8d1f18', [['ABC', 18, 11], ['Dry powder', 10, 24]]); plate('co2', 448, 192, 64, 32, PAPER, INK, [['CO₂', 19, 17]]);
  plate('dc', 256, 224, 128, 32, YELLOW, INK, [['Solar DC cables', 15, 17]]); plate('cable', 384, 224, 128, 32, YELLOW, INK, [['Cable below', 17, 17]]);
  plate('isolator', 256, 256, 128, 32, PAPER, INK, [['DC isolators', 16, 17]]); cells.white = [390, 262, 116, 20];
  plate('rating', 256, 288, 128, 32, '#e4e6e1', '#3c4647', [[`${K.inverterKw} kW`, 17, 11], [`${K.mpptPerInverter} MPPT inputs`, 11, 24]]);
  site.INVERTERS.forEach((v, i) => plate(v.id, i % 4 * 128, 320 + (i >> 2) * 32, 128, 32, NAVY, PAPER, [[v.id, 21, 17]]));
  // Free cells beside the last inverter plate and the earth pit plates: the safety notice and the duties of the LT panel.
  [['authorised', 128, 416, 'Authorised persons only', '#8d1f18', PAPER], ['lt-out', 256, 416, 'Outgoing feeder', PAPER, INK], ['lt-in-a', 384, 416, 'Incomer: ST-1, ST-2', PAPER, INK], ['lt-in-b', 256, 480, 'Incomer: ST-3, ST-4', PAPER, INK], ['lt-meter', 384, 480, 'Energy metering', PAPER, INK]]
    .forEach(([id, x, y, text, back, ink]) => plate(id, x, y, 128, 32, back, ink, [[text, 15, 17]]));
  site.BOS.earthPits.forEach((p, i) => plate(p.id, i % 8 * 64, 448 + (i >> 3) * 32, 64, 32, '#1f5a3a', PAPER, [[p.id, 17, 17]]));
  const map = new THREE.CanvasTexture(cv); map.name = 'bos-plates'; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = Math.min(16, ctx.maxAnisotropy || 1);
  const uv = (id) => { const [x, y, w, h] = cells[id], [a, b, t, d] = [x + .7, x + w - .7, y + .7, y + h - .7].map((q) => q / 512); return [[a, 1 - d], [b, 1 - d], [b, 1 - t], [a, 1 - t]]; };
  const [x, y, w, h] = cells.white;
  return { map, uv, plain: [(x + w / 2) / 512, 1 - (y + h / 2) / 512] };
}
