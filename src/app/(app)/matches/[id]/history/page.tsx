import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { authorNames, getMatchBundle, unwrap } from '@/lib/queries';
import { Card, Empty, PageHeader } from '@/components/ui';
import { formatSets, type SetScore } from '@/lib/domain/score';
import { lineLabel } from '@/lib/domain/rules';
import { fmtDateTime } from '@/lib/domain/time';

type Snap = { winner: string | null; outcome: string | null; sets: SetScore[]; them: string[] } | null;

export default async function HistoryPage({ params }: PageProps<'/matches/[id]/history'>) {
  const { id } = await params;
  const supabase = await createClient();
  const b = await getMatchBundle(supabase, id);
  if (!b) notFound();
  const events = unwrap(await supabase.from('score_events').select('*').eq('match_id', id).order('edited_at', { ascending: false }));
  const authors = await authorNames(supabase, events.map((e) => e.edited_by));
  const lineName = new Map(b.lines.map((l) => [l.id, lineLabel({ kind: l.kind, lineNumber: l.line_number })]));
  const themIds = events.flatMap((e) => [...(((e.before as unknown as Snap)?.them) ?? []), ...(((e.after as unknown as Snap)?.them) ?? [])]);
  const people = themIds.length ? new Map(unwrap(await supabase.from('people').select('id, full_name').in('id', themIds)).map((p) => [p.id, p.full_name])) : new Map();
  const describe = (s: Snap) =>
    !s || (!s.winner && !s.sets?.length) ? 'blank' :
    `${s.sets?.length ? formatSets(s.sets) : 'no sets'} · ${s.winner === 'us' ? 'W' : s.winner === 'them' ? 'L' : 'undecided'}${s.outcome && s.outcome !== 'played' ? ` (${s.outcome})` : ''}${s.them?.length ? ` · vs ${s.them.map((t) => people.get(t) ?? '?').join(' / ')}` : ''}`;

  return (
    <>
      <PageHeader title="Score history" subtitle={`vs ${b.opponent?.name ?? 'TBD'}`} back={`/matches/${id}`} />
      {events.length === 0 ? <Empty>No scores entered yet.</Empty> : (
        <div className="space-y-2">
          {events.map((e) => (
            <Card key={e.id} className="text-sm">
              <div className="mb-1 flex justify-between text-xs text-ink-muted">
                <span><b className="text-ink">{lineName.get(e.line_id)}</b> · {authors.get(e.edited_by ?? '') ?? 'Someone'}</span>
                <span>{fmtDateTime(e.edited_at)}</span>
              </div>
              <div className="text-ink-muted line-through decoration-ink-muted/40">{describe(e.before as unknown as Snap)}</div>
              <div className="font-semibold">{describe(e.after as unknown as Snap)}</div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
