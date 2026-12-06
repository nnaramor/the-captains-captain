import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { unwrapMaybe } from '@/lib/queries';
import { Button, Card, PageHeader } from '@/components/ui';
import { PersonFields } from '../../person-form';
import { updatePerson } from '../../actions';

export default async function EditPersonPage({ params }: PageProps<'/people/[id]/edit'>) {
  const { id } = await params;
  const supabase = await createClient();
  const person = unwrapMaybe(await supabase.from('people').select('*').eq('id', id).maybeSingle());
  if (!person) notFound();
  return (
    <>
      <PageHeader title={`Edit ${person.full_name}`} back={`/people/${id}`} />
      <form action={updatePerson} className="space-y-4">
        <input type="hidden" name="id" value={id} />
        <Card className="space-y-3"><PersonFields person={person} /></Card>
        <Button type="submit" className="w-full">Save</Button>
      </form>
    </>
  );
}
