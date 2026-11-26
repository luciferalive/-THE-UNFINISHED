'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase, isConfigured } from '@/lib/supabase/client';
import { Button, ErrorBox, Field, Input } from './ui';
import { emailOk, usernameOk } from '@/lib/validation';
import { Background } from './Background';

function Inner({ mode }: { mode: 'login' | 'register' }) {
  const router = useRouter(); const sp = useSearchParams();
  const raw = sp.get('next') ?? '/dashboard'; const next = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/dashboard';
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [info, setInfo] = useState<string | null>(null);
  const reg = mode === 'register';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null); setInfo(null);
    if (!isConfigured()) return setErr('Supabase is not configured (see README).');
    if (!emailOk(email)) return setErr('Enter a valid email address.');
    if (password.length < 8) return setErr('Password must be at least 8 characters.');
    if (reg && !usernameOk(username.toLowerCase())) return setErr('Username: 3-24 characters, lowercase letters, numbers and underscores.');
    setBusy(true);
    try {
      const sb = supabase();
      if (reg) {
        const { data, error } = await sb.auth.signUp({ email, password, options: { data: { username: username.toLowerCase() }, emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL ?? window.location.origin}/login` } });
        if (error) throw error;
        if (data.session) { router.push(next); router.refresh(); } else setInfo('Check your inbox to confirm your email, then log in.');
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push(next); router.refresh();
      }
    } catch (x) { setErr(x instanceof Error ? x.message : 'Authentication failed'); } finally { setBusy(false); }
  };

  return (
    <div className="relative overflow-hidden"><Background />
      <div className="container-x grid min-h-[78vh] items-center gap-16 py-20 lg:grid-cols-2">
        <div><span className="label text-ember">{reg ? 'Join' : 'Welcome back'}</span><h1 className="h-display mt-3 text-5xl md:text-8xl">{reg ? 'START SOMETHING AGAIN.' : 'PICK IT BACK UP.'}</h1></div>
        <form onSubmit={submit} className="space-y-5 border border-line bg-card/80 p-8 backdrop-blur" noValidate>
          {reg && <Field label="Username" hint="Public. Lowercase letters, numbers, underscore."><Input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required /></Field>}
          <Field label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></Field>
          <Field label="Password" hint={reg ? 'At least 8 characters.' : undefined}><Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={reg ? 'new-password' : 'current-password'} required /></Field>
          {err && <ErrorBox message={err} />}{info && <div className="border border-mint/40 bg-mint/10 px-4 py-3 text-sm text-mint" role="status">{info}</div>}
          <Button type="submit" loading={busy} className="w-full">{reg ? 'Create account' : 'Log in'}</Button>
          <p className="text-center text-sm text-mute">{reg ? <>Already have an account? <Link className="text-paper underline underline-offset-4" href="/login">Log in</Link></> : <>New here? <Link className="text-paper underline underline-offset-4" href="/register">Create an account</Link></>}</p>
        </form>
      </div>
    </div>
  );
}
export function AuthForm(p: { mode: 'login' | 'register' }) { return <Suspense><Inner {...p} /></Suspense>; }
