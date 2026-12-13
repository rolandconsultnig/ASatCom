import { useState } from 'react';
import type { UserProfile } from '../auth/store';
import { inputCls } from '../sim/helpers';
import { Field } from './Field';

export function ProfileForm({
  initial,
  onSave,
  readOnly = false,
}: {
  initial: UserProfile;
  onSave: (profile: UserProfile) => { ok: boolean; error?: string };
  readOnly?: boolean;
}) {
  const [profile, setProfile] = useState<UserProfile>(initial);
  const [msg, setMsg] = useState('');

  const save = () => {
    const result = onSave(profile);
    setMsg(result.ok ? 'Profile saved.' : result.error || 'Save failed.');
  };

  return (
    <div className="card p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-[16px]">Profile</h2>
        {msg && <span className="text-[12px] text-[var(--accent-text)]">{msg}</span>}
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Full name">
          <input
            className={inputCls()}
            disabled={readOnly}
            value={profile.fullName}
            onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
          />
        </Field>
        <Field label="Email">
          <input
            className={inputCls()}
            disabled={readOnly}
            value={profile.email}
            onChange={(e) => setProfile({ ...profile, email: e.target.value })}
          />
        </Field>
        <Field label="Phone">
          <input
            className={inputCls()}
            disabled={readOnly}
            value={profile.phone}
            onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
          />
        </Field>
        <Field label="Department">
          <input
            className={inputCls()}
            disabled={readOnly}
            value={profile.department}
            onChange={(e) => setProfile({ ...profile, department: e.target.value })}
          />
        </Field>
        <Field label="Cohort / class">
          <input
            className={inputCls()}
            disabled={readOnly}
            value={profile.cohort}
            onChange={(e) => setProfile({ ...profile, cohort: e.target.value })}
          />
        </Field>
      </div>
      <Field label="Bio">
        <textarea
          className={inputCls()}
          rows={3}
          disabled={readOnly}
          value={profile.bio}
          onChange={(e) => setProfile({ ...profile, bio: e.target.value })}
        />
      </Field>
      {!readOnly && (
        <button
          type="button"
          onClick={save}
          className="px-4 py-2.5 rounded-lg bg-[var(--accent)] text-black text-[13px] font-semibold"
        >
          Save profile
        </button>
      )}
    </div>
  );
}
