import type {
  InrouteGroup,
  IpAlloc,
  ModemCfg,
  Platform,
  Remote,
  RState,
  Tab,
} from '../types';

export const MODEMS: Record<Platform, string[]> = {
  Evolution: ['X7', 'X5', 'iQ 200', '9350'],
  Velocity: ['iQ 200', 'iQ Desktop'],
  Dialog: ['MDM2010', 'MDM2510', 'MDM3310', 'MDM5010', 'MDM5000'],
};

export type RfBand = 'C' | 'Ku';
export type DishSize = '1.2' | '1.8' | '2.4';

/** Virtual VSAT terminal kits students can pick (dish × band). */
export type VsatKit = {
  id: string;
  name: string;
  dish: DishSize;
  band: RfBand;
  buc: string;
  lnb: string;
  txFreq: string;
  rxFreq: string;
  pol: 'H' | 'V';
  detail: string;
};

export const DISH_OPTIONS: DishSize[] = ['1.2', '1.8', '2.4'];
export const BAND_OPTIONS: RfBand[] = ['C', 'Ku'];

/** Field RF chain catalogs for iSite commissioning (band-aware). */
export const BUC_OPTIONS_BY_BAND: Record<RfBand, readonly string[]> = {
  Ku: ['2W', '3W', '4W', '8W'],
  C: ['5W', '10W', '20W', '40W'],
};
/** Flat union of band BUC powers — used for validation and template scans. */
export const BUC_OPTIONS = [...BUC_OPTIONS_BY_BAND.Ku, ...BUC_OPTIONS_BY_BAND.C] as const;

export const LNB_OPTIONS_BY_BAND: Record<RfBand, readonly { value: string; label: string }[]> = {
  Ku: [
    { value: '9.75', label: 'LO 9.75 GHz (Ku universal)' },
    { value: '10.0', label: 'LO 10.0 GHz (Ku)' },
    { value: '10.6', label: 'LO 10.6 GHz (Ku)' },
    { value: '11.3', label: 'LO 11.3 GHz (Ku)' },
  ],
  C: [
    { value: '5.15', label: 'LO 5.15 GHz (C-band PLL)' },
    { value: '5.25', label: 'LO 5.25 GHz (C-band)' },
    { value: '5.76', label: 'LO 5.76 GHz (C-band extended)' },
  ],
};
/** Flat LNB catalog across bands (plus legacy Ka demo LOs for template import). */
export const LNB_OPTIONS = [
  ...LNB_OPTIONS_BY_BAND.Ku,
  ...LNB_OPTIONS_BY_BAND.C,
  { value: '19.25', label: 'LO 19.25 GHz (legacy Ka/Ku demo)' },
  { value: '20.25', label: 'LO 20.25 GHz (legacy Ka demo)' },
] as const;

/** Six virtual VSAT terminals: 1.2 / 1.8 / 2.4 m × C / Ku. */
export const VSAT_KITS: VsatKit[] = [
  {
    id: 'vsat-12-ku',
    name: 'VSAT 1.2m Ku',
    dish: '1.2',
    band: 'Ku',
    buc: '2W',
    lnb: '9.75',
    txFreq: '14.25',
    rxFreq: '12.50',
    pol: 'H',
    detail: 'Compact Ku terminal · SME / branch',
  },
  {
    id: 'vsat-18-ku',
    name: 'VSAT 1.8m Ku',
    dish: '1.8',
    band: 'Ku',
    buc: '3W',
    lnb: '10.0',
    txFreq: '14.30',
    rxFreq: '12.55',
    pol: 'H',
    detail: 'Standard Ku VSAT · enterprise',
  },
  {
    id: 'vsat-24-ku',
    name: 'VSAT 2.4m Ku',
    dish: '2.4',
    band: 'Ku',
    buc: '4W',
    lnb: '10.6',
    txFreq: '14.35',
    rxFreq: '12.60',
    pol: 'V',
    detail: 'Large Ku VSAT · HQ / high throughput',
  },
  {
    id: 'vsat-12-c',
    name: 'VSAT 1.2m C',
    dish: '1.2',
    band: 'C',
    buc: '5W',
    lnb: '5.15',
    txFreq: '6.10',
    rxFreq: '3.90',
    pol: 'H',
    detail: 'Compact C-band · rain-fade resilient',
  },
  {
    id: 'vsat-18-c',
    name: 'VSAT 1.8m C',
    dish: '1.8',
    band: 'C',
    buc: '10W',
    lnb: '5.15',
    txFreq: '6.15',
    rxFreq: '3.95',
    pol: 'H',
    detail: 'Standard C-band VSAT · regional',
  },
  {
    id: 'vsat-24-c',
    name: 'VSAT 2.4m C',
    dish: '2.4',
    band: 'C',
    buc: '20W',
    lnb: '5.25',
    txFreq: '6.20',
    rxFreq: '4.00',
    pol: 'V',
    detail: 'Large C-band VSAT · teleport / hub remote',
  },
];

export function vsatKitById(id: string | null | undefined) {
  return VSAT_KITS.find((k) => k.id === id) ?? null;
}

export function vsatKitByDishBand(dish: string, band: string) {
  return VSAT_KITS.find((k) => k.dish === dish && k.band === band) ?? null;
}

export type CommissionPhase =
  | 'terminal'
  | 'model'
  | 'rfchain'
  | 'satellite'
  | 'hub'
  | 'peakpole'
  | 'commission';

export const COMMISSION_PHASES: { id: CommissionPhase; label: string; short: string }[] = [
  { id: 'terminal', label: 'Select terminal', short: '1 · Terminal' },
  { id: 'model', label: 'Select modem model', short: '2 · Model' },
  { id: 'rfchain', label: 'BUC & LNB', short: '3 · BUC/LNB' },
  { id: 'satellite', label: 'Track, point & lock', short: '4 · Lock' },
  { id: 'hub', label: 'Hub RF & power', short: '5 · Hub RF' },
  { id: 'peakpole', label: 'Peak & pole', short: '6 · Peak/Pole' },
  { id: 'commission', label: 'Commission site', short: '7 · Commission' },
];

/** Hub Tx percent band required before peak/pole. */
export const HUB_TX_MIN = 45;
export const HUB_TX_MAX = 85;
export const LOCK_SCORE_MIN = 78;
export const PEAK_SCORE_MIN = 88;
export const POLE_ISOLATION_MIN = 30;

export const PLATFORM_BLURBS: Record<Platform, string> = {
  Evolution:
    'Practice MF-TDMA / D-TDMA return, DVB-S2X ACM, and classic iVantage-style iBuilder / iMonitor / iSite workflows.',
  Velocity:
    'Practice Mx-DMA / MF-TDMA return, high-throughput remotes, and Pulse-oriented monitoring.',
  Dialog:
    'Practice Dialog Mx-DMA / MF-TDMA / SCPC return, FlexACM, and MDM-series modem commissioning.',
};

/** Distinct SatHub “true view” chrome per platform (simulation skins). */
export type PlatformView = {
  product: string;
  suite: string;
  short: string;
  mark: string;
  tagline: string;
  treeLabel: string;
  returnTech: string;
  forwardTech: string;
  tabLabels: Partial<Record<Tab, string>>;
  tabOrder: Tab[];
};

export const PLATFORM_VIEW: Record<Platform, PlatformView> = {
  Evolution: {
    product: 'Evolution',
    suite: 'iVantage NMS',
    short: 'iDirect Evolution',
    mark: 'iV',
    tagline: 'Classic hub view — iBuilder / iMonitor / iSite',
    treeLabel: 'iBuilder tree',
    returnTech: 'MF-TDMA / D-TDMA',
    forwardTech: 'DVB-S2X ACM',
    tabLabels: {
      iBuilder: 'iBuilder',
      iMonitor: 'iMonitor',
      iSite: 'iSite',
      'Pulse Dashboard': 'Network Summary',
      'NMS / Alarms': 'NMS Alarms',
      'Link Budget': 'Link Budget',
      'Mobility & HTS': 'Mobility',
      'Services & Multicast': 'Services',
      'Hub Hardware & Redundancy': 'Line Cards',
      'SATLink Manager': 'SATLink',
      'OSS/BSS & Billing': 'OSS / BSS',
      'Security & Audit': 'Security',
    },
    tabOrder: [
      'iBuilder',
      'iMonitor',
      'iSite',
      'NMS / Alarms',
      'Link Budget',
      'Pulse Dashboard',
      'Mobility & HTS',
      'Services & Multicast',
      'Hub Hardware & Redundancy',
      'SATLink Manager',
      'OSS/BSS & Billing',
      'Security & Audit',
    ],
  },
  Velocity: {
    product: 'Velocity',
    suite: 'Pulse',
    short: 'Velocity / Pulse',
    mark: 'Px',
    tagline: 'High-throughput hub — Pulse dashboards & Mx-DMA',
    treeLabel: 'Pulse topology',
    returnTech: 'Mx-DMA / MF-TDMA',
    forwardTech: 'DVB-S2X ACM',
    tabLabels: {
      iBuilder: 'Network Config',
      iMonitor: 'Pulse Monitor',
      iSite: 'Commission',
      'Pulse Dashboard': 'Pulse Dashboard',
      'NMS / Alarms': 'Alarms',
      'Link Budget': 'Link Budget',
      'Mobility & HTS': 'HTS Mobility',
      'Services & Multicast': 'Services',
      'Hub Hardware & Redundancy': 'Hub Hardware',
      'SATLink Manager': 'Beam Manager',
      'OSS/BSS & Billing': 'Northbound',
      'Security & Audit': 'Security',
    },
    tabOrder: [
      'Pulse Dashboard',
      'iMonitor',
      'iBuilder',
      'iSite',
      'NMS / Alarms',
      'Link Budget',
      'Mobility & HTS',
      'Services & Multicast',
      'Hub Hardware & Redundancy',
      'SATLink Manager',
      'OSS/BSS & Billing',
      'Security & Audit',
    ],
  },
  Dialog: {
    product: 'Dialog',
    suite: 'Dialog NMS',
    short: 'Dialog / Newtec',
    mark: 'Dg',
    tagline: 'Dialog hub — FlexACM, Mx-DMA / SCPC, MDM remotes',
    treeLabel: 'Dialog network',
    returnTech: 'Mx-DMA / MF-TDMA / SCPC',
    forwardTech: 'DVB-S2 / S2X FlexACM',
    tabLabels: {
      iBuilder: 'Dialog Config',
      iMonitor: 'Dialog Monitor',
      iSite: 'Dialog Commission',
      'Pulse Dashboard': 'Dialog Dashboard',
      'NMS / Alarms': 'Fault Mgmt',
      'Link Budget': 'Link Calc',
      'Mobility & HTS': 'Mobility',
      'Services & Multicast': 'QoS & Multicast',
      'Hub Hardware & Redundancy': 'Hub Redundancy',
      'SATLink Manager': 'Carrier Plan',
      'OSS/BSS & Billing': 'OSS Gateway',
      'Security & Audit': 'Access Control',
    },
    tabOrder: [
      'iBuilder',
      'iMonitor',
      'iSite',
      'Pulse Dashboard',
      'NMS / Alarms',
      'Services & Multicast',
      'Link Budget',
      'Mobility & HTS',
      'Hub Hardware & Redundancy',
      'SATLink Manager',
      'OSS/BSS & Billing',
      'Security & Audit',
    ],
  },
};

export const INITIAL: Remote[] = [
  {
    id: 1,
    name: 'Abuja HQ',
    site: 'Central District, Abuja',
    dish: 2.4,
    baseCN: 14.2,
    power: true,
    traffic: true,
    state: 'TRAFFIC',
    progress: 100,
    cn: 13.8,
    ebno: 12.4,
    modcod: '32APSK',
    acm: true,
    rx: -78.4,
    tx: 31.2,
    latency: 543,
    down: 18.4,
    up: 4.6,
    loss: 0.2,
    data: 1240.5,
    packets: 18420,
    vno: 'VNO-A',
    uptime: '12d 04h',
    alarms: 0,
  },
  {
    id: 2,
    name: 'Lagos Branch',
    site: 'Victoria Island, Lagos',
    dish: 1.8,
    baseCN: 13.5,
    power: true,
    traffic: true,
    state: 'TRAFFIC',
    progress: 100,
    cn: 12.6,
    ebno: 11.1,
    modcod: '16APSK',
    acm: true,
    rx: -80.1,
    tx: 30.4,
    latency: 551,
    down: 14.2,
    up: 3.8,
    loss: 0.4,
    data: 986.2,
    packets: 15210,
    vno: 'VNO-A',
    uptime: '11d 22h',
    alarms: 0,
  },
  {
    id: 3,
    name: 'Kano Site',
    site: 'Kano Industrial Area',
    dish: 1.8,
    baseCN: 12.8,
    power: true,
    traffic: false,
    state: 'IN NETWORK',
    progress: 100,
    cn: 11.8,
    ebno: 10.3,
    modcod: '16APSK',
    acm: true,
    rx: -81.6,
    tx: 29.8,
    latency: 558,
    down: 0.4,
    up: 0.1,
    loss: 0.5,
    data: 412.8,
    packets: 6420,
    vno: 'VNO-B',
    uptime: '9d 08h',
    alarms: 1,
  },
  {
    id: 4,
    name: 'Port Harcourt',
    site: 'Trans Amadi, Port Harcourt',
    dish: 1.2,
    baseCN: 13.0,
    power: true,
    traffic: true,
    state: 'TRAFFIC',
    progress: 100,
    cn: 12.1,
    ebno: 10.6,
    modcod: '16APSK',
    acm: true,
    rx: -81.0,
    tx: 32.1,
    latency: 549,
    down: 13.6,
    up: 3.4,
    loss: 0.6,
    data: 742.1,
    packets: 11880,
    vno: 'VNO-A',
    uptime: '10d 14h',
    alarms: 0,
  },
  {
    id: 5,
    name: 'Enugu',
    site: 'Independence Layout, Enugu',
    dish: 1.2,
    baseCN: 12.2,
    power: true,
    traffic: false,
    state: 'IN NETWORK',
    progress: 100,
    cn: 10.9,
    ebno: 9.4,
    modcod: '8PSK',
    acm: true,
    rx: -83.2,
    tx: 31.6,
    latency: 562,
    down: 0.3,
    up: 0.1,
    loss: 0.8,
    data: 298.4,
    packets: 4210,
    vno: 'VNO-B',
    uptime: '8d 02h',
    alarms: 1,
  },
];

export const STATES: RState[] = [
  'OFF',
  'SEARCHING',
  'ACQUIRING',
  'LOCKED',
  'LOGON',
  'IN NETWORK',
  'TRAFFIC',
];
export const NEXT: Record<string, RState> = {
  SEARCHING: 'ACQUIRING',
  ACQUIRING: 'LOCKED',
  LOCKED: 'LOGON',
  LOGON: 'IN NETWORK',
};
export const DUR: Record<string, number> = {
  SEARCHING: 3,
  ACQUIRING: 4,
  LOCKED: 2,
  LOGON: 3,
};
export const TABS: Tab[] = [
  'iBuilder',
  'iMonitor',
  'iSite',
  'Pulse Dashboard',
  'NMS / Alarms',
  'Link Budget',
  'Mobility & HTS',
  'Services & Multicast',
  'Hub Hardware & Redundancy',
  'SATLink Manager',
  'OSS/BSS & Billing',
  'Security & Audit',
];

export const INITIAL_IP: IpAlloc[] = [
  {
    id: 1,
    remote: 'Abuja HQ',
    hostname: 'abuja-hq-01',
    wan: '10.100.1.2/30',
    lan: '192.168.1.0/24',
    gateway: '192.168.1.1',
    dns1: '8.8.8.8',
    dns2: '1.1.1.1',
    vlan: 10,
    nat: '41.58.10.11',
    status: 'Allocated',
  },
  {
    id: 2,
    remote: 'Lagos Branch',
    hostname: 'lagos-br-01',
    wan: '10.100.2.2/30',
    lan: '192.168.2.0/24',
    gateway: '192.168.2.1',
    dns1: '8.8.8.8',
    dns2: '1.1.1.1',
    vlan: 20,
    nat: '41.58.10.12',
    status: 'Allocated',
  },
  {
    id: 3,
    remote: 'Kano Site',
    hostname: 'kano-01',
    wan: '10.100.3.2/30',
    lan: '192.168.3.0/24',
    gateway: '192.168.3.1',
    dns1: '8.8.8.8',
    dns2: '1.1.1.1',
    vlan: 30,
    nat: '41.58.10.13',
    status: 'Reserved',
  },
  {
    id: 4,
    remote: 'Port Harcourt',
    hostname: 'ph-01',
    wan: '10.100.4.2/30',
    lan: '192.168.4.0/24',
    gateway: '192.168.4.1',
    dns1: '8.8.8.8',
    dns2: '1.1.1.1',
    vlan: 40,
    nat: '41.58.10.14',
    status: 'Allocated',
  },
  {
    id: 5,
    remote: 'Enugu',
    hostname: 'enugu-01',
    wan: '10.100.5.2/30',
    lan: '192.168.5.0/24',
    gateway: '192.168.5.1',
    dns1: '8.8.8.8',
    dns2: '1.1.1.1',
    vlan: 50,
    nat: '41.58.10.15',
    status: 'Free',
  },
];

export const INITIAL_MODEM: Record<number, ModemCfg> = {
  1: {
    model: 'X7',
    serial: 'X7-ABJ-001',
    sw: '4.2.1',
    txFreq: '14.35',
    rxFreq: '12.60',
    lnb: '10.6',
    buc: '4W',
    dish: '2.4',
    band: 'Ku',
    pol: 'H',
    lat: '9.0765',
    lon: '7.3986',
    installer: 'NOC Team',
    vsatKitId: 'vsat-24-ku',
  },
  2: {
    model: 'iQ 200',
    serial: 'IQ-LAG-002',
    sw: '4.2.1',
    txFreq: '14.30',
    rxFreq: '12.55',
    lnb: '10.0',
    buc: '3W',
    dish: '1.8',
    band: 'Ku',
    pol: 'V',
    lat: '6.5244',
    lon: '3.3792',
    installer: 'NOC Team',
    vsatKitId: 'vsat-18-ku',
  },
  3: {
    model: 'X5',
    serial: 'X5-KAN-003',
    sw: '4.1.8',
    txFreq: '6.15',
    rxFreq: '3.95',
    lnb: '5.15',
    buc: '10W',
    dish: '1.8',
    band: 'C',
    pol: 'H',
    lat: '12.0022',
    lon: '8.5920',
    installer: 'Field Team',
    vsatKitId: 'vsat-18-c',
  },
  4: {
    model: '9350',
    serial: 'CT-PH-004',
    sw: '4.2.0',
    txFreq: '14.25',
    rxFreq: '12.50',
    lnb: '9.75',
    buc: '2W',
    dish: '1.2',
    band: 'Ku',
    pol: 'V',
    lat: '4.8156',
    lon: '7.0498',
    installer: 'Field Team',
    vsatKitId: 'vsat-12-ku',
  },
  5: {
    model: 'X7',
    serial: 'X7-ENU-005',
    sw: '4.2.1',
    txFreq: '14.25',
    rxFreq: '12.50',
    lnb: '9.75',
    buc: '2W',
    dish: '1.2',
    band: 'Ku',
    pol: 'H',
    lat: '6.5244',
    lon: '7.5100',
    installer: 'NOC Team',
    vsatKitId: 'vsat-12-ku',
  },
};

export const INITIAL_IG: InrouteGroup[] = [
  {
    id: 'IG-1',
    name: 'IG-1 MF-TDMA',
    tech: 'MF-TDMA',
    sym: 5,
    fec: '3/4',
    modcod: '8PSK 3/4',
    slots: 32,
    remotes: 'Abuja, Lagos, Kano',
    util: 69,
  },
  {
    id: 'IG-2',
    name: 'IG-2 Mx-DMA',
    tech: 'Mx-DMA',
    sym: 8,
    fec: '9/10',
    modcod: '16APSK 9/10',
    slots: 48,
    remotes: 'Port Harcourt, Enugu',
    util: 54,
  },
  {
    id: 'IG-3',
    name: 'IG-3 SCPC',
    tech: 'SCPC',
    sym: 10,
    fec: '9/10',
    modcod: '16APSK 9/10',
    slots: 1,
    remotes: 'Spare / Backup',
    util: 25,
  },
];
