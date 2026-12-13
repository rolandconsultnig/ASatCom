import { useEffect, useId, useMemo, useState } from 'react';
import { LOCK_SCORE_MIN, PEAK_SCORE_MIN, POLE_ISOLATION_MIN } from '../sim/constants';
import {
  FIELD_CHECKLIST,
  NOC_SCRIPT,
  PROCEDURE_STEPS,
  buildJobReport,
  clearanceStatus,
  fieldLockScore,
  ifFrequencyGhz,
  magneticDeclination,
  magneticToTrue,
  newWorkOrderId,
  parseCoord,
  trueToMagnetic,
} from '../sim/fieldOps';
import { downloadFile, fmt, pointingError } from '../sim/helpers';
import { FAMILY_LABEL, type SatTarget } from '../sim/satellites';
import type { ModemCfg, Remote } from '../types';
import { PointingSpectrumAnalyzer } from './PointingSpectrumAnalyzer';

export type PointingMode = 'acquire' | 'peak' | 'pole';

type Props = {
  open: boolean;
  onClose: () => void;
  mode: PointingMode;
  onMode: (m: PointingMode) => void;
  remote: Remote;
  cfg: ModemCfg;
  carrierId: string;
  rain: number;
  onRain: (v: number) => void;
  satTarget: SatTarget | null;
  satellites: SatTarget[];
  selectedSatId: string | null;
  onSelectSat: (id: string) => void;
  az: number;
  el: number;
  pol: number;
  onAz: (v: number) => void;
  onEl: (v: number) => void;
  onPol: (v: number) => void;
  lockScore: number;
  peakQuality: number;
  isolation: number;
  satLocked: boolean;
  peakOk: boolean;
  poleOk: boolean;
  peakPoleConfirmed: boolean;
  modemPower: boolean;
  onTogglePower: () => void;
  onLockSatellite: () => void;
  onConfirmPeakPole: () => void;
};

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

/** Compass bearing label for field Az (0=N, 90=E, 180=S, 270=W). */
function azBearing(az: number) {
  const a = ((az % 360) + 360) % 360;
  const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(a / 45) % 8;
  return `${names[idx]} ${fmt(a, 1)}°`;
}

export function VsatPointingModal(props: Props) {
  const {
    open, onClose, mode, onMode,
    remote, cfg, carrierId, rain, onRain,
    satTarget, satellites, selectedSatId, onSelectSat,
    az, el, pol, onAz, onEl, onPol,
    lockScore, peakQuality, isolation,
    satLocked, peakOk, poleOk, peakPoleConfirmed,
    modemPower, onTogglePower, onLockSatellite, onConfirmPeakPole,
  } = props;

  const gid = useId();
  const [compassMode, setCompassMode] = useState<'true' | 'mag'>('true');
  const [obstacleEl, setObstacleEl] = useState(8);
  const [fieldNotes, setFieldNotes] = useState('');
  const [workOrder, setWorkOrder] = useState(() => newWorkOrderId(remote.site));
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [nocDone, setNocDone] = useState<Record<number, boolean>>({});
  const [leftTab, setLeftTab] = useState<'job' | 'checklist' | 'look'>('job');
  const [rightTab, setRightTab] = useState<'noc' | 'wx' | 'notes'>('noc');

  const lat = parseCoord(cfg.lat) ?? 9.0765;
  const lon = parseCoord(cfg.lon) ?? 7.3986;
  const decl = magneticDeclination(lat, lon);
  const magAz = trueToMagnetic(az, decl);
  const displayAz = compassMode === 'mag' ? magAz : az;
  const targetTrueAz = satTarget?.targetAz;
  const targetMagAz = targetTrueAz != null ? trueToMagnetic(targetTrueAz, decl) : null;
  const targetDisplayAz = compassMode === 'mag' ? targetMagAz : targetTrueAz;

  const err = satTarget ? pointingError(az, el, satTarget.targetAz, satTarget.targetEl) : 99;
  const polErr = satTarget ? Math.abs(pol - satTarget.targetPol) : 99;
  const daz = satTarget
    ? Math.min(Math.abs(az - satTarget.targetAz), 360 - Math.abs(az - satTarget.targetAz))
    : 0;
  const del = satTarget ? Math.abs(el - satTarget.targetEl) : 0;

  const effectiveLock = fieldLockScore(lockScore, rain, satTarget?.targetEl, obstacleEl);
  const clear = satTarget
    ? clearanceStatus(satTarget.targetEl, obstacleEl)
    : clearanceStatus(45, obstacleEl);

  const rx = Number(cfg.rxFreq) || 12.5;
  const lo = Number(cfg.lnb) || 10.6;
  const ifGhz = ifFrequencyGhz(rx, lo);
  const dishM = Number(cfg.dish || remote.dish) || 1.8;

  const checklistPct = Math.round(
    (FIELD_CHECKLIST.filter((c) => checked[c.id]).length / FIELD_CHECKLIST.length) * 100,
  );
  const nocPct = Math.round(
    (NOC_SCRIPT.filter((_, i) => nocDone[i]).length / NOC_SCRIPT.length) * 100,
  );

  useEffect(() => {
    if (!open) return;
    setWorkOrder(newWorkOrderId(remote.site));
  }, [open, remote.id, remote.site]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      const step = e.shiftKey ? 0.05 : e.altKey ? 1 : 0.25;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onAz(clamp(az - step, 0, 360));
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        onAz(clamp(az + step, 0, 360));
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        onEl(clamp(el + step, 0, 90));
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        onEl(clamp(el - step, 0, 90));
      }
      if (e.key === '[' || e.key === 'PageDown') {
        e.preventDefault();
        onPol(clamp(pol - step, -90, 90));
      }
      if (e.key === ']' || e.key === 'PageUp') {
        e.preventDefault();
        onPol(clamp(pol + step, -90, 90));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, az, el, pol, onAz, onEl, onPol, onClose]);

  if (!open) return null;

  const setDisplayAz = (v: number) => {
    const next = compassMode === 'mag' ? magneticToTrue(v, decl) : v;
    onAz(clamp(next, 0, 360));
  };

  const nudge = (axis: 'az' | 'el' | 'pol', delta: number) => {
    if (axis === 'az') onAz(clamp(az + delta, 0, 360));
    if (axis === 'el') onEl(clamp(el + delta, 0, 90));
    if (axis === 'pol') onPol(clamp(pol + delta, -90, 90));
  };

  const snapNear = () => {
    if (!satTarget) return;
    onAz(satTarget.targetAz + (Math.random() * 1.2 - 0.6));
    onEl(satTarget.targetEl + (Math.random() * 0.9 - 0.45));
    onPol(satTarget.targetPol + (Math.random() * 2 - 1));
  };

  const snapExact = () => {
    if (!satTarget) return;
    onAz(satTarget.targetAz);
    onEl(satTarget.targetEl);
    onPol(satTarget.targetPol);
  };

  const exportReport = () => {
    const text = buildJobReport({
      workOrder,
      site: remote.site,
      remoteName: remote.name,
      installer: cfg.installer,
      lat: cfg.lat,
      lon: cfg.lon,
      satellite: satTarget?.name ?? '—',
      dishM: String(dishM),
      band: cfg.band,
      buc: cfg.buc,
      lnb: cfg.lnb,
      carrierId,
      trueAz: az,
      magAz,
      el,
      pol,
      decl,
      lockScore: effectiveLock,
      peakQuality,
      isolation,
      satLocked,
      peakOk,
      poleOk,
      notes: fieldNotes,
      checklistDone: FIELD_CHECKLIST.filter((c) => checked[c.id]).map((c) => c.label),
      rainDb: rain,
      obstacleEl,
    });
    downloadFile(`${workOrder}-field-report.txt`, text);
  };

  const canLock =
    !!satTarget &&
    effectiveLock >= LOCK_SCORE_MIN &&
    modemPower &&
    clear.ok &&
    checklistPct >= 50;

  return (
    <div className="vsat-modal" role="dialog" aria-modal="true" aria-labelledby={`${gid}-title`}>
      <button type="button" className="vsat-modal__backdrop" aria-label="Close pointing workbench" onClick={onClose} />
      <div className="vsat-modal__panel vsat-modal__panel--enterprise">
        <header className="vsat-modal__head">
          <div>
            <p className="vsat-modal__eyebrow">iSite · Enterprise field Az/El workbench</p>
            <h2 id={`${gid}-title`} className="vsat-modal__title">
              Antenna pointing · live field ops
            </h2>
            <p className="vsat-modal__sub">
              {workOrder} · {remote.name} · {remote.site} · {fmt(dishM, 1)} m {cfg.band}
              {satTarget ? ` · ${satTarget.name}` : ''} · installer {cfg.installer}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 items-start">
            <button type="button" className="vsat-modal__btn" onClick={exportReport}>
              Export job card
            </button>
            <button type="button" className="vsat-modal__close" onClick={onClose}>
              Close
            </button>
          </div>
        </header>

        <div className="vsat-modal__modes" role="tablist" aria-label="Pointing mode">
          {(
            [
              ['acquire', '1 · Acquire / lock'],
              ['peak', '2 · Peak carrier'],
              ['pole', '3 · Pole / cross-pol'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={mode === id}
              className={`vsat-modal__mode ${mode === id ? 'is-active' : ''}`}
              onClick={() => onMode(id)}
            >
              {label}
            </button>
          ))}
          <span className="vsat-modal__mode-meta mono">
            Checklist {checklistPct}% · NOC {nocPct}% · Field lock {fmt(effectiveLock, 0)}
          </span>
        </div>

        <div className="vsat-modal__enterprise">
          {/* —— LEFT SIDEBAR —— */}
          <aside className="vsat-sidebar vsat-sidebar--left">
            <div className="vsat-sidebar__tabs">
              {(
                [
                  ['job', 'Job card'],
                  ['look', 'Look angles'],
                  ['checklist', 'Pre-flight'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`vsat-sidebar__tab ${leftTab === id ? 'is-active' : ''}`}
                  onClick={() => setLeftTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {leftTab === 'job' && (
              <div className="vsat-sidebar__body space-y-3">
                <label className="vsat-field">
                  <span>Work order</span>
                  <input value={workOrder} onChange={(e) => setWorkOrder(e.target.value)} />
                </label>
                <div className="vsat-kpi-grid">
                  <div className="vsat-kpi">
                    <span>Site GPS</span>
                    <strong className="mono">{cfg.lat}, {cfg.lon}</strong>
                  </div>
                  <div className="vsat-kpi">
                    <span>Declination</span>
                    <strong className="mono">{fmt(decl, 1)}° E</strong>
                  </div>
                  <div className="vsat-kpi">
                    <span>Carrier ID</span>
                    <strong className="mono">{carrierId || '—'}</strong>
                  </div>
                  <div className="vsat-kpi">
                    <span>RF chain</span>
                    <strong className="mono">
                      {cfg.buc} BUC · LO {cfg.lnb}
                    </strong>
                  </div>
                </div>
                <label className="vsat-field">
                  <span>Satellite assignment</span>
                  <select value={selectedSatId ?? ''} onChange={(e) => onSelectSat(e.target.value)}>
                    <option value="">Choose satellite…</option>
                    {satellites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} · {FAMILY_LABEL[s.family]}
                      </option>
                    ))}
                  </select>
                </label>
                {satTarget && (
                  <div className="vsat-callout">
                    <div className="font-semibold text-[12px]">{satTarget.name}</div>
                    <div className="text-[11px] text-[var(--muted)] mt-0.5">{satTarget.location}</div>
                    <div className="mono text-[11px] mt-1.5 text-[var(--accent-text)]">
                      Required True Az {fmt(satTarget.targetAz, 1)}° · El {fmt(satTarget.targetEl, 1)}° · Pol{' '}
                      {fmt(satTarget.targetPol, 1)}°
                    </div>
                  </div>
                )}
                <div className="vsat-kpi-grid">
                  <div className="vsat-kpi">
                    <span>Tx / Rx</span>
                    <strong className="mono">
                      {cfg.txFreq} / {cfg.rxFreq} GHz
                    </strong>
                  </div>
                  <div className="vsat-kpi">
                    <span>LNB IF</span>
                    <strong className="mono">{fmt(ifGhz, 3)} GHz</strong>
                  </div>
                </div>
              </div>
            )}

            {leftTab === 'look' && (
              <div className="vsat-sidebar__body space-y-3">
                <div className="vsat-toggle-row">
                  <span>Compass reference</span>
                  <div className="vsat-toggle">
                    <button
                      type="button"
                      className={compassMode === 'true' ? 'is-active' : ''}
                      onClick={() => setCompassMode('true')}
                    >
                      True N
                    </button>
                    <button
                      type="button"
                      className={compassMode === 'mag' ? 'is-active' : ''}
                      onClick={() => setCompassMode('mag')}
                    >
                      Mag N
                    </button>
                  </div>
                </div>
                <p className="text-[11px] text-[var(--muted2)]">
                  Mag Az = True Az − declination ({fmt(decl, 1)}° E). Match the compass you carry in the field.
                </p>
                <div className="vsat-modal__readouts">
                  <div className="vsat-modal__readout">
                    <span>True Azimuth</span>
                    <strong className="mono">{azBearing(az)}</strong>
                  </div>
                  <div className="vsat-modal__readout">
                    <span>Magnetic Azimuth</span>
                    <strong className="mono">{azBearing(magAz)}</strong>
                  </div>
                  <div className="vsat-modal__readout">
                    <span>Elevation</span>
                    <strong className="mono">{fmt(el, 2)}° above horizon</strong>
                  </div>
                  <div className="vsat-modal__readout">
                    <span>Polarization</span>
                    <strong className="mono">{fmt(pol, 2)}° skew · {cfg.pol}</strong>
                  </div>
                  {satTarget && (
                    <>
                      <div className="vsat-modal__readout">
                        <span>ΔAz / ΔEl</span>
                        <strong className="mono">
                          {fmt(daz, 2)}° / {fmt(del, 2)}°
                        </strong>
                      </div>
                      <div className="vsat-modal__readout">
                        <span>Target ({compassMode === 'mag' ? 'Mag' : 'True'} Az)</span>
                        <strong className="mono">
                          {targetDisplayAz != null ? `${fmt(targetDisplayAz, 1)}°` : '—'}
                        </strong>
                      </div>
                    </>
                  )}
                </div>
                <div className="space-y-3">
                  <AxisControl
                    label={compassMode === 'mag' ? 'Azimuth (magnetic compass)' : 'Azimuth (true north)'}
                    hint="0° = North · 90° = East · clockwise"
                    value={displayAz}
                    unit="°"
                    min={0}
                    max={360}
                    step={mode === 'peak' || mode === 'pole' ? 0.05 : 0.1}
                    onChange={setDisplayAz}
                    onNudge={(d) => nudge('az', d)}
                    fine={mode !== 'acquire'}
                  />
                  <AxisControl
                    label="Elevation (inclinometer)"
                    hint="0° = horizon · 90° = zenith"
                    value={el}
                    unit="°"
                    min={0}
                    max={90}
                    step={mode === 'peak' || mode === 'pole' ? 0.05 : 0.1}
                    onChange={onEl}
                    onNudge={(d) => nudge('el', d)}
                    fine={mode !== 'acquire'}
                  />
                  <AxisControl
                    label="Feed pol skew"
                    hint="Rotate OMT / feed for max co-pol"
                    value={pol}
                    unit="°"
                    min={-90}
                    max={90}
                    step={0.05}
                    onChange={onPol}
                    onNudge={(d) => nudge('pol', d)}
                    fine
                  />
                </div>
                <p className="text-[10px] text-[var(--muted2)]">
                  Keys: ←→ Az · ↑↓ El · [ ] pol · Shift=fine · Alt=coarse
                </p>
              </div>
            )}

            {leftTab === 'checklist' && (
              <div className="vsat-sidebar__body space-y-3">
                <div className="flex justify-between text-[12px]">
                  <span className="font-semibold">Pre-install checklist</span>
                  <span className="mono text-[var(--accent-text)]">{checklistPct}%</span>
                </div>
                <div className="h-1.5 bg-[var(--track)] rounded-full overflow-hidden">
                  <div className="h-full bg-emerald-500 transition-all" style={{ width: `${checklistPct}%` }} />
                </div>
                {(['safety', 'tools', 'site', 'rf'] as const).map((group) => (
                  <div key={group}>
                    <div className="vsat-sidebar__section-title">{group}</div>
                    <ul className="vsat-check-list">
                      {FIELD_CHECKLIST.filter((c) => c.group === group).map((c) => (
                        <li key={c.id}>
                          <label>
                            <input
                              type="checkbox"
                              checked={!!checked[c.id]}
                              onChange={(e) => setChecked((p) => ({ ...p, [c.id]: e.target.checked }))}
                            />
                            <span>{c.label}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                <p className="text-[10px] text-[var(--muted2)]">
                  Lock requires ≥50% checklist + clear LOS + modem power.
                </p>
              </div>
            )}
          </aside>

          {/* —— CENTER —— */}
          <div className="vsat-modal__sky">
            <div className="vsat-modal__views">
              <DishElevationView
                gid={`${gid}-el`}
                el={el}
                targetEl={satTarget?.targetEl}
                dishM={dishM}
                lockScore={effectiveLock}
                pol={pol}
                obstacleEl={obstacleEl}
              />
              <DishAzimuthView
                gid={`${gid}-az`}
                az={az}
                targetAz={satTarget?.targetAz}
                dishM={dishM}
                locked={satLocked}
                compassMode={compassMode}
                decl={decl}
              />
            </div>

            <div className="vsat-modal__field-meter" aria-label="Field signal meter">
              <div className="vsat-modal__field-meter-label">
                <span>Field meter · Es/No (rain & clearance applied)</span>
                <span className={`mono font-bold ${effectiveLock >= LOCK_SCORE_MIN ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {fmt(effectiveLock / 5, 1)} dB-Hz equiv · {fmt(effectiveLock, 0)}
                </span>
              </div>
              <div className="vsat-modal__field-bars">
                {Array.from({ length: 24 }).map((_, i) => {
                  const thr = ((i + 1) / 24) * 100;
                  const on = effectiveLock >= thr;
                  return (
                    <span
                      key={i}
                      className={`vsat-modal__field-bar ${on ? (thr >= LOCK_SCORE_MIN ? 'is-good' : 'is-warm') : ''}`}
                    />
                  );
                })}
              </div>
            </div>

            <PointingSpectrumAnalyzer
              lockScore={effectiveLock}
              peakQuality={peakQuality}
              isolation={isolation}
              modemPower={modemPower}
              ifGhz={ifGhz}
              rxGhz={rx}
              band={cfg.band}
              carrierId={carrierId}
              satLocked={satLocked}
              mode={mode}
            />

            <div className="vsat-modal__meters vsat-modal__meters--3">
              <Meter
                label="Acquire / lock"
                value={effectiveLock}
                max={100}
                good={effectiveLock >= LOCK_SCORE_MIN}
                text={`${fmt(effectiveLock, 0)} / 100`}
                hint={`Geo ${fmt(lockScore, 0)} − rain/obs · need ≥ ${LOCK_SCORE_MIN}`}
              />
              <Meter
                label="Peak quality"
                value={peakQuality}
                max={100}
                good={peakOk}
                text={`${fmt(peakQuality, 0)}%`}
                hint={`Fine Az/El · need ≥ ${PEAK_SCORE_MIN}%`}
              />
              <Meter
                label="Cross-pol isolation"
                value={isolation}
                max={40}
                good={poleOk}
                text={`${fmt(isolation, 1)} dB`}
                hint={`Pol error ${fmt(polErr, 2)}° · need ≥ ${POLE_ISOLATION_MIN} dB`}
              />
            </div>

            <div className="vsat-procedure">
              <div className="vsat-sidebar__section-title">Field procedure · {mode}</div>
              <ol>
                {PROCEDURE_STEPS[mode].map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </div>

            <div className="vsat-modal__stats mono text-[12px] text-[var(--muted)]">
              Pointing error {fmt(err, 2)}° · {compassMode === 'mag' ? 'Mag' : 'True'} {azBearing(displayAz)} · El{' '}
              {fmt(el, 2)}° · LOS {clear.label}
              {satLocked ? ' · CARRIER LOCK' : ''}
              {peakPoleConfirmed ? ' · PEAK/POLE DONE' : ''}
            </div>

            <div className="flex flex-wrap gap-2">
              <button type="button" className="vsat-modal__btn" onClick={onTogglePower}>
                Modem {modemPower ? 'ON' : 'OFF'}
              </button>
              <button type="button" className="vsat-modal__btn" onClick={snapNear} disabled={!satTarget}>
                Rough slew near target
              </button>
              <button type="button" className="vsat-modal__btn" onClick={snapExact} disabled={!satTarget}>
                Align to look angles
              </button>
            </div>
          </div>

          {/* —— RIGHT SIDEBAR —— */}
          <aside className="vsat-sidebar vsat-sidebar--right">
            <div className="vsat-sidebar__tabs">
              {(
                [
                  ['noc', 'NOC'],
                  ['wx', 'Weather / LOS'],
                  ['notes', 'Notes'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`vsat-sidebar__tab ${rightTab === id ? 'is-active' : ''}`}
                  onClick={() => setRightTab(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {rightTab === 'noc' && (
              <div className="vsat-sidebar__body space-y-3">
                <div className="flex justify-between text-[12px]">
                  <span className="font-semibold">NOC coordination script</span>
                  <span className="mono text-[var(--accent-text)]">{nocPct}%</span>
                </div>
                <div className="h-1.5 bg-[var(--track)] rounded-full overflow-hidden">
                  <div className="h-full bg-cyan-400 transition-all" style={{ width: `${nocPct}%` }} />
                </div>
                <ul className="vsat-check-list">
                  {NOC_SCRIPT.map((line, i) => (
                    <li key={line}>
                      <label>
                        <input
                          type="checkbox"
                          checked={!!nocDone[i]}
                          onChange={(e) => setNocDone((p) => ({ ...p, [i]: e.target.checked }))}
                        />
                        <span>
                          <strong className="mono text-[10px] text-[var(--muted2)]">{i + 1}.</strong> {line}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
                <div className="vsat-callout">
                  <div className="text-[11px] font-semibold">Readback to NOC</div>
                  <p className="mono text-[11px] mt-1">
                    {workOrder} · Az T{fmt(az, 1)}/M{fmt(magAz, 1)} · El {fmt(el, 1)} · Pol {fmt(pol, 1)} · Es
                    {fmt(effectiveLock / 5, 1)} · Xpol {fmt(isolation, 1)} dB
                  </p>
                </div>
              </div>
            )}

            {rightTab === 'wx' && (
              <div className="vsat-sidebar__body space-y-3">
                <div>
                  <div className="flex justify-between text-[13px]">
                    <span className="font-medium">Rain fade</span>
                    <span className="mono text-amber-300">{fmt(rain, 1)} dB</span>
                  </div>
                  <input
                    aria-label="Rain fade"
                    type="range"
                    min={0}
                    max={20}
                    step={0.1}
                    value={rain}
                    onChange={(e) => onRain(Number(e.target.value))}
                    className="w-full"
                  />
                  <p className="text-[10px] text-[var(--muted2)]">
                    Rain lowers field lock score — practice peaking under fade like a live install day.
                  </p>
                </div>
                <div>
                  <div className="flex justify-between text-[13px]">
                    <span className="font-medium">Obstacle elevation (toward sat)</span>
                    <span className="mono">{fmt(obstacleEl, 1)}°</span>
                  </div>
                  <input
                    aria-label="Obstacle elevation"
                    type="range"
                    min={0}
                    max={70}
                    step={0.5}
                    value={obstacleEl}
                    onChange={(e) => setObstacleEl(Number(e.target.value))}
                    className="w-full"
                  />
                  <p className={`text-[11px] mt-1 ${clear.ok ? (clear.margin < 5 ? 'text-amber-300' : 'text-emerald-300') : 'text-red-300'}`}>
                    {clear.label}
                    {satTarget ? ` · margin ${fmt(clear.margin, 1)}° vs El ${fmt(satTarget.targetEl, 1)}°` : ''}
                  </p>
                </div>
                <div className="vsat-callout">
                  <div className="text-[11px] font-semibold">LOS survey tip</div>
                  <p className="text-[11px] text-[var(--muted)] mt-1">
                    Walk the boresight: trees, rooftops, and masts that sit above required El will kill lock even
                    with perfect Az. Raise the mount or relocate the pad.
                  </p>
                </div>
              </div>
            )}

            {rightTab === 'notes' && (
              <div className="vsat-sidebar__body space-y-3">
                <label className="vsat-field">
                  <span>Field notes / as-built</span>
                  <textarea
                    rows={10}
                    value={fieldNotes}
                    onChange={(e) => setFieldNotes(e.target.value)}
                    placeholder="Pad type, serials, photos taken, NOC ticket #, anomalies…"
                  />
                </label>
                <button type="button" className="vsat-modal__btn w-full" onClick={exportReport}>
                  Download job card (.txt)
                </button>
                <p className="text-[10px] text-[var(--muted2)]">
                  Export includes Az (true/mag), El, Pol, checklist, rain, clearance, and results — use for classroom
                  field reports.
                </p>
              </div>
            )}
          </aside>
        </div>

        <footer className="vsat-modal__foot">
          {mode === 'acquire' && (
            <button
              type="button"
              className="vsat-modal__primary"
              disabled={!canLock || satLocked}
              onClick={onLockSatellite}
              title={
                !clear.ok
                  ? 'Clear line of sight first'
                  : checklistPct < 50
                    ? 'Complete at least half the pre-flight checklist'
                    : undefined
              }
            >
              {satLocked ? 'Satellite locked' : 'Lock to satellite'}
            </button>
          )}
          {mode === 'peak' && (
            <button
              type="button"
              className="vsat-modal__primary"
              disabled={!peakOk}
              onClick={() => onMode('pole')}
            >
              {peakOk ? 'Peak OK — continue to pole' : `Peak until ≥ ${PEAK_SCORE_MIN}%`}
            </button>
          )}
          {mode === 'pole' && (
            <button
              type="button"
              className="vsat-modal__primary"
              disabled={!peakOk || !poleOk || !satLocked}
              onClick={() => {
                onConfirmPeakPole();
                onClose();
              }}
            >
              {peakPoleConfirmed ? 'Peak & pole confirmed' : 'Confirm peak & pole'}
            </button>
          )}
          <button type="button" className="vsat-modal__btn" onClick={onClose}>
            Done · return to iSite
          </button>
        </footer>
      </div>
    </div>
  );
}

/** Side view: parabolic dish on Az/El mount — elevation tips the reflector from horizon. */
function DishElevationView({
  gid,
  el,
  targetEl,
  dishM,
  lockScore,
  pol,
  obstacleEl,
}: {
  gid: string;
  el: number;
  targetEl?: number;
  dishM: number;
  lockScore: number;
  pol: number;
  obstacleEl: number;
}) {
  const tip = -el;
  const dishScale = 0.75 + (dishM / 2.4) * 0.35;
  const beamGood = lockScore >= LOCK_SCORE_MIN;
  const beamLen = 95 + el * 0.2;
  const beamPath = useMemo(() => {
    const rad = (el * Math.PI) / 180;
    return {
      x2: 118 + Math.cos(rad) * beamLen,
      y2: 112 - Math.sin(rad) * beamLen,
    };
  }, [el, beamLen]);

  const obsRad = (obstacleEl * Math.PI) / 180;
  const obsX = 118 + Math.cos(obsRad) * 55;
  const obsY = 112 - Math.sin(obsRad) * 55;

  return (
    <div className="vsat-modal__view-card">
      <div className="vsat-modal__view-title">Elevation · side view (Az/El mount)</div>
      <svg viewBox="0 0 280 200" className="vsat-modal__dish-svg" role="img" aria-label={`Dish elevation ${fmt(el, 1)} degrees`}>
        <defs>
          <linearGradient id={`${gid}-sky`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9ec9ff" />
            <stop offset="55%" stopColor="#d8e9ff" />
            <stop offset="100%" stopColor="#e8f0e0" />
          </linearGradient>
          <linearGradient id={`${gid}-dish`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#e8eef3" />
            <stop offset="55%" stopColor="#9aa8b5" />
            <stop offset="100%" stopColor="#4b5563" />
          </linearGradient>
          <linearGradient id={`${gid}-ground`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8fbc6b" />
            <stop offset="100%" stopColor="#5a8a3c" />
          </linearGradient>
          <filter id={`${gid}-soft`} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="2" stdDeviation="2" floodOpacity="0.25" />
          </filter>
        </defs>

        <rect x="0" y="0" width="280" height="200" fill={`url(#${gid}-sky)`} rx="10" />

        <line x1="20" y1="112" x2="260" y2="112" stroke="rgba(30,40,50,0.35)" strokeWidth="1" strokeDasharray="3 3" />
        <text x="248" y="108" fontSize="8" fill="#334" textAnchor="end">Horizon 0°</text>
        <path d="M118 112 A 72 72 0 0 1 190 40" fill="none" stroke="rgba(76,1,168,0.35)" strokeWidth="1.2" />
        {[0, 30, 60, 90].map((deg) => {
          const r = (deg * Math.PI) / 180;
          const x = 118 + Math.cos(r) * 72;
          const y = 112 - Math.sin(r) * 72;
          return (
            <g key={deg}>
              <line x1="118" y1="112" x2={x} y2={y} stroke="rgba(76,1,168,0.2)" strokeWidth="1" />
              <text x={x + 4} y={y + 3} fontSize="8" fill="#4c01a8" fontWeight="600">
                {deg}°
              </text>
            </g>
          );
        })}

        {/* Obstacle / tree clearance wedge */}
        <path
          d={`M118 112 L ${obsX} ${obsY} L 200 150 L 118 150 Z`}
          fill="rgba(120,80,40,0.18)"
          stroke="rgba(120,60,20,0.35)"
          strokeWidth="1"
        />
        <text x={obsX + 4} y={obsY} fontSize="7" fill="#7c2d12" fontWeight="700">
          Obst {fmt(obstacleEl, 0)}°
        </text>

        {targetEl != null && (
          <g opacity="0.75">
            <line
              x1="118"
              y1="112"
              x2={118 + Math.cos((targetEl * Math.PI) / 180) * 80}
              y2={112 - Math.sin((targetEl * Math.PI) / 180) * 80}
              stroke="#ff1a8c"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
            <text
              x={118 + Math.cos((targetEl * Math.PI) / 180) * 88}
              y={112 - Math.sin((targetEl * Math.PI) / 180) * 88}
              fontSize="8"
              fill="#be185d"
              fontWeight="700"
            >
              SAT El {fmt(targetEl, 0)}°
            </text>
          </g>
        )}

        <rect x="0" y="150" width="280" height="50" fill={`url(#${gid}-ground)`} />
        <ellipse cx="118" cy="152" rx="40" ry="7" fill="#6b7280" opacity="0.55" />
        <rect x="106" y="124" width="24" height="30" rx="2" fill="#4b5563" />
        <rect x="111" y="112" width="14" height="16" rx="1" fill="#374151" />

        <g filter={`url(#${gid}-soft)`}>
          <rect x="109" y="104" width="18" height="14" rx="2" fill="#1f2937" />
          <g transform={`translate(118 112) rotate(${tip})`}>
            <rect x="4" y="-4" width="28" height="8" rx="1.5" fill="#374151" />
            <g transform={`scale(${dishScale})`}>
              <ellipse cx="48" cy="0" rx="12" ry="36" fill={`url(#${gid}-dish)`} stroke="#1f2937" strokeWidth="1.3" />
              <ellipse cx="52" cy="0" rx="5" ry="30" fill="rgba(255,255,255,0.28)" />
              <path d="M54 -34 Q 68 0 54 34" fill="none" stroke="#111827" strokeWidth="1.6" />
              <path d="M42 -34 Q 36 0 42 34" fill="none" stroke="#cbd5e1" strokeWidth="1.2" opacity="0.7" />
            </g>
            <line x1="58" y1="-2" x2="88" y2="-14" stroke="#6b7280" strokeWidth="1.6" />
            <line x1="58" y1="2" x2="88" y2="14" stroke="#6b7280" strokeWidth="1.6" />
            <g transform={`translate(94 0) rotate(${pol * 0.4})`}>
              <rect x="-10" y="-5" width="16" height="10" rx="1.5" fill="#111827" />
              <rect x="4" y="-3.5" width="9" height="7" rx="1" fill="#f59e0b" />
              <text x="0" y="16" fontSize="6" fill="#92400e" textAnchor="middle">
                LNB
              </text>
            </g>
          </g>
        </g>

        <line
          x1="118"
          y1="112"
          x2={beamPath.x2}
          y2={beamPath.y2}
          stroke={beamGood ? '#059669' : '#d97706'}
          strokeWidth="2"
          strokeDasharray={beamGood ? undefined : '5 4'}
          opacity="0.85"
        />
        <circle cx={beamPath.x2} cy={beamPath.y2} r="4" fill={beamGood ? '#10b981' : '#f59e0b'} opacity="0.9" />

        <text x="14" y="18" fontSize="10" fontWeight="700" fill="#1e293b">
          El {fmt(el, 1)}°
        </text>
        <text x="14" y="30" fontSize="8" fill="#475569">
          {fmt(dishM, 1)} m · 0° horizon / 90° zenith
        </text>
      </svg>
    </div>
  );
}

/** Top-down: dish boresight on compass — azimuth from North. */
function DishAzimuthView({
  gid,
  az,
  targetAz,
  dishM,
  locked,
  compassMode,
  decl,
}: {
  gid: string;
  az: number;
  targetAz?: number;
  dishM: number;
  locked: boolean;
  compassMode: 'true' | 'mag';
  decl: number;
}) {
  const dishScale = 0.7 + (dishM / 2.4) * 0.4;
  const showAz = compassMode === 'mag' ? trueToMagnetic(az, decl) : az;
  const needle = ((90 - showAz) * Math.PI) / 180;
  const tipX = 100 + Math.cos(needle) * 62;
  const tipY = 100 - Math.sin(needle) * 62;

  const showTarget = targetAz != null
    ? (compassMode === 'mag' ? trueToMagnetic(targetAz, decl) : targetAz)
    : null;
  const targetNeedle = showTarget != null ? ((90 - showTarget) * Math.PI) / 180 : null;
  const tX = targetNeedle != null ? 100 + Math.cos(targetNeedle) * 70 : 0;
  const tY = targetNeedle != null ? 100 - Math.sin(targetNeedle) * 70 : 0;

  return (
    <div className="vsat-modal__view-card">
      <div className="vsat-modal__view-title">
        Azimuth · plan view ({compassMode === 'mag' ? 'magnetic' : 'true'} N)
      </div>
      <svg viewBox="0 0 200 200" className="vsat-modal__dish-svg" role="img" aria-label={`Dish azimuth ${fmt(showAz, 1)} degrees`}>
        <defs>
          <radialGradient id={`${gid}-pad`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e5e7eb" />
            <stop offset="100%" stopColor="#9ca3af" />
          </radialGradient>
        </defs>
        <rect x="0" y="0" width="200" height="200" rx="10" fill="#eef2f6" />
        <circle cx="100" cy="100" r="88" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.5" />
        <circle cx="100" cy="100" r="70" fill="none" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="2 3" />

        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
          const r = ((90 - a) * Math.PI) / 180;
          const x1 = 100 + Math.cos(r) * 74;
          const y1 = 100 - Math.sin(r) * 74;
          const x2 = 100 + Math.cos(r) * 84;
          const y2 = 100 - Math.sin(r) * 84;
          const lx = 100 + Math.cos(r) * 92;
          const ly = 100 - Math.sin(r) * 92;
          const label = a === 0 ? 'N' : a === 90 ? 'E' : a === 180 ? 'S' : a === 270 ? 'W' : `${a}°`;
          return (
            <g key={a}>
              <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#64748b" strokeWidth={a % 90 === 0 ? 2 : 1} />
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize={a % 90 === 0 ? 11 : 8} fontWeight="700" fill={a % 90 === 0 ? '#4c01a8' : '#64748b'}>
                {label}
              </text>
            </g>
          );
        })}

        {targetNeedle != null && (
          <g>
            <line x1="100" y1="100" x2={tX} y2={tY} stroke="#ff1a8c" strokeWidth="2" strokeDasharray="5 4" opacity="0.85" />
            <circle cx={tX} cy={tY} r="5" fill="#ff1a8c" />
            <text x={tX} y={tY - 8} textAnchor="middle" fontSize="8" fill="#be185d" fontWeight="700">
              SAT
            </text>
          </g>
        )}

        <circle cx="100" cy="100" r="16" fill={`url(#${gid}-pad)`} stroke="#4b5563" strokeWidth="1" />
        <circle cx="100" cy="100" r="6" fill="#1f2937" />

        <g transform={`translate(100 100) rotate(${showAz}) scale(${dishScale})`}>
          <ellipse cx="0" cy="-30" rx="20" ry="9" fill="#9aa8b5" stroke="#374151" strokeWidth="1.1" />
          <path d="M-20 -30 Q 0 -52 20 -30" fill="#c5ced6" stroke="#374151" strokeWidth="1.1" />
          <path d="M-16 -32 Q 0 -44 16 -32" fill="none" stroke="#e5e7eb" strokeWidth="1" opacity="0.8" />
          <line x1="0" y1="-10" x2="0" y2="-30" stroke="#4b5563" strokeWidth="2.2" />
          <circle cx="0" cy="-10" r="3.5" fill="#f59e0b" />
        </g>

        <line x1="100" y1="100" x2={tipX} y2={tipY} stroke={locked ? '#059669' : '#6001d2'} strokeWidth="2.5" />
        <circle cx={tipX} cy={tipY} r="5" fill={locked ? '#059669' : '#6001d2'} />

        <text x="100" y="18" textAnchor="middle" fontSize="10" fontWeight="700" fill="#1e293b">
          {compassMode === 'mag' ? 'Mag' : 'True'} Az {fmt(showAz, 1)}°
        </text>
        <text x="100" y="190" textAnchor="middle" fontSize="8" fill="#64748b">
          {azBearing(showAz)} · decl {fmt(decl, 1)}° E
        </text>
      </svg>
    </div>
  );
}

function AxisControl({
  label,
  hint,
  value,
  unit,
  min,
  max,
  step,
  onChange,
  onNudge,
  fine,
}: {
  label: string;
  hint?: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  onNudge: (delta: number) => void;
  fine?: boolean;
}) {
  const coarse = fine ? 0.5 : 2;
  const fineStep = fine ? 0.05 : 0.25;
  return (
    <div>
      <div className="flex justify-between text-[13px]">
        <span className="font-medium">{label}</span>
        <span className="mono text-[var(--accent-text)]">
          {fmt(value, 2)}
          {unit}
        </span>
      </div>
      {hint && <div className="text-[10px] text-[var(--muted2)] mb-0.5">{hint}</div>}
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
      <div className="flex flex-wrap gap-1 mt-1">
        <button type="button" className="vsat-modal__nudge" onClick={() => onNudge(-coarse)}>
          −{coarse}
        </button>
        <button type="button" className="vsat-modal__nudge" onClick={() => onNudge(-fineStep)}>
          −{fineStep}
        </button>
        <button type="button" className="vsat-modal__nudge" onClick={() => onNudge(fineStep)}>
          +{fineStep}
        </button>
        <button type="button" className="vsat-modal__nudge" onClick={() => onNudge(coarse)}>
          +{coarse}
        </button>
      </div>
    </div>
  );
}

function Meter({
  label,
  value,
  max,
  good,
  text,
  hint,
}: {
  label: string;
  value: number;
  max: number;
  good: boolean;
  text: string;
  hint: string;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="vsat-modal__meter">
      <div className="flex justify-between text-[12px]">
        <span>{label}</span>
        <span className={`mono font-semibold ${good ? 'text-emerald-600' : 'text-amber-600'}`}>{text}</span>
      </div>
      <div className="h-2.5 bg-[var(--track)] rounded-full mt-1.5 overflow-hidden">
        <div
          className={`h-full transition-all ${good ? 'bg-emerald-500' : 'bg-amber-400'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="text-[10px] text-[var(--muted2)] mt-1">{hint}</div>
    </div>
  );
}
