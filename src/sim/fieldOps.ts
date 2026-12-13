/** Field ops helpers for VSAT install training (look angles, MagN, clearance, job card). */

export type FieldChecklistItem = {
  id: string;
  label: string;
  group: 'safety' | 'tools' | 'site' | 'rf';
};

export const FIELD_CHECKLIST: FieldChecklistItem[] = [
  { id: 'ppe', label: 'PPE on (gloves, boots, hard hat if mast work)', group: 'safety' },
  { id: 'ground', label: 'Dish / mast bonded to site earth', group: 'safety' },
  { id: 'power', label: 'Isolation confirmed before coax connect', group: 'safety' },
  { id: 'ladder', label: 'Ladder / platform secured; spotter present', group: 'safety' },
  { id: 'compass', label: 'Compass / inclinometer calibrated', group: 'tools' },
  { id: 'meter', label: 'Satellite meter / modem GUI ready', group: 'tools' },
  { id: 'spanner', label: 'Az/El clamp tools + torque wrench', group: 'tools' },
  { id: 'coax', label: 'LNB / BUC coax and weather boots staged', group: 'tools' },
  { id: 'gps', label: 'Site GPS verified against work order', group: 'site' },
  { id: 'clear', label: 'Sky clearance surveyed toward look angle', group: 'site' },
  { id: 'mount', label: 'Mount plumb; Az bolts free then snug', group: 'site' },
  { id: 'noc', label: 'NOC informed · Tx authorize window open', group: 'rf' },
  { id: 'lnb', label: 'LNB LO / band / pol match work order', group: 'rf' },
  { id: 'buc', label: 'BUC 24/48 V and 10 MHz ref verified', group: 'rf' },
];

export const NOC_SCRIPT = [
  'Identify: installer name, site code, work-order ID',
  'Confirm satellite, beam, and Carrier ID assignment',
  'Request Tx authorize / hub forward carrier up',
  'Report coarse lock Es/No and Az/El/Pol readings',
  'Request peak assist if hub sees inbound',
  'Confirm cross-pol isolation with hub spectrum',
  'Close ticket with as-built Az/El/Pol + photos note',
] as const;

export const PROCEDURE_STEPS: Record<'acquire' | 'peak' | 'pole', string[]> = {
  acquire: [
    'Set Mag/True compass mode to match your field tool',
    'Slew Az to required look angle (±2°)',
    'Raise El to required elevation; clear obstacles',
    'Watch field meter rise; coarse-lock when score ≥ threshold',
    'Power modem ON · wait for SEARCHING → ACQUIRING',
    'Lock satellite when Es/No stable',
  ],
  peak: [
    'Loosen Az clamp slightly; nudge Az for max meter',
    'Nudge El in 0.05–0.1° steps through the peak',
    'Repeat Az then El until peak quality ≥ pass mark',
    'Torque Az/El clamps without moving boresight',
    'Record peaked Az / El on job card',
  ],
  pole: [
    'Rotate feed / OMT for max co-pol (meter peak)',
    'Ask NOC to check cross-pol null on hub',
    'Fine pol until isolation ≥ pass mark',
    'Mark pol scale; weather-seal feed boots',
    'Confirm peak & pole with NOC · close RF window if done',
  ],
};

/**
 * Rough magnetic declination (° East positive) for Nigeria training sites.
 * West African declination is typically slightly West (negative).
 */
export function magneticDeclination(lat: number, lon: number): number {
  const base = -1.2;
  const latTerm = (lat - 9) * -0.04;
  const lonTerm = (lon - 7) * 0.05;
  return Math.round((base + latTerm + lonTerm) * 10) / 10;
}

/** True Az (0=N CW) → magnetic compass reading. */
export function trueToMagnetic(trueAz: number, declEast: number): number {
  return normalizeAz(trueAz - declEast);
}

/** Magnetic compass reading → true Az. */
export function magneticToTrue(magAz: number, declEast: number): number {
  return normalizeAz(magAz + declEast);
}

export function normalizeAz(az: number): number {
  return ((az % 360) + 360) % 360;
}

export function parseCoord(v: string): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** IF ≈ |Rx − LO| for LNB downconversion (training display). */
export function ifFrequencyGhz(rxGhz: number, loGhz: number): number {
  return Math.abs(rxGhz - loGhz);
}

/**
 * Clearance: obstacle elevation angle toward satellite Az.
 * If obstacleEl >= targetEl, path is blocked.
 */
export function clearanceStatus(targetEl: number, obstacleEl: number) {
  const margin = targetEl - obstacleEl;
  if (margin < 0) return { ok: false, margin, label: 'BLOCKED — raise mount or clear line of sight' as const };
  if (margin < 5) return { ok: true, margin, label: 'MARGINAL — <5° clearance' as const };
  return { ok: true, margin, label: 'CLEAR' as const };
}

/** Rain fade penalty on field lock score (0–100). */
export function rainLockPenalty(rainDb: number): number {
  return Math.min(35, rainDb * 1.6);
}

/** Obstruction penalty when clearance is tight or blocked. */
export function obstructionLockPenalty(targetEl: number, obstacleEl: number): number {
  const { ok, margin } = clearanceStatus(targetEl, obstacleEl);
  if (!ok) return 55;
  if (margin < 5) return 12;
  return 0;
}

export function fieldLockScore(
  geometricScore: number,
  rainDb: number,
  targetEl: number | undefined,
  obstacleEl: number,
): number {
  const rainPen = rainLockPenalty(rainDb);
  const obsPen = targetEl != null ? obstructionLockPenalty(targetEl, obstacleEl) : 0;
  return Math.max(0, Math.min(100, geometricScore - rainPen - obsPen));
}

export type JobReportInput = {
  workOrder: string;
  site: string;
  remoteName: string;
  installer: string;
  lat: string;
  lon: string;
  satellite: string;
  dishM: string;
  band: string;
  buc: string;
  lnb: string;
  carrierId: string;
  trueAz: number;
  magAz: number;
  el: number;
  pol: number;
  decl: number;
  lockScore: number;
  peakQuality: number;
  isolation: number;
  satLocked: boolean;
  peakOk: boolean;
  poleOk: boolean;
  notes: string;
  checklistDone: string[];
  rainDb: number;
  obstacleEl: number;
};

export function buildJobReport(input: JobReportInput): string {
  const lines = [
    '=== SatHub Field Commission Job Card ===',
    `Work order: ${input.workOrder}`,
    `Site: ${input.site} (${input.remoteName})`,
    `Installer: ${input.installer}`,
    `GPS: ${input.lat}, ${input.lon}`,
    `Satellite: ${input.satellite}`,
    `Terminal: ${input.dishM} m · ${input.band} · BUC ${input.buc} · LNB LO ${input.lnb} GHz`,
    `Carrier ID: ${input.carrierId || '—'}`,
    '',
    '--- As-built pointing ---',
    `True Az: ${input.trueAz.toFixed(2)}°`,
    `Mag Az: ${input.magAz.toFixed(2)}° (decl ${input.decl.toFixed(1)}° E)`,
    `El: ${input.el.toFixed(2)}°`,
    `Pol skew: ${input.pol.toFixed(2)}°`,
    `Obstacle El toward sat: ${input.obstacleEl.toFixed(1)}°`,
    `Rain fade at install: ${input.rainDb.toFixed(1)} dB`,
    '',
    '--- Results ---',
    `Lock score: ${input.lockScore.toFixed(0)} · locked=${input.satLocked}`,
    `Peak quality: ${input.peakQuality.toFixed(0)}% · pass=${input.peakOk}`,
    `X-pol isolation: ${input.isolation.toFixed(1)} dB · pass=${input.poleOk}`,
    '',
    '--- Checklist completed ---',
    ...(input.checklistDone.length ? input.checklistDone.map((id) => `• ${id}`) : ['• (none)']),
    '',
    '--- Field notes ---',
    input.notes.trim() || '(none)',
    '',
    `Exported: ${new Date().toISOString()}`,
  ];
  return lines.join('\n');
}

export function newWorkOrderId(site: string): string {
  const slug = site.replace(/[^A-Za-z0-9]/g, '').slice(0, 6).toUpperCase() || 'SITE';
  const n = Math.floor(1000 + Math.random() * 9000);
  return `WO-${slug}-${n}`;
}
