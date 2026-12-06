import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { getViewer } from '@/lib/auth';
import { authorNames, unwrap } from '@/lib/queries';
import { addNote, deleteNote, updateNote } from '@/app/(app)/notes/actions';
import { Button, Empty, Textarea } from './ui';
import { fmtDate } from '@/lib/domain/time';

type Props =
  | { subject: 'person'; personId: string; path: string; includePairings?: boolean; title?: string }
  | { subject: 'pairing'; personId: string; person2Id: string; path: string; title?: string }
  | { subject: 'match'; matchId: string; path: string; title?: string }
  | { subject: 'team'; teamId: string; path: string; title?: string };

export async function NotesPanel(props: Props) {
  const supabase = await createClient();
  const viewer = await getViewer();
  let q = supabase.from('notes').select('*').order('created_at', { ascending: false });
  if (props.subject === 'person') {
    q = props.includePairings
      ? q.or(`person_id.eq.${props.personId},person2_id.eq.${props.personId}`).in('subject', ['person', 'pairing'])
      : q.eq('subject', 'person').eq('person_id', props.personId);
  } else if (props.subject === 'pairing') {
    const [a, b] = [props.personId, props.person2Id].sort();
    q = q.eq('subject', 'pairing').eq('person_id', a).eq('person2_id', b);
  } else if (props.subject === 'match') q = q.eq('subject', 'match').eq('match_id', props.matchId);
  else q = q.eq('subject', 'team').eq('team_id', props.teamId);
  const notes = unwrap(await q);

  const authors = await authorNames(supabase, notes.map((n) => n.author_id));
  const partnerIds = notes.filter((n) => n.subject === 'pairing').flatMap((n) => [n.person_id!, n.person2_id!]);
  const partners = partnerIds.length
    ? new Map(unwrap(await supabase.from('people').select('id, full_name').in('id', partnerIds)).map((p) => [p.id, p.full_name]))
    : new Map<string, string>();

  return (
    <div className="space-y-3">
      <form action={addNote} className="space-y-2">
        <input type="hidden" name="subject" value={props.subject} />
        <input type="hidden" name="path" value={props.path} />
        {props.subject === 'person' && <input type="hidden" name="person_id" value={props.personId} />}
        {props.subject === 'pairing' && (
          <>
            <input type="hidden" name="person_id" value={props.personId} />
            <input type="hidden" name="person2_id" value={props.person2Id} />
          </>
        )}
        {props.subject === 'match' && <input type="hidden" name="match_id" value={props.matchId} />}
        {props.subject === 'team' && <input type="hidden" name="team_id" value={props.teamId} />}
        <Textarea name="body" rows={2} required placeholder="Add a note — tendencies, weaknesses, what worked…" />
        <div className="flex justify-end">
          <Button type="submit" variant="secondary" className="min-h-9 px-3 text-sm">Add note</Button>
        </div>
      </form>
      {notes.length === 0 ? (
        <Empty>No notes yet.</Empty>
      ) : (
        <ul className="space-y-2">
          {notes.map((n) => {
            const mine = n.author_id === viewer.userId || viewer.isAdmin;
            const otherId = n.subject === 'pairing' && props.subject === 'person' ? (n.person_id === props.personId ? n.person2_id : n.person_id) : null;
            return (
              <li key={n.id} className="rounded-xl bg-canvas px-3 py-2">
                {otherId && (
                  <div className="mb-1 text-xs font-semibold text-court">
                    with <Link href={`/people/${otherId}`} className="underline">{partners.get(otherId) ?? 'partner'}</Link>
                  </div>
                )}
                <p className="whitespace-pre-wrap text-[15px]">{n.body}</p>
                <div className="mt-1 flex items-center justify-between text-xs text-ink-muted">
                  <span>
                    {authors.get(n.author_id ?? '') ?? 'Someone'} · {fmtDate(n.created_at)}
                    {n.updated_at !== n.created_at && ' · edited'}
                  </span>
                  {mine && (
                    <details className="relative">
                      <summary className="cursor-pointer list-none px-1 font-semibold text-court">Edit</summary>
                      <div className="absolute right-0 z-10 mt-1 w-72 space-y-2 rounded-xl bg-white p-3 shadow-lg ring-1 ring-line">
                        <form action={updateNote} className="space-y-2">
                          <input type="hidden" name="id" value={n.id} />
                          <input type="hidden" name="path" value={props.path} />
                          <Textarea name="body" defaultValue={n.body} rows={3} />
                          <Button type="submit" className="min-h-9 w-full text-sm">Save</Button>
                        </form>
                        <form action={deleteNote}>
                          <input type="hidden" name="id" value={n.id} />
                          <input type="hidden" name="path" value={props.path} />
                          <Button type="submit" variant="danger" className="min-h-9 w-full text-sm">Delete</Button>
                        </form>
                      </div>
                    </details>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
