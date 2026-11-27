'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useGuard } from '@/components/AuthProvider';
import { LevelBadge, StatusBadge } from '@/components/Badges';
import { formatDateTime } from '@/lib/format';

const TYPES = ['All', 'Earthquake', 'Weather', 'News', 'Other'];
const LEVELS = ['All', 'Warning', 'Advisory', 'Info'];

export default function EventsPage() {
  const { ready } = useGuard();
  const [rows, setRows] = useState(null);
  const [type, setType] = useState('All');
  const [level, setLevel] = useState('All');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ready) return;
    supabase
      .from('hazard_events')
      .select('*')
      .order('occurred_at', { ascending: false })
      .limit(300)
      .then(({ data, error }) => {
        if (error) setError(error.message);
        setRows(data || []);
      });
  }, [ready]);

  if (!ready) return <p className="muted">Loading...</p>;

  const shown = (rows || []).filter(
    (r) => (type === 'All' || r.type === type) && (level === 'All' || r.level === level)
  );

  return (
    <>
      <h1 className="page-title">Hazard events</h1>
      <p className="muted">Everything the system has collected: earthquakes, weather alerts, related news and staff advisories.</p>

      <div className="row" style={{ margin: '12px 0' }}>
        <div style={{ minWidth: 180 }}>
          <label htmlFor="type" style={{ marginTop: 0 }}>Type</label>
          <select id="type" value={type} onChange={(e) => setType(e.target.value)}>
            {TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </div>
        <div style={{ minWidth: 180 }}>
          <label htmlFor="level" style={{ marginTop: 0 }}>Level</label>
          <select id="level" value={level} onChange={(e) => setLevel(e.target.value)}>
            {LEVELS.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card table-wrap" style={{ padding: 0 }}>
        {rows === null ? (
          <div className="empty">Loading events...</div>
        ) : shown.length === 0 ? (
          <div className="empty">No events found.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Type</th>
                <th>Level</th>
                <th>Details</th>
                <th>Source</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td>{formatDateTime(r.occurred_at)}</td>
                  <td>{r.type}</td>
                  <td><LevelBadge level={r.level} /></td>
                  <td>
                    {r.url ? (
                      <a href={r.url} target="_blank" rel="noopener noreferrer">
                        {r.title}
                      </a>
                    ) : (
                      <strong>{r.title}</strong>
                    )}
                    {r.description && <div className="muted small">{r.description}</div>}
                  </td>
                  <td>{r.source}</td>
                  <td><StatusBadge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
