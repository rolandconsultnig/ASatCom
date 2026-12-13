import fs from 'fs';

const path = 'src/App.tsx';
let s = fs.readFileSync(path, 'utf8');

const insertBefore = '  const treeSections:';
const idx = s.indexOf(insertBefore);
if (idx < 0) throw new Error('treeSections not found');

const snapshotBlock = `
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
    commissionDone, commissionRunning, commissionStep, ackAlarms, clearedAlarms,
    alarms, profiles, terminals, savedCount,
  ]);

  useEffect(() => {
    if (!resetToken) return;
    resetAll();
    setAckAlarms(new Set());
    setClearedAlarms(new Set());
    setCommissionDone(false);
    setCommissionRunning(false);
    setCommissionStep(0);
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
      setCommissionDone(false);
      setCommissionRunning(false);
      setCommissionStep(0);
      setChecklist({ pointing: false, crosspol: false, compression: false, logon: false });
      setTab('iSite');
      setNotice('Lab: Run the iSite commissioning sequence to completion.');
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

`;

s = s.slice(0, idx) + snapshotBlock + s.slice(idx);

s = s.replace(
  '<button onClick={resetAll} className="px-3.5 py-2 rounded-lg text-[13px] font-semibold bg-[#0e1a2e] border border-[var(--line)]">Reset</button>',
  `{onBackToMenu && <button onClick={onBackToMenu} className="px-3.5 py-2 rounded-lg text-[13px] font-semibold bg-[#0e1a2e] border border-[var(--line)]">Menu</button>}
              <button onClick={resetAll} className="px-3.5 py-2 rounded-lg text-[13px] font-semibold bg-[#0e1a2e] border border-[var(--line)]">Reset</button>`,
);

fs.writeFileSync(path, s);
console.log('Workbench patched');
