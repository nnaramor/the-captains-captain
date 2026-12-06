'use client';
import { useId, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  DndContext, DragOverlay, MouseSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { lineLabel, validateLineup, type Gender, type Issue, type TeamRules } from '@/lib/domain/rules';
import { fmtRating } from '@/lib/domain/ratings';
import { saveLineup } from '../../actions';
import { Badge, Button, cx } from '@/components/ui';

export interface BuilderPlayer {
  id: string;
  name: string;
  gender: Gender;
  ntrp: number | null;
  ntrpOfficial: boolean;
  onRoster: boolean;
  availability: 'yes' | 'no' | 'maybe' | null;
  availabilityNote: string | null;
  side: string | null;
}
interface Line { id: string; kind: 'singles' | 'doubles'; lineNumber: number; playerIds: (string | null)[] }
type Loc = { lineId: string; slot: number } | 'pool';

const AV_DOT: Record<string, string> = { yes: 'bg-court', maybe: 'bg-amber-400', no: 'bg-red-600', null: 'bg-line' };
const AV_ORDER: Record<string, number> = { yes: 0, maybe: 1, null: 2, no: 3 };
const pk = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function LineupBuilder({ matchId, rules, lines: initial, players, pairs, pairNotes }: {
  matchId: string;
  rules: TeamRules;
  lines: Line[];
  players: BuilderPlayer[];
  pairs: Record<string, { wins: number; losses: number; played: number }>;
  pairNotes: Record<string, number>;
}) {
  const router = useRouter();
  const dndId = useId();
  const [lines, setLines] = useState(initial);
  const [selected, setSelected] = useState<{ id: string; from: Loc } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [saved, setSaved] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const byId = useMemo(() => Object.fromEntries(players.map((p) => [p.id, p])), [players]);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
  );

  const assigned = new Set(lines.flatMap((l) => l.playerIds).filter(Boolean) as string[]);
  const pool = players.filter((p) => !assigned.has(p.id) && p.onRoster).sort(
    (a, b) => AV_ORDER[String(a.availability)] - AV_ORDER[String(b.availability)] || (b.ntrp ?? 0) - (a.ntrp ?? 0) || a.name.localeCompare(b.name),
  );

  const validation = useMemo(
    () => validateLineup(rules, lines.map((l) => ({ key: l.id, kind: l.kind, lineNumber: l.lineNumber, playerIds: l.playerIds })), byId),
    [rules, lines, byId],
  );
  const resultFor = (id: string) => validation.lines.find((r) => r.key === id)!;

  function move(personId: string, from: Loc, to: Loc) {
    setLines((cur) => {
      const next = cur.map((l) => ({ ...l, playerIds: [...l.playerIds] }));
      const get = (loc: Loc) => (loc === 'pool' ? null : next.find((l) => l.id === loc.lineId)!.playerIds[loc.slot]);
      const put = (loc: Loc, v: string | null) => { if (loc !== 'pool') next.find((l) => l.id === loc.lineId)!.playerIds[loc.slot] = v; };
      const occupant = get(to);
      put(from, null);
      put(to, personId);
      if (occupant && occupant !== personId) put(from, occupant); // swap (to pool if from was pool)
      return next;
    });
    setSaved(false);
    setSelected(null);
  }

  function tapPlayer(id: string, at: Loc) {
    if (selected && selected.id !== id && at !== 'pool') return move(selected.id, selected.from, at);
    setSelected((s) => (s?.id === id ? null : { id, from: at }));
  }
  function tapSlot(at: { lineId: string; slot: number }) {
    if (selected) move(selected.id, selected.from, at);
  }

  function parseLoc(s: string): Loc {
    if (s === 'pool') return 'pool';
    const [, lineId, slot] = s.split(':');
    return { lineId, slot: Number(slot) };
  }
  const onDragStart = (e: DragStartEvent) => { setDragging(String(e.active.id).split('@')[0]); setSelected(null); };
  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    if (!e.over) return;
    const [id, from] = String(e.active.id).split('@');
    move(id, parseLoc(from), parseLoc(String(e.over.id)));
  };

  const save = () => start(async () => {
    setError(null);
    try {
      await saveLineup(matchId, lines.map((l) => ({ lineId: l.id, playerIds: l.playerIds })));
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  });

  return (
    <DndContext id={dndId} sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
      <p className="-mt-2 mb-3 text-xs text-ink-muted">Drag players onto lines, or tap a player then tap a slot. Tap a placed player then another slot to swap.</p>

      <div className="space-y-2">
        {lines.map((l) => {
          const r = resultFor(l.id);
          const ids = l.playerIds.filter(Boolean) as string[];
          const pair = l.kind === 'doubles' && ids.length === 2 ? pairs[pk(ids[0], ids[1])] : undefined;
          const notes = l.kind === 'doubles' && ids.length === 2 ? pairNotes[pk(ids[0], ids[1])] : undefined;
          const errors = r.issues.filter((i) => i.severity === 'error');
          const warns = r.issues.filter((i) => i.severity === 'warning' && !['no_response', 'incomplete'].includes(i.code));
          return (
            <div key={l.id} className={cx('rounded-2xl bg-white p-3 ring-1', errors.length ? 'ring-2 ring-red-400' : 'ring-line')}>
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="font-bold">{lineLabel(l)}</span>
                <span className="flex items-center gap-1.5">
                  {pair && pair.played > 0 && <Badge tone="blue">{pair.wins}-{pair.losses} together</Badge>}
                  {pair && pair.played === 0 && <Badge>never played</Badge>}
                  {!pair && ids.length === 2 && <Badge>first time</Badge>}
                  {!!notes && <Badge tone="blue">{notes} note{notes > 1 ? 's' : ''}</Badge>}
                  {r.combined !== null && (
                    <Badge tone={rules.combined_limit !== null && r.combined > rules.combined_limit ? 'red' : 'neutral'}>
                      Σ {r.combined.toFixed(1)}{rules.combined_limit !== null && ` / ${rules.combined_limit.toFixed(1)}`}
                    </Badge>
                  )}
                </span>
              </div>
              <div className={cx('grid gap-2', l.kind === 'doubles' ? 'grid-cols-2' : 'grid-cols-1')}>
                {l.playerIds.map((pid, slot) => (
                  <Slot key={slot} id={`slot:${l.id}:${slot}`} onTap={() => tapSlot({ lineId: l.id, slot })} highlight={!!selected}>
                    {pid && byId[pid] ? (
                      <Chip
                        player={byId[pid]}
                        dragId={`${pid}@slot:${l.id}:${slot}`}
                        selected={selected?.id === pid}
                        onTap={() => tapPlayer(pid, { lineId: l.id, slot })}
                        onRemove={() => move(pid, { lineId: l.id, slot }, 'pool')}
                        issues={r.issues.filter((i) => i.personId === pid)}
                      />
                    ) : (
                      <span className="pointer-events-none text-sm text-ink-muted">{selected ? 'Tap to place' : 'Empty'}</span>
                    )}
                  </Slot>
                ))}
              </div>
              {(errors.length > 0 || warns.length > 0) && (
                <ul className="mt-2 space-y-0.5 text-xs">
                  {errors.map((i, k) => <li key={`e${k}`} className="font-semibold text-red-700">✕ {i.message}</li>)}
                  {warns.map((i, k) => <li key={`w${k}`} className="text-amber-800">! {i.message}</li>)}
                </ul>
              )}
              {ids.length === 2 && (
                <Link href={`/people/${ids[0]}`} className="mt-1 block text-[11px] text-court">Pairing notes on {byId[ids[0]]?.name.split(' ')[0]}&apos;s page ›</Link>
              )}
            </div>
          );
        })}
      </div>

      <PoolDrop highlight={!!selected && selected.from !== 'pool'} onTap={() => selected && selected.from !== 'pool' && move(selected.id, selected.from, 'pool')}>
        <div className="mb-2 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-ink-muted">
          <span>Available players ({pool.length})</span>
          <span className="flex gap-2 font-normal normal-case"><Dot c="yes" />in <Dot c="maybe" />maybe <Dot c="null" />? <Dot c="no" />out</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {pool.map((p) => (
            <Chip key={p.id} player={p} dragId={`${p.id}@pool`} selected={selected?.id === p.id} onTap={() => tapPlayer(p.id, 'pool')} />
          ))}
          {pool.length === 0 && <span className="text-sm text-ink-muted">Everyone is placed.</span>}
        </div>
      </PoolDrop>

      <div className="sticky bottom-16 z-30 mt-4 -mx-4 border-t border-line bg-white/95 px-4 py-3 backdrop-blur">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span>
            {validation.errorCount > 0 ? <b className="text-red-700">{validation.errorCount} rule violation{validation.errorCount > 1 ? 's' : ''}</b> : <b className="text-court">Lineup is legal</b>}
            <span className="text-ink-muted"> · {validation.warningCount} warning{validation.warningCount === 1 ? '' : 's'}</span>
          </span>
          {!saved && <span className="text-xs font-semibold text-amber-700">Unsaved</span>}
        </div>
        {error && <p className="mb-2 text-sm text-red-700">{error}</p>}
        <Button onClick={save} disabled={pending || saved} className="w-full">{pending ? 'Saving…' : saved ? 'Saved' : validation.errorCount ? 'Save anyway' : 'Save lineup'}</Button>
      </div>

      <DragOverlay>{dragging && byId[dragging] ? <ChipBody player={byId[dragging]} selected /> : null}</DragOverlay>
    </DndContext>
  );
}

function Dot({ c }: { c: string }) {
  return <span className={cx('inline-block h-2 w-2 rounded-full', AV_DOT[c])} />;
}

function Slot({ id, children, onTap, highlight }: { id: string; children: React.ReactNode; onTap: () => void; highlight: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <div
      ref={setNodeRef}
      onClick={(e) => { if (e.target === e.currentTarget) onTap(); }}
      className={cx('flex min-h-14 items-center justify-center rounded-xl border-2 border-dashed p-1', isOver ? 'border-court bg-court-soft' : highlight ? 'border-court/40' : 'border-line')}
    >
      {children}
    </div>
  );
}

function PoolDrop({ children, highlight, onTap }: { children: React.ReactNode; highlight: boolean; onTap: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'pool' });
  return (
    <div ref={setNodeRef} onClick={(e) => { if (e.target === e.currentTarget) onTap(); }} className={cx('mt-4 rounded-2xl p-3 ring-1', isOver || highlight ? 'bg-court-soft ring-court/40' : 'bg-white ring-line')}>
      {children}
    </div>
  );
}

function Chip({ player, dragId, selected, onTap, onRemove, issues = [] }: {
  player: BuilderPlayer; dragId: string; selected: boolean; onTap: () => void; onRemove?: () => void; issues?: Issue[];
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: dragId });
  return (
    <div ref={setNodeRef} {...attributes} {...listeners} className={cx('w-full touch-manipulation', isDragging && 'opacity-30')} style={{ maxWidth: onRemove ? undefined : 'fit-content' }}>
      <ChipBody player={player} selected={selected} onTap={onTap} onRemove={onRemove} compact={!!onRemove} bad={issues.some((i) => i.severity === 'error')} />
    </div>
  );
}

function shortName(n: string) {
  const parts = n.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : n;
}

function ChipBody({ player: p, selected, onTap, onRemove, bad, compact }: { player: BuilderPlayer; selected: boolean; onTap?: () => void; onRemove?: () => void; bad?: boolean; compact?: boolean }) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onTap}
      title={p.availabilityNote ?? undefined}
      className={cx(
        'flex min-h-11 select-none items-center gap-1.5 rounded-xl px-2.5 text-sm shadow-sm ring-1',
        selected ? 'bg-court text-white ring-court' : bad ? 'bg-red-50 ring-red-300' : 'bg-white ring-line',
        p.availability === 'no' && !selected && 'opacity-60',
      )}
    >
      <span className={cx('h-2.5 w-2.5 shrink-0 rounded-full', AV_DOT[String(p.availability)])} />
      <span className="min-w-0 flex-1 truncate font-semibold">{compact ? shortName(p.name) : p.name}</span>
      <span className={cx('text-xs', selected ? 'text-white/80' : 'text-ink-muted')}>{p.gender !== 'X' && p.gender}</span>
      <span className="font-mono text-xs font-bold">{fmtRating(p.ntrp)}{p.ntrp !== null && !p.ntrpOfficial && '*'}</span>
      {onRemove && (
        <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onRemove(); }} className={cx('-mr-1 px-1 text-base', selected ? 'text-white' : 'text-ink-muted')} aria-label={`Remove ${p.name}`}>
          ×
        </button>
      )}
    </div>
  );
}
