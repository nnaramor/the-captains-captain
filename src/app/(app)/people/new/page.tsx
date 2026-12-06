import { createClient } from '@/lib/supabase/server';
import { unwrap } from '@/lib/queries';
import { Button, Card, Field, Input, PageHeader, Select } from '@/components/ui';
import { PersonFields } from '../person-form';
import { createPerson } from '../actions';
import { RATING_SOURCES, RATING_SOURCE_LABEL } from '@/lib/domain/ratings';
import { todayInTz } from '@/lib/domain/time';

export default async function NewPersonPage({ searchParams }: PageProps<'/people/new'>) {
  const sp = await searchParams;
  const teamId = typeof sp.team === 'string' ? sp.team : '';
  const supabase = await createClient();
  const teams = unwrap(await supabase.from('teams').select('id, name, is_ours').order('is_ours', { ascending: false }).order('name'));
  return (
    <>
      <PageHeader title="Add person" back={teamId ? `/teams/${teamId}` : '/people'} />
      <form action={createPerson} className="space-y-4">
        {teamId && <input type="hidden" name="return_to" value={`/teams/${teamId}`} />}
        <Card className="space-y-3">
          <PersonFields />
          <Field label="Nicknames / aliases" hint="Comma-separated. Searchable.">
            <Input name="aliases" placeholder="e.g. Bobby, R. Smith" />
          </Field>
        </Card>
        <Card className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Email"><Input name="email" type="email" inputMode="email" /></Field>
            <Field label="Phone"><Input name="phone" type="tel" inputMode="tel" /></Field>
          </div>
        </Card>
        <Card className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <Field label="Rating" className="col-span-1"><Input name="ntrp" inputMode="decimal" placeholder="3.5" /></Field>
            <Field label="Source" className="col-span-2">
              <Select name="ntrp_source" defaultValue="USTA_NTRP_YE">
                {RATING_SOURCES.map((s) => <option key={s} value={s}>{RATING_SOURCE_LABEL[s]}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="As of"><Input name="ntrp_as_of" type="date" defaultValue={todayInTz()} /></Field>
          <Field label="Add to team">
            <Select name="team_id" defaultValue={teamId}>
              <option value="">—</option>
              {teams.map((t) => <option key={t.id} value={t.id}>{t.name}{t.is_ours ? '' : ' (opponent)'}</option>)}
            </Select>
          </Field>
        </Card>
        <Button type="submit" className="w-full">Save</Button>
      </form>
    </>
  );
}
