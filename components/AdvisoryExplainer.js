'use client';

import { useState } from 'react';
import { supabase } from '@/lib/supabase';
import { formatDateTime } from '@/lib/format';

export default function AdvisoryExplainer({ advisory }) {
  const [open, setOpen] = useState(false);
  const [language, setLanguage] = useState('English');
  const [explanation, setExplanation] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function explainIn(requestedLanguage) {
    setLoading(true);
    setError('');
    setExplanation('');
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error('You are not signed in.');

      const response = await fetch('/api/ai/advisory-explanation', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ eventId: advisory.id, language: requestedLanguage }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Explanation failed (${response.status}).`);
      if (!result.explanation) throw new Error('The AI service returned an empty explanation.');
      setExplanation(result.explanation);
    } catch (requestError) {
      setError(requestError.message || 'Unable to explain this advisory.');
    } finally {
      setLoading(false);
    }
  }

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    explainIn(language);
  }

  const sourceUrl = /^https?:\/\//i.test(advisory.url || '') ? advisory.url : null;

  return (
    <div className="advisory-explainer">
      <button className="btn btn-sm btn-outline" type="button" onClick={toggle} disabled={loading}>
        {open ? 'Hide explanation' : 'Explain this advisory'}
      </button>

      {open && (
        <div className="explainer-panel" aria-live="polite">
          <div className="explainer-controls">
            <label htmlFor={`explain-language-${advisory.id}`}>
              Explanation language
            </label>
            <select
              id={`explain-language-${advisory.id}`}
              className="explainer-language"
              value={language}
              disabled={loading}
              onChange={(event) => {
                const nextLanguage = event.target.value;
                setLanguage(nextLanguage);
                explainIn(nextLanguage);
              }}
            >
              <option>English</option>
              <option>Filipino</option>
            </select>
          </div>

          {loading && <p className="muted">Preparing an explanation...</p>}
          {error && <div className="alert alert-error">{error}</div>}
          {explanation && <p className="explainer-result">{explanation}</p>}

          <div className="explainer-meta muted small">
            Based on the staff-published advisory. This AI explanation is not an official warning. Source:{' '}
            {sourceUrl ? (
              <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
                {advisory.source || 'View source'}
              </a>
            ) : (
              advisory.source || 'Not specified'
            )}
            {advisory.updated_at && ` | Posted ${formatDateTime(advisory.updated_at)}`}
          </div>
        </div>
      )}
    </div>
  );
}
