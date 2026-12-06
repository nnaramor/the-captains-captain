import Link from 'next/link';
import type { ComponentProps, ReactNode } from 'react';

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ');
}

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
const btn: Record<BtnVariant, string> = {
  primary: 'bg-court text-white hover:bg-court-dark disabled:opacity-50',
  secondary: 'bg-white text-ink ring-1 ring-line hover:bg-canvas disabled:opacity-50',
  ghost: 'text-court hover:bg-court-soft disabled:opacity-50',
  danger: 'bg-white text-red-700 ring-1 ring-red-200 hover:bg-red-50',
};
const btnBase = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition-colors';

export function Button({ variant = 'primary', className, ...p }: ComponentProps<'button'> & { variant?: BtnVariant }) {
  return <button className={cx(btnBase, btn[variant], className)} {...p} />;
}

export function LinkButton({ variant = 'primary', className, ...p }: ComponentProps<typeof Link> & { variant?: BtnVariant }) {
  return <Link className={cx(btnBase, btn[variant], className)} {...p} />;
}

const inputCls = 'block w-full min-h-11 rounded-xl border border-line bg-white px-3 text-ink placeholder:text-ink-muted/60 focus:border-court focus:outline-none focus:ring-2 focus:ring-court/20';

export function Input({ className, ...p }: ComponentProps<'input'>) {
  return <input className={cx(inputCls, className)} {...p} />;
}
export function Select({ className, ...p }: ComponentProps<'select'>) {
  return <select className={cx(inputCls, 'pr-8', className)} {...p} />;
}
export function Textarea({ className, ...p }: ComponentProps<'textarea'>) {
  return <textarea className={cx(inputCls, 'py-2', className)} {...p} />;
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1 block text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}

export function Card({ className, children, ...p }: ComponentProps<'div'>) {
  return (
    <div className={cx('rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-line', className)} {...p}>
      {children}
    </div>
  );
}

export function Section({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('mt-6', className)}>
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-xs font-bold uppercase tracking-wider text-ink-muted">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, back, action }: { title: string; subtitle?: ReactNode; back?: string; action?: ReactNode }) {
  return (
    <header className="mb-4">
      {back && (
        <Link href={back} className="-ml-1 mb-1 inline-flex min-h-9 items-center text-sm font-medium text-court">
          ‹ Back
        </Link>
      )}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold leading-tight tracking-tight">{title}</h1>
          {subtitle && <div className="mt-0.5 text-sm text-ink-muted">{subtitle}</div>}
        </div>
        {action}
      </div>
    </header>
  );
}

const badgeTone = {
  neutral: 'bg-canvas text-ink-muted ring-line',
  green: 'bg-court-soft text-court ring-court/20',
  red: 'bg-red-50 text-red-700 ring-red-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  blue: 'bg-sky-50 text-sky-800 ring-sky-200',
};
export function Badge({ tone = 'neutral', children, className }: { tone?: keyof typeof badgeTone; children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ring-1', badgeTone[tone], className)}>{children}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-ink-muted">{children}</p>;
}

export function ListLink({ href, children, right }: { href: string; children: ReactNode; right?: ReactNode }) {
  return (
    <Link href={href} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 active:bg-canvas">
      <div className="min-w-0 flex-1">{children}</div>
      {right}
      <span className="text-ink-muted/50">›</span>
    </Link>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <div className="divide-y divide-line overflow-hidden rounded-2xl bg-surface shadow-sm ring-1 ring-line">{children}</div>;
}

export function Details({ summary, children, open }: { summary: ReactNode; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group rounded-2xl bg-surface shadow-sm ring-1 ring-line">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between px-4 font-semibold">
        {summary}
        <span className="text-ink-muted transition-transform group-open:rotate-90">›</span>
      </summary>
      <div className="border-t border-line p-4">{children}</div>
    </details>
  );
}
