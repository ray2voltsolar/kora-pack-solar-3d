// ============================================================================
//  CORE APP: renderer, scene, cameras, lighting and post processing; loads the
//  scene builders and wires the interface.
//  Loading order: ground, buildings and modules make the first picture. Yard and
//  trees, building details, plant equipment, labels and tools follow in slices.
//  Sun path, shading study and walkthrough are fetched when they are first used.
//  URL params: quality=high|medium|low, t=YYYY-MM-DDTHH:MM (IST), view=<preset>,
//              clean=1 (hide UI overlays), layers=-labels,+sunpath (toggle list),
//              holdfinish=1 (stop after the first picture)
// ============================================================================
import * as THREE from 'three';
import * as site from './site-data.js';
import { getSunPosition, getSunTimes, dateFromLocal, localParts } from './analysis/sun.js';
import { createRenderer, createStandIns, prepareColorMipmaps, shadowCasters, PostFX, QUALITY, autoQuality } from './core/renderer.js';
import { Lighting } from './core/lighting.js';
import { SkyOcclusion } from './core/skyocc.js';
import { CameraRig, VIEWS, ORTHO_FAR } from './core/cameras.js';
import { createCompass, createScaleBar } from './core/compass.js';
import { createUI } from './core/ui.js';
import { installZoomGuard } from './core/zoomguard.js';
import { formatIN, shadingPercent, facing, fmtClock, fmtMinutes, fmtDateLong, escapeHtml } from './core/format.js';

// ---------------------------------------------------------------- errors
window.__errors = window.__errors || [];
window.__ready = window.__firstPaint = false;
window.__bootMs = { firstPaint: null, ready: null };
addEventListener('error', (e) => window.__errors.push(String(e.message || e)));
addEventListener('unhandledrejection', (e) => window.__errors.push(String(e.reason && (e.reason.stack || e.reason))));

const params = new URLSearchParams(location.search);
let frameCount = 0, renderUntil = 0, idleMode = false, lastFrameMs = 0;
const SITE = site.SITE;
const TIME_MIN = 330, TIME_MAX = 1140; // 05:30 – 19:00

const EARLY = [
  { key: 'solar', path: './solar/index.js', fn: 'buildSolar', label: 'Solar plant', pct: 34 },
  { key: 'buildings', path: './buildings/index.js', fn: 'buildBuildings', label: 'Buildings', pct: 58 },
  { key: 'environment', path: './env/index.js', fn: 'buildEnvironment', label: 'Ground', pct: 84 },
];
const STRUCTURES = { key: 'structures', path: './structures/index.js', fn: 'buildStructures', label: 'Yard and trees' };
const SUN_PATH = { key: 'sunpath', path: './analysis/sunpath.js', fn: 'createSunPath', label: 'Sun path' };

const summary = site.systemSummary();

boot().catch((e) => {
  console.error(e);
  window.__errors.push('boot: ' + (e.stack || e));
  const s = document.getElementById('ldStep');
  if (s) s.textContent = 'Could not start the 3D view: ' + (e.message || e);
});

async function boot() {
  mark('boot');
  // The builders of the first picture are fetched together and built one after another.
  const modules = new Map();
  const load = (b) => { if (!modules.has(b.key)) modules.set(b.key, import(b.path)); return modules.get(b.key); };
  for (const b of EARLY) load(b).catch(() => {});
  const app = { results: {}, THREE };
  const handlers = {};
  const ui = createUI({ site, summary, views: VIEWS, handlers });
  ui.setLoading(4, 'Starting 3D engine…');
  const clean = params.get('clean') === '1';
  document.body.classList.toggle('clean', clean);
  document.body.classList.toggle('capture-labels', clean && params.get('labels') === '1');

  // ------------------------------------------------------------ renderer & scene
  const viewport = document.getElementById('viewport');
  const renderer = createRenderer(viewport);
  // Shadows are static unless the sun or the scene changes → re-render the shadow map only then
  // (the GTAO pass would otherwise re-render it a second time every frame).
  renderer.shadowMap.autoUpdate = false;
  let sceneRevision = 0;
  const shadowsDirty = () => { renderer.shadowMap.needsUpdate = true; sceneRevision++; };
  shadowsDirty();
  let quality = params.get('quality');
  if (!QUALITY[quality]) { try { quality = localStorage.getItem('r2v.quality'); } catch (e) { quality = null; } }
  if (!QUALITY[quality] || (quality === 'ultra' && params.get('quality') !== 'ultra')) quality = autoQuality(renderer);
  mark('renderer');
  const scene = new THREE.Scene();
  const rig = new CameraRig(renderer.domElement);
  // pinch / Ctrl+wheel / Ctrl± anywhere on the page zoom the 3D view only — never the page and its UI
  installZoomGuard({ target: renderer.domElement, onZoom: () => demandRender(600) });
  const lighting = new Lighting({ renderer, scene, quality });
  const post = new PostFX(renderer, scene, rig.camera, quality);
  // created after the first picture
  let labelRenderer = null, labels = null, tools = null, measure = null, elevationBackdrop = null, walk = null;
  ui.setQuality(quality);

  let offsetCur = ui.panelOffsetPx(), offsetTarget = offsetCur;
  let offsetYCur = ui.panelOffsetY(), offsetYTarget = offsetYCur;
  let resScale = 1, motionTier = 0, learnedTier = 0, frameDirty = true;
  let motionTimer = 0, motionRevision = 0, motionPrepared = false;
  const farDetails = [];
  const basePixelRatio = () => Math.min(devicePixelRatio || 1, QUALITY[quality].pixelRatio);
  function collectFarDetails() {
    farDetails.length = 0;
    scene.traverse(o => {
      // Small fittings and understory batches remain in picking and shading analysis.
      if (o.isMesh && /^(pv-(junction-boxes|mid-clamps|end-clamps|base-anchors)|Garden shrubs and seasonal scrub|Dry thorn scrub|Seasonal grass tussocks|Station instruments|Earthing, saddle blocks)/.test(o.name)) farDetails.push(o);
    });
  }
  function resize() {
    const w = innerWidth, h = innerHeight;
    post.setSize(w, h, basePixelRatio());
    if (window.__ready) scheduleMotionPreparation();
    learnedTier = 0;
    offsetTarget = ui.panelOffsetPx(); offsetYTarget = ui.panelOffsetY();
    rig.setSize(w, h, offsetCur, offsetYCur);
    labelRenderer?.setSize(w, h);
  }
  resize();
  addEventListener('resize', resize);
  handlers.onPanelChange = () => { offsetTarget = ui.panelOffsetPx(); offsetYTarget = ui.panelOffsetY(); };

  // ------------------------------------------------------------ builder context
  const occluders = [];
  const animated = [];
  const sunSubs = [];
  let lost = false, frozen = false, resumeLoop, recover, restored, recovering = false;
  let lastDrag = -Infinity;
  let skyOcc = null, envReady = false, declutterReady = false;
  let diffuseRevision = -1, samplingRevision = -1;
  let lastShadowDraw = -Infinity;
  const canvas = renderer.domElement;
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    lost = true;
    motionPrepared = false;
    ++motionRevision;
    post.fences.length = 0;
    renderer.setAnimationLoop(null);
    restored = new Promise(resolve => { recover = resolve; });
    ui.showContextLost(() => location.reload());
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    recover?.(); recovering = true;
    if (envReady) lighting.update(performance.now(), true);
    else if (lighting.seedRT) { lighting.seedRT.dispose(); lighting.seedEnvironment(); }
    if (skyOcc?.ready) skyOcc.update();
    if (window.__ready) scheduleMotionPreparation();
    shadowsDirty(); demandRender();
    if (resumeLoop && !frozen) renderer.setAnimationLoop(resumeLoop);
  });

  async function compile(root) {
    if (lost) await restored;
    const before = renderer.getRenderTarget();
    let done;
    try {
      renderer.setRenderTarget(post.sceneTarget);
      if (!isPhoneScreen()) post.rememberMaterials(root);
      skyOcc?.patchScene(root);
      const main = renderer.compileAsync(root, rig.camera, scene), { fog } = scene;
      scene.fog = null;                                     // the shadow map is drawn without fog
      done = Promise.all([main, renderer.compileAsync(shadowCasters(root), rig.camera, scene)]);
      scene.fog = fog;
    } finally { renderer.setRenderTarget(before); }
    await done;
  }

  /**
   * A shader only gets its pipeline with its first draw, and that is slow. Before the first picture every finished part
   * is therefore drawn once, one pixel large, so that the graphics card works while the next part is still being built.
   */
  async function compileEarly(root) {
    const seen = new THREE.Group();                         // only refers to the visible meshes; their parents stay
    root.traverseVisible(o => { if (o.material) seen.children.push(o); });
    root.visible = false;
    try { await compile(seen); } finally { root.visible = true; }
    if (window.__firstPaint || lost) return;
    // read the uniforms of all programs first: every one of these questions waits for the draws before it
    for (const program of renderer.info.programs) if (program.isReady()) { program.getUniforms(); program.getAttributes(); }
    post.drawPixel();
    shadowsDirty();
  }

  async function compileChunks(root) {
    const meshes = [];
    root.traverse(o => { if (o.material) meshes.push(o); });
    const batch = new THREE.Group();
    for (let i = 0; i < meshes.length; i += 8) {
      batch.children = meshes.slice(i, i + 8);
      await yieldToInput();
      await compile(batch);
    }
  }

  // Builders publish chunks to their live groups. Withhold just the new meshes
  // from the view and shadow cameras until their programs are linked.
  const staged = new Map();
  function watch(parent) {
    parent.traverse(o => o.addEventListener('childadded', onChild));
  }
  function onChild({child}) {
    watch(child);
    child.traverse(o => {
      if (!o.material || staged.has(o)) return;
      staged.set(o, o.layers.mask);
      o.layers.mask = 0;
    });
  }
  async function publish() {
    if (!staged.size) return;
    const chunk = new THREE.Group();
    const masks = Array.from(staged);
    staged.clear();
    // compileAsync only traverses these references. Their actual parents stay intact.
    chunk.children = masks.map(([o]) => o);
    try {
      await compileChunks(chunk);
      // Upload material maps before their first visible draw. A large atlas and
      // several GL uploads otherwise land on the same frame as the new geometry.
      const maps = new Set();
      for (const [o] of masks) {
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          for (const value of Object.values(m)) {
            if (value?.isTexture && !value.isRenderTargetTexture && value.image) maps.add(value);
          }
        }
      }
      let start = performance.now();
      for (const map of maps) {
        if (lost) await restored;
        renderer.initTexture(map);
        if (performance.now() - start > 8) { await yieldToInput(); start = performance.now(); }
      }
      if (performance.now() - lastDrag < 100) await yieldToInput();
    }
    finally {
      for (const [o, mask] of masks) o.layers.mask = mask;
      shadowsDirty(); frameDirty = true;
    }
  }
  async function yieldToInput() {
    // Give queued input priority without spending a vsync on every builder slice.
    if (globalThis.scheduler?.yield) await scheduler.yield();
    else await new Promise(resolve => setTimeout(resolve, 0));
    while (performance.now() - lastDrag < 100) await nextFrame();
    if (lost) await restored;
  }

  function cacheGround() {
    post.bakeDistantGround(R.environment?.ground, SITE.center, sceneRevision);
    post.groundLightRevision = lighting.revision;
  }

  async function sampleDistantLighting() {
    const revision = lighting.revision;
    if (quality !== 'medium' || !post.motionTarget || diffuseRevision === revision || samplingRevision === revision) return;
    samplingRevision = revision;
    try {
      const faces = await lighting.readDiffuseFaces();
      if (faces && !lost && revision === lighting.revision) {
        post.farSky.value.set(faces);
        diffuseRevision = revision;
      }
    } catch (err) { console.warn('[app] distant lighting unavailable', err); }
  }

  // A resize, quality change or context restoration can replace GPU storage.
  // Keep those targets out of the orbit ladder until the idle warm-up finishes.
  function scheduleMotionPreparation() {
    const revision = ++motionRevision;
    motionPrepared = false;
    clearTimeout(motionTimer);
    motionTimer = setTimeout(async () => {
      try {
        await yieldToInput();
        if (revision !== motionRevision || frozen) return;
        post.prepareMotion(ctx.isPhone);
        if (!post.motionTarget) return;
        if (!post.farMeshes.length) await post.prepareFarMaterials(rig.camera, yieldToInput);
        if (revision !== motionRevision) return;
        collectFarDetails();
        cacheGround();
        await sampleDistantLighting();
        const readTier = await post.warmMotion(rig.camera, R.environment?.ground, farDetails, yieldToInput);
        if (revision === motionRevision && !lost) {
          learnedTier = readTier?.() || 0;
          motionPrepared = true;
          frameDirty = true;
        } else readTier?.();
      } catch (e) { console.warn('[app] motion quality preparation unavailable', e); }
    }, 300);
  }
  async function breathe() {
    await yieldToInput();
    await publish();
  }
  const ctx = {
    THREE, scene, renderer, site,
    get camera() { return rig.camera; },
    quality: quality === 'ultra' ? 'high' : quality,      // geometry / detail-count tier
    // texture sizes never drop below 'medium': a phone renders at 2× pixel density and shows every texel
    textureQuality: quality === 'ultra' || quality === 'high' ? 'high' : 'medium',
    isPhone: isPhoneScreen(),
    breathe,
    invalidate: () => { shadowsDirty(); frameDirty = true; },
    maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
    registerOccluder: (m) => { if (m && !occluders.includes(m)) occluders.push(m); },
    registerAnimated: (fn) => { if (typeof fn === 'function') animated.push(fn); },
    sunState: { azimuth: 0, elevation: 0, dirWorld: new THREE.Vector3(0, 1, 0), date: new Date() },
    onSunChange: (fn) => { if (typeof fn === 'function') { sunSubs.push(fn); fn(ctx.sunState); } },
  };

  // ------------------------------------------------------------ time state
  const startView = VIEWS[params.get('view')] ? params.get('view') : 'overview';
  const photoTime = parseTime(SITE.photoTime);
  const T = VIEWS[startView].group === 'photo' && !params.has('t') ? { ...photoTime } : initialTime();
  let sunpathSubscribed = false;
  let playing = false, speed = 30; // simulated minutes per second
  function applySun(notify = true) {
    const hh = Math.floor(T.min / 60), mm = Math.round(T.min % 60);
    const date = dateFromLocal(T.y, T.m, T.d, hh, mm, SITE.utcOffsetHours);
    const sp = getSunPosition(date, SITE.lat, SITE.lng);
    lighting.setSun(sp.azimuth, sp.elevation);
    post.setGrade(lighting.golden * (1 - lighting.night), lighting.dusk, lighting.night * (1 - lighting.dusk));
    demandRender(800); shadowsDirty();
    const S = ctx.sunState;
    S.azimuth = sp.azimuth; S.elevation = sp.elevation; S.date = date;
    S.dirWorld.copy(lighting.sunDir);
    S.night = lighting.night; S.dusk = lighting.dusk; S.lightsOn = lighting.lightsOn;
    ctx.night = lighting.night; ctx.lightsOn = lighting.lightsOn;
    const times = getSunTimes(date, SITE.lat, SITE.lng, SITE.utcOffsetHours);
    const dl = times.dayLengthHours;
    ui.setSunReadout({
      azimuth: sp.azimuth, elevation: sp.elevation,
      sunrise: fmtClock(times.sunrise), sunset: fmtClock(times.sunset), noon: fmtClock(times.solarNoon),
      dayLength: `${Math.floor(dl)}h ${String(Math.round((dl % 1) * 60)).padStart(2, '0')}m`,
      dateLabel: fmtDateLong(T.y, T.m, T.d), timeLabel: fmtMinutes(T.min),
    });
    ui.setTime(Math.round(T.min / 5) * 5);
    if (notify) {
      for (const fn of sunSubs) { try { fn(S); } catch (e) { reportOnce('onSunChange', e); } }
      // the sun-path module subscribes to onSunChange itself; only drive it explicitly if it did not
      const sp2 = app.results.sunpath; if (sp2 && sp2.update && !sunpathSubscribed) { try { sp2.update(date); } catch (e) { reportOnce('sunpath.update', e); } }
    }
  }
  ui.setDate(T.y, T.m, T.d);
  applySun(false);
  mark('lighting');

  // ------------------------------------------------------------ load builders
  rig.flyTo(startView, { instant: true });
  post.setCamera(rig.camera);
  // Set up the final shader signatures now. Only the uniforms are live at boot;
  // the filtered sky and occlusion depth are generated after the first paint.
  mark('lighting-seed:start');
  lighting.seedEnvironment();
  skyOcc = app.skyOcc = new SkyOcclusion(renderer, scene, quality);
  mark('lighting-seed:end');
  mark('compile');
  const earlyPrograms = [compile(lighting.sky), post.linkOutput()];
  const R = app.results;
  const standIns = createStandIns();
  async function build(b) {
    try {
      const t0 = performance.now();
      const mod = await load(b);
      mark('fetched:' + b.key);
      if (typeof mod[b.fn] !== 'function') throw new Error(`${b.path} has no export ${b.fn}()`);
      const nSubs = sunSubs.length;
      const res = await mod[b.fn](ctx);
      if (b.key === 'sunpath' && sunSubs.length > nSubs) sunpathSubscribed = true;
      if (res?.group) {
        if (window.__firstPaint) await compileChunks(res.group);
        else {
          if (ctx.isPhone) standIns.use(res.group);
          earlyPrograms.push(compileEarly(res.group).catch(e => reportOnce(b.key + '.compile', e)));
        }
        scene.add(res.group);
      }
      app.results[b.key] = res || {};
      mark('built:' + b.key);
      console.log(`[app] ${b.key} built in ${(performance.now() - t0).toFixed(0)} ms`);
    } catch (e) {
      app.results[b.key] = null;
      console.warn(`[app] ${b.key} unavailable:`, e);
      window.__errors.push(`${b.key}: ${e && (e.stack || e)}`);
      partMissing(b.label);
    }
  }
  function partMissing(label) {
    ui.toast(`${label}: this part could not be loaded. The rest of the model is shown without it.`, 'warn', 6000);
    offerReload();
  }
  /** A message that stays, with a button, when a part of the model did not arrive (a lost connection). */
  function offerReload() {
    if (document.getElementById('partsBar')) return;
    const bar = document.createElement('div');
    bar.id = 'partsBar'; bar.className = 'glass'; bar.setAttribute('role', 'alert');
    bar.innerHTML = '<span>Some details did not load.</span><button type="button" class="btn sm">Reload</button>';
    bar.querySelector('button').addEventListener('click', () => location.reload());
    document.body.appendChild(bar);
  }
  for (const [i,b] of EARLY.entries()) {
    ui.setLoading(b.pct - 14, `Step ${i + 1} of ${EARLY.length + 1} · ${b.label}`);
    // the first pause shows the loading card, the later ones let the shaders of the part before be drawn
    await (i ? new Promise(resolve => setTimeout(resolve)) : nextFrame());
    await build(b);
    ui.setLoading(b.pct);
  }
  if (!R.environment) {
    const ground = makeFallbackGround();
    scene.add(ground); earlyPrograms.push(compileEarly(ground));
  }
  const refreshSkyOcc = () => {
    shadowsDirty();
    if (!skyOcc?.ready || lost) return;
    try { skyOcc.patchScene(); skyOcc.update(); demandRender(); }
    catch (e) { reportOnce('skyocc.update', e); }
  };
  const satellite = R.environment?.satellite?.then(() => mark('satellite'), () => {}).finally(() => ctx.invalidate());
  let sceneComplete;
  const completeP = new Promise(resolve => { sceneComplete = resolve; });
  ui.shade.setAvailable(false);

  // ------------------------------------------------------------ labels, compass, scale bar
  async function addOverlays() {
    const [L, E] = await Promise.all([import('./core/labels.js'), import('./core/elevation.js')]);
    tools = await import('./core/tools.js');
    labelRenderer = L.createLabelRenderer(document.body);
    labelRenderer.setSize(innerWidth, innerHeight);
    labels = L.createSiteLabels(site, label => handlers.onView(label.view));
    labels.activeView = rig.currentView;
    labels.setSolarVisible(ui.layerState('modules'));
    scene.add(labels.group);
    applyLayer('labels', ui.layerState('labels'));
    measure = new tools.MeasureTool(scene);
    elevationBackdrop = E.createElevationBackdrop(renderer, scene, lighting);
  }
  const compass = createCompass(document.getElementById('compass'), () => handlers.onView('top'));
  const scaleBar = createScaleBar(document.getElementById('scalebar'));

  // ------------------------------------------------------------ layers
  // Trees, vehicles and surroundings may come from the ground or from the yard builder: a layer drives every part that has it.
  const PARTS = { vegetation: ['setVegetationVisible', 'trees'], vehicles: ['setVehiclesVisible', 'vehicles'], context: ['setContextVisible', 'context'] };
  // Boundary wall, sheds and switchyard belong to the surroundings switch too.
  const yardParts = (on) => { for (const name of ['boundary', 'yard']) { const node = R.structures?.group?.getObjectByName(name); if (node) node.visible = on; } };
  const partsOf = (layer) => [...(layer === 'context' && R.structures ? [yardParts] : []), ...[R.environment, R.structures].flatMap(r => {
    const [method, name] = PARTS[layer], node = r?.group?.getObjectByName(name);
    return r?.[method] ? [on => r[method](on)] : node ? [on => { node.visible = on; }] : [];
  })];
  function refreshLayers() {
    const available = {
      modules: !!R.solar?.setVisible, strings: !!R.solar?.setColorMode, satellite: !!R.environment?.setSatelliteVisible,
      vegetation: partsOf('vegetation').length > 0, vehicles: partsOf('vehicles').length > 0, context: partsOf('context').length > 0,
    };
    for (const [k, ok] of Object.entries(available)) ui.setLayerAvailable(k, ok);
  }
  refreshLayers();
  let colorMode = 'normal';
  let heatValues = null, shadeLegendSub = '';
  function setColorMode(mode) {
    if (!['normal','strings','inverters','planes','heatmap'].includes(mode)) return false;
    if (mode === 'heatmap' && !heatValues) {
      ui.setColorMode(colorMode, ui.layerState('modules'));
      ui.setCollapsed(false); ui.setTab('sun');
      ui.toast('Analyse a day or the full year to colour modules by shading.', 'info');
      return false;
    }
    colorMode = mode;
    R.solar?.setColorMode?.(mode, mode === 'heatmap' ? heatValues : undefined);
    const visible = ui.layerState('modules');
    ui.setColorMode(mode, visible);
    if (mode === 'heatmap' && visible) ui.showHeatLegend('Direct sunlight lost per module', shadeLegendSub, heatLegendOpts());
    demandRender(600);
    return true;
  }
  handlers.onColorMode = setColorMode;
  function applyLayer(name, on) {
    demandRender(1500); shadowsDirty();
    try {
      switch (name) {
        case 'modules':
          R.solar?.setVisible?.(on);
          labels?.setSolarVisible(on);
          ui.setLayer(name, on);
          setColorMode(colorMode);
          ui.hideTooltip(); ui.hideCard();
          break;
        case 'strings': return setColorMode(on ? 'strings' : 'normal');
        case 'context': case 'vegetation': case 'vehicles': for (const show of partsOf(name)) show(on); break;
        case 'labels': labels?.setVisible(on && !unlabelled(rig.currentView)); break;
        case 'satellite': R.environment?.setSatelliteVisible?.(on); break;
        case 'sunpath': void showSunPath(on); break;
        case 'shadows': lighting.setShadowsEnabled(on); break;
        case 'compass':
          document.getElementById('compass').style.display = on ? '' : 'none';
          document.getElementById('scalebar').style.display = on ? '' : 'none';
          break;
        default: return false;
      }
      if (['modules', 'context', 'satellite', 'vegetation', 'vehicles'].includes(name)) refreshSkyOcc();
    } catch (e) { reportOnce('layer ' + name, e); }
    return true;
  }
  handlers.onLayer = (name, on) => applyLayer(name, on);
  let sunPathP = null, beforeSunPath = null;
  /** The sun path is far wider than the plant: show all of it, and return to the earlier view when it is switched off. */
  function frameSunPath(path, on) {
    if (walk?.active) return;
    if (on && !beforeSunPath) {
      beforeSunPath = { view: rig.currentView, mode: rig.mode, pose: rig.getState() };
      VIEWS.sunpath = { fit: path.framePoints, world: true, bearing: 151, el: 34, fov: 42, label: 'Sun path', group: 'sunpath' };
      void rig.flyTo('sunpath');
    } else if (!on && beforeSunPath) {
      const { view, mode, pose } = beforeSunPath; beforeSunPath = null;
      if (rig.currentView && rig.currentView !== 'sunpath') return;          // another view was chosen in the meantime
      if (view) void rig.flyTo(view); else { rig.cancelAnim(); rig.currentView = null; ui.setActiveView(null); rig.setMode(mode); rig.applyState(pose); }
    }
  }
  async function showSunPath(on, move = true) {
    if (!on && !sunPathP) return;
    await (sunPathP ??= build(SUN_PATH));
    const path = R.sunpath, visible = ui.layerState('sunpath');
    if (!path) { sunPathP = null; modules.delete(SUN_PATH.key); ui.setLayer('sunpath', false); return; }
    if (path.setVisible) path.setVisible(visible); else if (path.group) path.group.visible = visible;
    if (visible) path.update?.(ctx.sunState.date);
    if (move && path.framePoints) frameSunPath(path, visible);
    demandRender(600);
  }
  // URL layer overrides: layers=-labels,+sunpath
  for (const tok of (params.get('layers') || '').split(',').filter(Boolean)) {
    const on = !tok.startsWith('-'); const name = tok.trim().replace(/^[-+]/, '');
    ui.setLayer(name, on);
  }
  if (clean || params.has('labels')) ui.setLayer('labels', params.get('labels') === '1');
  const LAYER_NAMES = ['modules', 'satellite', 'vegetation', 'vehicles', 'context', 'shadows', 'compass'];
  // every layer starts visible: only the switched-off ones need work
  const applyHiddenLayers = () => { for (const k of LAYER_NAMES) if (!ui.layerState(k)) applyLayer(k, false); };
  applyHiddenLayers();
  if (ui.layerState('sunpath')) void showSunPath(true, !params.has('view'));
  ui.setAttribution(`${R.environment?.attribution || 'Imagery © Esri, Maxar, Earthstar Geographics'} · Indicative site model · ${site.PROJECT.preparedBy}`);

  // ------------------------------------------------------------ views & camera
  rig.on((type, v) => {
    if (type === 'view') {
      ui.setActiveView(v);
      const photo = VIEWS[v]?.group === 'photo';
      if (labels) { labels.activeView = v; labels.setVisible(ui.layerState('labels') && !unlabelled(v)); }
      if (photo) {
        playing = false;
        ui.setPlaying(false);
        Object.assign(T, photoTime);
        ui.setDate(T.y, T.m, T.d);
        applySun();
      }
    }
    if (type === 'mode') ui.setMode(v);
    if (type === 'drone') ui.setDrone(v);
  });
  handlers.onView = (name) => {
    if (!VIEWS[name]) return Promise.resolve(false);
    ui.hideCard();
    // the equipment views show nothing on a bare roof
    if (VIEWS[name].group === 'detail' && !ui.layerState('modules')) applyLayer('modules', true);
    return rig.flyTo(name);
  };
  handlers.onMode = (mode) => {
    const m = mode === 'toggle' ? (rig.mode === 'ortho' ? 'persp' : 'ortho') : mode;
    rig.cancelAnim(); rig.setMode(m);
    if (rig.ortho.near !== 1 || rig.ortho.far !== ORTHO_FAR) { rig.ortho.near = 1; rig.ortho.far = ORTHO_FAR; rig.ortho.updateProjectionMatrix(); }
    post.setCamera(rig.camera);
  };
  handlers.onReset = () => { rig.stopDrone(); measureOff(); ui.hideCard(); return rig.flyTo('overview'); };

  // ------------------------------------------------------------ sun controls
  handlers.onDate = (y, m, d) => { T.y = y; T.m = m; T.d = d; ui.setDate(y, m, d); applySun(); };
  handlers.onTime = (min) => { T.min = min; applySun(); };
  handlers.onQuickDate = (m, d, hour) => { T.min = hour * 60; handlers.onDate(T.y, m, d); };
  handlers.onPlay = () => { playing = !playing; ui.setPlaying(playing); if (playing && (T.min >= TIME_MAX - 5)) T.min = TIME_MIN; };
  handlers.onSpeed = (v) => { speed = v; };
  handlers.onNow = () => {
    const p = localParts(new Date(), SITE.utcOffsetHours);
    T.y = p.year; T.m = p.month; T.d = p.day; T.min = p.hour * 60 + p.minute;
    ui.setDate(T.y, T.m, T.d); applySun();
  };

  // ------------------------------------------------------------ shade analysis
  let analyzer = null, shadeRunning = false;
  const allModules = (R.solar && R.solar.modules) || site.computeLayout();
  handlers.onShade = async (kind) => {
    if (shadeRunning) return;
    shadeRunning = true;
    let shadingMod;
    try { [shadingMod] = await Promise.all([import('./analysis/shading.js'), completeP]); }
    catch (e) {
      shadeRunning = false;
      console.warn('[app] shading study unavailable', e);
      ui.toast('The shade analysis could not be loaded. Please check the connection and try again.', 'warn', 6000);
      return;
    }
    const dateLabel = fmtDateLong(T.y, T.m, T.d);
    ui.shade.start(kind, dateLabel);
    try {
      if (!analyzer) analyzer = await shadingMod.createShadingAnalyzer(ctx, { modules: allModules, occluders: () => occluders, moduleMesh: (R.solar && R.solar.moduleMesh) || null });
      const onP = (p) => { ui.shade.progress(Math.max(0, Math.min(1, +p || 0))); };
      const res = kind === 'year' ? await analyzer.runYear({year: T.y}, onP) : await analyzer.runDay({ year: T.y, month: T.m, day: T.d }, {}, onP);
      if (!res || res.cancelled) { ui.toast('Shade analysis cancelled.', 'info'); return; }
      res.kind = kind; res.dateLabel = dateLabel;
      app.results.shading = res;
      if (kind === 'year') app.results.shadingYear = res;
      showShadeResult(res);
      ui.toast(`Shade analysis complete: ${shadingPercent(res.electricalLossPct)} of the ${kind === 'year' ? 'annual' : 'day’s'} energy is lost to shading.`, 'ok');
    } catch (e) {
      if (e && /cancel/i.test(String(e.message || e))) ui.toast('Shade analysis cancelled.', 'info');
      else { console.error(e); window.__errors.push('shading: ' + (e && (e.stack || e))); ui.toast('Shade analysis failed: ' + (e && e.message || e), 'error', 7000); }
    } finally { shadeRunning = false; ui.shade.end(); }
  };
  handlers.onShadeCancel = () => { try { analyzer && analyzer.cancel && analyzer.cancel(); } catch (e) { /* ignore */ } };
  handlers.onShadeClear = () => {
    heatValues = null; app.results.shading = null; ui.shade.clear(); ui.hideLegend();
    setColorMode('normal');
  };
  handlers.onModuleFocus = (index) => {
    const m = allModules[index]; if (!m) return;
    const c = m.center; rig.focusOn(new THREE.Vector3(c[0], c[2], -c[1]), 16);
    try { R.solar && R.solar.highlight && R.solar.highlight(index); } catch (e) { /* ignore */ }
    pinnedModule = index;
  };

  function heatLegendOpts() {
    try {
      const S = R.solar;
      if (!S || typeof S.heatTicks !== 'function') return {};
      return { ticks: S.heatTicks(), colors: typeof S.heatColorCss === 'function' ? [0, 0.25, 0.5, 0.75, 1].map((t) => S.heatColorCss(t)) : null };
    } catch (e) { return {}; }
  }
  function showShadeResult(res) {
    const per = res.perModule || new Float32Array(allModules.length);
    heatValues = per;
    shadeLegendSub = res.kind === 'year' ? 'Full year' : res.dateLabel;
    setColorMode('heatmap');
    // per-plane loss (%), fall back to module means
    let pl = res.perPlaneLossPct instanceof Map ? Object.fromEntries(res.perPlaneLossPct) : (res.perPlaneLossPct || null);
    const counts = {};
    allModules.forEach((m, i) => { const c = counts[m.plane] || (counts[m.plane] = { n: 0, s: 0 }); c.n++; c.s += per[i] || 0; });
    if (!pl || !Object.keys(pl).length) { pl = {}; for (const [p, c] of Object.entries(counts)) pl[p] = 100 * c.s / c.n; }
    const [energy, light, ...parts] = res.figures;
    const isYear = res.kind === 'year';
    const yearRes = app.results.shadingYear;
    const hourly = Array.isArray(res.hourly) ? res.hourly.filter((h) => h && Number.isFinite(+h.poaWhm2)) : [];
    const poaDay = hourly.reduce((a, h) => a + (+h.poaWhm2 || 0), 0) / 1000;
    const lostDay = hourly.reduce((a, h) => a + (+h.lostWhm2 || 0) + (+h.skyLostWhm2 || 0), 0) / 1000;
    const kpi2 = isYear
      ? `<div class="kpi"><div class="v">${formatIN(summary.before.annualKwh)}<small>kWh</small></div><div class="k">Estimated generation, year 1, before shading</div></div>`
      : hourly.length
        ? `<div class="kpi"><div class="v">${lostDay.toFixed(2)}<small>kWh/m²</small></div><div class="k">Light lost of ${poaDay.toFixed(2)} kWh/m² that day</div></div>`
        : `<div class="kpi"><div class="v">${res.dateLabel ? escapeHtml(res.dateLabel.split(',')[0]) : '–'}</div><div class="k">Single-day run</div></div>`;
    const maxL = Math.max(1, ...hourly.map((h) => +h.lossPct || 0));
    const profile = !isYear && hourly.length ? `
      <h2 class="sec">Hourly loss · ${escapeHtml(res.dateLabel)}</h2>
      <div class="hprof">${hourly.map((h) => { const v = +h.lossPct || 0; return `<div class="hb" title="${escapeHtml(String(h.label || h.hour))}: ${shadingPercent(v)} loss"><i style="height:${Math.max(2, 100 * v / maxL).toFixed(0)}%"></i><span>${escapeHtml(String(h.label != null ? h.label : h.hour)).replace(/:00$/, '')}</span></div>`; }).join('')}</div>` : '';
    const annualBox = isYear ? '' : yearRes
      ? `<div class="kpi" style="margin-top:8px"><div class="v">${shadingPercent(yearRes.electricalLossPct)}</div><div class="k">${yearRes.figures[0].label}, full year</div></div>`
      : `<div class="callout warn">One day is not representative of the year (sun path changes by ±23°). For the annual shading loss <b>run the full-year analysis</b>.
         <div class="row" style="margin-top:6px"><button class="btn sm grow" id="shadeYearNow">Run full year</button></div></div>`;
    const worst = (res.worst || []).slice(0, 6);
    // Trees: how much of the headline loss is vegetation (modelled estimates) — always disclosed next to the KPIs
    const veg = res.vegetation && Number.isFinite(+res.vegetation.lossPct) ? res.vegetation : null;
    // The vegetation breakdown above uses the unrounded study values.
    const disc = (res.disclosure?.lines || []).filter(line => !veg || !line.startsWith('Trees alone account for'));
    const vegPlane = veg && veg.perPlaneLossPct ? (veg.perPlaneLossPct instanceof Map ? Object.fromEntries(veg.perPlaneLossPct) : veg.perPlaneLossPct) : null;
    let vegBox = '';
    if (veg) {
      const without = Math.max(0, +veg.lossWithoutPct || 0);
      const share = Math.max(0, Math.min(100, +veg.sharePct || 0));
      vegBox = `<div class="veg-split">
        <div class="vs-bar" title="Share of the lost light that trees take away"><i style="width:${share.toFixed(1)}%"></i></div>
        <div class="vs-txt"><b>${shadingPercent(share)}</b> of the lost light is taken by trees (modelled canopy shading).
          Without trees, <b>${shadingPercent(without)}</b> of the light would be lost, to buildings and other structures alone.</div>
      </div>`;
    }
    const discBox = disc.length ? `<details class="disc"${veg ? '' : ' open'}><summary>What this analysis counts</summary><ul>${disc.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul></details>` : '';
    const html = `
      <div class="result-hero">
        <div class="kpi"><div class="v">${shadingPercent(energy.pct)}</div><div class="k">${energy.label} (${isYear ? 'year' : escapeHtml(res.dateLabel)})</div></div>
        <div class="kpi"><div class="v">${shadingPercent(light.pct)}</div><div class="k">${light.label}: ${parts.map((f) => `${f.label.replace(' lost', '').toLowerCase()} ${shadingPercent(f.pct)}`).join(', ')}</div></div>
      </div>
      <div style="margin-top:8px">${kpi2}</div>
      ${vegBox}
      ${discBox}
      ${annualBox}
      <h2 class="sec">Shading loss by roof plane</h2>
      <table class="tbl"><thead><tr><th>Plane</th><th class="num">Energy</th><th class="num">Light</th>${vegPlane ? '<th class="num">of it, trees</th>' : ''}</tr></thead><tbody>
      ${site.PLANE_IDS.filter(p => counts[p]).map(p => [p, counts[p]]).map(([p,c]) => `<tr><td>${escapeHtml(site.BLOCKS[p].short)}</td><td class="num">${shadingPercent(res.perPlaneElectricalLossPct[p])}</td><td class="num">${shadingPercent(+pl[p])}</td>${vegPlane ? `<td class="num">${shadingPercent(+vegPlane[p])}</td>` : ''}</tr>`).join('')}
      </tbody></table>
      ${profile}
      ${worst.length ? `<h2 class="sec">Most shaded modules</h2><ul class="worst">${worst.map((w) => {
        const m = allModules[w.index] || {};
        return `<li data-mod="${w.index}"><b>${escapeHtml(w.id || m.id || '#' + w.index)}</b><span>${escapeHtml(m.string || '')} · ${shadingPercent(+w.pct)}</span></li>`;
      }).join('')}</ul>` : ''}
      <p class="note">${res.kind === 'year'
        ? `The model estimates shading from nearby obstructions. The generation in the Summary already has the shading loss of the stored full-year study deducted.`
        : 'This browser simulation covers the selected day. Choose a full-year run for the annual simulation.'}
        ${res.timing && (res.timing.totalMs || res.timing.ms) ? ` Computed in ${((res.timing.totalMs || res.timing.ms) / 1000).toFixed(1)} s.` : ''}</p>
      <div class="row" style="margin-top:8px"><button class="btn sm grow" id="shadeClear">Clear heatmap</button></div>`;
    ui.shade.showResult(html);
    const yb = document.getElementById('shadeYearNow');
    if (yb) yb.addEventListener('click', () => handlers.onShade('year'));
  }

  // ------------------------------------------------------------ picking: tooltip, cards, measure
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const ptr = { x: 0, y: 0, inside: false, dirty: false, down: null, lastHover: 0 };
  let hoverIndex = null, pinnedModule = null, measuring = false;
  function setRay(x, y) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, rig.camera);
  }
  canvas.addEventListener('pointermove', (e) => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.inside = true; ptr.dirty = true; ptr.type = e.pointerType; });
  canvas.addEventListener('pointerleave', () => { ptr.inside = false; clearHover(); });
  canvas.addEventListener('pointerdown', (e) => { lastDrag = performance.now(); ptr.down = { x: e.clientX, y: e.clientY, t: lastDrag }; clearHover(); });
  canvas.addEventListener('pointerup', (e) => {
    const d = ptr.down; ptr.down = null;
    if (!d) return;
    if (walk?.active || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6 || performance.now() - d.t > 600) return;
    onClick(e.clientX, e.clientY, e.pointerType);
  });
  function clearHover() {
    if (hoverIndex !== null) { hoverIndex = null; ui.hideTooltip(); viewport.classList.remove('hovering'); try { R.solar && R.solar.highlight && R.solar.highlight(pinnedModule); } catch (e) { /* */ } }
  }
  function pickModule() {
    if (!R.solar || !R.solar.pick || !ui.layerState('modules')) return null;
    try { const i = R.solar.pick(raycaster); return Number.isInteger(i) ? i : null; } catch (e) { reportOnce('solar.pick', e); return null; }
  }
  function moduleHtml(i) {
    let info = null;
    try { info = R.solar.info ? R.solar.info(i) : null; } catch (e) { info = null; }
    const m = allModules[i] || {};
    info = { ...m, ...info };
    const block = site.BLOCKS[info.block || info.plane];
    const col = R.solar?.stringColor?.(m.stringIndex) || site.STRING_COLORS[m.stringIndex % site.STRING_COLORS.length];
    const dims = [site.MODULE.length, site.MODULE.width, site.MODULE.thickness].map(v => Math.round(v * 1000)).join(' × ');
    return `<div class="tt-h"><i class="swatch" style="background:${col}"></i>${escapeHtml(info.id)}</div>
      <dl><dt>String / inverter</dt><dd>${escapeHtml(info.string)} / ${escapeHtml(info.inverter)}</dd>
      <dt>Roof plane</dt><dd>${escapeHtml(block.name)}</dd>
      <dt>Row / column</dt><dd>${m.row+1} / ${m.col+1}</dd><dt>MPPT input</dt><dd>${escapeHtml(info.mppt)}</dd>
      <dt>Orientation</dt><dd>${info.tiltDeg.toFixed(1)}° tilt · ${facing(info.azimuthDeg).toLowerCase()} (${Math.round(info.azimuthDeg)}°)</dd>
      <dt>Module</dt><dd>${info.wp} Wp</dd><dt>Dimensions</dt><dd>${dims} mm</dd>
      ${heatValues ? `<dt>Direct sunlight lost</dt><dd>${shadingPercent(100 * heatValues[i])}</dd>` : ''}</dl>`;
  }
  function updateHover(now) {
    if (!ptr.dirty || !ptr.inside || ptr.down || rig.anim || measuring || walk?.active || ptr.type === 'touch') return;
    if (now - ptr.lastHover < 60) return;
    ptr.dirty = false; ptr.lastHover = now;
    setRay(ptr.x, ptr.y);
    const i = pickModule();
    if (i === null) { clearHover(); return; }
    if (i !== hoverIndex) {
      hoverIndex = i; demandRender(600);
      try { R.solar.highlight && R.solar.highlight(i); } catch (e) { /* */ }
      viewport.classList.add('hovering');
    }
    ui.showTooltip(ptr.x, ptr.y, moduleHtml(i));
  }
  let lastGhost = 0;
  function updateMeasureGhost(now) {
    if (!measuring || !measure?.pending || !ptr.dirty || ptr.down || now - lastGhost < 110) return;
    lastGhost = now; ptr.dirty = false;
    setRay(ptr.x, ptr.y);
    const h = pickSurface();
    measure.updateGhost(h ? h.point : null);
  }
  function pickSurface() {
    const roots = [R.solar && R.solar.group, R.buildings && R.buildings.group, R.structures && R.structures.group, R.environment && R.environment.group, scene.getObjectByName('fallback-ground')].filter(Boolean);
    return tools?.raycastScene(raycaster, roots)[0] || null;
  }
  rig.onDoubleTap = (x, y) => {
    if (measuring || walk?.active) return;
    setRay(x, y);
    const hit = pickSurface();
    if (hit) rig.focusOn(hit.point);
  };
  function onClick(x, y, pointerType) {
    setRay(x, y);
    if (measuring) {
      const h = pickSurface();
      if (!h) { ui.toast('There is no surface at this point. Please select a roof, a wall or the ground.', 'info', 2500); return; }
      const r = measure.addPoint(h.point); demandRender(1000);
      if (r) ui.toast(`Distance ${r.dist.toFixed(2)} m (${(r.dist / 0.3048).toFixed(1)} ft)`, 'ok', 3000);
      return;
    }
    const mi = pickModule();
    const buildingHit = R.buildings?.group && tools?.raycastScene(raycaster, [R.buildings.group])[0];
    // At street level the facade can hide a module that projects under the cursor.
    let moduleInFront = mi !== null;
    if (moduleInFront && buildingHit) {
      const m = allModules[mi], plane = new THREE.Plane().setFromNormalAndCoplanarPoint(
        site.planToWorld(THREE, ...m.n), site.planToWorld(THREE, ...m.center));
      const moduleDistance = raycaster.ray.distanceToPlane(plane);
      moduleInFront = moduleDistance !== null && moduleDistance <= buildingHit.distance + .025;
    }
    if (moduleInFront) {
      pinnedModule = mi;
      try { R.solar.highlight && R.solar.highlight(mi); } catch (e) { /* */ }
      ui.hideTooltip();
      ui.showCard(`<h3>PV module ${escapeHtml(allModules[mi].id)}</h3><div class="ic-sub">${escapeHtml(site.MODULE.model)}</div>${moduleHtml(mi).replace(/<div class="tt-h">.*?<\/div>/,'')}`);
      return;
    }
    const bKey = buildingHit && site.blockOf(buildingHit.point.x, -buildingHit.point.z);
    if (bKey) { showBuildingCard(bKey); return; }
    if (ui.cardOpen()) ui.hideCard();
    if (pointerType === 'touch') ui.hideTooltip();
  }
  handlers.onCardClose = () => {
    pinnedModule = null;
    try { R.solar && R.solar.highlight && R.solar.highlight(null); } catch (e) { /* */ }
  };
  function showBuildingCard(key) {
    const b = site.BLOCKS[key], data = summary.perBlock[key];
    ui.showCard(`<h3>${escapeHtml(b.name)}</h3><dl><dt>Modules</dt><dd>${formatIN(data.modules)}</dd>
      <dt>Installed capacity</dt><dd>${formatIN(data.kwp, 2)} kWp</dd><dt>Strings</dt><dd>${data.strings}</dd>
      <dt>Facing, tilt</dt><dd>${facing(b.azimuthDeg)}, ${b.tiltDeg.toFixed(1)}°</dd>
      <dt>Estimated generation, year 1</dt><dd>${formatIN(data.annualKwh)} kWh</dd></dl>
      <button class="btn sm" data-view="plane${key}">View roof plane</button>`);
  }
  function measureOn() {
    if (!measure) return;
    measuring = true; ui.setMeasureActive(true); viewport.classList.add('measuring'); clearHover(); ui.hideCard();
  }
  function measureOff() {
    measuring = false; measure?.cancelPending(); ui.setMeasureActive(false); viewport.classList.remove('measuring');
  }
  handlers.onMeasure = (force) => { const on = typeof force === 'boolean' ? force : !measuring; if (on) measureOn(); else measureOff(); };
  handlers.onMeasureClear = () => { measure?.clear(); demandRender(); };

  // ------------------------------------------------------------ tools
  handlers.onScreenshot = async () => {
    try {
      post.sceneScale = 1;
      post.useTwoSamples = false;
      if (post.gtao) post.gtao.enabled = true;
      if (post.bloom) post.bloom.enabled = true;
      const stamp = `${T.y}-${String(T.m).padStart(2, '0')}-${String(T.d).padStart(2, '0')}_${fmtMinutes(T.min).replace(':', '')}`;
      const { takeScreenshot } = await import('./core/tools.js');
      const r = await takeScreenshot({
        renderer, post, rig,
        labelObjs: labels?.group.visible ? labels.items : [],
        caption: clean ? null : { left: `${site.PROJECT.customer} · ${site.PROJECT.systemLabel} · ${fmtDateLong(T.y, T.m, T.d)} ${fmtMinutes(T.min)} IST`, right: `Prepared by ${site.PROJECT.preparedBy}` },
        filename: `${site.BUILDING.name}_${summary.kwp.toFixed(2)}kWp_${stamp}.png`,
      });
      ui.toast(`Screenshot saved (${r.width} × ${r.height}).`, 'ok');
    } catch (e) { ui.toast('Screenshot failed: ' + (e.message || e), 'error'); }
  };
  handlers.onFullscreen = () => {
    const d = document;
    if (!d.fullscreenElement) (d.documentElement.requestFullscreen ? d.documentElement.requestFullscreen() : Promise.reject(new Error('unsupported'))).catch(() => ui.toast('Fullscreen is not available here.', 'info'));
    else d.exitFullscreen();
  };
  function setQuality(q) {
    if (!QUALITY[q] || (q === 'ultra' && params.get('quality') !== 'ultra')) return;
    quality = q; ctx.quality = q === 'ultra' ? 'high' : q;
    ctx.textureQuality = ctx.quality === 'high' ? 'high' : 'medium';
    lighting.quality = q; lighting.requestEnv(true);
    skyOcc?.setQuality(q);
    for (const result of Object.values(R)) {
      const change = result?.setQuality?.(ctx.quality);
      change?.then(() => refreshSkyOcc()).catch(e => reportOnce('setQuality', e));
    }
    refreshSkyOcc();
    post.setQuality(q);
    post.loadEffects().then(changed => { if (changed) demandRender(); }, e => reportOnce('effects', e));
    lighting.setShadowMapSize(QUALITY[q].shadow);
    shadowsDirty(); demandRender(1500);
    motionTier = 0; learnedTier = 0; resScale = 1;
    resize();
    ui.setQuality(q);
    try { localStorage.setItem('r2v.quality', q); } catch (e) { /* ignore */ }
  }
  handlers.onQuality = (q) => { setQuality(q); ui.toast(`Render quality: ${QUALITY[q].label}`, 'info', 2000); };

  // ------------------------------------------------------------ walkthrough (guided tour and free walk)
  let walkP = null, places = null, modelDone;
  const modelBuilt = new Promise((resolve) => { modelDone = resolve; });
  const loadWalk = () => walkP ??= Promise.all([import('./walk/index.js'), import('./walk-data.js'), import('./walk/places.js'), import('./walk/drawn.js')])
    .then(([{ createWalkthrough }, D, { createPlaces }, { drawnColliders }]) => {
      places = createPlaces({ ctx, results: R, labels: () => labels, compile, changed: () => demandRender(600), shadows: shadowsDirty });
      return (walk = app.walk = createWalkthrough(ctx, {
        camera: rig.persp, rig, dom: canvas, stops: D.TOUR_STOPS,
        // asked for when the free walk starts: some outlines come from the finished model
        colliders: () => modelBuilt.then(() => D.WALK_COLLIDERS.concat(drawnColliders(ctx.THREE, scene))),
        areas: { ...D.WALK_AREAS, hall: { ...D.WALK_AREAS.hall, load: places.load, ready: places.ready } },
        onEnter() { measureOff(); ui.hideCard(); ui.setWalkMenu(false); clearHover(); playing = false; ui.setPlaying(false); },
        onExit() { places.release(); demandRender(1500); },
      }));
    }).catch((e) => { walkP = null; throw e; });
  // The gate and the hall follow the walkthrough camera.
  function placesStep() {
    if (!walk?.active) return;
    const { mode, level } = walk.state();
    places.step(rig.camera, mode === 'tour' || level === 'hall');
  }
  /** mode: 'tour' (options of startTour: at, paused) or 'free' (level: 'ground' or 'roof') */
  handlers.onWalk = async (mode = 'tour', { level = 'ground', ...options } = {}) => {
    const slow = setTimeout(() => ui.toast('Preparing the walkthrough…', 'info', 2500), 400);
    try {
      const w = await loadWalk().finally(() => clearTimeout(slow));
      await (mode === 'free' ? w.startWalk(level) : w.startTour(options));
      return w.state();
    } catch (e) {
      reportOnce('walkthrough', e);
      ui.toast('The walkthrough could not be loaded. Please check the connection and try again.', 'warn', 6000);
      return null;
    }
  };

  // ------------------------------------------------------------ keyboard
  addEventListener('keydown', (e) => {
    if (walk?.active) return;
    const tag = (e.target && e.target.tagName) || '';
    if (/INPUT|SELECT|TEXTAREA/.test(tag) && e.key !== 'Escape') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    const byKey = Object.entries(VIEWS).find(([, v]) => v.key === k);
    if (byKey) { handlers.onView(byKey[0]); e.preventDefault(); return; }
    switch (k.toLowerCase()) {
      case 'b': applyLayer('modules', !ui.layerState('modules')); break;
      case 'o': handlers.onMode('toggle'); break;
      case ' ': handlers.onPlay(); e.preventDefault(); break;
      case 'm': handlers.onMeasure(); break;
      case 'w': ui.setBottomHidden(false); ui.setWalkMenu(!ui.walkMenuOpen()); break;
      case 'l': { const on = !ui.layerState('labels'); ui.setLayer('labels', on); applyLayer('labels', on); break; }
      case 'f': handlers.onFullscreen(); break;
      case 'r': handlers.onReset(); break;
      case 'p': handlers.onScreenshot(); break;
      case 'h': ui.togglePanel(); break;
      case 'escape':
        if (ui.walkMenuOpen()) ui.setWalkMenu(false);
        else if (measuring) { if (measure.pending) measure.cancelPending(); else measureOff(); }
        else if (ui.cardOpen()) ui.hideCard();
        else if (shadeRunning) handlers.onShadeCancel();
        break;
      default: return;
    }
  });

  // ------------------------------------------------------------ public API
  const waitFrames = (n = 2) => new Promise((res) => { const target = frameCount + n; const chk = () => { if (frameCount >= target) res(true); else { demandRender(500); requestAnimationFrame(chk); } }; chk(); });
  Object.assign(app, {
    scene, renderer, controls: rig.controls, rig, lighting, post, ctx, ui, occluders, animated,
    setColorMode,
    setSolarVisible(on) { return applyLayer('modules', !!on); },
    views: VIEWS,
    async setView(name, opts = {}) {
      if (!VIEWS[name]) throw new Error('Unknown view ' + name + '. Views: ' + Object.keys(VIEWS).join(', '));
      ui.hideCard();
      const p = rig.flyTo(name, opts);
      await p; post.setCamera(rig.camera);
      await waitFrames(2);
      return name;
    },
    async setTime(isoLocal) {
      const m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?/.exec(String(isoLocal));
      if (!m) throw new Error('setTime expects "YYYY-MM-DDTHH:MM" (IST)');
      T.y = +m[1]; T.m = +m[2]; T.d = +m[3]; if (m[4] !== undefined) T.min = +m[4] * 60 + +m[5];
      ui.setDate(T.y, T.m, T.d); applySun();
      if (envReady && !lost) lighting.update(performance.now(), true);
      await waitFrames(2);
      return { azimuth: ctx.sunState.azimuth, elevation: ctx.sunState.elevation };
    },
    /** Free camera for reviews/tests: cam & target in PLAN coords [x east, y north, z up]. */
    async lookAt(cam, target, fov) {
      if (rig.mode !== 'persp') handlers.onMode('persp');
      try { rig.cancelAnim && rig.cancelAnim(); rig.stopDrone && rig.stopDrone(); } catch (e) { /* ignore */ }
      const c = rig.camera;
      c.position.set(cam[0], cam[2], -cam[1]);
      rig.controls.target.set(target[0], target[2], -target[1]);
      if (fov) { c.fov = fov; c.updateProjectionMatrix(); }
      rig.controls.update(); post.setCamera(rig.camera);
      await waitFrames(2);
      return true;
    },
    setQuality(q) { setQuality(q); return quality; },
    setLayer(name, on) { ui.setLayer(name, !!on); return applyLayer(name, !!on); },
    setMode(mode) { handlers.onMode(mode); return rig.mode; },
    setPanel(open) { ui.setCollapsed(!open); },
    runShade(kind = 'day') { return handlers.onShade(kind); },
    startTour(options) { return handlers.onWalk('tour', options); },
    startWalk(level = 'ground') { return handlers.onWalk('free', { level }); },
    async exitWalk() { await walk?.exit(); await waitFrames(2); },
    stats: () => ({ ...post.stats, quality, pixelRatio: post.pixelRatio * resScale, resScale, motionTier,
      msaa: post.useTwoSamples && post.motionTarget ? 2 : post.samples,
      canvas: [canvas.width, canvas.height], css: [post.width, post.height], occluders: occluders.length, animated: animated.length, frameMs: +lastFrameMs.toFixed(1), idleMode, mode: rig.mode, view: rig.currentView }),
    invalidate: (ms = 1000) => { shadowsDirty(); demandRender(ms); },
  });
  Object.defineProperty(app, 'camera', { get: () => rig.camera });
  window.__app = app;

  ui.setActiveView(rig.currentView);
  ui.setMode(rig.mode);
  ui.setDrone(rig.controls.autoRotate);
  ui.setLoading(94, `Step ${EARLY.length + 1} of ${EARLY.length + 1} · Light and materials`);
  await nextFrame();
  await Promise.all(earlyPrograms);
  earlyPrograms.length = 0;
  mark('compiled');

  // ------------------------------------------------------------ main loop
  // The sun-path callback positions labels when the camera changes. A still
  // camera, static sun and unchanged layers require no ambient or heartbeat frames.
  const clock = new THREE.Clock();
  let fpsAcc = 0, fpsN = 0, lastStats = 0, fps = 0, elapsed = 0, lastRender = 0, lastDeclutter = 0;
  let prevTickRendered = false, lastZoom = 1;
  const lastCamPos = new THREE.Vector3(), lastCamQuat = new THREE.Quaternion(), DEG = Math.PI / 180;
  canvas.addEventListener('pointermove', e => { if (e.buttons || (e.pointerType === 'touch' && ptr.down)) lastDrag = performance.now(); });
  canvas.addEventListener('wheel', () => { lastDrag = performance.now(); }, {passive:true});
  const continuous = params.get('idle') === '0';
  let slowFrames = 0, motionCount = 0;
  const motionSamples = new Float32Array(ctx.isPhone ? 25 : 5);
  const visibleDetails = [];
  idleMode = params.get('idle') === '1' || (!continuous && renderer.getContext && /SwiftShader|llvmpipe|Software/i.test(rendererName(renderer)));
  for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'input', 'change', 'click', 'touchmove']) {
    addEventListener(ev, () => { demandRender(ev === 'pointermove' ? 400 : 1500); }, { passive: true, capture: true });
  }
  addEventListener('resize', () => demandRender(1500));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { demandRender(1500); } });
  let completing = false;
  const loop = () => {
    if (lost) return;
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 0.1);
    const now = performance.now();
    // panel offset easing
    let busy = false;
    if (Math.abs(offsetTarget - offsetCur) > 0.5 || Math.abs(offsetYTarget - offsetYCur) > 0.5) {
      const kk = Math.min(1, Math.max(dt, idleMode ? 1 : 0) * 9);
      offsetCur += (offsetTarget - offsetCur) * kk; offsetYCur += (offsetYTarget - offsetYCur) * kk;
      if (Math.abs(offsetTarget - offsetCur) < 0.5) offsetCur = offsetTarget;
      if (Math.abs(offsetYTarget - offsetYCur) < 0.5) offsetYCur = offsetYTarget;
      rig.setSize(innerWidth, innerHeight, offsetCur, offsetYCur);
      busy = true;
    }
    if (playing) {
      T.min += speed * dt;
      if (T.min > TIME_MAX) T.min = TIME_MIN;
      applySun();
      busy = true;
    }
    // exactly one of the two owns the camera
    const walking = !!walk?.active;
    const camBusy = walking ? walk.update(dt) : rig.update(idleMode && rig.anim ? Math.max(dt, Math.min(rawDt, 0.4)) : dt);
    placesStep();
    rig.setNear();
    if (post.camera !== rig.camera) post.setCamera(rig.camera);
    // Haze grows with distance, but never enough to wash out the plant when the camera has to stand far off.
    // It is off in orthographic views, whose camera stands outside the site.
    if (scene.fog) scene.fog.density = rig.mode === 'ortho' ? 0 : lighting.fogDensity * Math.min(1, 200 / rig.camera.position.distanceTo(rig.controls.target));
    const elevation = rig.mode === 'ortho' && rig.currentView?.startsWith('elev') && !rig.anim;
    // The elevation plate supplies its own ground and sky. Keep nearby trees and walls out of the drawing.
    for (const group of [R.environment?.group, R.structures?.group]) {
      if (group && group.visible === !!elevation) {
        group.visible = !elevation;
        shadowsDirty();
      }
    }
    if (elevation) elevationBackdrop?.update(rig, ctx.sunState.date.getTime(), quality);
    else elevationBackdrop?.clear();
    const street = rig.mode === 'persp' && rig.camera.position.y < 6;
    if (street !== document.body.classList.contains('street')) document.body.classList.toggle('street', street);
    lighting.envInterval = playing ? 1000 : 250;
    if (envReady && lighting.update(now)) busy = true;
    updateHover(now);
    updateMeasureGhost(now);
    // adaptive resolution (not on software renderers: they render on demand at full size).
    // Only recent input or an active camera animation qualifies; a held pointer settles.
    const cam = rig.camera;
    const dist = walking ? 6 : Math.max(1, cam.position.distanceTo(rig.controls.target));
    const camMotion = Math.max(cam.position.distanceTo(lastCamPos) / dist, 2 * Math.acos(Math.min(1, Math.abs(cam.quaternion.dot(lastCamQuat)))));
    lastCamPos.copy(cam.position); lastCamQuat.copy(cam.quaternion);
    const pxPerRad = innerHeight / ((cam.isPerspectiveCamera ? cam.fov : 45) * DEG);
    const zooming = cam.isOrthographicCamera && cam.zoom !== lastZoom; lastZoom = cam.zoom;
    const automatic = rig.anim || rig.controls.autoRotate || playing || walking;
    const moving = window.__ready && !idleMode && (automatic || now - lastDrag < 105) &&
      (zooming || camMotion * pxPerRad > .2);
    if (moving) motionTier = learnedTier;
    else {
      if (motionTier || resScale !== 1) busy = true;
      motionTier = 0; motionCount = 0;
    }
    if (post.bloom) post.bloom.enabled = motionTier < 1;
    if (post.gtao) post.gtao.enabled = motionTier < 2;
    post.useTwoSamples = motionTier >= 3 && motionPrepared && !!post.motionTarget;
    const distant = !ctx.isPhone && !walking && rig.metresPerPixel() > .09;
    const farView = motionTier >= 4 && distant && motionPrepared && !!post.motionTarget && quality === 'medium';
    const farMaterials = farView && diffuseRevision === lighting.revision;
    const ground = R.environment?.ground;
    const groundMaterial = ground?.material;
    const useGroundAtlas = farView && ground && post.groundRevision === sceneRevision &&
      post.groundLightRevision === lighting.revision;
    resScale = motionTier < 5 ? 1 : ctx.isPhone ? Math.min(1, Math.max(.8, 1.5 / basePixelRatio())) : .85;
    post.sceneScale = resScale;
    const active = frameDirty || busy || camBusy || playing || now < renderUntil;
    // Coalesce streamed geometry and shadow changes. Input still gets every frame.
    if (window.__firstPaint && !window.__ready && !completing && !camBusy && !busy &&
        !ptr.down && now - lastDrag > 105 && (!frameDirty || now - lastRender < 110)) {
      prevTickRendered = false; return;
    }
    if (!continuous && !active && !recovering) {
      prevTickRendered = false;
      if (motionPrepared && post.terrainMaterial && !playing && !ptr.down && now - lastDrag > 300 &&
          (post.groundRevision !== sceneRevision || post.groundLightRevision !== lighting.revision)) {
        cacheGround();
        void sampleDistantLighting();
      }
      return;
    }
    const paceGPU = !window.__ready || !ctx.isPhone || learnedTier > 0;
    if (paceGPU && post.gpuFramesPending() >= 2 && !recovering) {
      frameDirty = true;
      return;
    }
    frameDirty = false;
    if (!walking) {
      compass.update(rig.heading());
      scaleBar.update(rig.metresPerPixel(), rig.mode === 'ortho' && ui.layerState('compass'));
      labelRenderer?.render(scene, rig.camera);
    }
    if (declutterReady && !walking && now - lastDeclutter > 250) { lastDeclutter = now; try { labels.declutter(); } catch (e) { reportOnce('labels.declutter', e); } }
    // animation time = real time since the previous rendered frame (frames are skipped when idle)
    const adt = Math.min(lastRender ? (now - lastRender) / 1000 : dt, idleMode ? 1 : 0.1);
    elapsed += adt;
    for (const fn of animated) { try { fn(adt, elapsed); } catch (e) { reportOnce('animated', e); } }
    const t0 = performance.now();
    // Freeze the last complete sun map during a slow drag. Restore pending refreshes on release.
    const loadingShadow = window.__firstPaint && !window.__ready && !completing &&
      (now - lastDrag < 105 || now - lastShadowDraw < 450);
    const holdShadow = (motionTier >= 2 || loadingShadow) && renderer.shadowMap.needsUpdate;
    if (holdShadow) renderer.shadowMap.needsUpdate = false;
    else if (renderer.shadowMap.needsUpdate) lastShadowDraw = now;
    if (motionTier >= 4 && distant) for (const mesh of farDetails) {
      if (mesh.visible) { mesh.visible = false; visibleDetails.push(mesh); }
    }
    if (farMaterials) post.useFarMaterials(true);
    if (useGroundAtlas) ground.material = post.terrainMaterial;
    try { post.render(adt); if (paceGPU) post.trackSubmission(); }
    finally {
      if (useGroundAtlas) ground.material = groundMaterial;
      if (farMaterials) post.useFarMaterials(false);
      for (const mesh of visibleDetails) mesh.visible = true;
      visibleDetails.length = 0;
      if (holdShadow) renderer.shadowMap.needsUpdate = true;
    }
    if (recovering && !renderer.getContext().isContextLost()) { recovering = false; ui.hideContextLost(); }
    lastFrameMs = performance.now() - t0;
    const drawInterval = (now - lastRender) / 1000;
    lastRender = now;
    frameCount++;
    if (frameCount <= 3) mark('frame' + frameCount);
    if (prevTickRendered) { fpsAcc += drawInterval; fpsN++; }
    // auto-detect a very slow device → idle mode
    if (window.__ready && prevTickRendered && !idleMode && !continuous) {
      slowFrames = rawDt > .6 ? slowFrames + 1 : 0;
      if (slowFrames === 6) { idleMode = true; console.log('[app] slow renderer → idle rendering'); }
    }
    // Reduce optional passes before changing pixel density on sustained slow orbits.
    if (moving && prevTickRendered) {
      motionSamples[motionCount++] = drawInterval;
      if (motionCount === motionSamples.length) {
        const median = motionSamples.sort()[motionSamples.length >> 1]; motionCount = 0;
        // Low has only a resolution rung. Keep the accepted phone budget there;
        // a single missed desktop vsync can already justify removing bloom.
        const budget = ctx.isPhone && quality === 'low' ? .034 : .020;
        if (median > budget && learnedTier < 5) {
          if (post.bloom && learnedTier < 1) learnedTier = 1;
          else if ((post.gtao || renderer.shadowMap.needsUpdate) && learnedTier < 2) learnedTier = 2;
          else if (motionPrepared && post.motionTarget && learnedTier < 3) learnedTier = 3;
          else if (distant && farDetails.length && learnedTier < 4) learnedTier = 4;
          else learnedTier = 5;
        }
      }
    }
    prevTickRendered = true;
    if (now - lastStats > 1000) {
      fps = fpsN / Math.max(1e-3, fpsAcc); fpsAcc = 0; fpsN = 0; lastStats = now;
      const info = renderer.info;
      ui.setStats(`${fps.toFixed(fps < 10 ? 1 : 0)} fps · ${lastFrameMs.toFixed(0)} ms CPU · quality ${quality}${idleMode ? ' · idle rendering' : ''}
${post.stats.calls} draw calls (incl. shadow pass)
${(post.stats.triangles / 1e6).toFixed(2)} M triangles / frame
${info.memory.geometries} geometries · ${info.memory.textures} textures
${occluders.length} occluders · ${animated.length} animated`);
    }
  };
  resumeLoop = loop;
  app.freeze = (on = true) => {
    frozen = !!on;
    renderer.setAnimationLoop(frozen || lost ? null : loop);
    if (!on) demandRender();
    return frozen;
  };
  if (lost) await restored;
  loop();
  ui.setLoading(100, 'Ready');
  ui.hideLoader(); ui.showGestureHint();
  mark('first-paint'); window.__firstPaint = true;
  window.__bootMs.firstPaint = performance.now();
  renderer.setAnimationLoop(loop);

  async function finish(key) {
    await breathe();
    const result = R[key];
    if (!result?.finish) return;
    watch(result.group);
    try { await result.finish(); await publish(); }
    catch (e) {
      reportOnce(key + '.finish', e);
      partMissing([...EARLY, STRUCTURES].find(b => b.key === key).label);
    } finally {
      result.group.traverse(o => o.removeEventListener('childadded', onChild));
      ctx.invalidate();
    }
    mark('finished:' + key);
  }
  if (params.get('holdfinish') === '1') modelDone();
  else {
    await nextFrame();
    load(STRUCTURES).catch(() => {});
    // the drawn detail of roofs, walls and paving, left out of a phone's first picture
    try {
      await standIns.restore(compile, async () => {
        post.drawPixel();
        ctx.invalidate();
        await yieldToInput();
      });
    } catch (e) { reportOnce('materials', e); }
    mark('materials');
    try { if (await post.loadEffects()) ctx.invalidate(); } catch (e) { reportOnce('effects', e); }
    try { await addOverlays(); } catch (e) { reportOnce('overlays', e); }
    // the parts that change the picture most come first
    await breathe();
    await build(STRUCTURES);
    await finish('environment');
    await finish('structures');
    await finish('buildings');
    await finish('solar');
    modelDone();
    refreshLayers();
    applyHiddenLayers();
    setColorMode(colorMode);
    await breathe();
    mark('environment-lighting:start');
    try { await lighting.prepare(breathe); }
    catch (e) {
      if (lost) await restored;
      lighting.update(performance.now(), true);
    }
    envReady = true;
    mark('environment-lighting:end');
    await breathe();
    mark('skyocc:start');
    try { skyOcc.patchScene(); skyOcc.update(); } catch (e) { reportOnce('skyocc', e); }
    mark('skyocc');
    await breathe();
    await prepareColorMipmaps(scene, breathe);
    declutterReady = !!labels; labels?.declutter();
    ui.shade.setAvailable(true);
    await satellite;
    try {
      post.prepareMotion(ctx.isPhone);
      await post.prepareFarMaterials(rig.camera, yieldToInput);
      collectFarDetails();
      motionPrepared = true;
    } catch (err) { console.warn('[app] motion framebuffer unavailable', err); }
    completing = true;
    ctx.invalidate();
    await waitFrames(1);
    completing = false;
    let readMotionTier;
    if (motionPrepared) try {
      cacheGround();
      await sampleDistantLighting();
      readMotionTier = await post.warmMotion(rig.camera, R.environment?.ground, farDetails, yieldToInput);
    } catch (err) {
      motionPrepared = false;
      console.warn('[app] motion warm-up unavailable', err);
    }
    post.trackSubmission();
    // The first orbit must not inherit driver work from the last lighting/geometry uploads.
    const finalDraw = post.fences.at(-1);
    while (!lost && post.gpuFramesPending() && post.fences.includes(finalDraw)) await nextFrame();
    if (lost) await restored;
    if (readMotionTier && !lost) learnedTier = readMotionTier();
    if (!ptr.down && performance.now() - lastDrag > 105) renderUntil = performance.now();
  }
  // the composers of buildings, yard and ground note a part of theirs that failed and carry on
  if (window.__errors.some((e) => /^(buildings|structures|environment)\/|dynamically imported module|Failed to fetch|Importing a module script failed/i.test(e))) offerReload();
  sceneComplete();
  window.__bootMs.ready = performance.now();
  mark('ready'); window.__ready = true;
  console.log('[app] ready', app.stats());
}

// ---------------------------------------------------------------- helpers
/** Site photographs and elevation drawings are shown without name labels. */
function unlabelled(view) { return ['photo', 'elev'].includes(VIEWS[view]?.group); }
function demandRender(ms = 1000) { renderUntil = Math.max(renderUntil, performance.now() + ms); }
/** A phone: finger input and a small screen (tablets and touch laptops are not phones). */
function isPhoneScreen() { return matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600; }
function rendererName(renderer) {
  try {
    const gl = renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  } catch (e) { return ''; }
}
const _reported = new Set();
function reportOnce(tag, e) {
  if (_reported.has(tag)) return; _reported.add(tag);
  console.warn(`[app] ${tag}:`, e);
  window.__errors.push(`${tag}: ${e && (e.stack || e)}`);
}
function nextFrame() { return new Promise((r) => requestAnimationFrame(() => r())); }
function mark(name) { try { performance.mark(name); } catch (e) { /* ignore */ } }

function parseTime(text) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:T(\d{1,2}):(\d{2}))?/.exec(text || '');
  return m && { y: +m[1], m: +m[2], d: +m[3], min: m[4] !== undefined ? +m[4] * 60 + +m[5] : 600 };
}
/** Without ?t= the model opens on a clear June morning, when the sun lights the front and the east side together. */
function initialTime() {
  return parseTime(params.get('t')) || { y: localParts(new Date(), SITE.utcOffsetHours).year, m: 6, d: 21, min: 540 };
}

/** Simple ground used only when the environment module is missing. */
function makeFallbackGround() {
  const g = new THREE.Group(); g.name = 'fallback-ground';
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#8f7f62'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 110 + Math.random() * 60;
    x.fillStyle = `rgba(${v + 20},${v + 5},${v - 25},0.25)`;
    x.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random() * 3, 1 + Math.random() * 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(160, 160);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(SITE.center.x, -0.02, -SITE.center.y); ground.receiveShadow = true;
  g.add(ground);
  const shape = new THREE.Shape(site.COMPOUND.polygon.map(([px, py]) => new THREE.Vector2(px, py)));
  const yard = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: 0xb0aca2, roughness: 0.95 }));
  yard.rotation.x = -Math.PI / 2; yard.position.y = 0.0; yard.receiveShadow = true;
  g.add(yard);
  return g;
}
