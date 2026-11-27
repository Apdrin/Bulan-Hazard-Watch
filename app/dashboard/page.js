'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useGuard } from '@/components/AuthProvider';
import { LevelBadge } from '@/components/Badges';
import AdvisoryExplainer from '@/components/AdvisoryExplainer';
import { refreshData, refreshSummary } from '@/lib/refreshClient';
import { formatDateTime, timeAgo } from '@/lib/format';
import { weatherLabel } from '@/lib/hazard';
import { LOCATION, STALE_AFTER_MINUTES } from '@/lib/config';

function dayLabel(date) {
  return new Date(`${date}T00:00:00+08:00`).toLocaleDateString('en-PH', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Manila',
  });
}

export default function DashboardPage() {
  const { ready, profile, profileError } = useGuard();
  const role = profile?.role;

  const [events, setEvents] = useState([]);
  const [advisories, setAdvisories] = useState([]);
  const [pending, setPending] = useState(0);
  const [weather, setWeather] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const autoTried = useRef(false);

  const load = useCallback(async () => {
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const [ev, adv, wx, pend] = await Promise.all([
      supabase
        .from('hazard_events')
        .select('*')
        .gte('occurred_at', since)
        .order('occurred_at', { ascending: false })
        .limit(500),
      supabase
        .from('hazard_events')
        .select('*')
        .eq('status', 'Advisory Posted')
        .order('updated_at', { ascending: false }),
      supabase.from('weather_snapshots').select('*').order('fetched_at', { ascending: false }).limit(1),
      supabase.from('hazard_events').select('id', { count: 'exact', head: true }).eq('status', 'New'),
    ]);
    const firstError = ev.error || adv.error || wx.error || pend.error;
    if (firstError) setError(firstError.message);
    setEvents(ev.data || []);
    setAdvisories(adv.data || []);
    setPending(pend.count || 0);
    const latest = wx.data?.[0] || null;
    setWeather(latest);
    return latest;
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setError('');
    setMsg('');
    try {
      const result = await refreshData();
      await load();
      setMsg(refreshSummary(result));
    } catch (e) {
      setError(e.message);
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  useEffect(() => {
    if (!ready) return;
    load().then((latest) => {
      const stale = !latest || Date.now() - new Date(latest.fetched_at).getTime() > STALE_AFTER_MINUTES * 60000;
      if (role === 'staff' && stale && !autoTried.current) {
        autoTried.current = true;
        refresh();
      }
    });
  }, [ready, role, load, refresh]);

  if (!ready) return <p className="muted">Loading...</p>;

  const quakes = events.filter((e) => e.type === 'Earthquake');
  const strongest = quakes.reduce((max, q) => Math.max(max, Number(q.magnitude) || 0), 0);
  const wx = weather?.data;

  return (
    <>
      <div className="row spread">
        <div>
          <h1 className="page-title">Hazard dashboard</h1>
          <div className="muted">
            {LOCATION.name} | data updated {timeAgo(weather?.fetched_at)}
          </div>
        </div>
        {role === 'staff' && (
          <button className="btn" onClick={refresh} disabled={refreshing}>
            {refreshing ? 'Refreshing...' : 'Refresh data now'}
          </button>
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {profileError && <div className="alert alert-error">{profileError}</div>}
      {msg && <div className="alert alert-ok">{msg}</div>}

      <div className="grid" style={{ margin: '16px 0' }}>
        <div className="stat">
          <div className="muted">Active advisories</div>
          <div className="num">{advisories.length}</div>
        </div>
        <div className="stat">
          <div className="muted">Earthquakes (30 days)</div>
          <div className="num">{quakes.length}</div>
        </div>
        <div className="stat">
          <div className="muted">Strongest magnitude</div>
          <div className="num">{strongest ? strongest.toFixed(1) : '-'}</div>
        </div>
        {role === 'staff' && (
          <div className="stat">
            <div className="muted">Alerts needing action</div>
            <div className="num">{pending}</div>
            <Link href="/staff/alerts" className="small">Open alert queue</Link>
          </div>
        )}
      </div>

      <h2 className="section-title">Active advisories</h2>
      {advisories.length === 0 ? (
        <div className="card empty">No active advisories right now.</div>
      ) : (
        advisories.map((a) => (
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

      <h2 className="section-title">Weather in {LOCATION.name}</h2>
      <div className="card">
        {!wx ? (
          <div className="muted">
            No weather data yet.{' '}
            {role === 'staff' ? 'Press "Refresh data now".' : 'Staff need to refresh the data first.'}
          </div>
        ) : (
          <>
            <div className="wx-now">
              <div className="wx-temp">{Math.round(wx.current.temperature)}&deg;C</div>
              <div>
                <strong>{weatherLabel(wx.current.code)}</strong>
                <div className="muted">
                  Wind {Math.round(wx.current.wind_speed)} km/h, gusts {Math.round(wx.current.wind_gust)} km/h
                </div>
                <div className="muted">Humidity {Math.round(wx.current.humidity)}%</div>
              </div>
            </div>
            <div className="forecast">
              {wx.daily.map((d) => (
                <div className="fday" key={d.date}>
                  <strong>{dayLabel(d.date)}</strong>
                  {weatherLabel(d.code)}
                  <div className="muted">
                    {Math.round(d.tmin)}&ndash;{Math.round(d.tmax)}&deg;C
                  </div>
                  <div className="muted">Rain {Math.round(d.rain)} mm</div>
                  <div className="muted">Gusts {Math.round(d.gust)} km/h</div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      <h2 className="section-title">Recent earthquakes near {LOCATION.name}</h2>
      <div className="card table-wrap" style={{ padding: 0 }}>
        {quakes.length === 0 ? (
          <div className="empty">No earthquakes saved yet.</div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Mag.</th>
                <th>Location</th>
                <th>Distance</th>
                <th>Level</th>
              </tr>
            </thead>
            <tbody>
              {quakes.slice(0, 5).map((q) => (
                <tr key={q.id}>
                  <td>{formatDateTime(q.occurred_at)}</td>
                  <td>{Number(q.magnitude).toFixed(1)}</td>
                  <td>{q.title.replace(/^M[\d.]+ earthquake - /, '')}</td>
                  <td>{q.distance_km} km</td>
                  <td><LevelBadge level={q.level} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="notice">
        This page shows automated data from USGS, Open-Meteo and news websites. It is not an official PHIVOLCS or
        PAGASA warning. For official information, follow PHIVOLCS, PAGASA, and the barangay or municipal disaster
        office (MDRRMO).
      </div>
    </>
  );
}
