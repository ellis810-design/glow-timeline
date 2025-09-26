'use client';
import { useState } from 'react';
import { sb } from '@/lib/supabase';

export default function Page() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string|null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    const { error } = await sb.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${location.origin}/auth/callback` }
    });
    if (error) setErr(error.message); else setSent(true);
  }

  return (
    <main className="min-h-screen grid place-items-center p-6">
      <div className="w-full max-w-sm space-y-3">
        <h1 className="text-2xl font-semibold">Sign in</h1>
        {sent ? (
          <p>Check your email for a magic link.</p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-3">
            <input
              className="w-full border rounded p-2"
              type="email"
              placeholder="you@example.com"
              required
              value={email}
              onChange={(e)=>setEmail(e.target.value)}
            />
            {err && <p className="text-sm text-red-600">{err}</p>}
            <button className="w-full bg-black text-white rounded py-2">Send magic link</button>
          </form>
        )}
      </div>
    </main>
  );
}



