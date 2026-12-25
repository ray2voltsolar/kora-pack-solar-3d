import { buildTimeline, createPlayer } from './tour.js';
import { createCoverFrame, createTourPanel } from './captions.js';

const rad = Math.PI / 180;
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const loadError = 'The free walk could not be loaded. Please check the connection and try again.';

let sheet;
function acquireSheet() {
  if (!sheet) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = new URL('./walk.css', import.meta.url).href;
    let finish;
    const ready = new Promise(resolve => {
      const timer = setTimeout(() => finish(), 4000);
      finish = () => {
        clearTimeout(timer);
        link.onload = link.onerror = null;
        resolve();
      };
      link.onload = link.onerror = finish;
    });
    sheet = { link, ready, finish, users: 0 };
    document.head.append(link);
  }
  sheet.users++;
  return sheet.ready;
}
function releaseSheet() {
  if (--sheet.users === 0) {
    sheet.finish();
    sheet.link.remove();
    sheet = null;
  }
}

export function createWalkthrough(ctx, { camera = null, rig, dom, stops, areas, colliders, onEnter, onExit }) {
  camera ??= rig?.persp;
  const cssReady = acquireSheet();
  const controls = rig?.controls;
  let mode = null, saved, frame, panel, timeline, player, free;
  let serial = 0, disposed = false, dirty = false, disposal;
  let walkAreas, requested = null, covered = false, scrubbing = false, drag = null;
  let lastIndex, lastState, lastTime, lastPaint = -Infinity;
  // The production hall (areas.hall: load(), ready()) is fetched when a stop that needs it comes near.
  const hall = areas?.hall?.load ? areas.hall : null, opening = 'Opening the production hall…';
  let fetching = false, waiting = false, failed = false;
  const listeners = new AbortController();

  function nextRequest() {
    requested = null;
    covered = false;
    player?.hold(scrubbing || waiting);
    return ++serial;
  }
  async function change(id, fn, hold = true) {
    frame ??= createCoverFrame();
    if (hold) {
      covered = true;
      player?.hold(true);
    }
    try {
      await (panel || frame).cover(() => {
        if (id === serial) fn();
      }, { cut: reducedMotion() });
    } finally {
      if (id === serial) {
        requested = null;
        covered = false;
        player?.hold(scrubbing || waiting);
      }
    }
  }
  function take(nextMode) {
    const entering = !mode;
    if (entering) {
      saved = {
        focus: document.activeElement, mode: rig?.mode, preset: rig?.currentView,
        enabled: controls?.enabled, rotate: controls?.autoRotate,
        w: innerWidth, h: innerHeight, view: rig?.anim?.to ?? rig?.getState?.(),
        near: rig?.ortho?.near, far: rig?.ortho?.far, fov: camera.fov,
        position: camera.position.clone?.(), rotation: camera.rotation.clone?.(),
        aspect: camera.aspect, offset: camera.view && { ...camera.view },
      };
      rig?.cancelAnim?.();
      if (controls) {
        controls._sphericalDelta?.set(0, 0, 0);
        controls._panOffset?.set(0, 0, 0);
        controls.autoRotate = controls.enabled = false;
      }
      if (rig) rig.currentView = null;
      if (rig?.mode === 'ortho') rig.setMode?.('persp');
      document.body.classList.add('walk-on');
    }
    mode = nextMode;
    dirty = true;
    if (entering) onEnter?.(mode);
  }
  function restore() {
    if (!mode) return;
    if (mode === 'free') free.stop();
    player?.pause();
    closePanel();
    document.body.classList.remove('walk-on');
    if (saved.mode && saved.mode !== rig?.mode) rig?.setMode?.(saved.mode);
    if (saved.mode === 'ortho' && rig?.ortho) {
      rig.ortho.near = saved.near;
      rig.ortho.far = saved.far;
    }
    camera.fov = saved.fov;
    if (saved.preset && (saved.w !== innerWidth || saved.h !== innerHeight) && rig?.flyTo) {
      rig.flyTo(saved.preset, { instant: true });
    } else if (saved.view && rig?.applyState) {
      rig.applyState(saved.view);
    } else {
      if (saved.position) camera.position.copy(saved.position);
      if (saved.rotation) camera.rotation.copy(saved.rotation);
    }
    if (rig?.updateProjection) rig.updateProjection();
    else {
      const v = saved.offset;
      if (v?.enabled) camera.setViewOffset(v.fullWidth, v.fullHeight, v.offsetX, v.offsetY, v.width, v.height);
      else camera.clearViewOffset?.();
      camera.aspect = saved.aspect;
      camera.updateProjectionMatrix?.();
    }
    if (controls) {
      controls.enabled = saved.enabled;
      controls.autoRotate = saved.rotate;
    }
    if (rig) rig.currentView = saved.preset;
    mode = null;
    dirty = false;
    if (saved.focus?.isConnected) saved.focus.focus?.({ preventScroll: true });
    saved = null;
    onExit?.();
    ctx.invalidate?.();
  }
  async function exit() {
    const id = nextRequest();
    if (mode) await change(id, restore);
  }
  function fetchHall() {
    if (!hall || fetching || failed || hall.ready()) return null;
    fetching = true;
    return hall.load().then(() => { dirty = true; }, () => { failed = true; }).finally(() => { fetching = false; });
  }
  // Loads the hall when it is close ahead; the tour stands still with a message while a stop cannot be shown yet.
  function prepare() {
    if (!hall) return;
    const i = player.index;
    if (stops[i]?.need || stops[i + 1]?.need || stops[i + 2]?.need) fetchHall();
    const wait = !!stops[i]?.need && !hall.ready() && !failed;
    if (wait !== waiting) {
      waiting = wait;
      player.hold(wait || scrubbing || covered);
      panel.setStatus(wait ? opening : '');
    }
    if (failed && stops[i]?.need) {
      const next = timeline.stops[stops.findIndex((s, k) => k > i && !s.need)];
      if (next) player.seek(next.start);
      panel.setStatus('The production hall could not be loaded. The tour goes on outside.');
    }
  }
  async function jump(i, beginning = false) {
    const id = nextRequest();
    requested = i;
    if (stops[i]?.need && hall && !hall.ready() && !failed) {
      panel.setStatus(opening);
      await (fetchHall() ?? hall.load().catch(() => {}));
      if (id !== serial) return;
      panel.setStatus('');
    }
    return change(id, () => {
      const stop = timeline.stops[i];
      player.seek(beginning ? stop.start : player.state === 'playing' ? stop.jump : stop.still);
    });
  }
  function step(direction) {
    const i = requested ?? player.index;
    if (direction > 0 && i === timeline.stops.length - 1) return;
    return jump(Math.max(0, i + direction), direction < 0 && i === 0);
  }
  function openPanel() {
    window.addEventListener('keydown', key, true);
    panel.show();
  }
  function closePanel() {
    window.removeEventListener('keydown', key, true);
    panel?.hide();
    drag = null;
    panel?.surface.classList.remove('wk-dragging');
  }
  // Also when stepping or the slider has led to the last moment: Play then has nothing left to show.
  const finished = () => player.state !== 'playing' && player.t > timeline.duration - .3;
  function toggle() {
    if (finished()) return change(nextRequest(), () => player.restart());
    if (player.state === 'playing') player.pause();
    else player.play();
  }
  function key(e) {
    if (disposed || mode !== 'tour' || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (e.target?.type === 'range' && /^(Arrow|Home$|End$|Page)/.test(k)) return;
    const button = e.target?.closest?.('button');
    // Space and Enter press the focused button natively; only the app's own shortcuts are kept out.
    if (k === ' ' && button) { e.stopImmediatePropagation(); return; }
    if (k === ' ' || k.toLowerCase() === 'k') { if (!e.repeat) toggle(); }
    else if (e.shiftKey && (k === 'ArrowUp' || k === 'ArrowDown')) {
      player.pause();
      player.look(0, (k === 'ArrowUp' ? 12 : -12) * rad);
    } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
      const direction = k === 'ArrowLeft' ? -1 : 1;
      if (e.shiftKey) { player.pause(); player.look(-direction * 12 * rad, 0); }
      else step(direction);
    } else if (k === 'Escape') void exit();
    else {
      if (k.length === 1) e.stopImmediatePropagation();
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
  }
  function bindInput() {
    const surface = panel.surface;
    const options = { signal: listeners.signal };
    surface.addEventListener('pointerdown', e => {
      if (mode !== 'tour' || drag || e.button !== 0 || e.isPrimary === false) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moving: false };
      surface.setPointerCapture(e.pointerId);
    }, options);
    surface.addEventListener('pointermove', e => {
      if (mode !== 'tour' || e.pointerId !== drag?.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moving && Math.hypot(dx, dy) <= 6) return;
      drag.moving = true;
      surface.classList.add('wk-dragging');
      if (player.state === 'playing') player.pause();
      const perPixel = camera.fov * rad / innerHeight;
      player.look(dx * perPixel, dy * perPixel);
      drag.x = e.clientX;
      drag.y = e.clientY;
    }, options);
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      surface.addEventListener(name, e => {
        if (drag?.id !== e.pointerId) return;
        drag = null;
        surface.classList.remove('wk-dragging');
      }, options);
    }
    const block = e => { if (e.cancelable) e.preventDefault(); };
    for (const name of ['contextmenu', 'dblclick', 'touchmove']) {
      surface.addEventListener(name, block, { ...options, passive: false });
    }
    // The card as well: a pinch on it must not zoom the page.
    for (const name of ['wheel', 'gesturestart']) {
      panel.element.addEventListener(name, block, { ...options, passive: false });
    }
  }
  function initTour() {
    if (panel) return;
    timeline = buildTimeline({ THREE: ctx.THREE, stops });
    player = createPlayer({ timeline, reducedMotion });
    frame ??= createCoverFrame();
    panel = createTourPanel({ frame, stops: timeline.stops, duration: timeline.duration, on: {
      toggle, previous: () => step(-1), next: () => step(1), exit,
      scrubStart() { scrubbing = true; nextRequest(); },
      seek(t) { player.seek(t); },
      scrubEnd() { scrubbing = false; player.hold(covered || waiting); },
      freeWalk: areas ? () => startWalk() : null,
    } });
    bindInput();
  }
  async function startTour({ at, paused } = {}) {
    if (disposed) return;
    const id = nextRequest();
    await cssReady;
    if (id !== serial) return;
    const fresh = !panel;
    initTour();
    const index = typeof at === 'string' ? timeline.stops.findIndex(s => s.id === at) : at;
    const target = timeline.stops[index];
    if (at != null && !target) throw new RangeError('Unknown tour stop ' + at);
    failed = false;
    if (stops[index]?.need && hall && !hall.ready()) {
      await hall.load().catch(() => {});
      if (id !== serial) return;
    }
    if (mode === 'tour' && !target && player.state !== 'ended' && (paused || !finished())) {
      if (paused) player.pause(); else player.play();
      return;
    }
    await change(id, () => {
      const previous = mode;
      if (previous === 'free') free.stop();
      take('tour');
      if (id !== serial) return;
      if (fresh || !previous || (!target && (player.state === 'ended' || (!paused && finished())))) player.restart();
      if (paused === true) player.pause();
      else if (!previous || !target || paused === false) player.play();
      if (target) player.seek(player.state === 'playing' ? target.jump : target.still);
      panel.setStatus('');
      openPanel();
      lastIndex = lastState = lastTime = undefined;
      waiting = false;
      update(0);
      dirty = true;
      panel.focus();
    });
  }
  // Without a level the visitor goes on where the tour stands, on the roof or on the ground.
  async function startWalk(level) {
    if (disposed) return;
    const id = nextRequest();
    await cssReady;
    if (id !== serial) return;
    if (mode === 'free') { free.setLevel(level ?? 'ground'); return; }
    if (!free) {
      try {
        const mod = await import('./freewalk.js');
        if (id !== serial) return;
        walkAreas = { ...areas };
        const solids = typeof colliders === 'function' ? await colliders() : colliders;
        if (id !== serial || free) return;
        free = mod.createFreeWalk({ THREE: ctx.THREE, camera, dom, areas: walkAreas, colliders: solids,
          // The promise tells the free walk to keep its picture until the cover is closed.
          invalidate() { dirty = true; }, onExit: () => exit(), onBack: () => startTour({ paused: true }) });
      } catch (error) {
        if (id !== serial) return;
        if (mode !== 'tour') throw error;
        panel.setStatus(loadError);
        return;
      }
    }
    try { await free.prepare(level ?? (mode === 'tour' ? free.levelAt(camera.position) : 'ground')); }
    catch { level = 'ground'; }
    if (id !== serial) return;
    await change(id, () => {
      const fromTour = mode === 'tour';
      if (fromTour) {
        player.pause();
        closePanel();
      }
      take('free');
      if (id !== serial) return;
      // A guided-to-free handoff starts at the current eye position. Direct
      // entries and later level switches use the site's configured spawn points.
      walkAreas.start = fromTour ? undefined : areas?.start;
      free.setFromTour(fromTour);
      try { free.start(level ?? (fromTour ? free.levelAt(camera.position) : 'ground')); }
      catch (error) {
        if (!fromTour) { restore(); throw error; }
        free.stop();
        take('tour');
        openPanel();
        panel.setStatus(loadError);
        panel.focus();
      } finally { walkAreas.start = areas?.start; }
    });
  }
  function projection() {
    const w = innerWidth, h = innerHeight, aspect = w / h;
    const lift = mode === 'tour' ? panel.lift : 0;
    let changed = camera.aspect !== aspect;
    if (changed) camera.aspect = aspect;
    if (mode === 'tour') {
      const fov = Math.max(52, Math.min(78, 2 * Math.atan(Math.tan(22 * rad) / aspect) / rad));
      if (camera.fov !== fov) { camera.fov = fov; changed = true; }
    }
    const v = camera.view;
    if (lift && (!v?.enabled || v.fullWidth !== w || v.fullHeight !== h ||
      v.offsetX !== 0 || v.offsetY !== lift || v.width !== w || v.height !== h)) {
      camera.setViewOffset(w, h, 0, lift, w, h);
      return true;
    }
    if (!lift && v?.enabled) { camera.clearViewOffset(); return true; }
    if (changed) camera.updateProjectionMatrix?.();
    return changed;
  }
  function update(dt) {
    if (!mode) return false;
    let changed = projection();
    if (mode === 'free') {
      changed = free.update(dt) || changed;
    } else {
      prepare();
      changed = player.update(Math.min(dt, .1)) || changed;
      const { x, y, z, pitch, yaw } = player.pose;
      camera.position.set(x, y, z);
      camera.rotation.set(pitch, yaw, 0, 'YXZ');
      const now = performance.now();
      const stopChanged = lastIndex !== player.index;
      if (lastTime !== player.t && (stopChanged || player.state !== 'playing' || covered || scrubbing || now - lastPaint >= 100)) {
        panel.setTime(lastTime = player.t);
        lastPaint = now;
      }
      if (stopChanged) panel.setStop(lastIndex = player.index);
      if (lastState !== player.state) panel.setState(lastState = player.state);
    }
    // The app takes its scale and its resolution control from the distance to this point.
    const { x: up, y: turn } = camera.rotation, { x, y, z } = camera.position, reach = 12 * Math.cos(up);
    controls?.target?.set(x - reach * Math.sin(turn), y + 12 * Math.sin(up), z - reach * Math.cos(turn));
    changed = changed || dirty;
    dirty = false;
    return changed;
  }
  function dispose() {
    if (!disposed) {
      disposed = true;
      if (frame) frame.element.inert = true;
      disposal = exit().then(() => {
        listeners.abort();
        free?.dispose();
        if (panel) panel.dispose(); else frame?.dispose();
        releaseSheet();
      });
    }
    return disposal;
  }
  return {
    startTour, startWalk, exit, update, dispose,
    get active() { return mode !== null; },
    state() {
      return { mode, level: mode === 'free' ? free.level : null, waiting, playing: mode === 'tour' && player.state === 'playing',
        ended: player?.state === 'ended', time: player?.t ?? 0, duration: timeline?.duration ?? 0,
        stop: player?.index ?? -1, stopId: timeline?.stops[player.index]?.id ?? null };
    },
  };
}
