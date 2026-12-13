import { Field } from './Field';
import {
  BUC_OPTIONS_BY_BAND,
  COMMISSION_PHASES,
  DISH_OPTIONS,
  HUB_TX_MAX,
  HUB_TX_MIN,
  LNB_OPTIONS_BY_BAND,
  LOCK_SCORE_MIN,
  MODEMS,
  PEAK_SCORE_MIN,
  POLE_ISOLATION_MIN,
  VSAT_KITS,
  type CommissionPhase,
  type RfBand,
} from '../sim/constants';
import { fmt, inputCls } from '../sim/helpers';
import { FAMILY_LABEL, SAT_TARGETS, type SatTarget } from '../sim/satellites';
import type { ModemCfg, Platform, Remote, Terminal } from '../types';

export type CommissionWizardProps = {
  platform: Platform;
  remotes: Remote[];
  selected: Remote;
  selectedId: number;
  onSelectRemote: (id: number) => void;
  terminals: Terminal[];
  boundTerminalId: number | null;
  onBindTerminal: (id: number | null) => void;
  onConfirmTerminal: () => void;
  terminalBound: boolean;
  selectedVsatKitId: string | null;
  onSelectVsatKit: (kitId: string) => void;
  cfg: ModemCfg;
  onUpdateCfg: (k: keyof ModemCfg, v: string) => void;
  modelApplied: boolean;
  onApplyModel: () => void;
  rfChainApplied: boolean;
  onApplyRfChain: () => void;
  phase: CommissionPhase;
  onPhase: (p: CommissionPhase) => void;
  selectedSatId: string | null;
  onSelectSat: (id: string) => void;
  satTarget: SatTarget | null;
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
  onLockSatellite: () => void;
  hubTx: number;
  onHubTx: (v: number) => void;
  rfEnabled: boolean;
  onRfEnabled: (v: boolean) => void;
  onTogglePower: () => void;
  hubReady: boolean;
  onConfirmHub: () => void;
  hubConfirmed: boolean;
  peakOk: boolean;
  poleOk: boolean;
  onConfirmPeakPole: () => void;
  peakPoleConfirmed: boolean;
  carrierId: string;
  onCarrierId: (v: string) => void;
  compressionResult: string;
  logonResult: string;
  onRunCompression: () => void;
  onRunLogon: () => void;
  commissionRunning: boolean;
  commissionStep: number;
  commissionDone: boolean;
  onStartCommission: () => void;
  onResetCommission: () => void;
  progressPct: number;
  unlockedThrough: number;
  /** Opens the full-screen VSAT pointing workbench modal. */
  onOpenPointingWorkbench: (mode: 'acquire' | 'peak' | 'pole') => void;
};

const PHASE_ORDER: CommissionPhase[] = COMMISSION_PHASES.map((p) => p.id);

function phaseIndex(p: CommissionPhase) {
  return PHASE_ORDER.indexOf(p);
}

export function CommissionWizard(props: CommissionWizardProps) {
  const {
    platform, remotes, selected, selectedId, onSelectRemote,
    terminals, boundTerminalId, onBindTerminal, onConfirmTerminal, terminalBound,
    selectedVsatKitId, onSelectVsatKit,
    cfg, onUpdateCfg, modelApplied, onApplyModel,
    rfChainApplied, onApplyRfChain,
    phase, onPhase,
    selectedSatId, onSelectSat, satTarget,
    az, el, pol, onAz, onEl, onPol,
    lockScore, peakQuality, isolation, satLocked, onLockSatellite,
    hubTx, onHubTx, rfEnabled, onRfEnabled, onTogglePower, hubReady, onConfirmHub, hubConfirmed,
    peakOk, poleOk, onConfirmPeakPole, peakPoleConfirmed,
    carrierId, onCarrierId, compressionResult, logonResult, onRunCompression, onRunLogon,
    commissionRunning, commissionStep, commissionDone, onStartCommission, onResetCommission,
    progressPct, unlockedThrough, onOpenPointingWorkbench,
  } = props;

  const canAdvance = (target: CommissionPhase) => phaseIndex(target) <= unlockedThrough;
  const band = (cfg.band === 'C' ? 'C' : 'Ku') as RfBand;
  const bucOptions = BUC_OPTIONS_BY_BAND[band];
  const lnbOptions = LNB_OPTIONS_BY_BAND[band];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {remotes.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => onSelectRemote(r.id)}
            className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold border ${selectedId === r.id ? 'bg-cyan-400 text-black' : 'bg-[var(--panel)] border-[var(--line)]'}`}
          >
            {r.name}
          </button>
        ))}
      </div>

      <section className="card p-4">
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="font-bold text-[17px]">Site commissioning — {selected.name}</h2>
          <span className="mono text-[12px]">
            Progress {progressPct}%
            {commissionDone ? ' · Commissioned' : satLocked ? ' · Locked' : ''}
          </span>
        </div>
        <div className="h-2.5 bg-[var(--track)] rounded-full mt-3 overflow-hidden">
          <div className="h-full bg-emerald-400 transition-all" style={{ width: `${progressPct}%` }} />
        </div>
        <p className="text-[12px] text-[var(--muted)] mt-2">
          Walk the field path: terminal → model → BUC/LNB → track &amp; lock → hub RF/power → peak &amp; pole → commission.
        </p>

        <div className="flex flex-wrap gap-1.5 mt-4" role="tablist" aria-label="Commissioning steps">
          {COMMISSION_PHASES.map((p, i) => {
            const unlocked = canAdvance(p.id);
            const active = phase === p.id;
            const done = i < unlockedThrough || (p.id === 'commission' && commissionDone);
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                disabled={!unlocked}
                onClick={() => unlocked && onPhase(p.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                  active
                    ? 'bg-cyan-400 text-black border-cyan-400'
                    : done
                      ? 'bg-emerald-400/15 text-emerald-200 border-emerald-400/30'
                      : unlocked
                        ? 'bg-[var(--panel)] border-[var(--line)] text-[var(--text-soft)]'
                        : 'bg-[var(--panel)] border-[var(--line)] text-[var(--muted2)] opacity-45 cursor-not-allowed'
                }`}
              >
                {p.short}
              </button>
            );
          })}
        </div>
      </section>

      {phase === 'terminal' && (
        <section className="card p-4 space-y-3">
          <h3 className="font-bold text-[16px]">1 · Select virtual VSAT terminal</h3>
          <p className="text-[13px] text-[var(--muted)]">
            Pick a virtual VSAT kit (1.2 / 1.8 / 2.4 m · C or Ku), bind a terminal record, then confirm. Site: {selected.site}.
          </p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {VSAT_KITS.map((kit) => {
              const active = selectedVsatKitId === kit.id;
              return (
                <button
                  key={kit.id}
                  type="button"
                  onClick={() => onSelectVsatKit(kit.id)}
                  className={`text-left rounded-xl border px-3 py-3 transition-colors ${
                    active
                      ? 'bg-cyan-400/15 border-cyan-400/50 text-[var(--text)]'
                      : 'bg-[var(--surface)] border-[var(--line)] text-[var(--text-soft)] hover:border-[var(--accent-border)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[13px]">{kit.name}</span>
                    <span className={`mono text-[10px] px-2 py-0.5 rounded-full border ${kit.band === 'Ku' ? 'border-sky-400/40 text-sky-200' : 'border-amber-400/40 text-amber-200'}`}>
                      {kit.band}
                    </span>
                  </div>
                  <p className="text-[12px] text-[var(--muted)] mt-1">{kit.detail}</p>
                  <p className="mono text-[11px] mt-2 text-[var(--muted2)]">
                    Dish {kit.dish} m · BUC {kit.buc} · LNB {kit.lnb} GHz
                  </p>
                </button>
              );
            })}
          </div>
          <Field label="Terminal record">
            <select
              value={boundTerminalId ?? ''}
              onChange={(e) => {
                const id = e.target.value ? Number(e.target.value) : null;
                onBindTerminal(id);
                const t = terminals.find((x) => x.id === id);
                if (t?.vsatKitId) onSelectVsatKit(t.vsatKitId);
              }}
            >
              <option value="">Choose terminal…</option>
              {terminals.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.serial} · {t.dish}m {t.band} · {t.model} · {t.status}
                </option>
              ))}
            </select>
          </Field>
          {boundTerminalId != null && (
            <p className="text-[12px] mono text-[var(--muted)]">
              {terminals.find((t) => t.id === boundTerminalId)?.serial} → {selected.name}
              {selectedVsatKitId ? ` · kit ${VSAT_KITS.find((k) => k.id === selectedVsatKitId)?.name}` : ''}
            </p>
          )}
          <button
            type="button"
            onClick={onConfirmTerminal}
            disabled={boundTerminalId == null || !selectedVsatKitId}
            className="px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold disabled:opacity-40"
          >
            {terminalBound ? 'VSAT confirmed — continue' : 'Confirm virtual VSAT'}
          </button>
        </section>
      )}

      {phase === 'model' && (
        <section className="card p-4 space-y-3">
          <h3 className="font-bold text-[16px]">2 · Select modem model</h3>
          <p className="text-[13px] text-[var(--muted)]">
            Platform {platform} modem catalog. Apply the model to the site modem config.
          </p>
          <Field label="Modem model">
            <select value={cfg.model} onChange={(e) => onUpdateCfg('model', e.target.value)}>
              {MODEMS[platform].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </Field>
          <Field label="Serial">
            <input className={inputCls()} value={cfg.serial} onChange={(e) => onUpdateCfg('serial', e.target.value)} />
          </Field>
          <button
            type="button"
            onClick={onApplyModel}
            className="px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold"
          >
            {modelApplied ? 'Model applied — continue' : 'Apply model'}
          </button>
        </section>
      )}

      {phase === 'rfchain' && (
        <section className="card p-4 space-y-3">
          <h3 className="font-bold text-[16px]">3 · BUC &amp; LNB ({band}-band)</h3>
          <p className="text-[13px] text-[var(--muted)]">
            Outdoor RF chain for the selected virtual VSAT. Options filter by C or Ku.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="RF band">
              <select
                value={band}
                onChange={(e) => {
                  const next = e.target.value as RfBand;
                  onUpdateCfg('band', next);
                  const bucs = BUC_OPTIONS_BY_BAND[next];
                  const lnbs = LNB_OPTIONS_BY_BAND[next];
                  if (!bucs.includes(cfg.buc)) onUpdateCfg('buc', bucs[0]);
                  if (!lnbs.some((l) => l.value === cfg.lnb)) onUpdateCfg('lnb', lnbs[0].value);
                }}
              >
                <option value="Ku">Ku-band</option>
                <option value="C">C-band</option>
              </select>
            </Field>
            <Field label="Dish size (m)">
              <select value={cfg.dish} onChange={(e) => onUpdateCfg('dish', e.target.value)}>
                {DISH_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d} m
                  </option>
                ))}
              </select>
            </Field>
            <Field label={`${band} BUC power`}>
              <select value={cfg.buc} onChange={(e) => onUpdateCfg('buc', e.target.value)}>
                {bucOptions.map((b) => (
                  <option key={b} value={b}>
                    {b} {band} BUC
                  </option>
                ))}
              </select>
            </Field>
            <Field label={`${band} LNB LO`}>
              <select value={cfg.lnb} onChange={(e) => onUpdateCfg('lnb', e.target.value)}>
                {lnbOptions.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Polarization">
              <select value={cfg.pol} onChange={(e) => onUpdateCfg('pol', e.target.value)}>
                <option value="H">Horizontal (H)</option>
                <option value="V">Vertical (V)</option>
              </select>
            </Field>
          </div>
          <button
            type="button"
            onClick={onApplyRfChain}
            className="px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold"
          >
            {rfChainApplied ? 'RF chain applied — continue' : 'Apply BUC / LNB'}
          </button>
        </section>
      )}

      {phase === 'satellite' && (
        <section className="card p-4 space-y-3">
          <h3 className="font-bold text-[16px]">4 · Track, point &amp; lock</h3>
          <p className="text-[13px] text-[var(--muted)]">
            Open the enterprise field workbench (job card · True/Mag Az · LOS · rain · NOC script). Lock when field Es/No ≥ {LOCK_SCORE_MIN}.
          </p>
          <Field label="Satellite (quick pick)">
            <select value={selectedSatId ?? ''} onChange={(e) => onSelectSat(e.target.value)}>
              <option value="">Choose satellite…</option>
              {SAT_TARGETS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · {FAMILY_LABEL[s.family]} · {s.location}
                </option>
              ))}
            </select>
          </Field>
          <div className="grid sm:grid-cols-3 gap-2 text-[12px]">
            <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2">
              Az <span className="mono font-semibold">{fmt(az, 1)}°</span>
            </div>
            <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2">
              El <span className="mono font-semibold">{fmt(el, 1)}°</span>
            </div>
            <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2">
              Lock <span className={`mono font-semibold ${lockScore >= LOCK_SCORE_MIN ? 'text-emerald-300' : 'text-amber-300'}`}>{fmt(lockScore, 0)}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenPointingWorkbench('acquire')}
              className="px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold"
            >
              Open VSAT pointing workbench
            </button>
            {!selected.power && (
              <button type="button" onClick={onTogglePower} className="px-4 py-2.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold">
                Power on modem
              </button>
            )}
            <button
              type="button"
              onClick={onLockSatellite}
              disabled={lockScore < LOCK_SCORE_MIN || !selected.power}
              className="px-4 py-2.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold disabled:opacity-40"
            >
              {satLocked ? 'Satellite locked — continue' : 'Lock (if already peaked)'}
            </button>
          </div>
        </section>
      )}

      {phase === 'hub' && (
        <section className="card p-4 space-y-3">
          <h3 className="font-bold text-[16px]">5 · Hub RF &amp; power</h3>
          <p className="text-[13px] text-[var(--muted)]">
            From the hub side: set forward Tx power in band ({HUB_TX_MIN}–{HUB_TX_MAX}%), ensure remote modem is powered, and enable RF.
          </p>
          <div>
            <div className="flex justify-between text-[13px]">
              <span>Hub Tx power</span>
              <span className="mono text-[var(--accent-text)]">{hubTx}%</span>
            </div>
            <input aria-label="Hub Tx power" type="range" min={20} max={100} value={hubTx} onChange={(e) => onHubTx(Number(e.target.value))} />
            <div className="flex justify-between mono text-[10px] text-[var(--muted2)]">
              <span>20</span>
              <span className={hubTx >= HUB_TX_MIN && hubTx <= HUB_TX_MAX ? 'text-emerald-300' : 'text-amber-300'}>
                band {HUB_TX_MIN}–{HUB_TX_MAX}
              </span>
              <span>100</span>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-3 text-[13px] cursor-pointer">
              <span>Remote modem power</span>
              <button type="button" onClick={onTogglePower} className={`px-3 py-1.5 rounded-lg text-[12px] font-semibold ${selected.power ? 'bg-emerald-400/20 text-emerald-200' : 'bg-red-400/15 text-red-200'}`}>
                {selected.power ? 'ON' : 'OFF'}
              </button>
            </label>
            <label className="flex items-center justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-3 text-[13px] cursor-pointer">
              <span>RF enable (BUC)</span>
              <input type="checkbox" checked={rfEnabled} onChange={(e) => onRfEnabled(e.target.checked)} className="w-4 h-4 accent-cyan-400" />
            </label>
          </div>
          <p className={`text-[12px] ${hubReady ? 'text-emerald-300' : 'text-amber-300'}`}>
            {hubReady
              ? 'Hub RF ready — Tx in band, modem powered, RF enabled.'
              : 'Adjust Hub Tx into band, power the modem, and enable RF.'}
          </p>
          <button
            type="button"
            onClick={onConfirmHub}
            disabled={!hubReady}
            className="px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold disabled:opacity-40"
          >
            {hubConfirmed ? 'Hub RF confirmed — continue' : 'Confirm hub RF'}
          </button>
        </section>
      )}

      {phase === 'peakpole' && (
        <section className="card p-4 space-y-3">
          <h3 className="font-bold text-[16px]">6 · Peak &amp; pole</h3>
          <p className="text-[13px] text-[var(--muted)]">
            Use the field sidebars: fine Az/El peaking (≥ {PEAK_SCORE_MIN}%), pol for ≥ {POLE_ISOLATION_MIN} dB isolation, then confirm with NOC readback.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3">
              <div className="flex justify-between text-[13px]">
                <span>Peak quality</span>
                <span className={`mono font-semibold ${peakOk ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {fmt(peakQuality, 0)}% {peakOk ? 'PASS' : `(need ≥ ${PEAK_SCORE_MIN})`}
                </span>
              </div>
              <div className="h-2.5 bg-[var(--track)] rounded-full mt-2 overflow-hidden">
                <div className={`h-full ${peakOk ? 'bg-emerald-400' : 'bg-amber-400'}`} style={{ width: `${peakQuality}%` }} />
              </div>
            </div>
            <div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3">
              <div className="flex justify-between text-[13px]">
                <span>Cross-pol isolation</span>
                <span className={`mono font-semibold ${poleOk ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {fmt(isolation, 1)} dB {poleOk ? 'PASS' : `(need ≥ ${POLE_ISOLATION_MIN})`}
                </span>
              </div>
              <div className="h-2.5 bg-[var(--track)] rounded-full mt-2 overflow-hidden">
                <div className={`h-full ${poleOk ? 'bg-emerald-400' : 'bg-amber-400'}`} style={{ width: `${Math.min(100, (isolation / 40) * 100)}%` }} />
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenPointingWorkbench(peakOk ? 'pole' : 'peak')}
              className="px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold"
            >
              Open VSAT pointing workbench
            </button>
            <button
              type="button"
              onClick={onConfirmPeakPole}
              disabled={!peakOk || !poleOk}
              className="px-4 py-2.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold disabled:opacity-40"
            >
              {peakPoleConfirmed ? 'Peak & pole confirmed — continue' : 'Confirm peak & pole'}
            </button>
          </div>
        </section>
      )}

      {phase === 'commission' && (
        <section className="card p-4 space-y-3">
          <h3 className="font-bold text-[16px]">7 · Commission site</h3>
          <p className="text-[13px] text-[var(--muted)]">
            Final verification: 1 dB compression, logon test, Carrier ID. Prior gates must be complete.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Carrier ID">
              <input className={inputCls()} value={carrierId} onChange={(e) => onCarrierId(e.target.value)} />
            </Field>
            <Field label="GPS">
              <input className={inputCls()} value={`${cfg.lat}, ${cfg.lon}`} readOnly />
            </Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3">
              <div className="font-semibold text-[13px]">1 dB compression</div>
              <p className="text-[12px] text-[var(--muted)] mt-1">{compressionResult || 'Not run yet.'}</p>
              <button type="button" onClick={onRunCompression} className="mt-2 px-3 py-2 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">
                Run 1 dB test
              </button>
            </div>
            <div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3">
              <div className="font-semibold text-[13px]">Logon test</div>
              <p className="text-[12px] text-[var(--muted)] mt-1">{logonResult || 'Not run yet.'}</p>
              <button type="button" onClick={onRunLogon} className="mt-2 px-3 py-2 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">
                Run logon test
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onStartCommission}
              disabled={commissionRunning || !peakPoleConfirmed || !carrierId.trim()}
              className="px-5 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold disabled:opacity-40"
            >
              {commissionRunning
                ? `Verifying — step ${commissionStep + 1} of 3`
                : commissionDone
                  ? 'Commission again'
                  : 'Commission site'}
            </button>
            <button type="button" onClick={onResetCommission} className="px-4 py-2.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px]">
              Reset commission
            </button>
          </div>
          {commissionRunning && (
            <p className="text-[12px] text-[var(--muted)]">
              Running: {['1 dB compression', 'Logon test', 'Carrier ID check'][Math.min(commissionStep, 2)]}
            </p>
          )}
          {commissionDone && (
            <p className="text-[13px] text-emerald-300">
              Site commissioned — {selected.name} · {satTarget?.name ?? 'satellite'} · Carrier ID {carrierId} · BUC {cfg.buc} · LNB {cfg.lnb} · Installer {cfg.installer}.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
