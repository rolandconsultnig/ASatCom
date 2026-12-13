import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from './auth/AuthContext';
import Chart from './components/Chart';
import { CommissionWizard } from './components/CommissionWizard';
import { Field } from './components/Field';
import { SiteCoverageMap } from './components/SiteCoverageMap';
import { VsatPointingModal, type PointingMode } from './components/VsatPointingModal';
import {
  BAND_OPTIONS, BUC_OPTIONS, BUC_OPTIONS_BY_BAND, DISH_OPTIONS, DUR, HUB_TX_MAX, HUB_TX_MIN, INITIAL,
  INITIAL_IG, INITIAL_IP, INITIAL_MODEM, LNB_OPTIONS, LNB_OPTIONS_BY_BAND, LOCK_SCORE_MIN, MODEMS, NEXT,
  PEAK_SCORE_MIN, PLATFORM_VIEW, POLE_ISOLATION_MIN, STATES, VSAT_KITS, vsatKitByDishBand, vsatKitById,
  type CommissionPhase, type RfBand,
} from './sim/constants';
import { fieldLockScore } from './sim/fieldOps';
import {
  clock, colorFor, crossPolIsolation, downloadFile, fmt, inputCls, modcodFor, peakScore, platformOutName,
  platformReturnName, platformTabLabel, platformTabs, pointingScore, techLabel, timeLabel,
} from './sim/helpers';
import { SAT_TARGETS } from './sim/satellites';
import { loadRecords, saveRecord } from './sim/storage';
import { useTheme } from './theme';
import type {
  Beam, Customer, DnsRow, FwRule, HubCard, InrouteGroup, Invoice, Iface, IpAlloc, LabSnapshot, Lease,
  McastGroup, ModemCfg, MobileRemote, NatRow, Outroute, Platform, Profile, Qos, Reservation, Remote, RouteRow,
  RState, Scenario, ServiceRow, Subnet, Tab, TemplateRow, Terminal, Transponder, Vno, VpnRow,
  CellSite, IoTDevice, VideoCh,
} from './types';

export type WorkbenchProps = {
  initialPlatform: Platform;
  onSnapshot?: (snap: LabSnapshot) => void;
  resetToken?: number;
  labPreset?: string | null;
  onBackToMenu?: () => void;
};

/** Read tokens from the forced-light workbench scope (not html dark theme). */
function cssVar(name: string, fallback: string) {
  if (typeof window === 'undefined') return fallback;
  const scope =
    document.querySelector('.sim-workbench') ??
    document.querySelector('.lab-console') ??
    document.documentElement;
  return getComputedStyle(scope).getPropertyValue(name).trim() || fallback;
}

export default function App({ initialPlatform, onSnapshot, resetToken = 0, labPreset = null, onBackToMenu }: WorkbenchProps) {
  const { theme } = useTheme();
  const { user: sessionUser, users: authRoster, createUser, has: authHas, refreshUsers } = useAuth();
  const [tab, setTab] = useState<Tab>('iMonitor');
  const [platform, setPlatform] = useState<Platform>(initialPlatform);
  const platView = PLATFORM_VIEW[platform];
  const hubTabs = useMemo(() => platformTabs(platform), [platform]);

  const nmsUsers = useMemo(
    () =>
      authRoster.map((u) => ({
        id: u.id,
        name: u.profile.fullName || u.username,
        role: u.role === 'faculty' ? 'Admin' : 'Student Operator',
        last: u.active ? u.updatedAt.slice(0, 16).replace('T', ' ') : 'Disabled',
        username: u.username,
        active: u.active,
      })),
    [authRoster],
  );

  useEffect(() => {
    document.documentElement.setAttribute('data-platform', platform);
  }, [platform]);

  useEffect(() => {
    setPlatform(initialPlatform);
  }, [initialPlatform]);

  const [remotes, setRemotes] = useState<Remote[]>(INITIAL);
  const [selectedId, setSelectedId] = useState(1);
  const [selectedNode, setSelectedNode] = useState('Network 1 - West Africa');
  const [showTree, setShowTree] = useState(false);
  const [vnoFilter, setVnoFilter] = useState('All');
  const [selectedIG, setSelectedIG] = useState('IG-1');
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [scenario, setScenario] = useState<Scenario>('Clear Sky');
  const [simTime, setSimTime] = useState(842);
  const [hubTx, setHubTx] = useState(62);
  const [freq] = useState(19.72);
  const [symbolRate, setSymbolRate] = useState(30);
  const [rain, setRain] = useState(1.2);
  const [interference, setInterference] = useState(false);
  const [congestion, setCongestion] = useState(false);
  const [dishSize, setDishSize] = useState(1.8);
  const [leo, setLeo] = useState(false);
  const [flexAcm, setFlexAcm] = useState(true);
  const [hubHistory, setHubHistory] = useState<number[]>([42, 44, 46, 45, 48, 47]);
  const [latHistory, setLatHistory] = useState<number[]>([542, 548, 544, 551, 547]);
  const [cnHistory, setCnHistory] = useState<number[]>([13.2, 13.4, 13.1, 13.5, 13.3]);
  const [log, setLog] = useState<{ t: number; msg: string; kind: string }[]>([
    { t: 812, msg: 'Hub carrier up on 19.72 GHz - DVB-S2X forward link locked', kind: 'ok' },
    { t: 825, msg: 'Abuja HQ completed logon - in network', kind: 'ok' },
    { t: 836, msg: 'Lagos Branch ACM: 16APSK - link margin 7.1 dB', kind: 'info' },
    { t: 842, msg: 'TDMA scheduler: 5 remotes allocated, frame 20 ms', kind: 'info' },
  ]);
  const [notice, setNotice] = useState('');
  const [saveStatus, setSaveStatus] = useState('');
  const [savedCount, setSavedCount] = useState(0);

  // Network properties (iBuilder)
  const [netProps, setNetProps] = useState({ name: 'Network 1 - West Africa', hub: 'Abuja Teleport', satellite: 'NSS-12', transponder: 'TP-24 Ku', frequency: '19.72', pol: 'H', beam: 'West Africa Ku' });
  const [netSaved, setNetSaved] = useState('');

  // Inroute groups
  const [inroutes, setInroutes] = useState<InrouteGroup[]>(INITIAL_IG);
  const [igForm, setIgForm] = useState({ id: '', name: '', tech: 'MF-TDMA', sym: '5', fec: '3/4', modcod: '8PSK 3/4', slots: '32', remotes: '', util: '40' });
  const [editingIG, setEditingIG] = useState<string | null>(null);

  // Outroutes
  const [outroutes, setOutroutes] = useState<Outroute[]>([
    { id: 'OUT-1', freq: 19720, sym: 30, mod: '16APSK', fec: '9/10', modcod: '16APSK 9/10', bw: 36, status: 'Active', std: 'DVB-S2X' },
    { id: 'OUT-2', freq: 19850, sym: 15, mod: '8PSK', fec: '3/4', modcod: '8PSK 3/4', bw: 18, status: 'Standby', std: 'DVB-S2' },
    { id: 'OUT-3', freq: 19600, sym: 10, mod: 'QPSK', fec: '1/2', modcod: 'QPSK 1/2', bw: 12, status: 'Active', std: 'DVB-S2X' },
  ]);
  const [carrierForm, setCarrierForm] = useState({ name: '', freq: '19720', sym: '30', mod: '16APSK', fec: '9/10', std: 'DVB-S2X' });
  const [acmOn, setAcmOn] = useState(true);

  // Profiles
  const [profiles, setProfiles] = useState<Profile[]>([
    { id: 1, name: 'Gold - Voice', cir: 8, mir: 20, priority: 'High', qosClass: 'EF', group: 'IG-1' },
    { id: 2, name: 'Silver - Business', cir: 6, mir: 16, priority: 'High', qosClass: 'AF1', group: 'IG-1' },
    { id: 3, name: 'Bronze - Best Effort', cir: 3, mir: 10, priority: 'Low', qosClass: 'BE', group: 'IG-2' },
    { id: 4, name: 'Video - AF2', cir: 5, mir: 14, priority: 'Medium', qosClass: 'AF2', group: 'IG-2' },
  ]);
  const [profileForm, setProfileForm] = useState({ name: '', cir: '5', mir: '14', priority: 'Medium' as Profile['priority'], qosClass: 'AF1', group: 'IG-1' });

  // Terminals
  const [terminals, setTerminals] = useState<Terminal[]>([
    { id: 1, mac: '02:11:22:33:44:01', serial: 'X7-ABJ-001', model: 'X7', profile: 'Gold - Voice', ip: '10.100.1.2', vno: 'VNO-A', status: 'Provisioned', dish: '2.4', band: 'Ku', vsatKitId: 'vsat-24-ku' },
    { id: 2, mac: '02:11:22:33:44:02', serial: 'IQ-LAG-002', model: 'iQ 200', profile: 'Silver - Business', ip: '10.100.2.2', vno: 'VNO-A', status: 'Provisioned', dish: '1.8', band: 'Ku', vsatKitId: 'vsat-18-ku' },
    { id: 3, mac: '02:11:22:33:44:03', serial: 'X5-KAN-003', model: 'X5', profile: 'Bronze - Best Effort', ip: '10.100.3.2', vno: 'VNO-B', status: 'Provisioned', dish: '1.8', band: 'C', vsatKitId: 'vsat-18-c' },
    { id: 4, mac: '02:11:22:33:44:04', serial: 'CT-PH-004', model: '9350', profile: 'Video - AF2', ip: '10.100.4.2', vno: 'VNO-A', status: 'Provisioned', dish: '1.2', band: 'Ku', vsatKitId: 'vsat-12-ku' },
    { id: 5, mac: '02:11:22:33:44:05', serial: 'X7-ENU-005', model: 'X7', profile: 'Bronze - Best Effort', ip: '10.100.5.2', vno: 'VNO-B', status: 'Pending', dish: '1.2', band: 'Ku', vsatKitId: 'vsat-12-ku' },
  ]);
  const [terminalForm, setTerminalForm] = useState({
    mac: '',
    serial: '',
    model: 'X7',
    profile: 'Gold - Voice',
    ip: '10.100.6.2',
    vno: 'VNO-A',
    dish: '1.8' as string,
    band: 'Ku' as RfBand,
    vsatKitId: 'vsat-18-ku',
  });
  const [selectedVsatKitId, setSelectedVsatKitId] = useState<string | null>(null);

  // VNOs
  const [vnos, setVnos] = useState<Vno[]>([
    { name: 'VNO-A', networks: 1, remotes: 3, pool: 60, admin: 'Ada NOC' },
    { name: 'VNO-B', networks: 1, remotes: 2, pool: 40, admin: 'Chidi Ops' },
  ]);
  const [vnoForm, setVnoForm] = useState({ name: '', pool: '30', admin: '' });

  // IP & Network (inside iBuilder)
  const [ipAlloc, setIpAlloc] = useState<IpAlloc[]>(INITIAL_IP);
  const [subnets, setSubnets] = useState<Subnet[]>([{ site: 'Abuja HQ', lan: '192.168.1.0/24', vlan: 10, dhcp: '192.168.1.50 - 192.168.1.200' }, { site: 'Lagos Branch', lan: '192.168.2.0/24', vlan: 20, dhcp: '192.168.2.50 - 192.168.2.200' }]);
  const [subnetForm, setSubnetForm] = useState({ site: '', lan: '', vlan: '60', dhcp: '' });
  const [dhcpOn, setDhcpOn] = useState(true);
  const [leasePool, setLeasePool] = useState('192.168.1.50 - 192.168.1.200');
  const [leaseTime, setLeaseTime] = useState(24);
  const [leases, setLeases] = useState<Lease[]>([
    { mac: '02:11:22:33:44:01', ip: '192.168.1.51', hostname: 'abuja-pc-01', expiry: 7120 },
    { mac: '02:11:22:33:44:02', ip: '192.168.2.55', hostname: 'lagos-pc-02', expiry: 4310 },
    { mac: '02:11:22:33:44:03', ip: '192.168.3.60', hostname: 'kano-pc-01', expiry: 1820 },
    { mac: '02:11:22:33:44:04', ip: '192.168.4.72', hostname: 'ph-pc-01', expiry: 3540 },
  ]);
  const [natRows] = useState<NatRow[]>([
    { priv: '192.168.1.10', pub: '41.58.10.11', port: '1024' },
    { priv: '192.168.2.10', pub: '41.58.10.12', port: '1025' },
    { priv: '192.168.3.10', pub: '41.58.10.13', port: '1026' },
    { priv: '192.168.4.10', pub: '41.58.10.14', port: '1027' },
    { priv: '192.168.5.10', pub: '41.58.10.15', port: '1028' },
  ]);
  const [routes, setRoutes] = useState<RouteRow[]>([
    { dest: '192.168.1.0/24', gateway: '10.100.1.2', iface: 'Sat Outroute', metric: 10 },
    { dest: '192.168.2.0/24', gateway: '10.100.2.2', iface: 'Sat Outroute', metric: 10 },
    { dest: '10.100.0.0/24', gateway: '10.100.0.1', iface: 'Hub LAN', metric: 5 },
  ]);
  const [routeForm, setRouteForm] = useState({ dest: '', gateway: '', iface: 'Sat Outroute', metric: '10' });
  const [bgpOn, setBgpOn] = useState(true);
  const [ospfOn, setOspfOn] = useState(false);
  const [dnsRecords, setDnsRecords] = useState<DnsRow[]>([{ name: 'abuja.sathub.local', type: 'A', value: '192.168.1.1' }, { name: 'lagos.sathub.local', type: 'A', value: '192.168.2.1' }]);
  const [dnsForm, setDnsForm] = useState({ name: '', type: 'A', value: '' });
  const [dnsCache, setDnsCache] = useState([{ name: 'example.com', value: '93.184.216.34', ttl: 300 }, { name: 'google.com', value: '142.250.80.14', ttl: 120 }]);
  const [ifaces, setIfaces] = useState<Iface[]>([
    { name: 'WAN', ip: '41.58.10.1/29', mtu: 1500, status: 'Up' },
    { name: 'LAN', ip: '10.100.0.1/24', mtu: 1500, status: 'Up' },
    { name: 'Sat Outroute', ip: '10.100.0.2/24', mtu: 1500, status: 'Up' },
    { name: 'Sat Inroute', ip: '10.100.0.3/24', mtu: 1500, status: 'Up' },
    { name: 'Management', ip: '10.200.0.1/24', mtu: 1500, status: 'Up' },
  ]);
  const [pingSrc, setPingSrc] = useState(1);
  const [pingDest, setPingDest] = useState('8.8.8.8');
  const [pingResult, setPingResult] = useState('');
  const [traceResult, setTraceResult] = useState<string[]>([]);

  // QoS for live shaping
  const [qos, setQos] = useState<Qos[]>([
    { id: 1, remote: 'Abuja HQ', cir: 8, mir: 20, priority: 'High', queue: 'Voice + Data', shaping: true, downCap: 20, upCap: 5 },
    { id: 2, remote: 'Lagos Branch', cir: 6, mir: 16, priority: 'High', queue: 'Data', shaping: true, downCap: 16, upCap: 4 },
    { id: 3, remote: 'Kano Site', cir: 4, mir: 11, priority: 'Medium', queue: 'Data', shaping: true, downCap: 11, upCap: 3 },
    { id: 4, remote: 'Port Harcourt', cir: 5, mir: 14, priority: 'Medium', queue: 'Data', shaping: false, downCap: 14, upCap: 4 },
    { id: 5, remote: 'Enugu', cir: 3, mir: 10, priority: 'Low', queue: 'Best Effort', shaping: true, downCap: 10, upCap: 2 },
  ]);
  const [pepOn, setPepOn] = useState(true);
  const [pepSessions, setPepSessions] = useState(128);
  const [trafficApps, setTrafficApps] = useState({ voip: true, video: true, web: true, file: false, vpn: false });
  const [slotAlloc, setSlotAlloc] = useState<Record<number, number>>({ 1: 8, 2: 7, 3: 6, 4: 6, 5: 5 });
  const [carrierMode, setCarrierMode] = useState<'TDMA' | 'SCPC'>('TDMA');
  const spectrumRef = useRef<HTMLCanvasElement>(null);

  // Firewall
  const [fwRules, setFwRules] = useState<FwRule[]>([
    { rule: 'Allow Web', src: '192.168.0.0/16', dst: '0.0.0.0/0', port: '80, 443', action: 'Allow' },
    { rule: 'Allow DNS', src: '192.168.0.0/16', dst: '8.8.8.8', port: '53', action: 'Allow' },
    { rule: 'Block Telnet', src: '0.0.0.0/0', dst: '10.100.0.0/24', port: '23', action: 'Deny' },
  ]);
  const [fwForm, setFwForm] = useState({ rule: '', src: '', dst: '', port: '', action: 'Allow' as 'Allow' | 'Deny' });

  // Modem Config / iSite
  const [modemConfigs, setModemConfigs] = useState<Record<number, ModemCfg>>(INITIAL_MODEM);
  const [templates, setTemplates] = useState<TemplateRow[]>([
    { name: 'Standard 1.8m', model: 'X7', detail: '1.8m dish, H pol, 3W BUC' },
    { name: 'HQ 2.4m', model: 'X7', detail: '2.4m dish, H pol, 4W BUC' },
  ]);
  const [templateName, setTemplateName] = useState('');
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [fwVersion, setFwVersion] = useState('4.2.1');
  const [fwProgress, setFwProgress] = useState(0);
  const [fwUpgrading, setFwUpgrading] = useState(false);
  const [checklist, setChecklist] = useState({ pointing: false, crosspol: false, compression: false, logon: false });
  const [configToast, setConfigToast] = useState('');
  const [az, setAz] = useState(42.6);
  const [el, setEl] = useState(58.2);
  const [pol, setPol] = useState(12.4);
  const [crossPolResult, setCrossPolResult] = useState('');
  const [compressionResult, setCompressionResult] = useState('');
  const [logonResult, setLogonResult] = useState('');
  const [carrierId, setCarrierId] = useState('CID-88421');
  const [commissionRunning, setCommissionRunning] = useState(false);
  const [commissionStep, setCommissionStep] = useState(0);
  const [commissionDone, setCommissionDone] = useState(false);
  const [commissionPhase, setCommissionPhase] = useState<CommissionPhase>('terminal');
  const [boundTerminalId, setBoundTerminalId] = useState<number | null>(null);
  const [terminalBound, setTerminalBound] = useState(false);
  const [modelApplied, setModelApplied] = useState(false);
  const [rfChainApplied, setRfChainApplied] = useState(false);
  const [selectedSatId, setSelectedSatId] = useState<string | null>(null);
  const [satLocked, setSatLocked] = useState(false);
  const [rfEnabled, setRfEnabled] = useState(false);
  const [hubConfirmed, setHubConfirmed] = useState(false);
  const [peakPoleConfirmed, setPeakPoleConfirmed] = useState(false);
  const [pointingModalOpen, setPointingModalOpen] = useState(false);
  const [pointingMode, setPointingMode] = useState<PointingMode>('acquire');
  const [autoUpgrade, setAutoUpgrade] = useState(true);
  const [webGuiTab, setWebGuiTab] = useState<'Status' | 'Config' | 'Diagnostics'>('Status');

  // NMS
  const [ackAlarms, setAckAlarms] = useState<Set<string>>(new Set());
  const [clearedAlarms, setClearedAlarms] = useState<Set<string>>(new Set());
  const [snmpCommunity, setSnmpCommunity] = useState('public');
  const [trapDest, setTrapDest] = useState('10.100.0.10');
  const [pollInterval, setPollInterval] = useState(30);
  const [lastPoll, setLastPoll] = useState('Just now');
  const [userForm, setUserForm] = useState({ username: '', fullName: '', password: '', role: 'student' as 'student' | 'faculty' });
  const [lastBackup, setLastBackup] = useState('Not run yet');
  const [importText, setImportText] = useState('');
  const [importMsg, setImportMsg] = useState('');

  // iMonitor controls
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState<'name' | 'cn' | 'latency' | 'down' | 'loss'>('name');
  const [sortDir, setSortDir] = useState<1 | -1>(1);
  const [selectedAlarm, setSelectedAlarm] = useState('');

  // Pulse
  const [apiKeyVisible, setApiKeyVisible] = useState(false);
  const [northbound, setNorthbound] = useState(true);
  const [apiTestResult, setApiTestResult] = useState('');
  const [auditLog, setAuditLog] = useState<{ t: number; user: string; action: string; target: string }[]>([
    { t: 800, user: 'Ada NOC', action: 'Login', target: 'NMS' },
    { t: 812, user: 'Ada NOC', action: 'Viewed remotes', target: 'iMonitor' },
    { t: 825, user: 'Chidi Ops', action: 'Provisioned terminal', target: 'X7-ABJ-001' },
  ]);
  const [currentUser, setCurrentUser] = useState(() => sessionUser?.profile.fullName || sessionUser?.username || 'Operator');
  const [beams, setBeams] = useState<Beam[]>([
    { id: 'BM-01', satellite: 'Eutelsat', band: 'Ku', type: 'Spot', freq: 11750, coverage: 'Lagos / Gulf of Guinea', load: 68, status: 'Active' },
    { id: 'BM-02', satellite: 'Intelsat', band: 'Ku', type: 'Wide', freq: 11620, coverage: 'West Africa', load: 54, status: 'Active' },
    { id: 'BM-03', satellite: 'SES', band: 'Ka', type: 'Spot', freq: 19800, coverage: 'Nigeria North', load: 42, status: 'Active' },
    { id: 'BM-04', satellite: 'Arabsat', band: 'C', type: 'Wide', freq: 3950, coverage: 'Africa / Middle East', load: 31, status: 'Active' },
    { id: 'BM-05', satellite: 'Eutelsat', band: 'Ka', type: 'Spot', freq: 20100, coverage: 'Abuja / Central', load: 61, status: 'Active' },
    { id: 'BM-06', satellite: 'Intelsat', band: 'X', type: 'Spot', freq: 7750, coverage: 'Offshore / Govt', load: 27, status: 'Standby' },
  ]);
  const [beamForm, setBeamForm] = useState({ id: '', satellite: 'Eutelsat', band: 'Ku', type: 'Spot', freq: '11800', coverage: '', load: '40' });
  const [mobiles, setMobiles] = useState<MobileRemote[]>([
    { id: 101, name: 'Vessel - Lagos Offshore', kind: 'Maritime', beam: 'BM-01', signal: 12.4, lat: 6.12, lon: 3.21, speed: 12, status: 'Locked' },
    { id: 102, name: 'Aircraft - Flight NG101', kind: 'Aero', beam: 'BM-02', signal: 11.2, lat: 8.45, lon: 5.90, speed: 820, status: 'Locked' },
    { id: 103, name: 'Land Mobile - Convoy', kind: 'Land Mobile', beam: 'BM-05', signal: 10.1, lat: 9.08, lon: 7.42, speed: 68, status: 'Locked' },
  ]);
  const [selectedMobile, setSelectedMobile] = useState(101);
  const [moving, setMoving] = useState(false);
  const [handoverLog, setHandoverLog] = useState<string[]>(['Vessel - Lagos Offshore locked on BM-01 at T+ 00:13:20', 'Aircraft - Flight NG101 locked on BM-02 at T+ 00:13:32']);
  const [reacq, setReacq] = useState(0);
  const [blockage, setBlockage] = useState(false);
  const [services, setServices] = useState<ServiceRow[]>([
    { id: 1, name: 'Abuja HQ Internet', type: 'Enterprise Internet', remote: 'Abuja HQ', cir: 8, mir: 20, status: 'Running' },
    { id: 2, name: 'Lagos 4G Backhaul', type: 'Cellular Backhaul 4G/5G', remote: 'Lagos Branch', cir: 10, mir: 30, status: 'Running' },
    { id: 3, name: 'Offshore Vessel Link', type: 'Maritime', remote: 'Vessel - Lagos Offshore', cir: 4, mir: 12, status: 'Running' },
    { id: 4, name: 'NG101 Aero Link', type: 'Aero', remote: 'Aircraft - Flight NG101', cir: 6, mir: 18, status: 'Running' },
    { id: 5, name: 'Kano Govt Link', type: 'Govt/Defence', remote: 'Kano Site', cir: 5, mir: 14, status: 'Stopped' },
  ]);
  const [serviceForm, setServiceForm] = useState({ name: '', type: 'Enterprise Internet', remote: 'Abuja HQ', cir: '5', mir: '14' });
  const [mcast, setMcast] = useState<McastGroup[]>([
    { ip: '239.1.1.10', source: 'Hub Video Server', remotes: 'Abuja, Lagos, Kano', bitrate: 6.2, joined: true },
    { ip: '239.1.1.20', source: 'Datacast Feed', remotes: 'Abuja, Port Harcourt', bitrate: 3.4, joined: true },
    { ip: '239.1.1.30', source: 'Training Channel', remotes: 'Enugu', bitrate: 1.8, joined: false },
  ]);
  const [mcastOverlay, setMcastOverlay] = useState(true);
  const [multiBroadcast, setMultiBroadcast] = useState(false);
  const [cellGen, setCellGen] = useState<'2G' | '3G' | '4G' | '5G'>('4G');
  const [cellSites, setCellSites] = useState<CellSite[]>([
    { id: 'CELL-01', node: 'eNodeB Lagos Island', via: 'Sat', latency: 548, throughput: 28.4, status: 'Up' },
    { id: 'CELL-02', node: 'gNodeB Abuja Central', via: 'Sat', latency: 542, throughput: 34.1, status: 'Up' },
    { id: 'CELL-03', node: 'eNodeB Kano North', via: 'Sat', latency: 561, throughput: 18.2, status: 'Degraded' },
  ]);
  const [iotDevices, setIotDevices] = useState<IoTDevice[]>([
    { id: 'IOT-01', site: 'Abuja Water Sensor', status: 'Online', messages: 1240, battery: 86 },
    { id: 'IOT-02', site: 'Kano Solar Monitor', status: 'Online', messages: 980, battery: 72 },
    { id: 'IOT-03', site: 'Lagos Fleet Tracker', status: 'Online', messages: 2104, battery: 64 },
  ]);
  const [videoChannels, setVideoChannels] = useState<VideoCh[]>([
    { id: 'VID-01', name: 'News Contribution', bitrate: 12.5, codec: 'H.264', status: 'On Air' },
    { id: 'VID-02', name: 'Sports Feed', bitrate: 18.0, codec: 'H.265', status: 'On Air' },
    { id: 'VID-03', name: 'Govt Briefing', bitrate: 8.2, codec: 'H.264', status: 'Standby' },
  ]);
  const [hubEquip, setHubEquip] = useState<HubCard[]>([
    { id: 'HUB6501', name: 'HUB6501 1IF', slots: 4, cards: 'Modulator, Demodulator, Protocol Processor', status: 'Healthy', sym: 30, modcod: '16APSK 9/10', util: 62, errors: 2 },
    { id: 'HUB6504', name: 'HUB6504 4IF', slots: 12, cards: 'Modulator x2, Demodulator x2, Protocol Processor', status: 'Healthy', sym: 45, modcod: '32APSK 9/10', util: 71, errors: 0 },
    { id: 'HUB7303', name: 'HUB7303 XIF', slots: 16, cards: 'Modulator, Demodulator, Protocol Processor, Redundancy', status: 'Healthy', sym: 60, modcod: '16APSK 9/10', util: 58, errors: 1 },
    { id: 'HUB15100', name: '15100 Universal Hub', slots: 20, cards: 'Line Cards, Protocol Processor, NMS Server', status: 'Healthy', sym: 90, modcod: 'DVB-S2X ACM', util: 66, errors: 0 },
  ]);
  const [selectedCard, setSelectedCard] = useState('HUB6501');
  const [autoFailover, setAutoFailover] = useState(true);
  const [failoverActive, setFailoverActive] = useState(false);
  const [primaryCard, setPrimaryCard] = useState('Line Card A - Modulator');
  const [telemetry, setTelemetry] = useState({ fan: 4200, temp: 38, volt: 48.2, uptimeSec: 86400, psuA: true, psuB: true });
  const [transponders, setTransponders] = useState<Transponder[]>([
    { id: 'TP-24', satellite: 'Eutelsat', tp: 'TP-24 Ku', band: 'Ku', bw: 36, used: 24, cost: 2800 },
    { id: 'TP-11', satellite: 'Intelsat', tp: 'TP-11 Ku', band: 'Ku', bw: 54, used: 31, cost: 2600 },
    { id: 'TP-07', satellite: 'SES', tp: 'TP-07 Ka', band: 'Ka', bw: 72, used: 45, cost: 1900 },
    { id: 'TP-03', satellite: 'Arabsat', tp: 'TP-03 C', band: 'C', bw: 36, used: 18, cost: 2200 },
  ]);
  const [reservations, setReservations] = useState<Reservation[]>([
    { id: 'RES-01', satellite: 'Eutelsat', bw: 12, start: '2026-01-01', end: '2026-12-31', service: 'Abuja HQ Internet', status: 'Active' },
  ]);
  const [resForm, setResForm] = useState({ satellite: 'Eutelsat', bw: '12', start: '2026-06-01', end: '2026-12-31', service: 'New Service' });
  const [linkSetupStep, setLinkSetupStep] = useState(0);
  const [linkSetupRunning, setLinkSetupRunning] = useState(false);
  const [linkInService, setLinkInService] = useState(false);
  const [customers, setCustomers] = useState<Customer[]>([
    { id: 1, name: 'Abuja HQ Ltd', vno: 'VNO-A', service: 'Enterprise Internet', plan: 'Gold 20 Mbps', quota: 500, used: 312, bill: 450000, status: 'Paid' },
    { id: 2, name: 'Lagos Telecom', vno: 'VNO-A', service: 'Cellular Backhaul 4G/5G', plan: 'Backhaul 30 Mbps', quota: 800, used: 541, bill: 720000, status: 'Paid' },
    { id: 3, name: 'Kano Govt', vno: 'VNO-B', service: 'Govt/Defence', plan: 'Secure 14 Mbps', quota: 300, used: 198, bill: 380000, status: 'Overdue' },
    { id: 4, name: 'Offshore Marine Co', vno: 'VNO-B', service: 'Maritime', plan: 'Maritime 12 Mbps', quota: 240, used: 176, bill: 310000, status: 'Paid' },
  ]);
  const [customerForm, setCustomerForm] = useState({ name: '', vno: 'VNO-A', service: 'Enterprise Internet', plan: 'Gold 20 Mbps', quota: '500', bill: '450000' });
  const [invoices, setInvoices] = useState<Invoice[]>([
    { id: 'INV-1001', customer: 'Abuja HQ Ltd', amount: 450000, vat: 33750, total: 483750, status: 'Paid' },
  ]);
  const [slaReport, setSlaReport] = useState('');
  const [subscriberForm, setSubscriberForm] = useState({ name: '', profile: 'Gold - Voice', mac: '', plan: 'Gold 20 Mbps' });
  const [fips, setFips] = useState(true);
  const [transec, setTransec] = useState(true);
  const [vpnTunnels, setVpnTunnels] = useState<VpnRow[]>([
    { tunnel: 'IPSec-01', peer: 'Abuja HQ 41.58.10.11', status: 'Up' },
    { tunnel: 'IPSec-02', peer: 'Lagos Branch 41.58.10.12', status: 'Up' },
    { tunnel: 'IPSec-03', peer: 'Kano Site 41.58.10.13', status: 'Down' },
  ]);
  const [radiusTacacs, setRadiusTacacs] = useState(true);
  const [mfa, setMfa] = useState(true);
  const [secUserForm, setSecUserForm] = useState({ username: '', fullName: '', password: '', role: 'student' as 'student' | 'faculty' });

  useEffect(() => {
    if (sessionUser) setCurrentUser(sessionUser.profile.fullName || sessionUser.username);
  }, [sessionUser]);

  async function provisionClassroomUser(form: {
    username: string;
    fullName: string;
    password: string;
    role: 'student' | 'faculty';
  }) {
    if (!authHas('users:manage')) {
      setNotice('ACL denied: users:manage — create accounts from the Faculty portal or sign in as lecturer.');
      return false;
    }
    if (!form.username.trim() || !form.password.trim() || !form.fullName.trim()) {
      setNotice('Username, full name, and password are required.');
      return false;
    }
    const result = await createUser({
      username: form.username.trim(),
      password: form.password,
      role: form.role,
      fullName: form.fullName.trim(),
      email: `${form.username.trim()}@sathub.local`,
      cohort: form.role === 'faculty' ? 'Faculty' : '2026 Cohort A',
    });
    if (!result.ok) {
      setNotice(result.error || 'Create user failed.');
      return false;
    }
    refreshUsers();
    addAudit('Provisioned classroom user', `${form.username} (${form.role})`);
    setNotice(`Created ${form.role}: ${form.username}`);
    return true;
  }
  const [compliance, setCompliance] = useState({ password: true, audit: true, backup: false, firmware: true });

  const selected = remotes.find(r => r.id === selectedId) || remotes[0];
  const filteredRemotes = remotes.filter(r => vnoFilter === 'All' || r.vno === vnoFilter);
  const active = remotes.filter(r => r.power && r.state !== 'OFF').length;
  const totalDown = remotes.reduce((a, r) => a + r.down, 0);
  const totalUp = remotes.reduce((a, r) => a + r.up, 0);
  const avgCN = remotes.filter(r => r.power).reduce((a, r) => a + r.cn, 0) / Math.max(1, remotes.filter(r => r.power).length);
  const avgLat = remotes.filter(r => r.power).reduce((a, r) => a + r.latency, 0) / Math.max(1, remotes.filter(r => r.power).length);
  const cfg = modemConfigs[selectedId] || INITIAL_MODEM[1];
  const availability = Math.round((active / 5) * 100);
  const totalSlots = Object.values(slotAlloc).reduce((a, b) => a + b, 0);

  const addLog = (msg: string, kind = 'info') => { setLog(prev => [{ t: simTime, msg, kind }, ...prev].slice(0, 80)); setAuditLog(prev => [{ t: simTime, user: currentUser, action: msg, target: 'Hub' }, ...prev].slice(0, 120)); };
  const addAudit = (action: string, target: string) => { setAuditLog(prev => [{ t: simTime, user: currentUser, action, target }, ...prev].slice(0, 120)); addLog(`${action} - ${target}`, 'info'); };

  function persist(kind: string, payload: unknown) {
    try {
      saveRecord(kind, payload);
      setSaveStatus('Saved to local classroom storage');
      setSavedCount(c => c + 1);
    } catch {
      setSaveStatus('Local save failed - change kept in this session');
    }
  }
  function reloadRecords() {
    try {
      const recs = loadRecords();
      setSavedCount(recs.length);
      recs.forEach(r => {
        const v = r; if (!v || !v.kind) return;
        const payload: any = v.payload;
        if (v.kind === 'subnet') setSubnets(p => p.some(x => x.lan === payload.lan) ? p : [...p, payload]);
        if (v.kind === 'route') setRoutes(p => p.some(x => x.dest === payload.dest) ? p : [...p, payload]);
        if (v.kind === 'dns') setDnsRecords(p => p.some(x => x.name === payload.name) ? p : [...p, payload]);
        if (v.kind === 'firewall') setFwRules(p => p.some(x => x.rule === payload.rule) ? p : [...p, payload]);
        /* user records: roster is AuthContext — ignore legacy sim user payloads */
        if (v.kind === 'carrier') setOutroutes(p => p.some(x => x.id === payload.id) ? p : [...p, payload]);
        if (v.kind === 'template') setTemplates(p => p.some(x => x.name === payload.name) ? p : [...p, payload]);
        if (v.kind === 'modem') setModemConfigs(p => ({ ...p, [payload.id]: payload.cfg }));
        if (v.kind === 'backup') setLastBackup(payload.at || 'Saved');
        if (v.kind === 'inroute') setInroutes(p => p.some(x => x.id === payload.id) ? p.map(x => x.id === payload.id ? payload : x) : [...p, payload]);
        if (v.kind === 'profile') setProfiles(p => p.some(x => x.name === payload.name) ? p : [...p, payload]);
        if (v.kind === 'terminal') setTerminals(p => p.some(x => x.mac === payload.mac) ? p : [...p, payload]);
        if (v.kind === 'vno') setVnos(p => p.some(x => x.name === payload.name) ? p : [...p, payload]);
        if (v.kind === 'network') setNetProps(payload);
        if (v.kind === 'beam') setBeams(p => p.some(x => x.id === payload.id) ? p : [...p, payload]);
        if (v.kind === 'service') setServices(p => p.some(x => x.name === payload.name) ? p : [...p, payload]);
        if (v.kind === 'customer') setCustomers(p => p.some(x => x.name === payload.name) ? p : [...p, payload]);
        if (v.kind === 'reservation') setReservations(p => p.some(x => x.id === payload.id) ? p : [...p, payload]);
        if (v.kind === 'invoice') setInvoices(p => p.some(x => x.id === payload.id) ? p : [...p, payload]);
      });
      if (recs.length) setSaveStatus(`Loaded ${recs.length} local hub records`);
      else setSaveStatus('Using local session data');
    } catch { setSaveStatus('Using local session data'); }
  }
  useEffect(() => { reloadRecords(); }, []);
  useEffect(() => { setPlatform(initialPlatform); }, [initialPlatform]);

  useEffect(() => {
    if (!dhcpOn) return;
    const id = setInterval(() => setLeases(prev => prev.map(l => ({ ...l, expiry: Math.max(0, l.expiry - 1) }))), 1000);
    return () => clearInterval(id);
  }, [dhcpOn]);

  useEffect(() => {
    if (!fwUpgrading) return;
    const id = setInterval(() => {
      setFwProgress(p => {
        const n = p + 8;
        if (n >= 100) { clearInterval(id); setFwUpgrading(false); setFwVersion('4.3.0'); addLog('Firmware upgrade complete - modem now on 4.3.0', 'ok'); return 100; }
        return n;
      });
    }, 400);
    return () => clearInterval(id);
  }, [fwUpgrading]);
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      setTelemetry(prev => ({ ...prev, fan: Math.round(4100 + Math.random() * 300), temp: Math.round((37 + Math.random() * 3) * 10) / 10, volt: Math.round((47.8 + Math.random() * 0.8) * 10) / 10, uptimeSec: prev.uptimeSec + 1 }));
      if (moving) {
        setMobiles(prev => prev.map(m => m.id === selectedMobile ? { ...m, lat: Math.round((m.lat + 0.02) * 1000) / 1000, lon: Math.round((m.lon + 0.03) * 1000) / 1000, signal: Math.max(6, Math.min(15, m.signal + (Math.random() - 0.5) * 0.4)) } : m));
      }
      setIotDevices(prev => prev.map(d => ({ ...d, messages: d.messages + Math.floor(Math.random() * 4), battery: Math.max(0, d.battery - (Math.random() < 0.1 ? 1 : 0)) })));
      setCustomers(prev => prev.map(c => ({ ...c, used: Math.min(c.quota, Math.round((c.used + Math.random() * 0.4) * 10) / 10) })));
    }, 1000);
    return () => clearInterval(id);
  }, [paused, moving, selectedMobile]);
  useEffect(() => {
    if (reacq <= 0) return;
    const id = setTimeout(() => {
      const next = reacq - 1;
      setReacq(next);
      if (next === 0) {
        setMobiles(prev => prev.map(m => m.id === selectedMobile ? { ...m, status: 'Locked', signal: 12.2 } : m));
        addLog(`Fast re-acquisition complete - mobile ${selectedMobile} locked`, 'ok');
        setHandoverLog(prev => [`Re-acquired and locked at T+ ${clock(simTime)}`, ...prev].slice(0, 30));
      }
    }, 1000);
    return () => clearTimeout(id);
  }, [reacq, selectedMobile]);
  useEffect(() => {
    if (!linkSetupRunning) return;
    const steps = ['Allocate transponder', 'Configure carrier', 'Provision remote', 'Test link', 'In Service'];
    if (linkSetupStep >= steps.length) { setLinkSetupRunning(false); setLinkInService(true); addLog('Automated link setup complete - link in service', 'ok'); return; }
    const id = setTimeout(() => { addLog(`Link setup: ${steps[linkSetupStep]} done`, 'ok'); setLinkSetupStep(s => s + 1); }, 900);
    return () => clearTimeout(id);
  }, [linkSetupRunning, linkSetupStep]);

  // Final commission verification (step 7 only)
  useEffect(() => {
    if (!commissionRunning) return;
    const steps = ['1dB compression', 'Logon test', 'Carrier ID check'];
    if (commissionStep >= steps.length) {
      setCommissionRunning(false);
      setCommissionDone(true);
      setChecklist((p) => ({ ...p, compression: true, logon: true }));
      setTerminals((prev) =>
        prev.map((t) => (t.id === boundTerminalId ? { ...t, status: 'Provisioned' as const } : t)),
      );
      addLog(`Commissioning complete for ${selected.name} - site in service on ${selectedSatId ?? 'satellite'}`, 'ok');
      return;
    }
    const id = setTimeout(() => {
      addLog(`iSite: ${steps[commissionStep]} passed for ${selected.name}`, 'ok');
      setCommissionStep((s) => s + 1);
    }, 900);
    return () => clearTimeout(id);
  }, [commissionRunning, commissionStep]);

  // Simulation tick
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      const dt = 0.5 * speed;
      const newTime = simTime + dt;
      const events: { t: number; msg: string; kind: string }[] = [];
      const next = remotes.map((r) => {
        let nr: Remote = { ...r };
        if (!r.power) {
          if (r.state !== 'OFF') events.push({ t: newTime, msg: `${r.name} powered off - modem OFF`, kind: 'warn' });
          return { ...nr, state: 'OFF' as RState, progress: 0, traffic: false, down: 0, up: 0, cn: 0, latency: 0, loss: 0, packets: r.packets };
        }
        if (r.state in DUR) {
          const dur = DUR[r.state];
          const p = r.progress + (dt / dur) * 100;
          if (p >= 100) {
            const ns = NEXT[r.state];
            events.push({ t: newTime, msg: `${r.name}: ${r.state} -> ${ns}`, kind: 'ok' });
            nr = { ...nr, state: ns, progress: 0 };
          } else nr = { ...nr, progress: p };
        }
        const rainEff = rain * (0.82 + r.id * 0.04);
        let cn = r.baseCN - rainEff - (interference ? 3.6 : 0) - (congestion ? 0.8 : 0) + (hubTx - 62) / 22 + (r.dish - 1.8) * 1.1 + (leo ? 5.5 : 0);
        cn = Math.max(1.8, Math.min(17.5, cn + (Math.random() - 0.5) * 0.35));
        if (cn < 4.6 && ['LOCKED', 'LOGON', 'IN NETWORK', 'TRAFFIC'].includes(nr.state)) {
          events.push({ t: newTime, msg: `${r.name} link lost - C/N ${fmt(cn, 1)} dB below threshold, re-acquiring`, kind: 'bad' });
          nr = { ...nr, state: 'ACQUIRING', progress: 0, traffic: false };
        }
        const mc = modcodFor(cn);
        const flexLabel = flexAcm && platform === 'Dialog' ? `FlexACM ${mc}` : mc;
        if (mc !== r.modcod && nr.state !== 'OFF' && ['LOCKED', 'LOGON', 'IN NETWORK', 'TRAFFIC'].includes(nr.state)) {
          events.push({ t: newTime, msg: `${r.name} ${platform === 'Dialog' ? 'FlexACM' : 'ACM'}: ${r.modcod} -> ${flexLabel} at C/N ${fmt(cn, 1)} dB`, kind: 'info' });
        }
        if (nr.state === 'IN NETWORK' && r.traffic) { nr = { ...nr, state: 'TRAFFIC' }; events.push({ t: newTime, msg: `${r.name} traffic started`, kind: 'ok' }); }
        if (nr.state === 'TRAFFIC' && !r.traffic) nr = { ...nr, state: 'IN NETWORK' };
        const inNet = ['IN NETWORK', 'TRAFFIC'].includes(nr.state);
        const baseDown = mc === '32APSK' ? 20 : mc === '16APSK' ? 16 : mc === '8PSK' ? 11 : 6;
        let down = 0, up = 0;
        if (nr.state === 'TRAFFIC') { down = baseDown * (0.72 + (r.id % 3) * 0.12) * (congestion ? 0.62 : 1) * (0.96 + Math.random() * 0.08); up = Math.min(5, down * 0.25) * (congestion ? 0.7 : 1); }
        else if (inNet) { down = 0.3; up = 0.1; }
        const qp = qos.find(q => q.id === r.id);
        if (qp && qp.shaping) { down = Math.min(down, qp.mir); up = Math.min(up, qp.upCap); }
        if (pepOn && nr.state === 'TRAFFIC') { down = Math.min(qp ? qp.mir : down, down * 1.12); }
        const loss = Math.max(0, (6.2 - cn) * 1.1 + (congestion ? 1.8 : 0) + (interference ? 2.4 : 0) + (Math.random() * 0.3));
        const baseLat = leo ? 42 : 542;
        const latency = nr.state === 'OFF' ? 0 : baseLat + (congestion ? 118 : 0) + (rain > 8 ? 38 : 0) + Math.random() * 14 + (r.id * 3);
        return {
          ...nr, cn, ebno: Math.max(1, cn - 1.4), modcod: ['SEARCHING', 'ACQUIRING'].includes(nr.state) ? 'QPSK' : mc,
          acm: true, rx: -92 + cn * 1.05, tx: 29 + (rain * 0.25) + (r.id * 0.3),
          latency: Math.round(latency), down: Math.round(down * 10) / 10, up: Math.round(up * 10) / 10,
          loss: Math.round(Math.min(18, loss) * 10) / 10, data: r.data + (down + up) * dt / 8, packets: r.packets + Math.round(down * dt * 12),
        };
      });
      if (events.length) setLog(prev => [...events, ...prev].slice(0, 80));
      setRemotes(next);
      setSimTime(newTime);
      const hd = next.reduce((a, r) => a + r.down, 0);
      setHubHistory(prev => [...prev, Math.round(hd * 10) / 10].slice(-60));
      const sel = next.find(r => r.id === selectedId);
      if (sel) { setLatHistory(prev => [...prev, sel.latency].slice(-60)); setCnHistory(prev => [...prev, Math.round(sel.cn * 10) / 10].slice(-60)); }
    }, 500);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, speed, simTime, remotes, rain, interference, congestion, hubTx, leo, selectedId, qos, pepOn, flexAcm, platform]);

  useEffect(() => {
    const c = spectrumRef.current; if (!c) return;
    const ctx = c.getContext('2d'); if (!ctx) return;
    const surface = cssVar('--surface', '#faf7ff');
    const grid = cssVar('--chart-grid', '#e0d4f0');
    const muted = cssVar('--muted', '#6b5a82');
    const muted2 = cssVar('--muted2', '#5c4d73');
    const text = cssVar('--text', '#1a0b2e');
    const accent = cssVar('--accent', '#6001d2');
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.fillStyle = surface; ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = grid;
    for (let i = 0; i <= 10; i++) { const x = 20 + i * 52; ctx.beginPath(); ctx.moveTo(x, 10); ctx.lineTo(x, 130); ctx.stroke(); ctx.fillStyle = muted2; ctx.font = '9px monospace'; ctx.fillText(`${19500 + i * 50}`, x - 12, 148); }
    outroutes.forEach((car, i) => {
      const x = 20 + ((car.freq - 19500) / 500) * 520;
      const w = Math.max(24, car.bw * 1.4);
      const colors = [accent, cssVar('--yellow', '#d97706'), '#7c3aed'];
      ctx.fillStyle = colors[i % 3] + '55'; ctx.fillRect(x, 18 + i * 28, w, 26);
      ctx.strokeStyle = colors[i % 3]; ctx.strokeRect(x, 18 + i * 28, w, 26);
      ctx.fillStyle = text; ctx.font = '10px monospace'; ctx.fillText(`${car.id} ${car.mod} ${car.sym} Msps`, x + 4, 34 + i * 28);
    });
    ctx.fillStyle = muted; ctx.font = '10px monospace'; ctx.fillText('Frequency MHz - carriers across the transponder', 20, 165);
  }, [outroutes, tab, theme]);

  const alarms = useMemo(() => {
    const list: { sev: string; title: string; detail: string; time: string }[] = [];
    if (rain >= 10) list.push({ sev: 'CRITICAL', title: 'Heavy rain fade', detail: `Rain fade ${fmt(rain, 1)} dB - ${platform === 'Dialog' ? 'FlexACM' : 'ACM'} stepping down`, time: timeLabel(simTime) });
    else if (rain >= 5) list.push({ sev: 'MAJOR', title: 'Rain fade rising', detail: `Rain fade ${fmt(rain, 1)} dB on forward link`, time: timeLabel(simTime) });
    if (interference) list.push({ sev: 'MAJOR', title: 'Adjacent satellite interference', detail: 'C/N degraded about 3.6 dB across remotes', time: timeLabel(simTime) });
    if (congestion) list.push({ sev: 'MINOR', title: 'Return link congestion', detail: 'TDMA queue growing - latency up', time: timeLabel(simTime) });
    remotes.forEach(r => {
      if (!r.power) list.push({ sev: 'CRITICAL', title: `${r.name} offline`, detail: 'Modem powered off - no carrier', time: timeLabel(simTime) });
      else if (r.cn < 5 && r.cn > 0) list.push({ sev: 'CRITICAL', title: `${r.name} link marginal`, detail: `C/N ${fmt(r.cn, 1)} dB - re-acquisition risk`, time: timeLabel(simTime) });
      else if (r.cn < 8 && r.cn > 0) list.push({ sev: 'MINOR', title: `${r.name} low margin`, detail: `C/N ${fmt(r.cn, 1)} dB - ACM at ${r.modcod}`, time: timeLabel(simTime) });
    });
    if (!list.length) list.push({ sev: 'OK', title: 'All links nominal', detail: `Average C/N ${fmt(avgCN, 1)} dB - no active alarms`, time: timeLabel(simTime) });
    return list.filter(a => !clearedAlarms.has(a.title));
  }, [rain, interference, congestion, remotes, avgCN, clearedAlarms, simTime, platform]);

  const applyScenario = (s: Scenario) => {
    setScenario(s); setNotice('');
    if (s === 'Clear Sky') { setRain(0.8); setInterference(false); setCongestion(false); setLeo(false); setRemotes(prev => prev.map(r => ({ ...r, power: true, state: r.state === 'OFF' ? 'SEARCHING' as RState : r.state, progress: r.state === 'OFF' ? 0 : r.progress }))); }
    if (s === 'Rain Fade') { setRain(12.5); setInterference(false); setCongestion(false); setLeo(false); setNotice('Rain fade injected - watch ACM / FlexACM step down and links re-acquire.'); }
    if (s === 'Congestion') { setRain(1.0); setCongestion(true); setInterference(false); setLeo(false); setRemotes(prev => prev.map(r => ({ ...r, traffic: true }))); setNotice('Congestion on - TDMA queues build, latency rises, throughput per remote falls.'); }
    if (s === 'Remote Fault') { setRain(1.0); setCongestion(false); setInterference(false); setLeo(false); setRemotes(prev => prev.map(r => r.id === 3 ? { ...r, power: false, traffic: false } : r)); setNotice('Kano Site powered off by fault scenario. Use Power On in its detail panel to recover.'); }
    if (s === 'LEO demo') { setRain(0.6); setCongestion(false); setInterference(false); setLeo(true); setNotice('LEO demo - altitude 550 km, round-trip delay near 42 ms.'); }
  };

  const switchPlatform = (p: Platform) => {
    setPlatform(p);
    const models = MODEMS[p];
    const view = PLATFORM_VIEW[p];
    setTerminals((prev) => prev.map((t, i) => ({ ...t, model: models[i % models.length] })));
    setModemConfigs((prev) => {
      const n: Record<number, ModemCfg> = {};
      Object.keys(prev).forEach((k) => {
        const id = Number(k);
        n[id] = { ...prev[id], model: models[(id - 1) % models.length] };
      });
      return n;
    });
    setTerminalForm((f) => ({ ...f, model: models[0] }));
    setTab(view.tabOrder[0]);
    addLog(`Switched to ${view.short} (${view.suite}) — ${view.returnTech}`, 'info');
    setNotice(
      `${view.suite} view active — ${view.tagline}. Return: ${view.returnTech}. Modems: ${models.join(', ')}.`,
    );
  };

  const resetAll = () => {
    setRemotes(INITIAL); setSelectedId(1); setSimTime(0); setRain(1.2); setInterference(false); setCongestion(false); setLeo(false); setHubTx(62); setScenario('Clear Sky'); setHubHistory([42, 44, 46]); setLatHistory([542, 548]); setCnHistory([13.2, 13.4]); setLog([{ t: 0, msg: 'Simulation reset - hub carrier restarted, remotes re-acquiring', kind: 'info' }]); setNotice('Simulation reset to clear-sky start.'); setPaused(false);
  };

  const togglePower = (id: number) => {
    setRemotes(prev => prev.map(r => r.id === id ? { ...r, power: !r.power, traffic: !r.power ? r.traffic : false, state: !r.power ? 'SEARCHING' as RState : 'OFF' as RState, progress: 0 } : r));
    addLog(`${selected.name} power ${selected.power ? 'off' : 'on'} by operator`, 'warn');
  };
  const reboot = (id: number) => {
    setRemotes(prev => prev.map(r => r.id === id ? { ...r, power: true, traffic: false, state: 'SEARCHING' as RState, progress: 0, down: 0, up: 0 } : r));
    addLog(`${selected.name} reboot requested - restarting acquisition`, 'warn');
  };
  const toggleTraffic = (id: number) => {
    setRemotes(prev => prev.map(r => r.id === id ? { ...r, traffic: !r.traffic } : r));
  };

  const pathLoss = leo ? 168.4 : 210.6;
  const dishGain = 20 + dishSize * 8;
  const eirp = 58 + (hubTx - 62) * 0.12 + (dishSize - 1.8) * 3;
  const gt = 16 + (dishSize - 1.2) * 5;
  const budgetCN = eirp - pathLoss + gt + 153.9 - rain - 10.5;
  const margin = budgetCN - 5.5;
  const maxSlot = Math.max(1, ...remotes.map(r => r.up));
  const sevColor = (s: string) => s === 'CRITICAL' ? '#f87171' : s === 'MAJOR' ? '#fb923c' : s === 'MINOR' ? '#facc15' : '#22c55e';
  const poolUsed = ipAlloc.filter(i => i.status === 'Allocated').length;
  const poolPct = Math.round((poolUsed / 5) * 100);
  const satTarget = useMemo(
    () => SAT_TARGETS.find((s) => s.id === selectedSatId) ?? null,
    [selectedSatId],
  );
  const lockScore = useMemo(
    () => (satTarget ? pointingScore(az, el, satTarget.targetAz, satTarget.targetEl) : 0),
    [az, el, satTarget],
  );
  const peakQuality = useMemo(
    () => (satTarget ? peakScore(az, el, satTarget.targetAz, satTarget.targetEl) : 0),
    [az, el, satTarget],
  );
  const isolation = useMemo(
    () => (satTarget ? crossPolIsolation(pol, satTarget.targetPol) : 0),
    [pol, satTarget],
  );
  const peakOk = peakQuality >= PEAK_SCORE_MIN;
  const poleOk = isolation >= POLE_ISOLATION_MIN;
  const hubReady =
    hubTx >= HUB_TX_MIN && hubTx <= HUB_TX_MAX && selected.power && rfEnabled;
  const unlockedThrough = (() => {
    if (commissionDone) return 6;
    if (peakPoleConfirmed) return 6;
    if (hubConfirmed) return 5;
    if (satLocked) return 4;
    if (rfChainApplied) return 3;
    if (modelApplied) return 2;
    if (terminalBound) return 1;
    return 0;
  })();
  const progressPct = Math.round(
    ((terminalBound ? 1 : 0) +
      (modelApplied ? 1 : 0) +
      (rfChainApplied ? 1 : 0) +
      (satLocked ? 1 : 0) +
      (hubConfirmed ? 1 : 0) +
      (peakPoleConfirmed ? 1 : 0) +
      (commissionDone ? 1 : 0)) /
      7 *
      100,
  );
  const jitter = 2 + (trafficApps.voip ? 1 : 0) + (trafficApps.video ? 4 : 0) + (trafficApps.vpn ? 2 : 0) + (congestion ? 12 : 0);
  const appLoss = Math.max(0.2, selected.loss + (trafficApps.video ? 0.6 : 0) + (trafficApps.file ? 0.2 : 0));
  const topTalkers = [...remotes].sort((a, b) => b.down - a.down).slice(0, 3);
  const sortedRemotes = [...filteredRemotes].filter(r => r.name.toLowerCase().includes(search.toLowerCase()) || r.site.toLowerCase().includes(search.toLowerCase())).sort((a, b) => {
    const va = sortKey === 'name' ? a.name : sortKey === 'cn' ? a.cn : sortKey === 'latency' ? a.latency : sortKey === 'down' ? a.down : a.loss;
    const vb = sortKey === 'name' ? b.name : sortKey === 'cn' ? b.cn : sortKey === 'latency' ? b.latency : sortKey === 'down' ? b.down : b.loss;
    if (typeof va === 'string') return sortDir * va.localeCompare(vb as string);
    return sortDir * ((va as number) - (vb as number));
  });

  function runPing() {
    const src = remotes.find(r => r.id === pingSrc);
    const rtt = src ? src.latency + Math.round(Math.random() * 12) : 540;
    setPingResult(`PING ${pingDest} from ${src?.name}: 4 packets sent, 4 received, 0% loss. RTT min ${rtt - 8} ms, avg ${rtt} ms, max ${rtt + 14} ms.`);
    addLog(`Ping from ${src?.name} to ${pingDest} - avg ${rtt} ms, 0% loss`, 'info');
  }
  function runTrace() {
    const src = remotes.find(r => r.id === pingSrc);
    setTraceResult([`1  Hub Gateway 10.100.0.1 - 2 ms`, `2  Satellite ${leo ? 'LEO SAT-1' : 'GEO SAT-1'} - ${leo ? 21 : 270} ms`, `3  ${src?.name} WAN ${src ? ipAlloc.find(i => i.id === src.id)?.wan : ''} - ${src?.latency} ms`, `4  ${src?.name} LAN ${src ? ipAlloc.find(i => i.id === src.id)?.gateway : ''} - ${(src?.latency || 540) + 3} ms`, `5  Destination ${pingDest} - ${(src?.latency || 540) + 6} ms`]);
    addLog(`Traceroute from ${src?.name} to ${pingDest} - 5 hops`, 'info');
  }
  function applyModemConfig() {
    setConfigToast(`Config saved for ${selected.name} - ${cfg.model} ${cfg.sw}`);
    addLog(`Modem config applied for ${selected.name} - ${cfg.model}, Tx ${cfg.txFreq} GHz, Rx ${cfg.rxFreq} GHz`, 'ok');
    persist('modem', { id: selectedId, cfg });
    setTimeout(() => setConfigToast(''), 4000);
  }
  function saveTemplate() {
    if (!templateName.trim()) { setConfigToast('Enter a template name first.'); return; }
    const t = { name: templateName, model: cfg.model, detail: `${cfg.dish}m dish, ${cfg.pol} pol, ${cfg.buc} BUC` };
    setTemplates(p => [...p, t]); persist('template', t); setTemplateName(''); setConfigToast(`Template saved: ${t.name}`); addLog(`Config template saved: ${t.name}`, 'info');
  }
  function loadTemplate() {
    const t = templates.find(x => x.name === selectedTemplate); if (!t) return;
    setModemConfigs(p => ({ ...p, [selectedId]: { ...cfg, model: t.model } }));
    setConfigToast(`Template loaded: ${t.name}`); addLog(`Template loaded for ${selected.name}: ${t.name}`, 'info');
  }
  function exportConfig() {
    const data = { exportedAt: new Date().toISOString(), platform, remotes, ipAlloc, qos, modemConfigs, routes, dnsRecords, fwRules, users: nmsUsers, inroutes, profiles, terminals, vnos, netProps };
    downloadFile('sathub-config.json', JSON.stringify(data, null, 2));
    addLog('Hub config exported as JSON', 'info');
  }
  function exportLog() {
    const text = log.map(l => `${timeLabel(l.t)} [${l.kind}] ${l.msg}`).join('\n');
    downloadFile('sathub-log.txt', text);
    addLog('Event log exported', 'info');
  }
  function doBackup() {
    const at = new Date().toLocaleString(); setLastBackup(at);
    persist('backup', { at, remotes: remotes.length });
    addLog(`Backup completed at ${at}`, 'ok'); setNotice(`Backup completed at ${at}.`);
  }
  function doImport() {
    try {
      const parsed = JSON.parse(importText);
      if (parsed.modemConfigs) setModemConfigs(parsed.modemConfigs);
      if (parsed.ipAlloc) setIpAlloc(parsed.ipAlloc);
      setImportMsg('Import applied - modem and IP data updated.');
      addLog('Config imported from pasted JSON', 'ok');
    } catch { setImportMsg('Import failed - paste valid JSON from Export Config.'); }
  }
  function saveNetworkProps() {
    setNetSaved('Network properties saved to shared hub records.');
    persist('network', netProps);
    addLog(`Network properties saved: ${netProps.name} - ${netProps.hub} - ${netProps.satellite} ${netProps.transponder}`, 'ok');
  }
  function saveIG() {
    if (!igForm.name || !igForm.id) { setNotice('Enter Inroute Group ID and name.'); return; }
    const row: InrouteGroup = { id: igForm.id, name: igForm.name, tech: igForm.tech, sym: Number(igForm.sym) || 5, fec: igForm.fec, modcod: igForm.modcod, slots: Number(igForm.slots) || 32, remotes: igForm.remotes || 'Unassigned', util: Number(igForm.util) || 40 };
    if (editingIG) { setInroutes(p => p.map(x => x.id === editingIG ? row : x)); addLog(`Inroute Group updated: ${row.id} - ${row.name}`, 'ok'); }
    else { setInroutes(p => [...p, row]); addLog(`Inroute Group added: ${row.id} - ${row.name}`, 'ok'); }
    persist('inroute', row);
    setEditingIG(null); setIgForm({ id: '', name: '', tech: 'MF-TDMA', sym: '5', fec: '3/4', modcod: '8PSK 3/4', slots: '32', remotes: '', util: '40' });
  }
  function addProfile() {
    if (!profileForm.name.trim()) { setNotice('Enter a profile name.'); return; }
    const p: Profile = { id: Date.now(), name: profileForm.name, cir: Number(profileForm.cir) || 5, mir: Number(profileForm.mir) || 14, priority: profileForm.priority, qosClass: profileForm.qosClass, group: profileForm.group };
    setProfiles(prev => [...prev, p]); persist('profile', p); addLog(`QoS profile added: ${p.name} - ${p.qosClass} CIR ${p.cir} MIR ${p.mir}`, 'ok'); setProfileForm({ name: '', cir: '5', mir: '14', priority: 'Medium', qosClass: 'AF1', group: 'IG-1' });
  }
  function addTerminal() {
    if (!terminalForm.mac || !terminalForm.serial) { setNotice('Enter MAC address and serial for the terminal.'); return; }
    const kit = vsatKitById(terminalForm.vsatKitId) ?? VSAT_KITS[1];
    const t: Terminal = {
      id: Date.now(),
      mac: terminalForm.mac,
      serial: terminalForm.serial,
      model: terminalForm.model,
      profile: terminalForm.profile,
      ip: terminalForm.ip,
      vno: terminalForm.vno,
      status: 'Pending',
      dish: kit.dish,
      band: kit.band,
      vsatKitId: kit.id,
    };
    setTerminals(prev => [...prev, t]); persist('terminal', t);
    addLog(`Virtual VSAT provisioned (pending): ${t.serial} ${kit.name} ${t.model} - ${t.mac}`, 'ok');
    setTerminalForm({
      mac: '',
      serial: '',
      model: MODEMS[platform][0],
      profile: 'Gold - Voice',
      ip: '10.100.6.2',
      vno: 'VNO-A',
      dish: '1.8',
      band: 'Ku',
      vsatKitId: 'vsat-18-ku',
    });
  }
  function addVno() {
    if (!vnoForm.name.trim()) { setNotice('Enter a VNO name.'); return; }
    const v: Vno = { name: vnoForm.name, networks: 1, remotes: 0, pool: Number(vnoForm.pool) || 30, admin: vnoForm.admin || 'NOC Team' };
    setVnos(prev => [...prev, v]); persist('vno', v); addLog(`VNO added: ${v.name} - pool ${v.pool} Mbps`, 'ok'); setVnoForm({ name: '', pool: '30', admin: '' });
  }
  function runCrossPol() {
    if (!satTarget || !poleOk) {
      setCrossPolResult(`Cross-pol isolation ${fmt(isolation, 1)} dB - FAIL (need ≥ ${POLE_ISOLATION_MIN} dB). Adjust pol skew.`);
      addLog(`Cross-pol test failed for ${selected.name} - ${fmt(isolation, 1)} dB`, 'warn');
      return;
    }
    setCrossPolResult(`Cross-pol isolation ${fmt(isolation, 1)} dB at Az ${fmt(az, 1)} El ${fmt(el, 1)} Pol ${fmt(pol, 1)} - PASS.`);
    addLog(`Cross-pol test passed for ${selected.name} - ${fmt(isolation, 1)} dB`, 'ok');
    setChecklist((p) => ({ ...p, crosspol: true }));
  }
  function runCompression() {
    setCompressionResult(`1dB compression point at 34.2 dBm output - PASS. BUC ${cfg.buc} operating below compression.`);
    addLog(`1dB compression test passed for ${selected.name}`, 'ok');
    setChecklist((p) => ({ ...p, compression: true }));
  }
  function runLogonTest() {
    setLogonResult(`Logon test: ${selected.name} reached LOGON then IN NETWORK in 3.1 s - PASS.`);
    addLog(`Logon test passed for ${selected.name}`, 'ok');
    setChecklist((p) => ({ ...p, logon: true }));
  }
  function resetCommissionWorkflow(partial = false) {
    setCommissionRunning(false);
    setCommissionStep(0);
    setCommissionDone(false);
    if (!partial) {
      setCommissionPhase('terminal');
      setBoundTerminalId(null);
      setTerminalBound(false);
      setSelectedVsatKitId(null);
      setModelApplied(false);
      setRfChainApplied(false);
      setSelectedSatId(null);
      setSatLocked(false);
      setRfEnabled(false);
      setHubConfirmed(false);
      setPeakPoleConfirmed(false);
      setChecklist({ pointing: false, crosspol: false, compression: false, logon: false });
      setCompressionResult('');
      setLogonResult('');
      setCrossPolResult('');
    }
  }
  function startCommission() {
    if (!peakPoleConfirmed || !carrierId.trim()) {
      setNotice('Complete peak & pole and enter Carrier ID before commissioning.');
      return;
    }
    setCommissionStep(0);
    setCommissionDone(false);
    setCommissionRunning(true);
    addLog(`Commissioning started for ${selected.name} via iSite`, 'info');
  }
  function applyVsatKit(kitId: string) {
    const kit = vsatKitById(kitId);
    if (!kit) return;
    setSelectedVsatKitId(kit.id);
    setModemConfigs((p) => ({
      ...p,
      [selectedId]: {
        ...cfg,
        dish: kit.dish,
        band: kit.band,
        buc: kit.buc,
        lnb: kit.lnb,
        txFreq: kit.txFreq,
        rxFreq: kit.rxFreq,
        pol: kit.pol,
        vsatKitId: kit.id,
      },
    }));
    setRemotes((prev) => prev.map((r) => (r.id === selectedId ? { ...r, dish: Number(kit.dish) } : r)));
    setDishSize(Number(kit.dish));
  }

  function confirmTerminal() {
    if (boundTerminalId == null) return;
    const t = terminals.find((x) => x.id === boundTerminalId);
    if (!t) return;
    const kit = vsatKitById(selectedVsatKitId ?? t.vsatKitId) ?? vsatKitById(t.vsatKitId);
    setTerminalBound(true);
    const nextCfg: ModemCfg = {
      ...cfg,
      serial: t.serial,
      model: MODEMS[platform].includes(t.model) ? t.model : cfg.model,
      ...(kit
        ? {
            dish: kit.dish,
            band: kit.band,
            buc: kit.buc,
            lnb: kit.lnb,
            txFreq: kit.txFreq,
            rxFreq: kit.rxFreq,
            pol: kit.pol,
            vsatKitId: kit.id,
          }
        : {
            dish: t.dish || cfg.dish,
            band: t.band || cfg.band,
            vsatKitId: t.vsatKitId,
          }),
    };
    setModemConfigs((p) => ({ ...p, [selectedId]: nextCfg }));
    setRemotes((prev) =>
      prev.map((r) => (r.id === selectedId ? { ...r, dish: Number(nextCfg.dish) } : r)),
    );
    setDishSize(Number(nextCfg.dish));
    if (kit) setSelectedVsatKitId(kit.id);
    setTerminals((prev) =>
      prev.map((x) =>
        x.id === t.id
          ? {
              ...x,
              dish: nextCfg.dish,
              band: nextCfg.band,
              vsatKitId: nextCfg.vsatKitId || x.vsatKitId,
            }
          : x,
      ),
    );
    addLog(
      `Virtual VSAT bound: ${t.serial} → ${selected.name} (${nextCfg.dish}m ${nextCfg.band})`,
      'ok',
    );
    setCommissionPhase('model');
  }
  function applyModel() {
    setModelApplied(true);
    addLog(`Modem model applied for ${selected.name}: ${cfg.model}`, 'ok');
    persist('modem', { id: selectedId, cfg: { ...cfg } });
    setCommissionPhase('rfchain');
  }
  function applyRfChain() {
    const band = (cfg.band === 'C' ? 'C' : 'Ku') as RfBand;
    const bucOk =
      (BUC_OPTIONS_BY_BAND[band] as readonly string[]).includes(cfg.buc) ||
      (BUC_OPTIONS as readonly string[]).includes(cfg.buc);
    const lnbOk =
      LNB_OPTIONS_BY_BAND[band].some((l) => l.value === cfg.lnb) ||
      LNB_OPTIONS.some((l) => l.value === cfg.lnb);
    if (!bucOk) {
      setNotice(`Select a valid ${band}-band BUC from the catalog.`);
      return;
    }
    if (!lnbOk) {
      setNotice(`Select a valid ${band}-band LNB LO from the catalog.`);
      return;
    }
    setRfChainApplied(true);
    setRemotes((prev) => prev.map((r) => (r.id === selectedId ? { ...r, dish: Number(cfg.dish) } : r)));
    setDishSize(Number(cfg.dish));
    addLog(
      `RF chain applied for ${selected.name}: ${cfg.dish}m ${band}, BUC ${cfg.buc}, LNB LO ${cfg.lnb} GHz, pol ${cfg.pol}`,
      'ok',
    );
    persist('modem', { id: selectedId, cfg: { ...cfg } });
    setCommissionPhase('satellite');
  }
  function lockSatellite() {
    const fieldScore = fieldLockScore(lockScore, rain, satTarget?.targetEl, 0);
    if (!satTarget || fieldScore < LOCK_SCORE_MIN || !selected.power) {
      setNotice(
        `Point closer / clear fade (field score ≥ ${LOCK_SCORE_MIN}; now ${fmt(fieldScore, 0)}) and power the modem before lock.`,
      );
      return;
    }
    setSatLocked(true);
    setChecklist((p) => ({ ...p, pointing: true }));
    addLog(`Locked ${selected.name} to ${satTarget.name} — field score ${fmt(fieldScore, 0)}`, 'ok');
    setCommissionPhase('hub');
  }
  function confirmHub() {
    if (!hubReady) {
      setNotice(`Set Hub Tx to ${HUB_TX_MIN}–${HUB_TX_MAX}%, power modem, and enable RF.`);
      return;
    }
    setHubConfirmed(true);
    addLog(`Hub RF confirmed for ${selected.name}: Tx ${hubTx}%, RF enabled`, 'ok');
    setCommissionPhase('peakpole');
  }
  function confirmPeakPole() {
    if (!peakOk || !poleOk) {
      setNotice(`Peak ≥ ${PEAK_SCORE_MIN}% and isolation ≥ ${POLE_ISOLATION_MIN} dB required.`);
      return;
    }
    setPeakPoleConfirmed(true);
    setChecklist((p) => ({ ...p, pointing: true, crosspol: true }));
    runCrossPol();
    addLog(`Peak & pole confirmed for ${selected.name}: peak ${fmt(peakQuality, 0)}%, isolation ${fmt(isolation, 1)} dB`, 'ok');
    setCommissionPhase('commission');
  }

  const mobileSel = mobiles.find(m => m.id === selectedMobile) || mobiles[0];
  const nextBeam = beams.find(b => b.id !== mobileSel.beam) || beams[0];
  const slaActual = Math.round((active / 5) * 1000) / 10;
  const slaDowntime = Math.round((100 - slaActual) * 4.32);
  const selCard = hubEquip.find(h => h.id === selectedCard) || hubEquip[0];
  const totalTpBw = transponders.reduce((a, t) => a + t.bw, 0);
  const totalTpUsed = transponders.reduce((a, t) => a + t.used, 0);
  const forecast = [22, 28, 31, 36, 42, 48, 52, 58];
  function addBeam() {
    if (!beamForm.id.trim() || !beamForm.coverage.trim()) { setNotice('Enter Beam ID and coverage for the new beam.'); return; }
    const b: Beam = { id: beamForm.id, satellite: beamForm.satellite, band: beamForm.band, type: beamForm.type, freq: Number(beamForm.freq) || 11800, coverage: beamForm.coverage, load: Number(beamForm.load) || 40, status: 'Active' };
    setBeams(p => [...p, b]); persist('beam', b); addAudit('Added beam', b.id); setBeamForm({ id: '', satellite: 'Eutelsat', band: 'Ku', type: 'Spot', freq: '11800', coverage: '', load: '40' });
  }
  function startMovement() { setMoving(m => !m); addAudit(moving ? 'Stopped movement' : 'Started movement', mobileSel.name); }
  function switchBeam() {
    const from = mobileSel.beam; const to = nextBeam.id;
    setMobiles(prev => prev.map(m => m.id === selectedMobile ? { ...m, beam: to, status: 'Re-acquiring' } : m));
    setReacq(8); setHandoverLog(prev => [`Handover ${from} -> ${to} for ${mobileSel.name} at T+ ${clock(simTime)}`, ...prev].slice(0, 30));
    addAudit('Beam handover', `${mobileSel.name} ${from} -> ${to}`);
  }
  function toggleBlockage() {
    const on = !blockage; setBlockage(on);
    if (on) { setMobiles(prev => prev.map(m => m.id === selectedMobile ? { ...m, status: 'Lost' } : m)); addAudit('Blockage on - signal lost', mobileSel.name); setHandoverLog(prev => [`Blockage: tunnel / bridge - signal lost for ${mobileSel.name}`, ...prev].slice(0, 30)); }
    else { setMobiles(prev => prev.map(m => m.id === selectedMobile ? { ...m, status: 'Re-acquiring' } : m)); setReacq(8); addAudit('Blockage cleared - re-acquiring', mobileSel.name); }
  }
  function simulateFailover() {
    if (failoverActive) { setNotice('Failover is already active - use Recovery to restore the primary card.'); return; }
    setFailoverActive(true); setPrimaryCard('Line Card B - Modulator (Secondary)');
    addAudit('Simulated line card failure - failover to secondary', 'HUB6504');
    setNotice('Failure simulated - secondary line card took over. Primary is in recovery.');
  }
  function recoverFailover() { setFailoverActive(false); setPrimaryCard('Line Card A - Modulator'); addAudit('Recovered primary line card', 'HUB6504'); setNotice('Primary line card recovered.'); }
  function startLinkSetup() { if (linkSetupRunning) return; setLinkSetupStep(0); setLinkInService(false); setLinkSetupRunning(true); addAudit('Started automated link setup', 'SATLink Manager'); }
  function teardownLink() { setLinkSetupRunning(false); setLinkSetupStep(0); setLinkInService(false); addAudit('Link teardown complete', 'SATLink Manager'); setNotice('Link torn down - transponder released.'); }
  function addReservation() {
    const r: Reservation = { id: `RES-${String(reservations.length + 1).padStart(2, '0')}`, satellite: resForm.satellite, bw: Number(resForm.bw) || 12, start: resForm.start, end: resForm.end, service: resForm.service, status: 'Active' };
    setReservations(p => [...p, r]); persist('reservation', r); addAudit('Reserved space segment', `${r.satellite} ${r.bw} MHz`);
  }
  function addService() {
    if (!serviceForm.name.trim()) { setNotice('Enter a service name.'); return; }
    const s: ServiceRow = { id: Date.now(), name: serviceForm.name, type: serviceForm.type, remote: serviceForm.remote, cir: Number(serviceForm.cir) || 5, mir: Number(serviceForm.mir) || 14, status: 'Running' };
    setServices(p => [...p, s]); persist('service', s); addAudit('Added service', s.name); setServiceForm({ name: '', type: 'Enterprise Internet', remote: 'Abuja HQ', cir: '5', mir: '14' });
  }
  function addCustomer() {
    if (!customerForm.name.trim()) { setNotice('Enter a customer name.'); return; }
    const c: Customer = { id: Date.now(), name: customerForm.name, vno: customerForm.vno, service: customerForm.service, plan: customerForm.plan, quota: Number(customerForm.quota) || 500, used: 0, bill: Number(customerForm.bill) || 0, status: 'Paid' };
    setCustomers(p => [...p, c]); persist('customer', c); addAudit('Added customer', c.name); setCustomerForm({ name: '', vno: 'VNO-A', service: 'Enterprise Internet', plan: 'Gold 20 Mbps', quota: '500', bill: '450000' });
  }
  function generateInvoice() {
    const cust = customers[0]; if (!cust) return;
    const amount = cust.bill; const vat = Math.round(amount * 0.075); const inv: Invoice = { id: `INV-${1000 + invoices.length + 1}`, customer: cust.name, amount, vat, total: amount + vat, status: 'Unpaid' };
    setInvoices(p => [...p, inv]); persist('invoice', inv); addAudit('Generated invoice', `${inv.id} ${inv.customer} N${inv.total.toLocaleString()}`);
  }
  function generateSLAReport() { const txt = `SLA Report - Target 99.5% - Actual ${slaActual}% - Downtime ${slaDowntime} mins - Remotes online ${active} / 5 - Avg C/N ${fmt(avgCN, 1)} dB - Status: ${slaActual >= 99.5 ? 'Within SLA' : 'Below SLA - review alarms'}.`; setSlaReport(txt); addAudit('Generated SLA report', txt); }
  function provisionSubscriber() {
    if (!subscriberForm.name.trim() || !subscriberForm.mac.trim()) { setNotice('Enter subscriber name and MAC address.'); return; }
    const c: Customer = { id: Date.now(), name: subscriberForm.name, vno: 'VNO-A', service: 'Enterprise Internet', plan: subscriberForm.plan, quota: 500, used: 0, bill: 450000, status: 'Paid' };
    setCustomers(p => [...p, c]); persist('customer', c);
    const kit = VSAT_KITS[1];
    const t: Terminal = {
      id: Date.now(),
      mac: subscriberForm.mac,
      serial: `SUB-${Date.now().toString().slice(-5)}`,
      model: MODEMS[platform][0],
      profile: subscriberForm.profile,
      ip: '10.100.9.2',
      vno: 'VNO-A',
      status: 'Provisioned',
      dish: kit.dish,
      band: kit.band,
      vsatKitId: kit.id,
    };
    setTerminals(p => [...p, t]); persist('terminal', t); addAudit('Provisioned subscriber', `${subscriberForm.name} ${subscriberForm.mac}`); setSubscriberForm({ name: '', profile: 'Gold - Voice', mac: '', plan: 'Gold 20 Mbps' });
  }
  const updateCfg = (k: keyof ModemCfg, v: string) => setModemConfigs(p => ({ ...p, [selectedId]: { ...cfg, [k]: v } }));


  useEffect(() => {
    if (!onSnapshot) return;
    onSnapshot({
      platform,
      tab,
      scenario,
      rain,
      dishSize,
      hubTx,
      linkMargin: margin,
      remotes: remotes.map(r => ({
        id: r.id,
        name: r.name,
        power: r.power,
        traffic: r.traffic,
        state: r.state,
        modcod: r.modcod,
        cn: r.cn,
      })),
      commissionDone,
      commissionRunning,
      commissionStep,
      commissionPhase,
      selectedSatId,
      satLocked,
      peakOk,
      poleOk,
      rfChainApplied,
      modelApplied,
      terminalBound,
      modemModel: cfg.model,
      buc: cfg.buc,
      lnb: cfg.lnb,
      vsatDish: cfg.dish,
      vsatBand: cfg.band,
      vsatKitId: selectedVsatKitId ?? cfg.vsatKitId ?? null,
      ackAlarms: Array.from(ackAlarms),
      clearedAlarms: Array.from(clearedAlarms),
      alarms: alarms.map(a => ({ sev: a.sev, title: a.title })),
      profilesCount: profiles.length,
      terminalsCount: terminals.length,
      savedCount,
      profileNames: profiles.map(p => p.name),
      terminalMacs: terminals.map(t => t.mac),
    });
  }, [
    onSnapshot, platform, tab, scenario, rain, dishSize, hubTx, margin, remotes,
    commissionDone, commissionRunning, commissionStep, commissionPhase, selectedSatId,
    satLocked, peakOk, poleOk, rfChainApplied, modelApplied, terminalBound, cfg,
    selectedVsatKitId, ackAlarms, clearedAlarms, alarms, profiles, terminals, savedCount,
  ]);

  useEffect(() => {
    if (!resetToken) return;
    resetAll();
    setAckAlarms(new Set());
    setClearedAlarms(new Set());
    setCommissionDone(false);
    setCommissionRunning(false);
    setCommissionStep(0);
    resetCommissionWorkflow();
  }, [resetToken]);

  useEffect(() => {
    if (!labPreset) return;
    if (labPreset === 'acquisition') {
      resetAll();
      setRemotes(prev => prev.map(r =>
        r.id === 5
          ? { ...r, power: false, traffic: false, state: 'OFF' as RState, progress: 0, down: 0, up: 0, cn: 0 }
          : r,
      ));
      setSelectedId(5);
      setTab('iMonitor');
      setPaused(false);
      setNotice('Lab: Power on Enugu and bring it to TRAFFIC. Enable traffic after it reaches IN NETWORK.');
    } else if (labPreset === 'rain-fade') {
      resetAll();
      setTab('iMonitor');
      setNotice('Lab: Apply the Rain Fade scenario and watch ACM / FlexACM step ModCod down.');
    } else if (labPreset === 'commissioning') {
      resetAll();
      resetCommissionWorkflow();
      setRemotes((prev) =>
        prev.map((r) =>
          r.id === 5
            ? { ...r, power: false, traffic: false, state: 'OFF' as RState, progress: 0, down: 0, up: 0, cn: 0 }
            : r,
        ),
      );
      setSelectedId(5);
      setHubTx(35);
      setRfEnabled(false);
      setAz(70);
      setEl(40);
      setPol(0);
      setTab('iSite');
      setCommissionPhase('terminal');
      setNotice(
        'Lab: Commission Enugu end-to-end — bind terminal, apply model & BUC/LNB, lock a satellite, set hub RF/power, peak & pole, then commission.',
      );
    } else if (labPreset === 'alarms') {
      resetAll();
      applyScenario('Remote Fault');
      setAckAlarms(new Set());
      setClearedAlarms(new Set());
      setTab('NMS / Alarms');
      setNotice('Lab: Acknowledge and clear the CRITICAL offline alarm, then drill down to iMonitor.');
    } else if (labPreset === 'link-budget') {
      resetAll();
      setDishSize(1.2);
      setRain(8);
      setTab('Link Budget');
      setNotice('Lab: Raise dish size and lower rain fade until link margin is healthy (>= 3 dB).');
    } else if (labPreset === 'provision') {
      resetAll();
      setTab('iBuilder');
      setNotice('Lab: Add a new QoS profile or provision a new terminal, then confirm it appears in the list.');
    }
  }, [labPreset, resetToken]);

  // Workbench chrome is always forced-light — never paint dark SVG/canvas on lavender UI.
  const svgTheme = {
    skyTop: '#dbeafe',
    skyBot: '#eff6ff',
    star: '#0284c7',
    panel: cssVar('--panel', '#ffffff'),
    panel2: cssVar('--panel2', '#efe7fa'),
    line: cssVar('--line2', '#c7b6e3'),
    text: cssVar('--text', '#1a0b2e'),
    muted: cssVar('--muted', '#6b5a82'),
    accent: cssVar('--accent', '#6001d2'),
    accent2: cssVar('--accent2', '#7e1fff'),
    yellow: cssVar('--yellow', '#d97706'),
    selected: cssVar('--row-selected', '#efe5ff'),
    wing: '#94a3b8',
  };

  const treeSections: { title: string; items: { label: string; onClick: () => void; active?: boolean }[] }[] = [
    { title: 'Networks', items: [{ label: 'Network 1 - West Africa (Abuja Teleport)', onClick: () => { setSelectedNode('Network 1 - West Africa'); setTab('iBuilder'); }, active: selectedNode === 'Network 1 - West Africa' }] },
    { title: 'Inroute Groups', items: inroutes.map(g => ({ label: `${g.id} - ${techLabel(g.tech, platform)}`, onClick: () => { setSelectedNode(g.id); setSelectedIG(g.id); setTab('iBuilder'); }, active: selectedNode === g.id })) },
    { title: 'Outroute', items: [{ label: 'OUT-1 DVB-S2X', onClick: () => { setSelectedNode('OUT-1'); setTab('iBuilder'); }, active: selectedNode === 'OUT-1' }] },
    { title: 'Remotes', items: remotes.map(r => ({ label: `${r.name} - ${r.state}`, onClick: () => { setSelectedId(r.id); setSelectedNode(r.name); setTab('iMonitor'); }, active: selectedNode === r.name || selectedId === r.id })) },
    { title: 'Hub Equipment', items: ['15100 Universal Hub', 'Line Cards', 'Protocol Processor', 'NMS Server'].map(x => ({ label: x, onClick: () => { setSelectedNode(x); setTab('iBuilder'); }, active: selectedNode === x })) },
    { title: 'Satellite Resources', items: ['NSS / Eutelsat / Intelsat transponder', 'TP-24 Ku - West Africa beam'].map(x => ({ label: x, onClick: () => { setSelectedNode(x); setTab('Link Budget'); }, active: selectedNode === x })) },
    { title: 'VNOs', items: vnos.map(v => ({ label: `${v.name} - ${v.remotes} remotes`, onClick: () => { setSelectedNode(v.name); setVnoFilter(v.name); setTab('iBuilder'); }, active: selectedNode === v.name })) },
  ];

  return (
    <div
      data-platform={platform}
      className="plat-shell sim-workbench lab-console__bench bg-[var(--bg)] text-[var(--text)]"
    >
      <header className="plat-header">
        <div className="max-w-[1560px] mx-auto px-3 sm:px-5 py-1 relative">
          <div className="plat-header__row">
            <div className="flex items-center gap-2 min-w-0 shrink">
              <div className="plat-mark is-live w-7 h-7 flex items-center justify-center font-bold text-[10px] shrink-0">{platView.mark}</div>
              <div className="min-w-0 flex items-center gap-1.5 whitespace-nowrap">
                <h1 className="plat-title text-[13px] leading-none font-bold truncate">{platView.short}</h1>
                <span className="mono text-[10px] px-1.5 py-0.5 border border-[var(--accent-border)] text-[var(--accent-text)] bg-[var(--accent-dim)] shrink-0" style={{ borderRadius: '999px' }}>
                  {platView.product}
                </span>
                <span className="plat-status-chip !py-0.5 !px-1.5 !text-[10px] shrink-0">
                  <span className={paused ? 'w-2 h-2 rounded-full bg-yellow-400' : 'live-dot'} />
                  {paused ? 'PAUSED' : 'ON AIR'} · {clock(simTime)}
                </span>
              </div>
            </div>
            <div className="plat-header__controls">
              <div className="plat-switcher plat-switcher--compact" role="group" aria-label="Platform selector">
                {(['Evolution', 'Velocity', 'Dialog'] as Platform[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => switchPlatform(p)}
                    className={`plat-switcher__btn ${platform === p ? 'is-active' : ''}`}
                    title={PLATFORM_VIEW[p].suite}
                  >
                    <span>{PLATFORM_VIEW[p].product}</span>
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => setPaused(false)} className={`px-2 py-1 text-[11px] font-semibold shrink-0 ${!paused ? 'btn-plat' : 'bg-[var(--panel)] border border-[var(--line)] tab-plat'}`}>Start</button>
              <button type="button" onClick={() => setPaused(true)} className={`px-2 py-1 text-[11px] font-semibold border tab-plat shrink-0 ${paused ? 'bg-yellow-400 text-black border-yellow-400' : 'bg-[var(--panel)] border-[var(--line)]'}`}>Pause</button>
              {onBackToMenu && <button type="button" onClick={onBackToMenu} className="px-2 py-1 text-[11px] font-semibold bg-[var(--panel)] border border-[var(--line)] tab-plat shrink-0">Portal</button>}
              <button type="button" onClick={resetAll} className="px-2 py-1 text-[11px] font-semibold bg-[var(--panel)] border border-[var(--line)] tab-plat shrink-0">Reset</button>
              <div className="plat-switcher plat-switcher--compact" role="group" aria-label="Simulation speed">
                {[1, 2, 5].map((v) => (
                  <button key={v} type="button" onClick={() => setSpeed(v)} className={`plat-switcher__btn ${speed === v ? 'is-active' : ''}`}>
                    <span>{v}x</span>
                  </button>
                ))}
              </div>
              <label className="sr-only" htmlFor="scenario">Scenario</label>
              <select id="scenario" value={scenario} onChange={(e) => applyScenario(e.target.value as Scenario)} className="!w-auto min-w-[96px] !py-0.5 !text-[11px] shrink-0"><option>Clear Sky</option><option>Rain Fade</option><option>Congestion</option><option>Remote Fault</option><option>LEO demo</option></select>
            </div>
          </div>
        </div>
        <div className="max-w-[1560px] mx-auto px-3 sm:px-5 pb-1 relative">
          <nav className="plat-tab-rail" aria-label={`${platView.suite} tabs`}>
            {hubTabs.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`tab-plat whitespace-nowrap px-2 py-0.5 text-[11px] font-semibold border ${tab === t ? 'is-active' : 'bg-transparent border-transparent text-[var(--text-soft)]'}`}
              >
                {platformTabLabel(platform, t)}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="max-w-[1560px] mx-auto px-3 sm:px-5 pt-1.5 pb-4">
        {notice && (
          <div
            className="border text-[13px] px-4 py-2.5 flex justify-between gap-3 mb-4"
            style={{
              background: 'var(--accent-dim)',
              borderColor: 'var(--accent-border)',
              color: 'var(--accent-text)',
              borderRadius: 'var(--radius-chrome)',
            }}
          >
            <span className="[overflow-wrap:anywhere]">{notice}</span>
            <button type="button" onClick={() => setNotice('')} className="shrink-0 underline">Dismiss</button>
          </div>
        )}
        {saveStatus && <div className="text-[12px] text-[var(--muted)] px-1 mb-3">{saveStatus}{savedCount > 0 ? ` - ${savedCount} records` : ''}</div>}
        <div className="lg:hidden mb-3"><button onClick={() => setShowTree(s => !s)} className="w-full px-4 py-2.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold text-left">{showTree ? 'Hide network tree' : 'Show network tree'} - {selectedNode}</button></div>

        <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] items-start">
          <aside className={`${showTree ? 'block' : 'hidden'} lg:block card p-4 space-y-4`} aria-label="Network tree">
            <div className="flex justify-between items-center"><h2 className="font-bold text-[15px]">Network Tree</h2><span className="mono text-[11px] text-[var(--muted)]">{platView.treeLabel}</span></div>
            {treeSections.map(sec => (
              <div key={sec.title}>
                <div className="text-[11px] font-bold tracking-[0.12em] uppercase text-[var(--muted2)] border-b border-[var(--line)] pb-1.5">{sec.title}</div>
                <div className="mt-1.5 space-y-1">{sec.items.map(item => <button key={item.label} onClick={item.onClick} className={`w-full text-left px-2.5 py-2 rounded-lg text-[12.5px] leading-snug [overflow-wrap:anywhere] ${item.active ? 'bg-[var(--accent-dim)] text-[var(--accent-text)] border border-[var(--accent-border)]' : 'hover:bg-[var(--panel2)] text-[var(--text-soft)]'}`}>{item.label}</button>)}</div>
              </div>
            ))}
            <div className="bg-[var(--surface)] border border-[var(--line)] rounded-xl p-3"><div className="text-[12px] font-semibold">Selected node</div><p className="text-[12px] text-[var(--muted)] mt-1 [overflow-wrap:anywhere]">{selectedNode}</p><p className="text-[12px] text-[var(--muted)] mt-1">Platform: {platform} - Return: {platformReturnName(platform)}</p><p className="text-[12px] text-[var(--muted)] mt-1">Modems: {MODEMS[platform].join(', ')}</p></div>
            <div className="bg-[var(--surface)] border border-[var(--line)] rounded-xl p-3"><div className="text-[12px] font-semibold">Hub status</div><p className="text-[12px] text-[var(--muted)] mt-1">Active {active} / 5 - Down {fmt(totalDown, 1)} Mbps - Avg C/N {fmt(avgCN, 1)} dB</p><button onClick={() => setTab('iMonitor')} className="text-[12px] underline text-[var(--accent-text)] mt-1">Open iMonitor</button></div>
          </aside>

          <div className="space-y-4 min-w-0">
            {tab === 'iBuilder' && (
              <div className="space-y-4">
                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[17px]">Network Properties - {netProps.name}</h2><span className="mono text-[12px] text-[var(--muted)]">{platform} - {platformOutName(platform)}</span></div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                    <Field label="Network name"><input className={inputCls()} value={netProps.name} onChange={e => setNetProps({ ...netProps, name: e.target.value })} /></Field>
                    <Field label="Hub"><input className={inputCls()} value={netProps.hub} onChange={e => setNetProps({ ...netProps, hub: e.target.value })} /></Field>
                    <Field label="Satellite"><input className={inputCls()} value={netProps.satellite} onChange={e => setNetProps({ ...netProps, satellite: e.target.value })} /></Field>
                    <Field label="Transponder"><input className={inputCls()} value={netProps.transponder} onChange={e => setNetProps({ ...netProps, transponder: e.target.value })} /></Field>
                    <Field label="Frequency GHz"><input className={inputCls()} value={netProps.frequency} onChange={e => setNetProps({ ...netProps, frequency: e.target.value })} /></Field>
                    <Field label="Polarization"><select value={netProps.pol} onChange={e => setNetProps({ ...netProps, pol: e.target.value })}><option>H</option><option>V</option></select></Field>
                    <Field label="Beam"><input className={inputCls()} value={netProps.beam} onChange={e => setNetProps({ ...netProps, beam: e.target.value })} /></Field>
                  </div>
                  <button onClick={saveNetworkProps} className="mt-3 px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Save Network Properties</button>
                  {netSaved && <p className="text-[12px] text-emerald-300 mt-2">{netSaved}</p>}
                </section>

                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[17px]">Inroute Groups</h2><span className="mono text-[12px] text-[var(--muted)]">Selected: {selectedIG} - Return: {platformReturnName(platform)}</span></div>
                  <div className="overflow-x-auto mt-3"><table className="w-full min-w-[820px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">IG name</th><th className="px-3 py-2">Return technology</th><th className="px-3 py-2">Symbol rate</th><th className="px-3 py-2">FEC</th><th className="px-3 py-2">ModCod</th><th className="px-3 py-2">Slots</th><th className="px-3 py-2">Remotes</th><th className="px-3 py-2">Utilization</th><th className="px-3 py-2">Actions</th></tr></thead><tbody>{inroutes.map(g => <tr key={g.id} className={`border-b border-[var(--line)] ${selectedIG === g.id ? 'bg-[var(--row-selected)]' : ''}`}><td className="px-3 py-2.5 font-semibold whitespace-nowrap">{g.name}</td><td className="px-3 py-2.5">{techLabel(g.tech, platform)}</td><td className="px-3 py-2.5 mono">{g.sym} Msps</td><td className="px-3 py-2.5 mono">{g.fec}</td><td className="px-3 py-2.5 mono">{g.modcod}</td><td className="px-3 py-2.5 mono">{g.slots}</td><td className="px-3 py-2.5">{g.remotes}</td><td className="px-3 py-2.5"><div className="flex items-center gap-2"><div className="h-2 w-20 bg-[var(--track)] rounded-full overflow-hidden"><div className="h-full bg-violet-400" style={{ width: `${g.util}%` }} /></div><span className="mono">{g.util}%</span></div></td><td className="px-3 py-2.5"><div className="flex gap-1"><button onClick={() => { setSelectedIG(g.id); setSelectedNode(g.id); }} className="px-2 py-1.5 rounded bg-[var(--panel)] border border-[var(--line)] text-[11px] font-semibold">Select</button><button onClick={() => { setEditingIG(g.id); setIgForm({ id: g.id, name: g.name, tech: g.tech, sym: String(g.sym), fec: g.fec, modcod: g.modcod, slots: String(g.slots), remotes: g.remotes, util: String(g.util) }); }} className="px-2 py-1.5 rounded bg-[var(--accent-dim)] text-[var(--accent-text)] text-[11px] font-semibold">Edit</button><button onClick={() => { setInroutes(p => p.filter(x => x.id !== g.id)); addLog(`Inroute Group deleted: ${g.id}`, 'warn'); }} className="px-2 py-1.5 rounded bg-red-400/10 text-red-300 text-[11px] font-semibold">Delete</button></div></td></tr>)}</tbody></table></div>
                  <div className="grid sm:grid-cols-3 lg:grid-cols-4 gap-2 mt-4">
                    <Field label="IG ID"><input className={inputCls()} value={igForm.id} onChange={e => setIgForm({ ...igForm, id: e.target.value })} placeholder="IG-4" /></Field>
                    <Field label="IG name"><input className={inputCls()} value={igForm.name} onChange={e => setIgForm({ ...igForm, name: e.target.value })} placeholder="IG-4 Mx-DMA" /></Field>
                    <Field label="Return technology"><select value={igForm.tech} onChange={e => setIgForm({ ...igForm, tech: e.target.value })}><option>MF-TDMA</option><option>D-TDMA</option><option>Mx-DMA</option><option>SCPC</option></select></Field>
                    <Field label="Symbol rate Msps"><input className={inputCls()} value={igForm.sym} onChange={e => setIgForm({ ...igForm, sym: e.target.value })} /></Field>
                    <Field label="FEC"><select value={igForm.fec} onChange={e => setIgForm({ ...igForm, fec: e.target.value })}><option>1/2</option><option>3/4</option><option>9/10</option></select></Field>
                    <Field label="ModCod"><input className={inputCls()} value={igForm.modcod} onChange={e => setIgForm({ ...igForm, modcod: e.target.value })} /></Field>
                    <Field label="Slots"><input className={inputCls()} value={igForm.slots} onChange={e => setIgForm({ ...igForm, slots: e.target.value })} /></Field>
                    <Field label="Remotes"><input className={inputCls()} value={igForm.remotes} onChange={e => setIgForm({ ...igForm, remotes: e.target.value })} placeholder="Abuja, Lagos" /></Field>
                  </div>
                  <div className="flex gap-2 mt-3"><button onClick={saveIG} className="px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">{editingIG ? 'Save Inroute Group' : 'Add Inroute Group'}</button>{editingIG && <button onClick={() => { setEditingIG(null); setIgForm({ id: '', name: '', tech: 'MF-TDMA', sym: '5', fec: '3/4', modcod: '8PSK 3/4', slots: '32', remotes: '', util: '40' }); }} className="px-4 py-2.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px]">Cancel Edit</button>}</div>
                  <p className="text-[12px] text-[var(--muted)] mt-2">Mx-DMA groups allocate capacity dynamically in the live simulation. TDMA groups use fixed slots below in iMonitor.</p>
                </section>

                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[17px]">Outroute Carriers</h2><label className="flex items-center gap-2 text-[13px] cursor-pointer"><span>ACM {acmOn ? 'On' : 'Off'}</span><input type="checkbox" checked={acmOn} onChange={e => { setAcmOn(e.target.checked); addLog(`Outroute ACM ${e.target.checked ? 'enabled' : 'disabled'}`, 'warn'); }} className="w-4 h-4 accent-cyan-400" /></label></div>
                  <div className="flex flex-wrap gap-2 mt-2 text-[12px]"><span className="px-2 py-1 rounded-full bg-[var(--surface)] border border-[var(--line)]">Standard: {platformOutName(platform)}</span><label className="flex items-center gap-2 px-2 py-1 rounded-full bg-[var(--surface)] border border-[var(--line)] cursor-pointer"><span>FlexACM (Dialog) {flexAcm ? 'On' : 'Off'}</span><input type="checkbox" checked={flexAcm} onChange={e => { setFlexAcm(e.target.checked); addLog(`FlexACM ${e.target.checked ? 'enabled' : 'disabled'}`, 'info'); }} className="w-4 h-4 accent-cyan-400" /></label></div>
                  <div className="overflow-x-auto mt-3"><table className="w-full min-w-[760px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">Carrier</th><th className="px-3 py-2">Standard</th><th className="px-3 py-2">Freq MHz</th><th className="px-3 py-2">Symbol rate</th><th className="px-3 py-2">ModCod</th><th className="px-3 py-2">ACM</th><th className="px-3 py-2">FlexACM</th><th className="px-3 py-2">Bandwidth</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Edit</th></tr></thead><tbody>{outroutes.map((c, i) => <tr key={c.id} className="border-b border-[var(--line)]"><td className="px-3 py-2.5 font-semibold mono">{c.id}</td><td className="px-3 py-2.5">{c.std}</td><td className="px-3 py-2.5 mono">{c.freq}</td><td className="px-3 py-2.5 mono">{c.sym} Msps</td><td className="px-3 py-2.5 mono">{c.modcod}</td><td className="px-3 py-2.5">{acmOn ? 'On' : 'Off'}</td><td className="px-3 py-2.5">{platform === 'Dialog' && flexAcm ? 'On' : 'Off'}</td><td className="px-3 py-2.5 mono">{c.bw} MHz</td><td className="px-3 py-2.5">{c.status}</td><td className="px-3 py-2.5"><button onClick={() => { setOutroutes(p => p.map((x, j) => j === i ? { ...x, status: x.status === 'Active' ? 'Standby' : 'Active' } : x)); addLog(`Carrier ${c.id} switched to ${c.status === 'Active' ? 'Standby' : 'Active'}`, 'info'); }} className="px-2.5 py-1.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[12px] font-semibold">Toggle</button></td></tr>)}</tbody></table></div>
                  <div className="grid sm:grid-cols-5 gap-2 mt-4">
                    <Field label="Carrier name"><input className={inputCls()} value={carrierForm.name} onChange={e => setCarrierForm({ ...carrierForm, name: e.target.value })} placeholder="OUT-4" /></Field>
                    <Field label="Freq MHz"><input className={inputCls()} value={carrierForm.freq} onChange={e => setCarrierForm({ ...carrierForm, freq: e.target.value })} /></Field>
                    <Field label="Symbol rate"><input className={inputCls()} value={carrierForm.sym} onChange={e => setCarrierForm({ ...carrierForm, sym: e.target.value })} /></Field>
                    <Field label="Modulation"><select value={carrierForm.mod} onChange={e => setCarrierForm({ ...carrierForm, mod: e.target.value })}><option>QPSK</option><option>8PSK</option><option>16APSK</option><option>32APSK</option></select></Field>
                    <Field label="Standard"><select value={carrierForm.std} onChange={e => setCarrierForm({ ...carrierForm, std: e.target.value })}><option>DVB-S2X</option><option>DVB-S2</option></select></Field>
                  </div>
                  <button onClick={() => { const c: Outroute = { id: carrierForm.name || `OUT-${outroutes.length + 1}`, freq: Number(carrierForm.freq) || 19720, sym: Number(carrierForm.sym) || 10, mod: carrierForm.mod, fec: carrierForm.fec, modcod: `${carrierForm.mod} ${carrierForm.fec}`, bw: Math.round((Number(carrierForm.sym) || 10) * 1.2), status: 'Active', std: carrierForm.std }; setOutroutes(p => [...p, c]); persist('carrier', c); addLog(`Carrier added: ${c.id} ${c.freq} MHz ${c.mod}`, 'ok'); setCarrierForm({ name: '', freq: '19720', sym: '30', mod: '16APSK', fec: '9/10', std: 'DVB-S2X' }); }} className="mt-3 px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add Carrier</button>
                </section>

                <section className="card p-4">
                  <h2 className="font-bold text-[17px]">Service / Classification Profiles (Dialog) + GQoS Profiles (iDirect)</h2>
                  <p className="text-[12px] text-[var(--muted)] mt-1">Dialog QoS classes: EF, AF1, AF2, AF3, AF4, BE, plus NC. Apply a profile to an Inroute Group.</p>
                  <div className="overflow-x-auto mt-3"><table className="w-full min-w-[720px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">Profile name</th><th className="px-3 py-2">CIR Mbps</th><th className="px-3 py-2">MIR Mbps</th><th className="px-3 py-2">Priority</th><th className="px-3 py-2">QoS class</th><th className="px-3 py-2">Apply to group</th><th className="px-3 py-2">Actions</th></tr></thead><tbody>{profiles.map(p => <tr key={p.id} className="border-b border-[var(--line)]"><td className="px-3 py-2.5 font-semibold">{p.name}</td><td className="px-3 py-2.5 mono">{p.cir}</td><td className="px-3 py-2.5 mono">{p.mir}</td><td className="px-3 py-2.5">{p.priority}</td><td className="px-3 py-2.5 mono">{p.qosClass}</td><td className="px-3 py-2.5"><select value={p.group} onChange={e => setProfiles(prev => prev.map(x => x.id === p.id ? { ...x, group: e.target.value } : x))} className="!w-[110px]">{inroutes.map(g => <option key={g.id} value={g.id}>{g.id}</option>)}</select></td><td className="px-3 py-2.5"><button onClick={() => { addLog(`Profile applied: ${p.name} to ${p.group}`, 'ok'); setNotice(`Profile ${p.name} applied to ${p.group}.`); }} className="px-2.5 py-1.5 rounded bg-cyan-400 text-black text-[11px] font-semibold">Apply to group</button></td></tr>)}</tbody></table></div>
                  <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2 mt-4">
                    <Field label="Profile name"><input className={inputCls()} value={profileForm.name} onChange={e => setProfileForm({ ...profileForm, name: e.target.value })} placeholder="Gold - Voice" /></Field>
                    <Field label="CIR"><input className={inputCls()} value={profileForm.cir} onChange={e => setProfileForm({ ...profileForm, cir: e.target.value })} /></Field>
                    <Field label="MIR"><input className={inputCls()} value={profileForm.mir} onChange={e => setProfileForm({ ...profileForm, mir: e.target.value })} /></Field>
                    <Field label="Priority"><select value={profileForm.priority} onChange={e => setProfileForm({ ...profileForm, priority: e.target.value as Profile['priority'] })}><option>High</option><option>Medium</option><option>Low</option></select></Field>
                    <Field label="QoS class"><select value={profileForm.qosClass} onChange={e => setProfileForm({ ...profileForm, qosClass: e.target.value })}><option>EF</option><option>AF1</option><option>AF2</option><option>AF3</option><option>AF4</option><option>BE</option><option>NC</option></select></Field>
                    <Field label="Group"><select value={profileForm.group} onChange={e => setProfileForm({ ...profileForm, group: e.target.value })}>{inroutes.map(g => <option key={g.id} value={g.id}>{g.id}</option>)}</select></Field>
                  </div>
                  <button onClick={addProfile} className="mt-3 px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add Profile</button>
                </section>

                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[17px]">Virtual VSAT Terminal Provisioning</h2><span className="mono text-[12px] text-[var(--muted)]">{platform} · 1.2 / 1.8 / 2.4 m · C / Ku</span></div>
                  <div className="overflow-x-auto mt-3"><table className="w-full min-w-[960px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">MAC</th><th className="px-3 py-2">Serial</th><th className="px-3 py-2">Model</th><th className="px-3 py-2">VSAT kit</th><th className="px-3 py-2">Dish</th><th className="px-3 py-2">Band</th><th className="px-3 py-2">Profile</th><th className="px-3 py-2">IP</th><th className="px-3 py-2">VNO</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Actions</th></tr></thead><tbody>{terminals.map(t => <tr key={t.id} className="border-b border-[var(--line)]"><td className="px-3 py-2.5 mono">{t.mac}</td><td className="px-3 py-2.5 mono">{t.serial}</td><td className="px-3 py-2.5">{t.model}</td><td className="px-3 py-2.5">{vsatKitById(t.vsatKitId)?.name ?? '—'}</td><td className="px-3 py-2.5 mono">{t.dish} m</td><td className="px-3 py-2.5">{t.band}</td><td className="px-3 py-2.5">{t.profile}</td><td className="px-3 py-2.5 mono">{t.ip}</td><td className="px-3 py-2.5">{t.vno}</td><td className="px-3 py-2.5"><span className={t.status === 'Provisioned' ? 'text-emerald-300' : t.status === 'Pending' ? 'text-yellow-300' : 'text-red-300'}>{t.status}</span></td><td className="px-3 py-2.5"><div className="flex gap-1"><button onClick={() => { setTerminals(p => p.map(x => x.id === t.id ? { ...x, status: 'Provisioned' } : x)); addLog(`Terminal provisioned: ${t.serial}`, 'ok'); }} className="px-2 py-1.5 rounded bg-emerald-400/15 text-emerald-300 text-[11px] font-semibold">Provision</button><button onClick={() => { setTerminals(p => p.map(x => x.id === t.id ? { ...x, status: 'Deprovisioned' } : x)); addLog(`Terminal deprovisioned: ${t.serial}`, 'warn'); }} className="px-2 py-1.5 rounded bg-red-400/10 text-red-300 text-[11px] font-semibold">Deprovision</button></div></td></tr>)}</tbody></table></div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 mt-4">
                    <Field label="MAC address"><input className={inputCls()} value={terminalForm.mac} onChange={e => setTerminalForm({ ...terminalForm, mac: e.target.value })} placeholder="02:11:22:33:44:06" /></Field>
                    <Field label="Serial"><input className={inputCls()} value={terminalForm.serial} onChange={e => setTerminalForm({ ...terminalForm, serial: e.target.value })} placeholder="MDM-006" /></Field>
                    <Field label="Modem model"><select value={terminalForm.model} onChange={e => setTerminalForm({ ...terminalForm, model: e.target.value })}>{MODEMS[platform].map(m => <option key={m}>{m}</option>)}</select></Field>
                    <Field label="Virtual VSAT kit">
                      <select
                        value={terminalForm.vsatKitId}
                        onChange={(e) => {
                          const kit = vsatKitById(e.target.value);
                          if (!kit) return;
                          setTerminalForm({ ...terminalForm, vsatKitId: kit.id, dish: kit.dish, band: kit.band });
                        }}
                      >
                        {VSAT_KITS.map((k) => (
                          <option key={k.id} value={k.id}>{k.name} — {k.detail}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Service Profile"><select value={terminalForm.profile} onChange={e => setTerminalForm({ ...terminalForm, profile: e.target.value })}>{profiles.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}</select></Field>
                    <Field label="IP"><input className={inputCls()} value={terminalForm.ip} onChange={e => setTerminalForm({ ...terminalForm, ip: e.target.value })} /></Field>
                    <Field label="VNO"><select value={terminalForm.vno} onChange={e => setTerminalForm({ ...terminalForm, vno: e.target.value })}>{vnos.map(v => <option key={v.name} value={v.name}>{v.name}</option>)}</select></Field>
                  </div>
                  <p className="text-[12px] text-[var(--muted)] mt-2">Kit presets dish {terminalForm.dish} m · {terminalForm.band}-band BUC/LNB defaults for commissioning.</p>
                  <button onClick={addTerminal} className="mt-3 px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add Virtual VSAT</button>
                </section>

                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[17px]">VNOs</h2><span className="mono text-[12px] text-[var(--muted)]">VNO view filter: {vnoFilter}</span></div>
                  <div className="overflow-x-auto mt-3"><table className="w-full min-w-[640px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">VNO name</th><th className="px-3 py-2">Networks</th><th className="px-3 py-2">Remotes</th><th className="px-3 py-2">Bandwidth pool Mbps</th><th className="px-3 py-2">Admin</th><th className="px-3 py-2">Actions</th></tr></thead><tbody>{vnos.map(v => <tr key={v.name} className="border-b border-[var(--line)]"><td className="px-3 py-2.5 font-semibold">{v.name}</td><td className="px-3 py-2.5">{v.networks}</td><td className="px-3 py-2.5">{v.remotes}</td><td className="px-3 py-2.5 mono">{v.pool}</td><td className="px-3 py-2.5">{v.admin}</td><td className="px-3 py-2.5"><button onClick={() => { setVnoFilter(v.name); setSelectedNode(v.name); addLog(`VNO view filter: ${v.name}`, 'info'); }} className="px-2.5 py-1.5 rounded bg-[var(--accent-dim)] text-[var(--accent-text)] text-[11px] font-semibold">Filter remotes</button></td></tr>)}</tbody></table></div>
                  <div className="grid sm:grid-cols-3 gap-2 mt-4"><Field label="VNO name"><input className={inputCls()} value={vnoForm.name} onChange={e => setVnoForm({ ...vnoForm, name: e.target.value })} placeholder="VNO-C" /></Field><Field label="Bandwidth pool Mbps"><input className={inputCls()} value={vnoForm.pool} onChange={e => setVnoForm({ ...vnoForm, pool: e.target.value })} /></Field><Field label="Admin"><input className={inputCls()} value={vnoForm.admin} onChange={e => setVnoForm({ ...vnoForm, admin: e.target.value })} placeholder="NOC Team" /></Field></div>
                  <button onClick={addVno} className="mt-3 px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add VNO</button>
                </section>

                <section className="card p-4">
                  <h2 className="font-bold text-[17px]">IP - WAN / LAN, DHCP, NAT, Routes, DNS, VLAN, Ping / Traceroute</h2>
                  <div className="mt-3"><div className="flex justify-between text-[12px]"><span>Hub pool used</span><span className="mono">{poolPct}% - {poolUsed} allocated</span></div><div className="h-2.5 bg-[var(--track)] rounded-full mt-1.5 overflow-hidden"><div className="h-full bg-cyan-400" style={{ width: `${poolPct}%` }} /></div></div>
                  <div className="overflow-x-auto mt-3"><table className="w-full min-w-[900px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">Remote</th><th className="px-3 py-2">Hostname</th><th className="px-3 py-2">WAN IP</th><th className="px-3 py-2">LAN Subnet</th><th className="px-3 py-2">Gateway</th><th className="px-3 py-2">DNS</th><th className="px-3 py-2">VLAN</th><th className="px-3 py-2">Public NAT IP</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Actions</th></tr></thead><tbody>{ipAlloc.map(r => <tr key={r.id} className="border-b border-[var(--line)]"><td className="px-3 py-2.5 font-semibold whitespace-nowrap">{r.remote}</td><td className="px-3 py-2.5 mono">{r.hostname}</td><td className="px-3 py-2.5 mono whitespace-nowrap">{r.wan}</td><td className="px-3 py-2.5 mono whitespace-nowrap">{r.lan}</td><td className="px-3 py-2.5 mono">{r.gateway}</td><td className="px-3 py-2.5 mono whitespace-nowrap">{r.dns1}<br />{r.dns2}</td><td className="px-3 py-2.5 mono">{r.vlan}</td><td className="px-3 py-2.5 mono">{r.nat}</td><td className="px-3 py-2.5">{r.status}</td><td className="px-3 py-2.5"><div className="flex gap-1"><button onClick={() => { setIpAlloc(p => p.map(x => x.id === r.id ? { ...x, status: 'Allocated' } : x)); addLog(`IP allocated for ${r.remote}`, 'ok'); }} className="px-2 py-1.5 rounded bg-cyan-400 text-black text-[11px] font-semibold">Allocate IP</button><button onClick={() => { setIpAlloc(p => p.map(x => x.id === r.id ? { ...x, status: 'Free' } : x)); addLog(`IP released for ${r.remote}`, 'warn'); }} className="px-2 py-1.5 rounded bg-[var(--panel)] border border-[var(--line)] text-[11px]">Release IP</button></div></td></tr>)}</tbody></table></div>
                  <div className="grid lg:grid-cols-2 gap-4 mt-4">
                    <div><h3 className="font-semibold text-[14px]">DHCP Server - {dhcpOn ? 'On' : 'Off'}</h3><div className="grid sm:grid-cols-2 gap-2 mt-2"><Field label="Lease pool range"><input className={inputCls()} value={leasePool} onChange={e => setLeasePool(e.target.value)} /></Field><Field label={`Lease time: ${leaseTime} hours`}><input aria-label="Lease time" type="range" min={1} max={72} value={leaseTime} onChange={e => setLeaseTime(Number(e.target.value))} /></Field></div><label className="flex items-center gap-2 text-[13px] mt-2 cursor-pointer"><input type="checkbox" checked={dhcpOn} onChange={e => setDhcpOn(e.target.checked)} className="w-4 h-4 accent-cyan-400" /> DHCP enabled</label><button onClick={() => { const ip = `192.168.1.${90 + leases.length}`; const l = { mac: `02:11:22:33:44:${String(10 + leases.length).padStart(2, '0')}`, ip, hostname: `new-pc-${leases.length + 1}`, expiry: leaseTime * 3600 }; setLeases(p => [...p, l]); addLog(`DHCP lease issued: ${l.hostname} ${l.ip}`, 'ok'); }} className="mt-2 px-3 py-2 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold">Issue Test Lease</button><div className="mt-2 space-y-1">{leases.map((l, i) => <div key={i} className="flex justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 text-[12px]"><span className="mono [overflow-wrap:anywhere]">{l.hostname} {l.ip}</span><span className="mono">{clock(l.expiry)}</span><button onClick={() => setLeases(p => p.filter((_, j) => j !== i))} className="text-red-300 underline">Release</button></div>)}</div></div>
                    <div><h3 className="font-semibold text-[14px]">NAT / Routes / DNS</h3><div className="mt-2 space-y-1 text-[12px]">{natRows.map((r, i) => <div key={i} className="flex justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2"><span className="mono">{r.priv} to {r.pub}</span><span className="mono">Port {r.port}</span></div>)}</div><div className="grid sm:grid-cols-3 gap-2 mt-3"><Field label="Destination"><input className={inputCls()} value={routeForm.dest} onChange={e => setRouteForm({ ...routeForm, dest: e.target.value })} placeholder="192.168.6.0/24" /></Field><Field label="Gateway"><input className={inputCls()} value={routeForm.gateway} onChange={e => setRouteForm({ ...routeForm, gateway: e.target.value })} placeholder="10.100.6.2" /></Field><Field label="Interface"><select value={routeForm.iface} onChange={e => setRouteForm({ ...routeForm, iface: e.target.value })}><option>Sat Outroute</option><option>Hub LAN</option><option>WAN</option><option>Management</option></select></Field></div><button onClick={() => { if (!routeForm.dest || !routeForm.gateway) { setNotice('Enter destination and gateway for the route.'); return; } const r = { dest: routeForm.dest, gateway: routeForm.gateway, iface: routeForm.iface, metric: 10 }; setRoutes(p => [...p, r]); persist('route', r); addLog(`Static route added: ${r.dest} via ${r.gateway}`, 'ok'); setRouteForm({ dest: '', gateway: '', iface: 'Sat Outroute', metric: '10' }); }} className="mt-2 px-3 py-2 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add Route</button><div className="mt-2 space-y-1 text-[12px]">{routes.map((r, i) => <div key={i} className="bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 mono">{r.dest} via {r.gateway} - {r.iface}</div>)}</div><div className="flex flex-wrap gap-2 mt-2">{dnsCache.map((c, i) => <button key={i} onClick={() => setDnsCache(p => p.filter((_, j) => j !== i))} className="text-[12px] bg-[var(--surface)] border border-[var(--line)] rounded-full px-3 py-1.5">{c.name} - {c.value} - tap to clear</button>)}</div><div className="grid sm:grid-cols-3 gap-2 mt-3"><Field label="DNS name"><input className={inputCls()} value={dnsForm.name} onChange={e => setDnsForm({ ...dnsForm, name: e.target.value })} placeholder="site.sathub.local" /></Field><Field label="Type"><select value={dnsForm.type} onChange={e => setDnsForm({ ...dnsForm, type: e.target.value })}><option>A</option><option>CNAME</option><option>PTR</option></select></Field><Field label="Value"><input className={inputCls()} value={dnsForm.value} onChange={e => setDnsForm({ ...dnsForm, value: e.target.value })} placeholder="192.168.6.1" /></Field></div><button onClick={() => { if (!dnsForm.name || !dnsForm.value) { setNotice('Enter DNS name and value.'); return; } setDnsRecords(p => [...p, dnsForm]); persist('dns', dnsForm); addLog(`DNS record added: ${dnsForm.name}`, 'ok'); setDnsForm({ name: '', type: 'A', value: '' }); }} className="mt-2 px-3 py-2 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add DNS Record</button></div>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3 mt-4"><div><h3 className="font-semibold text-[14px]">Add Remote Subnet</h3><div className="grid sm:grid-cols-2 gap-2 mt-2"><Field label="Site"><input className={inputCls()} value={subnetForm.site} onChange={e => setSubnetForm({ ...subnetForm, site: e.target.value })} placeholder="New site" /></Field><Field label="LAN subnet"><input className={inputCls()} value={subnetForm.lan} onChange={e => setSubnetForm({ ...subnetForm, lan: e.target.value })} placeholder="192.168.6.0/24" /></Field></div><button onClick={() => { if (!subnetForm.site || !subnetForm.lan) { setNotice('Enter site name and LAN subnet.'); return; } const s = { site: subnetForm.site, lan: subnetForm.lan, vlan: Number(subnetForm.vlan) || 60, dhcp: subnetForm.dhcp || 'Auto' }; setSubnets(p => [...p, s]); persist('subnet', s); addLog(`Remote subnet added: ${s.site} ${s.lan}`, 'ok'); setSubnetForm({ site: '', lan: '', vlan: '60', dhcp: '' }); }} className="mt-2 px-3 py-2 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add Remote Subnet</button><div className="flex flex-wrap gap-2 mt-2">{subnets.map((s, i) => <span key={i} className="text-[12px] bg-[var(--surface)] border border-[var(--line)] rounded-full px-3 py-1.5">{s.site} - {s.lan} - VLAN {s.vlan}</span>)}</div></div><div><h3 className="font-semibold text-[14px]">VLAN / Interfaces - BGP {bgpOn ? 'Established' : 'Down'} - OSPF {ospfOn ? 'Full' : 'Down'}</h3><div className="mt-2 space-y-1">{ifaces.map((f, i) => <div key={i} className="flex justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 text-[12px]"><span>{f.name} - <span className="mono">{f.ip}</span> - MTU {f.mtu} - {f.status}</span><button onClick={() => setIfaces(p => p.map((x, j) => j === i ? { ...x, status: x.status === 'Up' ? 'Down' : 'Up' } : x))} className="underline">{f.status === 'Up' ? 'Down' : 'Up'}</button></div>)}</div><div className="flex gap-3 mt-2"><label className="flex items-center gap-2 text-[12px] cursor-pointer"><input type="checkbox" checked={bgpOn} onChange={e => setBgpOn(e.target.checked)} className="w-4 h-4 accent-cyan-400" /> BGP</label><label className="flex items-center gap-2 text-[12px] cursor-pointer"><input type="checkbox" checked={ospfOn} onChange={e => setOspfOn(e.target.checked)} className="w-4 h-4 accent-cyan-400" /> OSPF</label></div></div></div>
                  <div className="mt-4"><h3 className="font-semibold text-[14px]">Ping / Traceroute Tool</h3><div className="grid sm:grid-cols-3 gap-3 mt-2"><Field label="Source remote"><select value={pingSrc} onChange={e => setPingSrc(Number(e.target.value))}>{remotes.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field><Field label="Destination"><input className={inputCls()} value={pingDest} onChange={e => setPingDest(e.target.value)} placeholder="8.8.8.8" /></Field><div className="flex gap-2 items-end"><button onClick={runPing} className="px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Run Ping</button><button onClick={runTrace} className="px-4 py-2.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold">Traceroute</button></div></div>{pingResult && <p className="mono text-[12px] bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5 mt-3 [overflow-wrap:anywhere]">{pingResult}</p>}{traceResult.length > 0 && <div className="mt-3 space-y-1">{traceResult.map((h, i) => <div key={i} className="mono text-[12px] bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 [overflow-wrap:anywhere]">{h}</div>)}</div>}</div>
                </section>
              </div>
            )}

            {tab === 'iMonitor' && (
              <div className="space-y-4">
                <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {[['Network throughput', `${fmt(totalDown, 1)} / ${fmt(totalUp, 1)} Mbps`, 'Down / Up'], ['Remotes online', `${active} / 5`, `${availability}% availability`], ['Avg C/N', `${fmt(avgCN, 1)} dB`, `${platform} - ${platformReturnName(platform)}`], ['Avg latency', `${fmt(avgLat, 0)} ms`, `VNO filter: ${vnoFilter}`]].map(([k, v, s]) => <div key={k} className="card p-4"><div className="kpi-label">{k}</div><div className="mono text-[22px] font-bold mt-1 [overflow-wrap:anywhere]">{v}</div><div className="text-[12px] text-[var(--muted)] mt-1">{s}</div></div>)}
                </section>

                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[16px]">Inroute Group Analytics - {selectedIG}</h2><span className="mono text-[12px] text-[var(--muted)]">Burst traffic, actual capacity, available bandwidth</span></div>
                  <div className="grid sm:grid-cols-3 gap-3 mt-3">{inroutes.map(g => { const cap = g.sym * 4; const used = Math.round(cap * g.util / 100); return <div key={g.id} className={`bg-[var(--surface)] border rounded-xl p-3 ${selectedIG === g.id ? 'border-cyan-400/50' : 'border-[var(--line)]'}`}><button onClick={() => setSelectedIG(g.id)} className="text-left w-full"><div className="flex justify-between"><span className="font-semibold text-[13px]">{g.name}</span><span className="mono text-[11px] text-[var(--muted)]">{techLabel(g.tech, platform)}</span></div><div className="grid grid-cols-3 gap-2 mt-2 text-center"><div><div className="mono font-bold">{used}</div><div className="kpi-label">Used Mbps</div></div><div><div className="mono font-bold">{cap}</div><div className="kpi-label">Capacity</div></div><div><div className="mono font-bold text-emerald-300">{cap - used}</div><div className="kpi-label">Available</div></div></div><div className="h-2 bg-[var(--track)] rounded-full mt-2 overflow-hidden"><div className="h-full bg-gradient-to-r from-cyan-400 to-violet-400" style={{ width: `${g.util}%` }} /></div><div className="flex justify-between text-[11px] text-[var(--muted)] mt-1"><span>Symbol rate {g.sym} Msps</span><span>Util {g.util}%</span></div></button></div>; })}</div>
                  <div className="mt-4"><div className="flex justify-between text-[13px]"><span className="font-medium">ModCod composition</span><span className="mono text-[var(--muted)]">{platform === 'Dialog' && flexAcm ? 'FlexACM active' : 'ACM active'}</span></div><div className="flex gap-2 mt-2">{[['32APSK', remotes.filter(r => r.modcod === '32APSK').length], ['16APSK', remotes.filter(r => r.modcod === '16APSK').length], ['8PSK', remotes.filter(r => r.modcod === '8PSK').length], ['QPSK', remotes.filter(r => r.modcod === 'QPSK').length]].map(([label, count]) => <div key={label as string} className="flex-1 bg-[var(--surface)] border border-[var(--line)] rounded-lg p-2 text-center"><div className="mono font-bold">{count} / 5</div><div className="text-[11px] text-[var(--muted)]">{label}</div><div className="h-2 bg-[var(--track)] rounded-full mt-1 overflow-hidden"><div className="h-full bg-cyan-400" style={{ width: `${(Number(count) / 5) * 100}%` }} /></div></div>)} </div></div>
                  <div className="grid sm:grid-cols-5 gap-3 mt-4">{remotes.map(r => <div key={r.id}><div className="flex justify-between text-[12px]"><span>{r.name}</span><span className="mono">{slotAlloc[r.id] || 0} slots</span></div><input aria-label={`${r.name} slots`} type="range" min={0} max={16} value={slotAlloc[r.id] || 0} onChange={e => setSlotAlloc(p => ({ ...p, [r.id]: Number(e.target.value) }))} /></div>)}</div>
                  <div className="flex flex-wrap gap-2 mt-3"><button onClick={() => { setSlotAlloc({ 1: 7, 2: 7, 3: 6, 4: 6, 5: 6 }); addLog('TDMA auto allocate - slots balanced across 5 remotes', 'ok'); }} className="px-4 py-2 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Auto Allocate TDMA</button><button onClick={() => setCarrierMode(carrierMode === 'TDMA' ? 'SCPC' : 'TDMA')} className="px-4 py-2 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold">Mode: {carrierMode} - tap to switch</button><span className="text-[12px] text-[var(--muted)] self-center">Total assigned: {totalSlots} / 32 slots - {carrierMode === 'TDMA' ? 'Shared return carrier' : 'Dedicated carrier per remote'}</span></div>
                </section>

                <section className="card p-3 sm:p-4">
                  <div className="flex flex-wrap justify-between gap-2 items-center"><h2 className="font-bold text-[16px]">Network topology</h2><div className="flex gap-2 mono text-[11px]"><span className="px-2 py-1 rounded-full bg-emerald-400/10 text-emerald-300 border border-emerald-400/20">Good</span><span className="px-2 py-1 rounded-full bg-yellow-400/10 text-yellow-300 border border-yellow-400/20">Degraded</span><span className="px-2 py-1 rounded-full bg-red-400/10 text-red-300 border border-red-400/20">Poor / Off</span></div></div>
                  <p className="text-[12px] text-[var(--muted)] mt-1">Select a remote dish to open its detail. Packets travel Hub to satellite to remote.</p>
                  <svg viewBox="0 0 760 360" className="w-full h-auto mt-2 select-none" role="img" aria-label="Hub to satellite to five remote dishes topology">
                    <defs><linearGradient id="sky2" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={svgTheme.skyTop} /><stop offset="100%" stopColor={svgTheme.skyBot} /></linearGradient></defs>
                    <rect x="0" y="0" width="760" height="360" rx="12" fill="url(#sky2)" />
                    {Array.from({ length: 28 }).map((_, i) => <circle key={i} cx={(i * 173) % 740 + 12} cy={(i * 67) % 300 + 12} r={i % 4 === 0 ? 1.4 : 0.8} fill={svgTheme.star} opacity={0.35} />)}
                    <path d="M 95 270 C 220 180, 300 80, 380 72" fill="none" stroke={colorFor(avgCN, true)} strokeWidth="2.5" className="link-line" />
                    {remotes.map((r) => { const y = 42 + (r.id - 1) * 62; return <path key={r.id} d={`M 380 72 C 480 70, 560 ${y - 20}, 640 ${y}`} fill="none" stroke={colorFor(r.cn, r.power)} strokeWidth="2.5" className="link-line" />; })}
                    <circle r="4" fill={svgTheme.accent}><animateMotion dur="2.2s" repeatCount="indefinite" path="M 95 270 C 220 180, 300 80, 380 72" /></circle>
                    {remotes.filter(r => r.power).map(r => <circle key={r.id} r="3.5" fill={colorFor(r.cn, r.power)}><animateMotion dur="2.4s" repeatCount="indefinite" path={`M 380 72 C 480 70, 560 ${42 + (r.id - 1) * 62 - 20}, 640 ${42 + (r.id - 1) * 62}`} /></circle>)}
                    <g><rect x="18" y="238" width="152" height="86" rx="10" fill={svgTheme.panel} stroke={svgTheme.line} /><path d="M 48 300 Q 42 262 78 258 Q 108 262 100 296" fill={svgTheme.panel2} stroke={svgTheme.accent2} strokeWidth="2" /><line x1="78" y1="292" x2="78" y2="310" stroke={svgTheme.accent2} /><text x="108" y="266" fill={svgTheme.text} fontSize="12" fontWeight="700">HUB / GATEWAY</text><text x="108" y="282" fill={svgTheme.muted} fontSize="10">Abuja Teleport</text><text x="108" y="300" fill={svgTheme.accent} fontSize="10" fontFamily="monospace">Tx {hubTx}% - {fmt(freq, 2)} GHz</text></g>
                    <g><rect x="308" y="18" width="150" height="72" rx="12" fill={svgTheme.panel2} stroke={svgTheme.yellow} strokeWidth="1.5" /><rect x="268" y="42" width="40" height="14" rx="3" fill={svgTheme.wing} /><rect x="458" y="42" width="40" height="14" rx="3" fill={svgTheme.wing} /><text x="383" y="42" textAnchor="middle" fill={svgTheme.yellow} fontSize="12" fontWeight="700">{leo ? 'LEO SAT-1' : 'GEO SAT-1'}</text><text x="383" y="58" textAnchor="middle" fill={svgTheme.text} fontSize="10">{leo ? '550 km - RTT 42 ms' : '35,786 km - RTT 540 ms'}</text><text x="383" y="75" textAnchor="middle" fill={svgTheme.muted} fontSize="10" fontFamily="monospace">Bent-pipe - C/N {fmt(avgCN, 1)} dB</text></g>
                    {remotes.map((r) => { const y = 42 + (r.id - 1) * 62; const isSel = selectedId === r.id; return (<g key={r.id} onClick={() => setSelectedId(r.id)} style={{ cursor: 'pointer' }}><rect x="596" y={y - 22} width="146" height="44" rx="9" fill={isSel ? svgTheme.selected : svgTheme.panel} stroke={isSel ? svgTheme.accent : svgTheme.line} /><path d={`M 610 ${y + 14} Q 606 ${y - 8} 628 ${y - 10} Q 640 ${y - 4} 634 ${y + 12}`} fill={svgTheme.panel2} stroke={colorFor(r.cn, r.power)} strokeWidth="2" /><text x="648" y={y - 2} fill={svgTheme.text} fontSize="11" fontWeight="700">{r.name}</text><text x="648" y={y + 12} fill={colorFor(r.cn, r.power)} fontSize="10" fontFamily="monospace">{r.power ? `${r.state} - ${fmt(r.cn, 1)} dB` : 'OFF'}</text></g>); })}
                  </svg>
                  <div className="grid grid-cols-3 gap-2 mt-2 text-center"><div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg py-2"><div className="mono font-bold">{leo ? '42 ms' : '540 ms'}</div><div className="kpi-label">Round-trip delay</div></div><div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg py-2"><div className="mono font-bold">{fmt(avgCN, 1)} dB</div><div className="kpi-label">Avg C/N</div></div><div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg py-2"><div className="mono font-bold">{fmt(avgLat, 0)} ms</div><div className="kpi-label">Avg latency</div></div></div>
                </section>

                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[16px]">Selected remote - {selected.name}</h2><span className="mono text-[11px] px-2 py-1 rounded-full border" style={{ color: colorFor(selected.cn, selected.power), borderColor: colorFor(selected.cn, selected.power) + '55' }}>{selected.state}</span></div>
                  <div className="flex gap-1 mt-3">{STATES.map((s, i) => { const cur = STATES.indexOf(selected.state); const done = i < cur; const isCur = i === cur; return <div key={s} className="flex-1"><div className={`h-2 rounded-full ${isCur ? 'bg-[var(--accent)]' : done ? 'bg-emerald-400' : 'bg-[var(--range)]'}`} /><div className={`text-[8px] mt-1 leading-tight text-center ${isCur ? 'text-[var(--accent-text)] font-semibold' : 'text-[var(--muted2)]'}`}>{s}</div></div>; })}</div>
                  {selected.state in DUR && <><div className="h-2 bg-[var(--track)] rounded-full mt-3 overflow-hidden"><div className="h-full bg-cyan-400" style={{ width: `${selected.progress}%` }} /></div><p className="text-[12px] text-[var(--muted)] mt-1.5">{selected.state} - acquiring carrier and timing...</p></>}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3">{[['C/N', selected.power ? `${fmt(selected.cn, 1)} dB` : '0.0 dB'], ['Eb/No', selected.power ? `${fmt(selected.ebno, 1)} dB` : '0.0 dB'], ['ModCod', selected.power ? selected.modcod : 'None'], ['ACM / FlexACM', selected.acm && selected.power ? 'On' : 'Off'], ['Rx level', selected.power ? `${fmt(selected.rx, 1)} dBm` : '- dBm'], ['Tx power', selected.power ? `${fmt(selected.tx, 1)} dBm` : '- dBm'], ['Latency', selected.power ? `${selected.latency} ms` : '- ms'], ['Packet loss', `${fmt(selected.loss, 1)}%`], ['Down', `${fmt(selected.down, 1)} Mbps`], ['Up', `${fmt(selected.up, 1)} Mbps`], ['Data used', `${fmt(selected.data, 1)} MB`], ['Packets', selected.packets.toLocaleString()]].map(([k, v]) => <div key={k} className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-2.5"><div className="kpi-label">{k}</div><div className="mono text-[15px] font-semibold mt-0.5 [overflow-wrap:anywhere]">{v}</div></div>)}</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3"><button onClick={() => togglePower(selected.id)} className={`py-2.5 rounded-lg text-[13px] font-semibold border ${selected.power ? 'bg-red-400/10 text-red-300 border-red-400/30' : 'bg-emerald-400/10 text-emerald-300 border-emerald-400/30'}`}>{selected.power ? 'Power Off' : 'Power On'}</button><button onClick={() => reboot(selected.id)} className="py-2.5 rounded-lg text-[13px] font-semibold bg-[var(--panel)] border border-[var(--line)]">Reboot</button><button onClick={() => toggleTraffic(selected.id)} disabled={!selected.power || !['IN NETWORK', 'TRAFFIC'].includes(selected.state)} className="py-2.5 rounded-lg text-[13px] font-semibold bg-cyan-400 text-black disabled:opacity-40 disabled:text-[var(--muted)] disabled:bg-[var(--track)]">{selected.traffic ? 'Stop Traffic' : 'Start Traffic'}</button><button onClick={() => setSelectedId((selected.id % 5) + 1)} className="py-2.5 rounded-lg text-[13px] font-semibold bg-[var(--panel)] border border-[var(--line)]">Next Remote</button></div>
                  <div className="mt-3"><div className="flex justify-between text-[13px]"><span className="font-medium">Hub Tx power</span><span className="mono text-[var(--accent-text)]">{hubTx} %</span></div><input aria-label="Hub Tx power" type="range" min={20} max={100} value={hubTx} onChange={e => setHubTx(Number(e.target.value))} /></div>
                  <div className="grid sm:grid-cols-3 gap-3 mt-3"><div><div className="flex justify-between text-[13px]"><span className="font-medium">Rain fade</span><span className="mono text-yellow-300">{fmt(rain, 1)} dB</span></div><input aria-label="Rain fade" type="range" min={0} max={20} step={0.1} value={rain} onChange={e => setRain(Number(e.target.value))} /><p className="text-[12px] text-[var(--muted)] mt-1">High rain drops C/N, ACM steps down, then links re-acquire.</p></div><div className="space-y-2"><label className="flex items-center justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5 text-[13px] cursor-pointer"><span>Interference</span><input type="checkbox" checked={interference} onChange={e => setInterference(e.target.checked)} className="w-4 h-4 accent-cyan-400" /></label><label className="flex items-center justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5 text-[13px] cursor-pointer"><span>Congestion</span><input type="checkbox" checked={congestion} onChange={e => setCongestion(e.target.checked)} className="w-4 h-4 accent-cyan-400" /></label></div><div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3"><div className="text-[13px] font-medium">Symbol rate</div><div className="mono text-lg font-semibold">{symbolRate} Msps</div><input aria-label="Symbol rate" type="range" min={10} max={45} value={symbolRate} onChange={e => setSymbolRate(Number(e.target.value))} /></div></div>
                </section>

                <section className="card overflow-hidden">
                  <div className="p-4 pb-0 flex flex-wrap justify-between gap-2 items-center"><h2 className="font-bold text-[17px]">Remotes - iMonitor</h2><div className="flex gap-2"><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search remote or site" className={`${inputCls()} !w-[200px]`} /><select value={sortKey} onChange={e => setSortKey(e.target.value as typeof sortKey)} className="!w-[150px]"><option value="name">Sort: Name</option><option value="cn">Sort: C/N</option><option value="latency">Sort: Latency</option><option value="down">Sort: Down</option><option value="loss">Sort: Loss</option></select><button onClick={() => setSortDir(d => d === 1 ? -1 : 1)} className="px-3 py-2 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px]">{sortDir === 1 ? 'Asc' : 'Desc'}</button></div></div>
                  <p className="px-4 text-[12px] text-[var(--muted)] mt-1">Click a column header row to select a remote. Click a row to drill down. VNO filter: {vnoFilter} - showing {sortedRemotes.length} remotes.</p>
                  <div className="overflow-x-auto mt-3"><table className="w-full min-w-[1080px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] text-[11px] uppercase"><th className="px-3 py-2">Remote</th><th className="px-3 py-2">State</th><th className="px-3 py-2">Uptime</th><th className="px-3 py-2">C/N</th><th className="px-3 py-2">Eb/No</th><th className="px-3 py-2">ModCod</th><th className="px-3 py-2">Tx Power</th><th className="px-3 py-2">Rx Level</th><th className="px-3 py-2">Latency</th><th className="px-3 py-2">Loss</th><th className="px-3 py-2">Down / Up</th><th className="px-3 py-2">Data</th><th className="px-3 py-2">Alarms</th><th className="px-3 py-2">Traffic</th></tr></thead><tbody>{sortedRemotes.map(r => <tr key={r.id} onClick={() => setSelectedId(r.id)} className={`border-b border-[var(--line)] cursor-pointer hover:bg-[var(--panel2)] ${selectedId === r.id ? 'bg-[var(--row-selected)]' : ''}`}><td className="px-3 py-2.5 font-semibold whitespace-nowrap">{r.name}<div className="text-[11px] text-[var(--muted)] font-normal">{r.vno} - {r.site}</div></td><td className="px-3 py-2.5"><span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full shrink-0" style={{ background: colorFor(r.cn, r.power) }} />{r.state}</span></td><td className="px-3 py-2.5 mono whitespace-nowrap">{r.uptime}</td><td className="px-3 py-2.5 mono" style={{ color: colorFor(r.cn, r.power) }}>{r.power ? `${fmt(r.cn, 1)} dB` : '-'}</td><td className="px-3 py-2.5 mono">{r.power ? `${fmt(r.ebno, 1)} dB` : '-'}</td><td className="px-3 py-2.5 mono">{r.power ? r.modcod : 'None'}</td><td className="px-3 py-2.5 mono">{r.power ? `${fmt(r.tx, 1)} dBm` : '-'}</td><td className="px-3 py-2.5 mono">{r.power ? `${fmt(r.rx, 1)} dBm` : '-'}</td><td className="px-3 py-2.5 mono">{r.power ? `${r.latency} ms` : '-'}</td><td className="px-3 py-2.5 mono">{fmt(r.loss, 1)}%</td><td className="px-3 py-2.5 mono whitespace-nowrap">{fmt(r.down, 1)} / {fmt(r.up, 1)}</td><td className="px-3 py-2.5 mono">{fmt(r.data, 1)} MB</td><td className="px-3 py-2.5 mono">{r.alarms + (r.cn < 8 && r.power ? 1 : 0)}</td><td className="px-3 py-2.5"><button onClick={e => { e.stopPropagation(); toggleTraffic(r.id); }} className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border ${r.traffic ? 'bg-emerald-400/15 text-emerald-300 border-emerald-400/30' : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--line)]'}`}>{r.traffic ? 'On' : 'Off'}</button></td></tr>)}</tbody></table></div>
                </section>

                <section className="grid md:grid-cols-3 gap-4"><Chart title="Hub total throughput - downlink" data={hubHistory} color="#22d3ee" unit="Mbps" max={60} /><Chart title={`Latency - ${selected.name}`} data={latHistory} color="#facc15" unit="ms" max={800} /><Chart title={`C/N - ${selected.name}`} data={cnHistory} color="#22c55e" unit="dB" max={18} /></section>

                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[16px]">Alarms - drill down</h2><button onClick={() => setTab('NMS / Alarms')} className="text-[13px] underline text-[var(--accent-text)]">Open NMS / Alarms</button></div>
                  <div className="space-y-2 mt-3">{alarms.slice(0, 4).map((a, i) => <button key={i} onClick={() => { setSelectedAlarm(a.title); const match = remotes.find(r => a.title.startsWith(r.name)); if (match) setSelectedId(match.id); setNotice(`Drill-down: ${a.title} - ${a.detail}`); }} className="w-full text-left flex gap-3 bg-[var(--surface)] border border-[var(--line)] rounded-xl p-3"><span className="w-2.5 rounded-full shrink-0" style={{ background: sevColor(a.sev) }} /><span className="flex-1 min-w-0"><span className="font-semibold text-[13px]">{a.title}</span><span className="text-[12px] text-[var(--muted)] block [overflow-wrap:anywhere]">{a.detail}</span></span><span className="mono text-[11px] text-[var(--muted2)]">{a.time}</span></button>)}</div>
                  {selectedAlarm && <p className="text-[12px] text-[var(--accent-text)] mt-2">Selected alarm: {selectedAlarm} - showing {selected.name} detail above.</p>}
                </section>

                <section className="card p-4">
                  <h2 className="font-bold text-[16px]">QoS, PEP and Traffic</h2>
                  <div className="overflow-x-auto mt-3"><table className="w-full min-w-[760px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">Remote</th><th className="px-3 py-2">CIR</th><th className="px-3 py-2">MIR</th><th className="px-3 py-2">Priority</th><th className="px-3 py-2">Queue</th><th className="px-3 py-2">Shaping</th><th className="px-3 py-2">Live Down</th></tr></thead><tbody>{qos.map(q => { const live = remotes.find(r => r.id === q.id); return <tr key={q.id} className="border-b border-[var(--line)]"><td className="px-3 py-2.5 font-semibold">{q.remote}</td><td className="px-3 py-2.5"><div className="flex items-center gap-2"><input aria-label={`${q.remote} CIR`} type="range" min={1} max={15} value={q.cir} onChange={e => setQos(p => p.map(x => x.id === q.id ? { ...x, cir: Number(e.target.value) } : x))} className="!w-24" /><span className="mono">{q.cir}</span></div></td><td className="px-3 py-2.5"><div className="flex items-center gap-2"><input aria-label={`${q.remote} MIR`} type="range" min={5} max={30} value={q.mir} onChange={e => setQos(p => p.map(x => x.id === q.id ? { ...x, mir: Number(e.target.value) } : x))} className="!w-24" /><span className="mono">{q.mir}</span></div></td><td className="px-3 py-2.5"><select value={q.priority} onChange={e => setQos(p => p.map(x => x.id === q.id ? { ...x, priority: e.target.value as Qos['priority'] } : x))} className="!w-[110px]"><option>High</option><option>Medium</option><option>Low</option></select></td><td className="px-3 py-2.5">{q.queue}</td><td className="px-3 py-2.5"><button onClick={() => setQos(p => p.map(x => x.id === q.id ? { ...x, shaping: !x.shaping } : x))} className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${q.shaping ? 'bg-emerald-400/15 text-emerald-300' : 'bg-[var(--surface)] text-[var(--muted)] border border-[var(--line)]'}`}>{q.shaping ? 'On' : 'Off'}</button></td><td className="px-3 py-2.5 mono">{live ? fmt(live.down, 1) : '-'} Mbps</td></tr>; })}</tbody></table></div>
                  <div className="grid sm:grid-cols-3 gap-3 mt-3"><div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3"><div className="flex justify-between"><span className="font-semibold text-[13px]">TCP Acceleration / PEP</span><span>{pepOn ? 'On' : 'Off'}</span></div><p className="text-[12px] text-[var(--muted)] mt-1">Sessions {pepOn ? pepSessions : 0} - Gain {pepOn ? '38%' : '0%'}</p><button onClick={() => { setPepOn(p => !p); addLog(`PEP ${!pepOn ? 'enabled' : 'disabled'}`, 'info'); }} className="mt-2 px-3 py-2 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px]">Toggle PEP</button></div><div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3"><div className="font-semibold text-[13px]">Application traffic</div><p className="text-[12px] text-[var(--muted)] mt-1">Jitter {jitter} ms - Loss sensitivity {fmt(appLoss, 1)}% - {Object.values(trafficApps).filter(Boolean).length} / 5 apps</p><div className="flex flex-wrap gap-1.5 mt-2">{(Object.keys(trafficApps) as (keyof typeof trafficApps)[]).map(k => <button key={k} onClick={() => setTrafficApps(p => ({ ...p, [k]: !p[k] }))} className={`px-2 py-1 rounded-full text-[11px] ${trafficApps[k] ? 'bg-cyan-400 text-black' : 'bg-[var(--panel)] border border-[var(--line)]'}`}>{k}</button>)}</div></div><div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3"><div className="font-semibold text-[13px]">Firewall / ACL</div><div className="mt-1 space-y-1 text-[12px]">{fwRules.map((r, i) => <div key={i} className="flex justify-between"><span>{r.rule} - {r.port}</span><button onClick={() => setFwRules(p => p.map((x, j) => j === i ? { ...x, action: x.action === 'Allow' ? 'Deny' : 'Allow' } : x))} className="underline">{r.action}</button></div>)}</div><div className="grid grid-cols-2 gap-2 mt-2"><Field label="Rule"><input className={inputCls()} value={fwForm.rule} onChange={e => setFwForm({ ...fwForm, rule: e.target.value })} placeholder="Allow SSH" /></Field><Field label="Port"><input className={inputCls()} value={fwForm.port} onChange={e => setFwForm({ ...fwForm, port: e.target.value })} placeholder="22" /></Field></div><button onClick={() => { if (!fwForm.rule) { setNotice('Enter a firewall rule name.'); return; } const r = { ...fwForm, src: fwForm.src || '192.168.0.0/16', dst: fwForm.dst || '10.100.0.0/24' }; setFwRules(p => [...p, r]); persist('firewall', r); setFwForm({ rule: '', src: '', dst: '', port: '', action: 'Allow' }); }} className="mt-2 px-3 py-2 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add Rule</button></div></div>
                </section>

                <section className="card p-4"><h2 className="font-bold text-[16px]">Spectrum View</h2><canvas ref={spectrumRef} width={560} height={175} className="w-full h-[175px] mt-3 rounded-lg" aria-label="Spectrum view of carriers" /></section>
              </div>
            )}

            {tab === 'iSite' && (
              <div className="space-y-4">
                {configToast && <div className="bg-emerald-400/10 border border-emerald-400/30 text-emerald-300 text-[13px] px-4 py-2.5 rounded-xl">{configToast}</div>}
                <CommissionWizard
                  platform={platform}
                  remotes={remotes}
                  selected={selected}
                  selectedId={selectedId}
                  onSelectRemote={(id) => {
                    setSelectedId(id);
                    setSatLocked(false);
                    setHubConfirmed(false);
                    setPeakPoleConfirmed(false);
                    setCommissionDone(false);
                  }}
                  terminals={terminals}
                  boundTerminalId={boundTerminalId}
                  onBindTerminal={setBoundTerminalId}
                  onConfirmTerminal={confirmTerminal}
                  terminalBound={terminalBound}
                  selectedVsatKitId={selectedVsatKitId}
                  onSelectVsatKit={applyVsatKit}
                  cfg={cfg}
                  onUpdateCfg={updateCfg}
                  modelApplied={modelApplied}
                  onApplyModel={applyModel}
                  rfChainApplied={rfChainApplied}
                  onApplyRfChain={applyRfChain}
                  phase={commissionPhase}
                  onPhase={setCommissionPhase}
                  selectedSatId={selectedSatId}
                  onSelectSat={(id) => {
                    setSelectedSatId(id);
                    setSatLocked(false);
                    const t = SAT_TARGETS.find((s) => s.id === id);
                    if (t) {
                      setAz(t.targetAz - 6.5);
                      setEl(Math.max(5, t.targetEl - 4.2));
                      setPol(t.targetPol - 8);
                    }
                  }}
                  satTarget={satTarget}
                  az={az}
                  el={el}
                  pol={pol}
                  onAz={setAz}
                  onEl={setEl}
                  onPol={setPol}
                  lockScore={lockScore}
                  peakQuality={peakQuality}
                  isolation={isolation}
                  satLocked={satLocked}
                  onLockSatellite={lockSatellite}
                  hubTx={hubTx}
                  onHubTx={setHubTx}
                  rfEnabled={rfEnabled}
                  onRfEnabled={setRfEnabled}
                  onTogglePower={() => togglePower(selected.id)}
                  hubReady={hubReady}
                  onConfirmHub={confirmHub}
                  hubConfirmed={hubConfirmed}
                  peakOk={peakOk}
                  poleOk={poleOk}
                  onConfirmPeakPole={confirmPeakPole}
                  peakPoleConfirmed={peakPoleConfirmed}
                  carrierId={carrierId}
                  onCarrierId={setCarrierId}
                  compressionResult={compressionResult}
                  logonResult={logonResult}
                  onRunCompression={runCompression}
                  onRunLogon={runLogonTest}
                  commissionRunning={commissionRunning}
                  commissionStep={commissionStep}
                  commissionDone={commissionDone}
                  onStartCommission={startCommission}
                  onResetCommission={() => resetCommissionWorkflow()}
                  progressPct={progressPct}
                  unlockedThrough={unlockedThrough}
                  onOpenPointingWorkbench={(mode) => {
                    setPointingMode(mode);
                    setPointingModalOpen(true);
                  }}
                />

                <VsatPointingModal
                  open={pointingModalOpen}
                  onClose={() => setPointingModalOpen(false)}
                  mode={pointingMode}
                  onMode={setPointingMode}
                  remote={selected}
                  cfg={cfg}
                  carrierId={carrierId}
                  rain={rain}
                  onRain={setRain}
                  satTarget={satTarget}
                  satellites={SAT_TARGETS}
                  selectedSatId={selectedSatId}
                  onSelectSat={(id) => {
                    setSelectedSatId(id);
                    setSatLocked(false);
                    const t = SAT_TARGETS.find((s) => s.id === id);
                    if (t) {
                      setAz(t.targetAz - 6.5);
                      setEl(Math.max(5, t.targetEl - 4.2));
                      setPol(t.targetPol - 8);
                    }
                  }}
                  az={az}
                  el={el}
                  pol={pol}
                  onAz={setAz}
                  onEl={setEl}
                  onPol={setPol}
                  lockScore={lockScore}
                  peakQuality={peakQuality}
                  isolation={isolation}
                  satLocked={satLocked}
                  peakOk={peakOk}
                  poleOk={poleOk}
                  peakPoleConfirmed={peakPoleConfirmed}
                  modemPower={selected.power}
                  onTogglePower={() => togglePower(selected.id)}
                  onLockSatellite={lockSatellite}
                  onConfirmPeakPole={confirmPeakPole}
                />

                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2 items-center">
                    <h2 className="font-bold text-[16px]">Modem local access · Web GUI</h2>
                    <button
                      type="button"
                      onClick={() => {
                        setPointingMode(satLocked ? 'peak' : 'acquire');
                        setPointingModalOpen(true);
                      }}
                      className="px-3 py-2 rounded-lg bg-cyan-400 text-black text-[12px] font-semibold"
                    >
                      Open VSAT pointing
                    </button>
                  </div>
                  <div className="flex gap-2 mt-3">{(['Status', 'Config', 'Diagnostics'] as const).map(t => <button key={t} onClick={() => setWebGuiTab(t)} className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold border ${webGuiTab === t ? 'bg-cyan-400 text-black' : 'bg-[var(--panel)] border-[var(--line)]'}`}>{t}</button>)}</div>
                  {webGuiTab === 'Status' && <div className="grid sm:grid-cols-3 gap-3 mt-3">{[['State', selected.state], ['C/N', `${fmt(selected.cn, 1)} dB`], ['ModCod', selected.modcod], ['Latency', `${selected.latency} ms`], ['Down / Up', `${fmt(selected.down, 1)} / ${fmt(selected.up, 1)} Mbps`], ['Carrier ID', carrierId], ['Satellite', satTarget?.name ?? '—'], ['RF', rfEnabled ? 'Enabled' : 'Disabled']].map(([k, v]) => <div key={k} className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3"><div className="kpi-label">{k}</div><div className="mono font-semibold mt-1">{v}</div></div>)}</div>}
                  {webGuiTab === 'Config' && (
                    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
                      <Field label="Modem model"><select value={cfg.model} onChange={e => updateCfg('model', e.target.value)}>{MODEMS[platform].map(m => <option key={m}>{m}</option>)}</select></Field>
                      <Field label="Serial"><input className={inputCls()} value={cfg.serial} onChange={e => updateCfg('serial', e.target.value)} /></Field>
                      <Field label="Software"><input className={inputCls()} value={cfg.sw} onChange={e => updateCfg('sw', e.target.value)} /></Field>
                      <Field label="Tx frequency GHz"><input className={inputCls()} value={cfg.txFreq} onChange={e => updateCfg('txFreq', e.target.value)} /></Field>
                      <Field label="Rx frequency GHz"><input className={inputCls()} value={cfg.rxFreq} onChange={e => updateCfg('rxFreq', e.target.value)} /></Field>
                      <Field label="RF band">
                        <select
                          value={cfg.band || 'Ku'}
                          onChange={(e) => {
                            const next = e.target.value as RfBand;
                            const kit = vsatKitByDishBand(cfg.dish, next);
                            if (kit) {
                              applyVsatKit(kit.id);
                              return;
                            }
                            updateCfg('band', next);
                            const bucs = BUC_OPTIONS_BY_BAND[next];
                            const lnbs = LNB_OPTIONS_BY_BAND[next];
                            if (!(bucs as readonly string[]).includes(cfg.buc)) updateCfg('buc', bucs[0]);
                            if (!lnbs.some((l) => l.value === cfg.lnb)) updateCfg('lnb', lnbs[0].value);
                          }}
                        >
                          {BAND_OPTIONS.map((b) => <option key={b} value={b}>{b}-band</option>)}
                        </select>
                      </Field>
                      <Field label="Virtual VSAT kit">
                        <select
                          value={cfg.vsatKitId || ''}
                          onChange={(e) => {
                            if (e.target.value) applyVsatKit(e.target.value);
                          }}
                        >
                          <option value="">Custom / kit…</option>
                          {VSAT_KITS.map((k) => (
                            <option key={k.id} value={k.id}>{k.name}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="BUC">
                        <select value={cfg.buc} onChange={e => updateCfg('buc', e.target.value)}>
                          {BUC_OPTIONS_BY_BAND[(cfg.band === 'C' ? 'C' : 'Ku') as RfBand].map((b) => (
                            <option key={b} value={b}>{b} {cfg.band || 'Ku'}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="LNB LO">
                        <select value={cfg.lnb} onChange={e => updateCfg('lnb', e.target.value)}>
                          {LNB_OPTIONS_BY_BAND[(cfg.band === 'C' ? 'C' : 'Ku') as RfBand].map((l) => (
                            <option key={l.value} value={l.value}>{l.label}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Dish (m)">
                        <select
                          value={cfg.dish}
                          onChange={(e) => {
                            const dish = e.target.value;
                            const kit = vsatKitByDishBand(dish, cfg.band || 'Ku');
                            if (kit) applyVsatKit(kit.id);
                            else updateCfg('dish', dish);
                          }}
                        >
                          {DISH_OPTIONS.map((d) => (
                            <option key={d} value={d}>{d} m</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Polarization"><select value={cfg.pol} onChange={e => updateCfg('pol', e.target.value)}><option value="H">Horizontal (H)</option><option value="V">Vertical (V)</option></select></Field>
                      <Field label="Installer"><input className={inputCls()} value={cfg.installer} onChange={e => updateCfg('installer', e.target.value)} /></Field>
                    </div>
                  )}
                  {webGuiTab === 'Diagnostics' && <div className="mt-3 space-y-2 text-[13px]"><p className="bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2">Diagnostics: Rx {fmt(selected.rx, 1)} dBm - Tx {fmt(selected.tx, 1)} dBm - Loss {fmt(selected.loss, 1)}% - Packets {selected.packets.toLocaleString()}</p><p className="bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2">VSAT: {cfg.dish} m {cfg.band || 'Ku'}-band · Pol {cfg.pol} · BUC {cfg.buc} · LNB LO {cfg.lnb} GHz · GPS {cfg.lat}, {cfg.lon}</p>{crossPolResult && <p className="bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2">{crossPolResult}</p>}</div>}
                  <div className="flex flex-wrap gap-2 mt-3"><button onClick={applyModemConfig} className="px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Apply Config</button><button onClick={() => reboot(selected.id)} className="px-4 py-2.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px]">Reboot Modem</button><button onClick={() => { if (fwUpgrading) return; setFwUpgrading(true); setFwProgress(0); addLog(`Firmware upgrade started for ${selected.name} to 4.3.0`, 'warn'); }} className="px-4 py-2.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px]">{fwUpgrading ? 'Upgrading...' : 'Firmware Upgrade'}</button></div>
                  <div className="mt-3"><div className="flex justify-between text-[12px]"><span>Firmware {fwVersion} - Latest 4.3.0 - Progress {fwProgress}%</span><label className="flex items-center gap-2 cursor-pointer"><span>Revision Server auto-upgrade when back in network</span><input type="checkbox" checked={autoUpgrade} onChange={e => { setAutoUpgrade(e.target.checked); addLog(`Revision Server auto-upgrade ${e.target.checked ? 'enabled' : 'disabled'}`, 'info'); }} className="w-4 h-4 accent-cyan-400" /></label></div><div className="h-2.5 bg-[var(--track)] rounded-full mt-1.5 overflow-hidden"><div className="h-full bg-emerald-400" style={{ width: `${fwProgress}%` }} /></div><p className="text-[12px] text-[var(--muted)] mt-2">Revision Server (iBuilder): {autoUpgrade ? 'Remotes auto-upgrade to 4.3.0 when they return to IN NETWORK.' : 'Auto-upgrade off - manual upgrade only.'}</p></div>
                  <div className="mt-4"><h3 className="font-semibold text-[14px]">Config Templates</h3><div className="flex flex-wrap gap-2 mt-2">{templates.map(t => <span key={t.name} className="text-[12px] bg-[var(--surface)] border border-[var(--line)] rounded-full px-3 py-1.5">{t.name} - {t.model} - {t.detail}</span>)}</div><div className="grid sm:grid-cols-2 gap-3 mt-3"><Field label="New template name"><input className={inputCls()} value={templateName} onChange={e => setTemplateName(e.target.value)} placeholder="e.g. Standard 1.2m" /></Field><Field label="Load template"><select value={selectedTemplate} onChange={e => setSelectedTemplate(e.target.value)}><option value="">Choose template</option>{templates.map(t => <option key={t.name} value={t.name}>{t.name}</option>)}</select></Field></div><div className="flex gap-2 mt-3"><button onClick={saveTemplate} className="px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Save as Template</button><button onClick={loadTemplate} className="px-4 py-2.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold">Load Template</button></div></div>
                </section>
              </div>
            )}

            {tab === 'Pulse Dashboard' && (
              <div className="space-y-4">
                <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {[['Total remotes online', `${active} / 5`, `${availability}% availability`], ['Network availability', `${availability}%`, '5 remotes monitored'], ['Total throughput', `${fmt(totalDown, 1)} Mbps`, `Up ${fmt(totalUp, 1)} Mbps`], ['Active alarms', `${alarms.filter(a => a.sev !== 'OK').length}`, 'See NMS / Alarms']].map(([k, v, s]) => <div key={k} className="card p-4"><div className="kpi-label">{k}</div><div className="mono text-[24px] font-bold mt-1 [overflow-wrap:anywhere]">{v}</div><div className="text-[12px] text-[var(--muted)] mt-1">{s}</div></div>)}
                </section>
                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[17px]">Bandwidth Utilization Gauge</h2><span className="mono text-[12px] text-[var(--muted)]">Velocity / Pulse - {platformReturnName(platform)}</span></div>
                  <div className="mt-3"><div className="flex justify-between text-[13px]"><span>Forward link used</span><span className="mono">{fmt(totalDown, 1)} / 100 Mbps - {Math.round(totalDown)}%</span></div><div className="h-4 bg-[var(--track)] rounded-full mt-1.5 overflow-hidden"><div className="h-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-violet-400 transition-all" style={{ width: `${Math.min(100, totalDown)}%` }} /></div><div className="flex justify-between mono text-[10px] text-[var(--muted2)] mt-1"><span>0</span><span>50</span><span>100 Mbps</span></div></div>
                  <div className="grid sm:grid-cols-3 gap-3 mt-3">{inroutes.map(g => <div key={g.id} className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3"><div className="flex justify-between text-[13px]"><span className="font-semibold">{g.name}</span><span className="mono">{g.util}%</span></div><div className="h-2 bg-[var(--track)] rounded-full mt-2 overflow-hidden"><div className="h-full bg-cyan-400" style={{ width: `${g.util}%` }} /></div><p className="text-[12px] text-[var(--muted)] mt-1">{techLabel(g.tech, platform)} - {g.remotes}</p></div>)}</div>
                </section>
                <div className="grid lg:grid-cols-2 gap-4">
                  <section className="card p-4"><h2 className="font-bold text-[16px]">Top Talkers</h2><div className="mt-3 space-y-2">{topTalkers.map((r, i) => <div key={r.id} className="flex items-center gap-3 bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5"><span className="mono font-bold w-6">{i + 1}</span><span className="flex-1 min-w-0"><span className="font-semibold text-[13px] block truncate">{r.name}</span><span className="text-[12px] text-[var(--muted)]">{r.vno} - {fmt(r.down, 1)} Mbps down</span></span><button onClick={() => { setSelectedId(r.id); setTab('iMonitor'); }} className="text-[12px] underline text-[var(--accent-text)] shrink-0">View</button></div>)}</div><div className="mt-3"><div className="font-semibold text-[13px]">All remotes by downlink</div>{[...remotes].sort((a, b) => b.down - a.down).map(r => <div key={r.id} className="flex justify-between text-[12px] mt-1.5"><span>{r.name}</span><span className="mono">{fmt(r.down, 1)} Mbps</span></div>)}</div></section>
                  <section className="card p-4">
                    <h2 className="font-bold text-[16px]">Network coverage map</h2>
                    <p className="text-[12px] text-[var(--muted)] mt-1">Live site map — click a terminal to open iMonitor detail.</p>
                    <div className="mt-3">
                      <SiteCoverageMap
                        remotes={remotes}
                        selectedId={selectedId}
                        onSelect={(id) => {
                          setSelectedId(id);
                          setTab('iMonitor');
                        }}
                      />
                    </div>
                    <div className="mt-3 space-y-2">
                      {remotes.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setSelectedId(r.id);
                            setTab('iMonitor');
                          }}
                          className="w-full text-left flex gap-3 bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5"
                        >
                          <span className="w-2.5 h-2.5 rounded-full mt-1 shrink-0" style={{ background: colorFor(r.cn, r.power) }} />
                          <span className="flex-1 min-w-0">
                            <span className="font-semibold text-[13px] block">{r.name}</span>
                            <span className="text-[12px] text-[var(--muted)] block [overflow-wrap:anywhere]">
                              {r.site} - {r.vno}
                            </span>
                          </span>
                          <span className="mono text-[12px] shrink-0">{fmt(r.cn, 1)} dB</span>
                        </button>
                      ))}
                    </div>
                  </section>
                </div>
                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[16px]">OSS / BSS API - Northbound Interface</h2><span className={`mono text-[12px] px-2 py-1 rounded-full ${northbound ? 'bg-emerald-400/15 text-emerald-300' : 'bg-red-400/10 text-red-300'}`}>{northbound ? 'Northbound UP' : 'Northbound DOWN'}</span></div>
                  <p className="text-[12px] text-[var(--muted)] mt-1">Simulated northbound endpoints — responses are generated from live trainer state (no external network).</p>
                  <div className="grid sm:grid-cols-2 gap-2 mt-3 text-[12px]">{[['GET /api/v1/remotes', 'List remotes'], ['GET /api/v1/alarms', 'List alarms'], ['POST /api/v1/remotes/{id}/reboot', 'Reboot remote'], ['GET /api/v1/throughput', 'Throughput series']].map(([ep, desc]) => <button key={ep} onClick={() => { setApiTestResult(`Mock API test: ${ep} - 200 OK - ${desc} - ${remotes.length} remotes, ${alarms.length} alarms.`); addLog(`OSS/BSS API test: ${ep} - 200 OK`, 'info'); }} className="text-left bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5"><span className="mono font-semibold block">{ep}</span><span className="text-[var(--muted)]">{desc} - tap to test</span></button>)}</div>
                  <div className="flex flex-wrap gap-2 mt-3 items-center"><button onClick={() => setApiKeyVisible(v => !v)} className="px-3 py-2 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold">{apiKeyVisible ? 'Hide API key' : 'Show API key'}</button><span className="mono text-[12px] bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 [overflow-wrap:anywhere]">{apiKeyVisible ? 'sathub-demo-key-7f3a-9c2e' : '••••••••••••••••'}</span><button onClick={() => { setNorthbound(n => !n); addLog(`Northbound interface ${!northbound ? 'up' : 'down'}`, 'warn'); }} className="px-3 py-2 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold">Toggle Northbound</button></div>
                  {apiTestResult && <p className="mono text-[12px] bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5 mt-3 [overflow-wrap:anywhere]">{apiTestResult}</p>}
                </section>
                <section className="grid md:grid-cols-2 gap-4"><Chart title="Hub throughput - Pulse" data={hubHistory} color="#22d3ee" unit="Mbps" max={60} /><Chart title="Latency - Pulse" data={latHistory} color="#facc15" unit="ms" max={800} /></section>
              </div>
            )}

            {tab === 'NMS / Alarms' && (
              <div className="space-y-4">
                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[17px]">NMS Alarms - Lifecycle</h2><span className="mono text-[12px] px-2 py-1 rounded-full bg-[var(--surface)] border border-[var(--line)]">{alarms.filter(a => a.sev !== 'OK').length} active - {ackAlarms.size} acknowledged</span></div>
                  <div className="flex flex-wrap gap-2 mt-2 text-[12px]"><span className="px-2 py-1 rounded-full bg-[var(--surface)] border border-[var(--line)]">New: {alarms.filter(a => !ackAlarms.has(a.title)).length}</span><span className="px-2 py-1 rounded-full bg-[var(--surface)] border border-[var(--line)]">Acknowledged: {ackAlarms.size}</span><span className="px-2 py-1 rounded-full bg-[var(--surface)] border border-[var(--line)]">Cleared: {clearedAlarms.size}</span></div>
                  <div className="space-y-2.5 mt-3">{alarms.map((a, i) => <div key={i} className="flex gap-3 bg-[var(--surface)] border border-[var(--line)] rounded-xl p-3"><span className="w-2.5 rounded-full shrink-0" style={{ background: sevColor(a.sev) }} /><div className="min-w-0 flex-1"><div className="flex flex-wrap gap-2 items-center"><span className="mono text-[10px] font-bold" style={{ color: sevColor(a.sev) }}>{a.sev}</span><span className="font-semibold text-[13px]">{a.title}</span><span className="mono text-[11px] text-[var(--muted2)]">{a.time}</span><span className="text-[11px] px-2 py-0.5 rounded-full bg-[var(--panel)] border border-[var(--line)]">{ackAlarms.has(a.title) ? 'Acknowledged' : 'New'}</span></div><p className="text-[12px] text-[var(--muted)] mt-0.5 [overflow-wrap:anywhere]">{a.detail}</p></div><div className="flex flex-col gap-1.5 shrink-0"><button onClick={() => { setAckAlarms(p => new Set(p).add(a.title)); addLog(`Alarm acknowledged: ${a.title}`, 'info'); }} className="px-2.5 py-1.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[12px] font-semibold">Acknowledge</button><button onClick={() => { const match = remotes.find(r => a.title.startsWith(r.name)); if (match) setSelectedId(match.id); setTab('iMonitor'); }} className="px-2.5 py-1.5 rounded-lg bg-[var(--accent-dim)] text-[var(--accent-text)] text-[12px] font-semibold">Drill down</button><button onClick={() => { setClearedAlarms(p => new Set(p).add(a.title)); addLog(`Alarm cleared: ${a.title}`, 'ok'); }} className="px-2.5 py-1.5 rounded-lg bg-red-400/10 border border-red-400/30 text-red-300 text-[12px] font-semibold">Clear</button></div></div>)}</div>
                  {alarms.length === 0 && <p className="text-[13px] text-[var(--muted)]">No alarms.</p>}
                  <button onClick={() => { setClearedAlarms(new Set()); setAckAlarms(new Set()); addLog('Alarm view reset - live alarms restored', 'info'); }} className="mt-3 px-3 py-2 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px]">Restore Live Alarms</button>
                </section>
                <div className="grid lg:grid-cols-2 gap-4">
                  <section className="card p-4"><h2 className="font-bold text-[16px]">SNMP</h2><div className="grid sm:grid-cols-2 gap-3 mt-3"><Field label="SNMP community"><input className={inputCls()} value={snmpCommunity} onChange={e => setSnmpCommunity(e.target.value)} /></Field><Field label="Trap destination"><input className={inputCls()} value={trapDest} onChange={e => setTrapDest(e.target.value)} /></Field></div><div className="mt-3"><div className="flex justify-between text-[13px]"><span>Poll interval</span><span className="mono">{pollInterval}s</span></div><input aria-label="Poll interval" type="range" min={5} max={120} value={pollInterval} onChange={e => setPollInterval(Number(e.target.value))} /></div><p className="text-[12px] text-[var(--muted)] mt-2">Last poll: {lastPoll} - 5 remotes, {remotes.filter(r => r.power).length} responding.</p><button onClick={() => { const t = new Date().toLocaleTimeString(); setLastPoll(t); addLog(`SNMP poll completed - community ${snmpCommunity}, trap dest ${trapDest}`, 'info'); }} className="mt-2 px-4 py-2 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Poll Now</button></section>
                                    <section className="card p-4"><h2 className="font-bold text-[16px]">Users / Roles</h2><p className="text-[12px] text-[var(--muted)] mt-1">Live classroom roster from Auth (not a separate fake NMS list).</p><div className="overflow-x-auto mt-3"><table className="w-full min-w-[380px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">User</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Last Active</th></tr></thead><tbody>{nmsUsers.map((u) => <tr key={u.id} className="border-b border-[var(--line)]"><td className="px-3 py-2 font-semibold">{u.name}<span className="mono text-[10px] text-[var(--muted2)] block">@{u.username}</span></td><td className="px-3 py-2">{u.role}</td><td className="px-3 py-2 text-[var(--muted)]">{u.last}</td></tr>)}</tbody></table></div><div className="grid sm:grid-cols-2 gap-2 mt-3"><Field label="Username"><input className={inputCls()} value={userForm.username} onChange={e => setUserForm({ ...userForm, username: e.target.value })} placeholder="new.operator" /></Field><Field label="Full name"><input className={inputCls()} value={userForm.fullName} onChange={e => setUserForm({ ...userForm, fullName: e.target.value })} placeholder="New operator" /></Field><Field label="Password"><input className={inputCls()} type="password" value={userForm.password} onChange={e => setUserForm({ ...userForm, password: e.target.value })} /></Field><Field label="Role"><select value={userForm.role} onChange={e => setUserForm({ ...userForm, role: e.target.value as 'student' | 'faculty' })}><option value="student">Student Operator</option><option value="faculty">Admin (faculty)</option></select></Field></div><button onClick={async () => { if (await provisionClassroomUser(userForm)) setUserForm({ username: '', fullName: '', password: '', role: 'student' }); }} className="mt-3 px-4 py-2 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add classroom user</button></section>
                </div>
                <section className="card p-4"><h2 className="font-bold text-[16px]">Backup / Config</h2><p className="text-[13px] text-[var(--muted)] mt-1">Last backup: {lastBackup}</p><div className="flex flex-wrap gap-2 mt-3"><button onClick={exportConfig} className="px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Export Config</button><button onClick={doBackup} className="px-4 py-2.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold">Backup Now</button></div><div className="mt-4"><Field label="Import Config - paste JSON from Export Config"><textarea className={inputCls()} rows={4} value={importText} onChange={e => setImportText(e.target.value)} placeholder='{"modemConfigs": {...}, "ipAlloc": [...]}' /></Field><button onClick={doImport} className="mt-2 px-4 py-2 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold">Import Config</button>{importMsg && <p className="text-[12px] text-[var(--accent-text)] mt-2">{importMsg}</p>}</div><div className="mt-3"><label className="text-[12px] font-semibold text-[var(--muted)] block mb-1">Or upload exported JSON file</label><input type="file" accept="application/json,.json" className="text-[12px]" onChange={(e) => { const file = e.target.files?.[0]; if (!file) return; const reader = new FileReader(); reader.onload = () => { setImportText(String(reader.result || '')); setImportMsg(`Loaded ${file.name} — click Import Config.`); }; reader.readAsText(file); }} /></div></section>
                <section className="card p-4"><div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[16px]">Audit Log / Event Log</h2><div className="flex gap-2"><button onClick={exportLog} className="px-3.5 py-2 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Export Log</button><button onClick={() => setLog([])} className="px-3.5 py-2 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px]">Clear Log</button></div></div><div className="mt-3 space-y-2 max-h-[420px] overflow-y-auto pr-1">{log.length === 0 ? <p className="text-[13px] text-[var(--muted)]">No events yet.</p> : log.map((e, i) => <div key={i} className="flex gap-2.5 text-[12px] leading-relaxed"><span className="mono text-[var(--muted2)] shrink-0">{timeLabel(e.t)}</span><span className={`w-1.5 h-1.5 rounded-full mt-1.5 shrink-0 ${e.kind === 'bad' ? 'bg-red-400' : e.kind === 'warn' ? 'bg-yellow-400' : e.kind === 'ok' ? 'bg-emerald-400' : 'bg-cyan-400'}`} /><span className="[overflow-wrap:anywhere]">{e.msg}</span></div>)}</div></section>
              </div>
            )}

            {tab === 'Link Budget' && (
              <div className="grid lg:grid-cols-2 gap-4">
                <div className="card p-4">
                  <h2 className="font-bold text-[16px]">Link Budget Calculator</h2><p className="text-[12px] text-[var(--muted)] mt-1">Dish size and rain fade update C/N live. Values are illustrative for this simulator. {platform === 'Dialog' ? 'FlexACM adjusts ModCod per remote.' : 'ACM adjusts ModCod per remote.'}</p>
                  <div className="mt-4 space-y-3"><div><div className="flex justify-between text-[13px]"><span>Remote dish size</span><span className="mono text-[var(--accent-text)]">{fmt(dishSize, 1)} m</span></div><input aria-label="Dish size" type="range" min={1.2} max={2.4} step={0.1} value={dishSize} onChange={e => setDishSize(Number(e.target.value))} /></div><div><div className="flex justify-between text-[13px]"><span>Rain fade</span><span className="mono text-yellow-300">{fmt(rain, 1)} dB</span></div><input aria-label="Rain fade link budget" type="range" min={0} max={20} step={0.1} value={rain} onChange={e => setRain(Number(e.target.value))} /></div><div><div className="flex justify-between text-[13px]"><span>Hub Tx power</span><span className="mono text-[var(--accent-text)]">{hubTx}%</span></div><input aria-label="Hub Tx power budget" type="range" min={20} max={100} value={hubTx} onChange={e => setHubTx(Number(e.target.value))} /></div><label className="flex items-center justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5 text-[13px] cursor-pointer"><span>FlexACM (Dialog) / ACM</span><input type="checkbox" checked={flexAcm} onChange={e => setFlexAcm(e.target.checked)} className="w-4 h-4 accent-cyan-400" /></label></div>
                  <dl className="mt-4 space-y-2 text-[13px]">{[['EIRP', `${fmt(eirp, 1)} dBW`], ['Dish gain', `${fmt(dishGain, 1)} dBi`], ['Path loss', `${fmt(pathLoss, 1)} dB`], ['G/T', `${fmt(gt, 1)} dB/K`], ['C/N', `${fmt(budgetCN, 1)} dB`], ['Link margin', `${fmt(margin, 1)} dB`]].map(([k, v]) => <div key={k} className="flex justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2"><dt className="text-[var(--muted)]">{k}</dt><dd className="mono font-semibold">{v}</dd></div>)}</dl>
                  <div className={`mt-3 rounded-lg px-3 py-2.5 text-[13px] ${margin >= 3 ? 'bg-emerald-400/10 text-emerald-200 border border-emerald-400/20' : margin >= 0 ? 'bg-yellow-400/10 text-yellow-200 border border-yellow-400/20' : 'bg-red-400/10 text-red-200 border border-red-400/20'}`}>{margin >= 3 ? 'Healthy margin - ACM / FlexACM can use high ModCod.' : margin >= 0 ? 'Thin margin - ACM / FlexACM will step down in rain.' : 'Negative margin - link is expected to drop and re-acquire.'}</div>
                  <div className="mt-3"><div className="font-semibold text-[13px]">FlexACM / ACM stepping</div><div className="flex gap-2 mt-2">{[['32APSK', 'C/N 13+ dB'], ['16APSK', 'C/N 10.5+ dB'], ['8PSK', 'C/N 8+ dB'], ['QPSK', 'C/N 5+ dB']].map(([m, t]) => <div key={m} className="flex-1 bg-[var(--surface)] border border-[var(--line)] rounded-lg p-2 text-center"><div className="mono font-bold">{m}</div><div className="text-[11px] text-[var(--muted)]">{t}</div></div>)}</div><p className="text-[12px] text-[var(--muted)] mt-2">Current {selected.name}: C/N {fmt(selected.cn, 1)} dB - {selected.modcod} - {platform === 'Dialog' && flexAcm ? 'FlexACM' : 'ACM'} {flexAcm || platform !== 'Dialog' ? 'On' : 'Off'}.</p></div>
                </div>
                <div className="card p-4"><h2 className="font-bold text-[16px]">Per-Remote Budget</h2><div className="space-y-2 mt-3">{remotes.map(r => <button key={r.id} onClick={() => setSelectedId(r.id)} className="w-full text-left bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5"><div className="flex justify-between text-[13px]"><span className="font-semibold">{r.name}</span><span className="mono" style={{ color: colorFor(r.cn, r.power) }}>C/N {fmt(r.cn, 1)} dB - {r.modcod}</span></div><div className="text-[12px] text-[var(--muted)] mt-1">Dish {r.dish} m - Margin {fmt(r.cn - 5.5, 1)} dB - Rain effect {fmt(rain * (0.82 + r.id * 0.04), 1)} dB - {r.vno}</div></button>)}</div><p className="text-[12px] text-[var(--muted)] mt-3 leading-relaxed">Threshold for lock is about 5.5 dB. Below 4.6 dB the modem drops and re-acquires. Larger dishes and higher hub power add margin.</p><button onClick={() => setTab('iMonitor')} className="mt-2 px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Open iMonitor</button></div>
              </div>
            )}

            {tab === 'Mobility & HTS' && (
              <div className="space-y-4">
                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[17px]">Beam Table - HTS Spot and Wide Beams</h2><span className="mono text-[12px] text-[var(--muted)]">Coverage map + table</span></div>
                  <div className="mt-3 mb-3"><SiteCoverageMap remotes={remotes} beams={beams} selectedId={selectedId} onSelect={setSelectedId} /></div>
                  <div className="overflow-x-auto mt-3"><table className="w-full min-w-[900px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">Beam ID</th><th className="px-3 py-2">Satellite</th><th className="px-3 py-2">Band</th><th className="px-3 py-2">Beam type</th><th className="px-3 py-2">Frequency MHz</th><th className="px-3 py-2">Coverage</th><th className="px-3 py-2">Load %</th><th className="px-3 py-2">Status</th></tr></thead><tbody>{beams.map(b => <tr key={b.id} className="border-b border-[var(--line)]"><td className="px-3 py-2.5 font-semibold mono">{b.id}</td><td className="px-3 py-2.5">{b.satellite}</td><td className="px-3 py-2.5 mono">{b.band}</td><td className="px-3 py-2.5">{b.type}</td><td className="px-3 py-2.5 mono">{b.freq}</td><td className="px-3 py-2.5">{b.coverage}</td><td className="px-3 py-2.5"><div className="flex items-center gap-2"><div className="h-2 w-20 bg-[var(--track)] rounded-full overflow-hidden"><div className="h-full bg-cyan-400" style={{ width: `${b.load}%` }} /></div><span className="mono">{b.load}%</span></div></td><td className="px-3 py-2.5">{b.status}</td></tr>)}</tbody></table></div>
                  <div className="grid sm:grid-cols-3 lg:grid-cols-6 gap-2 mt-4">
                    <Field label="Beam ID"><input className={inputCls()} value={beamForm.id} onChange={e => setBeamForm({ ...beamForm, id: e.target.value })} placeholder="BM-07" /></Field>
                    <Field label="Satellite"><select value={beamForm.satellite} onChange={e => setBeamForm({ ...beamForm, satellite: e.target.value })}><option>Eutelsat</option><option>Intelsat</option><option>Arabsat</option><option>SES</option></select></Field>
                    <Field label="Band"><select value={beamForm.band} onChange={e => setBeamForm({ ...beamForm, band: e.target.value })}><option>C</option><option>Ku</option><option>Ka</option><option>X</option></select></Field>
                    <Field label="Beam type"><select value={beamForm.type} onChange={e => setBeamForm({ ...beamForm, type: e.target.value })}><option>Spot</option><option>Wide</option></select></Field>
                    <Field label="Frequency MHz"><input className={inputCls()} value={beamForm.freq} onChange={e => setBeamForm({ ...beamForm, freq: e.target.value })} /></Field>
                    <Field label="Coverage"><input className={inputCls()} value={beamForm.coverage} onChange={e => setBeamForm({ ...beamForm, coverage: e.target.value })} placeholder="Coverage area" /></Field>
                  </div>
                  <button onClick={addBeam} className="mt-3 px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add Beam</button>
                </section>
                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[17px]">Beam Switching Simulator</h2><span className="mono text-[12px] px-2 py-1 rounded-full bg-emerald-400/15 text-emerald-300">OpenAMIP ON - GXT file loaded</span></div>
                  <div className="flex flex-wrap gap-2 mt-3">{mobiles.map(m => <button key={m.id} onClick={() => { setSelectedMobile(m.id); addAudit('Selected mobile remote', m.name); }} className={`px-3.5 py-2 rounded-lg text-[13px] font-semibold border ${selectedMobile === m.id ? 'bg-cyan-400 text-black' : 'bg-[var(--panel)] border-[var(--line)]'}`}>{m.name}</button>)}</div>
                  <div className="grid sm:grid-cols-3 gap-3 mt-3">
                    <div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3"><div className="kpi-label">Current beam</div><div className="mono font-bold text-lg mt-1">{mobileSel.beam}</div><div className="text-[12px] text-[var(--muted)]">{mobileSel.name} - {mobileSel.kind}</div></div>
                    <div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3"><div className="kpi-label">Next beam</div><div className="mono font-bold text-lg mt-1">{nextBeam.id}</div><div className="text-[12px] text-[var(--muted)]">{nextBeam.coverage}</div></div>
                    <div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3"><div className="kpi-label">Signal / Status</div><div className="mono font-bold text-lg mt-1">{fmt(mobileSel.signal, 1)} dB - {mobileSel.status}</div><div className="text-[12px] text-[var(--muted)]">GPS {mobileSel.lat.toFixed(3)}, {mobileSel.lon.toFixed(3)} - Speed {mobileSel.speed}</div></div>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-3"><button onClick={startMovement} className="px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">{moving ? 'Stop Movement' : 'Start Movement'}</button><button onClick={switchBeam} className="px-4 py-2.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold">Switch Beam</button><span className="text-[12px] text-[var(--muted)] self-center">Movement: {moving ? 'Moving - GPS updating live' : 'Stopped'} - OpenAMIP: ON - GXT: Loaded</span></div>
                  <div className="mt-4"><h3 className="font-semibold text-[14px]">Handover Log</h3><div className="mt-2 space-y-1">{handoverLog.slice(0, 6).map((h, i) => <div key={i} className="text-[12px] bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 [overflow-wrap:anywhere]">{h}</div>)}</div></div>
                </section>
                <div className="grid lg:grid-cols-2 gap-4">
                  <section className="card p-4"><h2 className="font-bold text-[16px]">Fast Re-acquisition</h2><p className="text-[12px] text-[var(--muted)] mt-1">Blockage simulates a tunnel or bridge. Signal goes Lost, then Re-acquiring, then Locked.</p><div className="flex gap-2 mt-3">{['Lost', 'Re-acquiring', 'Locked'].map(s => <div key={s} className={`flex-1 text-center py-2 rounded-lg text-[12px] font-semibold border ${mobileSel.status === s ? 'bg-cyan-400 text-black' : 'bg-[var(--surface)] border-[var(--line)] text-[var(--muted)]'}`}>{s}</div>)}</div><div className="mt-3"><div className="flex justify-between text-[13px]"><span>Re-acquisition timer</span><span className="mono">{reacq > 0 ? `${reacq}s to locked` : mobileSel.status === 'Locked' ? 'Locked' : 'Idle'}</span></div><div className="h-2.5 bg-[var(--track)] rounded-full mt-1.5 overflow-hidden"><div className="h-full bg-emerald-400" style={{ width: `${reacq > 0 ? ((8 - reacq) / 8) * 100 : mobileSel.status === 'Locked' ? 100 : 0}%` }} /></div></div><label className="flex items-center justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5 text-[13px] mt-3 cursor-pointer"><span>Blockage - tunnel / bridge</span><input type="checkbox" checked={blockage} onChange={toggleBlockage} className="w-4 h-4 accent-cyan-400" /></label><button onClick={() => { setReacq(8); setMobiles(prev => prev.map(m => m.id === selectedMobile ? { ...m, status: 'Re-acquiring' } : m)); addAudit('Started fast re-acquisition', mobileSel.name); }} className="mt-3 px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Start Re-acquisition (8s)</button></section>
                  <section className="card p-4"><h2 className="font-bold text-[16px]">HTS - Spot Beam List and Handover History</h2><div className="mt-2 space-y-1">{beams.filter(b => b.type === 'Spot').map(b => <div key={b.id} className="flex justify-between text-[12px] bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2"><span className="font-semibold">{b.id} - {b.satellite} {b.band}</span><span className="mono">{b.coverage} - Load {b.load}%</span></div>)}</div><h3 className="font-semibold text-[14px] mt-4">Handover History</h3><div className="mt-2 space-y-1">{handoverLog.slice(0, 6).map((h, i) => <div key={i} className="text-[12px] bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 [overflow-wrap:anywhere]">{h}</div>)}</div></section>
                </div>
              </div>
            )}

            {tab === 'Services & Multicast' && (
              <div className="space-y-4">
                <section className="card p-4">
                  <h2 className="font-bold text-[17px]">Services</h2>
                  <div className="overflow-x-auto mt-3"><table className="w-full min-w-[820px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">Service name</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Remote</th><th className="px-3 py-2">CIR</th><th className="px-3 py-2">MIR</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Actions</th></tr></thead><tbody>{services.map(s => <tr key={s.id} className="border-b border-[var(--line)]"><td className="px-3 py-2.5 font-semibold">{s.name}</td><td className="px-3 py-2.5">{s.type}</td><td className="px-3 py-2.5">{s.remote}</td><td className="px-3 py-2.5 mono">{s.cir}</td><td className="px-3 py-2.5 mono">{s.mir}</td><td className="px-3 py-2.5">{s.status}</td><td className="px-3 py-2.5"><button onClick={() => { const next = s.status === 'Running' ? 'Stopped' : 'Running'; setServices(p => p.map(x => x.id === s.id ? { ...x, status: next } : x)); addAudit(`${next} service`, s.name); }} className="px-2.5 py-1.5 rounded bg-cyan-400 text-black text-[11px] font-semibold">{s.status === 'Running' ? 'Stop' : 'Start'}</button></td></tr>)}</tbody></table></div>
                  <div className="grid sm:grid-cols-3 lg:grid-cols-5 gap-2 mt-4">
                    <Field label="Service name"><input className={inputCls()} value={serviceForm.name} onChange={e => setServiceForm({ ...serviceForm, name: e.target.value })} placeholder="New service" /></Field>
                    <Field label="Type"><select value={serviceForm.type} onChange={e => setServiceForm({ ...serviceForm, type: e.target.value })}><option>Enterprise Internet</option><option>Cellular Backhaul 4G/5G</option><option>Maritime</option><option>Aero</option><option>Govt/Defence</option><option>IoT</option><option>Video Contribution</option><option>Voice</option><option>Datacasting</option></select></Field>
                    <Field label="Remote"><select value={serviceForm.remote} onChange={e => setServiceForm({ ...serviceForm, remote: e.target.value })}>{[...remotes.map(r => r.name), ...mobiles.map(m => m.name)].map(n => <option key={n}>{n}</option>)}</select></Field>
                    <Field label="CIR"><input className={inputCls()} value={serviceForm.cir} onChange={e => setServiceForm({ ...serviceForm, cir: e.target.value })} /></Field>
                    <Field label="MIR"><input className={inputCls()} value={serviceForm.mir} onChange={e => setServiceForm({ ...serviceForm, mir: e.target.value })} /></Field>
                  </div>
                  <button onClick={addService} className="mt-3 px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add Service</button>
                </section>
                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[17px]">Multicast</h2><div className="flex gap-3"><label className="flex items-center gap-2 text-[12px] cursor-pointer"><span>Multicast overlay {mcastOverlay ? 'On' : 'Off'}</span><input type="checkbox" checked={mcastOverlay} onChange={e => { setMcastOverlay(e.target.checked); addAudit('Multicast overlay toggled', e.target.checked ? 'On' : 'Off'); }} className="w-4 h-4 accent-cyan-400" /></label><label className="flex items-center gap-2 text-[12px] cursor-pointer"><span>Multi-broadcast {multiBroadcast ? 'On' : 'Off'}</span><input type="checkbox" checked={multiBroadcast} onChange={e => { setMultiBroadcast(e.target.checked); addAudit('Multi-broadcast toggled', e.target.checked ? 'On' : 'Off'); }} className="w-4 h-4 accent-cyan-400" /></label></div></div>
                  <div className="overflow-x-auto mt-3"><table className="w-full min-w-[720px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">Group IP</th><th className="px-3 py-2">Source</th><th className="px-3 py-2">Remotes joined</th><th className="px-3 py-2">Bitrate Mbps</th><th className="px-3 py-2">Joined</th><th className="px-3 py-2">Actions</th></tr></thead><tbody>{mcast.map(g => <tr key={g.ip} className="border-b border-[var(--line)]"><td className="px-3 py-2.5 mono font-semibold">{g.ip}</td><td className="px-3 py-2.5">{g.source}</td><td className="px-3 py-2.5">{g.remotes}</td><td className="px-3 py-2.5 mono">{g.bitrate}</td><td className="px-3 py-2.5">{g.joined ? 'Yes' : 'No'}</td><td className="px-3 py-2.5"><button onClick={() => { const next = !g.joined; setMcast(p => p.map(x => x.ip === g.ip ? { ...x, joined: next } : x)); addAudit(next ? 'Joined multicast group' : 'Left multicast group', g.ip); }} className="px-2.5 py-1.5 rounded bg-cyan-400 text-black text-[11px] font-semibold">{g.joined ? 'Leave' : 'Join'}</button></td></tr>)}</tbody></table></div>
                  <p className="text-[12px] text-[var(--muted)] mt-2">Overlay: {mcastOverlay ? 'Multicast traffic is replicated at the hub to joined remotes.' : 'Overlay off - multicast is paused.'} Multi-broadcast: {multiBroadcast ? 'On - same content to multiple groups.' : 'Off.'}</p>
                </section>
                <div className="grid lg:grid-cols-2 gap-4">
                  <section className="card p-4"><h2 className="font-bold text-[16px]">Cellular Backhaul</h2><div className="flex gap-2 mt-3">{(['2G', '3G', '4G', '5G'] as const).map(g => <button key={g} onClick={() => { setCellGen(g); addAudit('Cellular generation selected', g); }} className={`px-3 py-2 rounded-lg text-[13px] font-semibold border ${cellGen === g ? 'bg-cyan-400 text-black' : 'bg-[var(--panel)] border-[var(--line)]'}`}>{g}</button>)}</div><p className="text-[12px] text-[var(--muted)] mt-2">Showing {cellGen} backhaul sites. Backhaul via satellite.</p><div className="mt-2 space-y-1">{cellSites.map(c => <div key={c.id} className="flex justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 text-[12px]"><span className="font-semibold">{c.id} - {c.node}</span><span className="mono">{c.latency} ms - {c.throughput} Mbps - {c.status}</span></div>)}</div></section>
                  <section className="card p-4"><h2 className="font-bold text-[16px]">IoT - hiSky Cloud NMS</h2><p className="text-[12px] text-[var(--muted)] mt-1">hiSky cloud NMS: Connected - messages update live.</p><div className="mt-2 space-y-1">{iotDevices.map(d => <div key={d.id} className="flex justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 text-[12px]"><span className="font-semibold">{d.site}</span><span className="mono">{d.messages.toLocaleString()} msgs/day - Battery {d.battery}% - {d.status}</span></div>)}</div><h2 className="font-bold text-[16px] mt-4">Video Contribution</h2><div className="mt-2 space-y-1">{videoChannels.map(v => <div key={v.id} className="flex justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 text-[12px]"><span className="font-semibold">{v.name}</span><span className="mono">{v.bitrate} Mbps - {v.codec} - {v.status}</span></div>)}</div></section>
                </div>
              </div>
            )}

            {tab === 'Hub Hardware & Redundancy' && (
              <div className="space-y-4">
                <section className="card p-4"><h2 className="font-bold text-[17px]">Hub Equipment</h2><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">{hubEquip.map(h => <button key={h.id} onClick={() => { setSelectedCard(h.id); addAudit('Selected hub equipment', h.name); }} className={`text-left bg-[var(--surface)] border rounded-xl p-3 ${selectedCard === h.id ? 'border-[var(--accent-border)]' : 'border-[var(--line)]'}`}><div className="flex justify-between"><span className="font-semibold text-[13px]">{h.name}</span><span className={`w-3 h-3 rounded-full ${h.status === 'Healthy' ? 'bg-emerald-400' : 'bg-red-400'}`} /></div><div className="text-[12px] text-[var(--muted)] mt-1">{h.slots} slots - {h.cards}</div><div className="mono text-[12px] mt-1">Util {h.util}% - {h.modcod}</div><div className="text-[12px] mt-1">LED: <span className="text-emerald-300">Green</span> {h.errors > 0 && <span className="text-red-300">- Red: {h.errors} errors</span>}</div></button>)}</div></section>
                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[16px]">Line Card Detail - {selCard.name}</h2><span className="mono text-[12px]">{selCard.status}</span></div>
                  <div className="grid sm:grid-cols-4 gap-3 mt-3">{[['Symbol rate', `${selCard.sym} Msps`], ['ModCod', selCard.modcod], ['Utilisation', `${selCard.util}%`], ['Errors', `${selCard.errors}`]].map(([k, v]) => <div key={k} className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3"><div className="kpi-label">{k}</div><div className="mono font-semibold mt-1">{v}</div></div>)}</div>
                  <p className="text-[12px] text-[var(--muted)] mt-2">Cards: {selCard.cards} - Slots: {selCard.slots}</p>
                </section>
                <div className="grid lg:grid-cols-2 gap-4">
                  <section className="card p-4"><h2 className="font-bold text-[16px]">Redundancy - 1+1 Failover</h2><p className="text-[13px] mt-1">Active card: <span className="font-semibold">{primaryCard}</span></p><p className="text-[12px] text-[var(--muted)] mt-1">Standby: {failoverActive ? 'Line Card A - Modulator (recovering)' : 'Line Card B - Modulator (Secondary) - Ready'}</p><label className="flex items-center justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5 text-[13px] mt-3 cursor-pointer"><span>Auto Failover {autoFailover ? 'On' : 'Off'}</span><input type="checkbox" checked={autoFailover} onChange={e => { setAutoFailover(e.target.checked); addAudit('Auto failover toggled', e.target.checked ? 'On' : 'Off'); }} className="w-4 h-4 accent-cyan-400" /></label><div className="flex gap-2 mt-3"><button onClick={simulateFailover} className="px-4 py-2.5 rounded-lg bg-red-400/15 text-red-300 border border-red-400/30 text-[13px] font-semibold">Simulate Failure</button><button onClick={recoverFailover} className="px-4 py-2.5 rounded-lg bg-emerald-400/15 text-emerald-300 border border-emerald-400/30 text-[13px] font-semibold">Recovery</button></div>{failoverActive && <p className="text-[12px] text-yellow-300 mt-2">Failover active - secondary card is serving traffic. Alarm logged in NMS / Alarms view via event log.</p>}</section>
                  <section className="card p-4"><h2 className="font-bold text-[16px]">Telemetry - Live</h2><div className="grid grid-cols-2 gap-3 mt-3">{[['Fan RPM', `${telemetry.fan} RPM`], ['Temperature', `${telemetry.temp} C`], ['Voltage', `${telemetry.volt} V`], ['Uptime', clock(telemetry.uptimeSec)], ['Power Supply A', telemetry.psuA ? 'Up' : 'Down'], ['Power Supply B', telemetry.psuB ? 'Up' : 'Down']].map(([k, v]) => <div key={k} className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-3"><div className="kpi-label">{k}</div><div className="mono font-semibold mt-1">{v}</div></div>)}</div>{telemetry.temp >= 45 && <p className="text-[12px] text-red-300 mt-2">Alarm: Temperature above 45 C threshold.</p>}{telemetry.temp < 45 && <p className="text-[12px] text-emerald-300 mt-2">Temperature within threshold (limit 45 C). Fan within threshold (limit 6000 RPM).</p>}<div className="flex gap-2 mt-3"><button onClick={() => { setTelemetry(p => ({ ...p, psuA: !p.psuA })); addAudit('Toggled Power Supply A', telemetry.psuA ? 'Down' : 'Up'); }} className="px-3 py-2 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px]">Toggle PSU A</button><button onClick={() => { setTelemetry(p => ({ ...p, psuB: !p.psuB })); addAudit('Toggled Power Supply B', telemetry.psuB ? 'Down' : 'Up'); }} className="px-3 py-2 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px]">Toggle PSU B</button></div></section>
                </div>
              </div>
            )}

            {tab === 'SATLink Manager' && (
              <div className="space-y-4">
                <section className="card p-4">
                  <h2 className="font-bold text-[17px]">Space Segment - Transponders</h2>
                  <div className="overflow-x-auto mt-3"><table className="w-full min-w-[820px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">Satellite</th><th className="px-3 py-2">Transponder</th><th className="px-3 py-2">Band</th><th className="px-3 py-2">Bandwidth MHz</th><th className="px-3 py-2">Used MHz</th><th className="px-3 py-2">Free MHz</th><th className="px-3 py-2">Cost / MHz</th></tr></thead><tbody>{transponders.map(t => <tr key={t.id} className="border-b border-[var(--line)]"><td className="px-3 py-2.5 font-semibold">{t.satellite}</td><td className="px-3 py-2.5 mono">{t.tp}</td><td className="px-3 py-2.5 mono">{t.band}</td><td className="px-3 py-2.5 mono">{t.bw}</td><td className="px-3 py-2.5 mono">{t.used}</td><td className="px-3 py-2.5 mono text-emerald-300">{t.bw - t.used}</td><td className="px-3 py-2.5 mono">N{t.cost.toLocaleString()}</td></tr>)}</tbody></table></div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2 mt-4">
                    <Field label="Satellite"><select value={resForm.satellite} onChange={e => setResForm({ ...resForm, satellite: e.target.value })}><option>Eutelsat</option><option>Intelsat</option><option>Arabsat</option><option>SES</option></select></Field>
                    <Field label="Bandwidth MHz"><input className={inputCls()} value={resForm.bw} onChange={e => setResForm({ ...resForm, bw: e.target.value })} /></Field>
                    <Field label="Start date"><input className={inputCls()} type="date" value={resForm.start} onChange={e => setResForm({ ...resForm, start: e.target.value })} /></Field>
                    <Field label="End date"><input className={inputCls()} type="date" value={resForm.end} onChange={e => setResForm({ ...resForm, end: e.target.value })} /></Field>
                    <Field label="Service"><input className={inputCls()} value={resForm.service} onChange={e => setResForm({ ...resForm, service: e.target.value })} /></Field>
                  </div>
                  <button onClick={addReservation} className="mt-3 px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Reserve</button>
                  <div className="mt-4 space-y-1"><h3 className="font-semibold text-[14px]">Reservations</h3>{reservations.map(r => <div key={r.id} className="flex flex-wrap justify-between gap-2 bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 text-[12px]"><span className="font-semibold">{r.id} - {r.satellite} - {r.bw} MHz - {r.service}</span><span className="mono">{r.start} to {r.end} - {r.status}</span><button onClick={() => { setReservations(p => p.map(x => x.id === r.id ? { ...x, status: 'Released' } : x)); addAudit('Released reservation', r.id); }} className="underline text-red-300">Release</button></div>)}</div>
                </section>
                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[16px]">Automated Link Setup / Teardown</h2><span className="mono text-[12px]">{linkInService ? 'In Service' : linkSetupRunning ? `Step ${linkSetupStep + 1} of 5` : 'Idle'}</span></div>
                  <div className="grid sm:grid-cols-5 gap-2 mt-3">{['Allocate transponder', 'Configure carrier', 'Provision remote', 'Test link', 'In Service'].map((s, i) => <div key={s} className={`text-center py-2 rounded-lg text-[11px] font-semibold border ${i < linkSetupStep || linkInService ? 'bg-emerald-400/15 text-emerald-300 border-emerald-400/30' : i === linkSetupStep && linkSetupRunning ? 'bg-cyan-400 text-black' : 'bg-[var(--surface)] border-[var(--line)] text-[var(--muted)]'}`}>{s}</div>)}</div>
                  <div className="h-2.5 bg-[var(--track)] rounded-full mt-3 overflow-hidden"><div className="h-full bg-cyan-400" style={{ width: `${linkInService ? 100 : (linkSetupStep / 5) * 100}%` }} /></div>
                  <div className="flex gap-2 mt-3"><button onClick={startLinkSetup} disabled={linkSetupRunning} className="px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold disabled:opacity-40">Setup Link</button><button onClick={teardownLink} className="px-4 py-2.5 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold">Teardown Link</button></div>
                </section>
                <section className="card p-4">
                  <div className="flex flex-wrap justify-between gap-2"><h2 className="font-bold text-[16px]">Capacity Planning</h2><span className="mono text-[12px]">Pool: {totalTpUsed} / {totalTpBw} MHz used</span></div>
                  <div className="mt-3"><div className="flex justify-between text-[13px]"><span>Bandwidth pool used</span><span className="mono">{Math.round((totalTpUsed / totalTpBw) * 100)}%</span></div><div className="h-4 bg-[var(--track)] rounded-full mt-1.5 overflow-hidden"><div className="h-full bg-gradient-to-r from-cyan-400 to-violet-400" style={{ width: `${(totalTpUsed / totalTpBw) * 100}%` }} /></div><div className="flex justify-between mono text-[10px] text-[var(--muted2)] mt-1"><span>0</span><span>{totalTpBw} MHz total</span><span>{totalTpBw - totalTpUsed} MHz free</span></div></div>
                  <div className="mt-4"><div className="font-semibold text-[13px]">Forecast - demand MHz by period</div><div className="flex items-end gap-2 h-[120px] mt-2">{forecast.map((v, i) => <div key={i} className="flex-1 flex flex-col items-center gap-1"><div className="w-full bg-cyan-400/80 rounded-t" style={{ height: `${(v / 60) * 100}px` }} /><span className="mono text-[10px] text-[var(--muted)]">{v}</span><span className="text-[10px] text-[var(--muted2)]">P{i + 1}</span></div>)}</div></div>
                </section>
              </div>
            )}

            {tab === 'OSS/BSS & Billing' && (
              <div className="space-y-4">
                <section className="card p-4">
                  <h2 className="font-bold text-[17px]">Customers</h2>
                  <div className="overflow-x-auto mt-3"><table className="w-full min-w-[900px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">Customer</th><th className="px-3 py-2">VNO</th><th className="px-3 py-2">Service</th><th className="px-3 py-2">Plan</th><th className="px-3 py-2">Data quota GB</th><th className="px-3 py-2">Used GB</th><th className="px-3 py-2">Bill Naira</th><th className="px-3 py-2">Status</th></tr></thead><tbody>{customers.map(c => <tr key={c.id} className="border-b border-[var(--line)]"><td className="px-3 py-2.5 font-semibold">{c.name}</td><td className="px-3 py-2.5">{c.vno}</td><td className="px-3 py-2.5">{c.service}</td><td className="px-3 py-2.5">{c.plan}</td><td className="px-3 py-2.5 mono">{c.quota}</td><td className="px-3 py-2.5 mono">{c.used}</td><td className="px-3 py-2.5 mono">N{c.bill.toLocaleString()}</td><td className="px-3 py-2.5">{c.status}</td></tr>)}</tbody></table></div>
                  <div className="grid sm:grid-cols-3 lg:grid-cols-5 gap-2 mt-4">
                    <Field label="Customer name"><input className={inputCls()} value={customerForm.name} onChange={e => setCustomerForm({ ...customerForm, name: e.target.value })} placeholder="New customer" /></Field>
                    <Field label="VNO"><select value={customerForm.vno} onChange={e => setCustomerForm({ ...customerForm, vno: e.target.value })}>{vnos.map(v => <option key={v.name} value={v.name}>{v.name}</option>)}</select></Field>
                    <Field label="Service"><select value={customerForm.service} onChange={e => setCustomerForm({ ...customerForm, service: e.target.value })}><option>Enterprise Internet</option><option>Cellular Backhaul 4G/5G</option><option>Maritime</option><option>Aero</option><option>Govt/Defence</option><option>IoT</option><option>Video Contribution</option></select></Field>
                    <Field label="Plan"><input className={inputCls()} value={customerForm.plan} onChange={e => setCustomerForm({ ...customerForm, plan: e.target.value })} /></Field>
                    <Field label="Quota GB"><input className={inputCls()} value={customerForm.quota} onChange={e => setCustomerForm({ ...customerForm, quota: e.target.value })} /></Field>
                  </div>
                  <button onClick={addCustomer} className="mt-3 px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add Customer</button>
                </section>
                <div className="grid lg:grid-cols-2 gap-4">
                  <section className="card p-4"><h2 className="font-bold text-[16px]">Billing - Invoices</h2><div className="mt-2 space-y-1">{invoices.map(inv => <div key={inv.id} className="flex flex-wrap justify-between gap-2 bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 text-[12px]"><span className="font-semibold">{inv.id} - {inv.customer}</span><span className="mono">Amount N{inv.amount.toLocaleString()} + VAT 7.5% N{inv.vat.toLocaleString()} = N{inv.total.toLocaleString()} - {inv.status}</span><button onClick={() => { setInvoices(p => p.map(x => x.id === inv.id ? { ...x, status: 'Paid' } : x)); addAudit('Marked invoice paid', inv.id); }} className="px-2 py-1 rounded bg-emerald-400/15 text-emerald-300 text-[11px] font-semibold">Mark Paid</button></div>)}</div><button onClick={generateInvoice} className="mt-3 px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Generate Invoice</button><p className="text-[12px] text-[var(--muted)] mt-2">VAT is 7.5% of the invoice amount. New invoices start as Unpaid.</p></section>
                  <section className="card p-4"><h2 className="font-bold text-[16px]">SLA Reporting</h2><div className="grid grid-cols-3 gap-2 mt-3 text-center"><div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-2"><div className="mono font-bold">99.5%</div><div className="kpi-label">SLA target</div></div><div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-2"><div className="mono font-bold">{slaActual}%</div><div className="kpi-label">Actual availability</div></div><div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg p-2"><div className="mono font-bold">{slaDowntime} mins</div><div className="kpi-label">Downtime</div></div></div><button onClick={generateSLAReport} className="mt-3 px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Generate SLA Report</button>{slaReport && <p className="text-[12px] bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 mt-3 [overflow-wrap:anywhere]">{slaReport}</p>}</section>
                </div>
                <section className="card p-4"><h2 className="font-bold text-[16px]">API / Northbound</h2><div className="grid sm:grid-cols-2 gap-2 mt-3 text-[12px]">{[['GET /api/remotes', 'List remotes'], ['POST /api/provision', 'Provision a remote'], ['GET /api/alarms', 'List alarms']].map(([ep, desc]) => <button key={ep} onClick={() => { setApiTestResult(`Mock API test: ${ep} - 200 OK - ${desc}.`); addAudit('Tested northbound API', ep); }} className="text-left bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5"><span className="mono font-semibold block">{ep}</span><span className="text-[var(--muted)]">{desc} - tap to test</span></button>)}</div><div className="flex flex-wrap gap-2 mt-3 items-center"><button onClick={() => setApiKeyVisible(v => !v)} className="px-3 py-2 rounded-lg bg-[var(--panel)] border border-[var(--line)] text-[13px] font-semibold">{apiKeyVisible ? 'Hide API key' : 'Show API key'}</button><span className="mono text-[12px] bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2 [overflow-wrap:anywhere]">{apiKeyVisible ? 'sathub-demo-key-7f3a-9c2e' : '••••••••••••••••'}</span><span className="text-[12px] px-2 py-1 rounded-full bg-emerald-400/15 text-emerald-300">Web Services API: Up</span></div>{apiTestResult && <p className="mono text-[12px] bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5 mt-3 [overflow-wrap:anywhere]">{apiTestResult}</p>}</section>
                <section className="card p-4"><h2 className="font-bold text-[16px]">PortaBilling-Style Provisioning - Provision Subscriber</h2><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2 mt-3"><Field label="Subscriber name"><input className={inputCls()} value={subscriberForm.name} onChange={e => setSubscriberForm({ ...subscriberForm, name: e.target.value })} placeholder="Subscriber name" /></Field><Field label="Service profile"><select value={subscriberForm.profile} onChange={e => setSubscriberForm({ ...subscriberForm, profile: e.target.value })}>{profiles.map(p => <option key={p.id} value={p.name}>{p.name}</option>)}</select></Field><Field label="MAC"><input className={inputCls()} value={subscriberForm.mac} onChange={e => setSubscriberForm({ ...subscriberForm, mac: e.target.value })} placeholder="02:11:22:33:44:09" /></Field><Field label="Plan"><select value={subscriberForm.plan} onChange={e => setSubscriberForm({ ...subscriberForm, plan: e.target.value })}><option>Gold 20 Mbps</option><option>Backhaul 30 Mbps</option><option>Secure 14 Mbps</option><option>Maritime 12 Mbps</option></select></Field></div><button onClick={provisionSubscriber} className="mt-3 px-4 py-2.5 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Provision Subscriber</button><p className="text-[12px] text-[var(--muted)] mt-2">Provisioning adds the subscriber to Customers and to Terminal Provisioning in iBuilder.</p></section>
              </div>
            )}

            {tab === 'Security & Audit' && (
              <div className="space-y-4">
                <section className="card p-4"><h2 className="font-bold text-[17px]">Encryption</h2><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3"><label className="flex items-center justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5 text-[13px] cursor-pointer"><span>FIPS 140-2 {fips ? 'On' : 'Off'}</span><input type="checkbox" checked={fips} onChange={e => { setFips(e.target.checked); addAudit('FIPS 140-2 toggled', e.target.checked ? 'On' : 'Off'); }} className="w-4 h-4 accent-cyan-400" /></label><label className="flex items-center justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5 text-[13px] cursor-pointer"><span>TRANSEC {transec ? 'On' : 'Off'}</span><input type="checkbox" checked={transec} onChange={e => { setTransec(e.target.checked); addAudit('TRANSEC toggled', e.target.checked ? 'On' : 'Off'); }} className="w-4 h-4 accent-cyan-400" /></label><div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5 text-[13px]"><span>AES-256: </span><span className="text-emerald-300 font-semibold">Active</span></div><div className="bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5 text-[13px]"><span>Link encryption: </span><span className="text-emerald-300 font-semibold">{fips && transec ? 'FIPS + TRANSEC' : 'Partial'}</span></div></div><div className="overflow-x-auto mt-3"><table className="w-full min-w-[620px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">IPSec Tunnel</th><th className="px-3 py-2">Peer</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Actions</th></tr></thead><tbody>{vpnTunnels.map((v, i) => <tr key={v.tunnel} className="border-b border-[var(--line)]"><td className="px-3 py-2.5 mono font-semibold">{v.tunnel}</td><td className="px-3 py-2.5 mono">{v.peer}</td><td className="px-3 py-2.5">{v.status}</td><td className="px-3 py-2.5"><button onClick={() => { setVpnTunnels(p => p.map((x, j) => j === i ? { ...x, status: x.status === 'Up' ? 'Down' : 'Up' } : x)); addAudit('Toggled IPSec tunnel', v.tunnel); }} className="px-2.5 py-1.5 rounded bg-[var(--panel)] border border-[var(--line)] text-[11px] font-semibold">Toggle</button></td></tr>)}</tbody></table></div></section>
                <div className="grid lg:grid-cols-2 gap-4">
                                    <section className="card p-4"><h2 className="font-bold text-[16px]">Auth - Users</h2><div className="flex flex-wrap gap-2 mt-2"><label className="flex items-center gap-2 text-[12px] cursor-pointer"><span>RADIUS / TACACS {radiusTacacs ? 'On' : 'Off'}</span><input type="checkbox" checked={radiusTacacs} onChange={e => { setRadiusTacacs(e.target.checked); addAudit('RADIUS / TACACS toggled', e.target.checked ? 'On' : 'Off'); }} className="w-4 h-4 accent-cyan-400" /></label><label className="flex items-center gap-2 text-[12px] cursor-pointer"><span>MFA {mfa ? 'On' : 'Off'}</span><input type="checkbox" checked={mfa} onChange={e => { setMfa(e.target.checked); addAudit('MFA toggled', e.target.checked ? 'On' : 'Off'); }} className="w-4 h-4 accent-cyan-400" /></label><label className="flex items-center gap-2 text-[12px]">Active user:<select value={currentUser} onChange={e => setCurrentUser(e.target.value)} className="!w-[140px]">{nmsUsers.map(u => <option key={u.id} value={u.name}>{u.name}</option>)}</select></label></div><div className="overflow-x-auto mt-3"><table className="w-full min-w-[420px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">User</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Last login</th></tr></thead><tbody>{nmsUsers.map((u) => <tr key={u.id} className="border-b border-[var(--line)]"><td className="px-3 py-2 font-semibold">{u.name}</td><td className="px-3 py-2">{u.role}</td><td className="px-3 py-2 text-[var(--muted)]">{u.last}</td></tr>)}</tbody></table></div><div className="grid sm:grid-cols-2 gap-2 mt-3"><Field label="Username"><input className={inputCls()} value={secUserForm.username} onChange={e => setSecUserForm({ ...secUserForm, username: e.target.value })} placeholder="new.user" /></Field><Field label="Full name"><input className={inputCls()} value={secUserForm.fullName} onChange={e => setSecUserForm({ ...secUserForm, fullName: e.target.value })} placeholder="New user" /></Field><Field label="Password"><input className={inputCls()} type="password" value={secUserForm.password} onChange={e => setSecUserForm({ ...secUserForm, password: e.target.value })} /></Field><Field label="Role"><select value={secUserForm.role} onChange={e => setSecUserForm({ ...secUserForm, role: e.target.value as 'student' | 'faculty' })}><option value="student">Student Operator</option><option value="faculty">Admin (faculty)</option></select></Field></div><button onClick={async () => { if (await provisionClassroomUser(secUserForm)) setSecUserForm({ username: '', fullName: '', password: '', role: 'student' }); }} className="mt-3 px-4 py-2 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add classroom user</button></section>
                  <section className="card p-4"><h2 className="font-bold text-[16px]">Compliance Checklist</h2><div className="mt-3 space-y-2">{([['password', 'Password policy'], ['audit', 'Audit logging'], ['backup', 'Backup'], ['firmware', 'Firmware signed']] as const).map(([k, label]) => <label key={k} className="flex items-center justify-between bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2.5 text-[13px] cursor-pointer"><span>{label}</span><span className="flex items-center gap-2"><span className={compliance[k] ? 'text-emerald-300' : 'text-red-300'}>{compliance[k] ? 'Pass' : 'Fail'}</span><input type="checkbox" checked={compliance[k]} onChange={e => { setCompliance(p => ({ ...p, [k]: e.target.checked })); addAudit('Compliance toggled', `${label} ${e.target.checked ? 'Pass' : 'Fail'}`); }} className="w-4 h-4 accent-emerald-400" /></span></label>)}</div><p className="text-[12px] text-[var(--muted)] mt-2">Compliance is a simulation checklist. {Object.values(compliance).filter(Boolean).length} of 4 checks pass.</p></section>
                </div>
                <section className="card p-4"><h2 className="font-bold text-[16px]">Audit Log</h2><p className="text-[12px] text-[var(--muted)] mt-1">Key actions across the app are recorded here with time, user, action, and target.</p><div className="overflow-x-auto mt-3"><table className="w-full min-w-[720px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">Time</th><th className="px-3 py-2">User</th><th className="px-3 py-2">Action</th><th className="px-3 py-2">Target</th></tr></thead><tbody>{auditLog.slice(0, 40).map((a, i) => <tr key={i} className="border-b border-[var(--line)]"><td className="px-3 py-2 mono">{timeLabel(a.t)}</td><td className="px-3 py-2">{a.user}</td><td className="px-3 py-2 [overflow-wrap:anywhere]">{a.action}</td><td className="px-3 py-2 [overflow-wrap:anywhere]">{a.target}</td></tr>)}</tbody></table></div></section>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
