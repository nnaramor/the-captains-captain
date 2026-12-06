import { createClient } from '@/lib/supabase/server';
import { unwrap } from '@/lib/queries';
import { Badge, Button, Card, Empty, Field, Input, List, ListLink, PageHeader, Section, Select } from '@/components/ui';
import { fmtDate, todayInTz } from '@/lib/domain/time';
import { createSession } from './actions';

export default async function PlayPage() {
  const supabase = await createClient();
  const sessions = unwrap(
    await supabase.from('play_sessions').select('*, players:session_players(count)').order('played_on', { ascending: false }).order('created_at', { ascending: false }).limit(40),
  );
  return (
    <>
      <PageHeader title="Play" subtitle="Quads and practice sessions — tennis or pickleball" />
      <Card>
        <form action={createSession} className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Format">
              <Select name="kind" defaultValue="practice">
                <option value="practice">Multi-court practice</option>
                <option value="quads">Quads (4 players)</option>
              </Select>
            </Field>
            <Field label="Sport">
              <Select name="sport" defaultValue="tennis"><option value="tennis">Tennis</option><option value="pickleball">Pickleball</option></Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Date"><Input type="date" name="played_on" defaultValue={todayInTz()} /></Field>
            <Field label="Where"><Input name="location" placeholder="optional" /></Field>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Courts" hint="practice only"><Input type="number" name="courts" min={1} max={20} defaultValue={2} /></Field>
            <Field label="Rounds" hint="practice only"><Input type="number" name="rounds" min={1} max={30} defaultValue={4} /></Field>
          </div>
          <Field label="Title"><Input name="title" placeholder="e.g. Sunday drills" /></Field>
          <label className="flex min-h-10 items-center gap-3 text-sm">
            <input type="checkbox" name="allow_singles" className="h-5 w-5 accent-court" /> Use a spare court for singles instead of two byes
          </label>
          <Button type="submit" className="w-full">Start session</Button>
        </form>
      </Card>
      <Section title="Recent sessions">
        {sessions.length === 0 ? <Empty>No sessions yet.</Empty> : (
          <List>
            {sessions.map((s) => (
              <ListLink key={s.id} href={`/play/${s.id}`} right={<Badge tone={s.closed ? 'neutral' : 'green'}>{s.closed ? 'done' : 'live'}</Badge>}>
                <div className="font-semibold">{s.title || (s.kind === 'quads' ? 'Quads' : 'Practice')}</div>
                <div className="text-xs text-ink-muted">
                  {fmtDate(s.played_on)} · {s.sport} · {s.kind === 'quads' ? 'quads' : `${s.courts} courts × ${s.rounds_planned} rounds`} · {s.players[0]?.count ?? 0} players
                  {s.location && ` · ${s.location}`}
                </div>
              </ListLink>
            ))}
          </List>
        )}
      </Section>
    </>
  );
}
