'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/components/AuthProvider';

export default function Navbar() {
  const { user, profile } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  let links = [
    { href: '/login', label: 'Login' },
    { href: '/register', label: 'Register' },
  ];
  if (user) {
    links = [
      { href: '/dashboard', label: 'Dashboard' },
      { href: '/events', label: 'Events' },
      { href: '/advisories', label: 'Advisories' },
    ];
    if (profile?.role === 'staff') links.push({ href: '/staff/alerts', label: 'Alert Queue' });
  }

  async function logout() {
    await supabase.auth.signOut();
    router.replace('/login');
  }

  return (
    <header className="nav">
      <div className="nav-inner">
        <Link href="/" className="brand" aria-label="Bulan Hazard Watch home">
          <span className="brand-mark" aria-hidden="true">BH</span>
          <span className="brand-copy">
            <span className="brand-title">Bulan Hazard Watch</span>
            <span className="brand-caption">Community safety | Bulan, Sorsogon</span>
          </span>
        </Link>
        <nav className="nav-links" aria-label="Main navigation">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={pathname === l.href ? 'active' : ''}
              aria-current={pathname === l.href ? 'page' : undefined}
            >
              {l.label}
            </Link>
          ))}
          {user && (
            <button className="btn btn-ghost" onClick={logout}>
              Log out{profile && <span className="role-tag">{profile.role}</span>}
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
