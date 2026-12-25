// ============================================================================
//  Compass rose and scale bar (scale bar: orthographic views only).
// ============================================================================
/** Compass: rotates so the N needle points to geographic north on screen. */
export function createCompass(el, onClick) {
  el.innerHTML = `
  <svg viewBox="-50 -50 100 100" aria-label="Compass">
    <circle r="46" class="cp-ring"/>
    <g class="cp-rose">
      <g class="cp-ticks">${Array.from({ length: 24 }, (_, i) => {
        if (i % 6 === 0) return '';
        const a = i * 15 * Math.PI / 180, r1 = i % 3 === 0 ? 36 : 39, r2 = 43;
        return `<line x1="${(Math.sin(a) * r1).toFixed(2)}" y1="${(-Math.cos(a) * r1).toFixed(2)}" x2="${(Math.sin(a) * r2).toFixed(2)}" y2="${(-Math.cos(a) * r2).toFixed(2)}"/>`;
      }).join('')}</g>
      <path d="M0,-26 L6,0 L0,4 L-6,0 Z" class="cp-n"/>
      <path d="M0,26 L6,0 L0,-4 L-6,0 Z" class="cp-s"/>
      <circle r="2.2" class="cp-hub"/>
      <text x="0" y="-36" class="cp-lbl cp-lbl-n">N</text>
      <text x="36" y="0" class="cp-lbl">E</text>
      <text x="0" y="36" class="cp-lbl">S</text>
      <text x="-36" y="0" class="cp-lbl">W</text>
    </g>
  </svg>`;
  const rose = el.querySelector('.cp-rose');
  // keep letters upright
  const letters = [...el.querySelectorAll('.cp-lbl')];
  el.title = 'Compass — click for plan view (north up)';
  el.addEventListener('click', () => onClick && onClick());
  let last = null;
  return {
    update(headingDeg) {
      const r = Math.round(-headingDeg * 10) / 10;
      if (r === last) return; last = r;
      rose.setAttribute('transform', `rotate(${r})`);
      for (const t of letters) {
        const x = +t.getAttribute('x'), y = +t.getAttribute('y');
        t.setAttribute('transform', `rotate(${-r} ${x} ${y})`);
      }
    },
  };
}

const NICE = [0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500];
export function createScaleBar(el) {
  el.innerHTML = '<div class="sb-bar"><i></i><i></i></div><div class="sb-txt"></div>';
  const bar = el.querySelector('.sb-bar'), txt = el.querySelector('.sb-txt');
  let lastKey = '';
  return {
    update(metresPerPx, visible) {
      el.classList.toggle('show', !!visible);
      if (!visible || !(metresPerPx > 0)) return;
      const maxPx = 150;
      let L = NICE[0];
      for (const n of NICE) if (n / metresPerPx <= maxPx) L = n;
      const px = Math.round(L / metresPerPx);
      const key = `${L}|${px}`;
      if (key === lastKey) return; lastKey = key;
      bar.style.width = `${px}px`;
      txt.textContent = `${L} m  ·  ${(L / 0.3048).toFixed(L < 5 ? 1 : 0)} ft`;
    },
  };
}
