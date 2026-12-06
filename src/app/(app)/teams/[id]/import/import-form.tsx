'use client';
import { useActionState, useMemo, useState } from 'react';
import Link from 'next/link';
import { parseScheduleCsv } from '@/lib/domain/csv';
import { importSchedule, type ImportState } from '../../actions';
import { Button, Card, Textarea } from '@/components/ui';

const SAMPLE = `date,time,opponent,site,home/away
4/12/2027,6:30 PM,Riverside Racquet 3.5,Riverside Racquet Club,away
4/19/2027,10:00 AM,Oak Hill Smash,Home courts,home`;

export function ImportForm({ teamId }: { teamId: string }) {
  const [csv, setCsv] = useState('');
  const [state, action, pending] = useActionState<ImportState, FormData>(importSchedule, {});
  const preview = useMemo(() => (csv.trim() ? parseScheduleCsv(csv) : null), [csv]);

  if (state.created !== undefined) {
    return (
      <Card className="space-y-3">
        <p className="font-semibold">Imported {state.created} match{state.created === 1 ? '' : 'es'}.</p>
        {!!state.skipped && <p className="text-sm text-ink-muted">Skipped {state.skipped} already on the schedule.</p>}
        {state.problems?.map((p) => <p key={p} className="text-sm text-amber-800">{p}</p>)}
        <Link href={`/teams/${teamId}`} className="font-semibold text-court">Back to team ›</Link>
      </Card>
    );
  }

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="team_id" value={teamId} />
      <p className="text-sm text-ink-muted">
        Paste CSV or choose a file. Needs <b>date</b> and <b>opponent</b> columns; <b>time</b>, <b>site</b>, <b>home/away</b> optional.
        “@ Team” means away. New opponents are created automatically; duplicates are skipped.
      </p>
      <input
        type="file"
        accept=".csv,text/csv"
        className="block w-full text-sm"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) setCsv(await f.text());
        }}
      />
      <Textarea name="csv" rows={8} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={SAMPLE} className="font-mono text-xs" />
      {!csv && <button type="button" className="text-sm font-semibold text-court" onClick={() => setCsv(SAMPLE)}>Use sample</button>}
      {preview && (
        <Card className="p-0">
          <div className="border-b border-line px-4 py-2 text-sm font-semibold">
            Preview: {preview.rows.length} match{preview.rows.length === 1 ? '' : 'es'}
            {preview.errors.length > 0 && <span className="text-red-700"> · {preview.errors.length} problem{preview.errors.length === 1 ? '' : 's'}</span>}
          </div>
          <ul className="max-h-72 divide-y divide-line overflow-auto text-sm">
            {preview.rows.map((r) => (
              <li key={r.line} className="px-4 py-2">
                <b>{r.date} {r.time}</b> — {r.isHome === false ? '@ ' : r.isHome ? 'vs ' : ''}{r.opponent}
                {r.site && <span className="text-ink-muted"> · {r.site}</span>}
              </li>
            ))}
            {preview.errors.map((e) => <li key={`e${e.line}`} className="px-4 py-2 text-red-700">Line {e.line}: {e.message}</li>)}
          </ul>
        </Card>
      )}
      {state.error && <p className="text-sm text-red-700">{state.error}</p>}
      <Button type="submit" className="w-full" disabled={pending || !preview?.rows.length}>
        {pending ? 'Importing…' : `Import ${preview?.rows.length ?? 0} matches`}
      </Button>
    </form>
  );
}
