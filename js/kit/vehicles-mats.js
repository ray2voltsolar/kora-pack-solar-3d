// Shared materials and a small geometry collector for the vehicles kit. Every surface keeps vertex colours;
// the trim material reads roughness and metalness from an 8-texel palette addressed by uv, so tyres, chrome,
// plastic and lamps of one vehicle are a single draw call.
export const FINISH = { plastic: 0, rubber: 1, alloy: 2, chrome: 3, lamp: 4, fabric: 5, cast: 6, gloss: 7 };
//                    plastic      rubber       alloy        chrome       lamp         fabric       cast         gloss
const ROUGH_METAL = [[.62, .02], [.93, 0], [.36, .45], [.20, .55], [.14, .05], [.86, 0], [.58, .30], [.30, .04]];

let cache = null;
export function vehicleMaterials(ctx) {
  if (cache && cache.THREE === ctx.THREE) return cache;
  const { THREE } = ctx, data = new Uint8Array(8 * 4);
  ROUGH_METAL.forEach(([r, m], i) => data.set([255, Math.round(r * 255), Math.round(m * 255), 255], i * 4));
  const palette = new THREE.DataTexture(data, 8, 1, THREE.RGBAFormat);
  palette.magFilter = palette.minFilter = THREE.NearestFilter; palette.needsUpdate = true;
  cache = {
    THREE,
    paint: new THREE.MeshStandardMaterial({ name: 'vehicle-paint', vertexColors: true, roughness: .34, metalness: .04 }),
    trim: new THREE.MeshStandardMaterial({ name: 'vehicle-trim', vertexColors: true, roughness: 1, metalness: 1, roughnessMap: palette, metalnessMap: palette }),
    glass: new THREE.MeshStandardMaterial({ name: 'vehicle-glass', vertexColors: true, roughness: .09, metalness: .02 }),
    // Standard, not Lambert: three.js gives scene.environment to Standard only, and the app takes most of its shade light from it.
    far: new THREE.MeshStandardMaterial({ name: 'vehicle-far', vertexColors: true, roughness: 1, metalness: 1, roughnessMap: palette, metalnessMap: palette }),
  };
  return cache;
}

const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Colour function: road dust on the lowest parts. base is linear rgb. */
export function dusty(base, { amount = .35, top = .55, dust = [.40, .31, .22] } = {}) {
  return (x, y) => { const d = (1 - sm(.05, top, y)) * amount; return base.map((v, i) => v + (dust[i] - v) * d); };
}

/** Collects indexed triangles with position, normal, colour and finish. Colour: [r,g,b] linear, or (x,y,z)=>[r,g,b]. */
export class Bag {
  constructor(THREE) { this.THREE = THREE; this.p = []; this.n = []; this.c = []; this.u = []; this.i = []; }
  get tris() { return this.i.length / 3; }
  /** Adds any BufferGeometry, transformed by an optional Matrix4 (mirroring is handled), then disposes it. */
  add(geometry, { color = [1, 1, 1], finish = 0, matrix = null } = {}) {
    const T = this.THREE, M = matrix || new T.Matrix4(), N = new T.Matrix3().getNormalMatrix(M), v = new T.Vector3();
    if (!geometry.attributes.normal) geometry.computeVertexNormals();
    const { position, normal } = geometry.attributes, base = this.p.length / 3, flip = M.determinant() < 0;
    for (let k = 0; k < position.count; k++) {
      v.fromBufferAttribute(position, k).applyMatrix4(M); this.p.push(v.x, v.y, v.z);
      const c = typeof color === 'function' ? color(v.x, v.y, v.z) : color; this.c.push(c[0], c[1], c[2]);
      v.fromBufferAttribute(normal, k).applyMatrix3(N).normalize(); this.n.push(v.x, v.y, v.z);
      this.u.push((finish + .5) / 8, .5);
    }
    const ix = geometry.index ? geometry.index.array : null, count = ix ? ix.length : position.count;
    for (let k = 0; k < count; k += 3) {
      const a = ix ? ix[k] : k, b = ix ? ix[k + 1] : k + 1, c = ix ? ix[k + 2] : k + 2;
      flip ? this.i.push(base + a, base + c, base + b) : this.i.push(base + a, base + b, base + c);
    }
    geometry.dispose(); return this;
  }
  /** Smooth surface through rows of equally many [x,y,z] points. */
  grid(rows, { color, finish, matrix, flip = false } = {}) {
    const T = this.THREE, w = rows[0].length, ix = [], g = new T.BufferGeometry();
    for (let r = 1; r < rows.length; r++) for (let c = 1; c < w; c++) {
      const d = r * w + c, q = [d - w - 1, d - 1, d, d - w - 1, d, d - w];
      flip ? ix.push(q[0], q[2], q[1], q[3], q[5], q[4]) : ix.push(...q);
    }
    g.setAttribute('position', new T.Float32BufferAttribute(rows.flat(2), 3)); g.setIndex(ix); g.computeVertexNormals();
    return this.add(g, { color, finish, matrix });
  }
  merge(o) {
    const base = this.p.length / 3; for (const k of ['p', 'n', 'c', 'u']) for (const v of o[k]) this[k].push(v);
    for (const v of o.i) this.i.push(base + v); return this;
  }
  geometry() {
    const T = this.THREE, g = new T.BufferGeometry(), A = T.Float32BufferAttribute;
    g.setAttribute('position', new A(this.p, 3)); g.setAttribute('normal', new A(this.n, 3));
    g.setAttribute('color', new A(this.c, 3)); g.setAttribute('uv', new A(this.u, 2)); g.setIndex(this.i);
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

// Palette slots that stand in for the separate paint and glass materials once low detail is one draw call.
const FAR_FINISH = { paint: FINISH.gloss, glass: FINISH.lamp };

/** Turns { paint, trim, glass } bags into kit parts. Low detail collapses to one draw call with the same finishes. */
export function finishItem(ctx, name, bags, size, detail) {
  const mats = vehicleMaterials(ctx), order = ['paint', 'trim', 'glass'].filter((k) => bags[k] && bags[k].i.length);
  let parts;
  if (detail === 'low') {
    const all = new Bag(ctx.THREE);
    for (const k of order) {
      const start = all.u.length; all.merge(bags[k]);
      if (k in FAR_FINISH) for (let i = start; i < all.u.length; i += 2) all.u[i] = (FAR_FINISH[k] + .5) / 8;
    }
    parts = [{ name: 'body', geometry: all.geometry(), material: mats.far, castShadow: true, receiveShadow: false }];
  } else parts = order.map((k) => ({ name: k, geometry: bags[k].geometry(), material: mats[k], tint: k === 'paint', castShadow: k !== 'glass', receiveShadow: k !== 'glass' }));
  return { name, parts, size, tris: parts.reduce((n, p) => n + p.geometry.index.count / 3, 0) };
}
