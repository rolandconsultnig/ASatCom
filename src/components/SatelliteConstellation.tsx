import { useId, useMemo, useState } from 'react';
import {
  FAMILY_LABEL,
  SAT_CATALOG,
  type SatCatalogEntry,
  type SatFamily,
} from '../sim/satellites';

export type { SatFamily };
export type ConstellationSat = Pick<
  SatCatalogEntry,
  'id' | 'name' | 'location' | 'orbit' | 'family' | 'x' | 'y' | 'size'
>;

/** Derived from shared SAT_CATALOG — landing sky and commissioning stay in sync. */
export const CONSTELLATION: ConstellationSat[] = SAT_CATALOG.map((s) => ({
  id: s.id,
  name: s.name,
  location: s.location,
  orbit: s.orbit,
  family: s.family,
  x: s.x,
  y: s.y,
  size: s.size,
}));

function linksForFamily(sats: ConstellationSat[], family: SatFamily) {
  const group = sats.filter((s) => s.family === family);
  const edges: Array<[ConstellationSat, ConstellationSat]> = [];
  for (let i = 0; i < group.length - 1; i++) {
    edges.push([group[i], group[i + 1]]);
  }
  if (group.length > 2) {
    edges.push([group[0], group[group.length - 1]]);
  }
  return edges;
}

export function SatelliteConstellation({
  satellites = CONSTELLATION,
}: {
  satellites?: ConstellationSat[];
}) {
  const reactId = useId();
  const [activeId, setActiveId] = useState<string | null>(null);
  const active = satellites.find((s) => s.id === activeId) ?? null;

  const familyLinks = useMemo(() => {
    const families: SatFamily[] = ['nigeria', 'intelsat', 'eutelsat', 'russia', 'china'];
    return families.flatMap((family) =>
      linksForFamily(satellites, family).map(([a, b]) => ({
        key: `${a.id}-${b.id}`,
        family,
        a,
        b,
      })),
    );
  }, [satellites]);

  return (
    <div className="constellation" aria-label="Multi-operator satellite constellation map">
      <svg className="constellation__links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {familyLinks.map(({ key, family, a, b }) => (
          <line
            key={key}
            className={`constellation__link constellation__link--${family}`}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        <path
          className="constellation__arc"
          d="M 54 16 Q 70 6 78 20 Q 86 28 84 24"
          fill="none"
          vectorEffect="non-scaling-stroke"
        />
      </svg>

      <div className="constellation__legend" aria-hidden="true">
        {(Object.keys(FAMILY_LABEL) as SatFamily[]).map((family) => (
          <span key={family} className={`constellation__legend-item constellation__legend-item--${family}`}>
            {FAMILY_LABEL[family]}
          </span>
        ))}
      </div>

      {satellites.map((sat) => {
        const isActive = activeId === sat.id;
        const tipId = `${reactId}-${sat.id}-tip`;
        const tipBelow = sat.y < 16;
        const isPrimary = sat.id === 'nigcomsat-1r';
        return (
          <button
            key={sat.id}
            type="button"
            className={[
              'constellation__node',
              `constellation__node--${sat.size || 'md'}`,
              `constellation__node--${sat.family}`,
              isActive ? 'is-active' : '',
              isPrimary ? 'is-primary' : '',
              tipBelow ? 'tip-below' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            style={{ left: `${sat.x}%`, top: `${sat.y}%` }}
            aria-describedby={isActive ? tipId : undefined}
            aria-label={`${sat.name}. ${FAMILY_LABEL[sat.family]}. ${sat.location}`}
            onMouseEnter={() => setActiveId(sat.id)}
            onMouseLeave={() => setActiveId(null)}
            onFocus={() => setActiveId(sat.id)}
            onBlur={() => setActiveId(null)}
          >
            <span className="constellation__pulse" />
            <span className="constellation__dot" />
            {isActive && (
              <span id={tipId} role="tooltip" className="constellation__tooltip">
                <strong>{sat.name}</strong>
                <span>{sat.location}</span>
                <em>{sat.orbit}</em>
                <i className="constellation__family-tag">{FAMILY_LABEL[sat.family]}</i>
              </span>
            )}
          </button>
        );
      })}

      {active && <span className="sr-only">{active.name}</span>}
    </div>
  );
}
