import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt } from '../sim/helpers';

type Props = {
  /** Geometric / field lock score 0–100 */
  lockScore: number;
  peakQuality: number;
  isolation: number;
  modemPower: boolean;
  /** LNB IF center frequency in GHz */
  ifGhz: number;
  rxGhz: number;
  band: string;
  carrierId: string;
  satLocked: boolean;
  mode: 'acquire' | 'peak' | 'pole';
};

/**
 * Field L-band / IF spectrum analyzer for VSAT pointing.
 * Carrier height tracks lock/peak; cross-pol spur tracks isolation.
 */
export function PointingSpectrumAnalyzer({
  lockScore,
  peakQuality,
  isolation,
  modemPower,
  ifGhz,
  rxGhz,
  band,
  carrierId,
  satLocked,
  mode,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [spanMhz, setSpanMhz] = useState(36);
  const [hold, setHold] = useState(false);
  const holdBuf = useRef<Float32Array | null>(null);
  const frame = useRef(0);

  const metrics = useMemo(() => {
    const noiseFloor = modemPower ? -72 + (100 - lockScore) * 0.04 : -78;
    const carrierDb = !modemPower
      ? noiseFloor + 2
      : noiseFloor + 8 + (lockScore / 100) * 38 + (peakQuality / 100) * 6;
    const cnr = Math.max(0, carrierDb - noiseFloor);
    /* Cross-pol spur rises when isolation is poor */
    const xpolDb = noiseFloor + 4 + Math.max(0, 28 - isolation) * 0.85;
    return { noiseFloor, carrierDb, cnr, xpolDb };
  }, [lockScore, peakQuality, isolation, modemPower]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let alive = true;
    const W = canvas.width;
    const H = canvas.height;
    const left = 44;
    const right = 12;
    const top = 16;
    const bottom = 28;
    const plotW = W - left - right;
    const plotH = H - top - bottom;
    const bins = plotW;
    if (!holdBuf.current || holdBuf.current.length !== bins) {
      holdBuf.current = new Float32Array(bins).fill(-90);
    }

    const yDb = (db: number) => {
      const min = -90;
      const max = -20;
      const t = (db - min) / (max - min);
      return top + plotH * (1 - Math.max(0, Math.min(1, t)));
    };

    const draw = () => {
      if (!alive) return;
      frame.current += 1;
      const t = frame.current;
      const centerMhz = ifGhz * 1000; /* IF in MHz */
      const half = spanMhz / 2;

      /* Build spectrum trace */
      const trace = new Float32Array(bins);
      for (let i = 0; i < bins; i++) {
        const fOff = ((i / (bins - 1)) - 0.5) * spanMhz;
        const noise =
          metrics.noiseFloor +
          (Math.sin(i * 0.37 + t * 0.08) + Math.sin(i * 0.11 - t * 0.05)) * 0.55 +
          (Math.random() - 0.5) * 1.4;

        /* Main carrier — Gaussian-ish lobe around center, width shrinks as peak improves */
        const bw = 2.2 + (1 - peakQuality / 100) * 4.5;
        const carrierShape = Math.exp(-(fOff * fOff) / (2 * bw * bw));
        const carrier = metrics.noiseFloor + (metrics.carrierDb - metrics.noiseFloor) * carrierShape;

        /* Adjacent / weak spur slightly left */
        const spurOff = fOff + spanMhz * 0.18;
        const spur = metrics.noiseFloor + 6 * Math.exp(-(spurOff * spurOff) / 8);

        /* Cross-pol residual (visible especially in pole mode) */
        const xOff = fOff - 0.35;
        const xpolGain = mode === 'pole' ? 1 : 0.45;
        const xpol =
          metrics.noiseFloor +
          (metrics.xpolDb - metrics.noiseFloor) * xpolGain * Math.exp(-(xOff * xOff) / 1.2);

        let v = Math.max(noise, carrier, spur, xpol);
        if (!modemPower) v = noise;
        trace[i] = v;

        if (hold) {
          holdBuf.current![i] = Math.max(holdBuf.current![i], v);
        }
      }

      /* Background */
      ctx.fillStyle = '#070b12';
      ctx.fillRect(0, 0, W, H);

      /* Grid */
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
      ctx.lineWidth = 1;
      ctx.font = '9px ui-monospace, monospace';
      ctx.fillStyle = '#94a3b8';
      for (let db = -90; db <= -20; db += 10) {
        const y = yDb(db);
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(left + plotW, y);
        ctx.stroke();
        ctx.fillText(`${db}`, 8, y + 3);
      }
      for (let k = 0; k <= 4; k++) {
        const x = left + (plotW * k) / 4;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, top + plotH);
        ctx.stroke();
        const f = centerMhz - half + (spanMhz * k) / 4;
        ctx.fillText(f.toFixed(0), x - 14, H - 8);
      }

      const strokePath = (data: Float32Array) => {
        ctx.beginPath();
        for (let i = 0; i < bins; i++) {
          const x = left + i;
          const y = yDb(data[i]);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
      };

      /* Filled live trace */
      strokePath(trace);
      ctx.lineTo(left + bins - 1, top + plotH);
      ctx.lineTo(left, top + plotH);
      ctx.closePath();
      ctx.fillStyle = satLocked ? 'rgba(52, 211, 153, 0.14)' : 'rgba(34, 211, 238, 0.14)';
      ctx.fill();

      if (hold && holdBuf.current) {
        strokePath(holdBuf.current);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      strokePath(trace);
      ctx.strokeStyle = satLocked ? '#34d399' : '#22d3ee';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      /* Center marker */
      const cx = left + plotW / 2;
      ctx.strokeStyle = 'rgba(255, 26, 140, 0.7)';
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, top);
      ctx.lineTo(cx, top + plotH);
      ctx.stroke();
      ctx.setLineDash([]);

      /* Peak marker label */
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '10px ui-monospace, monospace';
      ctx.fillText(
        `Pk ${fmt(metrics.carrierDb, 1)} dBm  ·  C/N ${fmt(metrics.cnr, 1)} dB  ·  NF ${fmt(metrics.noiseFloor, 1)}`,
        left + 6,
        top + 12,
      );

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [metrics, spanMhz, hold, ifGhz, modemPower, peakQuality, mode, satLocked]);

  return (
    <div className="vsat-sa" aria-label="Field spectrum analyzer">
      <div className="vsat-sa__head">
        <div>
          <div className="vsat-sa__title">Spectrum analyzer · IF / L-band</div>
          <div className="vsat-sa__sub mono">
            {band}-band Rx {fmt(rxGhz, 3)} GHz → IF {fmt(ifGhz, 3)} GHz
            {carrierId ? ` · CID ${carrierId}` : ''}
            {!modemPower ? ' · MODEM OFF' : satLocked ? ' · LOCKED' : ' · SEARCH'}
          </div>
        </div>
        <div className="vsat-sa__controls">
          <label>
            Span
            <select value={spanMhz} onChange={(e) => setSpanMhz(Number(e.target.value))}>
              <option value={12}>12 MHz</option>
              <option value={36}>36 MHz</option>
              <option value={72}>72 MHz</option>
            </select>
          </label>
          <button
            type="button"
            className={`vsat-modal__btn ${hold ? 'is-hold' : ''}`}
            onClick={() => {
              if (!hold) holdBuf.current = null;
              setHold((h) => !h);
            }}
          >
            {hold ? 'Max hold ON' : 'Max hold'}
          </button>
          <button
            type="button"
            className="vsat-modal__btn"
            onClick={() => {
              holdBuf.current = null;
            }}
          >
            Clear hold
          </button>
        </div>
      </div>
      <canvas ref={canvasRef} width={640} height={200} className="vsat-sa__canvas" />
      <div className="vsat-sa__legend mono">
        <span>Cyan/green = co-pol carrier</span>
        <span>Amber = max hold</span>
        <span>Pink = center IF</span>
        <span>
          X-pol residual ≈ {fmt(metrics.xpolDb, 1)} dBm · isol {fmt(isolation, 1)} dB
        </span>
      </div>
    </div>
  );
}
