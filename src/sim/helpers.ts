import type { Platform, Tab } from '../types';
import { PLATFORM_VIEW, TABS } from './constants';

export function modcodFor(cn: number) {
  if (cn >= 13) return '32APSK';
  if (cn >= 10.5) return '16APSK';
  if (cn >= 8) return '8PSK';
  if (cn >= 5) return 'QPSK';
  return 'QPSK';
}

export function colorFor(cn: number, power: boolean) {
  if (!power) return '#5b6b82';
  if (cn >= 10) return '#22c55e';
  if (cn >= 6) return '#facc15';
  return '#f87171';
}

export function fmt(n: number, d = 1) {
  return n.toFixed(d);
}

export function clock(sec: number) {
  const h = Math.floor(sec / 3600)
    .toString()
    .padStart(2, '0');
  const m = Math.floor((sec % 3600) / 60)
    .toString()
    .padStart(2, '0');
  const s = Math.floor(sec % 60)
    .toString()
    .padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function timeLabel(sec: number) {
  return `T+ ${clock(sec)}`;
}

export function techLabel(tech: string, platform: Platform) {
  if (tech === 'Mx-DMA' && platform === 'Evolution') return 'D-TDMA';
  if (tech === 'Mx-DMA' && platform === 'Dialog') return 'Mx-DMA (Dialog)';
  if (tech === 'MF-TDMA' && platform === 'Dialog') return 'MF-TDMA (Dialog)';
  if (tech === 'MF-TDMA' && platform === 'Velocity') return 'MF-TDMA (Velocity)';
  return tech;
}

export function platformReturnName(platform: Platform) {
  if (platform === 'Evolution') return 'MF-TDMA / D-TDMA';
  if (platform === 'Velocity') return 'Mx-DMA / MF-TDMA';
  return 'Mx-DMA / MF-TDMA / SCPC';
}

export function platformOutName(platform: Platform) {
  if (platform === 'Dialog') return 'DVB-S2 / DVB-S2X with FlexACM';
  return 'DVB-S2X with ACM';
}

export function platformTabLabel(platform: Platform, tab: Tab) {
  return PLATFORM_VIEW[platform].tabLabels[tab] ?? tab;
}

export function platformTabs(platform: Platform): Tab[] {
  const order = PLATFORM_VIEW[platform].tabOrder;
  return order.length ? order : [...TABS];
}

export function downloadFile(name: string, text: string) {
  const mime = name.endsWith('.txt') ? 'text/plain;charset=utf-8' : 'application/json';
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function inputCls() {
  return 'w-full bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 text-[13px] outline-none focus:border-[var(--accent)] text-[var(--text)]';
}

/** Angular error between current and target pointing (degrees). */
export function pointingError(az: number, el: number, targetAz: number, targetEl: number) {
  const daz = Math.min(Math.abs(az - targetAz), 360 - Math.abs(az - targetAz));
  const del = Math.abs(el - targetEl);
  return Math.sqrt(daz * daz + del * del);
}

/**
 * 0–100 signal / EsNo-like score from pointing error.
 * Within ~0.4° ≈ full score; falls off beyond ~8°.
 */
export function pointingScore(az: number, el: number, targetAz: number, targetEl: number) {
  const err = pointingError(az, el, targetAz, targetEl);
  const score = 100 * Math.exp(-err / 2.4);
  return Math.max(0, Math.min(100, score));
}

/** Cross-pol isolation (dB) from pol skew error. Ideal ~35 dB at 0° error. */
export function crossPolIsolation(pol: number, targetPol: number) {
  const err = Math.abs(pol - targetPol);
  const isolation = 35 - err * 1.8;
  return Math.max(0, Math.min(40, isolation));
}

/** Peak quality (0–100) — fine Az/El peaking after coarse lock. */
export function peakScore(az: number, el: number, targetAz: number, targetEl: number) {
  const err = pointingError(az, el, targetAz, targetEl);
  const score = 100 * Math.exp(-err / 1.1);
  return Math.max(0, Math.min(100, score));
}
