'use server';
import { revalidatePath } from 'next/cache';
import { actionContext } from '@/lib/auth';

type Subject = 'person' | 'pairing' | 'match' | 'team';

export async function addNote(form: FormData) {
  const { supabase, viewer } = await actionContext();
  const subject = String(form.get('subject')) as Subject;
  const body = String(form.get('body') ?? '').trim();
  const path = String(form.get('path') ?? '/');
  if (!body) return;
  const row: {
    subject: Subject; body: string; author_id: string;
    person_id?: string; person2_id?: string; match_id?: string; team_id?: string;
  } = { subject, body, author_id: viewer.userId };
  if (subject === 'person') row.person_id = String(form.get('person_id'));
  if (subject === 'pairing') {
    const [a, b] = [String(form.get('person_id')), String(form.get('person2_id'))].sort();
    if (a === b) throw new Error('A pairing needs two different people');
    row.person_id = a;
    row.person2_id = b;
  }
  if (subject === 'match') row.match_id = String(form.get('match_id'));
  if (subject === 'team') row.team_id = String(form.get('team_id'));
  const { error } = await supabase.from('notes').insert(row);
  if (error) throw new Error(error.message);
  revalidatePath(path);
}

export async function updateNote(form: FormData) {
  const { supabase } = await actionContext();
  const { error } = await supabase
    .from('notes')
    .update({ body: String(form.get('body') ?? '').trim() })
    .eq('id', String(form.get('id')));
  if (error) throw new Error(error.message);
  revalidatePath(String(form.get('path') ?? '/'));
}

export async function deleteNote(form: FormData) {
  const { supabase } = await actionContext();
  const { error } = await supabase.from('notes').delete().eq('id', String(form.get('id')));
  if (error) throw new Error(error.message);
  revalidatePath(String(form.get('path') ?? '/'));
}
