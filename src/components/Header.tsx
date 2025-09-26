'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { sb } from '@/lib/supabase';

export default function Header() {
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    sb.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
    const { data: sub } = sb.auth.onAuthStateChange((_e, sess) => {
      setEmail(sess?.user?.email ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <header className="flex items-center justify-between p-4 border-b">
      <nav className="flex items-center gap-4">
        <Link href="/">Home</Link>
        <Link href="/capture">Capture</Link>
        <Link href="/timeline">Timeline</Link>
      </nav>
      <div className="flex items-center gap-3">
        {email ? (
          <>
            <span className="text-sm text-gray-600">{email}</span>
            <button
              className="rounded bg-gray-900 text-white px-3 py-1"
              onClick={() => sb.auth.signOut().then(()=>location.assign('/'))}
            >
              Sign out
            </button>
          </>
        ) : (
          <Link className="rounded bg-gray-900 text-white px-3 py-1" href="/auth/sign-in">
            Sign in
          </Link>
        )}
      </div>
    </header>
  );
}











