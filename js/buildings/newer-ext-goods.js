// Goods behind the open east side of the south extension: wooden pallets with plain cartons, dimmed by hand because the
// hall lies in shade. Contents and positions are assumed.
import { rgb } from './newer-ext-mesh.js';

// One pallet load; `at` = [u, v] of its centre, `n` = cartons [across u, along v, up], `tone(u)` = share of daylight there.
function load(w, wood, card, tape, [u, v], z, n, tone, skipTop) {
  const pu = 1.0, pv = 1.2, lit = (c) => ({ colour: (p) => c.map((x) => x * tone(p[0])) });
  for (const dv of [-0.52, 0, 0.52]) w.box([u - pu / 2, v + dv - 0.05, z], [u + pu / 2, v + dv + 0.05, z + 0.1], lit(wood), 'zZu');
  w.box([u - pu / 2, v - pv / 2, z + 0.1], [u + pu / 2, v + pv / 2, z + 0.14], lit(wood), 'zu');
  const du = pu / n[0], dv = pv / n[1], h = 0.36, gap = 0.008;
  for (let k = 0; k < n[2]; k++) {
    for (let j = 0; j < n[1]; j++) {
      for (let i = 0; i < n[0]; i++) {
        const top = k === n[2] - 1 && !skipTop, front = i === n[0] - 1;
        const hide = `uz${top ? '' : 'Z'}${front ? '' : 'U'}${j ? 'v' : ''}${j < n[1] - 1 ? 'V' : ''}`;
        if (hide.length === 6) continue;
        const shade = 0.88 + 0.2 * ((i * 7 + j * 13 + k * 5 + Math.abs(Math.round(v * 3))) % 5) / 4;
        const a = [u - pu / 2 + i * du + gap, v - pv / 2 + j * dv + gap, z + 0.14 + k * h + gap], b = [a[0] + du - 2 * gap, a[1] + dv - 2 * gap, a[2] + h - gap];
        w.box(a, b, lit(card.map((x) => x * shade)), hide);
        const mid = (a[1] + b[1]) / 2, U = b[0] + 0.004;
        if (front) w.face([[U, mid - 0.03, b[2] - 0.1], [U, mid + 0.03, b[2] - 0.1], [U, mid + 0.03, b[2]], [U, mid - 0.03, b[2]]], [1, 0, 0], lit(tape));
        if (top) w.face([[a[0], mid - 0.03, b[2] + 0.004], [b[0], mid - 0.03, b[2] + 0.004], [b[0], mid + 0.03, b[2] + 0.004], [a[0], mid + 0.03, b[2] + 0.004]], [0, 0, 1], lit(tape));
      }
    }
  }
}

export function writeGoods(ctx, w, { floor, tone }) {
  const { THREE } = ctx, low = ctx.quality === 'low';
  const wood = rgb(THREE, '#a3937a'), card = rgb(THREE, '#b59a78'), tape = rgb(THREE, '#d3c6ab');
  // [u, v, cartons high, loads high]
  const loads = [[32.3, -62.6, 4, 1], [32.3, -64.0, 3, 2], [32.2, -65.4, 4, 1], [32.4, -69.3, 3, 1], [32.3, -70.7, 4, 1], [32.3, -76.0, 3, 2], [32.2, -77.4, 4, 1]];
  if (!low) loads.push([30.6, -62.6, 3, 2], [30.6, -64.1, 3, 2], [30.7, -65.6, 4, 1], [30.6, -70.0, 3, 2], [30.6, -75.8, 3, 2], [30.6, -77.3, 3, 2], [30.7, -78.7, 4, 1]);
  for (const [u, v, high, tiers] of loads) {
    for (let t = 0; t < tiers; t++) load(w, wood, card, tape, [u, v], floor + t * (0.14 + high * 0.36), [2, 3, high], tone, t < tiers - 1);
  }
}
