// ============================================================================
//  shading.js — shading analysis of the PV modules in the browser.
//
//    const analyzer = createShadingAnalyzer(ctx, { modules, occluders, moduleMesh });
//    const day  = await analyzer.runDay({ year: 2026, month: 12, day: 21 }, { stepMin: 10 }, (fraction) => ...);
//    const year = await analyzer.runYear({ year: 2026 }, (fraction) => ...);   // 21st of each month, 30-minute steps
//    analyzer.cancel();                                                        // the running promise resolves to null
//
//  Method: 8 x 4 points on the glass of every module, one ray from each towards the sun, weighted by the direct light on the glass. One
//  further pass finds the part of the sky that walls, roofs, the chimney and trees hide from each module; that part of the diffuse light is lost
//  all day (evenly bright sky; light reflected back by the walls is not credited).
//  The rays meet the same solids as the published study (study-geometry.js), so the two results agree, whether or not the 3D scene has
//  finished loading and whichever layers are visible. Modules that no shadow can reach are skipped before any ray is cast; the work
//  yields to the browser every 12 ms.
//  A day is analysed under a clear sky. A year uses the site's long-term share of direct and diffuse light in each month (climate.js).
//  `source: 'scene'` casts the rays at the registered 3D objects instead (options.occluders, shading-scene.js): used to check the solids.
//
//  Result (shading-core.js finalizeResult):
//    kind 'day' | 'year'; date, sunrise, sunset (day) or year; stepMin
//    electricalLossPct            energy lost, string by string. The figure to quote.
//      = electricalDirectLossPct (every string follows its most shaded module) + electricalSkyLossPct (= arraySkyLossPct);  perPlaneElectricalLossPct {E, W, S, FE, FW}
//    arrayLossPct                 light lost on the glass; year: weighted by each module's estimated monthly kWh (= energy.js lossPct); day: by the light
//      = arrayDirectLossPct (shadows) + arraySkyLossPct (hidden part of the sky)
//    figures        [{ key, label, pct }] these four figures with the names under which the app shows them, the one to quote first
//    perModule      Float32Array  share of the direct light lost, 0..1 (heat map); perModuleLoss = share of all light
//    perPlaneLossPct {E, W, S, FE, FW}, perPlanePoaLossPct, perPlaneBeamLossPct, perBuildingLossPct, arrayPoaLossPct, arrayBeamLossPct, lossBasis
//    worst   [{ index, id, plane, pct, lossPct }]           hourly  [{ hour, label, poaWhm2, lostWhm2 (direct), skyLostWhm2, lossPct, beamLossPct, shadedPct }]
//    monthly [{ month, name, lossPct, ... }], perPlaneMonthlyLossPct, perModuleMonthlyLoss (year only)
//    vegetation     { lossPct, sharePct, lossWithoutPct, perPlaneLossPct, ... } loss caused by the trees alone; null without trees
//    occluders      { trees, objects, triangles };  disclosure { lines, text };  timing { totalMs, traceMs, rays, ... }
// ============================================================================
import { DEFAULTS, prepareModules, buildDaySamples, buildYearSamples, runJob, skyPass, shadeAtDirection, resolveDate, defaultYield } from './shading-core.js';
import { getSunPosition, sunVectorWorld } from './sun.js';
import { siteOccluders, makeTracer } from './study-geometry.js';
import { moduleMonthEnergyWeights } from './energy.js';

const KIND_WORDS = [['roof', 'the roofs of the three buildings'], ['parapet', 'the front wall'], ['chimney', 'the chimney'], ['tank', 'the overhead water tank'],
  ['canopy', 'the canopies'], ['shed', 'the boundary sheds'], ['neighbour', 'the building next to the plot']];

export function createShadingAnalyzer(ctx, options = {}) {
  const { site } = ctx, { lat, lng, utcOffsetHours } = site.SITE, geo = { lat, lng, utcOffsetHours };
  const modules = options.modules ?? site.computeLayout();
  const stringNames = [...new Set(modules.map((m) => m.string))], strings = modules.map((m) => stringNames.indexOf(m.string));
  let prep = null, prepKey = '', source = null, sourceKey = '', sky = null, skyKey = '', token = 0, active = 0;

  function getPrep({ nu, nv, offset } = {}) {
    const key = [nu, nv, offset].join(':');
    if (key !== prepKey || !prep) { prep = prepareModules(modules, { nu, nv, offset }); prepKey = key; }
    return prep;
  }

  /** The solids of the site as { aim, clear, occluded, occludedBase, ... } in world axes (x east, y up, z south). */
  function siteSource(o) {
    const objects = siteOccluders(site).filter((x) => (o.includeVegetation !== false || x.kind !== 'tree') && (o.includeNeighbours !== false || x.kind !== 'neighbour'));
    const tracer = makeTracer(modules, objects), trees = objects.filter((x) => x.kind === 'tree').length, kinds = new Set(objects.map((x) => x.kind));
    const noTree = (x) => x.kind !== 'tree';
    let near = [];
    const words = KIND_WORDS.filter(([k]) => kinds.has(k)).map(([, w]) => w);
    if (trees) words.push(`${trees} trees`);
    return {
      objects: objects.length, trees, triangles: 0,
      lines: [`Counted, whether or not the layer is visible: ${words.slice(0, -1).join(', ')} and ${words.at(-1)}.`,
        'Heights of the chimney and the two newer buildings are estimated from pictures; those of the trees and the water tank are assumed.',
        'Not counted: handrails, lightning masts and flagpoles, which are too thin to cast a full shadow at this distance.'],
      aim: (d) => tracer.aim([d[0], -d[2], d[1]]),
      clear: (i) => { near = tracer.candidates(i); return near.length === 0; },
      occluded: (x, y, z) => tracer.any(x, -z, y, near),
      occludedBase: trees ? (x, y, z) => tracer.any(x, -z, y, near, noTree) : null,
    };
  }

  async function getSource(o) {
    const key = [o.source, o.includeVegetation, o.includeNeighbours].join(':');
    if (source && sourceKey === key) return source;
    source?.dispose?.();
    if (o.source === 'scene') {
      const { sceneSource } = await import('./shading-scene.js');
      const list = typeof options.occluders === 'function' ? options.occluders() : options.occluders ?? [];
      source = sceneSource(list.filter((m) => m !== options.moduleMesh), o);
    } else source = siteSource(o);
    sourceKey = key; skyKey = ''; return source;
  }

  /** The hidden part of the sky is the same for every date: one pass per set of objects. */
  async function getSky(p, src, o, isCancelled) {
    const key = [prepKey, sourceKey, o.skyRays].join('|');
    if (key !== skyKey) {
      const res = await skyPass(p, src.occluded, { rays: o.skyRays, aim: src.aim, clear: src.clear, occludedBase: src.occludedBase, sliceMs: o.sliceMs, isCancelled });
      if (!res) return null;
      sky = res; skyKey = key;
    }
    return sky;
  }

  async function run(kind, daySets, opts, onProgress, extra) {
    const mine = ++token, t0 = performance.now(), cancelled = () => mine !== token;
    active++;
    try {
      onProgress?.(0, { phase: 'prepare' });
      await defaultYield();                                            // let the interface show the progress bar first
      const p = getPrep(opts), src = await getSource(opts);
      const hidden = cancelled() ? null : await getSky(p, src, opts, cancelled);
      if (!hidden || cancelled()) return null;
      const res = await runJob(p, daySets, src.occluded, {
        kind, extra, onProgress, isCancelled: cancelled, sliceMs: opts.sliceMs, worstCount: opts.worstCount, strings,
        aim: src.aim, clear: src.clear, occludedBase: src.occludedBase, sky: hidden, energyWeights: kind === 'year' ? moduleMonthEnergyWeights(modules) : undefined,
      });
      if (!res) return null;
      res.vegetation ??= null;
      res.occluders = { trees: src.trees, objects: src.objects, triangles: src.triangles };
      res.figures = [['electricalLossPct', 'Energy lost, string by string'], ['arrayLossPct', 'Light lost on the modules'], ['arrayDirectLossPct', 'Direct sunlight lost'], ['arraySkyLossPct', 'Sky light lost']].map(([key, label]) => ({ key, label, pct: res[key] }));
      const two = (x) => `${x.toFixed(2)} %`;
      const lines = ['Two losses are counted: direct sunlight blocked by shadows, and light from the part of the sky that walls, roofs, the chimney and trees hide from a module. The sky is taken as evenly bright; light reflected back by the walls is not credited.', ...src.lines, kind === 'year'
        ? 'Full year: the 21st of each month in 30-minute steps, with the long-term share of direct light in each month.'
        : 'Single day: clear sky, 10-minute steps.',
      `Energy lost, string by string: ${two(res.electricalLossPct)} (direct sunlight ${two(res.electricalDirectLossPct)}, sky light ${two(res.electricalSkyLossPct)}). In direct sunlight every string is taken to follow its most shaded module. This is an estimate, not a limit: bypass diodes recover part of the loss, while a shadow on single cells can cost more.`,
      `Light lost on the modules: ${two(res.arrayLossPct)} (direct sunlight ${two(res.arrayDirectLossPct)}, sky light ${two(res.arraySkyLossPct)}).`];
      res.disclosure = { lines, text: lines.join(' '), trees: src.trees };
      Object.assign(res.timing, { totalMs: performance.now() - t0, modules: p.N, samplesPerModule: p.S });
      return res;
    } finally { active--; }
  }

  return {
    /**
     * One local calendar day, sunrise to sunset.
     * @param date {year, month, day} or a Date;  opts { stepMin=10, worstCount=10, nu, nv, offset, skyRays, sliceMs, includeVegetation, includeNeighbours, source }
     * @returns Promise<Result|null>   null = cancelled
     */
    runDay(date, opts = {}, onProgress) {
      const d = resolveDate(date, utcOffsetHours), stepMin = opts.stepMin ?? DEFAULTS.dayStepMin, set = buildDaySamples(d, { stepMin, ...geo });
      return run('day', [set], opts, onProgress, { date: d, sunrise: set.sunrise, sunset: set.sunset, solarNoon: set.solarNoon, dayLengthHours: set.dayLengthHours, stepMin });
    },
    /** A typical year. opts: { year, stepMin=30, day=21, ... as runDay } */
    runYear(opts = {}, onProgress) {
      const year = opts.year ?? resolveDate(ctx.sunState?.date ?? new Date(), utcOffsetHours).year, stepMin = opts.stepMin ?? DEFAULTS.yearStepMin, day = opts.day ?? DEFAULTS.yearDay;
      return run('year', buildYearSamples(year, { stepMin, day, ...geo }), opts, onProgress, { year, stepMin, day });
    },
    cancel() { token++; },
    get running() { return active > 0; },
    /** Shaded share of every module at one moment, Float32Array 0..1. `when` = Date or { azimuth, elevation } in degrees. */
    async shadeAt(when, opts = {}) {
      const { azimuth, elevation } = when instanceof Date ? getSunPosition(when, lat, lng) : when;
      const p = getPrep(opts), src = await getSource(opts);
      if (elevation <= 0) return new Float32Array(p.N);
      const dir = sunVectorWorld(azimuth, elevation);
      src.aim?.(dir);
      return shadeAtDirection(p, dir, src.occluded, { ...opts, clear: src.clear });
    },
    /** Read the scene again on the next run (after it changed). */
    invalidate() { sourceKey = skyKey = ''; },
    dispose() { token++; source?.dispose?.(); source = null; },
  };
}

export default createShadingAnalyzer;
