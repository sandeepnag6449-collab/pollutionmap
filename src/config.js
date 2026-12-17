/**
 * Central configuration for the GenAI Urban Air Quality Assistant.
 *
 * The default path uses keyless, non-commercial Open-Meteo endpoints so the app
 * runs as a static site without any API keys. Optional secret-key providers
 * (CPCB via data.gov.in, OpenAQ v3, and Gemini API) are routed through a
 * server-side proxy when enabled.
 */

export const APP_CONFIG = {
  appName: 'SaafHawa — Urban Air Quality Assistant',
  version: '0.1.0',
  defaultLanguage: 'en',

  // Request & cache behavior
  requestTimeoutMs: 10000,
  cacheTtlMs: 30 * 60 * 1000, // 30 minutes before marked stale
  maxCacheAgeMs: 24 * 60 * 60 * 1000, // Keep cached fallback up to 24 hours

  // Keyless default APIs
  openMeteoAirQualityUrl: 'https://air-quality-api.open-meteo.com/v1/air-quality',
  openMeteoGeocodingUrl: 'https://geocoding-api.open-meteo.com/v1/search',

  // Optional server-side proxy endpoints (used only if proxyEnabled is true)
  // Set proxyEnabled: true when running `node server.js` or deploying with /api/* functions
  proxyEnabled: false,
  proxyBaseUrl: '/api',

  // City presets for quick access and resilience if geocoding fails
  cityPresets: [
    {
      id: 'delhi',
      name: 'New Delhi',
      area: 'Delhi NCR',
      admin1: 'Delhi',
      country: 'India',
      latitude: 28.6139,
      longitude: 77.209,
      pinSample: '110001'
    },
    {
      id: 'lucknow',
      name: 'Lucknow',
      area: 'Gomti Nagar / Central',
      admin1: 'Uttar Pradesh',
      country: 'India',
      latitude: 26.8467,
      longitude: 80.9462,
      pinSample: '226001'
    },
    {
      id: 'patna',
      name: 'Patna',
      area: 'Patna Urban',
      admin1: 'Bihar',
      country: 'India',
      latitude: 25.5941,
      longitude: 85.1376,
      pinSample: '800001'
    },
    {
      id: 'mumbai',
      name: 'Mumbai',
      area: 'South & Central Mumbai',
      admin1: 'Maharashtra',
      country: 'India',
      latitude: 19.076,
      longitude: 72.8777,
      pinSample: '400001'
    },
    {
      id: 'bengaluru',
      name: 'Bengaluru',
      area: 'Bengaluru Urban',
      admin1: 'Karnataka',
      country: 'India',
      latitude: 12.9716,
      longitude: 77.5946,
      pinSample: '560001'
    },
    {
      id: 'kolkata',
      name: 'Kolkata',
      area: 'Kolkata Metro',
      admin1: 'West Bengal',
      country: 'India',
      latitude: 22.5726,
      longitude: 88.3639,
      pinSample: '700001'
    }
  ],

  // User profiles for tailored daily guidance
  profiles: [
    {
      id: 'general',
      label: 'General household',
      description: 'Everyday planning for home ventilation, errands, and comfort.'
    },
    {
      id: 'commute',
      label: 'Daily commuter',
      description: 'Focus on peak traffic windows, transit choices, and travel exposure.'
    },
    {
      id: 'exercise',
      label: 'Outdoor exercise',
      description: 'Planning walks, runs, or outdoor sports when air is relatively clearer.'
    },
    {
      id: 'sensitive',
      label: 'Child or older adult at home',
      description: 'Extra-cautious thresholds for children, older adults, or sensitive households.'
    }
  ]
};
