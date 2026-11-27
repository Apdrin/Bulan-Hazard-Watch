import { createClient } from '@supabase/supabase-js';
import { NEWS_FEEDS } from '@/lib/config';
import { usgsUrl, weatherUrl, quakeRowsFromGeoJSON, weatherFromOpenMeteo, newsRowsFromFeed } from '@/lib/ingest';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const USER_AGENT = 'BulanHazardWatch/1.0 (student project)';

async function fetchText(url, accept) {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: accept },
    signal: AbortSignal.timeout(10000),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

// Inserts only items we have not saved before (so staff changes are never overwritten).
// Returns how many rows were newly added.
async function saveEvents(supabase, rows) {
  if (!rows.length) return 0;
  const { data, error } = await supabase
    .from('hazard_events')
    .upsert(rows, { onConflict: 'external_id', ignoreDuplicates: true })
    .select('id');
  if (error) throw new Error(error.message);
  return data?.length ?? 0;
}

function describe(result) {
  return result.status === 'fulfilled'
    ? { ok: true, ...result.value }
    : { ok: false, error: String(result.reason?.message || result.reason) };
}

export async function POST(request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return Response.json({ error: 'Supabase environment variables are missing on the server.' }, { status: 500 });
  }

  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!token) return Response.json({ error: 'Not signed in.' }, { status: 401 });

  // This client acts as the signed-in user, so database security rules still apply.
  const supabase = createClient(url, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData?.user) {
    return Response.json({ error: 'Your session has expired. Please log in again.' }, { status: 401 });
  }

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', userData.user.id).single();
  if (profile?.role !== 'staff') {
    return Response.json({ error: 'Only staff can refresh the data.' }, { status: 403 });
  }

  const [quakes, weather, ...news] = await Promise.allSettled([
    (async () => {
      const geo = JSON.parse(await fetchText(usgsUrl(), 'application/json'));
      const rows = quakeRowsFromGeoJSON(geo);
      return { found: rows.length, added: await saveEvents(supabase, rows) };
    })(),
    (async () => {
      const json = JSON.parse(await fetchText(weatherUrl(), 'application/json'));
      const { snapshot, events } = weatherFromOpenMeteo(json);
      const { error } = await supabase.from('weather_snapshots').insert({ data: snapshot });
      if (error) throw new Error(error.message);
      return { found: events.length, added: await saveEvents(supabase, events) };
    })(),
    ...NEWS_FEEDS.map(async (feed) => {
      const xml = await fetchText(feed.url, 'application/rss+xml, application/xml, text/xml, */*');
      const rows = newsRowsFromFeed(xml, feed.name);
      return { found: rows.length, added: await saveEvents(supabase, rows) };
    }),
  ]);

  return Response.json({
    refreshed_at: new Date().toISOString(),
    usgs: describe(quakes),
    weather: describe(weather),
    news: news.map((result, i) => ({ name: NEWS_FEEDS[i].name, ...describe(result) })),
  });
}
