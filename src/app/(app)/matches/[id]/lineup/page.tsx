import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { canManageTeam, getViewer } from '@/lib/auth';
import { getMatchBundle, getTeamWithRoster, pairNoteCounts, pairRecords } from '@/lib/queries';
import { PageHeader } from '@/components/ui';
import { fmtDateTime } from '@/lib/domain/time';
import type { TeamRules } from '@/lib/domain/rules';
import { LineupBuilder, type BuilderPlayer } from './builder';

export default async function LineupPage({ params }: PageProps<'/matches/[id]/lineup'>) {
  const { id } = await params;
  const supabase = await createClient();
  const viewer = await getViewer();
  const b = await getMatchBundle(supabase, id);
  if (!b) notFound();
  if (!canManageTeam(viewer, b.team)) redirect(`/matches/${id}`);
  const { roster } = (await getTeamWithRoster(supabase, b.team.id))!;
  const ids = roster.map((r) => r.id);
  // Include anyone already on a line who has since left the roster, so they can be seen and removed.
  const extraIds = b.lines.flatMap((l) => l.players.filter((p) => p.side === 'us' && !ids.includes(p.person_id)).map((p) => p.person_id));
  const [pairs, noteCounts] = await Promise.all([pairRecords(supabase, ids), pairNoteCounts(supabase, ids)]);
  const avail = new Map(b.availability.map((a) => [a.person_id, a]));

  const players: BuilderPlayer[] = [
    ...roster.map((r) => ({
      id: r.id,
      name: r.full_name,
      gender: r.gender,
      ntrp: r.ntrp?.value ?? null,
      ntrpOfficial: r.ntrp?.official ?? false,
      onRoster: true,
      availability: avail.get(r.id)?.status ?? null,
      availabilityNote: avail.get(r.id)?.note ?? null,
      side: r.preferred_side,
    })),
    ...extraIds.map((pid) => ({
      id: pid, name: b.names.get(pid)?.full_name ?? '?', gender: (b.names.get(pid)?.gender ?? 'X') as 'M' | 'F' | 'X',
      ntrp: null, ntrpOfficial: false, onRoster: false, availability: null, availabilityNote: null, side: null,
    })),
  ];
  const t = b.team;
  const rules: TeamRules = {
    league_type: t.league_type, level: Number(t.level), gender_rule: t.gender_rule,
    singles_lines: t.singles_lines, doubles_lines: t.doubles_lines,
    combined_limit: t.combined_limit === null ? null : Number(t.combined_limit),
    individual_max: t.individual_max === null ? null : Number(t.individual_max),
    partner_gap_max: t.partner_gap_max === null ? null : Number(t.partner_gap_max),
  };
  const lines = b.lines.map((l) => ({
    id: l.id,
    kind: l.kind,
    lineNumber: l.line_number,
    playerIds: Array.from({ length: l.kind === 'singles' ? 1 : 2 }, (_, i) => l.players.find((p) => p.side === 'us' && p.slot === i + 1)?.person_id ?? null),
  }));

  return (
    <>
      <PageHeader title="Lineup" subtitle={`vs ${b.opponent?.name ?? 'TBD'} · ${fmtDateTime(b.match.starts_at)}`} back={`/matches/${id}`} />
      <LineupBuilder
        matchId={id}
        rules={rules}
        lines={lines}
        players={players}
        pairs={Object.fromEntries(pairs)}
        pairNotes={Object.fromEntries(noteCounts)}
      />
    </>
  );
}
