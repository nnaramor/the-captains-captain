import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { ntrpFor, unwrap, authorNames } from '@/lib/queries';
import { Badge, Empty, Input, LinkButton, List, ListLink, PageHeader, cx } from '@/components/ui';
import { fmtRating } from '@/lib/domain/ratings';
import { fmtDate } from '@/lib/domain/time';

export default async function PeoplePage({ searchParams }: PageProps<'/people'>) {
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q.trim() : '';
  const tab = sp.tab === 'notes' ? 'notes' : 'people';
  const filter = sp.filter === 'ours' || sp.filter === 'opponents' ? sp.filter : 'all';
  const supabase = await createClient();

  return (
    <>
      <PageHeader title="People" action={<LinkButton href="/people/new" className="min-h-10 px-3 text-sm">+ Add</LinkButton>} />
      <form className="mb-3 flex gap-2" action="/people">
        <input type="hidden" name="tab" value={tab} />
        <Input name="q" defaultValue={q} type="search" placeholder={tab === 'notes' ? 'Search all notes…' : 'Name or nickname…'} autoComplete="off" />
      </form>
      <div className="mb-4 flex gap-1 rounded-xl bg-white p-1 ring-1 ring-line">
        {(['people', 'notes'] as const).map((t) => (
          <Link key={t} href={`/people?tab=${t}${q ? `&q=${encodeURIComponent(q)}` : ''}`} className={cx('flex-1 rounded-lg py-2 text-center text-sm font-semibold', tab === t ? 'bg-court text-white' : 'text-ink-muted')}>
            {t === 'people' ? 'People' : 'Notes'}
          </Link>
        ))}
      </div>
      {tab === 'people' ? <PeopleList q={q} filter={filter} supabase={supabase} /> : <NotesResults q={q} supabase={supabase} />}
    </>
  );
}

async function PeopleList({ q, filter, supabase }: { q: string; filter: string; supabase: Awaited<ReturnType<typeof createClient>> }) {
  let rows: { id: string; full_name: string; gender: string; matched_alias: string | null }[];
  if (q) {
    rows = unwrap(await supabase.rpc('search_people', { q, max_results: 50 }));
  } else {
    rows = unwrap(await supabase.from('people').select('id, full_name, gender').order('full_name').limit(500)).map((p) => ({ ...p, matched_alias: null }));
  }
  const ids = rows.map((r) => r.id);
  const [ntrp, memberships] = await Promise.all([
    ntrpFor(supabase, ids),
    ids.length ? supabase.from('team_members').select('person_id, team:teams(name, is_ours)').in('person_id', ids) : Promise.resolve({ data: [], error: null }),
  ]);
  const teamsBy = new Map<string, { name: string; is_ours: boolean }[]>();
  for (const m of unwrap(memberships) ?? []) {
    const list = teamsBy.get(m.person_id) ?? [];
    if (m.team) list.push(m.team);
    teamsBy.set(m.person_id, list);
  }
  const visible = rows.filter((r) => {
    if (filter === 'all') return true;
    const ours = (teamsBy.get(r.id) ?? []).some((t) => t.is_ours);
    return filter === 'ours' ? ours : !ours;
  });

  return (
    <>
      <div className="mb-3 flex gap-2 text-sm">
        {(['all', 'ours', 'opponents'] as const).map((f) => (
          <Link key={f} href={`/people?filter=${f}${q ? `&q=${encodeURIComponent(q)}` : ''}`} className={cx('rounded-full px-3 py-1 font-medium ring-1', filter === f ? 'bg-ink text-white ring-ink' : 'bg-white text-ink-muted ring-line')}>
            {f === 'all' ? 'All' : f === 'ours' ? 'Our teams' : 'Opponents'}
          </Link>
        ))}
      </div>
      {visible.length === 0 ? (
        <Empty>{q ? `No one matches “${q}”.` : 'No people yet.'}</Empty>
      ) : (
        <List>
          {visible.map((p) => {
            const r = ntrp.get(p.id);
            const teams = teamsBy.get(p.id) ?? [];
            return (
              <ListLink key={p.id} href={`/people/${p.id}`} right={<span className="font-mono text-sm font-semibold">{fmtRating(r?.value)}</span>}>
                <div className="font-semibold">
                  {p.full_name} <span className="text-xs font-normal text-ink-muted">{p.gender !== 'X' ? p.gender : ''}</span>
                </div>
                <div className="truncate text-xs text-ink-muted">
                  {p.matched_alias && <>aka “{p.matched_alias}” · </>}
                  {teams.map((t) => t.name).join(' · ') || 'No team'}
                </div>
              </ListLink>
            );
          })}
        </List>
      )}
    </>
  );
}

async function NotesResults({ q, supabase }: { q: string; supabase: Awaited<ReturnType<typeof createClient>> }) {
  const notes = q
    ? unwrap(await supabase.rpc('search_notes', { q, max_results: 50 }))
    : unwrap(await supabase.from('notes').select('*').order('created_at', { ascending: false }).limit(30));
  const pids = notes.flatMap((n) => [n.person_id, n.person2_id]).filter((x): x is string => !!x);
  const mids = notes.map((n) => n.match_id).filter((x): x is string => !!x);
  const tids = notes.map((n) => n.team_id).filter((x): x is string => !!x);
  const [people, matches, teams, authors] = await Promise.all([
    pids.length ? supabase.from('people').select('id, full_name').in('id', pids) : { data: [], error: null },
    mids.length ? supabase.from('matches').select('id, starts_at, opponent:teams!matches_opponent_team_id_fkey(name)').in('id', mids) : { data: [], error: null },
    tids.length ? supabase.from('teams').select('id, name').in('id', tids) : { data: [], error: null },
    authorNames(supabase, notes.map((n) => n.author_id)),
  ]);
  const pn = new Map((people.data ?? []).map((p) => [p.id, p.full_name]));
  const mn = new Map((matches.data ?? []).map((m) => [m.id, `vs ${m.opponent?.name ?? 'TBD'} · ${fmtDate(m.starts_at)}`]));
  const tn = new Map((teams.data ?? []).map((t) => [t.id, t.name]));

  if (!notes.length) return <Empty>{q ? `No notes mention “${q}”.` : 'No notes yet.'}</Empty>;
  return (
    <div className="space-y-2">
      {!q && <p className="px-1 text-xs text-ink-muted">Most recent notes. Search to find older ones.</p>}
      {notes.map((n) => {
        const href =
          n.subject === 'match' ? `/matches/${n.match_id}` : n.subject === 'team' ? `/teams/${n.team_id}` : `/people/${n.person_id}`;
        const about =
          n.subject === 'person' ? pn.get(n.person_id!) :
          n.subject === 'pairing' ? `${pn.get(n.person_id!)} + ${pn.get(n.person2_id!)}` :
          n.subject === 'match' ? mn.get(n.match_id!) : tn.get(n.team_id!);
        return (
          <Link key={n.id} href={href} className="block rounded-2xl bg-white p-3 ring-1 ring-line">
            <div className="mb-1 flex items-center gap-2 text-xs">
              <Badge tone={n.subject === 'pairing' ? 'blue' : n.subject === 'match' ? 'amber' : 'green'}>{n.subject}</Badge>
              <span className="font-semibold">{about}</span>
            </div>
            <p className="line-clamp-3 text-sm">{n.body}</p>
            <div className="mt-1 text-xs text-ink-muted">{authors.get(n.author_id ?? '') ?? 'Someone'} · {fmtDate(n.created_at)}</div>
          </Link>
        );
      })}
    </div>
  );
}
