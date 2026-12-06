'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cx } from './ui';

const ICONS: Record<string, string> = {
  home: 'M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z',
  teams: 'M16 11a3 3 0 100-6 3 3 0 000 6zM8 11a3 3 0 100-6 3 3 0 000 6zM2 20c0-3 3-5 6-5s6 2 6 5M14 15.5c.6-.3 1.3-.5 2-.5 3 0 6 2 6 5',
  people: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  play: 'M12 3a9 9 0 100 18 9 9 0 000-18zM5.5 6.5c3 2.5 3 8.5 0 11M18.5 6.5c-3 2.5-3 8.5 0 11',
  admin: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
};

export function BottomNav({ isAdmin }: { isAdmin: boolean }) {
  const path = usePathname();
  const items = [
    { href: '/', label: 'Home', icon: 'home', match: (p: string) => p === '/' },
    { href: '/teams', label: 'Teams', icon: 'teams', match: (p: string) => p.startsWith('/teams') || p.startsWith('/matches') },
    { href: '/people', label: 'People', icon: 'people', match: (p: string) => p.startsWith('/people') || p.startsWith('/search') },
    { href: '/play', label: 'Play', icon: 'play', match: (p: string) => p.startsWith('/play') },
    ...(isAdmin ? [{ href: '/admin', label: 'Admin', icon: 'admin', match: (p: string) => p.startsWith('/admin') }] : []),
  ];
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto flex max-w-2xl">
        {items.map((it) => {
          const active = it.match(path);
          return (
            <Link key={it.href} href={it.href} className={cx('flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold', active ? 'text-court' : 'text-ink-muted')}>
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={active ? 2.2 : 1.7} strokeLinecap="round" strokeLinejoin="round">
                <path d={ICONS[it.icon]} />
              </svg>
              {it.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
