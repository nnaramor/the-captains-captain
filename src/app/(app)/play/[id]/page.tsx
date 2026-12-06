import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { unwrap, unwrapMaybe } from '@/lib/queries';
import { Badge, Button, Card, PageHeader, Section } from '@/components/ui';
import { fmtDate } from '@/lib/domain/time';
import { standings } from '@/lib/domain/quads';
import { scheduleStats } from '@/lib/domain/scheduler';
import { fmtRating } from '@/lib/domain/ratings';
import { closeSession, deleteSession } from '../actions';
import { SessionRoster, RoundCard, SessionControls } from './session-client';

export default async function SessionPage({ params }: PageProps<'/play/[id]'>) {
  const { id } = await params;
  const supabase = await createClient();
  const s = unwrapMaybe(await supabase.from('play_sessions').select('*').eq('id', id).maybeSingle());
  if (!s) notFound();
  const [players, games, byes] = await Promise.all([
    supabase.from('session_players').select('*, person:people(id, full_name, gender)').eq('session_id', id),
    supabase.from('session_games').select('*').eq('session_id', id).order('round').order('court'),
    supabase.from('session_byes').select('*').eq('session_id', id),
  ]);
  const ps = unwrap(players).sort((a, b) => (a.slot ?? 99) - (b.slot ?? 99) || a.person!.full_name.localeCompare(b.person!.full_name));
  const gs = unwrap(games);
  const bs = unwrap(byes);
  const name = new Map(ps.map((p) => [p.person_id, p.person!.full_name]));
  const rounds = [...new Set(gs.map((g) => g.round))].sort((a, b) => a - b);
  const table = standings(
    gs.map((g) => ({ a: [g.a1, g.a2].filter(Boolean) as string[], b: [g.b1, g.b2].filter(Boolean) as string[], score_a: g.score_a, score_b: g.score_b })),
    ps.map((p) => p.person_id),
  );
  const stats = scheduleStats(rounds.map((r) => ({
    round: r,
    games: gs.filter((g) => g.round === r).map((g) => ({ round: r, court: g.court, a: [g.a1, g.a2].filter(Boolean) as string[], b: [g.b1, g.b2].filter(Boolean) as string[] })),
    byes: bs.filter((b) => b.round === r).map((b) => b.person_id),
  })));
  const unit = s.sport === 'pickleball' ? 'pts' : 'games';

  return (
    <>
      <PageHeader
        title={s.title || (s.kind === 'quads' ? 'Quads' : 'Practice')}
        back="/play"
        subtitle={<>{fmtDate(s.played_on)} · {s.sport} · {s.kind === 'quads' ? 'quads' : `${s.courts} courts × ${s.rounds_planned} rounds`}{s.location && ` · ${s.location}`} {s.closed && <Badge>done</Badge>}</>}
      />

      <SessionRoster
        sessionId={id}
        kind={s.kind}
        currentRound={s.current_round}
        closed={s.closed}
        players={ps.map((p) => ({ id: p.person_id, name: p.person!.full_name, gender: p.person!.gender, rating: p.rating === null ? null : Number(p.rating), slot: p.slot, arrived: p.arrived_round, left: p.left_after_round }))}
      />

      {!s.closed && (
        <SessionControls
          sessionId={id}
          kind={s.kind}
          hasRounds={rounds.length > 0}
          playerCount={ps.filter((p) => p.left_after_round === null).length}
          courts={s.courts}
          roundsPlanned={s.rounds_planned}
          allowSingles={s.allow_singles}
        />
      )}

      {rounds.length > 0 && (
        <Section title="Rounds" action={s.kind === 'practice' && <span className="text-xs text-ink-muted">{stats.repeatPartners} repeat partner{stats.repeatPartners === 1 ? '' : 's'} · {stats.repeatOpponents} repeat opp.</span>}>
          <div className="space-y-3">
            {rounds.map((r) => (
              <RoundCard
                key={r}
                sessionId={id}
                round={r}
                isCurrent={r === s.current_round}
                isNext={r === s.current_round + 1}
                locked={r <= s.current_round}
                closed={s.closed}
                unit={unit}
                games={gs.filter((g) => g.round === r).map((g) => ({
                  id: g.id, court: g.court,
                  a: [g.a1, g.a2].filter(Boolean).map((x) => ({ id: x!, name: name.get(x!) ?? '?' })),
                  b: [g.b1, g.b2].filter(Boolean).map((x) => ({ id: x!, name: name.get(x!) ?? '?' })),
                  score_a: g.score_a, score_b: g.score_b,
                }))}
                byes={bs.filter((b) => b.round === r).map((b) => name.get(b.person_id) ?? '?')}
              />
            ))}
          </div>
        </Section>
      )}

      {table.some((t) => t.played > 0) && (
        <Section title="Standings">
          <Card className="p-0">
            <table className="w-full text-sm">
              <thead className="text-xs text-ink-muted">
                <tr><th className="px-4 py-2 text-left">Player</th><th>W-L</th><th>{unit}</th><th className="pr-4">+/−</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {table.map((t, i) => (
                  <tr key={t.id}>
                    <td className="px-4 py-2 font-medium">{i + 1}. {name.get(t.id)}</td>
                    <td className="text-center font-mono">{t.wins}-{t.losses}</td>
                    <td className="text-center font-mono font-bold">{t.pointsFor}</td>
                    <td className="pr-4 text-center font-mono">{t.pointsFor - t.pointsAgainst > 0 ? '+' : ''}{t.pointsFor - t.pointsAgainst}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          {s.kind === 'practice' && <p className="mt-1 px-1 text-xs text-ink-muted">Byes: {ps.map((p) => `${p.person!.full_name.split(' ')[0]} ${stats.byes[p.person_id] ?? 0}`).join(' · ')}</p>}
        </Section>
      )}

      <Section title="Session">
        <div className="flex gap-2">
          <form action={closeSession} className="flex-1">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="closed" value={String(!s.closed)} />
            <Button type="submit" variant="secondary" className="w-full">{s.closed ? 'Reopen' : 'Finish session'}</Button>
          </form>
          <form action={deleteSession}>
            <input type="hidden" name="id" value={id} />
            <Button type="submit" variant="danger">Delete</Button>
          </form>
        </div>
        <p className="mt-2 px-1 text-xs text-ink-muted">Balancing uses each player&apos;s rating at check-in ({s.sport === 'pickleball' ? 'UTR-P, then manual' : 'TennisRecord estimate, then NTRP'}). Avg: {fmtRating(ps.reduce((x, p) => x + Number(p.rating ?? 0), 0) / Math.max(1, ps.filter((p) => p.rating !== null).length))}</p>
      </Section>
    </>
  );
}
