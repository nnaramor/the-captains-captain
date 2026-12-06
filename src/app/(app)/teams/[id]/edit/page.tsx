import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { unwrapMaybe } from '@/lib/queries';
import { Button, Card, Field, Input, PageHeader } from '@/components/ui';
import { TeamFields } from '../../team-fields';
import { updateTeam } from '../../actions';

export default async function EditTeamPage({ params }: PageProps<'/teams/[id]/edit'>) {
  const { id } = await params;
  const supabase = await createClient();
  const team = unwrapMaybe(await supabase.from('teams').select('*').eq('id', id).maybeSingle());
  if (!team) notFound();
  return (
    <>
      <PageHeader title="Edit team" back={`/teams/${id}`} />
      <form action={updateTeam} className="space-y-4">
        <input type="hidden" name="id" value={id} />
        <Card className="space-y-3"><TeamFields team={team} /></Card>
        <Card className="space-y-3">
          <h2 className="font-semibold">Lines & rating rules</h2>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Singles lines"><Input name="singles_lines" type="number" min={0} max={6} defaultValue={team.singles_lines} /></Field>
            <Field label="Doubles lines"><Input name="doubles_lines" type="number" min={0} max={6} defaultValue={team.doubles_lines} /></Field>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Field label="Combined max" hint="Partners' sum"><Input name="combined_limit" inputMode="decimal" defaultValue={team.combined_limit ?? ''} /></Field>
            <Field label="Individual max"><Input name="individual_max" inputMode="decimal" defaultValue={team.individual_max ?? ''} /></Field>
            <Field label="Partner gap max" hint="Local rule"><Input name="partner_gap_max" inputMode="decimal" defaultValue={team.partner_gap_max ?? ''} /></Field>
          </div>
          <p className="text-xs text-ink-muted">Blank means no limit. Changing line counts affects new matches only.</p>
        </Card>
        <Button type="submit" className="w-full">Save</Button>
      </form>
    </>
  );
}
