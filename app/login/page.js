'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    router.replace('/dashboard');
  }

  return (
    <div className="card narrow">
      <h2>Log in</h2>
      <p className="muted">Sign in to see hazard alerts and advisories for Bulan, Sorsogon.</p>
      <form onSubmit={handleSubmit}>
        <label htmlFor="email">Email</label>
        <input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />

        <label htmlFor="password">Password</label>
        <input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />

        {error && <div className="alert alert-error">{error}</div>}

        <div style={{ marginTop: 16 }}>
          <button className="btn" disabled={busy} type="submit">
            {busy ? 'Signing in...' : 'Log in'}
          </button>
        </div>
      </form>
      <p className="muted" style={{ marginTop: 16 }}>
        No account yet? <Link href="/register">Register here</Link>
      </p>
    </div>
  );
}
