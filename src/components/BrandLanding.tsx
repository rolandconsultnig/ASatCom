import { useEffect, useState } from 'react';
import { SatelliteConstellation } from './SatelliteConstellation';
import { SatLinkScene } from './SatLinkScene';

type BrandLandingProps = {
  onEnter: () => void;
};

export function BrandLanding({ onEnter }: BrandLandingProps) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div className={`brand-landing ${ready ? 'is-ready' : ''}`}>
      <div className="brand-landing__media">
        <div className="brand-landing__image" aria-hidden="true" />
        <div className="brand-landing__sim-bg" aria-hidden="true">
          <SatLinkScene />
        </div>
        <div className="brand-landing__constellation">
          <SatelliteConstellation />
        </div>
        <div className="brand-landing__veil" aria-hidden="true" />
        <div className="brand-landing__grain" aria-hidden="true" />
      </div>

      <div className="brand-landing__stage">
        <div className="brand-landing__content">
          <p className="brand-landing__brand">Alpha Nichi Telecoms</p>
          <h1 className="brand-landing__headline">
            2026 Satellite Training for Defence Space Administration, Nigeria
          </h1>
          <p className="brand-landing__support">
            14th December to 18th December 2026 · Knowledge Base · Forum · Learning Studio · Assessments · NMS Lab
          </p>
          <div className="brand-landing__actions">
            <button type="button" className="brand-landing__cta" onClick={onEnter}>
              Enter training portal
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
