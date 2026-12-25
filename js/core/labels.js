// ============================================================================
//  CSS2D labels: roof planes, equipment and the road (site.LABELS), plus
//  lightning arresters and earth pits, which appear when the camera is near.
// ============================================================================
import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

const mobileLabels = new WeakMap();

export function createLabelRenderer(container) {
  const lr = new CSS2DRenderer();
  if (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600) {
    const render = lr.render;
    const previous = new THREE.Matrix4(), current = new THREE.Matrix4();
    lr.render = (scene, camera) => {
      render(scene, camera);
      current.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      if (!current.equals(previous)) {
        previous.copy(current);
        // A preset can jump between frames. Position its titles before this frame is painted.
        for (const child of scene.children) mobileLabels.get(child)?.();
      }
    };
  }
  lr.domElement.id = 'labels';
  container.appendChild(lr.domElement);
  return lr;
}

/** Preset that shows what a label names. */
function labelView(L) {
  if (L.block) return 'plane' + L.block;
  if (L.view) return L.view;
  return { road: 'photo3', lt: 'ltPanel', 'ST-1': 'inverter' }[L.id] || L.id;
}

/**
 * True when a building stands between the camera and a label. The buildings are boxes in the BUILDING frame, a little
 * smaller than the walls; the two upper boxes of the main shed stand for its ridge.
 */
function createOcclusion(site) {
  const B = site.BUILDING, M = B.main, X = B.ext, F = B.front;
  const solids = [
    [M.u0, M.v0, M.u1, M.v1, site.EAVE_Z], ...[.6, .25].map(k => [k * M.u0, M.v0, k * M.u1, M.v1, site.RIDGE_Z - k * M.u1 * site.TAN_P]),
    [X.u0, X.v0, X.u1, X.v1, X.lowZ], [F.u0, F.v0, F.u1, F.v1, F.eaveZ ?? F.ridgeZ - 1],
  ].map(([u0, v0, u1, v1, top]) => [[u0 + .1, u1 - .1], [v0 + .1, v1 - .1], [-9, top - .1]]);
  const local = (p) => [...site.p2b(p.x, -p.z), p.y], from = new THREE.Vector3();
  return (camera, anchor) => {
    from.copy(camera.position);
    if (camera.isOrthographicCamera) from.copy(camera.getWorldDirection(from)).multiplyScalar(-500).add(anchor);
    const a = local(from), b = local(anchor);
    return solids.some((box) => {
      let t0 = 0, t1 = 1;
      for (let i = 0; i < 3; i++) {
        const d = b[i] - a[i], s = [(box[i][0] - a[i]) / d, (box[i][1] - a[i]) / d];
        t0 = Math.max(t0, Math.min(...s)); t1 = Math.min(t1, Math.max(...s));
      }
      return t0 < t1;
    });
  };
}

/** Build site labels. onClick(label). Returns { group, setVisible, items } */
export function createSiteLabels(site, onClick) {
  const group = new THREE.Group(); group.name = 'labels';
  const items = [];
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
  const cameraSpace = new THREE.Vector3(), occluded = createOcclusion(site);
  let viewer = null;
  const details = (points, title, view) => points.map(p => ({
    id:p.id, kind:'equipment', view, x:p.p[0], y:p.p[1], z:p.p[2]+(p.mast || .28),
    title, sub:p.id, nearby:true,
  }));
  const all = [...site.LABELS, ...details(site.BOS.lightningArresters,'Lightning arrester','lightning'),
    ...details(site.BOS.earthPits,'Earth pit','earthing')];
  for (const L of all) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'lbl' + (L.block ? ' lbl-roof' : ' lbl-minor');
    const dot = document.createElement('span'); dot.className = 'lbl-dot';
    const title = document.createElement('span'); title.className = 'lbl-txt'; title.textContent = phone ? L.title.replace(/^(.+), (\w+) slope$/, '$1 $2') : L.title;
    if (L.sub) {
      const detail = document.createElement('span'); detail.className = 'lbl-sub'; detail.textContent = L.sub;
      title.append(detail);
    }
    el.append(dot,title);
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => { e.stopPropagation(); onClick && onClick(L); });
    const obj = new CSS2DObject(el);
    obj.position.set(L.x, L.z, -L.y);
    obj.center.set(0.5, 1.0);
    obj.userData.kind = L.kind;
    obj.userData.view = L.view = labelView(L);
    obj.userData.priority = L.block ? 1 : 0;
    if (L.nearby) el.classList.add('lbl-leader');
    obj.onBeforeRender = (_renderer, _scene, camera) => {
      viewer = camera;
      if (!L.nearby && (!phone || L.block)) return;
      cameraSpace.setFromMatrixPosition(obj.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      if (L.nearby) obj.userData.distant = cameraSpace.length() > 15;
      const depth = camera.isPerspectiveCamera ? -cameraSpace.z : 1;
      obj.userData.metresPerPixel = 2 * depth / (innerWidth * camera.projectionMatrix.elements[0]);
    };
    group.add(obj);
    items.push(obj);
  }
  // declutter priority: roof labels (with kWp) first, then the order of site.LABELS
  const ranked = items.slice().sort((a,b) => b.userData.priority - a.userData.priority);
  const labels = {
    group, items, activeView: null,
    setSolarVisible(on) {
      for (const item of items) {
        if (item.userData.kind === 'equipment') item.visible = on;
        if (item.userData.kind === 'roof') {
          const detail = item.element.querySelector('.lbl-sub');
          if (detail) detail.hidden = !on;
        }
      }
    },
    setVisible(v) { group.visible = v; for (const o of items) o.element.style.display = v ? '' : 'none'; },
    /** Hide labels behind a building and those that overlap a higher-priority one on screen (call after the label render). */
    declutter() {
      if (!group.visible) return;
      // UI chrome (side panel / phone sheet, view bar, brand card, compass) counts as occupied:
      // labels under it are hidden instead of peeking out half-clipped
      const kept = [];
      const obstacles = [];
      for (const sel of ['#panel', '#panelOpen', '#viewbar', '#brand', '#brandOpen', '#bottomOpen', '#compass', '#legendFloat', '#infocard', '#scalebar.show', '#gestureHint', '#attrib', '#measureHint', '#toasts']) {
        const e = document.querySelector(sel);
        if (!e) continue;
        const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = e.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight) obstacles.push(r);
      }
      const rectangles = ranked.map(o => o.element.getBoundingClientRect());
      for (const [index,o] of ranked.entries()) {
        const el = o.element;
        if (el.style.display === 'none') { el.classList.remove('lbl-hidden'); continue; }
        const box = rectangles[index];
        if (!box.width) continue;
        const ownView = o.userData.view === labels.activeView;
        const distant = o.userData.distant || viewer && occluded(viewer, o.position) || phone && !o.userData.priority && !ownView && !(o.userData.metresPerPixel < .21);
        const originalLeft = box.left - (o.userData.nudge || 0);
        const room = Math.floor(box.width / 2) - 6;
        const offsets = o.userData.priority ? [0, -16, 16, -room, room] : [0];
        let hit = true;
        if (!distant) for (const dx of offsets) {
          const r = {left:originalLeft+dx, right:originalLeft+dx+box.width, top:box.top, bottom:box.bottom};
          if (r.left < 2 || r.right > innerWidth-2 || r.top < 0 || r.bottom > innerHeight) continue;
          if (kept.some(k => r.left < k.right+4 && r.right > k.left-4 && r.top < k.bottom+2 && r.bottom > k.top-2)) continue;
          if (obstacles.some(k => r.left < k.right && r.right > k.left && r.top < k.bottom && r.bottom > k.top)) continue;
          if (dx !== (o.userData.nudge || 0)) {
            o.userData.nudge = dx;
            el.style.setProperty('--label-shift', dx+'px');
          }
          kept.push(r);
          hit = false;
          break;
        }
        el.classList.toggle('lbl-hidden', hit);
        el.inert = hit;
      }
    },
  };
  if (phone) mobileLabels.set(group, labels.declutter);
  return labels;
}
