import fs from 'fs';

const files = [
  'src/App.tsx',
  'src/components/Landing.tsx',
  'src/components/LabRunner.tsx',
  'src/TrainerApp.tsx',
  'src/components/Chart.tsx',
  'src/components/Field.tsx',
  'src/sim/helpers.ts',
];

const replacements = [
  [/bg-\[#070d18\](?:\/95)?/g, 'theme-header'],
  [/bg-\[#0a1220\]/g, 'bg-[var(--surface)]'],
  [/bg-\[#0e1a2e\]/g, 'bg-[var(--panel)]'],
  [/bg-\[#12233c\]/g, 'bg-[var(--panel2)]'],
  [/hover:bg-\[#12233c\]/g, 'hover:bg-[var(--panel2)]'],
  [/bg-\[#122a3f\]/g, 'bg-[var(--row-selected)]'],
  [/bg-\[#16263f\]/g, 'bg-[var(--track)]'],
  [/bg-\[#0a1526\]/g, 'bg-[var(--select-bg)]'],
  [/text-\[#93a7c2\]/g, 'text-[var(--muted)]'],
  [/text-\[#6d829f\]/g, 'text-[var(--muted2)]'],
  [/text-\[#cbd5e1\]/g, 'text-[var(--text-soft)]'],
  [/text-cyan-300/g, 'text-[var(--accent-text)]'],
  [/text-cyan-200/g, 'text-[var(--accent-text)]'],
  [/bg-cyan-400\/15/g, 'bg-[var(--accent-dim)]'],
  [/border-cyan-400\/30/g, 'border-[var(--accent-border)]'],
  [/border-cyan-400\/40/g, 'border-[var(--accent-border)]'],
  [/border-cyan-400\/60/g, 'border-[var(--accent-border)]'],
  [/bg-\[#070d18\]/g, 'bg-[var(--header)]'],
];

for (const file of files) {
  if (!fs.existsSync(file)) continue;
  let s = fs.readFileSync(file, 'utf8');
  let changed = false;
  for (const [from, to] of replacements) {
    const next = s.replace(from, to);
    if (next !== s) {
      changed = true;
      s = next;
    }
  }
  if (changed) {
    fs.writeFileSync(file, s);
    console.log('updated', file);
  } else {
    console.log('unchanged', file);
  }
}
