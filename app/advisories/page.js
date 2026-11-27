'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useGuard } from '@/components/AuthProvider';
import { LevelBadge } from '@/components/Badges';
import AdvisoryExplainer from '@/components/AdvisoryExplainer';
import { formatDateTime } from '@/lib/format';

export default function AdvisoriesPage() {
  const { ready } = useGuard();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ready) return;
    supabase
      .from('hazard_events')
      .select('*')
      .not('advisory_text', 'is', null)
      .order('updated_at', { ascending: false })
      .limit(100)
      .then(({ data, error }) => {
        if (error) setError(error.message);
        setRows(data || []);
      });
  }, [ready]);

  if (!ready) return <p className="muted">Loading...</p>;

  const active = (rows || []).filter((r) => r.status === 'Advisory Posted');
  const past = (rows || []).filter((r) => r.status !== 'Advisory Posted');

  return (
    <>
      <h1 className="page-title">Advisories</h1>
      <p className="muted">Official messages posted by barangay staff after checking the alerts.</p>

      {error && <div className="alert alert-error">{error}</div>}

      <h2 className="section-title">Active</h2>
      {rows === null ? (
        <div className="muted">Loading...</div>
      ) : active.length === 0 ? (
        <div className="card empty">No active advisories right now.</div>
      ) : (
        active.map((a) => (
          <div key={a.id} className={`advisory level-${a.level.toLowerCase()}-card`}>
            <div className="row">
              <LevelBadge level={a.level} />
              <span className="muted small">Posted {formatDateTime(a.updated_at)}</span>
            </div>
            <h3>{a.title}</h3>
            <p>{a.advisory_text}</p>
            <AdvisoryExplainer advisory={a} />
          </div>
        ))
      )}

      <h2 className="section-title">Past advisories</h2>
      {rows !== null && past.length === 0 ? (
        <div className="card empty">Nothing here yet.</div>
      ) : (
        past.map((a) => (
          <div key={a.id} className="advisory level-info-card">
            <div className="row">
              <LevelBadge level={a.level} />
              <span className="muted small">Resolved {formatDateTime(a.updated_at)}</span>
            </div>
            <h3>{a.title}</h3>
            <p>{a.advisory_text}</p>
          </div>
        ))
      )}
    </>
  );
}
