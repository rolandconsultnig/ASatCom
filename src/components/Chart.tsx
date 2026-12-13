import { useEffect, useRef, useState } from 'react';
import { fmt } from '../sim/helpers';

function cssVar(name: string, fallback: string, scope?: Element | null) {
  if (typeof window === 'undefined') return fallback;
  const el =
    scope ??
    document.querySelector('.sim-workbench') ??
    document.querySelector('.lab-console') ??
    document.documentElement;
  const value = getComputedStyle(el).getPropertyValue(name).trim();
  return value || fallback;
}

export function Chart(props: {
  title: string;
  data: number[];
  color: string;
  unit: string;
  max: number;
}) {
  const { title, data, color, unit, max } = props;
  const ref = useRef<HTMLCanvasElement>(null);
  const [themeTick, setThemeTick] = useState(0);

  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => setThemeTick((n) => n + 1));
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    void themeTick;
    const scope = c.closest('.sim-workbench') ?? c.closest('.lab-console');

    const W = c.width;
    const H = c.height;
    const surface = cssVar('--surface', '#faf7ff', scope);
    const grid = cssVar('--chart-grid', '#e0d4f0', scope);
    const muted = cssVar('--muted', '#6b5a82', scope);

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = surface;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = grid;
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const y = (H / 5) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    if (data.length > 1) {
      ctx.beginPath();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      data.forEach((v, i) => {
        const x = (i / Math.max(1, data.length - 1)) * (W - 10) + 5;
        const y = H - 12 - (Math.min(max, Math.max(0, v)) / max) * (H - 28);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.lineTo(W - 5, H - 8);
      ctx.lineTo(5, H - 8);
      ctx.closePath();
      ctx.fillStyle = `${color}22`;
      ctx.fill();
      const last = data[data.length - 1];
      const lx = W - 5;
      const ly = H - 12 - (Math.min(max, Math.max(0, last)) / max) * (H - 28);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(lx, ly, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = muted;
      ctx.font = '12px monospace';
      ctx.fillText('Collecting live samples...', 12, H / 2);
    }

    ctx.fillStyle = muted;
    ctx.font = '10px monospace';
    ctx.fillText(`${max} ${unit}`, 8, 12);
    ctx.fillText(`0 ${unit}`, 8, H - 4);
  }, [data, color, unit, max, themeTick]);

  const last = data.length ? data[data.length - 1] : 0;
  const peak = data.length ? Math.max(...data) : 0;

  return (
    <div className="card p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-semibold text-[15px]">{title}</div>
          <div className="mono text-[11px] text-[var(--muted)] mt-0.5">Live - last {data.length} samples</div>
        </div>
        <div className="text-right">
          <div className="mono text-xl font-semibold" style={{ color }}>
            {fmt(last, 1)} <span className="text-[11px] text-[var(--muted)]">{unit}</span>
          </div>
          <div className="mono text-[11px] text-[var(--muted)]">
            Peak {fmt(peak, 1)} {unit}
          </div>
        </div>
      </div>
      <canvas ref={ref} width={560} height={150} className="w-full h-[150px] mt-3 rounded-lg" aria-label={title} />
    </div>
  );
}

export default Chart;
