import { redirect } from 'next/navigation';
import { getViewer } from '@/lib/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { unwrap } from '@/lib/queries';
import { Badge, Button, Card, Details, PageHeader, Section } from '@/components/ui';
import { PersonPicker } from '@/components/person-picker';
import { fmtDate } from '@/lib/domain/time';
import { InviteForm } from './invite-form';
import { linkPerson, setMemberFlags } from './actions';

export default async function AdminPage() {
  const viewer = await getViewer();
  if (!viewer.isAdmin) redirect('/');
  const supabase = await createClient();
  const admin = createAdminClient();
  const [members, people, invites, teams, authUsers] = await Promise.all([
    supabase.from('app_users').select('*').order('created_at'),
    supabase.from('people').select('id, full_name, user_id').not('user_id', 'is', null),
    supabase.from('invites').select('*').order('created_at', { ascending: false }),
    supabase.from('teams').select('id, name').eq('is_ours', true).order('name'),
    admin.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const personByUser = new Map(unwrap(people).map((p) => [p.user_id, p]));
  const emailByUser = new Map((authUsers.data?.users ?? []).map((u) => [u.id, { email: u.email, last: u.last_sign_in_at }]));
  const inviteByUser = new Map(unwrap(invites).map((i) => [i.user_id, i]));

  return (
    <>
      <PageHeader title="Admin" subtitle="Invites and members" />
      <Section title="Invite someone" className="mt-0">
        <Card><InviteForm teams={unwrap(teams)} /></Card>
      </Section>
      <Section title={`Members (${unwrap(members).length})`}>
        <div className="space-y-2">
          {unwrap(members).map((m) => {
            const p = personByUser.get(m.user_id);
            const u = emailByUser.get(m.user_id);
            const inv = inviteByUser.get(m.user_id);
            return (
              <Details key={m.user_id} summary={
                <span className="min-w-0">
                  <span className="block truncate">{p?.full_name ?? <i className="text-ink-muted">unlinked</i>}</span>
                  <span className="block truncate text-xs font-normal text-ink-muted">
                    {u?.email} {m.is_admin && <Badge tone="green">admin</Badge>} {!m.active && <Badge tone="red">disabled</Badge>}
                    {inv && !inv.accepted_at && <Badge tone="amber">invited {fmtDate(inv.created_at)}</Badge>}
                    {u?.last && <> · last in {fmtDate(u.last)}</>}
                  </span>
                </span>
              }>
                <div className="space-y-3">
                  {m.user_id !== viewer.userId && (
                    <div className="flex gap-2">
                      <form action={setMemberFlags} className="flex-1">
                        <input type="hidden" name="user_id" value={m.user_id} />
                        <input type="hidden" name="is_admin" value={String(!m.is_admin)} />
                        <Button type="submit" variant="secondary" className="w-full text-sm">{m.is_admin ? 'Remove admin' : 'Make admin'}</Button>
                      </form>
                      <form action={setMemberFlags} className="flex-1">
                        <input type="hidden" name="user_id" value={m.user_id} />
                        <input type="hidden" name="active" value={String(!m.active)} />
                        <Button type="submit" variant={m.active ? 'danger' : 'secondary'} className="w-full text-sm">{m.active ? 'Disable' : 'Re-enable'}</Button>
                      </form>
                    </div>
                  )}
                  <form action={linkPerson} className="flex gap-2">
                    <input type="hidden" name="user_id" value={m.user_id} />
                    <div className="flex-1"><PersonPicker placeholder="Link to a different person…" /></div>
                    <Button type="submit" variant="secondary" className="text-sm">Link</Button>
                  </form>
                </div>
              </Details>
            );
          })}
        </div>
      </Section>
    </>
  );
}
