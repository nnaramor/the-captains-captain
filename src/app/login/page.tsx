import { LoginForm } from './login-form';

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  const sp = await searchParams;
  const next = typeof sp.next === 'string' ? sp.next : '/';
  const linkError = sp.error === 'link';
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <div className="mb-8">
        <div className="mb-3 inline-flex h-12 w-12 items-center justify-center rounded-full bg-court text-2xl text-ball">●</div>
        <h1 className="text-2xl font-bold tracking-tight">The Captain&apos;s Captain</h1>
        <p className="mt-1 text-sm text-ink-muted">Invite-only. Sign in with the email you were invited with.</p>
      </div>
      {linkError && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          That sign-in link expired or was already used. Send a new one.
        </p>
      )}
      <LoginForm next={next} />
    </main>
  );
}
