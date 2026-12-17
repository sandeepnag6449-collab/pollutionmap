import { APP_CONFIG } from '../config.js';

export const GEOCODING_ATTRIBUTION = {
  provider: 'Open-Meteo Geocoding (GeoNames)',
  url: 'https://www.geonames.org/',
  docsUrl: 'https://open-meteo.com/en/docs/geocoding-api'
};

/**
 * Fetch helper with AbortController timeout.
 */
async function fetchWithTimeout(url, timeoutMs = APP_CONFIG.requestTimeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    return response;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Search Indian cities or PIN codes using Open-Meteo Geocoding API.
 * Strictly user-triggered (never called per keystroke).
 */
export async function searchLocations(rawQuery) {
  const query = String(rawQuery || '').trim();
  if (query.length < 2) {
    return { results: [], error: 'Enter at least 2 characters (city name or 6-digit PIN).' };
  }

  // Check if query matches a built-in preset PIN code or city name first as instant local help
  const isPin = /^\d{6}$/.test(query);
  const presetPinMatches = APP_CONFIG.cityPresets.filter(
    (p) => p.pinSample === query || p.name.toLowerCase() === query.toLowerCase()
  );

  const params = new URLSearchParams({
    name: query,
    count: '8',
    language: 'en',
    format: 'json',
    countryCode: 'IN'
  });

  const url = `${APP_CONFIG.openMeteoGeocodingUrl}?${params.toString()}`;

  try {
    const res = await fetchWithTimeout(url);
    if (res.status === 429) {
      return {
        results: presetPinMatches,
        error: 'Location search rate limit reached. Please wait a moment or pick a city preset.'
      };
    }
    if (!res.ok) {
      return {
        results: presetPinMatches,
        error: `Location service returned status ${res.status}. You can still pick a preset city.`
      };
    }

    const data = await res.json();
    const apiResults = Array.isArray(data?.results)
      ? data.results.map((item) => ({
          id: `om_${item.id || `${item.latitude}_${item.longitude}`}`,
          name: item.name,
          area: [item.admin2, item.admin1].filter(Boolean).join(', ') || item.country || 'India',
          admin1: item.admin1 || '',
          country: item.country || 'India',
          latitude: Number(item.latitude),
          longitude: Number(item.longitude),
          population: item.population || 0,
          source: 'GeoNames via Open-Meteo'
        }))
      : [];

    // Merge preset PIN match if GeoNames didn't return a 6-digit PIN hit
    const combined = apiResults.length > 0 ? apiResults : presetPinMatches;

    if (combined.length === 0) {
      return {
        results: [],
        error: isPin
          ? `PIN code "${query}" was not found in GeoNames. Try your city or town name (for example, "Jaipur" or "Indore").`
          : `No Indian locations matched "${query}". Check spelling or choose a preset city.`
      };
    }

    return { results: combined, error: null };
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return {
      results: presetPinMatches,
      error: isTimeout
        ? 'Location search timed out. Check your connection or pick a preset city.'
        : 'Unable to reach location search (offline or network blocked). Preset cities still work.'
    };
  }
}

/**
 * One-time browser geolocation with explicit user consent action.
 * Returns approximate coordinates only; never stored unless user saves location.
 */
export function requestOneTimeLocation() {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) {
      resolve({
        location: null,
        error: 'Your browser or device does not support location access. Search by city or PIN instead.'
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lon = Number(pos.coords.longitude.toFixed(4));
        resolve({
          location: {
            id: `gps_${lat}_${lon}`,
            name: 'Current area',
            area: `${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E`,
            admin1: 'Device location',
            country: 'India',
            latitude: lat,
            longitude: lon,
            isDeviceLocation: true
          },
          error: null
        });
      },
      (err) => {
        let message = 'Could not read your device location.';
        if (err.code === 1) {
          message = 'Location permission was declined. You can search for a city or choose a preset instead.';
        } else if (err.code === 2) {
          message = 'Location signal is unavailable right now. Search for your city instead.';
        } else if (err.code === 3) {
          message = 'Location request timed out. Search for your city instead.';
        }
        resolve({ location: null, error: message });
      },
      {
        enableHighAccuracy: false,
        timeout: 8000,
        maximumAge: 300000
      }
    );
  });
}
