import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { unwrap } from '@/lib/queries';
import { Badge, Empty, LinkButton, List, ListLink, PageHeader, Section } from '@/components/ui';
import { LEAGUE_LABEL } from '@/lib/domain/rules';

export default async function TeamsPage() {
  const supabase = await createClient();
  const viewer = await getViewer();
  const teams = unwrap(await supabase.from('teams').select('*, members:team_members(count)').order('name'));
  const ours = teams.filter((t) => t.is_ours);
  const mine = ours.filter((t) => viewer.teamIds.includes(t.id));
  const otherOurs = ours.filter((t) => !viewer.teamIds.includes(t.id));
  const opp = teams.filter((t) => !t.is_ours);

  const row = (t: (typeof teams)[number]) => (
    <ListLink key={t.id} href={`/teams/${t.id}`} right={viewer.captainOf.includes(t.id) ? <Badge tone="green">Captain</Badge> : undefined}>
      <div className="font-semibold">{t.name}</div>
      <div className="text-xs text-ink-muted">
        {LEAGUE_LABEL[t.league_type]} {t.age_division} · {Number(t.level).toFixed(1)}
        {t.season && ` · ${t.season}`} · {t.members[0]?.count ?? 0} players
      </div>
    </ListLink>
  );

  return (
    <>
      <PageHeader title="Teams" action={<LinkButton href="/teams/new" className="min-h-10 px-3 text-sm">+ Team</LinkButton>} />
      <Section title="My teams" className="mt-0">{mine.length ? <List>{mine.map(row)}</List> : <Empty>You&apos;re not on a team yet.</Empty>}</Section>
      {otherOurs.length > 0 && <Section title="Our other teams"><List>{otherOurs.map(row)}</List></Section>}
      <Section title="Opponents">{opp.length ? <List>{opp.map(row)}</List> : <Empty>Opponent teams appear as you schedule matches.</Empty>}</Section>
    </>
  );
}
