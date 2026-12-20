/* Demo data. Every business, person, plate and identifier here is made up; emails use example.com. */
import { CLAIM_CATALOGUE, CLAIM_GROUPS } from './catalogue.mjs';

export const VERSION = 6;
export const Q = Object.fromEntries(CLAIM_CATALOGUE.map((q) => [q.id, q]));
export const GROUPS = CLAIM_GROUPS;

/* Fixed rungs only: a typed number would let repeated certificates narrow a value down. */
export const LADDERS = { mileageUnder: { unit: 'km', rungs: [50000, 100000, 150000] } };
export const MAX_ITEMS = 8;
export const LAST_READING_JUMP = 30000;

/* Items that say something never happened (or happened at most N times) are only as good as the records
   behind them, so readers see "As far as this record goes" on every one of them. */
export const ABSENCE = new Set(CLAIM_CATALOGUE.filter((q) => q.atMost && typeof q.bound === 'bigint' && !['spec', 'circularity'].includes(q.group)).map((q) => q.id));

/* Items that go out of date: a floor on a date that moves with today. The inspection item stands in
   for a one-year inspection, so a certificate stays good for a year after the inspection it rests on. */
export const EXPIRES = Object.fromEntries(CLAIM_CATALOGUE.filter((q) => !q.atMost && q.bound && typeof q.bound === 'object' && 'daysAgo' in q.bound).map((q) => [q.id, q.bound.daysAgo || 365]));
export const validUntil = (item) => {
  const days = EXPIRES[item.claimId];
  if (!days || !item.recordedAt) return null;
  return new Date(new Date(item.recordedAt).getTime() + days * 86400000);
};
export const outOfDate = (item, now = Date.now()) => { const v = validUntil(item); return !!v && v.getTime() < now; };
export const LAST_HOURS_JUMP = 1000;

export const PURPOSES = [
  { id: 'selling', label: 'Selling', desc: 'Title, mileage, damage and ownership: what ends a sale',
    ticks: ['cleanTitle', 'neverStolen', 'mileageUnder', 'odometerReadRecently', 'noOdometerAnomaly', 'noAccidents', 'oneKeeper'],
    shown: ['cleanTitle', 'neverWrittenOff', 'neverStolen', 'neverScrapped', 'mileageUnder', 'odometerReadRecently', 'noOdometerAnomaly', 'noAccidents', 'noStructuralRepair', 'neverFlooded', 'oneKeeper', 'neverCommercialUse', 'neverImported', 'servicedRecently', 'allRecallsDone', 'inspectionValid'] },
  { id: 'insurance', label: 'Insurance', desc: 'Damage, security and use',
    ticks: ['neverStolen', 'noAccidents', 'noStructuralRepair', 'neverFlooded', 'atMostOneDamageEvent', 'neverCommercialUse'] },
  { id: 'finance', label: 'Finance or lease return', desc: 'Mileage, damage and service',
    ticks: ['mileageUnder', 'odometerReadRecently', 'noOdometerAnomaly', 'noAccidents', 'noStructuralRepair', 'servicedRecently', 'noMissedService'] },
  { id: 'hire', label: 'Hire return', desc: 'Mileage and damage since hire',
    ticks: ['mileageUnder', 'odometerReadRecently', 'noAccidents', 'noStructuralRepair', 'atMostOneDamageEvent'] },
  { id: 'auction', label: 'Auction listing', desc: 'Title, mileage and specification',
    ticks: ['cleanTitle', 'neverWrittenOff', 'mileageUnder', 'noOdometerAnomaly', 'oneKeeper', 'modelYear2019', 'engineUnder2000cc', 'fiveSeats'] },
  { id: 'blank', label: 'Blank', desc: 'Pick every item yourself', ticks: [] }
];
export const purposeOf = (id) => PURPOSES.find((p) => p.id === id) || PURPOSES[0];
export const shownFor = (purpose) => {
  if (purpose.shown) return purpose.shown;
  if (!purpose.ticks.length) return CLAIM_CATALOGUE.map((q) => q.id);
  const groups = new Set(purpose.ticks.map((id) => Q[id].group));
  return CLAIM_CATALOGUE.filter((q) => groups.has(q.group)).map((q) => q.id);
};

/* The star vehicle. It joins stock only through the intake (T2). */
export const STAR = {
  id: 'a-id7', type: 'car', name: '2025 Volkswagen ID.7 Pro (BEV)', short: 'ID.7 Pro', colour: 'Moonstone grey',
  identifier: 'WVGZZZE2ZSP004821', plate: 'DEMO 482', profile: 'Car and van', standard: '1.0',
  make: 'Volkswagen', model: 'ID.7 Pro (BEV)', year: 2025, photoKm: 12480,
  lastReading: { km: 9940, at: '2026-03-03' }, firstRegistration: '2025-03-14'
};

/* Writers that are a source rather than a member business. */
export const SOURCES = {
  'police-register': { name: 'Police register (demo)', biz: true, verified: false },
  'official-inspection': { name: 'Official inspection record', biz: true, verified: false },
  'inspection-history': { name: 'Inspection history', biz: true, verified: false },
  'owner-statement': { name: 'Owner statement', biz: false, verified: false }
};

const R = 'ready', P = 'proven', N = 'needs', C = 'cannot', NA = 'na';

/* What the ID.7's record can answer, question by question (36 in all). */
export const STAR_STATES = {
  cleanTitle: R, neverWrittenOff: R, notStructuralWriteOff: R, neverStolen: P, neverScrapped: R,
  mileageUnder: P, odometerReadRecently: R, noOdometerAnomaly: R,
  noAccidents: R, noStructuralRepair: R, airbagsNeverDeployed: R, neverFlooded: R, neverFireDamaged: R, atMostOneDamageEvent: R,
  oneKeeper: R, atMostThreeKeepers: R, heldTwoYears: C, neverCommercialUse: R, neverImported: C, plateNeverChanged: R,
  fourServices: N, servicedRecently: N, noMissedService: N, servicedWithin15000km: N, timingBeltDone: NA,
  inspectionValid: N, neverFailedInspection: N, noDangerousDefect: N, allRecallsDone: R,
  recycledPlastic25: N, recyclability95: N, reusability85: N, co2Under: N,
  modelYear2019: R, engineUnder2000cc: NA, fiveSeats: R
};

/* Who stands behind each answer on the ID.7. Anything not listed: the dealer, Inspected, trade record. */
export const starSources = (intakeAt) => ({
  neverStolen: { writer: 'police-register', grade: 'checked', note: 'against: police register (demo)', source: 'official', at: intakeAt },
  noOdometerAnomaly: { writer: 'inspection-history', grade: 'checked', note: 'against: inspection history', source: 'official', at: '2026-03-03' },
  noAccidents: { writer: 'biz-brightmere', grade: 'declared', note: 'previous keeper\'s statement', source: 'owner', at: intakeAt },
  modelYear2019: { writer: 'biz-brightmere', grade: 'checked', note: 'against: VIN decode', source: 'trade', at: intakeAt },
  fiveSeats: { writer: 'biz-brightmere', grade: 'checked', note: 'against: VIN decode', source: 'trade', at: intakeAt }
});

/* Stock that isn't the star: a plain pattern, so certificates and requests work on every car. */
export const genericStates = (asset) => Object.fromEntries(CLAIM_CATALOGUE.map((q) => {
  let s = R;
  if (q.group === 'service') s = ['fourServices', 'allRecallsDone'].includes(q.id) ? R : N;
  if (q.group === 'circularity') s = N;
  if (q.id === 'heldTwoYears' || q.id === 'neverImported') s = C;
  if (q.id === 'engineUnder2000cc' && asset.engineCc > 2000) s = C;
  if (!asset.engineCc && (q.id === 'engineUnder2000cc' || q.id === 'timingBeltDone')) s = NA;
  return [q.id, s];
}));

/* The owner's own vehicle for the phone wizard (O2). It starts with two typing mistakes, so the checks show. */
export const OWNER_STAR = {
  id: 'a-polo', type: 'car', name: '2018 Volkswagen Polo 1.0 TSI', short: 'Polo 1.0 TSI', colour: 'Blue',
  identifier: 'WVWZZZAWZJU012345', typo: 'WVWZZZAWZJUO1234', make: 'Volkswagen', model: 'Polo 1.0 TSI', year: 2018,
  profile: 'Car and van', standard: '1.0', engineCc: 999, photoKm: 61380, typoKm: 91380, keepers: 2,
  lastReading: { km: 57020, at: '2026-02-04' }, lastService: '2026-11-20'
};

/* ---------- Battery passports, Regulation (EU) 2023/1542 ----------
   Art 77(1): from 18 Feb 2027 every LMT battery, industrial battery over 2 kWh and EV battery placed on the
   market or put into service has a battery passport. The three kinds follow the definitions in Art 3. */
export const BATTERY_DUTY_FROM = '2027-02-18';
export const BATTERY_KINDS = {
  ev: { label: 'EV battery', def: 'Designed to give traction to an electric or hybrid vehicle of category M, N or O, or of category L when it weighs over 25 kg.' },
  lmt: { label: 'LMT battery', def: 'Sealed, 25 kg or less, and designed to give traction to light wheeled vehicles such as e-bikes and e-scooters.' },
  industrial: { label: 'Industrial battery over 2 kWh', def: 'Designed for industrial uses or repurposed for them, such as stationary storage. A passport is needed over 2 kWh.' }
};
/* The maker's battery models. These are the Annex XIII point 1 facts, entered once per model; made up. */
export const BATTERY_MODELS = [
  { id: 'ex4', name: 'Strendt EX4 traction battery, 77 kWh', short: 'EX4 battery', kind: 'ev', chemistry: 'NMC (lithium nickel manganese cobalt oxide)', ah: 210, volts: 366, kwh: 77, prefix: 'SAG-EX4B77-27' },
  { id: 'trail', name: 'Strendt Trail e-bike battery, 0.5 kWh', short: 'Trail battery', kind: 'lmt', chemistry: 'NMC (lithium nickel manganese cobalt oxide)', ah: 14, volts: 36, kwh: 0.5, prefix: 'SAG-TRL05-27' },
  { id: 'depot', name: 'Strendt Depot storage battery, 40 kWh', short: 'Depot battery', kind: 'industrial', chemistry: 'LFP (lithium iron phosphate)', ah: 78, volts: 512, kwh: 40, prefix: 'SAG-DPT40-27' }
];
export const batteryModel = (b) => BATTERY_MODELS.find((m) => m.id === b.model) || BATTERY_MODELS[0];
/* Annex XIII point 4(c): original, repurposed, re-used, remanufactured or waste. The status only moves forward;
   a second life is a new passport linked to the original (Art 77(7)), and the passport ends after recycling (Art 77(8)). */
export const BATTERY_STATUS = { original: ['Original', 0], reused: ['Re-used', 1], repurposed: ['Repurposed', 1], remanufactured: ['Remanufactured', 1], waste: ['Waste', 2] };
/* Fixed lines for a state of health verdict: a typed number would let repeated verdicts narrow the value down. */
export const SOH_RUNGS = [90, 80, 70];

/* Verification steps for a trade profile, in order. */
export const TRADE_STEPS = ['Company register lookup', 'VAT number', 'Email domain', 'Identity of a responsible person', 'Proof they may act for the company', 'Signed terms', 'Staff review'];

export function seed(now, tab, factor) {
  const minutes = (m) => now - m * 60000;
  const businesses = [
    { id: 'biz-brightmere', name: 'Brightmere Motors', short: 'BM', kind: 'dealership', kindLabel: 'Dealership', city: 'Leeds (demo)', verified: true, writerIdentity: 'brightmere-motors', since: '2026-12-02', status: 'verified' },
    { id: 'biz-kestrel', name: 'Kestrel Lane Autoworks', short: 'KA', kind: 'workshop', kindLabel: 'Workshop', verified: true, writerIdentity: 'kestrel-lane-autoworks', since: '2026-12-02', status: 'verified' },
    { id: 'biz-hartley', name: 'Hartley Surveys', short: 'HS', kind: 'surveyor', kindLabel: 'Surveyor', verified: true, writerIdentity: 'hartley-surveys', since: '2026-11-28', status: 'verified' },
    { id: 'biz-quayside', name: 'Quayside Hire (demo)', short: 'QH', kind: 'hire', kindLabel: 'Hire company', verified: false, writerIdentity: 'quayside-hire', since: '2026-10-01', status: 'revoked', revokedAt: '2026-12-01' },
    { id: 'biz-strendt', name: 'Strendt Automotive AG', short: 'SA', kind: 'manufacturer', kindLabel: 'Manufacturer', verified: true, writerIdentity: 'strendt-automotive', since: '2026-12-02', status: 'verified',
      makerCodes: [['XV9', 'Strendt', '2026-12-02'], ['XV8', 'Strendt Cargo', '2026-12-02']], limits: { rowsPerBatch: 2000, rowsPerDay: 10000, machines: 8 } },
    { id: 'biz-vinpassport', name: 'VINPassport', short: 'VP', kind: 'staff', kindLabel: 'Staff console', verified: true, status: 'staff' }
  ];
  const people = [
    { id: 'p-sam', name: 'Sam Okafor', email: 'sam.okafor@example.com', businessId: 'biz-brightmere', role: 'Admin' },
    { id: 'p-priya', name: 'Priya Lund', email: 'priya.lund@example.com', businessId: 'biz-brightmere', role: 'Recorder' },
    { id: 'p-tom', name: 'Tom Becker', email: 'tom.becker@example.com', businessId: 'biz-brightmere', role: 'Recorder' },
    { id: 'p-mia', name: 'Mia Grant', email: 'mia.grant@example.com', businessId: 'biz-brightmere', role: 'Viewer' },
    { id: 'p-jordan', name: 'Jordan Vale', email: 'jordan.vale@example.com', role: 'Owner' },
    { id: 'p-lena', name: 'Lena Hartmann', email: 'lena.hartmann@example.com', businessId: 'biz-strendt', role: 'Admin' },
    { id: 'p-jonas', name: 'Jonas Weber', email: 'jonas.weber@example.com', businessId: 'biz-strendt', role: 'Admin' },
    { id: 'p-malik', name: 'Malik Osei', email: 'malik.osei@example.com', businessId: 'biz-strendt', role: 'Recorder' },
    { id: 'p-ana', name: 'Ana Reis', email: 'ana.reis@example.com', businessId: 'biz-vinpassport', role: 'Staff' }
  ];

  const stock = [
    { id: 'a-rav4', name: '2021 Toyota RAV4 PHEV', short: 'RAV4 PHEV', colour: 'Red', identifier: 'JTMB53FV5MD012678', meterKm: 38210, engineCc: 2487, certCount: 0 },
    { id: 'a-golf', name: '2019 Volkswagen Golf 1.5 TSI', short: 'Golf 1.5 TSI', colour: 'Silver', identifier: 'WVWZZZAUZKW912345', meterKm: 48210, engineCc: 1498, certCount: 2,
      writers: [
        { writerId: 'biz-brightmere', role: 'Keeper (stock)', since: '2026-10-02', status: 'active' },
        { writerId: 'biz-kestrel', role: 'Workshop', since: '2026-10-02', status: 'active', may: ['Readings', 'Services'] },
        { writerId: 'biz-hartley', role: 'Surveyor', since: '2026-12-10', status: 'withdrawn', withdrawnAt: '2026-12-15', may: ['Inspections'] }
      ] },
    { id: 'a-tesla', name: '2022 Tesla Model 3', short: 'Model 3', colour: 'White', identifier: '5YJ3E1EA7NF480123', meterKm: 42120, certCount: 0,
      provenRung: 50000, provenAt: { mileageUnder: '2026-10-15', odometerReadRecently: '2026-10-15', servicedRecently: '2026-10-15', noAccidents: '2026-10-15', noStructuralRepair: '2026-10-15' },
      sources: {
        noAccidents: { writer: 'biz-brightmere', grade: 'declared', note: 'previous keeper\'s statement', source: 'owner', at: '2026-10-02' },
        servicedRecently: { writer: 'biz-kestrel', grade: 'inspected', source: 'trade', at: '2025-11-20' }
      },
      writers: [
        { writerId: 'biz-brightmere', role: 'Keeper (stock)', since: '2026-10-02', status: 'active' },
        { writerId: 'biz-kestrel', role: 'Workshop', since: '2025-03-04', status: 'withdrawn', withdrawnAt: '2026-10-02', may: ['Readings', 'Services'] }
      ] },
    { id: 'a-a4', name: '2016 Audi A4 2.0 TDI', short: 'A4 2.0 TDI', colour: 'Black', identifier: 'WAUZZZF47GA067890', meterKm: 84209, engineCc: 1968, certCount: 0 },
    { id: 'a-bmw', name: '2018 BMW 320d', short: '320d', colour: 'Grey', identifier: 'WBA8E9G50JNU34567', meterKm: 72300, engineCc: 1995, certCount: 0 },
    { id: 'a-transit', name: '2024 Ford Transit', short: 'Transit', colour: 'White', identifier: 'WF0EXXTTREPY45012', meterKm: 31550, engineCc: 1995, certCount: 1 },
    { id: 'a-cb500', type: 'bike', name: '2020 Honda CB500X', short: 'CB500X', colour: 'Black', identifier: 'MLHPC6400L5100231', meterKm: 18400, profile: 'Motorcycle and quad', certCount: 0, noQuestions: true }
  ].map((a) => ({ type: 'car', profile: 'Car and van', standard: '1.0', keeperId: 'biz-brightmere', createdBy: 'p-sam', createdAt: '2026-10-02', ...a }));
  stock.forEach((a) => { if (!a.noQuestions) a.items = genericStates(a); });
  const tesla = stock.find((a) => a.id === 'a-tesla');
  ['mileageUnder', 'odometerReadRecently', 'servicedRecently', 'noAccidents', 'noStructuralRepair'].forEach((id) => { tesla.items[id] = P; });

  const kestrelDefault = { writer: 'biz-kestrel', grade: 'inspected', source: 'trade', at: '2026-12-12' };
  const owned = [
    { id: 'a-octavia', type: 'car', name: '2019 Skoda Octavia 1.5 TSI', short: 'Octavia 1.5 TSI', colour: 'Grey', identifier: 'TMBZZZ5EZK0218754', meterKm: 52640, engineCc: 1498, profile: 'Car and van', standard: '1.0', keeperId: 'p-jordan', createdBy: 'p-jordan', createdAt: '2026-09-02',
      defaultSource: kestrelDefault,
      sources: {
        neverStolen: { writer: 'police-register', grade: 'checked', source: 'official', at: '2026-12-12' },
        noAccidents: { writer: 'p-jordan', grade: 'declared', source: 'owner', at: '2026-12-14' },
        neverCommercialUse: { writer: 'p-jordan', grade: 'declared', source: 'owner', at: '2026-12-14' },
        oneKeeper: { writer: 'p-jordan', grade: 'declared', source: 'owner', at: '2026-09-02' }
      },
      writers: [
        { writerId: 'p-jordan', role: 'Keeper', since: '2026-09-02', status: 'active' },
        { writerId: 'biz-kestrel', role: 'Workshop', since: '2026-09-02', status: 'active', may: ['Readings', 'Services', 'Inspections'] }
      ] },
    { id: 'a-rover', type: 'motorhome', name: '2017 Coachline Rover 640 motorhome', short: 'Rover 640', identifier: 'WF0XXXTTGXHU55421', meterKm: 64300, profile: 'Motorhome', standard: '1.0', keeperId: 'p-jordan', createdBy: 'p-jordan', createdAt: '2026-08-20', noQuestions: true },
    { id: 'a-seaward', type: 'boat', name: '2014 Seaward 23 bowrider', short: 'Seaward 23', identifier: 'GB-SWD23104C414', profile: 'Boat and watercraft', standard: '1.0', keeperId: 'p-jordan', createdBy: 'p-jordan', createdAt: '2026-05-10', meterUnit: 'hours', meterHours: 412, noQuestions: true },
    /* Slot 29 (batteryPassportId): the vehicle's passport links to its battery's own passport and never copies its state of health. */
    { id: 'a-ex4', type: 'car', name: '2027 Strendt EX4', short: 'Strendt EX4', colour: 'Graphite', identifier: 'XV9EX4A27R0004417', meterKm: 1180, profile: 'Car and van', standard: '1.0', keeperId: 'p-jordan', createdBy: 'p-lena', createdAt: '2026-12-01',
      batteryPassportId: 'bp-ex4',
      defaultSource: { writer: 'p-jordan', grade: 'declared', source: 'owner', at: '2026-12-01' },
      sources: {
        modelYear2019: { writer: 'biz-strendt', grade: 'checked', note: 'against: maker record', source: 'trade', at: '2026-12-01' },
        fiveSeats: { writer: 'biz-strendt', grade: 'checked', note: 'against: maker record', source: 'trade', at: '2026-12-01' }
      } }
  ];
  owned[0].items = genericStates(owned[0]);
  owned[3].items = genericStates(owned[3]);
  ['fourServices', 'servicedRecently', 'noMissedService', 'servicedWithin15000km', 'inspectionValid', 'neverFailedInspection', 'noDangerousDefect'].forEach((id) => { owned[0].items[id] = R; });
  ['neverStolen', 'noAccidents', 'noStructuralRepair', 'neverFlooded', 'atMostOneDamageEvent', 'neverCommercialUse'].forEach((id) => { owned[0].items[id] = P; });

  const rec = (id, assetId, kind, at, writer, by, grade, source, values, state = 'on-record', extra = {}) =>
    ({ id, assetId, kind, at, writer, by, grade, source, values, state, ...extra });
  const records = [
    rec('r-rav4', 'a-rav4', 'intake', minutes(28), 'biz-brightmere', 'p-priya', 'inspected', 'trade', { odometerKm: 38210 }, 'sealing'),
    rec('r-golf', 'a-golf', 'service', '2026-12-12', 'biz-kestrel', null, 'inspected', 'trade', { odometerKm: 48210 }),
    rec('r-golf-survey', 'a-golf', 'inspection', '2026-12-10', 'biz-hartley', null, 'inspected', 'trade', { result: 'pre-purchase survey, no faults' }, 'on-record', { title: 'Survey' }),
    rec('r-tesla-svc', 'a-tesla', 'service', '2025-11-20', 'biz-kestrel', null, 'inspected', 'trade', { odometerKm: 30480 }),
    rec('r-tesla-in', 'a-tesla', 'intake', '2026-10-02', 'biz-brightmere', 'p-sam', 'inspected', 'trade', { odometerKm: 39870, keepers: 1, colour: 'White', firstRegistration: '2022-04-11' }),
    rec('r-tesla', 'a-tesla', 'reading', '2026-12-09', 'biz-brightmere', 'p-sam', 'inspected', 'trade', { odometerKm: 41950 }),
    rec('r-tesla-2', 'a-tesla', 'reading', minutes(140), 'biz-brightmere', 'p-sam', 'inspected', 'trade', { odometerKm: 42120 }, 'waiting'),
    rec('r-a4-0', 'a-a4', 'reading', '2026-09-14', 'biz-brightmere', 'p-tom', 'inspected', 'trade', { odometerKm: 84209 }),
    rec('r-a4', 'a-a4', 'reading', '2026-12-08', 'biz-brightmere', 'p-tom', 'inspected', 'trade', { odometerKm: 61400 }, 'refused',
      { reason: '61,400 km is lower than the last reading on record (84,209 km). A reading can\'t go down.' }),
    rec('r-bmw', 'a-bmw', 'inspection', '2026-12-02', 'biz-brightmere', 'p-sam', 'inspected', 'trade', { odometerKm: 72300 }),
    rec('r-transit-0', 'a-transit', 'intake', '2026-11-28', 'biz-brightmere', 'p-sam', 'inspected', 'trade', { odometerKm: 29800 }),
    rec('r-transit', 'a-transit', 'reading', '2026-12-09T09:10', 'owner-statement', null, 'declared', 'owner', { odometerKm: 31550 }, 'on-record', { title: 'Owner reading' }),
    rec('r-cb500', 'a-cb500', 'service', '2026-11-20', 'biz-kestrel', null, 'inspected', 'trade', { odometerKm: 18400 }),
    rec('r-oct-add', 'a-octavia', 'intake', '2026-09-02', 'p-jordan', 'p-jordan', 'declared', 'owner', { odometerKm: 49870 }, 'on-record', { title: 'Added by owner' }),
    rec('r-oct-insp', 'a-octavia', 'inspection', '2026-02-04', 'official-inspection', null, 'checked', 'official', { odometerKm: 46300, result: 'passed' }, 'on-record', { note: 'against: inspection history' }),
    rec('r-oct', 'a-octavia', 'service', '2026-12-12', 'biz-kestrel', null, 'inspected', 'trade', { odometerKm: 52640 }),
    rec('r-rover-add', 'a-rover', 'intake', '2026-08-20', 'p-jordan', 'p-jordan', 'declared', 'owner', { odometerKm: 63100 }, 'on-record', { title: 'Added by owner' }),
    rec('r-rover-hab', 'a-rover', 'inspection', '2026-11-03', 'biz-kestrel', null, 'inspected', 'trade', { odometerKm: 64300, result: 'habitation check passed' }, 'on-record', { title: 'Habitation check' }),
    rec('r-sea-add', 'a-seaward', 'intake', '2026-05-10', 'p-jordan', 'p-jordan', 'declared', 'owner', { engineHours: 388 }, 'on-record', { title: 'Added by owner' }),
    rec('r-sea-survey', 'a-seaward', 'inspection', '2026-05-22', 'biz-hartley', null, 'checked', 'trade', { result: 'hull survey' }, 'on-record', { title: 'Survey', note: 'against: survey report' }),
    rec('r-sea-hours', 'a-seaward', 'reading', '2026-10-01', 'p-jordan', 'p-jordan', 'declared', 'owner', { engineHours: 412 }, 'on-record', { title: 'Engine hours' }),
    rec('r-ex4-new', 'a-ex4', 'intake', '2026-12-01', 'biz-strendt', 'p-lena', 'checked', 'trade', { odometerKm: 12, result: 'Linked to its battery passport' }, 'on-record', { title: 'Passport created by the maker', note: 'against: maker record' }),
    rec('r-ex4-km', 'a-ex4', 'reading', '2026-12-15', 'p-jordan', 'p-jordan', 'declared', 'owner', { odometerKm: 1180 }, 'on-record', { title: 'Mileage' })
  ];

  /* Battery passports issued by Strendt ahead of the duty, which starts on 18 Feb 2027. The EX4's identifier ends 0419, as
     on the website's sample. Its battery management system was reset after a software update (Art 14(3)) and then
     reported 0 cycles: the reading is refused, because a cycle count never goes down. */
  const bread = (at, soh, cycles, events, via, state = 'on-record', reason = null) => ({ at, soh, cycles, events, writer: 'biz-strendt', via, state, ...(reason ? { reason } : {}) });
  const batteries = [
    { id: 'bp-ex4', model: 'ex4', identifier: 'SAG-EX4B77-27-000419', operator: 'biz-strendt', issuedAt: '2026-12-01', issuedBy: 'p-lena', fittedVin: 'XV9EX4A27R0004417', fittedTo: 'a-ex4', status: 'original', state: 'issued',
      readings: [
        bread('2026-12-01', 100, 0, 0, 'At issue'),
        bread('2026-12-15', 100, 3, 0, 'Battery management system, through the connector'),
        bread('2026-12-17', 100, 0, 0, 'Battery management system, after a software reset', 'refused', '0 cycles is lower than the last reading on record (3). A cycle count can\'t go down.')
      ] },
    { id: 'bp-trail', model: 'trail', identifier: 'SAG-TRL05-27-001286', operator: 'biz-strendt', issuedAt: '2026-12-09', issuedBy: 'p-malik', fittedVin: null, fittedTo: null, status: 'original', state: 'issued',
      readings: [bread('2026-12-09', 100, 0, 0, 'At issue')] },
    { id: 'bp-depot', model: 'depot', identifier: 'SAG-DPT40-27-000057', operator: 'biz-strendt', issuedAt: '2026-12-11', issuedBy: 'p-jonas', fittedVin: null, fittedTo: null, status: 'original', state: 'issued',
      readings: [bread('2026-12-11', 100, 0, 0, 'At issue')] }
  ];

  const cert = (claimId, writer, grade, source, at, rung = null, provenAt = '2026-12-14', note = null) => ({ claimId, writer, grade, source, recordedAt: at, rung, state: 'proven', provenAt, ...(note ? { note } : {}) });
  const certificates = [
    { id: 'c-oct-ins', code: 'H3ZD-9KQP', assetId: 'a-octavia', purpose: 'insurance', madeBy: 'p-jordan', madeAt: '2026-12-14T10:20', opens: 5, lastOpenedAt: '2026-12-16T18:05', withdrawn: false,
      items: [
        cert('neverStolen', 'police-register', 'checked', 'official', '2026-12-12', null, '2026-12-14', 'against: police register (demo)'),
        cert('noAccidents', 'p-jordan', 'declared', 'owner', '2026-12-14'),
        cert('noStructuralRepair', 'biz-kestrel', 'inspected', 'trade', '2026-12-12'),
        cert('neverFlooded', 'biz-kestrel', 'inspected', 'trade', '2026-12-12'),
        cert('atMostOneDamageEvent', 'biz-kestrel', 'inspected', 'trade', '2026-12-12'),
        cert('neverCommercialUse', 'p-jordan', 'declared', 'owner', '2026-12-14')
      ] },
    { id: 'c-tesla-fin', code: 'F2KM-7RQV', assetId: 'a-tesla', purpose: 'finance', madeBy: 'p-sam', madeAt: '2026-10-15T11:20', opens: 3, lastOpenedAt: '2026-12-16T11:12', withdrawn: false,
      items: [
        cert('mileageUnder', 'biz-brightmere', 'inspected', 'trade', '2026-10-02', 50000, '2026-10-15'),
        cert('odometerReadRecently', 'biz-brightmere', 'inspected', 'trade', '2026-10-02', null, '2026-10-15'),
        cert('servicedRecently', 'biz-kestrel', 'inspected', 'trade', '2025-11-20', null, '2026-10-15'),
        cert('noAccidents', 'biz-brightmere', 'declared', 'owner', '2026-10-02', null, '2026-10-15', 'previous keeper\'s statement'),
        cert('noStructuralRepair', 'biz-brightmere', 'inspected', 'trade', '2026-10-02', null, '2026-10-15')
      ] }
  ];

  const requests = [
    { id: 'req-tesla', code: 'K7WD-3F', assetId: 'a-tesla', certificateId: null, items: ['servicedRecently', 'noDangerousDefect', 'fourServices'], receivedAt: now - 26 * 3600000, state: 'waiting' },
    { id: 'req-golf', code: 'N4HC-8T', assetId: 'a-golf', certificateId: null, items: ['allRecallsDone'], receivedAt: '2026-12-12T16:40', state: 'accepted' }
  ];

  const f = factor ?? 0.2, div = f || 1;
  const jobs = [
    { id: 'j-rav4', kind: 'record', label: 'RAV4 PHEV · intake', sub: 'Recorded by Priya Lund', assetId: 'a-rav4', device: 'laptop', scope: 'trade',
      startedAt: now - 9000 * f, durationMs: Math.round(46000 * f), factor: div, range: '42 to 49 s', state: 'running', tabId: tab, beat: now, onDone: { t: 'record', id: 'r-rav4' } },
    { id: 'j-tesla', kind: 'record', label: 'Model 3 · reading', sub: 'The tab closed yesterday at 11:52', assetId: 'a-tesla', device: 'laptop', scope: 'trade',
      startedAt: 0, durationMs: Math.round(45000 * f), factor: div, range: '42 to 49 s', state: 'waiting', pausedMs: Math.round(20000 * f), tabId: 'closed', beat: 0, onDone: { t: 'record', id: 'r-tesla-2' } },
    { id: 'j-a4', kind: 'record', label: 'A4 2.0 TDI · reading 61,400 km', sub: 'Recorded by Tom Becker', assetId: 'a-a4', device: 'laptop', scope: 'trade',
      state: 'refused', reason: records.find((r) => r.id === 'r-a4').reason, doneAt: new Date('2026-12-08T10:12').getTime(), range: '42 to 49 s' },
    { id: 'j-golf', kind: 'record', label: 'Golf 1.5 TSI · service', sub: 'Kestrel Lane Autoworks', assetId: 'a-golf', scope: 'trade', state: 'done', doneAt: new Date('2026-12-12T15:30').getTime() },
    { id: 'j-transit', kind: 'record', label: 'Transit · owner reading', sub: 'Owner statement', assetId: 'a-transit', scope: 'trade', state: 'done', doneAt: new Date('2026-12-09T09:12').getTime() },
    { id: 'j-oct', kind: 'record', label: 'Octavia 1.5 TSI · service', sub: 'Kestrel Lane Autoworks', assetId: 'a-octavia', scope: 'owner', state: 'done', doneAt: new Date('2026-12-12T15:40').getTime() },
    { id: 'j-oct-cert', kind: 'claim', label: 'Octavia 1.5 TSI · insurance certificate', sub: '6 items', assetId: 'a-octavia', scope: 'owner', state: 'done', doneAt: new Date('2026-12-14T10:31').getTime() }
  ];

  /* Every action in a business account is logged against the person. */
  const L = (at, who, did, extra = {}) => ({ id: `l-${String(at).replace(/[^0-9]/g, '').slice(-8)}-${who}`, at, who, did, ...extra });
  const log = [
    L(minutes(28), 'p-priya', 'Recorded an intake', { assetId: 'a-rav4', jobId: 'j-rav4', kind: 'intake' }),
    L(minutes(140), 'p-sam', 'Recorded a reading', { assetId: 'a-tesla', jobId: 'j-tesla', kind: 'reading' }),
    L('2026-12-16T16:40', 'p-sam', 'Invited a professional', { assetId: 'a-golf', result: 'ok', kind: 'people' }),
    L('2026-12-16T10:02', 'p-mia', 'Viewed a certificate', { assetId: 'a-transit', kind: 'certificate' }),
    L('2026-12-15T09:30', 'p-sam', 'Withdrew Hartley Surveys', { assetId: 'a-golf', kind: 'people' }),
    L('2026-12-12T16:52', 'p-priya', 'Answered a buyer request', { assetId: 'a-golf', result: 'ok', kind: 'request' }),
    L('2026-12-09T09:14', 'p-sam', 'Received an owner reading to confirm', { assetId: 'a-transit', kind: 'reading' }),
    L('2026-12-08T10:12', 'p-tom', 'Recorded a reading', { assetId: 'a-a4', result: 'ref', kind: 'reading' }),
    L('2026-12-02T11:05', 'p-sam', 'Recorded an inspection', { assetId: 'a-bmw', result: 'ok', kind: 'record' }),
    L('2026-11-28T10:20', 'p-sam', 'Recorded an intake', { assetId: 'a-transit', result: 'ok', kind: 'intake' }),
    L('2026-12-16T14:20', 'p-malik', 'Created a batch', { label: 'B-2026-0416', kind: 'batch' }),
    L('2026-12-17T09:02', 'p-jonas', 'Approved a batch', { label: 'B-2026-0418', result: 'ok', kind: 'batch' }),
    L('2026-12-17T08:40', 'p-lena', 'Created a batch', { label: 'B-2026-0418', kind: 'batch' }),
    L('2026-12-16T08:10', 'p-jonas', 'Approved a batch', { label: 'B-2026-0417', result: 'ok', kind: 'batch' }),
    L('2026-12-02T15:00', 'p-lena', 'Created an API key', { label: 'ERP export · production', kind: 'api' })
  ];

  /* Manufacturer batches. The running one carries on from row 812 when the demo opens. */
  const perRow = 750 * (f || 1);
  const batches = [
    { id: 'B-2026-0418', model: 'Strendt EX4', year: 2027, rows: 1240, toWrite: 1240, refusedValidation: 0, alreadyRegistered: 0, refusedRunning: 0, status: 'running', createdBy: 'p-lena', approvedBy: 'p-jonas', date: '2026-12-17', createdAt: '2026-12-17T08:40', approvedAt: '2026-12-17T09:02', startedAt: now - 812 * perRow, perRowMs: perRow, pausedMs: 0 },
    { id: 'B-2026-0417', model: 'Strendt EX4', year: 2027, rows: 980, toWrite: 980, refusedValidation: 0, alreadyRegistered: 0, refusedRunning: 3, status: 'done', createdBy: 'p-lena', approvedBy: 'p-jonas', date: '2026-12-16', finishedAt: '2026-12-16T09:02' },
    { id: 'B-2026-0416', model: 'Strendt Cargo E', year: 2026, rows: 410, toWrite: 408, refusedValidation: 2, alreadyRegistered: 0, refusedRunning: 0, status: 'approval', createdBy: 'p-malik', approvedBy: null, date: '2026-12-16', createdAt: '2026-12-16T14:20' },
    { id: 'B-2026-0415', model: 'Strendt EX2', year: 2026, rows: 2000, toWrite: 2000, refusedValidation: 0, alreadyRegistered: 0, refusedRunning: 0, status: 'done', createdBy: 'connector', approvedBy: 'p-jonas', date: '2026-12-12', finishedAt: '2026-12-12T16:10' },
    { id: 'B-2026-0414', model: 'Strendt EX4', year: 2027, rows: 60, toWrite: 0, refusedValidation: 60, alreadyRegistered: 0, refusedRunning: 0, status: 'stopped', reason: 'File refused: the VIN column was missing', createdBy: 'p-malik', approvedBy: null, date: '2026-12-10' }
  ];
  const apiKeys = [
    { id: 'k1', name: 'ERP export · production', last4: '3f9a', createdAt: '2026-12-02', createdBy: 'p-lena', lastUsed: minutes(4) },
    { id: 'k2', name: 'Line 2 connector', last4: 'c11e', createdAt: '2026-12-02', createdBy: 'p-jonas', lastUsed: minutes(1) },
    { id: 'k3', name: 'Old test key', last4: '0b72', createdAt: '2026-11-20', createdBy: 'p-malik', lastUsed: null }
  ];
  const machines = [
    { id: 'line2-prover-01', status: 'running', rpm: 19, version: '1.4.0', seen: 'now' },
    { id: 'line2-prover-02', status: 'running', rpm: 18, version: '1.4.0', seen: 'now' },
    { id: 'line2-prover-03', status: 'idle', rpm: 0, version: '1.4.0', seen: '2 min ago' },
    { id: 'line2-prover-04', status: 'offline', rpm: null, version: '1.3.2', seen: '3 h ago' }
  ];

  /* Staff: verification cases, the directory lives on the businesses, and one correction being voted on. */
  const step = (state, detail, at) => ({ state, detail, at });
  const cases = [
    { id: 'case-applicant', name: 'Ashcombe Motors (demo)', kind: 'Trade', person: 'Alex Morgan', state: 'action', opened: '2026-12-15',
      steps: [step('verified', 'Found: Ashcombe Motors Ltd, active since 2014 (demo register)'), step('verified', 'Matches the register'), step('verified', 'ashcombe-motors.example.com'),
        step('review', 'Alex Morgan · document and face check sent 16 Dec'), step('action', 'Upload a board letter or register extract that names them'), step('not-started', 'Read and sign the trade terms'), step('not-started', 'VINPassport admits the profile once every step is done')] },
    { id: 'case-jordan', name: 'Jordan Vale', kind: 'Owner', person: 'Jordan Vale', state: 'review', opened: '2026-12-16', owner: true,
      steps: [step('verified', 'jordan.vale@example.com'), step('review', 'Driving licence (demo) · sent 16 Dec'), step('review', 'Matched against the document photo by the provider (demo)')] }
  ];
  const corrections = [
    { id: 'C-0007', label: 'Audi A4 · WAUZZZF47GA067890', title: 'Reading recorded against the wrong vehicle', raisedBy: 'biz-brightmere', raisedAt: '2026-12-16', votes: ['for', 'for', null, 'against', null], mine: 2, state: 'voting' }
  ];

  const devices = {
    trade: [{ id: 'd1', icon: 'laptop', label: 'Office laptop · passkey', note: 'This device' }, { id: 'd2', icon: 'device', label: 'Samsung Galaxy S24 · passkey', note: 'Last used today' }, { id: 'd3', icon: 'mail', label: 'sam.okafor@example.com · email link', note: 'Backup', email: true }],
    owner: [{ id: 'd1', icon: 'device', label: 'This phone · passkey', note: 'This device' }, { id: 'd2', icon: 'mail', label: 'jordan.vale@example.com · email link', note: 'Backup', email: true }],
    manufacturer: [{ id: 'd1', icon: 'laptop', label: 'Work laptop · passkey', note: 'This device' }, { id: 'd2', icon: 'mail', label: 'lena.hartmann@example.com · email link', note: 'Backup', email: true }],
    staff: [{ id: 'd1', icon: 'key', label: 'Security key · passkey', note: 'This device' }]
  };
  const notify = (on) => ({ requests: on, readings: on, refused: on, batches: on });

  return {
    v: VERSION, seededAt: now, viewAs: 'trade', speed: 'fast', signedIn: false,
    me: 'p-sam', email: 'sam.okafor@example.com',
    businesses, people, assets: [...stock, ...owned], records, certificates, requests, jobs, log,
    readings: [{ id: 'rc-transit', assetId: 'a-transit', recordId: 'r-transit', at: '2026-12-09T09:10', code: 'M2PE', state: 'waiting' }],
    handovers: [], batches, apiKeys, machines, cases, corrections, devices, batteries, verdicts: [],
    notify: { trade: notify(true), owner: notify(true), manufacturer: notify(true), staff: notify(true) },
    recovery: { trade: '2026-12-02', owner: '2026-09-02', manufacturer: '2026-12-02', staff: '2026-11-01' },
    applicant: null, invites: [],
    evidence: [], drafts: {}, prover: { laptop: 'none', phone: 'none' }, codesUsed: []
  };
}
