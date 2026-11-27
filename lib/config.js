// Everything you may want to tune lives here.

// The place being monitored (Bulan, Sorsogon).
export const LOCATION = { name: 'Bulan, Sorsogon', lat: 12.67, lon: 123.88 };

// USGS earthquake search: radius around LOCATION, smallest magnitude, how far back.
export const USGS = { radiusKm: 500, minMagnitude: 3, days: 30, limit: 100 };

// Rules that turn forecast numbers into alerts (simplified, NOT official PAGASA levels).
export const THRESHOLDS = {
  rainAdvisory: 50, // mm of rain in one day
  rainWarning: 100,
  gustAdvisory: 60, // km/h wind gusts
  gustWarning: 90,
};

// News feeds checked for hazard-related stories.
export const NEWS_FEEDS = [
  { name: 'Inquirer', url: 'https://www.inquirer.net/fullfeed/' },
  { name: 'Rappler', url: 'https://www.rappler.com/feed/' },
  { name: 'Manila Bulletin', url: 'https://mb.com.ph/rss/articles' },
];

// A story is saved only if its title or summary contains one of these words.
export const NEWS_KEYWORDS = [
  'sorsogon', 'bicol', 'bulan', 'bulusan', 'mayon', 'typhoon', 'bagyo', 'pagasa',
  'phivolcs', 'earthquake', 'lindol', 'landslide', 'flood', 'storm surge',
  'tropical depression', 'state of calamity', 'volcano', 'tsunami',
];
export const NEWS_MAX_AGE_DAYS = 14;

// Staff dashboards refresh the data automatically when it is older than this.
export const STALE_AFTER_MINUTES = 60;
