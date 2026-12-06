'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { inferWinner, type SetScore } from '@/lib/domain/score';
import { saveLineScore, quickAddOpponent } from './actions';
import { PersonPicker } from '@/components/person-picker';
import { Button, cx } from '@/components/ui';

interface Opp { id: string; full_name: string; gender: string }
type SetRow = { us: string; them: string; tb: string; mtb: boolean };

export function ScoreEntry({
  matchId, lineId, kind, initialSets, initialWinner, initialOutcome, initialThem, opponentRoster, opponentTeamId, onDone,
}: {
  matchId: string;
  lineId: string;
  kind: 'singles' | 'doubles';
  initialSets: SetScore[];
  initialWinner: 'us' | 'them' | null;
  initialOutcome: string | null;
  initialThem: Opp[];
  opponentRoster: Opp[];
  opponentTeamId: string | null;
  onDone?: () => void;
}) {
  const router = useRouter();
  const slots = kind === 'singles' ? 1 : 2;
  const blank = (i: number): SetRow => ({ us: '', them: '', tb: '', mtb: i === 2 });
  const [rows, setRows] = useState<SetRow[]>(() =>
    [0, 1, 2].map((i) => {
      const s = initialSets[i];
      if (!s) return blank(i);
      const tbLoser = s.us_tb != null && s.them_tb != null ? String(Math.min(s.us_tb, s.them_tb)) : '';
      return { us: String(s.us), them: String(s.them), tb: tbLoser, mtb: !!s.mtb };
    }),
  );
  const [them, setThem] = useState<(Opp | null)[]>(() => Array.from({ length: slots }, (_, i) => initialThem[i] ?? null));
  const [override, setOverride] = useState<'us' | 'them' | 'none' | null>(null);
  const [outcome, setOutcome] = useState(initialOutcome ?? 'played');
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [newName, setNewName] = useState('');

  const sets: SetScore[] = rows
    .filter((r) => r.us !== '' && r.them !== '')
    .map((r) => {
      const us = Number(r.us), th = Number(r.them);
      const s: SetScore = { us, them: th, mtb: r.mtb };
      if (!r.mtb && r.tb !== '' && Math.abs(us - th) === 1 && Math.max(us, th) === 7) {
        const lost = Number(r.tb), won = Math.max(7, lost + 2);
        s.us_tb = us > th ? won : lost;
        s.them_tb = us > th ? lost : won;
      }
      return s;
    });
  const inferred = inferWinner(sets);
  const winner = override === null ? (initialWinner && sets.length === 0 ? initialWinner : inferred) : override === 'none' ? null : override;

  const setRow = (i: number, patch: Partial<SetRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const placeThem = (p: Opp) =>
    setThem((cur) => {
      if (cur.some((c) => c?.id === p.id)) return cur;
      const i = cur.findIndex((c) => c === null);
      const next = [...cur];
      next[i === -1 ? cur.length - 1 : i] = p;
      return next;
    });

  const save = () =>
    start(async () => {
      setError(null);
      const res = await saveLineScore({ matchId, lineId, sets, winner, outcome: outcome as 'played', them: them.map((t) => t?.id ?? null) });
      if ('error' in res && res.error) setError(res.error);
      else {
        router.refresh();
        onDone?.();
      }
    });

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1 grid grid-cols-[3rem_1fr_1fr_4.5rem] items-center gap-2 text-xs font-semibold text-ink-muted">
          <span>Set</span><span className="text-center">Us</span><span className="text-center">Them</span><span className="text-center">TB</span>
        </div>
        {rows.map((r, i) => (
          <div key={i} className="mb-2 grid grid-cols-[3rem_1fr_1fr_4.5rem] items-center gap-2">
            <span className="text-sm font-semibold">{i + 1}</span>
            {(['us', 'them'] as const).map((k) => (
              <input
                key={k}
                inputMode="numeric"
                pattern="[0-9]*"
                value={r[k]}
                onChange={(e) => setRow(i, { [k]: e.target.value.replace(/\D/g, '').slice(0, 2) })}
                className="min-h-12 rounded-xl border border-line bg-white text-center text-xl font-bold"
                aria-label={`Set ${i + 1} ${k}`}
              />
            ))}
            {i === 2 ? (
              <label className="flex flex-col items-center text-[10px] font-semibold text-ink-muted">
                <input type="checkbox" checked={r.mtb} onChange={(e) => setRow(i, { mtb: e.target.checked })} className="h-5 w-5 accent-court" />
                10-pt
              </label>
            ) : (
              <input
                inputMode="numeric"
                placeholder="lost"
                value={r.tb}
                onChange={(e) => setRow(i, { tb: e.target.value.replace(/\D/g, '').slice(0, 2) })}
                className="min-h-12 rounded-xl border border-line bg-white text-center text-sm"
                aria-label={`Set ${i + 1} tiebreak loser points`}
              />
            )}
          </div>
        ))}
        <p className="text-[11px] text-ink-muted">TB = tiebreak loser&apos;s points for a 7-6 set. Set 3 defaults to a 10-point match tiebreak.</p>
      </div>

      <div>
        <div className="mb-1 text-xs font-semibold text-ink-muted">Result</div>
        <div className="grid grid-cols-3 gap-2">
          {(['us', 'them', 'none'] as const).map((w) => {
            const active = (w === 'none' ? winner === null : winner === w);
            return (
              <button key={w} type="button" onClick={() => setOverride(w)} className={cx('min-h-11 rounded-xl text-sm font-bold', active ? (w === 'us' ? 'bg-court text-white' : w === 'them' ? 'bg-red-600 text-white' : 'bg-ink text-white') : 'bg-white ring-1 ring-line')}>
                {w === 'us' ? 'We won' : w === 'them' ? 'They won' : 'Not done'}
              </button>
            );
          })}
        </div>
        <select value={outcome} onChange={(e) => setOutcome(e.target.value)} className="mt-2 min-h-10 w-full rounded-xl border border-line bg-white px-3 text-sm">
          <option value="played">Played out</option><option value="retired">Retirement</option><option value="default">Default</option><option value="timed">Timed match</option>
        </select>
      </div>

      <div>
        <div className="mb-1 text-xs font-semibold text-ink-muted">Their player{slots > 1 ? 's' : ''}</div>
        <div className="mb-2 flex gap-2">
          {them.map((t, i) => (
            <button key={i} type="button" onClick={() => setThem((c) => c.map((x, j) => (j === i ? null : x)))} className={cx('min-h-11 flex-1 truncate rounded-xl px-2 text-sm font-semibold', t ? 'bg-red-50 text-red-900 ring-1 ring-red-200' : 'border border-dashed border-line text-ink-muted')}>
              {t ? `${t.full_name} ×` : `Slot ${i + 1}`}
            </button>
          ))}
        </div>
        {opponentRoster.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {opponentRoster.filter((o) => !them.some((t) => t?.id === o.id)).map((o) => (
              <button key={o.id} type="button" onClick={() => placeThem(o)} className="rounded-full bg-white px-3 py-1.5 text-sm ring-1 ring-line active:bg-canvas">
                {o.full_name}
              </button>
            ))}
          </div>
        )}
        <PersonPicker placeholder="Someone else…" onPick={(p) => placeThem(p)} exclude={them.filter(Boolean).map((t) => t!.id)} />
        <div className="mt-2 flex gap-1">
          <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New opponent name" className="min-h-10 flex-1 rounded-xl border border-line bg-white px-3 text-sm" />
          {(['M', 'F'] as const).map((g) => (
            <button key={g} type="button" disabled={!newName.trim()} onClick={() => start(async () => { const p = await quickAddOpponent({ name: newName, gender: g, teamId: opponentTeamId }); placeThem(p); setNewName(''); })} className="min-h-10 rounded-xl px-3 text-sm font-semibold text-court ring-1 ring-line disabled:opacity-40">
              +{g}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}
      <Button type="button" onClick={save} disabled={pending} className="w-full">{pending ? 'Saving…' : 'Save score'}</Button>
    </div>
  );
}
