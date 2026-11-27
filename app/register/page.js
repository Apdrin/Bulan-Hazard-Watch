'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';

export default function RegisterPage() {
  const router = useRouter();
  const [form, setForm] = useState({ full_name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');

    const { data, error } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: { data: { full_name: form.full_name } },
    });

    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    if (data.session) {
      router.replace('/dashboard');
    } else {
      // Happens when "Confirm email" is turned on in Supabase.
      setInfo('Account created. Please check your email to confirm it, then log in.');
    }
  }

  return (
    <div className="card narrow">
      <h2>Create resident account</h2>
      <form onSubmit={handleSubmit}>
        <label htmlFor="full_name">Full name</label>
        <input id="full_name" required value={form.full_name} onChange={set('full_name')} />

        <label htmlFor="email">Email</label>
        <input id="email" type="email" required value={form.email} onChange={set('email')} />

        <label htmlFor="password">Password (min. 6 characters)</label>
        <input id="password" type="password" minLength={6} required value={form.password} onChange={set('password')} />

        {error && <div className="alert alert-error">{error}</div>}
        {info && <div className="alert alert-ok">{info}</div>}

        <div style={{ marginTop: 16 }}>
          <button className="btn" disabled={busy} type="submit">
            {busy ? 'Creating account...' : 'Register'}
          </button>
        </div>
      </form>
      <p className="muted" style={{ marginTop: 16 }}>
        Already registered? <Link href="/login">Log in</Link>
      </p>
    </div>
  );
}
