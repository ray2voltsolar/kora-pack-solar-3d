// ============================================================================
//  UI: panel tabs (summary, sun & shade, views, layers, tools), view bar,
//  loader, toasts, tooltip, info card, legends. Pure DOM, no framework.
// ============================================================================
import { formatIN, shadingPercent, lakhWords, facing, MONTHS, fmtMinutes, escapeHtml } from './format.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const ICON = {
  play: '<svg viewBox="0 0 24 24" class="ic"><path d="M8 5.5v13l10.5-6.5L8 5.5Z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 24 24" class="ic"><path d="M8 5.5v13M16 5.5v13" stroke-width="3"/></svg>',
  camera: '<svg viewBox="0 0 24 24" class="ic"><path d="M4 8h3l2-2.5h6L17 8h3v11H4V8Z"/><circle cx="12" cy="13.2" r="3.6"/></svg>',
  ruler: '<svg viewBox="0 0 24 24" class="ic"><path d="m3.5 16.5 13-13 4 4-13 13-4-4Z"/><path d="m7 13 2 2M10 10l2 2M13 7l2 2"/></svg>',
  full: '<svg viewBox="0 0 24 24" class="ic"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  reset: '<svg viewBox="0 0 24 24" class="ic"><path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/></svg>',
  cube: '<svg viewBox="0 0 24 24" class="ic"><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/></svg>',
  plan: '<svg viewBox="0 0 24 24" class="ic"><rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 11h9V4M13 15h7"/></svg>',
  roof: '<svg viewBox="0 0 24 24" class="ic"><path d="m3 12 9-7 9 7"/><path d="M6 10v9h12v-9"/></svg>',
  walk: '<svg viewBox="0 0 24 24" class="ic"><circle cx="13" cy="4.8" r="1.9"/><path d="m9.2 21 2.4-6.2-2.3-2.4.9-4.6 3-.6 1.7 3.1 3 1.2M11.6 14.8l3 2.4.9 3.8M10.2 7.8 7.4 9.6l-.6 3.2"/></svg>',
  route: '<svg viewBox="0 0 24 24" class="ic"><circle cx="6" cy="18.5" r="2"/><circle cx="18" cy="5.5" r="2"/><path d="M8 18.5h7a3.3 3.3 0 0 0 0-6.6H9a3.3 3.3 0 0 1 0-6.5h7"/></svg>',
  drone: '<svg viewBox="0 0 24 24" class="ic"><circle cx="12" cy="12" r="2.2"/><path d="M12 3.5a8.5 8.5 0 1 1-8.1 5.9"/><path d="m3.2 6.2.7 3.2 3.1-.9"/></svg>',
  close: '<svg viewBox="0 0 24 24" class="ic"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  modules: '<svg viewBox="0 0 24 24" class="ic"><path d="M4 18 7 6h10l3 12H4Z"/><path d="M10 6l-1 12M14 6l1 12M5.5 12h13"/></svg>',
  tag: '<svg viewBox="0 0 24 24" class="ic"><path d="M3.5 12.5V4h8.5l8.5 8.5-8 8-9-8Z"/><circle cx="8" cy="8.5" r="1.4"/></svg>',
  globe: '<svg viewBox="0 0 24 24" class="ic"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5S9.5 6.1 12 3.5Z"/></svg>',
  tree: '<svg viewBox="0 0 24 24" class="ic"><path d="M12 21v-6"/><path d="M12 3c3.5 0 6 2.6 6 5.8 0 3.4-2.8 6.2-6 6.2s-6-2.8-6-6.2C6 5.6 8.5 3 12 3Z"/></svg>',
  car: '<svg viewBox="0 0 24 24" class="ic"><path d="M4 16v-3.5L6 8h12l2 4.5V16H4Z"/><circle cx="7.5" cy="16.5" r="1.8"/><circle cx="16.5" cy="16.5" r="1.8"/></svg>',
  sunpath: '<svg viewBox="0 0 24 24" class="ic"><path d="M3 19c2-8 5.5-12 9-12s7 4 9 12"/><circle cx="12" cy="7" r="2.2"/><path d="M2.5 19h19"/></svg>',
  shadow: '<svg viewBox="0 0 24 24" class="ic"><path d="M6 15V6h7v9"/><path d="M6 15h7l7 4H10L6 15Z" fill="currentColor" opacity=".35"/></svg>',
  compass: '<svg viewBox="0 0 24 24" class="ic"><circle cx="12" cy="12" r="8.5"/><path d="m14.8 9.2-1.6 4-4 1.6 1.6-4 4-1.6Z"/></svg>',
};

export function createUI({ site, summary, views, handlers }) {
  const H = handlers;
  const ui = {};
  const P = site.PROJECT;

  // ---------------- Header
  $('#brCustomer').textContent = P.customer;
  $('#brLocation').textContent = P.subtitle;
  $('#brLocation').title = P.address;
  $('#brSystem').textContent = P.systemLabel;
  $('#phoneSystem').textContent = P.systemLabel;
  $('#siteAddress').textContent = P.address;
  $('.ld-title').textContent = P.customer;
  $('.ld-sub').textContent = `${P.systemLabel} · ${P.subtitle}`;
  $('.ld-by b').textContent = P.preparedBy;
  document.title = `${P.customer}: rooftop solar, 3D model`;
  const syncHeaderHeight = () => document.body.style.setProperty('--card-top',
    document.body.classList.contains('brand-collapsed') ? '72px' : `${$('#brand').getBoundingClientRect().bottom + 10}px`);
  syncHeaderHeight();
  new ResizeObserver(syncHeaderHeight).observe($('#brand'));

  // ---------------- Loader
  ui.setLoading = (pct, text) => {
    $('#ldFill').style.width = `${Math.max(3, Math.min(100, pct))}%`;
    if (text) $('#ldStep').textContent = text;
  };
  ui.hideLoader = () => { $('#loader').classList.add('done'); };
  let hintShown = false;
  ui.showGestureHint = () => {
    if (hintShown) return;
    hintShown = true;
    try {
      if (sessionStorage.getItem('r2v.gestureHint')) return;
      sessionStorage.setItem('r2v.gestureHint', '1');
    } catch { /* Storage may be unavailable in an in-app browser. */ }
    const hint = $('#gestureHint');
    hint.textContent = matchMedia('(pointer: coarse)').matches
      ? 'Drag to rotate · pinch to zoom' : 'Drag to rotate · scroll to zoom';
    hint.hidden = false;
    const view = $('#viewport');
    const dismiss = () => {
      clearTimeout(timer);
      hint.classList.add('fading');
      setTimeout(() => { hint.hidden = true; }, 200);
      view.removeEventListener('pointerdown', dismiss, true);
      view.removeEventListener('wheel', dismiss, true);
    };
    const timer = setTimeout(dismiss, 6000);
    view.addEventListener('pointerdown', dismiss, true);
    view.addEventListener('wheel', dismiss, {capture:true, passive:true});
  };
  const paused = $('#contextLost');
  paused.addEventListener('cancel', e => e.preventDefault());
  paused.addEventListener('keydown', e => e.stopPropagation());
  ui.showContextLost = onReload => {
    $('#reload3d').onclick = () => onReload();
    if (!paused.open) paused.showModal();
  };
  ui.hideContextLost = () => { if (paused.open) paused.close(); };

  // ---------------- Toasts
  ui.toast = (msg, type = 'info', ms = 4200) => {
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 350); }, ms);
  };

  // ---------------- Tabs / panel
  const panel = $('#panel');
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
  const sheetLayout = matchMedia('(max-width: 760px) and (orientation: portrait)');
  const grip = $('#sheetGrip');
  $('#sheetHeadline').textContent = `${formatIN(summary.kwp, 2)} kWp · ${formatIN(summary.modules)} modules · ${formatIN(summary.acKw)} kW AC`;
  function setTab(name) {
    $$('.tabs [data-tab]').forEach(b => {
      const active = b.dataset.tab === name;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    $$('.tab-pane').forEach((p) => p.classList.toggle('active', p.dataset.pane === name));
    ui.activeTab = name;
    $('#panelBody').scrollTop = 0;
  }
  let level = 0;
  function setLevel(next) {
    level = next;
    const c = level === 0;
    document.body.dataset.sheet = ['closed', 'half', 'full'][level];
    document.body.style.removeProperty('--sheet-live');
    panel.classList.toggle('collapsed', c);
    document.body.classList.toggle('panel-collapsed', c);
    grip.setAttribute('aria-expanded', String(!c));
    $('#panelBody').inert = c;
    $('.tabs').inert = c && !sheetLayout.matches;       // portrait phone: the tabs are the bottom navigation, always in reach
    H.onPanelChange && H.onPanelChange();
  }
  const setCollapsed = c => setLevel(c ? 0 : level || 1);
  ui.setCollapsed = setCollapsed;
  ui.isCollapsed = () => panel.classList.contains('collapsed');
  $$('.tabs [data-tab]').forEach((b) => b.addEventListener('click', () => {
    const again = b.dataset.tab === ui.activeTab;
    setTab(b.dataset.tab);
    if (sheetLayout.matches && (ui.isCollapsed() || again)) setCollapsed(!ui.isCollapsed());      // tap opens, a second tap closes
  }));
  ui.activeTab = 'summary';
  // The title card and the bottom controls can each be put away; the choice is remembered on this device.
  const pref = {
    get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } },
  };
  function setBrandCollapsed(c, persist = true) {
    document.body.classList.toggle('brand-collapsed', c);
    $('#brand').inert = c && !sheetLayout.matches;
    if (persist) pref.set('r2v.card', c ? 'hidden' : 'shown');
    syncHeaderHeight();
  }
  function setBottomHidden(h, persist = true) {
    document.body.classList.toggle('bottom-hidden', h);
    $('#viewbar').inert = h;
    panel.inert = h && sheetLayout.matches;
    if (persist) pref.set('r2v.bottom', h ? 'hidden' : 'shown');
    H.onPanelChange && H.onPanelChange();
  }
  ui.setBrandCollapsed = setBrandCollapsed;
  ui.setBottomHidden = setBottomHidden;
  ui.isBottomHidden = () => document.body.classList.contains('bottom-hidden');
  $('#brandCollapse').addEventListener('click', () => setBrandCollapsed(true));
  $('#brandOpen').addEventListener('click', () => setBrandCollapsed(false));
  $('#bottomOpen').addEventListener('click', () => setBottomHidden(false));
  // phones (and any phone-sized layout) start with the title card put away so the model has the screen
  const compactLayout = matchMedia('(max-width: 760px) and (orientation: portrait), (max-height: 500px) and (orientation: landscape)');
  { const saved = pref.get('r2v.card'); setBrandCollapsed(saved ? saved === 'hidden' : phone || compactLayout.matches, false); }
  if (pref.get('r2v.bottom') === 'hidden') setBottomHidden(true, false);
  // desktop: the chevron slides the side panel away to the right; phone: it puts the whole bottom sheet away
  $('#panelCollapse').addEventListener('click', () => (sheetLayout.matches ? setBottomHidden(true) : setCollapsed(true)));
  $('#panelOpen').addEventListener('click', () => setCollapsed(false));
  let drag = null, suppressClick = false;
  grip.addEventListener('pointerdown', e => {
    if (drag || e.button !== 0) return;
    suppressClick = false;
    drag = {id:e.pointerId, y:e.clientY, height:panel.offsetHeight, moved:false};
    if (e.isTrusted) grip.setPointerCapture(e.pointerId);
  });
  grip.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    const delta = drag.y - e.clientY;
    if (!drag.moved && Math.abs(delta) < 5) return;
    drag.moved = true;
    document.body.classList.add('sheet-dragging');
    document.body.style.setProperty('--sheet-live', `${drag.height + delta}px`);
  });
  function release(e) {
    if (!drag || drag.id !== e.pointerId) return;
    const delta = drag.y - e.clientY;
    suppressClick = drag.moved;
    const height = panel.offsetHeight;
    drag = null;
    document.body.classList.remove('sheet-dragging');
    let next = level;
    if (e.type === 'pointerup' && Math.abs(delta) > 20) {
      const rest = [74, innerHeight * .5, innerHeight - 110];      // closed, half, full (app.css)
      const near = rest.reduce((best, h, i) => (Math.abs(h - height) < Math.abs(rest[best] - height) ? i : best), 0);
      next = delta > 0 ? Math.max(near, level + 1) : Math.min(near, level - 1);
    }
    setLevel(Math.max(0, Math.min(2, next)));
  }
  grip.addEventListener('pointerup', release);
  grip.addEventListener('pointercancel', release);
  grip.addEventListener('lostpointercapture', release);
  grip.addEventListener('click', e => {
    if (!suppressClick || e.detail === 0) setCollapsed(!ui.isCollapsed());
    suppressClick = false;
  });
  ui.togglePanel = () => setCollapsed(!ui.isCollapsed());
  ui.setTab = setTab;
  // Panel offset for the 3D view (desktop: shift the scene centre left of the panel)
  ui.panelOffsetPx = () => {
    if (sheetLayout.matches || ui.isCollapsed()) return 0;
    if (document.body.classList.contains('clean')) return 0;
    // The panel may still be translated offscreen at the start of its opening animation.
    return panel.offsetWidth + (parseFloat(getComputedStyle(panel).right) || 0);
  };
  // Read the actual strip so safe areas, rotation and an in-progress drag follow CSS.
  ui.panelOffsetY = () => {
    if ((!phone && !sheetLayout.matches) || document.body.classList.contains('clean') || ui.isBottomHidden()) return 0;
    if (!sheetLayout.matches && !ui.isCollapsed()) return 0; // chips are docked under the side panel
    return Math.max(0, innerHeight - $('#viewbar').getBoundingClientRect().top);
  };
  // phones (portrait sheet) and short landscape screens (phone rotated, ≤ 500 px high) start with the panel collapsed
  setCollapsed(phone || sheetLayout.matches || matchMedia('(max-height: 500px) and (orientation: landscape)').matches);
  new ResizeObserver(() => H.onPanelChange?.()).observe(panel);
  sheetLayout.addEventListener('change', () => { setLevel(level); $('#brand').inert = document.body.classList.contains('brand-collapsed') && !sheetLayout.matches; panel.inert = ui.isBottomHidden() && sheetLayout.matches; });
  // keep pointer/wheel events inside the panel from reaching the canvas
  for (const el of [panel, $('#viewbar'), $('#brand'), $('#infocard'), $('#legendFloat')]) {
    el.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  }

  // ---------------- SUMMARY
  {
    const s = summary, basis = site.ENERGY_BASIS, plant = site.PROPOSAL, B = site.BUILDING;
    const rows = Object.entries(s.perPlane).map(([id, plane]) => `<tbody class="clickable" data-roof="${id}">
        <tr><th colspan="4" scope="rowgroup"><i style="background:${site.PLANE_COLORS[id]}"></i><button class="table-link">${escapeHtml(site.BLOCKS[id].name)}</button><small>${facing(s.azimuthDeg[id])} (${Math.round(s.azimuthDeg[id])}°), tilt ${site.BLOCKS[id].tiltDeg.toFixed(1)}°</small></th></tr>
        <tr><td>${formatIN(plane.modules)}</td><td>${formatIN(plane.kwp, 2)}</td><td>${plane.strings}</td><td>${formatIN(plane.annualKwh)}</td></tr></tbody>`).join('');
    const specs = pairs => '<dl class="design-data">' + pairs.map(([k,v]) =>
      `<dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd>`).join('') + '</dl>';
    const list = items => `<ul>${items.map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ul>`;
    const lengths = [...new Set(site.STRINGS.map(st => st.modules))].sort((a, b) => b - a);
    const unitValues = key => [...new Set(site.INVERTERS.map(unit => unit[key]))].sort((a, b) => a - b);
    const perUnit = unitValues('strings'), inputs = unitValues('mppts');
    const tilts = [...new Set(Object.values(site.BLOCKS).map(b => b.tiltDeg.toFixed(1)))].sort((a, b) => b - a);
    const precision = site.ROOF_TRACE_META.precisionM;
    $('#paneSummary').innerHTML = `
      <div class="summary-site"><strong>${escapeHtml(P.customer)}</strong><span>${escapeHtml(P.systemLabel)}</span><span>${escapeHtml(P.subtitle)}</span><span>Indicative site model, prepared by ${escapeHtml(P.preparedBy)}</span><span id="summarySun"></span></div>
      <div class="hero">
        <div class="kpi primary"><div class="k">Installed DC capacity</div><div class="v">${formatIN(s.kwp, 2)}<small>kWp</small></div><div class="k">${formatIN(s.modules)} modules × ${site.MODULE.wp} Wp</div></div>
        <div class="kpi energy-kpi"><div class="k">Estimated generation, year 1, after shading</div><div class="v">${formatIN(s.annualKwh)}<small>kWh</small></div><div class="k">${lakhWords(s.annualKwh)} units · ${formatIN(s.specificYield)} kWh/kWp</div></div>
        <div class="kpi"><div class="v">${formatIN(s.acKw)}<small>kW</small></div><div class="k">Inverter AC capacity</div></div>
        <div class="kpi"><div class="v">${formatIN(s.co2TonnesPerYear)}<small>t/yr</small></div><div class="k">Estimated CO₂ avoided, at ${basis.gridEmissionFactor} kg/kWh</div></div>
      </div>
      <h2 class="sec">Roof planes</h2>
      <table class="tbl" id="roofTable"><thead><tr><th>Modules</th><th>kWp</th><th>Strings</th><th>kWh, year 1 (est.)</th></tr></thead>${rows}
        <tfoot><tr><th colspan="4" scope="rowgroup">Total</th></tr><tr><td>${formatIN(s.modules)}</td><td>${formatIN(s.kwp, 2)}</td><td>${s.strings}</td><td>${formatIN(s.annualKwh)}</td></tr></tfoot></table>
      <h2 class="sec">Estimated monthly generation, year 1</h2>
      <div class="chart" id="monthlyChart"></div>
      <p class="note">Values in thousand kWh. ${escapeHtml(basis.note)}</p>
      <h2 class="sec">Plant design</h2>
      ${specs([
        ['Module', site.MODULE.label], ['Mounting', site.MOUNTING.label],
        ['Tilt', `${tilts.join('°, ')}° (parallel to each roof)`],
        ['Inverters', plant.inverter], ['Strings', `${s.strings} strings of ${lengths.join(' or ')} modules; each inverter takes ${perUnit.join(' or ')} strings on ${inputs.join(' or ')} MPPT inputs`],
        ['DC-to-AC ratio', s.dcAcRatio.toFixed(2)], ['String voltage', `Voc ${Math.round(s.vocColdV)} V at ${site.CONFIG.siteMinTempC} °C (inverter limit ${formatIN(s.inverterMaxDcV)} V)`]
      ])}
      <h2 class="sec">Balance of system</h2>
      ${specs([['DC cable', plant.dcCable], ['AC cable', plant.acCable], ['Earthing', plant.earthing],
        ['Lightning protection', plant.lightning], ['Monitoring', plant.monitoring], ['Safety', plant.safety]])}
      <h2 class="sec">Estimated generation over ${s.projectionYears} years</h2>
      ${specs([['Total', `${formatIN(s.lifetimeKwh)} kWh · ${lakhWords(s.lifetimeKwh)} units`],
        ['Year ' + s.projectionYears, formatIN(s.yearNKwh) + ' kWh'], ['Degradation', s.degradationPctPerYear.toFixed(2) + ' % a year from year 2'],
        ['Capacity factor', s.capacityFactorPct.toFixed(1) + ' %']])}
      ${Number.isFinite(s.shadingLossPct) ? `<h2 class="sec">Shading</h2><p class="note">Energy lost to near shading, string by string: ${shadingPercent(s.shadingLossPct)} of the year (estimate). Of this, shadows in direct sunlight take ${shadingPercent(site.LAYOUT.shading.direct.electricalLossPct)}, and the part of the sky hidden by walls, roofs, the chimney and trees takes ${shadingPercent(site.LAYOUT.shading.diffuse.electricalLossPct)}. This loss is deducted in the generation figures above (before shading: ${formatIN(s.before.annualKwh)} kWh).</p>` : ''}
      <details class="disc" id="basis"><summary>Basis and assumptions</summary>
        <h3>Measured</h3>
        ${list([
          `Roof outlines and skylights: traced from 2026 satellite imagery and cross-checked on a second image. The roof edges agree within ${precision} m.`,
          `Main shed: eave height ${B.eaveZ.toFixed(1)} m, ridge height ${B.ridgeZ.toFixed(1)} m and roof pitch 1 in ${Math.round(1 / B.roof.pitchRatio)}, from the drone views.`])}
        <h3>Assumed or estimated</h3>
        ${list([
          'Elevations and roof pitch of the south extension and of the front building, which were built after the site video.',
          'Heights of the trees, the chimney and the water tower.',
          'Positions of the inverter stations, cable routes, lightning arresters, earth pits, water points and the access ladder.',
          `Energy: long-term satellite-derived irradiance, performance ratio ${basis.performanceRatio}, no bifacial gain.`,
          'Depth of the module frame.'])}
        <p>All of these are to be confirmed by a site survey and a structural check of the roofs.</p>
      </details>`;
    $$('#roofTable [data-roof]').forEach(tr => tr.addEventListener('click', () => H.onView('plane' + tr.dataset.roof)));
    renderMonthlyChart($('#monthlyChart'), s.monthlyKwh);
  }

  // ---------------- SUN & SHADE
  {
    $('#paneSun').innerHTML = `
      <h2 class="sec">Date &amp; time (IST)</h2>
      <div class="row"><div class="time-big grow" id="timeBig">10:00<small>IST</small></div>
        <input type="date" id="dateIn" aria-label="Date"></div>
      <input type="range" id="timeIn" min="330" max="1140" step="5" value="600" aria-label="Time of day">
      <div class="ticks"><span>05:30</span><span>09:00</span><span>12:30</span><span>16:00</span><span>19:00</span></div>
      <div class="row" style="margin-top:10px">
        <button class="btn primary" id="playBtn" title="Play / pause the day (Space)">${ICON.play}<span>Play day</span></button>
        <select id="speedIn" title="Animation speed" aria-label="Animation speed">
          <option value="15">15 min/s</option><option value="30" selected>30 min/s</option><option value="60">1 h/s</option><option value="120">2 h/s</option>
        </select>
        <button class="btn sm" id="nowBtn" title="Current date & time">Now</button>
      </div>
      <div class="chips" style="margin-top:10px" id="quickDates">
        ${[[12,9],[12,12],[12,15],[3,12],[6,12]].map(([month,hour]) => `<button class="chip-btn" data-md="${month}-21-${hour}">21 ${MONTHS[month-1].slice(0,3)} <small>${String(hour).padStart(2,'0')}:00</small></button>`).join('')}
      </div>
      <div class="readout">
        <div><span>Azimuth</span><b id="roAz">–</b></div>
        <div><span>Elevation</span><b id="roEl">–</b></div>
        <div><span>Day length</span><b id="roLen">–</b></div>
        <div><span>Sunrise</span><b id="roRise">–</b></div>
        <div><span>Solar noon</span><b id="roNoon">–</b></div>
        <div><span>Sunset</span><b id="roSet">–</b></div>
      </div>

      <h2 class="sec">In-browser shade analysis</h2>
      <p class="note" style="margin:0 0 9px">Estimates how much direct sunlight and sky light each module loses to the front wall, the neighbouring roofs, the chimney, the water tower and the trees.</p>
      <div class="btn-grid">
        <button class="btn" id="shadeDay">Analyse this day</button>
        <button class="btn" id="shadeYear">Analyse full year</button>
      </div>
      <div id="shadeRun" hidden style="margin-top:10px">
        <div class="shade-status"><span id="shadeLbl">Analysing…</span><span id="shadePct">0%</span></div>
        <div class="progress"><i id="shadeBar"></i></div>
        <div class="row" style="margin-top:8px;justify-content:flex-end"><button class="btn sm" id="shadeCancel">Cancel</button></div>
      </div>
      <div id="shadeRes" hidden></div>
    `;
    const dateIn = $('#dateIn'), timeIn = $('#timeIn');
    dateIn.addEventListener('change', () => {
      const [y, m, d] = dateIn.value.split('-').map(Number);
      if (y && m && d) H.onDate(y, m, d);
    });
    timeIn.addEventListener('input', () => H.onTime(+timeIn.value));
    $('#playBtn').addEventListener('click', () => H.onPlay());
    $('#speedIn').addEventListener('change', () => H.onSpeed(+$('#speedIn').value));
    $('#nowBtn').addEventListener('click', () => H.onNow());
    $$('#quickDates [data-md]').forEach((b) => b.addEventListener('click', () => {
      const [m, d, hour] = b.dataset.md.split('-').map(Number); H.onQuickDate(m, d, hour);
    }));
    $('#shadeDay').addEventListener('click', () => H.onShade('day'));
    $('#shadeYear').addEventListener('click', () => H.onShade('year'));
    $('#shadeCancel').addEventListener('click', () => H.onShadeCancel());
  }
  ui.setDate = (y, m, d) => {
    $('#dateIn').value = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  };
  ui.setTime = (min) => {
    const [,month,day] = $('#dateIn').value.split('-').map(Number);
    $$('#quickDates [data-md]').forEach(b => b.classList.toggle('on', b.dataset.md === `${month}-${day}-${min/60}`));
    const ti = $('#timeIn');
    if (+ti.value !== min) ti.value = min;
    $('#timeBig').innerHTML = `${fmtMinutes(min)}<small>IST</small>`;
    const pct = ((min - 330) / (1140 - 330)) * 100;
    ti.style.setProperty('--track', `linear-gradient(90deg, var(--accent) ${pct}%, rgba(255,255,255,.14) ${pct}%)`);
  };
  ui.setSunReadout = (r) => {
    $('#roAz').textContent = `${r.azimuth.toFixed(1)}°`;
    $('#roEl').textContent = `${r.elevation.toFixed(1)}°`;
    $('#roRise').textContent = r.sunrise; $('#roSet').textContent = r.sunset; $('#roNoon').textContent = r.noon;
    $('#roLen').textContent = r.dayLength;
    const chip = $('#sunChip');
    chip.classList.toggle('night', r.elevation < 0);
    $('#sunChipText').textContent = `${r.dateLabel} · ${r.timeLabel} IST · ` +
      (r.elevation < -0.8 ? 'Sun below horizon' : `Sun ${r.azimuth.toFixed(0)}° az, ${r.elevation.toFixed(0)}° el`);
    $('#summarySun').textContent = $('#sunChipText').textContent;
  };
  ui.setPlaying = (p) => {
    const b = $('#playBtn');
    b.innerHTML = p ? `${ICON.pause}<span>Pause</span>` : `${ICON.play}<span>Play day</span>`;
    b.classList.toggle('primary', !p); b.classList.toggle('on', p);
  };

  // shade analysis UI
  ui.shade = {
    setAvailable(ok) {
      ui.shade.available = ok;
      for (const id of ['#shadeDay', '#shadeYear']) $(id).classList.toggle('unavail', !ok);
    },
    start(kind, dateLabel) {
      $('#shadeRun').hidden = false;
      $('#shadeLbl').textContent = kind === 'year' ? 'Analysing full year (21st of each month)…' : `Analysing ${dateLabel}…`;
      $('#shadeDay').disabled = true; $('#shadeYear').disabled = true;
      ui.shade.progress(0);
    },
    progress(p) {
      const pct = Math.round(p * 100);
      $('#shadeBar').style.width = `${pct}%`; $('#shadePct').textContent = `${pct}%`;
    },
    end() {
      $('#shadeRun').hidden = true;
      $('#shadeDay').disabled = false; $('#shadeYear').disabled = false;
    },
    showResult(html) {
      const el = $('#shadeRes'); el.hidden = false; el.innerHTML = html;
      $$('[data-mod]', el).forEach((li) => li.addEventListener('click', () => H.onModuleFocus(+li.dataset.mod)));
      const clr = $('#shadeClear', el); if (clr) clr.addEventListener('click', () => H.onShadeClear());
    },
    clear() { const el = $('#shadeRes'); el.hidden = true; el.innerHTML = ''; },
  };

  // ---------------- VIEWS (pane + bar)
  {
    const groups = [
      ['main', 'Site'], ['roof', 'Buildings'], ['plane', 'Roof planes'], ['detail', 'Equipment and details'], ['photo', 'Site photos'], ['elev', 'Elevations (orthographic)'],
    ];
    const walkButtons = `<button class="btn" data-walk="tour">${ICON.route}<span>Guided tour</span></button>
      <button class="btn" data-walk="free">${ICON.walk}<span>Free walk</span></button>`;
    let html = `<h2 class="sec">Walkthrough</h2><div class="btn-grid">${walkButtons}</div>
      <h2 class="sec">Projection</h2>
      <div class="seg full" id="modeSeg"><button data-mode="persp" class="on">Perspective</button><button data-mode="ortho">Orthographic</button></div>
      <p class="note"><span class="keys-only">Press <span class="kbd">O</span> to toggle. </span>The framing is kept when switching.</p>`;
    for (const [g, title] of groups) {
      html += `<h2 class="sec">${title}</h2><div class="view-list">`;
      for (const [k, v] of Object.entries(views)) {
        if (v.group !== g) continue;
        html += `<button class="view-btn" data-view="${k}" title="${escapeHtml(v.note || v.title || v.label)}"><span>${escapeHtml(v.title || v.label)}</span>${v.key ? `<kbd>${v.key}</kbd>` : ''}</button>`;
      }
      html += '</div>';
    }
    $('#paneViews').innerHTML = html;
    $$('#paneViews [data-view]').forEach((b) => b.addEventListener('click', () => H.onView(b.dataset.view)));
    $('#walkMenu').innerHTML = walkButtons;
    $$('#modeSeg [data-mode]').forEach((b) => b.addEventListener('click', () => H.onMode(b.dataset.mode)));

    const vb = $('#viewbar');
    const ic = { overview: ICON.roof, plan: ICON.plan };
    const short = { mainRoof: 'Main roof', extension: 'South ext.', frontBuilding: 'Front bldg.', inverter: 'Inverters' };
    const name = (k) => views[k].title || views[k].label;
    const item = (k) => `<button class="vb" data-view="${k}" title="${escapeHtml(name(k) + (views[k].key ? ` (${views[k].key})` : ''))}">${ic[k] || ''}<span>${escapeHtml(short[k] || views[k].label)}</span></button>`;
    const pick = (id, label, title, keys) => `<select class="vb" id="${id}" aria-label="${title}"><option value="">${label}</option>
        ${keys.map(k => `<option value="${k}">${escapeHtml(name(k))}</option>`).join('')}</select>`;
    const inGroup = (...groups) => Object.keys(views).filter(k => groups.includes(views[k].group));
    vb.innerHTML = `<div class="vb-row">
      <button class="vb vb-walk" id="vbWalk" title="Walk through the site at eye level (W)" aria-haspopup="menu" aria-expanded="false" aria-controls="walkMenu">${ICON.walk}<span>Walkthrough</span></button>
      <span class="sep"></span>
      <button class="vb" id="vbMode" title="Perspective / orthographic (O)">${ICON.cube}<span>3D</span></button>
      <span class="sep"></span>
      ${['overview', 'plan', 'front', 'east'].map(item).join('')}
      <span class="sep"></span>
      ${['mainRoof', 'extension', 'frontBuilding', 'inverter'].map(item).join('')}
      <span class="sep"></span>
      ${pick('vbPhotos', 'Site photos', 'Views of the site photographs', inGroup('photo'))}
      ${pick('vbMore', 'More', 'More camera views', ['west', 'drone', ...inGroup('plane', 'detail', 'elev').filter(k => k !== 'inverter')])}
      </div>
      <button class="vb vb-hide" id="vbHide" title="Hide this bar" aria-label="Hide the view bar"><svg viewBox="0 0 24 24" class="ic"><path d="m6 9 6 6 6-6"/></svg></button>
    `;
    $$('#viewbar [data-view]').forEach((b) => b.addEventListener('click', () => H.onView(b.dataset.view)));
    for (const id of ['#vbPhotos', '#vbMore']) $(id).addEventListener('change', e => { if (e.target.value) H.onView(e.target.value); });
    $('#vbMode').addEventListener('click', () => H.onMode('toggle'));
    $('#vbHide').addEventListener('click', () => setBottomHidden(true));

    // Walkthrough: the button opens a small chooser above it
    const menu = $('#walkMenu'), opener = $('#vbWalk');
    ui.setWalkMenu = (open) => {
      if (open === !menu.hidden) return;
      menu.hidden = !open;
      opener.setAttribute('aria-expanded', String(open));
      opener.classList.toggle('on', open);
      if (!open) return;
      const b = opener.getBoundingClientRect(), m = menu.getBoundingClientRect();
      menu.style.left = `${Math.max(8, Math.min(innerWidth - m.width - 8, b.left))}px`;
      menu.style.bottom = `${innerHeight - vb.getBoundingClientRect().top + 8}px`;
      $('button', menu).focus({ preventScroll: true });
    };
    ui.walkMenuOpen = () => !menu.hidden;
    opener.addEventListener('click', () => ui.setWalkMenu(menu.hidden));
    addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target) && !opener.contains(e.target)) ui.setWalkMenu(false); }, true);
    addEventListener('resize', () => ui.setWalkMenu(false));
    const row = $('.vb-row', vb);
    // a soft right edge while more chips are waiting to be scrolled into sight
    const edge = () => row.classList.toggle('more', row.scrollWidth - row.clientWidth - row.scrollLeft > 4);
    row.addEventListener('scroll', () => { ui.setWalkMenu(false); edge(); }, { passive: true });
    new ResizeObserver(() => { edge(); revealChip(); }).observe(row);
    $$('[data-walk]').forEach((b) => b.addEventListener('click', () => { ui.setWalkMenu(false); H.onWalk(b.dataset.walk); }));
  }
  /** Bring the chip of the view on screen wholly into the row. */
  function revealChip() {
    const row = $('#viewbar .vb-row'), chip = row && $('.vb.on:not(.vb-walk)', row);
    if (!chip || row.scrollWidth <= row.clientWidth) return;
    const r = row.getBoundingClientRect(), c = chip.getBoundingClientRect();
    const by = c.left < r.left + 4 ? c.left - r.left - 4 : Math.max(0, c.right - r.right + 22);
    if (by) row.scrollLeft += by;
  }
  ui.setActiveView = (name) => {
    for (const id of ['#vbPhotos', '#vbMore']) {
      const list = $(id), known = Array.from(list.options).some(o => o.value === name);
      list.value = known ? name : ''; list.classList.toggle('on', known);
    }
    $$('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === (views[name]?.alias || name)));
    revealChip();
  };
  ui.setMode = (mode) => {
    $$('#modeSeg [data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    const m = $('#vbMode');
    m.innerHTML = mode === 'ortho' ? `${ICON.plan}<span>Ortho</span>` : `${ICON.cube}<span>3D</span>`;
    m.title = mode === 'ortho' ? 'Orthographic — click for perspective (O)' : 'Perspective — click for orthographic (O)';
  };
  ui.setDrone = (on) => { $$('[data-view="drone"]').forEach((b) => b.classList.toggle('on', on)); };

  // ---------------- LAYERS
  const LAYERS = [
    ['modules', 'Solar plant', 'Modules, mounting and electrical equipment', ICON.modules, true],
    ['labels', 'Labels', 'Roof planes, equipment and road', ICON.tag, true],
    ['satellite', 'Satellite imagery', 'Land around the plot', ICON.globe, true],
    ['vegetation', 'Vegetation', 'Trees and palms', ICON.tree, true],
    ['vehicles', 'Vehicles', 'Yard and driveway', ICON.car, true],
    ['context', 'Yard structures', 'Boundary wall, sheds, switchyard', ICON.roof, true],
    ['sunpath', 'Sun path', 'Daily sun arc, hour marks', ICON.sunpath, false],
    ['shadows', 'Shadows', 'Real-time sun shadows', ICON.shadow, true],
    ['compass', 'Compass & scale', 'North arrow & scale bar', ICON.compass, true],
  ];
  {
    $('#paneLayers').innerHTML = `<h2 class="sec">Solar plant</h2><label class="colour-select">Module colour<select id="colorMode"><option value="normal">Normal</option><option value="strings">By string</option><option value="inverters">By inverter</option><option value="planes">By roof plane</option><option value="heatmap">Shading heat map</option></select></label><div id="groupLegend" hidden></div><h2 class="sec">Show / hide</h2>` + LAYERS.map(([k, t, sub, ic, on]) => `
      <label class="toggle" data-layer="${k}"><span class="t-ic">${ic}</span><span class="t-lbl">${t}<small>${sub}</small></span>
        <input type="checkbox" ${on ? 'checked' : ''}><span class="switch"></span></label>`).join('');
    $$('#paneLayers [data-layer]').forEach((l) => {
      const inp = $('input', l);
      inp.addEventListener('change', () => {
        if (l.classList.contains('disabled')) { inp.checked = !inp.checked; return; }
        H.onLayer(l.dataset.layer, inp.checked);
      });
    });
    $('#colorMode').addEventListener('change', e => H.onColorMode(e.target.value));
    $$('#plantSwitch button').forEach(b => b.addEventListener('click', () => H.onLayer('modules', b.dataset.plant === 'on')));
  }
  ui.layerState = k => {
    if (k === 'modules') return $('#plantSwitch [data-plant="on"]').classList.contains('on');
    if (k === 'strings') return $('#colorMode').value === 'strings';
    return !!$('[data-layer="'+k+'"] input')?.checked;
  };
  ui.setLayer = (k, on) => {
    if (k === 'modules') {
      $('[data-layer="modules"] input').checked = on;
      $$('#plantSwitch button').forEach(b => {
        const selected = (b.dataset.plant === 'on') === on;
        b.classList.toggle('on',selected); b.setAttribute('aria-pressed',String(selected));
      });
    } else if (k === 'strings') $('#colorMode').value = on ? 'strings' : 'normal';
    else { const input = $('[data-layer="'+k+'"] input'); if (input) input.checked = on; }
  };
  ui.setLayerAvailable = (k, ok) => {
    const inputs = k === 'modules' ? $$('#plantSwitch button, [data-layer="modules"] input') : k === 'strings' ? [$('#colorMode')] : $$('[data-layer="'+k+'"] input');
    inputs.forEach(input => input.disabled = !ok);
  };
  // One row per plane for the many strings; the inverters fit in two columns.
  const swatch = (color, label) => `<div class="legend-row"><i class="swatch" style="background:${color}"></i><span>${escapeHtml(label)}</span></div>`;
  const LEGENDS = {
    strings: () => ({ title: 'Electrical strings', html: Object.entries(summary.perPlane).map(([id, plane]) =>
      `<div class="legend-row"><b>${plane.strings} strings</b><span>${escapeHtml(site.BLOCKS[id].name)}</span></div>`).join('') + `<p class="note">${summary.strings} strings in all. Neighbouring strings have different colours; select a module to read its string.</p>` }),
    inverters: () => ({ title: 'Inverters', html: `<div class="legend-grid">${site.INVERTERS.map(v => swatch(site.INVERTER_COLORS[v.id], v.id)).join('')}</div>` }),
    planes: () => ({ title: 'Roof planes', html: Object.values(site.BLOCKS).map(b => swatch(site.PLANE_COLORS[b.id], b.name)).join('') }),
  };
  ui.setColorMode = (mode, plantVisible) => {
    $('#colorMode').value = mode;
    const box = $('#groupLegend'), legend = plantVisible && LEGENDS[mode]?.();
    box.hidden = !legend;
    box.innerHTML = legend ? legend.html : '';
    if (legend) {
      $('#legendFloat').innerHTML = `<div class="lf-t">${legend.title}</div>${legend.html}`;
      $('#legendFloat').hidden = false;
    } else ui.hideLegend();
  };

  // ---------------- TOOLS
  {
    $('#paneTools').innerHTML = `
      <h2 class="sec">Tools</h2>
      <div class="btn-grid">
        <button class="btn" id="toolShot" title="Download a high-resolution PNG, up to 2× the window, max ≈ 10 MP (P)">${ICON.camera}<span>Screenshot</span></button>
        <button class="btn" id="toolMeasure" title="Measure a distance (M)">${ICON.ruler}<span>Measure</span></button>
        <button class="btn" id="toolFull" title="Fullscreen (F)">${ICON.full}<span>Fullscreen</span></button>
        <button class="btn" id="toolReset" title="Reset view (R)">${ICON.reset}<span>Reset view</span></button>
      </div>
      <div class="row" style="margin-top:8px"><button class="btn sm grow" id="toolMeasureClear">Clear measurements</button></div>
      <h2 class="sec">Render quality</h2>
      <div class="seg full" id="qualSeg"><button data-q="high">High</button><button data-q="medium">Medium</button><button data-q="low">Low</button></div>
      <p class="note" id="qualNote">High: 4K shadows, ambient occlusion, SMAA. Low suits phones & older laptops.</p>
      <h2 class="sec keys-only">Keyboard</h2>
      <div class="kbd-list keys-only">
        <span class="kbd">0–9</span><span>Camera presets</span><span class="kbd">B</span><span>With plant / bare roof</span>
        <span class="kbd">W</span><span>Walkthrough</span>
        <span class="kbd">O</span><span>Perspective / orthographic</span>
        <span class="kbd">Space</span><span>Play / pause the sun</span>
        <span class="kbd">M</span><span>Measure · <span class="kbd">Esc</span> cancel</span>
        <span class="kbd">L</span><span>Labels on / off</span>
        <span class="kbd">P</span><span>Screenshot</span>
        <span class="kbd">F</span><span>Fullscreen</span>
        <span class="kbd">R</span><span>Reset view</span>
        <span class="kbd">H</span><span>Hide / show panel</span>
      </div>
      <h2 class="sec">Mouse &amp; touch</h2>
      <p class="note" style="margin:0">Left-drag / one finger: orbit · Right-drag / two fingers: pan · Wheel / pinch: zoom to cursor. Hover a module for details, click a roof for its info card.</p>
      <h2 class="sec">Scene</h2>
      <div class="stats" id="stats">–</div>
    `;
    $('#toolShot').addEventListener('click', () => H.onScreenshot());
    $('#toolMeasure').addEventListener('click', () => H.onMeasure());
    $('#toolMeasureClear').addEventListener('click', () => H.onMeasureClear());
    $('#toolFull').addEventListener('click', () => H.onFullscreen());
    $('#toolReset').addEventListener('click', () => H.onReset());
    $$('#qualSeg [data-q]').forEach((b) => b.addEventListener('click', () => H.onQuality(b.dataset.q)));
  }
  ui.setQuality = q => {
    $$('#qualSeg [data-q]').forEach(b => b.classList.toggle('on', b.dataset.q === q));
    $('#qualNote').textContent = q === 'ultra' ? 'Ultra print quality · 8K shadows, high-sample ambient occlusion and SMAA.' : 'High uses 4K shadows, ambient occlusion and SMAA. Low suits phones and older laptops.';
  };
  ui.setMeasureActive = (on) => {
    $('#toolMeasure').classList.toggle('on', on);
    const h = $('#measureHint');
    h.hidden = !on;
    document.body.classList.toggle('measuring', on);
    if (on) {
      const how = matchMedia('(pointer: coarse)').matches ? 'Tap two points on any surface' : 'Click two points on any surface · <span class="kbd">Esc</span> to finish';
      h.innerHTML = `${ICON.ruler}<span>${how}</span><button class="btn sm" id="mhDone">Done</button>`;
      $('#mhDone').addEventListener('click', () => H.onMeasure(false));
    }
  };
  ui.setStats = (txt) => { const s = $('#stats'); if (s && ui.activeTab === 'tools' && !ui.isCollapsed()) s.textContent = txt; };

  // ---------------- Tooltip & info card
  const tip = $('#tooltip');
  ui.showTooltip = (x, y, html) => {
    tip.innerHTML = html; tip.hidden = false;
    const r = tip.getBoundingClientRect();
    let tx = x + 16, ty = y + 16;
    if (tx + r.width > innerWidth - 8) tx = x - r.width - 16;
    if (ty + r.height > innerHeight - 8) ty = y - r.height - 16;
    tip.style.left = `${Math.max(8, tx)}px`; tip.style.top = `${Math.max(8, ty)}px`;
  };
  ui.hideTooltip = () => { tip.hidden = true; };
  const card = $('#infocard');
  ui.showCard = (html) => {
    card.innerHTML = `<button class="close" aria-label="Close" id="cardClose">${ICON.close}</button>${html}`;
    card.hidden = false;
    $('#cardClose').addEventListener('click', () => ui.hideCard());
    $$('[data-view]', card).forEach((b) => b.addEventListener('click', () => H.onView(b.dataset.view)));
  };
  ui.hideCard = () => { card.hidden = true; H.onCardClose && H.onCardClose(); };
  ui.cardOpen = () => !card.hidden;

  // ---------------- Floating legend
  const lf = $('#legendFloat');
  ui.showHeatLegend = (title, sub, opts = {}) => {
    // opts.ticks: fractions shaded at the 5 legend stops (the 3D heat map auto-ranges to the worst module)
    const ticks = Array.isArray(opts.ticks) && opts.ticks.length === 5 ? opts.ticks : [0, 0.25, 0.5, 0.75, 1];
    const grad = Array.isArray(opts.colors) && opts.colors.length >= 2 ? ` style="background:linear-gradient(90deg,${opts.colors.join(',')})"` : '';
    lf.innerHTML = `<div class="lf-t">${escapeHtml(title)}<span>${escapeHtml(sub || '')}</span></div><div class="legend-bar"${grad}></div>
      <div class="legend-ticks">${ticks.map((t, i) => `<span>${shadingPercent(100*t)}${i === 4 ? ' shaded' : ''}</span>`).join('')}</div>`;
    lf.hidden = false;
  };
  ui.hideLegend = () => { lf.hidden = true; };

  ui.setAttribution = (txt) => { $('#attrib').innerHTML = txt.split(' · ').map((part, i) => i ? `<span class="at-more"> · ${escapeHtml(part)}</span>` : escapeHtml(part)).join(''); };

  return ui;
}

/** Single-series monthly bar chart (inline SVG) with hover tooltip. */
function renderMonthlyChart(el, monthly) {
  const W = 340, Hh = 150, padL = 30, padR = 4, padT = 16, padB = 18;
  const max = Math.max(...monthly);
  // a round step (1, 2 or 5 times a power of ten) that gives three to six grid lines
  const unit = 10 ** Math.floor(Math.log10(max / 3));
  const step = [1, 2, 5, 10].map(k => k * unit).find(v => max / v <= 6);
  const top = Math.ceil(max / step) * step;
  const iw = W - padL - padR, ih = Hh - padT - padB;
  const bw = iw / 12;
  const barW = Math.max(6, bw - 6);
  const y = (v) => padT + ih - (v / top) * ih;
  const maxI = monthly.indexOf(max), minI = monthly.indexOf(Math.min(...monthly));
  let grid = '', axis = '', bars = '';
  for (let v = 0; v <= top; v += step) {
    grid += `<line x1="${padL}" x2="${W - padR}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>`;
    axis += `<text x="${padL - 5}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end">${formatIN(v / 1000)}</text>`;
  }
  monthly.forEach((v, i) => {
    const x = padL + i * bw + (bw - barW) / 2;
    const yy = y(v);
    const r = Math.min(4, barW / 2);
    // rounded top, square baseline
    const d = `M${x},${padT + ih} V${yy + r} Q${x},${yy} ${x + r},${yy} H${x + barW - r} Q${x + barW},${yy} ${x + barW},${yy + r} V${padT + ih} Z`;
    bars += `<g class="bar-g" data-i="${i}"><path class="bar" d="${d}"/><rect class="bar-hit" x="${padL + i * bw}" y="${padT}" width="${bw}" height="${ih + padB}"/>
      <text class="axis-m" x="${x + barW / 2}" y="${Hh - 5}" text-anchor="middle">${MONTHS[i][0]}</text>
      ${i === maxI || i === minI ? `<text class="dl" x="${x + barW / 2}" y="${yy - 4}" text-anchor="middle">${(v / 1000).toFixed(0)}</text>` : ''}</g>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Estimated monthly generation in year 1, thousand kWh">
    <g class="grid">${grid}</g><g class="axis">${axis}</g><g class="axis">${bars}</g></svg><div class="chart-tip" hidden></div>`;
  const tipEl = el.querySelector('.chart-tip');
  el.querySelectorAll('.bar-g').forEach((g) => {
    g.addEventListener('pointerenter', () => {
      const i = +g.dataset.i;
      g.classList.add('hl');
      const sx = el.clientWidth / W;
      const x = (padL + i * bw + bw / 2) * sx, yy = y(monthly[i]) * sx;
      tipEl.innerHTML = `<b>${MONTHS[i]}</b> · ${formatIN(Math.round(monthly[i]))} kWh <span>(${formatIN(Math.round(monthly[i] / [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][i]))} kWh/day)</span>`;
      tipEl.style.left = `${x}px`; tipEl.style.top = `${yy - 6}px`; tipEl.hidden = false;
    });
    g.addEventListener('pointerleave', () => { g.classList.remove('hl'); tipEl.hidden = true; });
  });
}
