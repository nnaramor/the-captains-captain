import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { unwrapMaybe } from '@/lib/queries';
import { PageHeader } from '@/components/ui';
import { ImportForm } from './import-form';

export default async function ImportPage({ params }: PageProps<'/teams/[id]/import'>) {
  const { id } = await params;
  const supabase = await createClient();
  const team = unwrapMaybe(await supabase.from('teams').select('id, name').eq('id', id).maybeSingle());
  if (!team) notFound();
  return (
    <>
      <PageHeader title="Import schedule" subtitle={team.name} back={`/teams/${id}`} />
      <ImportForm teamId={id} />
    </>
  );
}
