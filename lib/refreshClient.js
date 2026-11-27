import { supabase } from '@/lib/supabase';

// Asks our own server (/api/refresh) to fetch fresh data from USGS, Open-Meteo and the news feeds.
// Only staff accounts are allowed to do this.
export async function refreshData() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('You are not signed in.');

  const res = await fetch('/api/refresh', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Refresh failed (${res.status})`);
  return json;
}

// One readable line describing what a refresh did.
export function refreshSummary(r) {
  const parts = [];
  parts.push(r.usgs.ok ? `Earthquakes: ${r.usgs.added} new` : `Earthquakes failed (${r.usgs.error})`);
  parts.push(r.weather.ok ? `Weather updated, ${r.weather.added} new alert(s)` : `Weather failed (${r.weather.error})`);
  const added = r.news.filter((n) => n.ok).reduce((sum, n) => sum + n.added, 0);
  const failed = r.news.filter((n) => !n.ok).map((n) => n.name);
  parts.push(`News: ${added} new${failed.length ? ` (${failed.join(', ')} unavailable)` : ''}`);
  return parts.join(' | ');
}
