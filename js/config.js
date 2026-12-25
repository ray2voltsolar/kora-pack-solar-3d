// ============================================================================
//  DESIGN CONFIG — the open design decisions, one value each.
//  Change a value, then run:   node tools/build-layout.mjs
//  (regenerates webapp/js/layout-data.js and layout.json).
//  Lengths in metres. BUILDING frame: u across the main shed (towards its east wall), v along it (towards the front, north).
// ============================================================================

export const CONFIG = {
  modulePreset: 'M630',
  mountingPreset: 'flush',
  stringLength: 19,            // 19 x 49.50 V x 1.039 (10 degC) = 977 V: clear of the 1000 V standby band of 1100 V inverters
  stringLengthByPlane: { FE: 16, FW: 16 },   // the two small slopes of the front building take 48 modules each: three strings of 16, kept apart from the 19-module strings (strings share an MPPT input only with a string of the same slope and length)

  // ---- orientation ----
  rotationDeg: 9.5,            // bearing of the main shed's long axis (rear -> front), clockwise from true north: 9.9 deg on the Google capture, 9.1 to 9.3 deg on Esri

  // ---- main shed (traced on Google zoom 21, cross-checked on Esri zoom 18; +-0.5 m) ----
  mainWidth: 70.0,             // m, sheet edge to sheet edge across the ridge (plan); 71.2 m over the two eave gutters
  mainLength: 120.0,           // m along the ridge, inner face of the front wall to the south gable (web-map metres read 0.62 % long north to south: corrected)
  mainBays: 16,                // portal-frame bays of about 7.53 m (skylight and downpipe rhythm on the satellite image)
  roofPitchRatio: 0.10,        // 1 in 10 (5.71 deg): solved from the drone frames (5.8 deg) and from the ridge displacement on the satellite image
  eaveZ: 8.7,                  // m, sheet crest at the eave edge above the front paving — camera fits of the drone frames (two independent solutions: 8.7 and 9.0 m), +-0.5 m
  parapetTopZ: 12.3,           // m, flat top of the front (north) wall: level with the ridge (drone frames), +-0.5 m
  eaveGutter: 0.60,            // m, eave gutter outside the sheet edge on both long sides (the long walls stand under the sheet edge) — from the satellite trace
  westEaveStrip: 1.8,          // m, superseded: the white strip seen outside the west eave on the satellite image is the west canopy (BUILDING.westCanopy); nothing is built from this value

  // ---- south extension (built between March 2024 and September 2025; roof traced on the satellite image, heights from road views of April 2026) ----
  ext: { u0: -41.7, u1: 34.8, v0: -86.9, v1: -60.5, highZ: 8.2, pitchRatio: 0.072 },   // single slope falling SOUTH from the main shed's gable wall. The top of the west wall was traced in four road views: flashing 8.3 m at the main shed, 6.4 m at the south eave, 3.8 to 4.3 deg (measured, +-0.3 m); the sheet is taken 0.1 m below the flashing
  // ---- front building (built between June 2021 and January 2023; outline traced, heights estimated from a public video of January 2023) ----
  // One storey on a white plinth with a verandah about 2 m deep; white ribbed sheet that curves down at the edge. A line runs 2 m in from all
  // four roof edges on the satellite image, equally shaded on every side: it is read as the junction of the verandah roof with a slightly higher
  // main roof (a step or a valley gutter), so modules stay inside it. `fascia` is the depth of that verandah roof strip (the name is kept from the first contract).
  front: { u0: 10.9, u1: 33.9, v0: 75.4, v1: 100.2, fascia: 2.0, eaveZ: 5.2, pitchRatio: 1 / 30, fasciaTopZ: 4.7,
    baseZ: 1.5, edgeSoffitZ: 4.3, verandahInnerZ: 4.9 },   // baseZ = floor (top of the plinth); fasciaTopZ = top of the curved roof edge; eaveZ = main sheet at the 2 m line (step of 0.3 m, pitch and ridge: assumed)

  // ---- array rules (see README "Layout rules") ----
  moduleGap: 0.020,            // clamp gap between modules
  moduleUnderside: 0.110,      // module back above the sheet crest (100 to 120 mm for ventilation)
  walkway: 0.50,               // cleaning walkway between row groups (clear width)
  rowsPerGroup: { landscape: 4, portrait: 2 },   // rows between two cleaning walkways: every module is within 2.4 m of a walkway
  crossWalkway: 1.00,          // fire and access route across the slope
  maxBlock: 40,                // m, longest array block between two cross routes
  skylightClear: 0.30,         // m kept clear all round every skylight
  setback: {
    E: { eave: 1.0, top: 0.5, start: 1.0, end: 1.5 },    // start = south gable, end = north (front parapet wall, 4 m above the eave)
    W: { eave: 1.0, top: 0.5, start: 1.5, end: 1.0 },    // start = north (front parapet wall), end = south gable
    S: { eave: 1.0, top: 1.2, start: 1.0, end: 1.0 },    // top = against the main shed's gable wall (0.6 to 4.2 m higher)
    FE: { eave: 0.75, top: 0.4, start: 0.75, end: 0.75 },   // eave = from the 2 m line where the verandah roof meets the main roof
    FW: { eave: 0.75, top: 0.4, start: 0.75, end: 0.75 },
  },

  // ---- electrical ----
  inverterKw: 125,             // three-phase string inverters, 125 kW class, 1100 V DC
  stringsPerInverter: [13, 12],// 13 strings = 155.61 kWp (DC/AC 1.245); 12 strings = 143.64 kWp (1.149) where the count does not divide
  mpptPerInverter: 9,          // MPPT inputs used per unit: the 125 kW units on hand have 9 or 10, so 12 or 13 strings need 3 or 4 inputs with two strings in parallel
  inverterMaxDcV: 1100,
  siteMinTempC: 10,            // cold open-circuit check; the lowest air temperature in the NASA record for the site is 17 degC
  stage1MaxAcKw: 500,          // first stage (report and data file only)

  // ---- energy (estimate; see README "Energy basis") ----
  specificYield: { E: 1420, W: 1415, S: 1440, FE: 1425, FW: 1420 },   // kWh/kWp in year 1 per roof plane, before shading
  degradationPctPerYear: 0.40, // from year 2: a straight line of 0.40 points of the ORIGINAL rating a year (module datasheet: 99.0 % after year 1, 87.4 % after year 30), not compounded
  firstYearPct: 99.0,          // guaranteed output at the end of year 1, per cent of the rating (module datasheet)
  gridEmissionFactor: 0.716,   // kg CO2 per kWh: Indian grid including renewables, financial year 2022-23
  gridEmissionSource: 'Central Electricity Authority, CO2 Baseline Database for the Indian Power Sector, User Guide Version 19.0, December 2023: 0.716 t CO2 per MWh for the Indian grid including renewable sources, financial year 2022-23',
  projectionYears: 30,
};

export const MODULE_PRESETS = {
  M630: {
    key: 'M630', label: '630 Wp N-type TOPCon bifacial (G12R, dual glass)',
    series: 'N-type TOPCon bifacial, G12R, 132 half-cut cells',
    wp: 630, length: 2.382, width: 1.134, thickness: 0.030, weightKg: 34,
    cells: 132, cellCols: 6, cellRows: 22, frameWidth: 0.035,
    efficiencyPct: 23.32, voc: 49.50, vmp: 41.72, isc: 16.12, imp: 15.10,
    tempCoeffVocPctPerK: -0.26, tempCoeffPmaxPctPerK: -0.30, maxSystemV: 1500, bifacialityPct: 80,
    note: 'Electrical values are the 630 Wp row of the manufacturer\'s 132-cell G12R dual-glass datasheet (January 2025). That sheet prints a 35 mm frame and 34 kg; the 30 mm frame used here follows the module size specified for this design. Confirm against the datasheet of the batch supplied.',
  },
};

export const MOUNTING_PRESETS = {
  flush: {
    key: 'flush', label: 'Flush on the metal sheet: aluminium mini-rails on the sheet crests, mid and end clamps',
    railLength: 0.40, railWidth: 0.045, railHeight: 0.080,
  },
};
