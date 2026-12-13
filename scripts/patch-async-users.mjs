import fs from 'fs';
const path = 'src/App.tsx';
let s = fs.readFileSync(path, 'utf8');
s = s.replaceAll(
  'onClick={() => { if (provisionClassroomUser(userForm))',
  'onClick={async () => { if (await provisionClassroomUser(userForm))',
);
s = s.replaceAll(
  'onClick={() => { if (provisionClassroomUser(secUserForm))',
  'onClick={async () => { if (await provisionClassroomUser(secUserForm))',
);
// Already partially patched forms
s = s.replaceAll(
  'onClick={() => { if (await provisionClassroomUser(userForm))',
  'onClick={async () => { if (await provisionClassroomUser(userForm))',
);
s = s.replaceAll(
  'onClick={() => { if (await provisionClassroomUser(secUserForm))',
  'onClick={async () => { if (await provisionClassroomUser(secUserForm))',
);
fs.writeFileSync(path, s);
console.log('done');
