import fs from 'fs';

const path = 'src/App.tsx';
let s = fs.readFileSync(path, 'utf8');

const nmsUsersBlock = `                  <section className="card p-4"><h2 className="font-bold text-[16px]">Users / Roles</h2><p className="text-[12px] text-[var(--muted)] mt-1">Live classroom roster from Auth (not a separate fake NMS list).</p><div className="overflow-x-auto mt-3"><table className="w-full min-w-[380px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">User</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Last Active</th></tr></thead><tbody>{nmsUsers.map((u) => <tr key={u.id} className="border-b border-[var(--line)]"><td className="px-3 py-2 font-semibold">{u.name}<span className="mono text-[10px] text-[var(--muted2)] block">@{u.username}</span></td><td className="px-3 py-2">{u.role}</td><td className="px-3 py-2 text-[var(--muted)]">{u.last}</td></tr>)}</tbody></table></div><div className="grid sm:grid-cols-2 gap-2 mt-3"><Field label="Username"><input className={inputCls()} value={userForm.username} onChange={e => setUserForm({ ...userForm, username: e.target.value })} placeholder="new.operator" /></Field><Field label="Full name"><input className={inputCls()} value={userForm.fullName} onChange={e => setUserForm({ ...userForm, fullName: e.target.value })} placeholder="New operator" /></Field><Field label="Password"><input className={inputCls()} type="password" value={userForm.password} onChange={e => setUserForm({ ...userForm, password: e.target.value })} /></Field><Field label="Role"><select value={userForm.role} onChange={e => setUserForm({ ...userForm, role: e.target.value as 'student' | 'faculty' })}><option value="student">Student Operator</option><option value="faculty">Admin (faculty)</option></select></Field></div><button onClick={() => { if (provisionClassroomUser(userForm)) setUserForm({ username: '', fullName: '', password: '', role: 'student' }); }} className="mt-3 px-4 py-2 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add classroom user</button></section>`;

const authUsersBlock = `                  <section className="card p-4"><h2 className="font-bold text-[16px]">Auth - Users</h2><div className="flex flex-wrap gap-2 mt-2"><label className="flex items-center gap-2 text-[12px] cursor-pointer"><span>RADIUS / TACACS {radiusTacacs ? 'On' : 'Off'}</span><input type="checkbox" checked={radiusTacacs} onChange={e => { setRadiusTacacs(e.target.checked); addAudit('RADIUS / TACACS toggled', e.target.checked ? 'On' : 'Off'); }} className="w-4 h-4 accent-cyan-400" /></label><label className="flex items-center gap-2 text-[12px] cursor-pointer"><span>MFA {mfa ? 'On' : 'Off'}</span><input type="checkbox" checked={mfa} onChange={e => { setMfa(e.target.checked); addAudit('MFA toggled', e.target.checked ? 'On' : 'Off'); }} className="w-4 h-4 accent-cyan-400" /></label><label className="flex items-center gap-2 text-[12px]">Active user:<select value={currentUser} onChange={e => setCurrentUser(e.target.value)} className="!w-[140px]">{nmsUsers.map(u => <option key={u.id} value={u.name}>{u.name}</option>)}</select></label></div><div className="overflow-x-auto mt-3"><table className="w-full min-w-[420px] text-left text-[12px]"><thead><tr className="border-y border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"><th className="px-3 py-2">User</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Last login</th></tr></thead><tbody>{nmsUsers.map((u) => <tr key={u.id} className="border-b border-[var(--line)]"><td className="px-3 py-2 font-semibold">{u.name}</td><td className="px-3 py-2">{u.role}</td><td className="px-3 py-2 text-[var(--muted)]">{u.last}</td></tr>)}</tbody></table></div><div className="grid sm:grid-cols-2 gap-2 mt-3"><Field label="Username"><input className={inputCls()} value={secUserForm.username} onChange={e => setSecUserForm({ ...secUserForm, username: e.target.value })} placeholder="new.user" /></Field><Field label="Full name"><input className={inputCls()} value={secUserForm.fullName} onChange={e => setSecUserForm({ ...secUserForm, fullName: e.target.value })} placeholder="New user" /></Field><Field label="Password"><input className={inputCls()} type="password" value={secUserForm.password} onChange={e => setSecUserForm({ ...secUserForm, password: e.target.value })} /></Field><Field label="Role"><select value={secUserForm.role} onChange={e => setSecUserForm({ ...secUserForm, role: e.target.value as 'student' | 'faculty' })}><option value="student">Student Operator</option><option value="faculty">Admin (faculty)</option></select></Field></div><button onClick={() => { if (provisionClassroomUser(secUserForm)) setSecUserForm({ username: '', fullName: '', password: '', role: 'student' }); }} className="mt-3 px-4 py-2 rounded-lg bg-cyan-400 text-black text-[13px] font-semibold">Add classroom user</button></section>`;

function replaceBetween(src, startMarker, endMarker, replacement) {
  const start = src.indexOf(startMarker);
  if (start < 0) throw new Error('start not found: ' + startMarker.slice(0, 60));
  const end = src.indexOf(endMarker, start);
  if (end < 0) throw new Error('end not found after start');
  // include through end of section card: find </section> after start of this card
  const sectionEnd = src.indexOf('</section>', start);
  if (sectionEnd < 0) throw new Error('section end not found');
  return src.slice(0, start) + replacement + src.slice(sectionEnd + '</section>'.length);
}

// Replace Users / Roles card in NMS
s = replaceBetween(
  s,
  '<section className="card p-4"><h2 className="font-bold text-[16px]">Users / Roles</h2>',
  '</section>',
  nmsUsersBlock,
);

// Replace Auth - Users card
s = replaceBetween(
  s,
  '<section className="card p-4"><h2 className="font-bold text-[16px]">Auth - Users</h2>',
  '</section>',
  authUsersBlock,
);

if (s.includes('users.map') || s.includes('setUsers') || s.includes('userForm.name')) {
  console.error('Still has leftover users references');
  const idx = s.indexOf('users.map');
  console.error('users.map at', idx, s.slice(idx, idx + 80));
  const idx2 = s.indexOf('setUsers');
  console.error('setUsers at', idx2);
  const idx3 = s.indexOf('userForm.name');
  console.error('userForm.name at', idx3, s.slice(idx3, idx3 + 60));
  process.exit(1);
}

fs.writeFileSync(path, s);
console.log('Patched NMS + Auth user panels to AuthContext roster');
