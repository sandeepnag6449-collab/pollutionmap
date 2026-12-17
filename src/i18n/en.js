/**
 * Plain-English UI strings.
 * Structured as a flat/grouped dictionary so adding Hindi (e.g. src/i18n/hi.js)
 * requires only translating these keys without touching UI components.
 */
export const EN_STRINGS = {
  appTitle: 'SaafHawa',
  appSubtitle: 'Urban Air Quality Assistant · Winter Smog Guide',
  skipToMain: 'Skip to main content',
  disclaimerBanner:
    'Informational guidance only — not medical advice. If you experience breathing difficulty, chest tightness, or persistent cough, consult a qualified doctor.',
  tabs: {
    today: 'Today',
    indoor: 'Indoor air',
    travel: 'Travel',
    about: 'About data'
  },
  location: {
    searchLabel: 'Search Indian city or PIN code',
    searchPlaceholder: 'e.g. Lucknow, Jaipur, or 110001',
    searchButton: 'Search',
    useLocationButton: 'Use my location',
    locationConsentNote:
      'One-time device location is used only to look up nearby air quality and is not sent to any third-party account.',
    presetsLabel: 'Quick Indian cities',
    savePreference: 'Saved locally'
  },
  status: {
    modeledBadge: 'Model-based estimate',
    measuredBadge: 'Station measurement',
    sampleBadge: 'Sample demo data (not live)',
    cachedBadge: 'Cached',
    staleBadge: 'Stale',
    refreshButton: 'Refresh'
  }
};
