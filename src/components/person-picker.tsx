'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { searchPeopleAction, type PersonHit } from '@/app/(app)/search-action';
import { cx } from './ui';

/**
 * Search-as-you-type person picker. Writes the chosen id into a hidden input named `name`,
 * or calls onPick. `exclude` hides people already chosen.
 */
export function PersonPicker({
  name = 'person_id',
  placeholder = 'Search people…',
  exclude = [],
  onPick,
  autoFocus,
}: {
  name?: string;
  placeholder?: string;
  exclude?: string[];
  onPick?: (p: PersonHit) => void;
  autoFocus?: boolean;
}) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<PersonHit[]>([]);
  const [picked, setPicked] = useState<PersonHit | null>(null);
  const [pending, start] = useTransition();
  const seq = useRef(0);

  useEffect(() => {
    if (!q.trim() || picked) return;
    const n = ++seq.current;
    const t = setTimeout(() => {
      start(async () => {
        const res = await searchPeopleAction(q);
        if (n === seq.current) setHits(res);
      });
    }, 180);
    return () => clearTimeout(t);
  }, [q, picked]);

  const visible = q.trim() && !picked ? hits.filter((h) => !exclude.includes(h.id)) : [];

  return (
    <div className="relative">
      {!onPick && <input type="hidden" name={name} value={picked?.id ?? ''} />}
      <input
        value={picked ? picked.full_name : q}
        onChange={(e) => {
          setPicked(null);
          setQ(e.target.value);
        }}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete="off"
        className={cx('block min-h-11 w-full rounded-xl border bg-white px-3', picked ? 'border-court font-semibold' : 'border-line')}
      />
      {pending && <span className="absolute right-3 top-3 text-xs text-ink-muted">…</span>}
      {visible.length > 0 && (
        <ul className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-xl bg-white shadow-lg ring-1 ring-line">
          {visible.map((h) => (
            <li key={h.id}>
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-between px-3 text-left active:bg-canvas"
                onClick={() => {
                  if (onPick) {
                    onPick(h);
                    setQ('');
                    setHits([]);
                  } else setPicked(h);
                }}
              >
                <span>
                  {h.full_name}
                  {h.matched_alias && <span className="text-xs text-ink-muted"> aka {h.matched_alias}</span>}
                </span>
                <span className="text-xs text-ink-muted">{h.gender !== 'X' ? h.gender : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
