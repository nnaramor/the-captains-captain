'use client';
import { useActionState } from 'react';
import { sendLink, verifyCode, type LoginState } from './actions';
import { Button, Field, Input } from '@/components/ui';

export function LoginForm({ next }: { next: string }) {
  const [emailState, emailAction, sending] = useActionState<LoginState, FormData>(sendLink, { step: 'email' });
  const [codeState, codeAction, verifying] = useActionState<LoginState, FormData>(verifyCode, { step: 'code' });
  const onCode = emailState.step === 'code';

  if (!onCode) {
    return (
      <form action={emailAction} className="space-y-4">
        <input type="hidden" name="next" value={next} />
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" inputMode="email" required defaultValue={emailState.email} placeholder="you@example.com" />
        </Field>
        {emailState.error && <p className="text-sm text-red-700">{emailState.error}</p>}
        <Button type="submit" className="w-full" disabled={sending}>
          {sending ? 'Sending…' : 'Email me a sign-in link'}
        </Button>
      </form>
    );
  }
  return (
    <form action={codeAction} className="space-y-4">
      <p className="text-sm text-ink-muted">{emailState.info} Tap the link, or enter the code here.</p>
      <input type="hidden" name="email" value={emailState.email} />
      <input type="hidden" name="next" value={next} />
      <Field label="Code">
        <Input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]*" maxLength={8} required className="text-center text-2xl tracking-[0.4em]" />
      </Field>
      {codeState.error && <p className="text-sm text-red-700">{codeState.error}</p>}
      <Button type="submit" className="w-full" disabled={verifying}>
        {verifying ? 'Checking…' : 'Sign in'}
      </Button>
    </form>
  );
}
