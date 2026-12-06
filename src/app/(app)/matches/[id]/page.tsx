import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { canManageTeam, getViewer } from '@/lib/auth';
import { getMatchBundle, getTeamWithRoster, pairKey, pairRecords, unwrap } from '@/lib/queries';
import { NotesPanel } from '@/components/notes-panel';
import { AvailabilityPicker } from '@/components/availability';
import { Badge, Button, Card, Details, Field, Input, LinkButton, PageHeader, Section, Select } from '@/components/ui';
import { fmtDateTime, utcToZoned } from '@/lib/domain/time';
import { lineLabel } from '@/lib/domain/rules';
import { fmtRating } from '@/lib/domain/ratings';
import { LineCard } from '../line-card';
import { deleteMatch, updateMatch } from '../actions';

export default async function MatchPage({ params }: PageProps<'/matches/[id]'>) {
  const { id } = await params;
  const supabase = await createClient();
  const viewer = await getViewer();
  const b = await getMatchBundle(supabase, id);
  if (!b) notFound();
  const { match, team, opponent, lines, availability, names } = b;
  const manage = canManageTeam(viewer, team);
  const canScore = manage || viewer.teamIds.includes(team.id);
  const ours = (await getTeamWithRoster(supabase, team.id))!;
  const oppRoster = opponent
    ? unwrap(await supabase.from('team_members').select('person:people(id, full_name, gender)').eq('team_id', opponent.id)).map((m) => m.person!).sort((a, b) => a.full_name.localeCompare(b.full_name))
    : [];
  const ntrp = new Map(ours.roster.map((r) => [r.id, r.ntrp?.value ?? null]));
  const usIds = lines.flatMap((l) => l.players.filter((p) => p.side === 'us').map((p) => p.person_id));
  const pairs = await pairRecords(supabase, usIds);

  const avail = new Map(availability.map((a) => [a.person_id, a]));
  const mine = viewer.personId ? avail.get(viewer.personId) : undefined;
  const onRoster = ours.roster.some((r) => r.id === viewer.personId);
  const groups = { yes: [] as string[], maybe: [] as string[], no: [] as string[], none: [] as string[] };
  for (const p of ours.roster) {
    const s = avail.get(p.id)?.status;
    groups[s ?? 'none'].push(p.full_name.split(' ')[0] + (avail.get(p.id)?.note ? '*' : ''));
  }
  const won = lines.filter((l) => l.winner === 'us').length;
  const lost = lines.filter((l) => l.winner === 'them').length;
  const lineupSet = lines.filter((l) => l.players.some((p) => p.side === 'us')).length;
  const local = utcToZoned(match.starts_at);

  return (
    <>
      <PageHeader
        title={`${match.is_home === false ? '@' : 'vs'} ${opponent?.name ?? 'TBD'}`}
        back={`/teams/${team.id}`}
        subtitle={
          <>
            <Link href={`/teams/${team.id}`} className="font-medium text-court">{team.name}</Link> · {fmtDateTime(match.starts_at)}
            {match.site && <> · {match.site}</>}
            {match.status !== 'scheduled' && <Badge className="ml-1">{match.status}</Badge>}
          </>
        }
      />

      {(won + lost > 0) && (
        <Card className="mb-4 flex items-center justify-between">
          <span className="text-sm font-semibold text-ink-muted">Team score</span>
          <span className={`text-2xl font-bold ${won > lost ? 'text-court' : won < lost ? 'text-red-700' : ''}`}>{won}–{lost}</span>
        </Card>
      )}

      {onRoster && viewer.personId && match.status === 'scheduled' && (
        <Section title="Are you in?" className="mt-0">
          <AvailabilityPicker matchId={id} personId={viewer.personId} status={mine?.status ?? null} note={mine?.note ?? null} />
        </Section>
      )}

      <Section
        title={`Lines${lineupSet ? '' : ' — no lineup yet'}`}
        action={manage && <LinkButton href={`/matches/${id}/lineup`} variant="ghost" className="min-h-8 px-2 text-sm">Lineup builder ›</LinkButton>}
      >
        <div className="space-y-2">
          {lines.map((l) => {
            const us = l.players.filter((p) => p.side === 'us').sort((a, b) => a.slot - b.slot).map((p) => ({ ...names.get(p.person_id)!, ntrp: ntrp.get(p.person_id) }));
            const them = l.players.filter((p) => p.side === 'them').sort((a, b) => a.slot - b.slot).map((p) => names.get(p.person_id)!);
            const rec = us.length === 2 ? pairs.get(pairKey(us[0].id, us[1].id)) : undefined;
            return (
              <LineCard
                key={l.id}
                matchId={id}
                lineId={l.id}
                label={lineLabel({ kind: l.kind, lineNumber: l.line_number })}
                kind={l.kind}
                us={us}
                them={them}
                sets={l.sets.map((s) => ({ us: s.us_games, them: s.them_games, us_tb: s.us_tiebreak, them_tb: s.them_tiebreak, mtb: s.is_match_tiebreak }))}
                winner={l.winner}
                outcome={l.outcome}
                canScore={canScore}
                opponentRoster={oppRoster}
                opponentTeamId={opponent?.id ?? null}
                pairRecord={rec && rec.played ? `${rec.wins}-${rec.losses}` : null}
              />
            );
          })}
        </div>
        <div className="mt-2 px-1 text-right">
          <Link href={`/matches/${id}/history`} className="text-xs font-semibold text-court">Score edit history ›</Link>
        </div>
      </Section>

      <Section title="Availability">
        <Card className="space-y-1 text-sm">
          <div><Badge tone="green">In {groups.yes.length}</Badge> {groups.yes.join(', ')}</div>
          <div><Badge tone="amber">Maybe {groups.maybe.length}</Badge> {groups.maybe.join(', ')}</div>
          <div><Badge tone="red">Out {groups.no.length}</Badge> {groups.no.join(', ')}</div>
          <div><Badge>No reply {groups.none.length}</Badge> {groups.none.join(', ')}</div>
          {availability.some((a) => a.note) && (
            <ul className="mt-2 border-t border-line pt-2 text-xs text-ink-muted">
              {availability.filter((a) => a.note).map((a) => (
                <li key={a.person_id}>* {ours.roster.find((r) => r.id === a.person_id)?.full_name}: {a.note}</li>
              ))}
            </ul>
          )}
          <Link href={`/teams/${team.id}/availability`} className="block pt-1 text-xs font-semibold text-court">Season grid ›</Link>
        </Card>
      </Section>

      {opponent && (
        <Section title="Opponent" action={<Link href={`/teams/${opponent.id}`} className="text-sm font-semibold text-court">Team page ›</Link>}>
          <Card className="text-sm">
            {oppRoster.length === 0 ? <span className="text-ink-muted">No roster yet. Players get added as you enter scores.</span> : (
              <div className="flex flex-wrap gap-1.5">
                {oppRoster.map((p) => <Link key={p.id} href={`/people/${p.id}`} className="rounded-full bg-canvas px-2.5 py-1">{p.full_name}</Link>)}
              </div>
            )}
            <p className="mt-2 text-xs text-ink-muted">Full scouting reports arrive in Phase 3.</p>
          </Card>
        </Section>
      )}

      <Section title="Match notes">
        <NotesPanel subject="match" matchId={id} path={`/matches/${id}`} />
      </Section>

      {manage && (
        <Section title="Match details">
          <Details summary={<span className="text-sm">Edit date, site, status</span>}>
            <form action={updateMatch} className="space-y-3">
              <input type="hidden" name="id" value={id} />
              <div className="grid grid-cols-2 gap-2">
                <Field label="Date"><Input type="date" name="date" defaultValue={local.date} /></Field>
                <Field label="Time"><Input type="time" name="time" defaultValue={local.time} /></Field>
              </div>
              <Field label="Site"><Input name="site" defaultValue={match.site ?? ''} /></Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Home/Away">
                  <Select name="home_away" defaultValue={match.is_home === true ? 'home' : match.is_home === false ? 'away' : ''}>
                    <option value="">—</option><option value="home">Home</option><option value="away">Away</option>
                  </Select>
                </Field>
                <Field label="Status">
                  <Select name="status" defaultValue={match.status}>
                    <option value="scheduled">Scheduled</option><option value="completed">Completed</option><option value="postponed">Postponed</option><option value="cancelled">Cancelled</option>
                  </Select>
                </Field>
              </div>
              <Button type="submit" className="w-full">Save</Button>
            </form>
            <form action={deleteMatch} className="mt-3">
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="team_id" value={team.id} />
              <Button type="submit" variant="danger" className="w-full">Delete match</Button>
            </form>
          </Details>
        </Section>
      )}
      <p className="mt-6 text-center text-xs text-ink-muted">Our NTRPs: {ours.roster.filter((r) => usIds.includes(r.id)).map((r) => `${r.full_name.split(' ')[0]} ${fmtRating(r.ntrp?.value)}`).join(' · ') || '—'}</p>
    </>
  );
}
