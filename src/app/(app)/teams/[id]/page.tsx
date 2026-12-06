import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { canManageTeam, getViewer } from '@/lib/auth';
import { getTeamWithRoster, unwrap } from '@/lib/queries';
import { NotesPanel } from '@/components/notes-panel';
import { PersonPicker } from '@/components/person-picker';
import { Badge, Button, Card, Details, Empty, Field, Input, LinkButton, PageHeader, Section, Select } from '@/components/ui';
import { LEAGUE_LABEL } from '@/lib/domain/rules';
import { fmtRating, RATING_SOURCE_LABEL } from '@/lib/domain/ratings';
import { fmtDateTime, todayInTz } from '@/lib/domain/time';
import { addMember, createMatch, removeMember, setMemberRole } from '../actions';

export default async function TeamPage({ params }: PageProps<'/teams/[id]'>) {
  const { id } = await params;
  const supabase = await createClient();
  const viewer = await getViewer();
  const data = await getTeamWithRoster(supabase, id);
  if (!data) notFound();
  const { team, roster } = data;
  const manage = canManageTeam(viewer, team);

  const matches = unwrap(
    await supabase
      .from('matches')
      .select('*, opponent:teams!matches_opponent_team_id_fkey(id, name), team:teams!matches_team_id_fkey(id, name)')
      .or(`team_id.eq.${id},opponent_team_id.eq.${id}`)
      .order('starts_at'),
  );
  const mids = matches.map((m) => m.id);
  const [results, myAvail] = await Promise.all([
    mids.length ? supabase.from('match_results').select('*').in('match_id', mids) : { data: [], error: null },
    viewer.personId && mids.length ? supabase.from('availability').select('match_id, status').eq('person_id', viewer.personId).in('match_id', mids) : { data: [], error: null },
  ]);
  const res = new Map((results.data ?? []).map((r) => [r.match_id!, r]));
  const avail = new Map((myAvail.data ?? []).map((a) => [a.match_id, a.status]));
  const opponents = unwrap(await supabase.from('teams').select('id, name').eq('is_ours', false).neq('id', id).order('name'));
  const onTeam = roster.some((r) => r.id === viewer.personId);

  const rules = [
    `${team.singles_lines ? `${team.singles_lines}S ` : ''}${team.doubles_lines}D`,
    team.combined_limit !== null && `combined ≤ ${Number(team.combined_limit).toFixed(1)}`,
    team.individual_max !== null && `each ≤ ${Number(team.individual_max).toFixed(1)}`,
    team.partner_gap_max !== null && `gap ≤ ${Number(team.partner_gap_max).toFixed(1)}`,
    team.gender_rule !== 'open' && team.gender_rule,
  ].filter(Boolean);

  let wins = 0, losses = 0;
  for (const m of matches) {
    const r = res.get(m.id);
    if (!r || r.lines_pending || m.status !== 'completed') continue;
    const usWon = (r.lines_won ?? 0) > (r.lines_lost ?? 0);
    const ourSide = m.team_id === id;
    if (usWon === ourSide) wins++; else losses++;
  }

  return (
    <>
      <PageHeader
        title={team.name}
        back="/teams"
        subtitle={
          <span className="flex flex-wrap items-center gap-1.5">
            <Badge tone={team.is_ours ? 'green' : 'neutral'}>{team.is_ours ? 'Ours' : 'Opponent'}</Badge>
            <span>{LEAGUE_LABEL[team.league_type]} {team.age_division} {Number(team.level).toFixed(1)}</span>
            {team.season && <span>· {team.season}</span>}
            <span>· {wins}-{losses}</span>
          </span>
        }
        action={manage ? <LinkButton href={`/teams/${id}/edit`} variant="secondary" className="min-h-9 px-3 text-sm">Edit</LinkButton> : undefined}
      />
      <p className="-mt-2 mb-2 text-xs text-ink-muted">Rules: {rules.join(' · ')}{[team.section, team.district, team.area].filter(Boolean).length > 0 && ` — ${[team.section, team.district, team.area].filter(Boolean).join(' / ')}`}</p>

      <Section
        title="Schedule"
        action={team.is_ours && (
          <div className="flex gap-3 text-sm font-semibold text-court">
            <Link href={`/teams/${id}/availability`}>Availability</Link>
            {manage && <Link href={`/teams/${id}/import`}>Import CSV</Link>}
          </div>
        )}
      >
        {matches.length === 0 ? <Empty>No matches scheduled.</Empty> : (
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {matches.map((m) => {
                const r = res.get(m.id);
                const ourSide = m.team_id === id;
                const other = ourSide ? m.opponent : m.team;
                const done = r && !r.lines_pending && (r.lines_won! + r.lines_lost! > 0);
                const w = ourSide ? r?.lines_won ?? 0 : r?.lines_lost ?? 0;
                const l = ourSide ? r?.lines_lost ?? 0 : r?.lines_won ?? 0;
                const a = avail.get(m.id);
                return (
                  <li key={m.id}>
                    <Link href={`/matches/${m.id}`} className="flex min-h-14 items-center justify-between gap-2 px-4 py-2">
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{m.is_home === false ? '@ ' : 'vs '}{other?.name ?? 'TBD'}</div>
                        <div className="text-xs text-ink-muted">{fmtDateTime(m.starts_at)}{m.site && ` · ${m.site}`}</div>
                      </div>
                      {m.status === 'cancelled' ? <Badge>cancelled</Badge> : done ? (
                        <Badge tone={w > l ? 'green' : 'red'}>{w > l ? 'W' : 'L'} {w}-{l}</Badge>
                      ) : onTeam && ourSide ? (
                        <Badge tone={a === 'yes' ? 'green' : a === 'no' ? 'red' : a === 'maybe' ? 'amber' : 'neutral'}>{a ?? 'reply?'}</Badge>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
        {manage && team.is_ours && (
          <div className="mt-3">
            <Details summary={<span className="text-sm">+ Add match</span>}>
              <form action={createMatch} className="space-y-3">
                <input type="hidden" name="team_id" value={id} />
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Date"><Input name="date" type="date" required defaultValue={todayInTz()} /></Field>
                  <Field label="Time"><Input name="time" type="time" defaultValue="18:30" /></Field>
                </div>
                <Field label="Opponent">
                  <Select name="opponent_team_id" defaultValue="">
                    <option value="">— new opponent (type below) —</option>
                    {opponents.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                  </Select>
                </Field>
                <Input name="opponent_name" placeholder="New opponent team name" />
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Site"><Input name="site" /></Field>
                  <Field label="Home/Away">
                    <Select name="home_away" defaultValue=""><option value="">—</option><option value="home">Home</option><option value="away">Away</option></Select>
                  </Field>
                </div>
                <Button type="submit" className="w-full">Create match</Button>
              </form>
            </Details>
          </div>
        )}
      </Section>

      <Section title={`Roster (${roster.length})`} action={manage && <Link href={`/people/new?team=${id}`} className="text-sm font-semibold text-court">+ New person</Link>}>
        {roster.length === 0 ? <Empty>No players yet.</Empty> : (
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {roster.map((p) => (
                <li key={p.id} className="flex min-h-12 items-center justify-between gap-2 px-4 py-2">
                  <Link href={`/people/${p.id}`} className="min-w-0 flex-1">
                    <span className="font-medium">{p.full_name}</span>{' '}
                    <span className="text-xs text-ink-muted">{p.gender !== 'X' && p.gender}{p.preferred_side && ` · ${p.preferred_side}`}</span>
                    {p.role !== 'player' && <Badge tone="green" className="ml-1">{p.role === 'captain' ? 'C' : 'CC'}</Badge>}
                  </Link>
                  <span className="font-mono text-sm font-semibold" title={p.ntrp ? RATING_SOURCE_LABEL[p.ntrp.source] : 'No NTRP'}>
                    {fmtRating(p.ntrp?.value)}{p.ntrp && !p.ntrp.official && <span className="text-amber-700">*</span>}
                  </span>
                  {manage && (
                    <details className="relative">
                      <summary className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-lg text-ink-muted">⋯</summary>
                      <div className="absolute right-0 z-20 mt-1 w-48 space-y-2 rounded-xl bg-white p-3 shadow-lg ring-1 ring-line">
                        <form action={setMemberRole} className="space-y-2">
                          <input type="hidden" name="team_id" value={id} />
                          <input type="hidden" name="person_id" value={p.id} />
                          <Select name="role" defaultValue={p.role} className="min-h-9 text-sm">
                            <option value="player">Player</option><option value="co_captain">Co-captain</option><option value="captain">Captain</option>
                          </Select>
                          <Button type="submit" variant="secondary" className="min-h-9 w-full text-sm">Set role</Button>
                        </form>
                        <form action={removeMember}>
                          <input type="hidden" name="team_id" value={id} />
                          <input type="hidden" name="person_id" value={p.id} />
                          <Button type="submit" variant="danger" className="min-h-9 w-full text-sm">Remove</Button>
                        </form>
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}
        {manage && (
          <form action={addMember} className="mt-3 flex gap-2">
            <input type="hidden" name="team_id" value={id} />
            <div className="flex-1"><PersonPicker placeholder="Add existing person…" exclude={roster.map((r) => r.id)} /></div>
            <Button type="submit" variant="secondary">Add</Button>
          </form>
        )}
        <p className="mt-2 px-1 text-xs text-ink-muted">* manual rating, not an official NTRP.</p>
      </Section>

      <Section title="Team notes">
        <NotesPanel subject="team" teamId={id} path={`/teams/${id}`} />
      </Section>
    </>
  );
}
