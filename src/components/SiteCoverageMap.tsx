import { colorFor, fmt } from '../sim/helpers';
import type { Beam, Remote } from '../types';

/** Interactive site / beam coverage map (replaces “map not available” placeholders). */
export function SiteCoverageMap({
  remotes,
  selectedId,
  onSelect,
  beams,
}: {
  remotes: Remote[];
  selectedId?: number;
  onSelect?: (id: number) => void;
  beams?: Beam[];
}) {
  /* Rough Nigeria-centric placements for classroom remotes */
  const pos: Record<number, { x: number; y: number }> = {
    1: { x: 48, y: 42 },
    2: { x: 38, y: 62 },
    3: { x: 52, y: 28 },
    4: { x: 62, y: 58 },
    5: { x: 58, y: 48 },
  };

  return (
    <div className="coverage-map" aria-label="Site coverage map">
      <svg viewBox="0 0 100 80" className="coverage-map__svg" role="img">
        <defs>
          <linearGradient id="cov-land" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="rgba(126,31,255,0.25)" />
            <stop offset="100%" stopColor="rgba(255,26,140,0.12)" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="100" height="80" fill="url(#cov-land)" rx="2" />
        <path
          d="M18 22 C28 12, 42 10, 55 14 C68 18, 78 28, 82 40 C86 52, 80 64, 68 70 C52 78, 34 74, 24 64 C14 54, 12 34, 18 22 Z"
          fill="rgba(34,20,58,0.85)"
          stroke="rgba(176,154,205,0.35)"
          strokeWidth="0.4"
        />
        <text x="50" y="8" textAnchor="middle" fill="var(--muted2)" fontSize="3.2">
          West Africa footprint · training map
        </text>

        {beams?.map((b, i) => {
          const cx = 30 + (i % 3) * 20;
          const cy = 25 + Math.floor(i / 3) * 22;
          const r = b.type === 'Wide' ? 16 : 9;
          return (
            <g key={b.id} opacity="0.45">
              <ellipse cx={cx} cy={cy} rx={r} ry={r * 0.7} fill="rgba(126,31,255,0.2)" stroke="#7e1fff" strokeWidth="0.35" />
              <text x={cx} y={cy} textAnchor="middle" fill="#d8b4fe" fontSize="2.4" dy="0.8">
                {b.id}
              </text>
            </g>
          );
        })}

        {remotes.map((r) => {
          const p = pos[r.id] || { x: 40 + r.id * 5, y: 40 };
          const selected = selectedId === r.id;
          return (
            <g
              key={r.id}
              className="coverage-map__site"
              style={{ cursor: onSelect ? 'pointer' : 'default' }}
              onClick={() => onSelect?.(r.id)}
            >
              <circle
                cx={p.x}
                cy={p.y}
                r={selected ? 3.2 : 2.4}
                fill={colorFor(r.cn, r.power)}
                stroke={selected ? '#fff' : 'rgba(255,255,255,0.35)'}
                strokeWidth={selected ? 0.6 : 0.35}
              />
              <text x={p.x} y={p.y - 3.5} textAnchor="middle" fill="var(--text)" fontSize="2.6" fontWeight="600">
                {r.name.split(' ')[0]}
              </text>
              <text x={p.x} y={p.y + 5.2} textAnchor="middle" fill="var(--muted2)" fontSize="2.1">
                {fmt(r.cn, 1)} dB
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
