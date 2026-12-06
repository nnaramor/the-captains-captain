import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { unwrap } from '@/lib/queries';
import { Badge, Card, Empty, LinkButton, List, ListLink, PageHeader, Section } from '@/components/ui';
import { fmtDateTime } from '@/lib/domain/time';
import { AvailabilityPicker } from '@/components/availability';

export default async function Home() {
  const supabase = await createClient();
  const viewer = await getViewer();
  const now = new Date();
  const since = new Date(now.getTime() - 6 * 3600e3).toISOString();
  const teamIds = viewer.teamIds.length ? viewer.teamIds : ['00000000-0000-0000-0000-000000000000'];

  const [upcomingRes, recentRes, sessionsRes] = await Promise.all([
    supabase
      .from('matches')
      .select('*, team:teams!matches_team_id_fkey(id, name), opponent:teams!matches_opponent_team_id_fkey(name), lines:match_lines(id, players:match_line_players(side))')
      .in('team_id', teamIds)
      .eq('status', 'scheduled')
      .gte('starts_at', since)
      .order('starts_at')
      .limit(8),
    supabase
      .from('matches')
      .select('*, team:teams!matches_team_id_fkey(name), opponent:teams!matches_opponent_team_id_fkey(name), lines:match_lines(winner)')
      .in('team_id', teamIds)
      .lt('starts_at', now.toISOString())
      .eq('status', 'completed')
      .order('starts_at', { ascending: false })
      .limit(5),
    supabase.from('play_sessions').select('id, title, kind, sport, played_on').eq('closed', false).order('played_on', { ascending: false }).limit(3),
  ]);
  const upcoming = unwrap(upcomingRes);
  const recent = unwrap(recentRes);
  const live = unwrap(sessionsRes);
  const mine = viewer.personId && upcoming.length
    ? unwrap(await supabase.from('availability').select('*').eq('person_id', viewer.personId).in('match_id', upcoming.map((m) => m.id)))
    : [];
  const myAvail = new Map(mine.map((a) => [a.match_id, a]));
  const needReply = upcoming.filter((m) => !myAvail.has(m.id)).slice(0, 3);
  const soon = upcoming.filter((m) => viewer.captainOf.includes(m.team_id) && new Date(m.starts_at).getTime() - now.getTime() < 8 * 86400e3);

  return (
    <>
      <PageHeader title={`Hi${viewer.personName ? `, ${viewer.personName.split(' ')[0]}` : ''}`} subtitle="The Captain's Captain" action={
        <form action="/auth/signout" method="post"><button className="min-h-9 text-sm font-medium text-ink-muted">Sign out</button></form>
      } />

      {!viewer.personId && (
        <Card className="mb-4 bg-amber-50 text-sm">Your login isn&apos;t linked to a player profile yet. Ask an admin to link it.</Card>
      )}

      {needReply.length > 0 && (
        <Section title="Can you play?" className="mt-0">
          <div className="space-y-3">
            {needReply.map((m) => (
              <Card key={m.id}>
                <Link href={`/matches/${m.id}`} className="mb-2 block">
                  <div className="font-semibold">{m.team?.name} {m.is_home === false ? '@' : 'vs'} {m.opponent?.name ?? 'TBD'}</div>
                  <div className="text-xs text-ink-muted">{fmtDateTime(m.starts_at)}{m.site && ` · ${m.site}`}</div>
                </Link>
                <AvailabilityPicker matchId={m.id} personId={viewer.personId!} status={null} note={null} />
              </Card>
            ))}
          </div>
        </Section>
      )}

      {soon.length > 0 && (
        <Section title="Captain to-do">
          <List>
            {soon.map((m) => {
              const filled = m.lines.filter((l) => l.players.some((p) => p.side === 'us')).length;
              return (
                <ListLink key={m.id} href={`/matches/${m.id}/lineup`} right={<Badge tone={filled === m.lines.length ? 'green' : 'amber'}>{filled}/{m.lines.length} lines</Badge>}>
                  <div className="font-semibold">Lineup: {m.team?.name}</div>
                  <div className="text-xs text-ink-muted">vs {m.opponent?.name} · {fmtDateTime(m.starts_at)}</div>
                </ListLink>
              );
            })}
          </List>
        </Section>
      )}

      <Section title="Upcoming" className={needReply.length || soon.length ? undefined : 'mt-0'}>
        {upcoming.length === 0 ? <Empty>No upcoming matches on your teams.</Empty> : (
          <List>
            {upcoming.map((m) => {
              const a = myAvail.get(m.id)?.status;
              return (
                <ListLink key={m.id} href={`/matches/${m.id}`} right={<Badge tone={a === 'yes' ? 'green' : a === 'no' ? 'red' : a === 'maybe' ? 'amber' : 'neutral'}>{a ?? 'reply?'}</Badge>}>
                  <div className="font-semibold">{m.is_home === false ? '@' : 'vs'} {m.opponent?.name ?? 'TBD'}</div>
                  <div className="text-xs text-ink-muted">{m.team?.name} · {fmtDateTime(m.starts_at)}</div>
                </ListLink>
              );
            })}
          </List>
        )}
      </Section>

      {recent.length > 0 && (
        <Section title="Recent results">
          <List>
            {recent.map((m) => {
              const w = m.lines.filter((l) => l.winner === 'us').length;
              const l = m.lines.filter((x) => x.winner === 'them').length;
              return (
                <ListLink key={m.id} href={`/matches/${m.id}`} right={<Badge tone={w > l ? 'green' : 'red'}>{w > l ? 'W' : 'L'} {w}-{l}</Badge>}>
                  <div className="font-semibold">vs {m.opponent?.name}</div>
                  <div className="text-xs text-ink-muted">{m.team?.name} · {fmtDateTime(m.starts_at)}</div>
                </ListLink>
              );
            })}
          </List>
        </Section>
      )}

      <Section title="Play" action={<Link href="/play" className="text-sm font-semibold text-court">All sessions ›</Link>}>
        {live.length ? (
          <List>
            {live.map((s) => (
              <ListLink key={s.id} href={`/play/${s.id}`} right={<Badge tone="green">live</Badge>}>
                <div className="font-semibold">{s.title || (s.kind === 'quads' ? 'Quads' : 'Practice')}</div>
                <div className="text-xs text-ink-muted">{s.sport} · {s.played_on}</div>
              </ListLink>
            ))}
          </List>
        ) : (
          <LinkButton href="/play" variant="secondary" className="w-full">Start quads or a practice session</LinkButton>
        )}
      </Section>
    </>
  );
}
