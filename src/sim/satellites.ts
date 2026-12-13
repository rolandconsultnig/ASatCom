export type SatFamily = 'nigeria' | 'intelsat' | 'eutelsat' | 'russia' | 'china';

/** Single catalog: landing sky + iSite commissioning share the same entries. */
export type SatCatalogEntry = {
  id: string;
  name: string;
  family: SatFamily;
  orbit: string;
  location: string;
  /** Ideal pointing for Nigeria-centric training sites (Az / El / Pol skew). */
  targetAz: number;
  targetEl: number;
  targetPol: number;
  /** Sky-map placement (percent). */
  x: number;
  y: number;
  size?: 'lg' | 'md' | 'sm';
};

export const FAMILY_LABEL: Record<SatFamily, string> = {
  nigeria: 'Nigeria / NigComSat',
  intelsat: 'Intelsat',
  eutelsat: 'Eutelsat',
  russia: 'Russian Federation',
  china: 'China',
};

export const SAT_CATALOG: SatCatalogEntry[] = [
  // —— Nigeria ——
  {
    id: 'nigcomsat-1r',
    name: 'NigComSat-1R',
    family: 'nigeria',
    orbit: 'GEO · Nigeria communications',
    location: 'GEO · 42.5° East · Equatorial belt over Africa',
    targetAz: 95.4,
    targetEl: 52.8,
    targetPol: 18.2,
    x: 70,
    y: 20,
    size: 'lg',
  },
  {
    id: 'nigeriasat-2',
    name: 'NigeriaSat-2',
    family: 'nigeria',
    orbit: 'Nigeria · Earth observation (NASRDA)',
    location: 'SSO · ~700–733 km · 98.2° inclination',
    targetAz: 102.0,
    targetEl: 62.0,
    targetPol: 6.0,
    x: 62,
    y: 32,
    size: 'md',
  },
  {
    id: 'nigeriasat-x',
    name: 'NigeriaSat-X',
    family: 'nigeria',
    orbit: 'Nigeria · Earth observation',
    location: 'SSO · LEO imaging plane',
    targetAz: 98.5,
    targetEl: 58.5,
    targetPol: 5.2,
    x: 78,
    y: 34,
    size: 'md',
  },
  {
    id: 'nigeriasat-1',
    name: 'NigeriaSat-1',
    family: 'nigeria',
    orbit: 'Nigeria · Disaster Monitoring Constellation',
    location: 'SSO · ~686 km · DMC plane (heritage)',
    targetAz: 105.2,
    targetEl: 55.0,
    targetPol: 4.8,
    x: 54,
    y: 16,
    size: 'sm',
  },
  {
    id: 'nigeriaedusat-1',
    name: 'NigeriaEduSat-1',
    family: 'nigeria',
    orbit: 'Nigeria · Capacity building',
    location: 'LEO · Educational cubesat path',
    targetAz: 110.0,
    targetEl: 48.0,
    targetPol: 3.5,
    x: 84,
    y: 24,
    size: 'sm',
  },

  // —— Intelsat ——
  {
    id: 'intelsat-20',
    name: 'Intelsat 20',
    family: 'intelsat',
    orbit: 'GEO · Intelsat media & broadband',
    location: 'GEO · 68.5° East',
    targetAz: 78.6,
    targetEl: 48.4,
    targetPol: 12.4,
    x: 88,
    y: 14,
    size: 'md',
  },
  {
    id: 'intelsat-33e',
    name: 'Intelsat 33e EpicNG',
    family: 'intelsat',
    orbit: 'GEO · Intelsat high-throughput',
    location: 'GEO · 60° East',
    targetAz: 84.2,
    targetEl: 50.1,
    targetPol: 14.8,
    x: 92,
    y: 28,
    size: 'md',
  },
  {
    id: 'intelsat-37e',
    name: 'Intelsat 37e',
    family: 'intelsat',
    orbit: 'Intelsat · Multi-band communications',
    location: 'GEO · 18° West (Atlantic / Africa coverage arcs)',
    targetAz: 132.0,
    targetEl: 36.5,
    targetPol: -14.0,
    x: 44,
    y: 26,
    size: 'sm',
  },
  {
    id: 'intelsat-17',
    name: 'Intelsat 17',
    family: 'intelsat',
    orbit: 'Intelsat · Enterprise & mobility',
    location: 'GEO · 66° East',
    targetAz: 80.5,
    targetEl: 49.0,
    targetPol: 13.2,
    x: 86,
    y: 40,
    size: 'sm',
  },

  // —— Eutelsat ——
  {
    id: 'eutelsat-7b',
    name: 'Eutelsat 7B',
    family: 'eutelsat',
    orbit: 'GEO · Europe / Africa / Middle East',
    location: 'GEO · 7° East',
    targetAz: 118.6,
    targetEl: 41.2,
    targetPol: -8.4,
    x: 38,
    y: 18,
    size: 'md',
  },
  {
    id: 'eutelsat-16a',
    name: 'Eutelsat 16A',
    family: 'eutelsat',
    orbit: 'Eutelsat · Video & data services',
    location: 'GEO · 16° East',
    targetAz: 112.0,
    targetEl: 44.0,
    targetPol: -5.5,
    x: 34,
    y: 34,
    size: 'md',
  },
  {
    id: 'eutelsat-konnect',
    name: 'Eutelsat Konnect',
    family: 'eutelsat',
    orbit: 'GEO · Africa broadband',
    location: 'GEO · 7.2° East · Africa broadband footprint',
    targetAz: 117.9,
    targetEl: 41.5,
    targetPol: -7.9,
    x: 48,
    y: 40,
    size: 'sm',
  },
  {
    id: 'eutelsat-hotbird',
    name: 'Eutelsat Hot Bird 13G',
    family: 'eutelsat',
    orbit: 'Eutelsat · Broadcast neighbourhood',
    location: 'GEO · 13° East',
    targetAz: 114.5,
    targetEl: 42.8,
    targetPol: -6.8,
    x: 28,
    y: 24,
    size: 'sm',
  },

  // —— Russia ——
  {
    id: 'express-am6',
    name: 'Express-AM6',
    family: 'russia',
    orbit: 'GEO · RSCC communications',
    location: 'GEO · 53° East',
    targetAz: 88.4,
    targetEl: 51.6,
    targetPol: 16.1,
    x: 74,
    y: 10,
    size: 'md',
  },
  {
    id: 'express-amu1',
    name: 'Express-AMU1 (Eutelsat 36C)',
    family: 'russia',
    orbit: 'Russia · Hybrid Express / Eutelsat slot',
    location: 'GEO · 36° East',
    targetAz: 100.2,
    targetEl: 53.0,
    targetPol: 10.5,
    x: 66,
    y: 42,
    size: 'sm',
  },
  {
    id: 'yamal-401',
    name: 'Yamal-401',
    family: 'russia',
    orbit: 'GEO · Gazprom Space Systems',
    location: 'GEO · 90° East',
    targetAz: 62.8,
    targetEl: 42.3,
    targetPol: 22.6,
    x: 94,
    y: 18,
    size: 'sm',
  },
  {
    id: 'glonass-k',
    name: 'GLONASS-K',
    family: 'russia',
    orbit: 'Russia · Global Navigation Satellite System',
    location: 'MEO · ~19,100 km · navigation plane',
    targetAz: 135.0,
    targetEl: 32.0,
    targetPol: 2.0,
    x: 56,
    y: 8,
    size: 'md',
  },

  // —— China ——
  {
    id: 'chinasat-12',
    name: 'ChinaSat-12 (ZX-12)',
    family: 'china',
    orbit: 'GEO · China Satcom',
    location: 'GEO · 87.5° East',
    targetAz: 65.2,
    targetEl: 43.8,
    targetPol: 21.4,
    x: 96,
    y: 34,
    size: 'md',
  },
  {
    id: 'chinasat-6d',
    name: 'ChinaSat-6D',
    family: 'china',
    orbit: 'China · Broadcast & trunking',
    location: 'GEO · 125° East',
    targetAz: 48.0,
    targetEl: 28.5,
    targetPol: 26.0,
    x: 98,
    y: 22,
    size: 'sm',
  },
  {
    id: 'beidou-m',
    name: 'BeiDou MEO',
    family: 'china',
    orbit: 'MEO · BeiDou navigation',
    location: 'MEO · ~21,500 km · BDS constellation plane',
    targetAz: 142.0,
    targetEl: 28.5,
    targetPol: 4.2,
    x: 82,
    y: 8,
    size: 'md',
  },
  {
    id: 'tianlian-1',
    name: 'Tianlian-1',
    family: 'china',
    orbit: 'China · Space network relay',
    location: 'GEO · Tracking & data relay slots',
    targetAz: 58.0,
    targetEl: 40.0,
    targetPol: 18.0,
    x: 90,
    y: 46,
    size: 'sm',
  },
];

/** Commissioning / iSite targets (full catalog — every sky node is selectable). */
export type SatTarget = Omit<SatCatalogEntry, 'x' | 'y' | 'size'>;

export const SAT_TARGETS: SatTarget[] = SAT_CATALOG.map(
  ({ x: _x, y: _y, size: _size, ...rest }) => rest,
);

export function satById(id: string | null | undefined) {
  return SAT_CATALOG.find((s) => s.id === id) ?? null;
}
