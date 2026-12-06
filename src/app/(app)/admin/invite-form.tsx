'use client';
import { useActionState, useState } from 'react';
import { invite, type InviteState } from './actions';
import { PersonPicker } from '@/components/person-picker';
import { Button, Field, Input, Select } from '@/components/ui';

export function InviteForm({ teams }: { teams: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<InviteState, FormData>(invite, {});
  const [existing, setExisting] = useState(true);
  return (
    <form action={action} className="space-y-3">
      <Field label="Email"><Input name="email" type="email" inputMode="email" required /></Field>
      <div className="flex gap-1 rounded-xl bg-canvas p-1 text-sm">
        <button type="button" onClick={() => setExisting(true)} className={`flex-1 rounded-lg py-1.5 font-semibold ${existing ? 'bg-white shadow-sm' : 'text-ink-muted'}`}>Existing player</button>
        <button type="button" onClick={() => setExisting(false)} className={`flex-1 rounded-lg py-1.5 font-semibold ${!existing ? 'bg-white shadow-sm' : 'text-ink-muted'}`}>New person</button>
      </div>
      {existing ? (
        <PersonPicker placeholder="Find their player profile…" />
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <Field label="Name" className="col-span-2"><Input name="full_name" /></Field>
          <Field label="Gender"><Select name="gender"><option value="X">—</option><option value="M">M</option><option value="F">F</option></Select></Field>
        </div>
      )}
      <Field label="Add to team (optional)">
        <Select name="team_id" defaultValue=""><option value="">—</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>
      </Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_admin" className="h-5 w-5 accent-court" /> Admin (can invite others)</label>
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      {state.ok && <p className="text-sm font-semibold text-court">{state.ok}</p>}
      <Button type="submit" disabled={pending} className="w-full">{pending ? 'Sending…' : 'Send invite'}</Button>
    </form>
  );
}
