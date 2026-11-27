// Turns raw data from other websites into rows for our own tables.
// These are pure functions (no network, no database) so they are easy to test.

import { LOCATION, USGS, THRESHOLDS, NEWS_MAX_AGE_DAYS } from './config.js';
import { haversineKm, quakeLevel, matchesHazardKeywords } from './hazard.js';
import { parseFeed } from './rss.js';

// ---- Earthquakes: USGS ------------------------------------

export function usgsUrl(now = new Date()) {
  const start = new Date(now.getTime() - USGS.days * 86400000).toISOString().slice(0, 19);
  const params = new URLSearchParams({
    format: 'geojson',
    latitude: String(LOCATION.lat),
    longitude: String(LOCATION.lon),
    maxradiuskm: String(USGS.radiusKm),
    minmagnitude: String(USGS.minMagnitude),
    orderby: 'time',
    limit: String(USGS.limit),
    starttime: start,
  });
  return `https://earthquake.usgs.gov/fdsnws/event/1/query?${params}`;
}

export function quakeRowsFromGeoJSON(geo) {
  const rows = [];
  for (const f of geo?.features ?? []) {
    const props = f.properties || {};
    const [lon, lat, depth] = f.geometry?.coordinates ?? [];
    if (props.mag == null || lat == null || lon == null || !props.time) continue;

    const magnitude = Math.round(props.mag * 10) / 10;
    const distance = Math.round(haversineKm(LOCATION.lat, LOCATION.lon, lat, lon));
    const level = quakeLevel(magnitude, distance);

    rows.push({
      external_id: `usgs-${f.id}`,
      type: 'Earthquake',
      source: 'USGS',
      title: `M${magnitude.toFixed(1)} earthquake - ${props.place || 'Philippines region'}`,
      description:
        `Depth ${Math.round(depth ?? 0)} km, about ${distance} km from ${LOCATION.name}.` +
        (props.tsunami ? ' USGS marked this event with its tsunami flag.' : ''),
      magnitude,
      distance_km: distance,
      level,
      status: level === 'Info' ? 'Logged' : 'New',
      url: props.url || null,
      occurred_at: new Date(props.time).toISOString(),
    });
  }
  return rows;
}

// ---- Weather: Open-Meteo ----------------------------------

export function weatherUrl() {
  const params = new URLSearchParams({
    latitude: String(LOCATION.lat),
    longitude: String(LOCATION.lon),
    current: 'temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,wind_gusts_10m',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max',
    forecast_days: '4',
    timezone: 'Asia/Manila',
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

export function weatherFromOpenMeteo(json) {
  const cur = json?.current;
  const d = json?.daily;
  if (!cur || !Array.isArray(d?.time)) throw new Error('Unexpected weather response');

  const snapshot = {
    location: LOCATION.name,
    current: {
      time: cur.time,
      temperature: cur.temperature_2m,
      humidity: cur.relative_humidity_2m,
      precipitation: cur.precipitation,
      wind_speed: cur.wind_speed_10m,
      wind_gust: cur.wind_gusts_10m,
      code: cur.weather_code,
    },
    daily: d.time.map((date, i) => ({
      date,
      code: d.weather_code?.[i],
      tmax: d.temperature_2m_max?.[i],
      tmin: d.temperature_2m_min?.[i],
      rain: d.precipitation_sum?.[i],
      gust: d.wind_gusts_10m_max?.[i],
    })),
  };

  const events = [];
  for (const day of snapshot.daily) {
    const occurred_at = new Date(`${day.date}T00:00:00+08:00`).toISOString();

    const rainLevel =
      day.rain >= THRESHOLDS.rainWarning ? 'Warning' : day.rain >= THRESHOLDS.rainAdvisory ? 'Advisory' : null;
    if (rainLevel) {
      events.push({
        external_id: `wx-${day.date}-rain`,
        type: 'Weather',
        source: 'Open-Meteo',
        title: `Heavy rain forecast on ${day.date}: about ${Math.round(day.rain)} mm`,
        description: `Forecast total rainfall for ${LOCATION.name}. Possible flooding in low-lying areas.`,
        level: rainLevel,
        status: 'New',
        occurred_at,
      });
    }

    const gustLevel =
      day.gust >= THRESHOLDS.gustWarning ? 'Warning' : day.gust >= THRESHOLDS.gustAdvisory ? 'Advisory' : null;
    if (gustLevel) {
      events.push({
        external_id: `wx-${day.date}-wind`,
        type: 'Weather',
        source: 'Open-Meteo',
        title: `Strong winds forecast on ${day.date}: gusts up to ${Math.round(day.gust)} km/h`,
        description: `Forecast peak wind gusts for ${LOCATION.name}.`,
        level: gustLevel,
        status: 'New',
        occurred_at,
      });
    }
  }
  return { snapshot, events };
}

// ---- News: RSS --------------------------------------------

export function newsRowsFromFeed(xml, sourceName, now = new Date()) {
  const cutoff = now.getTime() - NEWS_MAX_AGE_DAYS * 86400000;
  return parseFeed(xml)
    .slice(0, 80)
    .filter(
      (item) =>
        item.link &&
        item.title &&
        (!item.published || item.published.getTime() >= cutoff) &&
        matchesHazardKeywords(`${item.title} ${item.summary}`)
    )
    .map((item) => {
      const when = item.published && item.published <= now ? item.published : now;
      return {
        external_id: `news-${item.link}`,
        type: 'News',
        source: sourceName,
        title: item.title,
        description: item.summary || null,
        level: 'Info',
        status: 'Logged',
        url: item.link,
        occurred_at: when.toISOString(),
      };
    });
}
