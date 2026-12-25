// Factory roof services. All coordinates are in metres.
import { Mesher, sharedMaterials, finish, vec } from './roofaccess-common.js';

const tau = 2 * Math.PI;
const steel = 0xa3a7a4, edge = 0xbabdb8, shade = 0x7f8482;
const enamel = 0xe2e2dc, soffit = 0xc5c4bc, brass = 0x786c42;
const panels = new WeakMap();

function mix(a, b, t) {
  let result = 0;
  for (const shift of [16, 8, 0]) {
    const x = (a >> shift) & 255, y = (b >> shift) & 255;
    result |= Math.round(x + (y - x) * t) << shift;
  }
  return result;
}

function ring(x, y, z, radius, sides, phase = 0) {
  return Array.from({ length: sides }, (_, i) => {
    const angle = phase + tau * i / sides;
    return [x + radius * Math.cos(angle), y, z + radius * Math.sin(angle)];
  });
}

function skin(mesh, lower, upper, color) {
  // Smooth around the circumference, retaining the slope break at each ring.
  const normals = lower.map((p, i) => {
    const n = lower.length;
    const tangent = vec.sub(lower[(i + 1) % n], lower[(i + n - 1) % n]);
    return vec.unit(vec.cross(vec.sub(upper[i], p), tangent));
  });
  lower.forEach((p, i) => {
    const j = (i + 1) % lower.length;
    mesh.quad(p, upper[i], upper[j], lower[j], color, [normals[i], normals[i], normals[j], normals[j]]);
  });
}

function lid(mesh, points, color) {
  for (let i = 1; i < points.length - 1; i++) mesh.tri(points[0], points[i + 1], points[i], color);
}

function turned(mesh, x, z, profile, sides, color, cap = false, phase = 0) {
  const rings = profile.map(([y, r]) => ring(x, y, z, r, sides, phase));
  for (let i = 1; i < rings.length; i++) skin(mesh, rings[i - 1], rings[i], Array.isArray(color) ? color[i - 1] : color);
  if (cap) lid(mesh, rings.at(-1), Array.isArray(color) ? color.at(-1) : color);
}

// Match the far Lambert pass to the brightness of the high-detail metal.
function metalPart(mesh, name, materials, low) {
  if (low) for (let i = 0; i < mesh.c.length; i++) mesh.c[i] *= .88;
  return mesh.part(name, low ? materials.low : materials.metal);
}

// Use the actual mesh bounds even for variants with the outlet removed.
function asset(name, parts, mount) {
  const bounds = axis => {
    const boxes = parts.map(p => p.geometry.boundingBox);
    return Math.max(...boxes.map(b => b.max[axis])) - Math.min(...boxes.map(b => b.min[axis]));
  };
  return finish(name, parts, { w: bounds('x'), l: bounds('z'), h: bounds('y') }, { mount });
}

function skylight(ctx, { detail = 'high' } = {}) {
  const low = detail === 'low', T = ctx.THREE, m = sharedMaterials(ctx);
  const bias = { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 };
  if (!panels.has(T)) panels.set(T, [
    new T.MeshStandardMaterial({ ...bias, vertexColors: true, roughness: .42, metalness: 0 }),
    new T.MeshBasicMaterial({ ...bias, vertexColors: true, color: new T.Color(1.5, 1.55, 1.55) }) // brighter than paper white: daylight against a dim hall
  ]);
  const [face, luminous] = panels.get(T);
  const top = new Mesher(ctx), underside = new Mesher(ctx), trim = new Mesher(ctx);
  const ribs = [-.4, -.2, 0, .2, .4];
  const pan = low ? .018 : .012, crown = low ? .044 : .040;
  const profile = [[-.5, pan]];
  for (const x of ribs) {
    profile.push([x - .03, pan]);
    if (low) profile.push([x, crown]);
    else profile.push([x - .014, crown], [x + .014, crown]);
    profile.push([x + .03, pan]);
  }
  profile.push([.5, pan]);
  for (let i = 1; i < profile.length; i++) {
    const [a, b] = profile.slice(i - 1, i + 1);
    const base = a[1] !== b[1] ? 0x454d4a : a[1] === pan ? 0x535a57 : 0x5b635f;
    const corners = (z, end, offset) => [[a, z], [a, end], [b, end], [b, z]].map(([[x, y], s]) => [x, y + offset, s]);
    const rows = low ? [-1.5, 1.5] : [-1.5, -.03, .03, 1.5];
    for (let j = 1; j < rows.length; j++) {
      const q = corners(rows[j - 1], rows[j], 0);
      const central = !low && j === 2;
      top.quad(...q, q.map(([, , z]) => central ? mix(base, 0x303b38, .28) : mix(base, 0x8a7460, .055 * (1.5 - z) / 3)));
    }
    if (!low) for (const z of [-1.5, 1.44]) {
      const lap = corners(z, z + .06, .007);
      trim.quad(...lap, 0xaeb3ac);
    }
  }
  // Daylight sheet, flat and 8 mm under the roof pan: visible from the hall whether or not the roof sheet is cut open, never from above.
  const glowX = low ? [-.5, .5] : [-.5, -.47, ...ribs.flatMap(x => [x - .03, x + .03]).slice(1, -1), .47, .5];
  const glowZ = low ? [-1.5, 1.5] : [-1.5, -.03, .03, 1.5];
  for (let i = 1; i < glowX.length; i++) for (let j = 1; j < glowZ.length; j++) {
    const x0 = glowX[i - 1], x1 = glowX[i], z0 = glowZ[j - 1], z1 = glowZ[j], rib = i % 2 === 0;
    const tone = x => !low && j === 2 ? 0xb9c4c1 : !low && Math.abs(x) > .49 ? 0xd5dedb : !low && rib ? 0xe6eeeb : 0xf2f7f5;
    underside.quad([x0, -.008, z0], [x1, -.008, z0], [x1, -.008, z1], [x0, -.008, z1], [tone(x0), tone(x1), tone(x1), tone(x0)]);
  }
  for (const x of [-.48, .48]) trim.box([x, pan + .004, 0], [.04, .008, 3], 0xb2b7b0, { skip: low ? 'slr' : 'b' });
  if (!low) for (const x of ribs) for (const z of [-1.42, 0, 1.42]) {
    const washer = ring(x, crown, z, .013, 6);
    const normals = washer.map(([u, , v]) => vec.unit([u - x, .034, v - z]));
    washer.forEach((a, i) => {
      const j = (i + 1) % washer.length;
      trim.tri(a, [x, crown + .005, z], washer[j], 0x959b96, [normals[i], [0, 1, 0], normals[j]]);
    });
    turned(trim, x, z, [[crown, .0068], [crown + .009, .0068]], 6, edge, true);
  }
  return asset('skylight', [top.part('panel-top', face), underside.part('panel-glow', luminous, { castShadow: false, receiveShadow: false }), metalPart(trim, 'trim', m, low)],
    { panY: 0, ribPitch: .20, glowY: -.008 }); // Match the roof pan datum and crest spacing; glowY is the luminous sheet seen from the hall.
}

function roofvent(ctx, { detail = 'high' } = {}) {
  const low = detail === 'low', m = sharedMaterials(ctx), mesh = new Mesher(ctx);
  const square = y => [[-.425, y, -.425], [.425, y, -.425], [.425, y, .425], [-.425, y, .425]];
  const plate = square(.008), bottom = square(0);
  lid(mesh, plate, 0xc9cac4);
  if (!low) for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    mesh.quad(bottom[i], plate[i], plate[j], bottom[j], 0xa5a69e);
  }
  if (low) {
    turned(mesh, 0, 0, [[.008, .305], [.25, .30]], 8, steel, false, .39);
    // Rounded rotor: normals averaged between bands, tones run from the shaded base to the cap.
    const rows = [[.25, .30, -.55, 0x6a6f6d], [.44, .370, .02, 0x9ca19f], [.63, .305, .62, 0xb0b4b2], [.75, .085, .97, 0xbabebc]];
    const at = rows.map(([y, r]) => ring(0, y, 0, r, 8, .39));
    const slope = rows.map(([, , up]) => ring(0, 0, 0, Math.sqrt(1 - up * up), 8, .39).map(([x, , z]) => [x, up, z]));
    for (let k = 1; k < rows.length; k++) for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, lo = rows[k - 1][3], hi = rows[k][3];
      mesh.quad(at[k - 1][i], at[k][i], at[k][j], at[k - 1][j], [lo, hi, hi, lo], [slope[k - 1][i], slope[k][i], slope[k][j], slope[k - 1][j]]);
    }
    lid(mesh, at.at(-1), 0xbabebc);
  } else {
    turned(mesh, 0, 0, [[.008, .36], [.05, .305], [.228, .30], [.238, .308], [.247, .214]], 16,
      [0xc9cac4, steel, edge, shade]);
    const levels = [[.252, .251, 0], [.43, .370, .16], [.556, .354, .31], [.66, .268, .49], [.705, .152, .65]];
    turned(mesh, 0, 0, levels.map(([y, r]) => [y, r - .031]), 12, 0x3a3f3d);
    const n = 24, pitch = tau / n;
    for (let i = 0; i < n; i++) {
      const pale = mix(0xb2b6b2, 0xc5c8c3, mesh.rand()), deep = mix(0x636b68, 0x79807c, mesh.rand());
      const blade = levels.map(([y, r, twist]) => [0, .68, 1.06].map((u, k) => {
        const a = i * pitch + twist + u * pitch, radius = r - [.021, .002, 0][k];
        return [radius * Math.cos(a), y, radius * Math.sin(a)];
      }));
      const normals = blade.map((row, j) => row.map((_, k) => {
        const rise = vec.sub(blade[Math.min(j + 1, blade.length - 1)][k], blade[Math.max(0, j - 1)][k]);
        const across = vec.sub(row[Math.min(k + 1, 2)], row[Math.max(0, k - 1)]);
        return vec.unit(vec.cross(rise, across));
      }));
      for (let j = 1; j < blade.length; j++) for (let k = 0; k < 2; k++)
        mesh.quad(blade[j - 1][k], blade[j][k], blade[j][k + 1], blade[j - 1][k + 1], k ? [pale, pale, 0xc8cbc6, 0xc8cbc6] : [deep, deep, pale, pale],
          [normals[j - 1][k], normals[j][k], normals[j][k + 1], normals[j - 1][k + 1]]);
    }
    turned(mesh, 0, 0, [[.698, .155], [.711, .163], [.74, .026]], 12, [shade, 0xb8bbb6], true);
    turned(mesh, 0, 0, [[.74, .014], [.75, .012]], 6, steel, true);
  }
  return asset('roofvent', [low ? metalPart(mesh, 'ventilator', m, low) : mesh.part('ventilator', m.thin)], { throatDiameter: .60 }); // Centre the throat over the roof penetration.
}

function gutterbay(ctx, { detail = 'high', cap, outlet = true } = {}) {
  const low = detail === 'low', m = sharedMaterials(ctx), mesh = new Mesher(ctx, 413);
  const hardware = new Mesher(ctx);
  const paint = 0xe6e6e2, underside = 0xdcdcd8;
  // Cross-sections run from the outside of the back wall to the front hem.
  const strip = (profile, colors, a = -1.5, b = 1.5) => mesh.sweep(profile, [a, 0, 0], [b, 0, 0], [0, 0, 1], [0, 1, 0], colors);
  const walls = [[.097, .30], [.097, .10], [-.10, .10], [-.10, .256], [-.107, .265], [-.12, .263], [-.12, .249]];
  // Outside winding follows the section in reverse. The floor is pierced below.
  const outside = [...walls].reverse();
  strip(outside.slice(0, 5), [underside, paint, paint, paint]);
  if (low) strip([[.097, .30], [.097, .10]], 0xdadad6); // only the inner face can be seen from afar
  else strip(outside.slice(-2), paint);
  if (!low) {
    strip([[.097, .30], [.093, .30], [.093, .104]], [paint, 0xdadad6]);
    strip([[-.096, .104], [-.096, .255], [-.105, .262], [-.117, .260], [-.117, .249], [-.12, .249]],
      [0xdadad6, underside, underside, underside, shade]);
  }
  const hole = outlet ? .073 : 0;
  function floor(y, under) {
    const z = under || low ? .097 : .093, front = under || low ? -.10 : -.096;
    const color = under ? underside : 0xc4c3bc;
    const floorQuad = (a, b, c, d, col) => under ? mesh.quad(d, c, b, a, col) : mesh.quad(a, b, c, d, col);
    const span = (a, b) => {
      const widths = under || low ? [front, z] : [front, z - .028, z - .009, z];
      for (let k = 1; k < widths.length; k++) {
        const lo = widths[k - 1], hi = widths[k];
        const band = t => (!under && !low && t === z - .009) ? 0xb1ab9a : color;
        floorQuad([a, y, lo], [a, y, hi], [b, y, hi], [b, y, lo], [band(lo), band(hi), band(hi), band(lo)]);
      }
    };
    if (!hole) { span(-1.5, 1.5); return; }
    span(-1.5, -.11); span(.11, 1.5);
    const outer = [[-.11, front], [0, front], [.11, front], [.11, 0], [.11, z], [0, z], [-.11, z], [-.11, 0]].map(([x, s]) => [x, y, s]);
    const inner = ring(0, y, 0, hole, 8, -3 * Math.PI / 4);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      floorQuad(outer[i], inner[i], inner[j], outer[j], under ? color : [color, 0xa5a294, 0xa5a294, color]);
    }
  }
  floor(low ? .10 : .104, false);
  if (!low) floor(.10, true);
  if (outlet) {
    const levels = [[0, .075], [.043, .080], [.094, .104], [.103, .11]];
    if (low) turned(mesh, 0, 0, [[0, .075], [.10, .097]], 6, paint);
    else {
      const bell = levels.map(([y, r]) => ring(0, y, 0, r, 12).map(([x, v, z]) => [x, v, z * Math.min(1, .097 / r)]));
      for (let i = 1; i < bell.length; i++) skin(mesh, bell[i - 1], bell[i], i === 2 ? 0xd7d7ce : paint);
      // Inward liner joins the drain aperture to the open spigot.
      turned(mesh, 0, 0, [[.105, .073], [0, .072]], 8, 0x9c9c91);
    }
  }
  for (const x of [-1, 0, 1]) {
    hardware.bar([x, .295, .096], [x, .264, -.11], .03, .004, steel, { skip: low ? 'sbelr' : 'se' });
    if (low) continue;
    // Fork the outlet bracket around the bell, with both arms on one rear plate.
    const arms = x === 0 && outlet ? [-.13, .13] : [x];
    if (arms.length === 2) hardware.box([0, .079, .098], [.29, .086, .004], steel, {skip: 'e'});
    for (const arm of arms) {
      const path = [[.096, .29], [.096, .0998], [-.10, .10], [-.10, .157]];
      const outer = [[.0968, .29], [.0968, .097], [-.103, .097], [-.103, .157]];
      const flange = [...path, ...[...outer].reverse(), path[0]];
      hardware.sweep(flange, [arm - .015, 0, 0], [arm + .015, 0, 0], [0, 0, 1], [0, 1, 0], steel);
      for (const side of [-1, 1]) {
        const at = p => [arm + side * .015, p[1], p[0]];
        for (let i = 1; i < path.length; i++) {
          const q = [at(path[i - 1]), at(path[i]), at(outer[i]), at(outer[i - 1])];
          hardware.quad(...(side < 0 ? q : q.reverse()), shade);
        }
      }
      if (arms.length === 1) hardware.box([arm, .073, .098], [.03, .072, .004], steel, {skip: 'e'});
      hardware.bar([arm, .098, -.071], [arm, .048, .0964], .016, .006, shade, {skip: 'se'});
      hardware.tube([[arm, .145, -.102], [arm, .145, -.106]], [.005, .0038], 6, edge, {cap: true});
    }
  }
  if (!low) {
    // Overlapping sheet ends, a narrow mastic seam and three button rivets.
    const lap = outside.map(([z, y]) => [z - .001, y + (y < .12 ? -.001 : .001)]);
    strip(lap, 0xd7d8d0, 1.395, 1.425);
    strip(lap.map(([z, y]) => [z * 1.001, y]), 0x999a90, 1.425, 1.428);
    for (const y of [.132, .183, .236])
      mesh.tube([[1.409, y, -.1008], [1.409, y, -.104]], [.005, .0035], 6, edge, { cap: true });
    for (let i = 0; i < 60; i++) {
      const x = mesh.rand() * 2.92 - 1.46, z = (mesh.rand() - .5) * .18;
      if (Math.hypot(x, z) < hole + .01) continue;
      const a = .002 + .006 * mesh.rand();
      mesh.tri([x - a, .1043, z], [x, .1044, z + a * .55], [x + a * 1.7, .1043, z - a * .2], mix(0xa49b84, 0xb8b2a1, mesh.rand()));
    }
    for (const x of [-1.012, -.65, -.01, .976, 1.419]) {
      const len = .04 + mesh.rand() * .075;
      mesh.tri([x, .255, -.1002], [x + .004, .255 - len, -.1002], [x - .004, .255, -.1002],
        [0xc7c5ba, paint, 0xd8d6cc].reverse());
    }
  }
  for (const [x, active] of [[-1.5, cap === 'left' || cap === 'both'], [1.5, cap === 'right' || cap === 'both']]) {
    if (active) {
      const q = [[x, .1, -.1], [x, .1, .097], [x, .30, .097], [x, .264, -.1]];
      mesh.quad(...(x > 0 ? [...q].reverse() : q), paint);
      if (!low) mesh.quad(...(x < 0 ? [...q].reverse() : q), underside);
    }
  }
  return asset('gutterbay', [mesh.part('folded-gutter', low ? m.low : m.matte), metalPart(hardware, 'brackets-and-straps', m, low)],
    { pitch: 3, wallZ: .10, eaveY: .30, outlet: outlet ? [0, 0, 0] : null }); // Tile along X, register the rear lip to the eave and socket to the spigot.
}

function downpipe(ctx, { detail = 'high', height = 9 } = {}) {
  const h = Math.min(14, Math.max(2, height)), low = detail === 'low', m = sharedMaterials(ctx);
  const tall = h > 12;
  const pipe = new Mesher(ctx), block = new Mesher(ctx);
  const pipePart = (points, r, sides, color, options) => pipe.tube(points, r, sides, color, options);
  // Sample a swept bend with the mouth normal pointing down and out from the wall.
  const points = [[0, low ? h : h - .083, 0], [0, .60, 0], [0, .302, 0], [0, .248, -.016], [0, .208, -.057], [0, .18, -.118]];
  const sides = low ? 6 : 10;
  const run = low ? [points[0], points[2], points[4], points[5]] : points;
  pipePart(run, tall && !low ? [.075, .075, .075, .075, .075, .079] : .075, sides, low ? [enamel, enamel, soffit, soffit] : [enamel, enamel, 0xd7d3c8, 0xcfc8ba, 0xcac4b7, 0xcac4b7]);
  // Slight runoff discolouration following one generator of the pipe.
  for (let i = 0; i < pipe.p.length; i += 3) {
    if (pipe.p[i] > .055 && pipe.p[i + 1] > .31) {
      for (let k = 0; k < 3; k++) pipe.c[i + k] *= .964;
    }
  }
  const mouth = points.at(-1), tangent = [0, -.028, -.061], length = Math.hypot(...tangent);
  const dy = tangent[1] / length, dz = tangent[2] / length;
  const endRing = (t, r) => ring(0, 0, 0, r, sides, Math.PI / sides).map(([x, , z]) =>
    [x, mouth[1] + dy * t - dz * z, mouth[2] + dz * t + dy * z]);
  const rimEnd = tall && !low ? 0 : .004;
  const rim = endRing(rimEnd, .079), inner = endRing(rimEnd, .071), recess = endRing(-.042, .07);
  if (!low && !tall) skin(pipe, endRing(-.019, .076), rim, soffit);
  skin(pipe, low ? endRing(0, .075) : rim, inner, soffit);
  if (!low) skin(pipe, inner, recess, 0x7a796f);
  lid(pipe, low ? inner : recess, 0x68675f);

  if (!low) {
    const socket = y => {
      turned(pipe, 0, 0, [[y - .09, .074], [y - .082, .083], [y - .004, .082], [y, .074]], sides, [soffit, enamel, edge], false, Math.PI / sides);
    };
    const clip = y => {
      pipe.box([0, y, .090], [.041, .033, .050], shade, { skip: 'setb' });
      turned(pipe, 0, 0, [[y - .013, .078], [y + .013, .078]], sides, steel, false, Math.PI / sides);
      for (const side of [-1, 1]) {
        const x = side * .084;
        pipe.quad([x - .012, y + .014, -.003], [x + .012, y + .014, -.003], [x + .012, y - .014, -.003], [x - .012, y - .014, -.003], edge);
        pipe.tri([x-.003,y-.002,-.004],[x+.007,y+.003,-.004],[x+.007,y-.002,-.004],shade);
        const head = ring(0, 0, 0, .006, 4, Math.PI / 4).map(([u, , v]) => [x + u, y + v, -.003]);
        if (tall) pipe.quad(...head.reverse().map(([u, v, w]) => [u, v, w - .0006]), shade);
        else head.forEach((a, j) => pipe.tri(a, [x, y, -.007], head[(j + 1) % 4], shade));
      }
    };
    // Swaged receiving socket: start the bore below the cut end of the main pipe.
    turned(pipe, 0, 0, [[h - .10, .074], [h - .084, .087], ...(tall ? [] : [[h - .005, .087]]), [h, .084], [h, .082], [h - .084, .074]], sides,
      [soffit, enamel, ...(tall ? [] : [enamel]), edge, soffit], false, Math.PI / sides);
    const sections = Math.ceil(h / 3);
    for (let i = 1; i < sections; i++) { const y = h * i / sections; socket(y); clip(y - .11); }
    clip(.37); clip(h - .115);
  } else {
    pipe.box([0, h - .11, .091], [.041, .03, .048], shade, { skip: 'seb' });
    pipe.box([0, .37, .091], [.041, .03, .048], shade, { skip: 'seb' });
  }
  // Extruded concrete channel with raised shoulders, open at the discharge end.
  const section = [[-.225, 0], [-.225, .069], [-.215, .08], [-.164, .08], [-.12, .051], [0, .043], [.12, .051], [.164, .08], [.215, .08], [.225, .069], [.225, 0]];
  // Longer drops spend more triangles on the repeating collars and clips.
  const indices = low ? [0, 1, 5, 9, 10] : tall ? [0, 1, 3, 5, 7, 9, 10] : null;
  const profile = indices ? indices.map(i => section[i]) : section;
  block.sweep(profile, [0, 0, .09], [0, 0, -.51], [1, 0, 0], [0, 1, 0], low ? 0xa5a197 : [0xa3a198, 0xb4b0a5, 0xbdb8ab, 0xaaa496, 0x968e7b, 0x99917e, 0xa9a397, 0xbdb9ac, 0xb4b0a5, 0x99978e], { flip: true });
  for (const z of [.09, -.51]) {
    for (let i = 1; i < profile.length - 2; i++) {
      const [a, y] = profile[i], [b, v] = profile[i + 1];
      const q = [[a, 0, z], [b, 0, z], [b, v, z], [a, y, z]];
      block.quad(...(z > 0 ? q : q.reverse()), 0xa39d90);
    }

  }
  return asset('downpipe', [pipe.part('rainwater-pipe', low ? m.low : m.matte), block.part('splash-block', low ? m.low : m.matte)],
    { wallZ: .115, inlet: [0, h, 0] }); // Ground is y=0. Align the top socket with the gutter outlet.
}

function watertap(ctx, { detail = 'high' } = {}) {
  const low = detail === 'low', m = sharedMaterials(ctx), mesh = new Mesher(ctx);
  const fittings = new Mesher(ctx);
  const baseX = .045, postZ = .046, pipeZ = .012;
  const tube = (p, r, c, s = low ? 4 : 5, cap = false) => mesh.tube(p, r, s, c, { cap });
  const box = (c, s, color, skip = '') => mesh.box(c, s, color, { skip });
  box([baseX, .008, postZ], [.20, .016, .20], shade, low ? 'sbelr' : 'b');
  const angle = [[-.02, -.02], [-.016, -.02], [-.016, .016], [.02, .016], [.02, .02], [-.02, .02], [-.02, -.02]];
  if (low) mesh.bar([baseX, .016, postZ], [baseX, .79, postZ], .04, .04, steel, { skip: 'bs' });
  else {
    mesh.sweep(angle, [baseX, .016, postZ], [baseX, .79, postZ], [1, 0, 0], [0, 0, 1], steel);
    box([baseX - .018, .7895, postZ], [.004, .001, .04], edge, 'sbelr');
    box([baseX + .002, .7895, postZ + .018], [.036, .001, .004], edge, 'sbelr');
    for (const x of [baseX - .073, baseX + .073]) {
      mesh.bar([x, .025, postZ - .081], [x, .025, postZ + .081], .022, .019, steel, { skip: 'b' });
      for (const z of [postZ - .064, postZ + .064]) {
        const rim = ring(x, .0345, z, .009, 4, Math.PI / 4);
        const color = mix(shade, 0x886841, mesh.rand() * .21);
        rim.forEach((v, i) => mesh.tri(v, [x, .04, z], rim[(i + 1) % 4], color));
      }
    }
  }
  const feed = [[-.45, .031, pipeZ], [-.028, .031, pipeZ], [0, .050, pipeZ], [0, .687, pipeZ], [0, .705, -.008], [0, .705, -.098]];
  if (low) {
    tube([feed[0], feed[1], [0, .70, pipeZ], [0, .70, -.1], [0, .623, -.12]], [.016, .016, .016, .022, .016], [0x646966, steel, steel, brass, brass], 4, true);
    box([-.045, .562, -.004], [.12, .014, .024], 0x526d80, 'sbelr');
    mesh.bar([0, .466, .012], [baseX, .466, .046], .017, .01, shade, { skip: 'sbelr' });
    mesh.bar([.055, .647, .05], [.055, .647, .13], .018, .01, shade, { skip: 'sbelr' });
    mesh.bar([-.3, 0, pipeZ], [-.3, .026, pipeZ], .025, .027, shade, { skip: 'setb' });
  } else {
    tube([feed[0], [-.036, .031, pipeZ]], .0125, [shade, steel], 5, true);
    tube([[0, .060, pipeZ], [0, .684, pipeZ]], .0125, steel, 5, true);
    tube([[0, .705, -.025], [0, .705, -.076]], .0125, steel, 5, true);
    tube([[-.044, .031, pipeZ], feed[1], feed[2], [0, .07, pipeZ]], .0165, shade, 5, true);
    tube([[0, .675, pipeZ], feed[3], feed[4], [0, .705, -.034]], .017, edge, 5, true);
    box([-.30, .011, pipeZ], [.022, .022, .042], shade, 'b');
    const saddle = (x, y, z, r) => {
      const p = Array.from({ length: 5 }, (_, i) => {
        const a = Math.PI * i / 4; return [x, y + Math.sin(a) * r, z + r * Math.cos(a)];
      });
      p.unshift([x, .015, z + r]); p.push([x, .015, z - r]);
      for (let i = 1; i < p.length; i++) mesh.quad(
        [x - .006, p[i - 1][1], p[i - 1][2]], [x + .006, p[i - 1][1], p[i - 1][2]],
        [x + .006, p[i][1], p[i][2]], [x - .006, p[i][1], p[i][2]], steel);
    };
    saddle(-.30, .031, pipeZ, .013);
    for (const y of [.215, .466]) {
      // Backing plate joins the post flange. Each formed U-bolt returns through it.
      box([.012, y, .041], [.064, .021, .008], shade, 'lr');
      const p = Array.from({ length: 5 }, (_, i) => {
        const a = Math.PI * i / 4; return [.013 * Math.cos(a), y, pipeZ - .013 * Math.sin(a)];
      });
      p.unshift([.013, y, .046]); p.push([-.013, y, .046]); p.reverse();
      for (let i = 1; i < p.length; i++) mesh.quad(
        [p[i - 1][0], y - .004, p[i - 1][2]], [p[i - 1][0], y + .004, p[i - 1][2]],
        [p[i][0], y + .004, p[i][2]], [p[i][0], y - .004, p[i][2]], edge);
    }
    turned(fittings, 0, pipeZ, [[.516, .017], [.550, .026], [.584, .018], [.603, .018]], 6,
      [brass, 0x8a7e54, brass], true);
    lid(fittings, ring(0, .516, pipeZ, .017, 6).reverse(), 0x544d36);
    fittings.tube([[0, .559, -.004], [0, .562, -.033]], .009, 5, brass, { cap: true });
    mesh.bar([.01, .56, -.031], [-.099, .577, -.031], .018, .008, shade, { skip: 's' });
    mesh.bar([-.047, .569, -.031], [-.112, .581, -.031], .022, .012, 0x486880);
    // Cast bib body, gland, screw spindle and tee grip.
    fittings.tube([[0, .705, -.062], [0, .705, -.089], [0, .692, -.113], [0, .647, -.123]],
      [.017, .022, .022, .015], 6, brass, { cap: true });
    turned(fittings, 0, -.088, [[.707, .012], [.731, .012], [.735, .006], [.754, .006]], 5, [brass, 0x8a7e54, brass], true);
    fittings.tube([[-.031, .754, -.088], [.031, .754, -.088]], .0058, 6, 0x8a7e54, { cap: true });
    turned(fittings, 0, -.123, [[.622, .014], [.628, .017], [.638, .013], [.644, .017], [.657, .014]],
      6, [brass, 0x8a7e54, brass, 0x8a7e54], true);
    lid(fittings, ring(0, .622, -.123, .014, 6).reverse(), 0x544d36);
    // Bent hook projects past the hose at the crown, then curls upward.
    tube([[.055, .67, .061], [.055, .64, .105], [.055, .651, .133], [.055, .675, .136]], .0045, shade, 4, true);
  }
  // A single turn drops forward by a hose diameter at the crossover.
  const hose = [], segments = low ? 9 : 20;
  for (let i = 0; i <= segments; i++) {
    const a = 1.82 + i * tau / segments;
    hose.push([.055 + .123 * Math.sin(a), .444 + .207 * Math.cos(a), .101 + .018 * i / segments]);
  }
  hose.push([.176, .355, .121], [.185, .314, .124], [.186, .277, .126]);
  if (low) {
    // Joined camera-facing ribbon follows the same coil silhouette from afar.
    for (let i = 1; i < hose.length; i++) {
      const corners = j => {
        const d = vec.sub(hose[Math.min(hose.length - 1, j + 1)], hose[Math.max(0, j - 1)]);
        const n = vec.mul(vec.unit([-d[1], d[0], 0]), .011);
        return [vec.add(hose[j], n), vec.sub(hose[j], n)];
      };
      mesh.quad(...corners(i - 1), ...corners(i).reverse(), 0x5a6a58);
    }
  } else fittings.tube(hose, .0095, 4, 0x5a6a58, { cap: true });
  const parts = [metalPart(mesh, 'cleaning-point', m, low)];
  if (!low) parts.push(fittings.part('brass-and-hose', m.matte));
  return asset('watertap', parts,
    { feed: [-.45, .031, pipeZ] }); // The incoming 25 mm line mates on the negative-X face.
}

export const builders = { skylight, roofvent, gutterbay, downpipe, watertap };
