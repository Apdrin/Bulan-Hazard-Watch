'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useGuard } from '@/components/AuthProvider';
import { LevelBadge, StatusBadge } from '@/components/Badges';
import { formatDateTime } from '@/lib/format';

const TABS = [
  { key: 'New', label: 'Needs action', match: (s) => s === 'New' },
  { key: 'Progress', label: 'In progress', match: (s) => s === 'Acknowledged' || s === 'Advisory Posted' },
  { key: 'Resolved', label: 'Resolved', match: (s) => s === 'Resolved' },
  { key: 'All', label: 'All', match: () => true },
];

function AlertCard({ ev, onUpdate }) {
  const [note, setNote] = useState(ev.staff_note || '');
  const [editingAdvisory, setEditingAdvisory] = useState(false);
  const [text, setText] = useState(
    ev.advisory_text || `${ev.title}. Please stay alert and follow instructions from barangay officials.`
  );
  const [busy, setBusy] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [draftError, setDraftError] = useState('');
  const [aiDrafted, setAiDrafted] = useState(false);

  async function run(fields) {
    setBusy(true);
    const ok = await onUpdate(ev.id, fields);
    setBusy(false);
    if (ok) setEditingAdvisory(false);
  }

  async function draftWithAi() {
    setDrafting(true);
    setDraftError('');
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('You are not signed in.');

      const response = await fetch('/api/ai/advisory-draft', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ eventId: ev.id }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Draft generation failed (${response.status}).`);
      if (!result.draft) throw new Error('The AI service returned an empty draft.');

      setText(result.draft);
      setAiDrafted(true);
      setEditingAdvisory(true);
    } catch (error) {
      setDraftError(error.message || 'Unable to generate a draft.');
    } finally {
      setDrafting(false);
    }
  }

  const open = ev.status !== 'Resolved';

  return (
    <div className="card">
      <div className="row spread">
        <div className="row">
          <LevelBadge level={ev.level} />
          <StatusBadge status={ev.status} />
          <span className="muted small">{ev.type} | {ev.source} | {formatDateTime(ev.occurred_at)}</span>
        </div>
        {ev.url && (
          <a className="small" href={ev.url} target="_blank" rel="noopener noreferrer">
            View source
          </a>
        )}
      </div>

      <h3 style={{ margin: '10px 0 4px' }}>{ev.title}</h3>
      {ev.description && <div className="muted">{ev.description}</div>}
      {ev.advisory_text && (
        <p>
          <strong>Advisory:</strong> {ev.advisory_text}
        </p>
      )}
      {!open && ev.staff_note && (
        <p className="muted">
          <strong>Note:</strong> {ev.staff_note}
        </p>
      )}

      {open && (
        <>
          <label htmlFor={`note-${ev.id}`}>Staff note (optional)</label>
          <input id={`note-${ev.id}`} value={note} onChange={(e) => setNote(e.target.value)} />

          {editingAdvisory && (
            <>
              <label htmlFor={`adv-${ev.id}`}>Advisory message for residents</label>
              <textarea id={`adv-${ev.id}`} value={text} onChange={(e) => setText(e.target.value)} />
              {aiDrafted && (
                <p className="muted small">AI-generated draft: verify the details and edit as needed. It has not been posted.</p>
              )}
              {draftError && <div className="alert alert-error">{draftError}</div>}
            </>
          )}

          <div className="row" style={{ marginTop: 12 }}>
            {ev.status === 'New' && (
              <button
                className="btn btn-sm btn-outline"
                disabled={busy}
                onClick={() => run({ status: 'Acknowledged', staff_note: note || null })}
              >
                Acknowledge
              </button>
            )}

            {!editingAdvisory && ev.status !== 'Advisory Posted' && (
              <button className="btn btn-sm" disabled={busy} onClick={() => setEditingAdvisory(true)}>
                Write advisory
              </button>
            )}
            {!editingAdvisory && ev.status === 'Advisory Posted' && (
              <button className="btn btn-sm btn-outline" disabled={busy} onClick={() => setEditingAdvisory(true)}>
                Edit advisory
              </button>
            )}
            {editingAdvisory && (
              <>
                <button className="btn btn-sm btn-outline" disabled={busy || drafting} onClick={draftWithAi}>
                  {drafting ? 'Drafting...' : 'Draft with AI'}
                </button>
                <button
                  className="btn btn-sm"
                  disabled={busy || drafting || !text.trim()}
                  onClick={() =>
                    run({ status: 'Advisory Posted', advisory_text: text.trim(), staff_note: note || null })
                  }
                >
                  Post advisory
                </button>
                <button className="btn btn-sm btn-outline" disabled={busy || drafting} onClick={() => setEditingAdvisory(false)}>
                  Cancel
                </button>
              </>
            )}

            {ev.status !== 'New' && (
              <button
                className="btn btn-sm btn-danger"
                disabled={busy}
                onClick={() => run({ status: 'Resolved', staff_note: note || null })}
              >
                Resolve
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default function StaffAlertsPage() {
  const { ready, user, loading, profileError } = useGuard('staff');
  const [rows, setRows] = useState(null);
  const [tab, setTab] = useState('New');
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const [form, setForm] = useState({ title: '', level: 'Advisory', message: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('hazard_events')
      .select('*')
      .neq('status', 'Logged')
      .order('occurred_at', { ascending: false })
      .limit(300);
    if (error) setError(error.message);
    setRows(data || []);
  }, []);

  useEffect(() => {
    if (ready) load();
  }, [ready, load]);

  async function updateEvent(id, fields) {
    setError('');
    setMsg('');
    const { error } = await supabase
      .from('hazard_events')
      .update({ ...fields, handled_by: user.id })
      .eq('id', id);
    if (error) {
      setError(error.message);
      return false;
    }
    await load();
    return true;
  }

  async function addManual(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setMsg('');
    const { error } = await supabase.from('hazard_events').insert({
      external_id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: 'Other',
      source: 'Barangay Staff',
      title: form.title.trim(),
      level: form.level,
      status: 'Advisory Posted',
      advisory_text: form.message.trim(),
      occurred_at: new Date().toISOString(),
      handled_by: user.id,
    });
    setSaving(false);
    if (error) {
      setError(error.message);
      return;
    }
    setForm({ title: '', level: 'Advisory', message: '' });
    setMsg('Advisory posted. Residents can now see it.');
    setTab('Progress');
    load();
  }

  if (!ready) {
    if (profileError) return <div className="alert alert-error">{profileError}</div>;
    return <p className="muted">{loading ? 'Loading...' : 'Loading account profile...'}</p>;
  }

  const current = TABS.find((t) => t.key === tab);
  const shown = (rows || []).filter((r) => current.match(r.status));

  return (
    <>
      <h1 className="page-title">Alert queue</h1>
      <p className="muted">
        Check each alert, acknowledge it, then post an advisory for residents. Resolve it when the situation is over.
      </p>

      {error && <div className="alert alert-error">{error}</div>}
      {msg && <div className="alert alert-ok">{msg}</div>}

      <details className="card">
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>
          Post a manual advisory (for things the websites do not cover, such as a volcano alert level or typhoon signal)
        </summary>
        <form onSubmit={addManual}>
          <label htmlFor="m-title">Title</label>
          <input
            id="m-title"
            required
            placeholder="Example: Typhoon signal no. 2 raised over Sorsogon"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
          />

          <label htmlFor="m-level">Level</label>
          <select id="m-level" value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
            <option>Info</option>
            <option>Advisory</option>
            <option>Warning</option>
          </select>

          <label htmlFor="m-message">Message for residents</label>
          <textarea
            id="m-message"
            required
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
          />

          <div style={{ marginTop: 16 }}>
            <button className="btn" disabled={saving} type="submit">
              {saving ? 'Posting...' : 'Post advisory'}
            </button>
          </div>
        </form>
      </details>

      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.key} className={`tab ${tab === t.key ? 'on' : ''}`} onClick={() => setTab(t.key)}>
            {t.label}
            {rows ? ` (${rows.filter((r) => t.match(r.status)).length})` : ''}
          </button>
        ))}
      </div>

      {rows === null ? (
        <div className="muted">Loading...</div>
      ) : shown.length === 0 ? (
        <div className="card empty">Nothing in this list.</div>
      ) : (
        shown.map((ev) => <AlertCard key={`${ev.id}-${ev.updated_at}`} ev={ev} onUpdate={updateEvent} />)
      )}
    </>
  );
}
