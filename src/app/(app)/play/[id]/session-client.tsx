'use client';
import { useState, useTransition } from 'react';
import { PersonPicker } from '@/components/person-picker';
import { Badge, Button, Card, cx, Section } from '@/components/ui';
import { fmtRating } from '@/lib/domain/ratings';
import {
  addSessionPlayer, planSession, playerLeaves, playerReturns, quickAddGuest, reshuffle, saveGameScore,
  setPlayerRating, setSessionShape, startRound,
} from '../actions';

interface SP { id: string; name: string; gender: string; rating: number | null; slot: number | null; arrived: number; left: number | null }

function useAction() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<unknown>) =>
    start(async () => {
      setError(null);
      try {
        await fn();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Something went wrong');
      }
    });
  return { pending, error, run };
}

export function SessionRoster({ sessionId, kind, players, currentRound, closed }: { sessionId: string; kind: 'quads' | 'practice'; players: SP[]; currentRound: number; closed: boolean }) {
  const { pending, error, run } = useAction();
  const [guest, setGuest] = useState('');
  const [guestRating, setGuestRating] = useState('');
  const here = players.filter((p) => p.left === null);
  const gone = players.filter((p) => p.left !== null);
  const full = kind === 'quads' && players.length >= 4;
  return (
    <Section title={`Players (${here.length}${kind === 'quads' ? '/4' : ''})`} className="mt-0">
      <Card className="space-y-3">
        <ul className="divide-y divide-line">
          {here.map((p) => (
            <li key={p.id} className="flex min-h-11 items-center gap-2 py-1.5">
              {kind === 'quads' && <span className="flex h-7 w-7 items-center justify-center rounded-full bg-court-soft text-xs font-bold text-court">{'ABCD'[(p.slot ?? 1) - 1]}</span>}
              <span className="flex-1 font-medium">
                {p.name}
                {p.arrived > 1 && <span className="ml-1 text-xs text-ink-muted">from R{p.arrived}</span>}
              </span>
              <RatingEdit value={p.rating} onSave={(v) => run(() => setPlayerRating(sessionId, p.id, v))} disabled={closed} />
              {!closed && (
                <button type="button" disabled={pending} onClick={() => run(() => playerLeaves(sessionId, p.id))} className="min-h-9 rounded-lg px-2 text-xs font-semibold text-red-700">
                  {currentRound > 0 ? 'Leaving' : 'Remove'}
                </button>
              )}
            </li>
          ))}
          {gone.map((p) => (
            <li key={p.id} className="flex min-h-11 items-center gap-2 py-1.5 text-ink-muted">
              <span className="flex-1 line-through">{p.name}</span>
              <span className="text-xs">left after R{p.left}</span>
              {!closed && <button type="button" onClick={() => run(() => playerReturns(sessionId, p.id))} className="min-h-9 px-2 text-xs font-semibold text-court">Back</button>}
            </li>
          ))}
        </ul>
        {!closed && !full && (
          <>
            <PersonPicker placeholder={currentRound > 0 ? 'Late arrival — search…' : 'Add player — search…'} exclude={players.map((p) => p.id)} onPick={(h) => run(() => addSessionPlayer(sessionId, h.id))} />
            <div className="flex gap-1">
              <input value={guest} onChange={(e) => setGuest(e.target.value)} placeholder="New guest name" className="min-h-10 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-sm" />
              <input value={guestRating} onChange={(e) => setGuestRating(e.target.value)} placeholder="rating" inputMode="decimal" className="min-h-10 w-16 rounded-xl border border-line bg-white px-2 text-center text-sm" />
              {(['M', 'F'] as const).map((g) => (
                <button key={g} type="button" disabled={!guest.trim() || pending} onClick={() => run(async () => { await quickAddGuest(sessionId, guest, g, guestRating ? Number(guestRating) : null); setGuest(''); setGuestRating(''); })} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-court ring-1 ring-line disabled:opacity-40">
                  +{g}
                </button>
              ))}
            </div>
          </>
        )}
        {currentRound > 0 && kind === 'practice' && !closed && <p className="text-xs text-ink-muted">Arrivals join from round {currentRound + 1}. Leavers finish round {currentRound}. Rounds after {currentRound} re-plan automatically.</p>}
        {error && <p className="text-sm text-red-700">{error}</p>}
      </Card>
    </Section>
  );
}

function RatingEdit({ value, onSave, disabled }: { value: number | null; onSave: (v: number | null) => void; disabled: boolean }) {
  const [editing, setEditing] = useState(false);
  const [v, setV] = useState(value === null ? '' : String(value));
  if (!editing)
    return (
      <button type="button" disabled={disabled} onClick={() => setEditing(true)} className="min-h-9 rounded-lg px-2 font-mono text-sm font-semibold" title="Rating used for balancing">
        {fmtRating(value)}
      </button>
    );
  return (
    <input
      autoFocus
      value={v}
      inputMode="decimal"
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        setEditing(false);
        const n = v.trim() === '' ? null : Number(v);
        if (n !== value && (n === null || Number.isFinite(n))) onSave(n);
      }}
      className="h-9 w-16 rounded-lg border border-court text-center font-mono text-sm"
    />
  );
}

export function SessionControls({ sessionId, kind, hasRounds, playerCount, courts, roundsPlanned, allowSingles }: {
  sessionId: string; kind: 'quads' | 'practice'; hasRounds: boolean; playerCount: number; courts: number; roundsPlanned: number; allowSingles: boolean;
}) {
  const { pending, error, run } = useAction();
  if (kind === 'quads') {
    if (hasRounds) return null;
    return (
      <div className="mt-4">
        <Button className="w-full" disabled={playerCount !== 4 || pending} onClick={() => run(() => planSession(sessionId))}>
          {playerCount === 4 ? 'Start quads' : `Need ${4 - playerCount} more`}
        </Button>
        {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      </div>
    );
  }
  const minPlayers = allowSingles ? 2 : 4;
  return (
    <Card className="mt-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Stepper label="Courts" value={courts} min={1} max={20} onChange={(n) => run(() => setSessionShape(sessionId, { courts: n }))} />
        <Stepper label="Rounds" value={roundsPlanned} min={1} max={30} onChange={(n) => run(() => setSessionShape(sessionId, { rounds_planned: n }))} />
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={allowSingles} onChange={(e) => run(() => setSessionShape(sessionId, { allow_singles: e.target.checked }))} className="h-5 w-5 accent-court" />
        Singles on a spare court
      </label>
      <div className="flex gap-2">
        <Button className="flex-1" disabled={playerCount < minPlayers || pending} onClick={() => run(() => planSession(sessionId))}>
          {hasRounds ? 'Re-plan upcoming rounds' : `Generate rounds (${playerCount} players)`}
        </Button>
        {hasRounds && <Button variant="secondary" disabled={pending} onClick={() => run(() => reshuffle(sessionId))} title="New random seed">Shuffle</Button>}
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
    </Card>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm font-medium">{label}</span>
      <button type="button" onClick={() => value > min && onChange(value - 1)} className="h-9 w-9 rounded-lg bg-canvas text-lg font-bold">−</button>
      <span className="w-6 text-center font-bold">{value}</span>
      <button type="button" onClick={() => value < max && onChange(value + 1)} className="h-9 w-9 rounded-lg bg-canvas text-lg font-bold">+</button>
    </div>
  );
}

interface G { id: string; court: number; a: { id: string; name: string }[]; b: { id: string; name: string }[]; score_a: number | null; score_b: number | null }

export function RoundCard({ sessionId, round, games, byes, isCurrent, isNext, locked, closed, unit }: {
  sessionId: string; round: number; games: G[]; byes: string[]; isCurrent: boolean; isNext: boolean; locked: boolean; closed: boolean; unit: string;
}) {
  const { pending, run } = useAction();
  const done = games.every((g) => g.score_a !== null && g.score_b !== null);
  return (
    <div className={cx('rounded-2xl bg-white p-3 ring-1', isCurrent ? 'ring-2 ring-court' : 'ring-line', locked && done && 'opacity-90')}>
      <div className="mb-2 flex items-center justify-between">
        <span className="font-bold">Round {round}</span>
        <span className="flex items-center gap-2">
          {isCurrent && <Badge tone="green">on court</Badge>}
          {!locked && <Badge>planned</Badge>}
          {isNext && !closed && (
            <button type="button" disabled={pending} onClick={() => run(() => startRound(sessionId, round))} className="min-h-8 rounded-lg bg-court px-3 text-xs font-bold text-white">
              Start round
            </button>
          )}
        </span>
      </div>
      <div className="space-y-2">
        {games.map((g) => <GameRow key={g.id} sessionId={sessionId} game={g} disabled={closed} unit={unit} />)}
      </div>
      {byes.length > 0 && <p className="mt-2 text-xs text-ink-muted">Sitting out: {byes.join(', ')}</p>}
    </div>
  );
}

function GameRow({ sessionId, game, disabled, unit }: { sessionId: string; game: G; disabled: boolean; unit: string }) {
  const [a, setA] = useState(game.score_a === null ? '' : String(game.score_a));
  const [b, setB] = useState(game.score_b === null ? '' : String(game.score_b));
  const { pending, run } = useAction();
  const dirty = a !== (game.score_a === null ? '' : String(game.score_a)) || b !== (game.score_b === null ? '' : String(game.score_b));
  const names = (side: { name: string }[]) => side.map((p) => p.name.split(' ')[0]).join(' & ');
  const winA = game.score_a !== null && game.score_b !== null && game.score_a > game.score_b;
  const winB = game.score_a !== null && game.score_b !== null && game.score_b > game.score_a;
  return (
    <div className="grid grid-cols-[2rem_1fr_3rem] items-center gap-2 rounded-xl bg-canvas p-2">
      <span className="text-center text-xs font-bold text-ink-muted">C{game.court}</span>
      <div className="min-w-0 text-sm">
        <div className={cx('truncate', winA && 'font-bold text-court')}>{names(game.a)}</div>
        <div className={cx('truncate', winB && 'font-bold text-court')}>{names(game.b)}</div>
      </div>
      <div className="flex flex-col gap-1">
        {[[a, setA], [b, setB]].map(([v, set], i) => (
          <input
            key={i}
            value={v as string}
            disabled={disabled}
            inputMode="numeric"
            aria-label={`${i ? 'Team B' : 'Team A'} ${unit}`}
            onChange={(e) => (set as (s: string) => void)(e.target.value.replace(/\D/g, '').slice(0, 2))}
            className="h-9 w-12 rounded-lg border border-line bg-white text-center font-bold"
          />
        ))}
      </div>
      {dirty && (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => saveGameScore(sessionId, game.id, a === '' ? null : Number(a), b === '' ? null : Number(b)))}
          className="col-span-3 min-h-9 rounded-lg bg-court text-sm font-bold text-white"
        >
          {pending ? 'Saving…' : 'Save score'}
        </button>
      )}
    </div>
  );
}
