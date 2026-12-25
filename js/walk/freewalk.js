import { createWalkSpace } from './collide.js';
import { createStick } from './stick.js';

const DEG = Math.PI / 180;
const clamp = (value, lo, hi) => Math.min(hi, Math.max(lo, value));
const levels = ['ground', 'hall', 'roof'];
const names = { ground: 'Ground', hall: 'Hall', roof: 'Roof' };
const controls = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp',
  'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Escape']);
const instructions = [
  'Use the W, A, S and D keys or the arrow keys to walk. Hold Shift to walk faster. Drag to look around.',
  'Use the control at the lower left to walk. Push it further to walk faster. Drag anywhere else to look around.',
];
const css = `
.fw { position:fixed; inset:0; z-index:40; isolation:isolate; overflow:hidden; touch-action:none; overscroll-behavior:none; user-select:none; -webkit-user-select:none; -webkit-touch-callout:none; color:var(--text,#eef2f6); font:500 15px/1.45 var(--font,system-ui,sans-serif); --fw-ring:124px; --fw-pad:rgba(19,26,33,.94); --fw-edge:var(--line-strong,rgba(255,255,255,.18)); }
.fw *, .fw {box-sizing:border-box}
.fw[hidden], .fw [hidden] {display:none!important}
.fw-look,.fw-cover {position:absolute;inset:0}
.fw-look {cursor:grab;touch-action:none}
.fw-look.fw-grabbing {cursor:grabbing}
.fw-cover {background:#10171d;opacity:0;pointer-events:none;transition:opacity 200ms ease-out}
.fw-cover.fw-dark {opacity:1;transition-duration:150ms}
.fw.fw-cut .fw-cover,.fw.fw-cut .fw-hint {transition:none}
.fw-bar {position:absolute;top:calc(env(safe-area-inset-top,0px) + 12px);left:calc(env(safe-area-inset-left,0px) + 12px);right:calc(env(safe-area-inset-right,0px) + 12px);display:flex;align-items:start;justify-content:space-between;pointer-events:none}
.fw-levels,.fw-exit,.fw-back,.fw-hint {border:1px solid var(--fw-edge);border-radius:11px;background:var(--fw-pad);box-shadow:0 3px 14px #0003}
.fw-levels {display:flex;padding:3px;pointer-events:auto}
.fw button {min-width:44px;min-height:44px;color:inherit;font:600 15px/1 var(--font,system-ui,sans-serif);cursor:pointer;touch-action:manipulation}
.fw-levels button {padding:0 16px;border:0;border-radius:8px;background:transparent}
.fw-levels [aria-pressed=true] {color:var(--accent-ink,#1b1305);background:var(--accent,#ffb92e)}
.fw-exit {margin-left:auto;align-self:stretch;display:flex;align-items:center;gap:8px;padding:0 15px;pointer-events:auto}
.fw-exit::before {content:'×';font:22px/1 system-ui}
.fw-back {margin-left:auto;align-self:stretch;display:flex;align-items:center;padding:0 14px;pointer-events:auto;white-space:nowrap}
.fw-back:not([hidden]) + .fw-exit {margin-left:8px}
.fw-short {display:none}
@media(max-width:479px){.fw-long {display:none}.fw-short {display:inline}.fw-short::before {content:'‹ '}.fw-back {padding:0 11px}.fw-levels button {padding:0 11px}.fw-exit {padding:0 11px}}
@media(max-width:359px){.fw-levels button {padding:0 6px}.fw-exit::before {display:none}}
.fw :focus-visible {outline:3px solid var(--blue,#4db2ff);outline-offset:2px}
.fw-look:focus-visible {outline:none}
.fw.fw-tabbed .fw-look:focus-visible {outline:3px solid var(--blue,#4db2ff);outline-offset:-3px}
.fw-stick {position:absolute;bottom:calc(env(safe-area-inset-bottom,0px) + 8px);left:env(safe-area-inset-left,0px);width:calc(var(--fw-ring) + 48px);height:calc(var(--fw-ring) + 48px);touch-action:none;cursor:grab}
.fw-ring,.fw-knob {position:absolute;display:grid;place-items:center;border-radius:50%;pointer-events:none}
.fw-ring {inset:24px;background:rgba(19,26,33,.45);border:2px solid #ffffff9e;box-shadow:0 2px 9px #0003}
.fw-ring.fw-fast {border-color:var(--accent,#ffb92e)}
.fw-knob {width:52px;height:52px;background:var(--fw-pad);border:1px solid #ffffffbf;box-shadow:0 2px 5px #0004}
.fw-hint {position:absolute;bottom:calc(env(safe-area-inset-bottom,0px) + 18px);left:50%;transform:translateX(-50%);width:max-content;max-width:min(440px,calc(100% - 32px));padding:10px 16px;text-align:center;font-size:14px;pointer-events:none;transition:opacity .32s}
.fw-hint.fw-faded {opacity:0}
.fw-live {position:absolute;width:1px;height:1px;clip-path:inset(50%);overflow:hidden}
@media(max-width:860px){.fw-stick:not([hidden]) ~ .fw-hint {bottom:calc(env(safe-area-inset-bottom,0px) + var(--fw-ring) + 50px)}}
@media(max-height:419px){.fw {--fw-ring:104px}.fw-stick:not([hidden]) ~ .fw-hint {left:calc(env(safe-area-inset-left,0px) + 156px);right:calc(env(safe-area-inset-right,0px) + 12px);bottom:calc(env(safe-area-inset-bottom,0px) + 18px);width:auto;max-width:440px;transform:none}}
`;

function make(parent, tag, cls, attrs = {}, text = '') {
  const el = document.createElement(tag);
  el.className = cls;
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  el.textContent = text;
  parent.append(el);
  return el;
}
function approach(from, to, alpha, tolerance) {
  const next = from + (to - from) * alpha;
  return Math.abs(next - to) < tolerance ? to : next;
}

export function createFreeWalk({ THREE, camera, dom, areas, colliders = [], invalidate, onExit, onBack, reducedMotion }) {
  const ground = createWalkSpace({ polygons: areas.ground, heightAt: areas.groundHeightAt, colliders, level:'ground' });
  const roof = createWalkSpace({ polygons: areas.roof?.polygons ?? areas.roof?.polygon, heightAt: areas.roof?.heightAt, colliders, level:'roof' });
  // The hall's solids are known only once its model is loaded (areas.hall.load), so its space is made then.
  const spaces = { ground, hall: null, roof };
  // A polygon can exist and still be completely occupied by solids.
  const available = {};
  available.hall = !!areas.hall?.load;
  for (const name of ['ground', 'roof']) {
    const space = spaces[name];
    const seed = areas.start?.[name]?.at ?? space.centre;
    available[name] = !space.empty && !!space.nearestFree(seed[0],seed[1]);
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = matchMedia('(any-pointer: coarse)');
  const primary = matchMedia('(pointer: coarse)');
  const cut = () => typeof reducedMotion === 'function' ? reducedMotion() : (reducedMotion ?? reduced.matches);
  const keys = new Set(), pose = {}, buttons = {}, destination = {};
  const heading = new THREE.Vector3();
  const lifetime = new AbortController();
  let active = false, disposed = false, level, requested, previousFocus, saved;
  let root, style, surface, cover, hint, live, stick, observer, session, back, fromTour = false;
  let yaw, pitch, targetYaw, targetPitch, targetHeight, vx = 0, vz = 0, resting = true;
  let pointer = null, px, py, touched = false, changing = false, leaving = false, switchTimer, hintTimer, hintDeadline;
  const wake = () => { if (active) invalidate(); };
  function fadeHintAfter(ms) {
    const deadline = performance.now() + ms;
    if (deadline >= hintDeadline) return;
    hintDeadline = deadline;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hint.classList.add('fw-faded'), ms);
  }
  function showStick() {
    const visible = coarse.matches || touched;
    stick.setVisible(visible);
    hint.textContent = instructions[Number(touched || primary.matches)];
  }
  function releaseLook() {
    const id = pointer;
    pointer = null;
    if (id !== null && surface.hasPointerCapture(id)) surface.releasePointerCapture(id);
    surface.classList.remove('fw-grabbing');
  }
  function clearInput() {
    keys.clear(); stick.reset(); releaseLook();
    targetYaw = yaw; targetPitch = pitch;
    vx = vz = 0; resting = true;
  }
  // A host with a fade returns a promise and calls stop() behind its cover. The picture stays as it is until then.
  function exit() {
    if (leaving) return;
    leaving = true;
    if (active) clearInput();
    const done = onExit();
    const finish = () => { if (leaving) stop(); };
    if (done?.then) done.then(finish, finish);
    else finish();
  }
  function build() {
    const opts = { signal:lifetime.signal };
    style = make(document.head, 'style', '', { id:'fw-style' }, css);
    root = make(document.body, 'div', 'fw', { role:'region', 'aria-label':'Free walk' });
    surface = make(root, 'div', 'fw-look', { tabindex:'0', role:'application', 'aria-label':'Free walk view', 'aria-describedby':'fw-hint' });
    cover = make(root, 'div', 'fw-cover');
    const bar = make(root, 'div', 'fw-bar');
    const group = make(bar, 'div', 'fw-levels', { role:'group', 'aria-label':'Walking level' });
    group.hidden = !available.ground || !available.roof;
    for (const name of levels) {
      buttons[name] = make(group, 'button', '', { type:'button' }, names[name]);
      buttons[name].hidden = !available[name];
      buttons[name].addEventListener('click', () => { if (!leaving) setLevel(name); }, opts);
    }
    // Shown only when the free walk was opened from the guided tour: one tap goes back to the stop that was left.
    back = make(bar, 'button', 'fw-back', { type:'button', 'aria-label':'Back to the tour' });
    make(back, 'span', 'fw-long', {}, 'Back to the tour');
    make(back, 'span', 'fw-short', {}, 'Tour');                      // a phone has no room for more beside the three levels
    back.hidden = !fromTour;
    back.addEventListener('click', () => { if (!leaving && onBack) { clearInput(); onBack(); } }, opts);
    make(bar, 'button', 'fw-exit', { type:'button', 'aria-label':'Exit free walk' }, 'Exit').addEventListener('click', exit, opts);
    stick = createStick({ root, label:'Walking control', onChange() {
      if (active && !changing && (stick.x || stick.y)) fadeHintAfter(1500);
      wake();
    } });
    hint = make(root, 'div', 'fw-hint', { id:'fw-hint' });
    live = make(root, 'div', 'fw-live', { 'aria-live':'polite' });
    root.addEventListener('pointerdown', e => {
      root.classList.remove('fw-tabbed');
      if (e.pointerType === 'touch' && !touched) { touched = true; showStick(); }
      if (changing && stick.element.contains(e.target)) e.stopPropagation();
    }, { ...opts, capture:true });
    surface.addEventListener('pointerdown', e => {
      if (changing || leaving || pointer !== null || e.button !== 0) return;
      pointer = e.pointerId; px = e.clientX; py = e.clientY;
      surface.setPointerCapture(pointer);
      surface.classList.add('fw-grabbing');
      surface.focus({ preventScroll:true });
    }, opts);
    surface.addEventListener('pointermove', e => {
      if (e.pointerId !== pointer) return;
      const gain = clamp(2.2 / surface.clientWidth, .0026, .0055);
      if (!changing) {
        targetYaw += (e.clientX - px) * gain;
        targetPitch = clamp(targetPitch + (e.clientY - py) * gain, -80 * DEG, 80 * DEG);
        fadeHintAfter(1500); wake();
      }
      px = e.clientX; py = e.clientY;
    }, opts);
    for (const type of ['lostpointercapture','pointerup','pointercancel']) {
      surface.addEventListener(type, e => { if (e.pointerId === pointer) releaseLook(); }, opts);
    }
    for (const el of [stick.element, surface]) {
      for (const type of ['touchstart','touchmove']) el.addEventListener(type, prevent, { ...opts, passive:false });
    }
    for (const type of ['wheel','dblclick','contextmenu']) root.addEventListener(type, prevent, { ...opts, passive:false });
    observer = new ResizeObserver(resize);
  }
  function prevent(e) { if (e.cancelable) e.preventDefault(); }
  function resize() {
    if (!active) return;
    const width = root.clientWidth || dom.clientWidth, height = root.clientHeight || dom.clientHeight;
    // Portrait: 48 degrees across, up to 78 high. Landscape: 62 high, at most 90 across, or the edges look stretched.
    const across = degrees => 2 * Math.atan(Math.tan(degrees / 2 * DEG) * height / width) / DEG;
    camera.fov = height > width ? clamp(across(48), 62, 78) : clamp(across(90), 45, 62);
    camera.updateProjectionMatrix(); wake();
  }
  function key(e) {
    const down = e.type === 'keydown';
    if (down && e.key === 'Meta') clearInput();
    const combination = e.ctrlKey || e.altKey || e.metaKey;
    // A walking key let go during a key combination is still let go.
    if (combination && down) return;
    if (!combination) root.classList.toggle('fw-tabbed', e.key === 'Tab' || root.classList.contains('fw-tabbed'));
    if (!controls.has(e.code)) {
      if (e.key?.length === 1 && !combination) e.stopImmediatePropagation();
      return;
    }
    e.stopImmediatePropagation(); e.preventDefault();
    if (e.code === 'Escape') { if (down) exit(); return; }
    if (down === keys.has(e.code) || (down && (changing || leaving))) return;
    if (down) {
      keys.add(e.code);
      if (!e.code.startsWith('Shift')) fadeHintAfter(1500);
    } else keys.delete(e.code);
    wake();
  }
  function select(name) {
    requested = name;
    for (const n of levels) buttons[n].setAttribute('aria-pressed', String(n === name));
  }
  function place(name) {
    const space = spaces[name], p = camera.position;
    const remembered = pose[name], spawn = areas.start?.[name];
    const at = remembered ?? space.nearestFree(spawn?.at?.[0] ?? p.x, spawn?.at?.[1] ?? p.z);
    if (!at) return false;
    if (level) pose[level] = { x:p.x, z:p.z, yaw, pitch };
    camera.getWorldDirection(heading);
    const centre = name === 'ground' && available.roof ? roof.centre : name === 'hall' && spawn?.look ? spawn.look : space.centre;
    const look = spawn?.look;
    // Coming from about this height and place, keep the direction. Otherwise face the building.
    const rise = p.y - space.floorAt(at.x,at.z);
    yaw = remembered?.yaw ?? (!look && rise > 0 && rise < 6 && (space.contains(p.x,p.z) || Math.hypot(at.x-p.x,at.z-p.z) < 3)
      ? Math.atan2(-heading.x, -heading.z)
      : Math.atan2(at.x - (look ?? centre)[0], at.z - (look ?? centre)[1]));
    pitch = remembered?.pitch ?? (name === 'roof' ? -8 * DEG : 0);
    targetYaw = yaw; targetPitch = pitch; vx = vz = 0; resting = true;
    p.set(at.x, space.floorAt(at.x,at.z) + 1.65, at.z);
    targetHeight = p.y;
    camera.rotation.set(pitch,yaw,0,'YXZ');
    level = name;
    live.textContent = name === 'hall' ? 'You are walking in the production hall.' : `You are walking on the ${name}.`;
    wake();
    return true;
  }
  function swap() {
    if (requested !== level && !place(requested)) select(level);
    cover.classList.remove('fw-dark');
    if (cut()) changing = false;
    else switchTimer = setTimeout(() => { changing = false; }, 200);
  }
  const unprepared = (name) => name === 'hall' && !(spaces.hall && areas.hall.ready());
  async function prepare(name) {
    if (!available[name] || !unprepared(name)) return;
    const solids = await areas.hall.load();
    spaces.hall ??= createWalkSpace({ polygons: areas.hall.polygons, colliders: solids, level: 'ground' });
  }
  // The level a visitor at eye position p stands on.
  function levelAt(p) {
    if (available.hall && areas.hall.contains(p)) return 'hall';
    const at = available.roof && roof.nearestFree(p.x,p.z);
    return at && Math.hypot(at.x-p.x,at.z-p.z) < 3 && Math.abs(p.y-at.y-1.65) < 2.5 ? 'roof' : 'ground';
  }
  function setLevel(name) {
    leaving = false;
    if (!active || !available[name] || requested === name) return;
    clearTimeout(switchTimer);
    select(name); changing = true;
    if (unprepared(name)) {
      clearTimeout(hintTimer); hintDeadline = Infinity;
      hint.textContent = 'Opening the production hall…';
      hint.classList.remove('fw-faded');
      const current = () => active && !leaving && requested === name;
      prepare(name).then(() => {
        if (!current()) return;
        showStick(); hint.classList.add('fw-faded'); switchNow();
      }, () => {
        if (!current()) return;
        hint.textContent = 'The production hall could not be loaded.';
        select(level); changing = false; fadeHintAfter(5000);
      });
      return;
    }
    switchNow();
  }
  function switchNow() {
    if (cut()) swap();
    else {
      cover.classList.add('fw-dark');
      switchTimer = setTimeout(swap, 190); // the 150 ms fade starts with the next frame
    }
  }
  function motionPreference() {
    root.classList.toggle('fw-cut', cut());
    if (cut() && changing && !unprepared(requested)) { clearTimeout(switchTimer); swap(); }
  }
  function start(name = 'ground') {
    if (disposed) return;
    if (!available[name] || unprepared(name)) name = available.ground ? 'ground' : 'roof';
    if (!available[name]) { onExit(); return; }
    if (active) { setLevel(name); return; }
    previousFocus = document.activeElement;
    if (!root) build();
    root.hidden = false; active = true;
    saved = { p:camera.position.clone(), q:camera.quaternion.clone(), up:camera.up.clone(), order:camera.rotation.order, fov:camera.fov };
    for (const n of levels) delete pose[n];
    select(name);
    if (!place(name)) { exit(); return; }
    camera.up.set(0,1,0);
    showStick(); motionPreference(); resize(); observer.observe(root);
    hint.classList.remove('fw-faded'); hintDeadline = Infinity; fadeHintAfter(7000);
    session = new AbortController();
    const opts = { capture:true, signal:session.signal };
    for (const type of ['keydown','keyup']) window.addEventListener(type,key,opts);
    // In the capture phase this also sees every button losing focus: only the window itself counts.
    window.addEventListener('blur', e => { if (e.target === window) clearInput(); }, opts);
    document.addEventListener('visibilitychange', () => { if (document.hidden) clearInput(); }, opts);
    for (const type of ['gesturestart','gesturechange','gestureend']) {
      document.addEventListener(type,prevent,{ ...opts, passive:false });
    }
    reduced.addEventListener('change',motionPreference,opts);
    coarse.addEventListener('change',showStick,opts);
    surface.focus({ preventScroll:true });
  }
  function stop() {
    leaving = false;
    if (!active) return;
    active = false; changing = false;
    clearTimeout(switchTimer); clearTimeout(hintTimer);
    session?.abort(); observer.disconnect(); clearInput();
    root.hidden = true; cover.classList.remove('fw-dark'); live.textContent = '';
    camera.position.copy(saved.p); camera.rotation.order = saved.order;
    camera.quaternion.copy(saved.q); camera.up.copy(saved.up);
    camera.fov = saved.fov; camera.updateProjectionMatrix();
    previousFocus?.focus({ preventScroll:true });
    level = requested = null;
    invalidate();
  }
  function update(dt) {
    if (!active || changing || leaving || !(dt > 0)) return false;
    if (resting && !keys.size && !stick.active && yaw === targetYaw && pitch === targetPitch &&
        camera.position.y === targetHeight && !vx && !vz) return false;
    dt = Math.min(dt, resting ? 1/60 : .1);
    const turn = Number(keys.has('KeyQ')) - Number(keys.has('KeyE'));
    const angle = turn * 70 * DEG * dt;
    targetYaw += angle;
    const alpha = cut() ? 1 : -Math.expm1(-dt / .05);
    const newYaw = approach(yaw + angle,targetYaw,alpha,.00001);
    const newPitch = approach(pitch,targetPitch,alpha,.00001);
    let changed = newYaw !== yaw || newPitch !== pitch;
    if (changed) camera.rotation.set(newPitch,newYaw,0,'YXZ');
    yaw = newYaw; pitch = newPitch;

    let right = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
    let forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'));
    const analog = !right && !forward;
    if (analog) { right = stick.x; forward = stick.y; }
    const length = Math.hypot(right,forward);
    let speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 3.5 : 1.6;
    if (analog) speed = length > 1 ? speed + (3.5 - speed) * clamp((length - 1.05) / .25,0,1) : speed * length;
    const scale = length ? speed / length : 0;
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    const tx = (right * cos - forward * sin) * scale;
    const tz = (-right * sin - forward * cos) * scale;
    const accel = -Math.expm1(-dt / (length ? .12 : .09));
    vx += (tx - vx) * accel; vz += (tz - vz) * accel;
    if (!length && Math.hypot(vx,vz) < .01) vx = vz = 0;
    const space = spaces[level], p = camera.position;
    let floor = targetHeight;
    if (vx || vz) {
      const next = space.move(p.x,p.z,vx*dt,vz*dt,destination);
      const dx = next.x - p.x, dz = next.z - p.z;
      if (next.blocked) { vx = dx/dt; vz = dz/dt; }
      if (dx || dz) { p.x = next.x; p.z = next.z; changed = true; }
      floor = next.y + 1.65;
    }
    targetHeight = floor;
    const y = approach(p.y,floor,-Math.expm1(-dt/.10),.0001);
    if (y !== p.y) { p.y = y; changed = true; }
    resting = !changed;
    if (changed) invalidate();
    return changed;
  }
  return {
    start, stop, setLevel, levelAt, prepare, update,
    /** Show or hide the "Back to the tour" button (the host calls this before start()). */
    setFromTour(on) { fromTour = !!on && !!onBack; if (back) back.hidden = !fromTour; },
    dispose() { stop(); disposed = true; lifetime.abort(); stick?.dispose(); observer?.disconnect(); root?.remove(); style?.remove(); },
    get active() { return active; }, get level() { return level; },
  };
}
