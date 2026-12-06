import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { unwrap, unwrapMaybe, type Tables } from '@/lib/queries';
import { NotesPanel } from '@/components/notes-panel';
import { Badge, Button, Card, Empty, Field, Input, LinkButton, PageHeader, Section, Select, Details } from '@/components/ui';
import { RATING_SOURCES, RATING_SOURCE_LABEL, effectiveNtrp, fmtRating, latestBySource, type RatingSource } from '@/lib/domain/ratings';
import { fmtDate, todayInTz } from '@/lib/domain/time';
import { formatSets } from '@/lib/domain/score';
import { addAlias, addContact, addRating, deleteRating, removeAlias, removeContact } from '../actions';
import { addNote } from '../../notes/actions';
import { lineLabel } from '@/lib/domain/rules';

export default async function PersonPage({ params }: PageProps<'/people/[id]'>) {
  const { id } = await params;
  const supabase = await createClient();
  const viewer = await getViewer();
  const person = unwrapMaybe(await supabase.from('people').select('*').eq('id', id).maybeSingle());
  if (!person) notFound();

  const [aliases, contacts, ratings, memberships, appearances] = await Promise.all([
    supabase.from('person_aliases').select('*').eq('person_id', id).order('alias'),
    supabase.from('person_contacts').select('*').eq('person_id', id),
    supabase.from('rating_snapshots').select('*').eq('person_id', id).order('as_of', { ascending: false }),
    supabase.from('team_members').select('role, team:teams(id, name, is_ours, season, league_type, level)').eq('person_id', id),
    supabase
      .from('match_line_players')
      .select('side, line:match_lines(id, kind, line_number, winner, match_id, sets:match_line_sets(*), players:match_line_players(side, slot, person_id), match:matches(id, starts_at, team:teams!matches_team_id_fkey(name), opponent:teams!matches_opponent_team_id_fkey(name)))')
      .eq('person_id', id),
  ]);
  const ratingRows = unwrap(ratings);
  const snaps = ratingRows.map((r) => ({ source: r.source, value: Number(r.value), as_of: r.as_of, created_at: r.created_at }));
  const eff = effectiveNtrp(snaps);
  const latest = latestBySource(snaps);

  type App = { side: 'us' | 'them'; line: NonNullable<ReturnType<typeof unwrap<typeof appearances.data>>>[number]['line'] };
  const apps = (unwrap(appearances) as App[]).filter((a) => a.line?.match).sort((a, b) => b.line!.match!.starts_at.localeCompare(a.line!.match!.starts_at));
  const otherIds = new Set<string>();
  apps.forEach((a) => a.line!.players.forEach((p) => p.person_id !== id && otherIds.add(p.person_id)));
  const others = otherIds.size ? new Map(unwrap(await supabase.from('people').select('id, full_name').in('id', [...otherIds])).map((p) => [p.id, p.full_name])) : new Map<string, string>();

  // Partner summary
  const partnerStats = new Map<string, { w: number; l: number; n: number }>();
  let wins = 0, losses = 0;
  for (const a of apps) {
    const l = a.line!;
    if (l.winner === a.side) wins++;
    else if (l.winner) losses++;
    if (l.kind !== 'doubles') continue;
    const partner = l.players.find((p) => p.side === a.side && p.person_id !== id);
    if (!partner) continue;
    const s = partnerStats.get(partner.person_id) ?? { w: 0, l: 0, n: 0 };
    s.n++;
    if (l.winner === a.side) s.w++;
    else if (l.winner) s.l++;
    partnerStats.set(partner.person_id, s);
  }
  const path = `/people/${id}`;
  const teams = unwrap(memberships);

  return (
    <>
      <PageHeader
        title={person.full_name}
        back="/people"
        subtitle={
          <span className="flex flex-wrap items-center gap-1.5">
            {person.gender !== 'X' && <Badge>{person.gender === 'M' ? 'Man' : 'Woman'}</Badge>}
            {person.handedness && <Badge>{person.handedness === 'L' ? 'Lefty' : 'Righty'}</Badge>}
            {person.preferred_side && <Badge>{person.preferred_side}</Badge>}
            {person.user_id && <Badge tone="green">member</Badge>}
            {person.city && <span>{person.city}</span>}
          </span>
        }
        action={<LinkButton href={`/people/${id}/edit`} variant="secondary" className="min-h-9 px-3 text-sm">Edit</LinkButton>}
      />

      <div className="grid grid-cols-3 gap-2">
        <Card className="p-3 text-center">
          <div className="text-[11px] font-semibold uppercase text-ink-muted">League NTRP</div>
          <div className="text-2xl font-bold">{fmtRating(eff?.value)}</div>
          <div className="text-[10px] text-ink-muted">{eff ? RATING_SOURCE_LABEL[eff.source] : 'none'}</div>
        </Card>
        <Card className="p-3 text-center">
          <div className="text-[11px] font-semibold uppercase text-ink-muted">TR est.</div>
          <div className="text-2xl font-bold">{fmtRating(latest.TENNISRECORD_EST?.value)}</div>
          <div className="text-[10px] text-ink-muted">{latest.TENNISRECORD_EST ? fmtDate(latest.TENNISRECORD_EST.as_of) : '—'}</div>
        </Card>
        <Card className="p-3 text-center">
          <div className="text-[11px] font-semibold uppercase text-ink-muted">Record</div>
          <div className="text-2xl font-bold">{wins}-{losses}</div>
          <div className="text-[10px] text-ink-muted">league lines</div>
        </Card>
      </div>

      <Section title="Ratings">
        <Details summary={<span>History <span className="text-sm font-normal text-ink-muted">({ratingRows.length})</span></span>}>
          {ratingRows.length === 0 ? (
            <Empty>No ratings yet.</Empty>
          ) : (
            <table className="w-full text-sm">
              <tbody className="divide-y divide-line">
                {ratingRows.map((r) => (
                  <tr key={r.id}>
                    <td className="py-1.5">{RATING_SOURCE_LABEL[r.source as RatingSource]}</td>
                    <td className="py-1.5 font-mono font-semibold">{fmtRating(Number(r.value))}</td>
                    <td className="py-1.5 text-ink-muted">{fmtDate(r.as_of)}</td>
                    <td className="py-1.5 text-right">
                      {r.source_url && <a href={r.source_url} className="text-court underline" target="_blank" rel="noreferrer">src</a>}
                      {viewer.isAdmin && (
                        <form action={deleteRating} className="inline">
                          <input type="hidden" name="id" value={r.id} />
                          <input type="hidden" name="person_id" value={id} />
                          <button className="ml-2 text-xs text-red-700" title="Delete (admin)">×</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <form action={addRating} className="mt-4 space-y-2 border-t border-line pt-4">
            <input type="hidden" name="person_id" value={id} />
            <div className="grid grid-cols-5 gap-2">
              <Field label="Value" className="col-span-2"><Input name="value" inputMode="decimal" required placeholder="3.5" /></Field>
              <Field label="Source" className="col-span-3">
                <Select name="source" defaultValue="USTA_NTRP_YE">
                  {RATING_SOURCES.map((s) => <option key={s} value={s}>{RATING_SOURCE_LABEL[s]}</option>)}
                </Select>
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="As of"><Input name="as_of" type="date" defaultValue={todayInTz()} /></Field>
              <Field label="Source URL"><Input name="source_url" type="url" placeholder="optional" /></Field>
            </div>
            <Button type="submit" variant="secondary" className="w-full">Add rating</Button>
            <p className="text-xs text-ink-muted">Ratings are history: adding never overwrites earlier entries.</p>
          </form>
        </Details>
      </Section>

      <Section title="Teams">
        {teams.length === 0 ? <Empty>Not on a team.</Empty> : (
          <div className="flex flex-wrap gap-2">
            {teams.map((t) => t.team && (
              <Link key={t.team.id} href={`/teams/${t.team.id}`} className="rounded-full bg-white px-3 py-1.5 text-sm font-medium ring-1 ring-line">
                {t.team.name} {t.role !== 'player' && <span className="text-court">· {t.role === 'captain' ? 'C' : 'CC'}</span>}
                {!t.team.is_ours && <span className="text-ink-muted"> · opp</span>}
              </Link>
            ))}
          </div>
        )}
      </Section>

      {partnerStats.size > 0 && (
        <Section title="Partners">
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {[...partnerStats.entries()].sort((a, b) => b[1].n - a[1].n).map(([pid, s]) => (
                <li key={pid} className="flex items-center justify-between px-4 py-2 text-sm">
                  <Link href={`/people/${pid}`} className="font-medium">{others.get(pid)}</Link>
                  <span className="font-mono">{s.w}-{s.l}</span>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      )}

      <Section title="Match history">
        {apps.length === 0 ? <Empty>No matches recorded.</Empty> : (
          <Card className="p-0">
            <ul className="divide-y divide-line">
              {apps.slice(0, 25).map((a) => {
                const l = a.line!;
                const m = l.match!;
                const partner = l.players.find((p) => p.side === a.side && p.person_id !== id);
                const opps = l.players.filter((p) => p.side !== a.side);
                const won = l.winner ? l.winner === a.side : null;
                const sets = l.sets.sort((x: Tables<'match_line_sets'>, y: Tables<'match_line_sets'>) => x.set_number - y.set_number)
                  .map((s: Tables<'match_line_sets'>) => ({ us: s.us_games, them: s.them_games, us_tb: s.us_tiebreak, them_tb: s.them_tiebreak, mtb: s.is_match_tiebreak }));
                return (
                  <li key={l.id}>
                    <Link href={`/matches/${m.id}`} className="block px-4 py-2.5 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{lineLabel({ kind: l.kind, lineNumber: l.line_number })} · {a.side === 'us' ? `vs ${m.opponent?.name ?? '?'}` : `for ${m.opponent?.name ?? '?'} vs ${m.team?.name}`}</span>
                        {won === null ? <Badge>—</Badge> : <Badge tone={won ? 'green' : 'red'}>{won ? 'W' : 'L'}</Badge>}
                      </div>
                      <div className="text-xs text-ink-muted">
                        {fmtDate(m.starts_at)}
                        {partner && <> · w/ {others.get(partner.person_id)}</>}
                        {opps.length > 0 && <> · vs {opps.map((o) => others.get(o.person_id)).join(' / ')}</>}
                        {sets.length > 0 && <> · {formatSets(sets, a.side)}</>}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </Section>

      <Section title="Notes">
        <NotesPanel subject="person" personId={id} path={path} includePairings />
        {otherIds.size > 0 && (
          <div className="mt-3">
            <Details summary={<span className="text-sm">Add a pairing note</span>}>
              <form action={addNote} className="space-y-2">
                <input type="hidden" name="subject" value="pairing" />
                <input type="hidden" name="person_id" value={id} />
                <input type="hidden" name="path" value={path} />
                <Select name="person2_id" required>
                  {[...others.entries()].sort((a, b) => a[1].localeCompare(b[1])).map(([pid, n]) => <option key={pid} value={pid}>{n}</option>)}
                </Select>
                <Input name="body" required placeholder="How do they play together?" />
                <Button type="submit" variant="secondary" className="w-full">Save pairing note</Button>
              </form>
            </Details>
          </div>
        )}
      </Section>

      <Section title="Nicknames & contacts">
        <Card className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {unwrap(aliases).map((a) => (
              <form key={a.id} action={removeAlias} className="inline-flex items-center gap-1 rounded-full bg-canvas px-3 py-1 text-sm">
                <input type="hidden" name="id" value={a.id} />
                <input type="hidden" name="person_id" value={id} />
                {a.alias}
                <button className="text-ink-muted" aria-label={`Remove ${a.alias}`}>×</button>
              </form>
            ))}
            <form action={addAlias} className="flex gap-1">
              <input type="hidden" name="person_id" value={id} />
              <Input name="alias" placeholder="Add nickname" className="min-h-9 w-36 py-1 text-sm" />
              <Button type="submit" variant="ghost" className="min-h-9 px-2 text-sm">Add</Button>
            </form>
          </div>
          <ul className="space-y-1 text-sm">
            {unwrap(contacts).map((c) => (
              <li key={c.id} className="flex items-center justify-between">
                <a href={c.kind === 'email' ? `mailto:${c.value}` : c.kind === 'phone' ? `tel:${c.value}` : undefined} className="text-court underline">{c.value}</a>
                <form action={removeContact}>
                  <input type="hidden" name="id" value={c.id} />
                  <input type="hidden" name="person_id" value={id} />
                  <button className="text-ink-muted" aria-label="Remove contact">×</button>
                </form>
              </li>
            ))}
          </ul>
          <form action={addContact} className="flex gap-1">
            <input type="hidden" name="person_id" value={id} />
            <Select name="kind" className="w-24 min-h-9 py-1 text-sm"><option value="phone">Phone</option><option value="email">Email</option><option value="other">Other</option></Select>
            <Input name="value" placeholder="Value" className="min-h-9 py-1 text-sm" />
            <Button type="submit" variant="ghost" className="min-h-9 px-2 text-sm">Add</Button>
          </form>
        </Card>
      </Section>
    </>
  );
}
