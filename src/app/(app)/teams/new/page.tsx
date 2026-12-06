import { Button, Card, PageHeader } from '@/components/ui';
import { TeamFields } from '../team-fields';
import { createTeam } from '../actions';

export default function NewTeamPage() {
  return (
    <>
      <PageHeader title="New team" back="/teams" />
      <form action={createTeam} className="space-y-4">
        <Card className="space-y-3">
          <TeamFields />
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name="is_ours" defaultChecked className="h-5 w-5 accent-court" />
            <span>This is one of our teams</span>
          </label>
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" name="i_captain" defaultChecked className="h-5 w-5 accent-court" />
            <span>I&apos;m the captain</span>
          </label>
          <p className="text-xs text-ink-muted">Line format and rating rules default from the league type; adjust them under Edit afterwards.</p>
        </Card>
        <Button type="submit" className="w-full">Create team</Button>
      </form>
    </>
  );
}
