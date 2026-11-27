import { NEWS_KEYWORDS } from './config.js';

// Distance in km between two latitude/longitude points.
export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// Simplified rule for how seriously to treat an earthquake near the monitored place.
export function quakeLevel(magnitude, distanceKm) {
  if (magnitude >= 6) return 'Warning';
  if (magnitude >= 5 && distanceKm <= 150) return 'Warning';
  if (magnitude >= 5) return 'Advisory';
  if (magnitude >= 4 && distanceKm <= 100) return 'Advisory';
  return 'Info';
}

// Weather codes used by Open-Meteo (WMO codes) -> short label.
export function weatherLabel(code) {
  if (code === 0) return 'Clear';
  if (code >= 1 && code <= 3) return 'Partly cloudy';
  if (code === 45 || code === 48) return 'Fog';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 95 && code <= 99) return 'Thunderstorm';
  return 'Cloudy';
}

const KEYWORD_RE = new RegExp(`\\b(${NEWS_KEYWORDS.join('|')})`, 'i');

export function matchesHazardKeywords(text) {
  return KEYWORD_RE.test(text || '');
}
