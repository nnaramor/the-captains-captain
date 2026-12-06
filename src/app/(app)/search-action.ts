'use server';
import { actionContext } from '@/lib/auth';

export interface PersonHit { id: string; full_name: string; gender: string; matched_alias: string | null }

/** People search for pickers (roster add, invites, sessions). */
export async function searchPeopleAction(q: string): Promise<PersonHit[]> {
  const { supabase } = await actionContext();
  const query = q.trim();
  if (!query) return [];
  const { data, error } = await supabase.rpc('search_people', { q: query, max_results: 12 });
  if (error) throw new Error(error.message);
  return data;
}
