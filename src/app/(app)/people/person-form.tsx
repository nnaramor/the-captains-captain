import { Field, Input, Select } from '@/components/ui';
import type { Person } from '@/lib/queries';

export function PersonFields({ person }: { person?: Partial<Person> }) {
  return (
    <>
      <Field label="Full name">
        <Input name="full_name" required defaultValue={person?.full_name} autoComplete="off" />
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Gender">
          <Select name="gender" defaultValue={person?.gender ?? 'X'}>
            <option value="X">—</option>
            <option value="M">M</option>
            <option value="F">F</option>
          </Select>
        </Field>
        <Field label="Hand">
          <Select name="handedness" defaultValue={person?.handedness ?? ''}>
            <option value="">—</option>
            <option value="R">Right</option>
            <option value="L">Left</option>
          </Select>
        </Field>
        <Field label="Side">
          <Select name="preferred_side" defaultValue={person?.preferred_side ?? ''}>
            <option value="">—</option>
            <option value="deuce">Deuce</option>
            <option value="ad">Ad</option>
            <option value="either">Either</option>
          </Select>
        </Field>
      </div>
      <Field label="City / club">
        <Input name="city" defaultValue={person?.city ?? ''} />
      </Field>
    </>
  );
}
