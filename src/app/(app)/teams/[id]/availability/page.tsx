import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { canManageTeam, getViewer } from '@/lib/auth';
import { getTeamWithRoster, unwrap } from '@/lib/queries';
import { AvailabilityCell } from '@/components/availability';
import { Empty, PageHeader } from '@/components/ui';
import { fmtRating } from '@/lib/domain/ratings';
import { APP_TZ, hoursAgoIso } from '@/lib/domain/time';

export default async function AvailabilityGrid({ params, searchParams }: PageProps<'/teams/[id]/availability'>) {
  const { id } = await params;
  const sp = await searchParams;
  const showPast = sp.past === '1';
  const supabase = await createClient();
  const viewer = await getViewer();
  const data = await getTeamWithRoster(supabase, id);
  if (!data) notFound();
  const { team, roster } = data;
  const manage = canManageTeam(viewer, team);

  let q = supabase.from('matches').select('id, starts_at, opponent:teams!matches_opponent_team_id_fkey(name)').eq('team_id', id).neq('status', 'cancelled').order('starts_at');
  if (!showPast) q = q.gte('starts_at', hoursAgoIso(12));
  const matches = unwrap(await q);
  const avail = matches.length
    ? unwrap(await supabase.from('availability').select('*').in('match_id', matches.map((m) => m.id)))
    : [];
  const cell = new Map(avail.map((a) => [`${a.match_id}|${a.person_id}`, a]));
  const day = (d: string) => new Intl.DateTimeFormat('en-US', { timeZone: APP_TZ, month: 'numeric', day: 'numeric' }).format(new Date(d));

  return (
    <>
      <PageHeader title="Availability" subtitle={team.name} back={`/teams/${id}`} action={<Link href={`?past=${showPast ? 0 : 1}`} className="text-sm font-semibold text-court">{showPast ? 'Upcoming only' : 'Show past'}</Link>} />
      <p className="-mt-2 mb-3 text-xs text-ink-muted">Tap a cell to cycle ✓ in → ? maybe → ✕ out → blank. {manage ? 'As captain you can set anyone.' : 'You can set your own row.'}</p>
      {matches.length === 0 ? <Empty>No upcoming matches.</Empty> : (
        <div className="-mx-4 overflow-x-auto px-4">
          <table className="border-separate border-spacing-1">
            <thead>
              <tr>
                <th className="sticky left-0 z-10 bg-canvas" />
                {matches.map((m) => (
                  <th key={m.id} className="min-w-10 align-bottom text-[11px] font-semibold text-ink-muted">
                    <Link href={`/matches/${m.id}`} className="block leading-tight">
                      {day(m.starts_at)}
                      <span className="block max-w-12 truncate font-normal">{m.opponent?.name.split(' ')[0]}</span>
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {roster.map((p) => (
                <tr key={p.id}>
                  <th className="sticky left-0 z-10 max-w-32 bg-canvas pr-2 text-left text-sm font-medium">
                    <div className="truncate">{p.full_name}</div>
                    <div className="text-[10px] font-normal text-ink-muted">{fmtRating(p.ntrp?.value)} {p.gender !== 'X' && p.gender}</div>
                  </th>
                  {matches.map((m) => {
                    const a = cell.get(`${m.id}|${p.id}`);
                    return (
                      <td key={m.id}>
                        <AvailabilityCell matchId={m.id} personId={p.id} status={a?.status ?? null} note={a?.note} editable={manage || p.id === viewer.personId} />
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <th className="sticky left-0 bg-canvas pr-2 text-left text-xs text-ink-muted">Yes</th>
                {matches.map((m) => (
                  <td key={m.id} className="text-center text-xs font-bold">
                    {roster.filter((p) => cell.get(`${m.id}|${p.id}`)?.status === 'yes').length}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
