export default function NotInvited() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5">
      <h1 className="text-xl font-bold">You&apos;re signed in, but not on the list</h1>
      <p className="mt-2 text-sm text-ink-muted">This app is invite-only. Ask an admin to invite this email address.</p>
      <form action="/auth/signout" method="post" className="mt-6">
        <button className="text-sm font-semibold text-court">Sign out</button>
      </form>
    </main>
  );
}
