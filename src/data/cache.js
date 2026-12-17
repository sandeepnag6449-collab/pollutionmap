import { APP_CONFIG } from '../config.js';

const PREFS_KEY = 'saafhawa_prefs_v1';
const CACHE_PREFIX = 'saafhawa_aq_v1_';

function safeStorageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function loadPreferences() {
  const raw = safeStorageGet(PREFS_KEY);
  const defaults = {
    location: APP_CONFIG.cityPresets[0],
    profile: 'general',
    language: APP_CONFIG.defaultLanguage,
    preferredProvider: 'open-meteo'
  };
  if (!raw) return defaults;
  try {
    const parsed = JSON.parse(raw);
    return {
      location: parsed.location && typeof parsed.location.latitude === 'number'
        ? parsed.location
        : defaults.location,
      profile: parsed.profile || defaults.profile,
      language: parsed.language || defaults.language,
      preferredProvider: parsed.preferredProvider || defaults.preferredProvider
    };
  } catch {
    return defaults;
  }
}

export function savePreferences(prefs) {
  const current = loadPreferences();
  const next = { ...current, ...prefs };
  safeStorageSet(PREFS_KEY, JSON.stringify(next));
  return next;
}

function locationCacheKey(location, provider = 'open-meteo') {
  const lat = Number(location.latitude).toFixed(2);
  const lon = Number(location.longitude).toFixed(2);
  return `${CACHE_PREFIX}${provider}_${lat}_${lon}`;
}

export function saveCachedReading(location, normalizedData) {
  if (!location || !normalizedData) return;
  const key = locationCacheKey(location, normalizedData.providerId || 'open-meteo');
  safeStorageSet(key, JSON.stringify(normalizedData));
}

export function loadCachedReading(location, providerId = 'open-meteo') {
  if (!location) return null;
  const key = locationCacheKey(location, providerId);
  const raw = safeStorageGet(key);
  if (!raw) return null;

  try {
    const parsed = JSON.parse(raw);
    const fetchedMs = Date.parse(parsed.fetchedAt || parsed.observedAt || '');
    if (Number.isNaN(fetchedMs)) return null;

    const ageMs = Date.now() - fetchedMs;
    if (ageMs > APP_CONFIG.maxCacheAgeMs) {
      return null;
    }

    return {
      ...parsed,
      isCached: true,
      isStale: ageMs > APP_CONFIG.cacheTtlMs,
      cacheAgeMinutes: Math.max(0, Math.round(ageMs / 60000))
    };
  } catch {
    return null;
  }
}

export function formatRelativeTime(isoString) {
  if (!isoString) return 'Unknown time';
  const ms = Date.parse(isoString);
  if (Number.isNaN(ms)) return 'Unknown time';

  const diffMin = Math.round((Date.now() - ms) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hr${diffHr === 1 ? '' : 's'} ago`;
  const diffDays = Math.round(diffHr / 24);
  return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
}
