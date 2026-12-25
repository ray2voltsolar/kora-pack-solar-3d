// ============================================================================
//  Camera rig: perspective + orthographic cameras sharing one OrbitControls,
//  framing-preserving projection toggle, animated preset views, drone orbit.
//  View state = { target: Vector3, theta, phi, dist, fov, roll } where `dist` is the
//  perspective-equivalent distance (ortho half-height = dist·tan(fov/2)).
//  Presets come in three kinds: `fit` views frame a set of points of the building
//  for the free part of any screen; `cam/target` views are fixed poses at close
//  range or the solved cameras of the site photographs (these also carry a roll);
//  `ortho` views are the plan and the four elevations.
// ============================================================================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { SITE, BUILDING, BLOCKS, PLANE_IDS, PHOTO_VIEWS, INVERTER_STATIONS, BOS, b2p, groundZ, groundZAt, computeLayout, shadingSolids, p2b } from '../site-data.js';

const ORTHO_H0 = 50;        // base half-height of the ortho frustum (zoom 1)
const ORTHO_STANDOFF = 210; // ortho camera distance from the target
export const ORTHO_FAR = 1700;
const ELEV_DEPTH = 220;     // depth drawn behind the section line of an elevation: the site is 190 m long
const TARGET_RANGE = 130;   // the orbit target stays within this distance of the site centre
const DEG = Math.PI / 180;
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const P = (a) => new THREE.Vector3(a[0], a[2], -a[1]); // plan → world
const UP = new THREE.Vector3(0, 1, 0);

const { x, y } = SITE.center;
const { roof, frontWall, ext, front, portico } = BUILDING;

// ---------------------------------------------------------------- what each preset frames (BUILDING frame, metres)
const box = (b, z0, z1) => [b.u0, b.u1].flatMap(u => [b.v0, b.v1].flatMap(v => [[u, v, z0], [u, v, z1]]));
const gable = [[roof.ridgeU, roof.v0, roof.ridgeZ], [roof.ridgeU, roof.v1, roof.ridgeZ]];
const MAIN = [...box(roof, 0, roof.eaveZ), ...gable, ...box({ ...roof, v0: roof.v1 }, 0, frontWall.topZ)];
const MAIN_ROOF = [...box(roof, roof.eaveZ, roof.eaveZ), ...gable];
const EXT = box(ext, 0, ext.highZ);
const FRONT = box(front, 0, front.ridgeZ);
const ALL = [...MAIN, ...EXT, ...FRONT];

/** `bearing` runs clockwise from the direction the front faces; `el` is the camera height angle. `tall` replaces both on upright screens. */
const fit = (points, bearing, el, fov, extra) => ({ fit: points, bearing, el, fov, ...extra });
const above = (u, v, h) => [u, v, groundZ(u, v) + h];      // h metres above the ground at (u, v)
const pose = (cam, target, fov) => ({ cam: b2p(...cam), target: b2p(...target), fov });

// north-up plan: the rotated footprint projected onto both screen axes
const plan2 = ALL.map(([u, v]) => b2p(u, v));
const range = (k) => { const a = plan2.map(q => q[k]); return [Math.min(...a), Math.max(...a)]; };
const [px, py] = [range(0), range(1)];
const plan = { ortho: true, plan: true, target: [(px[0] + px[1]) / 2, (py[0] + py[1]) / 2, roof.ridgeZ], span: [px[1] - px[0], py[1] - py[0]] };

const siteU = [Math.min(...ALL.map(q => q[0])), Math.max(...ALL.map(q => q[0]))], siteV = [Math.min(...ALL.map(q => q[1])), Math.max(...ALL.map(q => q[1]))];
const width = siteU[1] - siteU[0], depth = siteV[1] - siteV[0], topZ = Math.max(...ALL.map(q => q[2]));
const middle = [(siteU[0] + siteU[1]) / 2, (siteV[0] + siteV[1]) / 2];

// ---------------------------------------------------------------- close-ups, placed from the plant data
const rise = Math.tan(roof.pitchDeg * DEG);
const eastRoof = (u) => roof.ridgeZ - (u - roof.ridgeU) * rise;
const la = BOS.lightningArresters[0], pit = BOS.earthPits[0], ladder = BOS.access.ladder, lt = BOS.ltPanel;
// the mounting close-up looks at a module of the lowest row of the east slope, beside a cross walkway
function mountingView() {
  const row = computeLayout().filter(q => q.plane === 'E' && q.row === 0).sort((a, b) => a.s0 - b.s0), pitch = row[1].s0 - row[0].s0;
  const m = row.find((q, i) => i && q.s0 - row[i - 1].s0 > 1.4 * pitch) ?? row[0];      // first module beyond a gap: its edge is open to view
  const u = roof.u1 - m.t0 * Math.cos(roof.pitchDeg * DEG), v = roof.v0 + m.s0, z = eastRoof(u);
  return pose([u + 1, v - 1.1, z + .75], [u - .35, v + .3, z + .1], 42);
}

function stationView(st) {
  const [nu, nv] = st.normalB, along = st.width / 2;
  // under the west lean-to stand nearly square to the wall, so that no post crosses the inverters
  const aside = st.wall === 'main-W' ? .35 : 1.2;
  // stand a few metres out from the wall and to one side, at eye level
  return pose([st.u + nu * 5.2 - nv * along, st.v + nv * 5.2 - nu * along * aside, st.z + 1.65],
    [st.u, st.v + (nu ? .15 * along : 0), st.z + 1.5], aside < 1 ? 66 : 58);
}
const PLANE_VIEW = { E: [78, 46], W: [-78, 46], S: [172, 44], FE: [70, 42], FW: [-64, 42] };

export const VIEWS = {
  overview: { ...fit(ALL, 33, 30, 38, { tall: [15, 39] }), label: 'Overview', key: '1', group: 'main' },
  plan: { ...plan, label: 'Top', title: 'Top (plan, north up)', key: '2', group: 'main' },
  top: { ...plan, label: 'Top', alias: 'plan' },
  front: { ...fit([...MAIN, ...box(portico, 0, portico.topZ)], -24, 15, 36, { tall: [-20, 24] }), label: 'Front', title: 'Front (north)', key: '3', group: 'main' },
  east: { ...fit([...MAIN, ...EXT], 74, 17, 36, { tall: [40, 26] }), label: 'East side', key: '4', group: 'main' },
  west: { ...fit([...MAIN, ...EXT], -112, 21, 36, { tall: [-150, 28] }), label: 'West side', group: 'main' },
  drone: { ...fit(ALL, 33, 30, 38, { tall: [15, 39] }), label: 'Drone orbit', key: '0', group: 'main', drone: true },
  mainRoof: { ...fit(MAIN_ROOF, 38, 54, 38, { tall: [8, 58] }), label: 'Main roof', key: '5', group: 'roof' },
  extension: { ...fit(EXT, 158, 38, 38, { tall: [128, 48] }), label: 'South extension', key: '6', group: 'roof' },
  frontBuilding: { ...fit(FRONT, 40, 38, 38), label: 'Front building', key: '7', group: 'roof' },
  ...Object.fromEntries(PLANE_IDS.map((id) => ['plane' + id, { ...fit(BLOCKS[id].polygon.map(([e, n]) => [e, n, BLOCKS[id].center[2]]), ...PLANE_VIEW[id], 38, { world: true }),
    label: BLOCKS[id].short, title: BLOCKS[id].name, group: 'plane' }])),
  detailArray: { ...pose([roof.ridgeU + .3, 12, roof.ridgeZ + 1.65], [16, -8, eastRoof(16)], 58), label: 'Array from the ridge', group: 'detail' },
  detailStructure: { make: mountingView, label: 'Mounting detail', group: 'detail' },
  inverter: { ...stationView(INVERTER_STATIONS[0]), label: 'Inverter station', title: 'Inverter station 1', key: '8', group: 'detail' },
  ...Object.fromEntries(INVERTER_STATIONS.slice(1).map((st, i) => [st.id, { ...stationView(st), label: `Inverter station ${i + 2}`, group: 'detail' }])),
  access: { ...pose(above(ladder.u + 8, ladder.v - 3.5, 1.7), [ladder.u, ladder.v + 1.5, ladder.topZ * .62], 55), label: 'Roof access ladder', group: 'detail' },
  ltPanel: { ...pose(above(lt.u - 1.5, lt.v - 5.5, 1.65), above(lt.u, lt.v, 1.2), 50), label: 'Solar LT panel', group: 'detail' },
  lightning: { ...pose([la.u + 3.4, la.v - 5, la.z + 1.9], [la.u, la.v, la.z + la.mast * .52], 50), label: 'Lightning arrester', group: 'detail' },
  earthing: { ...pose(above(pit.u - 1.6, pit.v - 2.2, 1.7), above(pit.u, pit.v, .05), 50), label: 'Earth pit', group: 'detail' },
  ...Object.fromEntries(PHOTO_VIEWS.map((v) => [v.id, { ...v, label: v.name, group: 'photo' }])),
  ...Object.fromEntries([['N', 'North', 0, 1], ['S', 'South', 0, -1], ['E', 'East', 1, 0], ['W', 'West', -1, 0]].map(([key, name, u, v]) =>
    ['elev' + key, { label: key, title: name + ' elevation', ortho: true, dir: b2p(u, v), target: b2p(...middle, topZ / 2),
      span: [(u ? depth : width) + 4, topZ + 1], ground: .15, clip: (u ? width : depth) / 2 + 2, group: 'elev' }])),
};

/** Points of a `fit` view in world coordinates. */
const worldPoints = (v) => v.points ??= v.fit.map(q => (v.world ? P(q) : P(b2p(...q))));

/**
 * Smallest camera distance at which all points stay inside the free frame. Each frustum side gives one linear
 * condition on the camera position, so the tightest frame follows directly, without iteration.
 */
function frame(points, dir, tanH, tanT, tanB) {
  const right = new THREE.Vector3().crossVectors(UP, dir).normalize();
  const up = new THREE.Vector3().crossVectors(dir, right);
  let l = -Infinity, r = -Infinity, t = -Infinity, b = -Infinity, centre = 0;
  for (const p of points) {
    const h = p.dot(right), v = p.dot(up), f = -p.dot(dir); // f grows away from the camera
    r = Math.max(r, h - tanH * f); l = Math.max(l, -h - tanH * f);
    t = Math.max(t, v - tanT * f); b = Math.max(b, -v - tanB * f);
    centre += f / points.length;
  }
  const f0 = Math.min(-(l + r) / (2 * tanH), -(t + b) / (tanT + tanB));
  const target = new THREE.Vector3().addScaledVector(right, (r - l) / 2).addScaledVector(up, (t - b + (tanT - tanB) * f0) / 2).addScaledVector(dir, -centre);
  return { target, dist: centre - f0 };
}

const SOLID_ROOFS = shadingSolids().roofs;
const WALL_CLEAR = 3, ROOF_CLEAR = 2;   // m that gestures keep from the walls and above the roofs
/**
 * Where a gesture may not take the camera: move `p`, coming from `last`, back to the edge of that space.
 * A pose that already stands closer (a preset at a wall or just over the modules) keeps its own distance.
 * With `climb`, the part of the movement that the wall stopped lifts the camera, so that a drag goes over the roof.
 */
function keepClear(p, last, climb) {
  const where = (q, r) => {
    const [u, v] = p2b(q.x, -q.z);
    const sides = [r.u0 - u, u - r.u1, r.v0 - v, v - r.v1];
    const top = r.zAt(Math.min(r.u1, Math.max(r.u0, u)), Math.min(r.v1, Math.max(r.v0, v)));
    return { u, v, top, sides, out: Math.max(...sides), over: q.y - top };
  };
  for (const r of SOLID_ROOFS) {
    const before = where(last, r), now = where(p, r);
    const wall = Math.min(WALL_CLEAR, Math.max(.5, before.out)), above = Math.min(ROOF_CLEAR, Math.max(.35, before.over));
    if (now.out >= wall - 1e-4 || now.over >= above - 1e-4) continue;
    if (before.over >= above - 1e-4) p.y = now.top + above;
    else if (before.out >= wall - 1e-4) {
      const side = before.sides.indexOf(before.out), wanted = p.distanceTo(last);
      let { u, v } = now;
      if (side === 0) u = r.u0 - wall; else if (side === 1) u = r.u1 + wall; else if (side === 2) v = r.v0 - wall; else v = r.v1 + wall;
      const plan = b2p(u, v);
      p.set(plan[0], p.y, -plan[1]);
      if (climb) p.y = Math.min(where(p, r).top + above, Math.max(p.y, last.y) + Math.max(0, wanted - p.distanceTo(last)));
    }
  }
}

export class CameraRig {
  constructor(domElement) {
    this.persp = new THREE.PerspectiveCamera(40, 1, 0.05, 1700);
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, ORTHO_FAR);
    this.persp.position.set(80, 50, 30);
    this.camera = this.persp;
    this.mode = 'persp';
    this.fov = 40; // fov used for ortho-equivalent distance
    this.roll = 0; // tilt about the view axis, degrees; only the calibrated photo presets use it
    this.w = 1; this.h = 1; this.offsetPx = 0;
    this.listeners = new Set();
    this.phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
    if (this.phone) {
      // Opening the title card moves the compass down without resizing the canvas.
      let tucked = document.body.classList.contains('brand-collapsed');
      new MutationObserver(() => {
        const next = document.body.classList.contains('brand-collapsed');
        if (next !== tucked && this.h > this.w) this.setSize(this.w, this.h);
        tucked = next;
      }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
      this.viewbar = document.querySelector('#viewbar');
      this.viewbar.addEventListener('transitionend', e => {
        if (e.target === this.viewbar && e.propertyName === 'bottom' && this.h > this.w) this.setSize(this.w, this.h);
      });
    }

    const c = new OrbitControls(this.persp, domElement);
    c.enableDamping = true; c.dampingFactor = 0.085;
    c.zoomToCursor = true;
    c.screenSpacePanning = true;
    c.minDistance = .45; c.maxDistance = 720;
    c.minZoom = 0.25; c.maxZoom = 60;
    c.maxPolarAngle = Math.PI - .08; // street views look slightly up; ground clamp prevents going under
    c.rotateSpeed = 0.7; c.panSpeed = 0.9; c.zoomSpeed = 1.0;
    c.autoRotateSpeed = 0.48;
    c.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    c.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    this.controls = c;
    this.anim = null;
    this.currentView = null;
    this.installGestures(domElement);
    let interacting = false;
    c.addEventListener('start', () => {
      interacting = true;
      this.cancelAnim();
      if (c.autoRotate) { c.autoRotate = false; this._emit('drone', false); }
      if (this.ortho.near !== 1 || this.ortho.far !== ORTHO_FAR) { this.ortho.near = 1; this.ortho.far = ORTHO_FAR; this.ortho.updateProjectionMatrix(); }
    });
    c.addEventListener('change', () => {
      if (interacting && this.currentView) {
        this.currentView = null;
        this._emit('view', null);
      }
    });
    c.addEventListener('end', () => { interacting = false; });
  }

  installGestures(canvas) {
    const c = this.controls;
    const fingers = new Set();
    let tap = null, last = null, lastTouch = -Infinity;
    canvas.addEventListener('pointerdown', e => {
      // The vendored r170 controls expose no public damping reset. Clear only
      // the outstanding rotation and pan, preserving the current camera pose.
      c._sphericalDelta.set(0, 0, 0);
      c._panOffset.set(0, 0, 0);
      this.cancelAnim();
      if (e.pointerType !== 'touch') return;
      fingers.add(e.pointerId);
      tap = fingers.size === 1 ? {id:e.pointerId, x:e.clientX, y:e.clientY, t:e.timeStamp} : null;
      if (!tap) last = null;
    }, true);
    canvas.addEventListener('pointermove', e => {
      if (tap?.id === e.pointerId && Math.hypot(e.clientX-tap.x, e.clientY-tap.y) > 5) tap = last = null;
    });
    const release = e => {
      if (!fingers.delete(e.pointerId)) return;
      lastTouch = e.timeStamp;
      if (e.type === 'pointerup' && tap?.id === e.pointerId && e.timeStamp-tap.t <= 300 &&
          Math.hypot(e.clientX-tap.x,e.clientY-tap.y) <= 5) {
        if (last && e.timeStamp-last.t <= 300 && Math.hypot(e.clientX-last.x,e.clientY-last.y) <= 24) {
          last = null;
          this.onDoubleTap?.(e.clientX, e.clientY);
        } else last = {x:e.clientX, y:e.clientY, t:e.timeStamp};
      } else last = null;
      tap = null;
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('lostpointercapture', release);
    canvas.addEventListener('dblclick', e => {
      if (e.button === 0 && e.timeStamp-lastTouch > 500) this.onDoubleTap?.(e.clientX, e.clientY);
    });
  }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit(type, v) { for (const fn of this.listeners) fn(type, v); }

  /** offsetPx: width covered by the side panel (right); offsetY: height covered by the phone sheet (bottom). */
  setSize(w, h, offsetPx = this.offsetPx, offsetY = this.offsetY || 0) {
    const resized = w !== this.w || h !== this.h;
    // Rotation can report the old landscape offset while the view bar is still
    // sliding into its portrait position. Use its painted edge for the closed sheet.
    if (this.phone && h > w && document.body.matches('.panel-collapsed:not(.bottom-hidden):not(.clean)')) {
      offsetY = Math.max(0, h - this.viewbar.getBoundingClientRect().top);
    }
    this.w = w; this.h = h; this.offsetPx = offsetPx; this.offsetY = offsetY;
    if (this.phone) {
      this.controls.dampingFactor = .18;
      this.controls.rotateSpeed = .5 * h / w;
      this.topInset = document.body.classList.contains('clean') ? 0 :
        Math.ceil(document.querySelector(document.body.classList.contains('brand-collapsed') ? '#brandOpen' : '#brand')?.getBoundingClientRect().bottom || 0);
      this.bottomInset = offsetY;
      if (h > w && !document.body.classList.contains('clean')) {
        this.topInset = Math.max(this.topInset, document.querySelector('#compass').getBoundingClientRect().bottom);
        const restore = getComputedStyle(document.querySelector('#bottomOpen'));
        const restoreHeight = Math.max(parseFloat(restore.height), parseFloat(restore.minHeight));
        this.bottomInset = Math.max(offsetY, restoreHeight + parseFloat(restore.bottom));
      }
    }
    this.updateProjection();
    // Resize events can arrive ahead of the panel-offset easing in main.
    // Refit until the new orientation has settled, unless the user takes over.
    if (this.phone && resized) this.refitUntil = performance.now() + 1500;
    const view = VIEWS[this.currentView];
    const needsFit = view && (view.ortho || view.fit || this.phone && performance.now() < this.refitUntil);
    if (needsFit && !this.controls.autoRotate) {
      if (!this.anim) this.applyState(this.viewState(this.currentView));
      else if (view.fit && this.anim.to.dist) {
        this.anim.to = this.viewState(this.currentView);
        const delta = this.anim.to.theta - this.anim.from.theta;
        this.anim.dTheta = Math.atan2(Math.sin(delta), Math.cos(delta));
      }
    }
  }

  /** Virtual full frame: the visible area (w-off)×(h-offY) is centred in a (w+off)×(h+offY) frustum. */
  updateProjection() {
    const w = this.w, h = this.h, off = Math.max(0, Math.round(this.offsetPx)), offY = Math.max(0, Math.round(this.offsetY || 0));
    const fullW = w + off, fullH = h + offY;
    const aspect = fullW / fullH;
    const p = this.persp;
    p.aspect = aspect;
    const originY = (offY + Math.round(this.bottomInset ?? offY) - (this.topInset || 0)) / 2;
    if (off || originY) p.setViewOffset(fullW, fullH, off, originY, w, h); else p.clearViewOffset();
    p.updateProjectionMatrix();
    const o = this.ortho;
    o.left = -ORTHO_H0 * aspect; o.right = ORTHO_H0 * aspect; o.top = ORTHO_H0; o.bottom = -ORTHO_H0;
    if (off || originY) o.setViewOffset(fullW, fullH, off, originY, w, h); else o.clearViewOffset();
    o.updateProjectionMatrix();
  }

  /** Size of the free part of the screen (window minus panel, sheet, view bar and title chip), as a share of the full frustum. */
  freeFrame() {
    const fullH = this.h + (this.offsetY || 0);
    const w = Math.max(1, this.w - Math.max(0, this.offsetPx)), h = Math.max(1, this.h - (this.bottomInset ?? this.offsetY ?? 0) - (this.topInset || 0));
    return { w: w / fullH, h: h / fullH, tall: h > w * 1.15 };
  }

  /** Metres per CSS pixel at the target (ortho exact; persp at target distance). */
  metresPerPixel() {
    if (this.mode === 'ortho') return (2 * ORTHO_H0 / this.ortho.zoom) / (this.h + (this.offsetY || 0));
    const d = this.camera.position.distanceTo(this.controls.target);
    return (2 * d * Math.tan(this.persp.fov * DEG / 2)) / (this.h + (this.offsetY || 0));
  }

  getState() {
    const t = this.controls.target.clone();
    const off = this.camera.position.clone().sub(t);
    const s = new THREE.Spherical().setFromVector3(off);
    const fov = this.mode === 'persp' ? this.persp.fov : this.fov;
    const dist = this.mode === 'persp' ? s.radius : (ORTHO_H0 / this.ortho.zoom) / Math.tan(fov * DEG / 2);
    return { target: t, theta: s.theta, phi: s.phi, dist, fov, roll: this.roll };
  }

  applyState(st) {
    const cam = this.camera;
    const dir = new THREE.Vector3().setFromSpherical(new THREE.Spherical(1, Math.max(1e-4, st.phi), st.theta));
    this.controls.target.copy(st.target);
    if (this.mode === 'persp') {
      if (Math.abs(this.persp.fov - st.fov) > 1e-3) { this.persp.fov = st.fov; this.persp.updateProjectionMatrix(); }
      cam.position.copy(st.target).addScaledVector(dir, st.dist);
    } else {
      this.fov = st.fov;
      cam.position.copy(st.target).addScaledVector(dir, ORTHO_STANDOFF);
      this.ortho.zoom = ORTHO_H0 / (st.dist * Math.tan(st.fov * DEG / 2));
      this.ortho.updateProjectionMatrix();
    }
    this.roll = st.roll || 0;
    this._level();
    cam.lookAt(st.target);
  }

  /** Points the camera's up vector so that lookAt() reproduces the current roll. */
  _level() {
    const cam = this.camera;
    cam.up.copy(UP);
    if (this.roll) cam.up.applyAxisAngle(this.controls.target.clone().sub(cam.position).normalize(), -this.roll * DEG);
  }

  /** Switch projection, keeping the view direction & framing. */
  setMode(mode) {
    if (mode === this.mode) return;
    const st = this.getState();
    this.mode = mode;
    this.camera = mode === 'ortho' ? this.ortho : this.persp;
    if (mode === 'persp') {
      // From a straight-down plan view, tilt a touch so orbiting feels natural
      st.fov = this.fov;
    }
    if (mode === 'ortho') { this.ortho.near = 1; this.ortho.far = ORTHO_FAR; this.ortho.updateProjectionMatrix(); }
    this.controls.object = this.camera;
    this.applyState(st);
    this.controls.update();
    this._emit('mode', mode);
  }

  viewState(name) {
    const v = VIEWS[name]; if (!v) return null;
    if (v.make) { Object.assign(v, v.make()); delete v.make; }
    if (v.fit) return this._fitState(v);
    const target = P(v.target);
    let fov = v.fov || 40;
    let dir, dist;
    if (v.ortho) {
      if (v.plan) dir = new THREE.Vector3(0, 1, 0.0001).normalize();
      else dir = P(v.dir).normalize();
      const fullH = this.h + (this.offsetY || 0);
      const visW = Math.max(1, this.w - this.offsetPx);
      let bottom = this.bottomInset ?? this.offsetY ?? 0;
      const top = this.topInset || 0;
      // On desktop the bar overlays the canvas. Leave the southern module row clear of its buttons.
      if (v.plan && !this.phone && !document.body.matches('.clean, .bottom-hidden')) {
        bottom = Math.max(bottom, this.h - document.querySelector('#viewbar').getBoundingClientRect().top);
      }
      const visH = Math.max(1, this.h - bottom - top);
      let ground = v.plan ? 0 : v.ground;
      const halfH = .5 * fullH * Math.max(1.1*v.span[0]/visW, 1.1*v.span[1]/((1-ground)*visH));
      // A long, low elevation leaves height to spare: bring it towards the middle.
      if (!v.plan) ground = Math.max(ground, .42 * (1 - v.span[1] * fullH / (2 * halfH * visH)));
      dist = halfH / Math.tan(fov * DEG / 2);
      if (!v.plan) target.y = halfH * visH / fullH * (1 - 2*ground);
      else target.z += (bottom - (this.bottomInset ?? this.offsetY ?? 0)) * halfH / fullH;
    } else {
      const off = P(v.cam).sub(target);
      dist = off.length(); dir = off.normalize();
      // Fixed poses keep their camera position. On a narrow screen the lens opens so that the subject stays in the frame.
      const free = this.freeFrame();
      const need = v.group === 'photo' ? 1.3 : 1.05; // width of the subject in frame heights
      const tan = Math.tan(fov * DEG / 2) * Math.max(1, need / free.w);
      fov = Math.max(fov, Math.min(v.group === 'photo' ? 74 : 80, 2 * Math.atan(tan) / DEG));
    }
    const s = new THREE.Spherical().setFromVector3(dir);
    return { target, theta: s.theta, phi: Math.max(1e-4, s.phi), dist, fov, roll: v.roll || 0, ortho: !!v.ortho, clip: v.clip || 0, drone: !!v.drone };
  }

  _fitState(v) {
    const free = this.freeFrame();
    const [bearing, el] = free.tall && v.tall || [v.bearing, v.el];
    const [bu, bv] = [Math.sin(bearing * DEG) * Math.cos(el * DEG), Math.cos(bearing * DEG) * Math.cos(el * DEG)];
    const dir = P(b2p(bu, bv, Math.sin(el * DEG))).normalize();
    // An upright screen takes a wider lens, so the camera stays inside the clear air of the model.
    const fov = free.tall || this.w < 600 ? Math.min(56, v.fov + 14) : v.fov;
    const tan = Math.tan(fov * DEG / 2);
    // On a desktop the title card and the view bar lie over the picture: keep the subject between them.
    const cover = (id, hidden, side) => (this.phone || document.body.matches('.clean, ' + hidden) ? 0 : side(document.querySelector(id).getBoundingClientRect()) / this.h);
    const top = cover('#brand', '.brand-collapsed', r => .85 * r.bottom), bottom = cover('#viewbar', '.bottom-hidden', r => this.h - r.top);
    const room = tan * free.h * (free.tall ? .8 : .93);
    const { target, dist } = frame(worldPoints(v), dir, tan * free.w * .93, room * (1 - 2 * top), room * (1 - 2 * bottom));
    const s = new THREE.Spherical().setFromVector3(dir);
    return { target, theta: s.theta, phi: s.phi, dist, fov, roll: 0, ortho: false, clip: 0, drone: !!v.drone };
  }

  cancelAnim() {
    if (this.anim) { const a = this.anim; this.anim = null; this.controls.enabled = true; a.resolve && a.resolve(false); }
  }

  /** Animate to a preset view. Returns a Promise resolved when arrived. */
  flyTo(name, { duration = 1.2, instant = false } = {}) {
    const v = VIEWS[name];
    const to = this.viewState(name);
    if (!to) return Promise.resolve(false);
    this.cancelAnim();
    if (this.controls.autoRotate && !to.drone) { this.controls.autoRotate = false; this._emit('drone', false); }
    // Residual drag or drone damping would rotate a calibrated pose after arrival.
    this.controls._sphericalDelta.set(0,0,0);
    this.controls._panOffset.set(0,0,0);
    this.setMode(to.ortho ? 'ortho' : 'persp');
    this.currentView = name; this._emit('view', name);
    const from = this.getState();
    if (this.mode === 'ortho') {
      this.ortho.near = to.clip ? Math.max(1, ORTHO_STANDOFF - to.clip) : 1;
      this.ortho.far = to.clip ? ORTHO_STANDOFF + ELEV_DEPTH : ORTHO_FAR;
      this.ortho.updateProjectionMatrix();
    }
    // shortest theta path
    let dTheta = to.theta - from.theta;
    while (dTheta > Math.PI) dTheta -= 2 * Math.PI;
    while (dTheta < -Math.PI) dTheta += 2 * Math.PI;
    // plan view: theta is irrelevant at phi≈0 — force north-up (theta 0)
    if (v.plan) dTheta = -from.theta + Math.round(from.theta / (2 * Math.PI)) * 2 * Math.PI;
    return new Promise((resolve) => {
      const a = { from, to, dTheta, t: 0, duration: instant ? 0 : duration, resolve, drone: to.drone };
      this.anim = a;
      this.controls.enabled = false;
      if (instant) this._step(1e9);
    });
  }

  _step(dt) {
    const a = this.anim; if (!a) return;
    a.t = a.duration > 0 ? Math.min(1, a.t + dt / a.duration) : 1;
    const k = easeInOut(a.t);
    const f = a.from, t = a.to;
    // arc the camera up a little during long moves for a nicer "flight"
    const st = {
      target: f.target.clone().lerp(t.target, k),
      theta: f.theta + a.dTheta * k,
      phi: f.phi + (t.phi - f.phi) * k,
      dist: Math.exp(Math.log(f.dist) + (Math.log(t.dist) - Math.log(f.dist)) * k),
      fov: f.fov + (t.fov - f.fov) * k,
      roll: (f.roll || 0) + ((t.roll || 0) - (f.roll || 0)) * k,
    };
    this.applyState(st);
    if (a.t >= 1) {
      this.anim = null;
      this.controls.enabled = true;
      this.controls.update();
      if (a.drone) { this.controls.autoRotate = true; this._emit('drone', true); }
      a.resolve(true);
    }
  }

  stopDrone() { if (this.controls.autoRotate) { this.controls.autoRotate = false; this._emit('drone', false); } }

  /** Fly to an arbitrary point (e.g. a module), looking from the current direction. */
  focusOn(worldPoint, dist, { duration = 0.5 } = {}) {
    this.cancelAnim();
    this.stopDrone();
    if (this.mode === 'ortho' && this.camera.position.clone().sub(this.controls.target).normalize().y < 0.95) this.setMode('persp');
    const from = this.getState();
    const to = { ...from, roll: 0, target: worldPoint.clone(), dist: dist ?? Math.max(12, from.dist / 2),
      phi: dist === undefined ? from.phi : Math.min(from.phi, 1.05) };
    this.currentView = null; this._emit('view', null);
    return new Promise((resolve) => {
      this.anim = { from, to, dTheta: 0, t: 0, duration, resolve };
      this.controls.enabled = false;
    });
  }

  /** Zooming and orbiting stop short of the buildings; a drag against a wall carries the camera up and over. */
  keepOutside() {
    const cam = this.persp, t = this.controls.target, last = this._outside ??= { p: new THREE.Vector3(), t: new THREE.Vector3(), view: null, set: false };
    if (this.mode === 'ortho' || this.anim) { last.set = false; return; }
    const newPose = this.currentView && this.currentView !== last.view;
    if (last.set && !newPose && !cam.position.equals(last.p)) {
      const turning = t.distanceTo(last.t) < 1e-3 && Math.abs(cam.position.distanceTo(t) - last.p.distanceTo(last.t)) < 1e-2;
      const x = cam.position.x, y = cam.position.y, z = cam.position.z;
      keepClear(cam.position, last.p, turning);
      if (cam.position.x !== x || cam.position.y !== y || cam.position.z !== z) { this._level(); cam.lookAt(t); }
    }
    last.set = true; last.view = this.currentView; last.p.copy(cam.position); last.t.copy(t);
  }

  /** Returns true while the camera is moving. */
  update(dt) {
    let moving = false;
    if (this.anim) { this._step(dt); moving = true; }
    else {
      if (this.roll) {
        // A calibrated photo pose keeps its tilt until the user takes over; then the horizon levels itself.
        if (!VIEWS[this.currentView]?.roll) {
          this.roll *= Math.exp(-7 * dt);
          if (Math.abs(this.roll) < .02) this.roll = 0;
          moving = true;
        }
        this._level();
      }
      moving = this.controls.update(dt) || moving;
    }
    // never go below ground
    const cam = this.camera;
    if (cam.position.y < 4) {
      const low = groundZAt(cam.position.x, -cam.position.z) + 0.45;
      if (cam.position.y < low) { cam.position.y = low; this._level(); cam.lookAt(this.controls.target); }
    }
    this.keepOutside();
    if (this.controls.target.y < -6) this.controls.target.y = -6;
    // keep the target near the site
    const t = this.controls.target;
    const R = TARGET_RANGE;
    if (Math.abs(t.x - x) > R || Math.abs(t.z + y) > R) { t.x = THREE.MathUtils.clamp(t.x, x - R, x + R); t.z = THREE.MathUtils.clamp(t.z, -y - R, -y + R); }
    return moving || this.controls.autoRotate;
  }

  /**
   * The modules lie 0.1 m above the sheet and are seen from up to 400 m away. In the air nothing stands close to the
   * camera, so the near plane moves out with the height and the depth buffer keeps the layers apart.
   */
  setNear() {
    const cam = this.persp, near = THREE.MathUtils.clamp((cam.position.y - roof.ridgeZ - 1) * .04, .05, 3);
    if (Math.abs(near - cam.near) > .1 * cam.near) { cam.near = near; cam.updateProjectionMatrix(); }
  }

  /** Heading of the view (deg clockwise from north) for the compass. */
  heading() {
    const e = this.camera.matrixWorld.elements;
    const fwd = new THREE.Vector3(-e[8], -e[9], -e[10]);
    const up = new THREE.Vector3(e[4], e[5], e[6]);
    const g = Math.abs(fwd.y) < 0.97 ? fwd : up;
    return Math.atan2(g.x, -g.z) / DEG;
  }
}
