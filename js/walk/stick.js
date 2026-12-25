// The capture zone stays put. Only its visual centre follows the landing point.
export function createStick({ root, label, onChange }) {
  const element = document.createElement('div');
  element.className = 'fw-stick';
  element.setAttribute('role', 'group');
  element.setAttribute('aria-label', label);
  const ring = document.createElement('div');
  ring.className = 'fw-ring';
  const knob = document.createElement('div');
  knob.className = 'fw-knob';
  ring.append(knob);
  element.append(ring);
  root.append(element);

  let id = null, x = 0, y = 0, cx, cy, radius;
  function reset() {
    const old = id;
    id = null;
    if (old !== null && element.hasPointerCapture(old)) element.releasePointerCapture(old);
    ring.style.transform = knob.style.transform = '';
    ring.classList.remove('fw-fast');
    x = y = 0;
    if (old !== null) onChange();
  }
  function down(e) {
    if (element.hidden || id !== null || e.button !== 0) return;
    const zone = element.getBoundingClientRect();
    const viewport = root.getBoundingClientRect();
    radius = ring.offsetWidth / 2;
    cx = Math.max(viewport.left + radius, Math.min(viewport.right - radius, e.clientX));
    cy = Math.max(viewport.top + radius, Math.min(viewport.bottom - radius, e.clientY));
    ring.style.transform = `translate(${cx - zone.left - zone.width / 2}px,${cy - zone.top - zone.height / 2}px)`;
    id = e.pointerId;
    element.setPointerCapture(id);
    e.preventDefault();
    move(e);
  }
  function move(e) {
    if (e.pointerId !== id) return;
    const dx = (e.clientX - cx) / radius, dy = (cy - e.clientY) / radius;
    const length = Math.hypot(dx, dy);
    const travel = Math.min(1.3, length);
    const output = travel > 1 ? travel : Math.max(0, (travel - .08) / .92);
    const ux = length ? dx / length : 0, uy = length ? dy / length : 0;
    x = ux * output;
    y = uy * output;
    knob.style.transform = `translate(${ux * travel * radius}px,${-uy * travel * radius}px)`;
    ring.classList.toggle('fw-fast', travel > 1.05);
    onChange();
  }
  function release(e) { if (e.pointerId === id) reset(); }
  const listeners = new AbortController();
  const opts = { signal: listeners.signal };
  element.addEventListener('pointerdown', down, opts);
  element.addEventListener('pointermove', move, opts);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(type, release, opts);
  return {
    element, get x() { return x; }, get y() { return y; }, get active() { return id !== null; },
    reset,
    setVisible(on) { if (!on) reset(); element.hidden = !on; },
    dispose() { reset(); listeners.abort(); element.remove(); },
  };
}
