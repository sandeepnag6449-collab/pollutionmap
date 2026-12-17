import { APP_CONFIG } from '../config.js';
import { formatRelativeTime, loadCachedReading, saveCachedReading } from './cache.js';

/**
 * Plain-English PM2.5 level bands for informational guidance.
 * Uses Indian CPCB PM2.5 breakpoint ranges (µg/m³, 24-hr reference) as a
 * familiar local reference, while clearly noting when input is an hourly
 * modeled estimate rather than a 24-hr station average.
 */
export function classifyPm25Level(pm25) {
  if (typeof pm25 !== 'number' || Number.isNaN(pm25)) {
    return {
      key: 'unknown',
      label: 'Data unavailable',
      shortLabel: 'Unknown',
      summary: 'PM2.5 reading is not available from this source right now.',
      tone: 'neutral'
    };
  }
  if (pm25 <= 30) {
    return {
      key: 'good',
      label: 'Low / Good',
      shortLabel: 'Good',
      summary: 'Fine particle levels are relatively low. Most outdoor activities and window ventilation are comfortable.',
      tone: 'good'
    };
  }
  if (pm25 <= 60) {
    return {
      key: 'satisfactory',
      label: 'Satisfactory',
      shortLabel: 'Satisfactory',
      summary: 'Air is acceptable for most people. Sensitive groups may want to notice how they feel during heavy exertion.',
      tone: 'satisfactory'
    };
  }
  if (pm25 <= 90) {
    return {
      key: 'moderate',
      label: 'Moderate',
      shortLabel: 'Moderate',
      summary: 'Noticeable winter haze or traffic particles. Prefer lighter outdoor activity or quieter side-street routes.',
      tone: 'moderate'
    };
  }
  if (pm25 <= 120) {
    return {
      key: 'poor',
      label: 'Poor',
      shortLabel: 'Poor',
      summary: 'Elevated fine particles. Limit prolonged outdoor exertion, keep indoor air clean, and consider a well-fitting mask outdoors.',
      tone: 'poor'
    };
  }
  if (pm25 <= 250) {
    return {
      key: 'very_poor',
      label: 'Very Poor',
      shortLabel: 'Very Poor',
      summary: 'High smog levels. Move exercise indoors, keep windows closed during peak haze, and reduce unnecessary outdoor exposure.',
      tone: 'very-poor'
    };
  }
  return {
    key: 'severe',
    label: 'Severe',
    shortLabel: 'Severe',
    summary: 'Very high particle concentration. Stay indoors when possible, avoid outdoor exercise, and protect children and older adults.',
    tone: 'severe'
  };
}

async function fetchWithTimeout(url, timeoutMs = APP_CONFIG.requestTimeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function toFiniteNumber(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

/**
 * Normalize Open-Meteo Air Quality response into the app's common shape.
 */
function normalizeOpenMeteoResponse(raw, location) {
  if (!raw || typeof raw !== 'object' || (!raw.current && !raw.hourly)) {
    throw new Error('Malformed response from Open-Meteo Air Quality API.');
  }

  const current = raw.current || {};
  const currentUnits = raw.current_units || raw.hourly_units || {};
  const hourlyRaw = raw.hourly || {};
  const times = Array.isArray(hourlyRaw.time) ? hourlyRaw.time : [];

  const hourly = [];
  const nowMs = Date.now();
  // Keep a compact window: up to 12 hours back and 24 hours ahead (max 36 points)
  for (let i = 0; i < times.length; i += 1) {
    const t = times[i];
    const tMs = Date.parse(t);
    if (Number.isNaN(tMs)) continue;
    const diffHours = (tMs - nowMs) / 3600000;
    if (diffHours < -12 || diffHours > 24) continue;

    hourly.push({
      time: t,
      pm2_5: toFiniteNumber(hourlyRaw.pm2_5?.[i]),
      pm10: toFiniteNumber(hourlyRaw.pm10?.[i]),
      no2: toFiniteNumber(hourlyRaw.nitrogen_dioxide?.[i]),
      o3: toFiniteNumber(hourlyRaw.ozone?.[i]),
      aqi: toFiniteNumber(hourlyRaw.european_aqi?.[i])
    });
  }

  const pm25Val = toFiniteNumber(current.pm2_5);
  const pm10Val = toFiniteNumber(current.pm10);
  const no2Val = toFiniteNumber(current.nitrogen_dioxide);
  const o3Val = toFiniteNumber(current.ozone);
  const eaqiVal = toFiniteNumber(current.european_aqi);

  const observedAt = current.time || hourly[0]?.time || new Date().toISOString();
  const fetchedAt = new Date().toISOString();

  const pollutants = {};
  if (pm25Val !== null) {
    pollutants.pm2_5 = { value: pm25Val, unit: currentUnits.pm2_5 || 'µg/m³', label: 'PM2.5' };
  }
  if (pm10Val !== null) {
    pollutants.pm10 = { value: pm10Val, unit: currentUnits.pm10 || 'µg/m³', label: 'PM10' };
  }
  if (no2Val !== null) {
    pollutants.no2 = { value: no2Val, unit: currentUnits.nitrogen_dioxide || 'µg/m³', label: 'NO₂' };
  }
  if (o3Val !== null) {
    pollutants.o3 = { value: o3Val, unit: currentUnits.ozone || 'µg/m³', label: 'O₃' };
  }

  const band = classifyPm25Level(pm25Val);

  return {
    providerId: 'open-meteo',
    provider: 'Open-Meteo (CAMS Global)',
    kind: 'modeled',
    kindLabel: 'Model-based estimate',
    location: {
      name: location.name,
      area: location.area || location.admin1 || 'Approximate grid cell',
      admin1: location.admin1 || '',
      country: location.country || 'India',
      latitude: Number(raw.latitude ?? location.latitude),
      longitude: Number(raw.longitude ?? location.longitude)
    },
    observedAt,
    fetchedAt,
    freshnessLabel: `Model run (${formatRelativeTime(fetchedAt)})`,
    pollutants,
    units: {
      pm2_5: currentUnits.pm2_5 || 'µg/m³',
      pm10: currentUnits.pm10 || 'µg/m³',
      no2: currentUnits.nitrogen_dioxide || 'µg/m³',
      o3: currentUnits.ozone || 'µg/m³'
    },
    aqi: eaqiVal !== null
      ? {
          value: Math.round(eaqiVal),
          scale: 'European AQI (provider field)',
          category: band.label,
          note: 'Provider European AQI index; PM2.5 level band shown separately.'
        }
      : null,
    level: band,
    hourly,
    hasHourlySignal: hourly.filter((h) => h.pm2_5 !== null).length >= 6,
    sourceUrl: 'https://open-meteo.com/en/docs/air-quality-api',
    attribution: 'Air quality forecast data by Open-Meteo & Copernicus Atmosphere Monitoring Service (CAMS).',
    notes: 'Modeled atmospheric grid estimate (~40 km resolution). Local street or neighbourhood monitors may read higher during winter inversions or traffic peaks.',
    isCached: false,
    isStale: false
  };
}

/**
 * Fetch modeled air quality from Open-Meteo (default keyless path).
 */
async function fetchOpenMeteo(location) {
  const params = new URLSearchParams({
    latitude: String(location.latitude),
    longitude: String(location.longitude),
    current: 'pm10,pm2_5,nitrogen_dioxide,ozone,european_aqi',
    hourly: 'pm10,pm2_5,nitrogen_dioxide,ozone,european_aqi',
    timezone: 'auto',
    forecast_days: '2'
  });

  const url = `${APP_CONFIG.openMeteoAirQualityUrl}?${params.toString()}`;
  const res = await fetchWithTimeout(url);
  if (res.status === 429) {
    throw new Error('Open-Meteo rate limit reached. Please wait a moment before refreshing.');
  }
  if (!res.ok) {
    throw new Error(`Open-Meteo API error (HTTP ${res.status}).`);
  }
  const raw = await res.json();
  return normalizeOpenMeteoResponse(raw, location);
}

/**
 * Fetch optional measured data via server-side proxy (CPCB or OpenAQ v3).
 * Never stores or uses API keys in browser code.
 */
async function fetchViaProxy(providerId, location) {
  if (!APP_CONFIG.proxyEnabled) {
    throw new Error(
      `${providerId.toUpperCase()} requires a server-side API key proxy. Enable proxyEnabled in src/config.js and run server.js.`
    );
  }

  const params = new URLSearchParams({
    provider: providerId,
    lat: String(location.latitude),
    lon: String(location.longitude),
    city: location.name || ''
  });

  const url = `${APP_CONFIG.proxyBaseUrl}/air-quality?${params.toString()}`;
  const res = await fetchWithTimeout(url);
  const body = await res.json().catch(() => null);

  if (!res.ok) {
    const msg = body?.error || `Proxy error (HTTP ${res.status}) for ${providerId}.`;
    throw new Error(msg);
  }
  if (!body || !body.provider || !body.kind) {
    throw new Error(`Malformed normalized response from ${providerId} proxy.`);
  }

  const pm25 = body.pollutants?.pm2_5?.value ?? null;
  return {
    ...body,
    level: body.level || classifyPm25Level(pm25),
    freshnessLabel: body.freshnessLabel || `Measured (${formatRelativeTime(body.observedAt)})`,
    isCached: false,
    isStale: false
  };
}

/**
 * Main entry point to fetch air quality for a location and provider.
 * Falls back to cached data (clearly marked cached/stale) on network/API failure.
 */
export async function getAirQuality(location, providerId = 'open-meteo', options = {}) {
  const { forceRefresh = false } = options;

  if (!location || typeof location.latitude !== 'number' || typeof location.longitude !== 'number') {
    return {
      data: null,
      error: 'No valid location selected. Search for a city or choose a preset.'
    };
  }

  // If offline, return cached immediately if available
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const cached = loadCachedReading(location, providerId);
    if (cached) {
      return {
        data: cached,
        error: 'You appear to be offline. Showing your last saved reading.'
      };
    }
    return {
      data: null,
      error: 'You are offline and no saved reading is cached for this location.'
    };
  }

  if (!forceRefresh) {
    const cached = loadCachedReading(location, providerId);
    if (cached && !cached.isStale) {
      return { data: cached, error: null };
    }
  }

  try {
    let normalized;
    if (providerId === 'open-meteo') {
      normalized = await fetchOpenMeteo(location);
    } else if (providerId === 'cpcb' || providerId === 'openaq') {
      normalized = await fetchViaProxy(providerId, location);
    } else {
      throw new Error(`Unknown air-quality provider: ${providerId}`);
    }

    saveCachedReading(location, normalized);
    return { data: normalized, error: null };
  } catch (err) {
    const cached = loadCachedReading(location, providerId);
    const reason = err?.name === 'AbortError'
      ? 'Request timed out while contacting the air-quality service.'
      : err?.message || 'Unable to fetch live air-quality data.';

    if (cached) {
      return {
        data: cached,
        error: `${reason} Showing cached data from ${formatRelativeTime(cached.fetchedAt)}.`
      };
    }

    return {
      data: null,
      error: reason
    };
  }
}

/**
 * Explicit sample dataset for offline/demo inspection ONLY.
 * Never used silently in place of live or cached data.
 */
export function getSampleWinterSmogData(location) {
  const loc = location || APP_CONFIG.cityPresets[0];
  const now = new Date();
  const hourly = [];
  const baseValues = [
    165, 178, 192, 198, 185, 160, 138, 118, 102, 95, 92, 98,
    112, 128, 146, 168, 184, 190, 182, 170, 158, 149, 142, 136
  ];

  for (let i = -6; i < 18; i += 1) {
    const d = new Date(now.getTime() + i * 3600000);
    const pm25 = baseValues[(i + 24) % baseValues.length];
    hourly.push({
      time: d.toISOString().slice(0, 16),
      pm2_5: pm25,
      pm10: Math.round(pm25 * 1.55),
      no2: Math.round(35 + (pm25 / 10)),
      o3: Math.round(28 + (i > 0 && i < 8 ? 22 : 5)),
      aqi: Math.round(pm25 * 0.65)
    });
  }

  const currentPm25 = 146;
  return {
    providerId: 'sample',
    provider: 'Sample Demo Data (Not Live)',
    kind: 'sample',
    kindLabel: 'Sample demo data',
    location: {
      name: loc.name,
      area: loc.area || 'Demo winter smog scenario',
      admin1: loc.admin1 || '',
      country: loc.country || 'India',
      latitude: loc.latitude,
      longitude: loc.longitude
    },
    observedAt: now.toISOString(),
    fetchedAt: now.toISOString(),
    freshnessLabel: 'Sample scenario (not live)',
    pollutants: {
      pm2_5: { value: currentPm25, unit: 'µg/m³', label: 'PM2.5' },
      pm10: { value: 226, unit: 'µg/m³', label: 'PM10' },
      no2: { value: 49, unit: 'µg/m³', label: 'NO₂' },
      o3: { value: 38, unit: 'µg/m³', label: 'O₃' }
    },
    units: { pm2_5: 'µg/m³', pm10: 'µg/m³', no2: 'µg/m³', o3: 'µg/m³' },
    aqi: null,
    level: classifyPm25Level(currentPm25),
    hourly,
    hasHourlySignal: true,
    sourceUrl: '',
    attribution: 'Built-in offline demonstration dataset.',
    notes: 'Sample winter smog pattern for testing UI states when offline. Not real-time or measured data.',
    isCached: false,
    isStale: false
  };
}
