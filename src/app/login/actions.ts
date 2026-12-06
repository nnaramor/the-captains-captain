'use server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { env } from '@/lib/env';
import { markInviteAccepted } from '@/lib/invites';

export type LoginState = { step: 'email' | 'code'; email?: string; error?: string; info?: string };

export async function sendLink(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const next = String(form.get('next') ?? '/');
  if (!email.includes('@')) return { step: 'email', error: 'Enter your email address' };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      shouldCreateUser: false, // invite-only: unknown emails cannot create accounts
      emailRedirectTo: `${env.siteUrl}/auth/confirm?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    const notInvited = /signups? not allowed|not found|user not found/i.test(error.message);
    return {
      step: 'email',
      email,
      error: notInvited ? "That email isn't on the invite list. Ask an admin to invite you." : error.message,
    };
  }
  return { step: 'code', email, info: `We sent a link and a 6-digit code to ${email}.` };
}

export async function verifyCode(_: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get('email') ?? '');
  const token = String(form.get('code') ?? '').replace(/\s/g, '');
  const next = String(form.get('next') ?? '/');
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' });
  if (error || !data.user) return { step: 'code', email, error: 'That code didn’t work. Check it or send a new one.' };
  await markInviteAccepted(data.user.id);
  redirect(next.startsWith('/') && !next.startsWith('//') ? next : '/');
}
