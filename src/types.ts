export type Platform = 'Evolution' | 'Velocity' | 'Dialog';
export type AppMode = 'sandbox' | 'labs';
export type Tab =
  | 'iBuilder'
  | 'iMonitor'
  | 'iSite'
  | 'Pulse Dashboard'
  | 'NMS / Alarms'
  | 'Link Budget'
  | 'Mobility & HTS'
  | 'Services & Multicast'
  | 'Hub Hardware & Redundancy'
  | 'SATLink Manager'
  | 'OSS/BSS & Billing'
  | 'Security & Audit';
export type RState =
  | 'OFF'
  | 'SEARCHING'
  | 'ACQUIRING'
  | 'LOCKED'
  | 'LOGON'
  | 'IN NETWORK'
  | 'TRAFFIC';
export type Scenario = 'Clear Sky' | 'Rain Fade' | 'Congestion' | 'Remote Fault' | 'LEO demo';

export type Remote = {
  id: number;
  name: string;
  site: string;
  dish: number;
  baseCN: number;
  power: boolean;
  traffic: boolean;
  state: RState;
  progress: number;
  cn: number;
  ebno: number;
  modcod: string;
  acm: boolean;
  rx: number;
  tx: number;
  latency: number;
  down: number;
  up: number;
  loss: number;
  data: number;
  packets: number;
  vno: string;
  uptime: string;
  alarms: number;
};

export type IpAlloc = {
  id: number;
  remote: string;
  hostname: string;
  wan: string;
  lan: string;
  gateway: string;
  dns1: string;
  dns2: string;
  vlan: number;
  nat: string;
  status: 'Allocated' | 'Reserved' | 'Free';
};
export type Subnet = { site: string; lan: string; vlan: number; dhcp: string };
export type Lease = { mac: string; ip: string; hostname: string; expiry: number };
export type NatRow = { priv: string; pub: string; port: string };
export type RouteRow = { dest: string; gateway: string; iface: string; metric: number };
export type DnsRow = { name: string; type: string; value: string };
export type Iface = { name: string; ip: string; mtu: number; status: 'Up' | 'Down' };
export type Outroute = {
  id: string;
  freq: number;
  sym: number;
  mod: string;
  fec: string;
  modcod: string;
  bw: number;
  status: string;
  std: string;
};
export type InrouteGroup = {
  id: string;
  name: string;
  tech: string;
  sym: number;
  fec: string;
  modcod: string;
  slots: number;
  remotes: string;
  util: number;
};
export type Profile = {
  id: number;
  name: string;
  cir: number;
  mir: number;
  priority: 'High' | 'Medium' | 'Low';
  qosClass: string;
  group: string;
};
export type Terminal = {
  id: number;
  mac: string;
  serial: string;
  model: string;
  profile: string;
  ip: string;
  vno: string;
  status: 'Provisioned' | 'Deprovisioned' | 'Pending';
  /** Virtual VSAT kit: 1.2 / 1.8 / 2.4 m */
  dish: string;
  /** Virtual VSAT RF band: C or Ku */
  band: 'C' | 'Ku';
  vsatKitId: string;
};
export type Vno = { name: string; networks: number; remotes: number; pool: number; admin: string };
export type Qos = {
  id: number;
  remote: string;
  cir: number;
  mir: number;
  priority: 'High' | 'Medium' | 'Low';
  queue: string;
  shaping: boolean;
  downCap: number;
  upCap: number;
};
export type FwRule = { rule: string; src: string; dst: string; port: string; action: 'Allow' | 'Deny' };
export type UserRow = { name: string; role: string; last: string };
export type ModemCfg = {
  model: string;
  serial: string;
  sw: string;
  txFreq: string;
  rxFreq: string;
  lnb: string;
  buc: string;
  dish: string;
  band: 'C' | 'Ku';
  pol: 'H' | 'V';
  lat: string;
  lon: string;
  installer: string;
  vsatKitId?: string;
};
export type TemplateRow = { name: string; model: string; detail: string };
export type Beam = {
  id: string;
  satellite: string;
  band: string;
  type: string;
  freq: number;
  coverage: string;
  load: number;
  status: string;
};
export type MobileRemote = {
  id: number;
  name: string;
  kind: string;
  beam: string;
  signal: number;
  lat: number;
  lon: number;
  speed: number;
  status: string;
};
export type ServiceRow = {
  id: number;
  name: string;
  type: string;
  remote: string;
  cir: number;
  mir: number;
  status: string;
};
export type McastGroup = {
  ip: string;
  source: string;
  remotes: string;
  bitrate: number;
  joined: boolean;
};
export type CellSite = {
  id: string;
  node: string;
  via: string;
  latency: number;
  throughput: number;
  status: string;
};
export type IoTDevice = {
  id: string;
  site: string;
  status: string;
  messages: number;
  battery: number;
};
export type VideoCh = {
  id: string;
  name: string;
  bitrate: number;
  codec: string;
  status: string;
};
export type HubCard = {
  id: string;
  name: string;
  slots: number;
  cards: string;
  status: string;
  sym: number;
  modcod: string;
  util: number;
  errors: number;
};
export type Transponder = {
  id: string;
  satellite: string;
  tp: string;
  band: string;
  bw: number;
  used: number;
  cost: number;
};
export type Reservation = {
  id: string;
  satellite: string;
  bw: number;
  start: string;
  end: string;
  service: string;
  status: string;
};
export type Customer = {
  id: number;
  name: string;
  vno: string;
  service: string;
  plan: string;
  quota: number;
  used: number;
  bill: number;
  status: string;
};
export type Invoice = {
  id: string;
  customer: string;
  amount: number;
  vat: number;
  total: number;
  status: string;
};
export type VpnRow = { tunnel: string; peer: string; status: string };

export type LabSnapshot = {
  platform: Platform;
  tab: Tab;
  scenario: Scenario;
  rain: number;
  dishSize: number;
  hubTx: number;
  linkMargin: number;
  remotes: Array<{
    id: number;
    name: string;
    power: boolean;
    traffic: boolean;
    state: RState;
    modcod: string;
    cn: number;
  }>;
  commissionDone: boolean;
  commissionRunning: boolean;
  commissionStep: number;
  /** Gated iSite commissioning workflow flags */
  commissionPhase: string;
  selectedSatId: string | null;
  satLocked: boolean;
  peakOk: boolean;
  poleOk: boolean;
  rfChainApplied: boolean;
  modelApplied: boolean;
  terminalBound: boolean;
  modemModel: string;
  buc: string;
  lnb: string;
  vsatDish: string;
  vsatBand: string;
  vsatKitId: string | null;
  ackAlarms: string[];
  clearedAlarms: string[];
  alarms: Array<{ sev: string; title: string }>;
  profilesCount: number;
  terminalsCount: number;
  savedCount: number;
  profileNames: string[];
  terminalMacs: string[];
};

export type HubRecord = {
  kind: string;
  payload: unknown;
  savedAt: string;
};

export type SessionPrefs = {
  platform: Platform;
  mode: AppMode | null;
  entered: boolean;
};
