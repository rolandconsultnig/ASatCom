import type { ReactNode } from 'react';
import { moduleById, type PortalModuleId } from '../lms/enterprise';

export function PortalModuleHeader({
  moduleId,
  actions,
}: {
  moduleId: PortalModuleId;
  actions?: ReactNode;
}) {
  const mod = moduleById(moduleId);
  return (
    <div className="ent-module-head">
      <div>
        <div className="ent-module-head__code mono">{mod.code}</div>
        <h2 className="ent-module-head__title">{mod.label}</h2>
        <p className="ent-module-head__blurb">{mod.blurb}</p>
      </div>
      {actions ? <div className="ent-module-head__actions">{actions}</div> : null}
    </div>
  );
}

export function PortalNav({
  items,
  active,
  onChange,
}: {
  items: { id: PortalModuleId; show: boolean }[];
  active: PortalModuleId;
  onChange: (id: PortalModuleId) => void;
}) {
  return (
    <nav className="portal-nav portal-nav--enterprise" aria-label="Learning operations modules">
      {items
        .filter((n) => n.show)
        .map((n) => {
          const mod = moduleById(n.id);
          return (
            <button
              key={n.id}
              type="button"
              className={`portal-nav__btn ${active === n.id ? 'is-active' : ''}`}
              onClick={() => onChange(n.id)}
              title={mod.blurb}
            >
              <span className="portal-nav__code mono">{mod.code}</span>
              <span className="portal-nav__label">{mod.short}</span>
            </button>
          );
        })}
    </nav>
  );
}

export function EntKpi({
  label,
  value,
  hint,
  onClick,
  tone = 'default',
}: {
  label: string;
  value: string | number;
  hint?: string;
  onClick?: () => void;
  tone?: 'default' | 'ok' | 'warn' | 'live';
}) {
  if (onClick) {
    return (
      <button type="button" className={`ent-kpi is-${tone} is-clickable`} onClick={onClick}>
        <div className="ent-kpi__label">{label}</div>
        <div className="ent-kpi__value mono">{value}</div>
        {hint ? <div className="ent-kpi__hint">{hint}</div> : null}
      </button>
    );
  }
  return (
    <div className={`ent-kpi is-${tone}`}>
      <div className="ent-kpi__label">{label}</div>
      <div className="ent-kpi__value mono">{value}</div>
      {hint ? <div className="ent-kpi__hint">{hint}</div> : null}
    </div>
  );
}

export function EntStatus({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'ok' | 'warn' | 'bad' | 'live';
}) {
  return <span className={`ent-status is-${tone}`}>{label}</span>;
}
