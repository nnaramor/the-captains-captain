'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { actionContext } from '@/lib/auth';
import { RATING_SOURCES, type RatingSource } from '@/lib/domain/ratings';
import { todayInTz } from '@/lib/domain/time';

type G = 'M' | 'F' | 'X';
const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim();
const opt = (f: FormData, k: string) => str(f, k) || null;

export async function createPerson(form: FormData) {
  const { supabase } = await actionContext();
  const full_name = str(form, 'full_name');
  if (!full_name) throw new Error('Name is required');
  const { data: person, error } = await supabase
    .from('people')
    .insert({
      full_name,
      gender: (str(form, 'gender') || 'X') as G,
      handedness: opt(form, 'handedness') as 'R' | 'L' | null,
      preferred_side: opt(form, 'preferred_side') as 'deuce' | 'ad' | 'either' | null,
      city: opt(form, 'city'),
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);

  const aliases = str(form, 'aliases').split(',').map((s) => s.trim()).filter(Boolean);
  if (aliases.length) await supabase.from('person_aliases').insert(aliases.map((alias) => ({ person_id: person.id, alias })));
  const contacts = [
    { kind: 'email' as const, value: str(form, 'email') },
    { kind: 'phone' as const, value: str(form, 'phone') },
  ].filter((c) => c.value);
  if (contacts.length) await supabase.from('person_contacts').insert(contacts.map((c) => ({ ...c, person_id: person.id })));
  const ntrp = str(form, 'ntrp');
  if (ntrp) {
    await supabase.from('rating_snapshots').insert({
      person_id: person.id,
      source: (str(form, 'ntrp_source') || 'USTA_NTRP_YE') as RatingSource,
      value: Number(ntrp),
      as_of: str(form, 'ntrp_as_of') || todayInTz(),
    });
  }
  const teamId = str(form, 'team_id');
  if (teamId) {
    const { error: e } = await supabase.from('team_members').insert({ team_id: teamId, person_id: person.id, role: 'player' });
    if (e) throw new Error(`Created person, but couldn't add to team: ${e.message}`);
    revalidatePath(`/teams/${teamId}`);
  }
  const back = str(form, 'return_to');
  redirect(back && back.startsWith('/') ? back : `/people/${person.id}`);
}

export async function updatePerson(form: FormData) {
  const { supabase } = await actionContext();
  const id = str(form, 'id');
  const { error } = await supabase
    .from('people')
    .update({
      full_name: str(form, 'full_name'),
      gender: (str(form, 'gender') || 'X') as G,
      handedness: opt(form, 'handedness') as 'R' | 'L' | null,
      preferred_side: opt(form, 'preferred_side') as 'deuce' | 'ad' | 'either' | null,
      city: opt(form, 'city'),
    })
    .eq('id', id);
  if (error) throw new Error(error.message);
  redirect(`/people/${id}`);
}

export async function addAlias(form: FormData) {
  const { supabase } = await actionContext();
  const person_id = str(form, 'person_id');
  const alias = str(form, 'alias');
  if (alias) {
    const { error } = await supabase.from('person_aliases').insert({ person_id, alias });
    if (error && !error.message.includes('duplicate')) throw new Error(error.message);
  }
  revalidatePath(`/people/${person_id}`);
}

export async function removeAlias(form: FormData) {
  const { supabase } = await actionContext();
  await supabase.from('person_aliases').delete().eq('id', str(form, 'id'));
  revalidatePath(`/people/${str(form, 'person_id')}`);
}

export async function addContact(form: FormData) {
  const { supabase } = await actionContext();
  const person_id = str(form, 'person_id');
  const value = str(form, 'value');
  if (value) {
    const { error } = await supabase.from('person_contacts').insert({
      person_id,
      kind: (str(form, 'kind') || 'other') as 'email' | 'phone' | 'other',
      value,
      label: opt(form, 'label'),
    });
    if (error) throw new Error(error.message);
  }
  revalidatePath(`/people/${person_id}`);
}

export async function removeContact(form: FormData) {
  const { supabase } = await actionContext();
  await supabase.from('person_contacts').delete().eq('id', str(form, 'id'));
  revalidatePath(`/people/${str(form, 'person_id')}`);
}

export async function addRating(form: FormData) {
  const { supabase, viewer } = await actionContext();
  const person_id = str(form, 'person_id');
  const source = str(form, 'source') as RatingSource;
  if (!RATING_SOURCES.includes(source)) throw new Error('Unknown rating source');
  const value = Number(str(form, 'value'));
  if (!Number.isFinite(value) || value <= 0 || value > 20) throw new Error('Rating value looks wrong');
  const { error } = await supabase.from('rating_snapshots').insert({
    person_id,
    source,
    value,
    as_of: str(form, 'as_of') || todayInTz(),
    source_url: opt(form, 'source_url'),
    entered_by: viewer.userId,
  });
  if (error) throw new Error(error.message);
  revalidatePath(`/people/${person_id}`);
}

export async function deleteRating(form: FormData) {
  const { supabase } = await actionContext();
  const { error } = await supabase.from('rating_snapshots').delete().eq('id', str(form, 'id'));
  if (error) throw new Error(error.message);
  revalidatePath(`/people/${str(form, 'person_id')}`);
}
