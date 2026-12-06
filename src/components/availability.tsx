'use client';
import { useOptimistic, useState, useTransition } from 'react';
import { setAvailability } from '@/app/(app)/teams/actions';
import { cx } from './ui';

type Status = 'yes' | 'no' | 'maybe' | null;
const NEXT: Record<string, Status> = { null: 'yes', yes: 'maybe', maybe: 'no', no: null };
const STYLE: Record<string, string> = {
  yes: 'bg-court text-white',
  maybe: 'bg-amber-300 text-amber-950',
  no: 'bg-red-600 text-white',
  null: 'bg-canvas text-ink-muted ring-1 ring-line',
};
const GLYPH: Record<string, string> = { yes: '✓', maybe: '?', no: '✕', null: '·' };

/** One grid cell: tap to cycle yes → maybe → no → blank. */
export function AvailabilityCell({ matchId, personId, status, editable, note }: { matchId: string; personId: string; status: Status; editable: boolean; note?: string | null }) {
  const [optimistic, set] = useOptimistic(status);
  const [, start] = useTransition();
  return (
    <button
      type="button"
      disabled={!editable}
      title={note ?? undefined}
      onClick={() =>
        start(async () => {
          const next = NEXT[String(optimistic)];
          set(next);
          await setAvailability({ matchId, personId, status: next, note });
        })
      }
      className={cx('relative h-10 w-10 rounded-lg text-base font-bold', STYLE[String(optimistic)], !editable && 'opacity-80')}
    >
      {GLYPH[String(optimistic)]}
      {note && <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-sky-500" />}
    </button>
  );
}

/** Big yes / maybe / no buttons with an optional note, for the match page. */
export function AvailabilityPicker({ matchId, personId, status, note }: { matchId: string; personId: string; status: Status; note: string | null }) {
  const [optimistic, set] = useOptimistic(status);
  const [text, setText] = useState(note ?? '');
  const [pending, start] = useTransition();
  const save = (s: Status, n = text) =>
    start(async () => {
      set(s);
      await setAvailability({ matchId, personId, status: s, note: n || null });
    });
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-3 gap-2">
        {(['yes', 'maybe', 'no'] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => save(optimistic === s ? null : s)}
            className={cx('min-h-12 rounded-xl text-[15px] font-bold capitalize', optimistic === s ? STYLE[s] : 'bg-white ring-1 ring-line')}
          >
            {s === 'yes' ? "I'm in" : s === 'maybe' ? 'Maybe' : "Can't"}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Note (e.g. can only play after 7)"
          className="min-h-10 flex-1 rounded-xl border border-line bg-white px-3 text-sm"
        />
        {text !== (note ?? '') && optimistic && (
          <button type="button" disabled={pending} onClick={() => save(optimistic)} className="rounded-xl px-3 text-sm font-semibold text-court">
            Save
          </button>
        )}
      </div>
    </div>
  );
}
