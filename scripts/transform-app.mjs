import fs from 'fs';

const path = 'src/App.tsx';
let s = fs.readFileSync(path, 'utf8');

const header = `import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chart } from './components/Chart';
import { Field } from './components/Field';
import { DUR, INITIAL, INITIAL_IG, INITIAL_IP, INITIAL_MODEM, MODEMS, NEXT, TABS } from './sim/constants';
import { clock, colorFor, downloadFile, fmt, inputCls, modcodFor, platformOutName, platformReturnName, techLabel, timeLabel } from './sim/helpers';
import { loadRecords, saveRecord } from './sim/storage';
import type {
  Beam, Customer, DnsRow, FwRule, HubCard, InrouteGroup, Invoice, Iface, IpAlloc, LabSnapshot, Lease,
  McastGroup, ModemCfg, MobileRemote, Outroute, Platform, Profile, Qos, Reservation, Remote, RouteRow,
  RState, Scenario, ServiceRow, Subnet, Tab, TemplateRow, Terminal, Transponder, UserRow, Vno, VpnRow,
  CellSite, IoTDevice, VideoCh,
} from './types';

`;

const start = s.indexOf('export default function App()');
if (start < 0) throw new Error('App export not found');
s = header + s.slice(start);

s = s.replace(
  'export default function App() {',
  `export type WorkbenchProps = {
  initialPlatform: Platform;
  onSnapshot?: (snap: LabSnapshot) => void;
  resetToken?: number;
  labPreset?: string | null;
  onBackToMenu?: () => void;
};

export default function App({ initialPlatform, onSnapshot, resetToken = 0, labPreset = null, onBackToMenu }: WorkbenchProps) {`,
);

s = s.replace(
  "const [platform, setPlatform] = useState<Platform>('Evolution');",
  'const [platform, setPlatform] = useState<Platform>(initialPlatform);',
);

const p0 = s.indexOf('  async function persist(kind: string, payload: unknown)');
const marker = '  useEffect(() => { reloadRecords(); }, []);';
const p1 = s.indexOf(marker);
if (p0 < 0 || p1 < 0) throw new Error(`persist block not found: ${p0} ${p1}`);
const end = p1 + marker.length;

const newPersist = `  function persist(kind: string, payload: unknown) {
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
        if (v.kind === 'user') setUsers(p => p.some(x => x.name === payload.name) ? p : [...p, payload]);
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
      if (recs.length) setSaveStatus(\`Loaded \${recs.length} local hub records\`);
      else setSaveStatus('Using local session data');
    } catch { setSaveStatus('Using local session data'); }
  }
  useEffect(() => { reloadRecords(); }, []);
  useEffect(() => { setPlatform(initialPlatform); }, [initialPlatform]);`;

s = s.slice(0, p0) + newPersist + s.slice(end);

fs.writeFileSync(path, s);
console.log('App.tsx transformed, length', s.length);
