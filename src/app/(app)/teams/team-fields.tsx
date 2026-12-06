import { Field, Input, Select } from '@/components/ui';
import { LEAGUE_LABEL, type LeagueType } from '@/lib/domain/rules';
import type { Team } from '@/lib/queries';

export function TeamFields({ team }: { team?: Partial<Team> }) {
  return (
    <>
      <Field label="Team name"><Input name="name" required defaultValue={team?.name} placeholder="e.g. Net Results 7.0 Mixed" /></Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="League">
          <Select name="league_type" defaultValue={team?.league_type ?? 'adult'}>
            {(Object.keys(LEAGUE_LABEL) as LeagueType[]).map((k) => <option key={k} value={k}>{LEAGUE_LABEL[k]}</option>)}
          </Select>
        </Field>
        <Field label="Age">
          <Select name="age_division" defaultValue={team?.age_division ?? '18+'}>
            {['18+', '40+', '55+', '65+'].map((a) => <option key={a}>{a}</option>)}
          </Select>
        </Field>
        <Field label="Level" hint="3.5, or 7.0 combined">
          <Input name="level" inputMode="decimal" required defaultValue={team?.level ?? ''} placeholder="3.5" />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Gender">
          <Select name="gender_rule" defaultValue={team?.gender_rule ?? 'open'}>
            <option value="men">Men</option><option value="women">Women</option><option value="mixed">Mixed</option><option value="open">Open</option>
          </Select>
        </Field>
        <Field label="Season"><Input name="season" defaultValue={team?.season ?? ''} placeholder="2027 Spring" /></Field>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Section"><Input name="section" defaultValue={team?.section ?? ''} /></Field>
        <Field label="District"><Input name="district" defaultValue={team?.district ?? ''} /></Field>
        <Field label="Area"><Input name="area" defaultValue={team?.area ?? ''} /></Field>
      </div>
    </>
  );
}
