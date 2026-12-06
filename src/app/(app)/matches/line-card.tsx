'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ScoreEntry } from './score-entry';
import { formatSets, type SetScore } from '@/lib/domain/score';
import { Badge, cx } from '@/components/ui';

interface P { id: string; full_name: string; gender: string; ntrp?: number | null }

export function LineCard(props: {
  matchId: string;
  lineId: string;
  label: string;
  kind: 'singles' | 'doubles';
  us: P[];
  them: P[];
  sets: SetScore[];
  winner: 'us' | 'them' | null;
  outcome: string | null;
  canScore: boolean;
  opponentRoster: P[];
  opponentTeamId: string | null;
  pairRecord?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const { us, them, sets, winner } = props;
  return (
    <div className={cx('rounded-2xl bg-white ring-1', winner === 'us' ? 'ring-court/40' : winner === 'them' ? 'ring-red-200' : 'ring-line')}>
      <div className="flex items-start gap-3 p-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-canvas text-sm font-bold">{props.label}</div>
        <div className="min-w-0 flex-1 text-sm">
          <div className="font-semibold">
            {us.length ? us.map((p, i) => (
              <span key={p.id}>{i > 0 && ' / '}<Link href={`/people/${p.id}`}>{p.full_name}</Link></span>
            )) : <span className="text-ink-muted">No lineup yet</span>}
            {props.pairRecord && <span className="ml-1 text-xs font-normal text-ink-muted">({props.pairRecord} together)</span>}
          </div>
          <div className="text-ink-muted">
            vs {them.length ? them.map((p, i) => (
              <span key={p.id}>{i > 0 && ' / '}<Link href={`/people/${p.id}`} className="underline decoration-line">{p.full_name}</Link></span>
            )) : '—'}
          </div>
          {sets.length > 0 && <div className="mt-0.5 font-mono font-semibold">{formatSets(sets)}{props.outcome && props.outcome !== 'played' && <span className="ml-1 font-sans text-xs text-ink-muted">({props.outcome})</span>}</div>}
        </div>
        <div className="flex flex-col items-end gap-1">
          {winner ? <Badge tone={winner === 'us' ? 'green' : 'red'}>{winner === 'us' ? 'W' : 'L'}</Badge> : <Badge>—</Badge>}
          {props.canScore && (
            <button type="button" onClick={() => setOpen((o) => !o)} className="min-h-9 rounded-lg px-2 text-sm font-semibold text-court">
              {open ? 'Close' : sets.length || winner ? 'Edit' : 'Score'}
            </button>
          )}
        </div>
      </div>
      {open && (
        <div className="border-t border-line p-3">
          <ScoreEntry
            matchId={props.matchId}
            lineId={props.lineId}
            kind={props.kind}
            initialSets={sets}
            initialWinner={winner}
            initialOutcome={props.outcome}
            initialThem={them}
            opponentRoster={props.opponentRoster}
            opponentTeamId={props.opponentTeamId}
            onDone={() => setOpen(false)}
          />
        </div>
      )}
    </div>
  );
}
