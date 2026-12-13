import type { LabSnapshot } from '../types';

export type LabCheck = {
  id: string;
  label: string;
  hint: string;
  check: (snap: LabSnapshot) => boolean;
};

export type LabDefinition = {
  id: string;
  title: string;
  objectives: string[];
  preset: string;
  steps: string[];
  checks: LabCheck[];
};

export const LABS: LabDefinition[] = [
  {
    id: 'acquisition',
    title: 'Power-up and acquisition',
    objectives: [
      'Power on a remote that starts OFF',
      'Watch acquisition through LOCKED / LOGON / IN NETWORK',
      'Enable traffic and reach TRAFFIC state',
    ],
    preset: 'acquisition',
    steps: [
      'Open iMonitor and select Enugu (starts powered off for this lab).',
      'Use Power On on the remote detail panel.',
      'Wait for the modem to advance through SEARCHING → ACQUIRING → LOCKED → LOGON → IN NETWORK.',
      'Enable Traffic so the remote reaches TRAFFIC.',
    ],
    checks: [
      {
        id: 'powered',
        label: 'Enugu is powered on',
        hint: 'Select Enugu in iMonitor and click Power On.',
        check: (s) => {
          const r = s.remotes.find((x) => x.id === 5);
          return Boolean(r?.power);
        },
      },
      {
        id: 'in-network',
        label: 'Enugu reached IN NETWORK or TRAFFIC',
        hint: 'Leave simulation running (Start). Speed 2x or 5x helps.',
        check: (s) => {
          const r = s.remotes.find((x) => x.id === 5);
          return r?.state === 'IN NETWORK' || r?.state === 'TRAFFIC';
        },
      },
      {
        id: 'traffic',
        label: 'Enugu is in TRAFFIC',
        hint: 'After IN NETWORK, enable Traffic on the remote.',
        check: (s) => s.remotes.find((x) => x.id === 5)?.state === 'TRAFFIC',
      },
    ],
  },
  {
    id: 'rain-fade',
    title: 'Rain fade and ACM',
    objectives: [
      'Inject a Rain Fade scenario',
      'Observe ACM / FlexACM ModCod step-down',
      'Confirm rain-related alarms appear',
    ],
    preset: 'rain-fade',
    steps: [
      'From the scenario dropdown, select Rain Fade.',
      'Watch remotes in iMonitor — ModCod should drop as C/N falls.',
      'Open NMS / Alarms and confirm a rain fade alarm is active.',
    ],
    checks: [
      {
        id: 'scenario',
        label: 'Rain Fade scenario is active',
        hint: 'Use the Scenario dropdown in the header.',
        check: (s) => s.scenario === 'Rain Fade' || s.rain >= 10,
      },
      {
        id: 'modcod',
        label: 'At least one remote stepped below 32APSK',
        hint: 'Wait a few sim seconds after rain is applied.',
        check: (s) => s.remotes.some((r) => r.power && r.modcod !== '32APSK'),
      },
      {
        id: 'alarm',
        label: 'Rain fade alarm is present',
        hint: 'Open NMS / Alarms after applying Rain Fade.',
        check: (s) =>
          s.alarms.some(
            (a) =>
              a.title.toLowerCase().includes('rain') ||
              a.sev === 'CRITICAL' ||
              a.sev === 'MAJOR',
          ),
      },
    ],
  },
  {
    id: 'commissioning',
    title: 'Commissioning (iSite)',
    objectives: [
      'Pick a virtual VSAT (1.2 / 1.8 / 2.4 m · C or Ku) and bind a terminal',
      'Apply modem model + BUC/LNB, then track/point/lock a satellite',
      'Set hub RF/power, peak & pole, then commission the site',
    ],
    preset: 'commissioning',
    steps: [
      'Open iSite — Enugu starts powered off with hub Tx low.',
      'Step 1: Choose a virtual VSAT kit (dish × C/Ku), bind a terminal (e.g. X7-ENU-005), confirm.',
      'Step 2–3: Apply modem model, then band-matched BUC/LNB/dish/pol.',
      'Step 4: Pick a satellite, power the modem, slew Az/El until score ≥ 78, then Lock.',
      'Step 5: Set Hub Tx to 45–85%, enable RF, confirm hub RF.',
      'Step 6: Fine-tune Az/El (peak) and pol (pole) until both PASS, then confirm.',
      'Step 7: Run compression/logon if desired, then Commission site.',
    ],
    checks: [
      {
        id: 'terminal-model-rf',
        label: 'Virtual VSAT bound, model & BUC/LNB applied',
        hint: 'Pick a 1.2/1.8/2.4 m C or Ku kit, bind a terminal, then complete steps 2–3.',
        check: (s) =>
          s.terminalBound &&
          s.modelApplied &&
          s.rfChainApplied &&
          (s.vsatDish === '1.2' || s.vsatDish === '1.8' || s.vsatDish === '2.4') &&
          (s.vsatBand === 'C' || s.vsatBand === 'Ku'),
      },
      {
        id: 'sat-lock',
        label: 'Satellite locked',
        hint: 'Point Az/El close to the target and click Lock (modem must be powered).',
        check: (s) => s.satLocked && Boolean(s.selectedSatId),
      },
      {
        id: 'hub-rf',
        label: 'Hub Tx in band and remote powered',
        hint: 'Set Hub Tx between 45–85% and power the Enugu modem (RF enable in step 5).',
        check: (s) => {
          const r = s.remotes.find((x) => x.id === 5);
          return s.hubTx >= 45 && s.hubTx <= 85 && Boolean(r?.power);
        },
      },
      {
        id: 'peak-pole',
        label: 'Peak & pole passed',
        hint: 'Fine-tune Az/El and pol skew until both meters PASS, then confirm.',
        check: (s) => s.peakOk && s.poleOk,
      },
      {
        id: 'done',
        label: 'Site commissioned',
        hint: 'On step 7, click Commission site and wait for verification to finish.',
        check: (s) => s.commissionDone,
      },
    ],
  },
  {
    id: 'alarms',
    title: 'Alarm handling',
    objectives: [
      'Work a CRITICAL remote-offline alarm',
      'Acknowledge and clear it',
      'Drill down into iMonitor',
    ],
    preset: 'alarms',
    steps: [
      'Open NMS / Alarms — Remote Fault has powered off Kano Site.',
      'Acknowledge the CRITICAL offline alarm.',
      'Clear the alarm, then use Drill down to open iMonitor.',
    ],
    checks: [
      {
        id: 'critical',
        label: 'A CRITICAL alarm exists or was handled',
        hint: 'Remote Fault should create a Kano offline CRITICAL.',
        check: (s) =>
          s.alarms.some((a) => a.sev === 'CRITICAL') ||
          s.ackAlarms.length > 0 ||
          s.clearedAlarms.length > 0,
      },
      {
        id: 'ack',
        label: 'At least one alarm acknowledged',
        hint: 'Click Acknowledge on an alarm row.',
        check: (s) => s.ackAlarms.length > 0,
      },
      {
        id: 'clear',
        label: 'At least one alarm cleared',
        hint: 'Click Clear on an alarm after acknowledging.',
        check: (s) => s.clearedAlarms.length > 0,
      },
      {
        id: 'drill',
        label: 'Opened iMonitor after alarm work',
        hint: 'Use Drill down on an alarm, or open iMonitor manually.',
        check: (s) => s.tab === 'iMonitor' && (s.ackAlarms.length > 0 || s.clearedAlarms.length > 0),
      },
    ],
  },
  {
    id: 'link-budget',
    title: 'Link budget check',
    objectives: [
      'Use the Link Budget calculator',
      'Improve margin by dish size and rain fade',
      'Reach a healthy margin (>= 3 dB)',
    ],
    preset: 'link-budget',
    steps: [
      'Open Link Budget — the lab starts with a thin/negative margin.',
      'Increase remote dish size.',
      'Reduce rain fade and/or raise hub Tx until margin is healthy (>= 3 dB).',
    ],
    checks: [
      {
        id: 'tab',
        label: 'Link Budget tab is open',
        hint: 'Select Link Budget from the tab bar.',
        check: (s) => s.tab === 'Link Budget',
      },
      {
        id: 'dish',
        label: 'Dish size raised above 1.2 m',
        hint: 'Move the Remote dish size slider upward.',
        check: (s) => s.dishSize > 1.2,
      },
      {
        id: 'margin',
        label: 'Link margin is healthy (>= 3 dB)',
        hint: 'Lower rain fade and/or increase dish / hub Tx.',
        check: (s) => s.linkMargin >= 3,
      },
    ],
  },
  {
    id: 'provision',
    title: 'Basic provision (iBuilder)',
    objectives: [
      'Open iBuilder configuration',
      'Add a QoS profile or provision a terminal',
      'Confirm the new object is saved locally',
    ],
    preset: 'provision',
    steps: [
      'Open iBuilder (Config).',
      'Add a new QoS profile (unique name) OR provision a new terminal with a unique MAC.',
      'Confirm it appears in the list (saved to local classroom storage).',
    ],
    checks: [
      {
        id: 'tab',
        label: 'iBuilder tab is open',
        hint: 'Select iBuilder (Config).',
        check: (s) => s.tab === 'iBuilder',
      },
      {
        id: 'object',
        label: 'New profile or terminal was added',
        hint: 'Use Add Profile or Provision Terminal with a new name/MAC.',
        check: (s) =>
          s.profilesCount > 4 ||
          s.terminalsCount > 5 ||
          s.profileNames.some((n) => /lab|student|train|new/i.test(n)) ||
          s.terminalMacs.some((m) => /lab|aa:bb|00:11/i.test(m)),
      },
      {
        id: 'saved',
        label: 'At least one local save recorded',
        hint: 'Adding a profile/terminal triggers local save.',
        check: (s) => s.savedCount > 0,
      },
    ],
  },
];

export function getLab(id: string) {
  return LABS.find((l) => l.id === id) ?? null;
}
