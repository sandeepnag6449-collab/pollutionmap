# Data Sources & Provider Architecture

SaafHawa normalizes all air-quality providers into a single shape inside `src/data/air-quality.js` so the UI always knows whether a reading is **modeled**, **measured**, or **sample** data.

## 1. Open-Meteo Air Quality API (Default, Keyless)

- **Endpoint:** `https://air-quality-api.open-meteo.com/v1/air-quality`
- **Docs:** https://open-meteo.com/en/docs/air-quality-api
- **Kind:** `modeled` (Model-based estimate — Copernicus Atmosphere Monitoring Service / CAMS global model, ~40 km grid)
- **Fields requested:** `pm10`, `pm2_5`, `nitrogen_dioxide`, `ozone`, `european_aqi` (`current` + 2-day `hourly`)
- **Units:** `µg/m³` for pollutants; provider `european_aqi` index
- **Limitations:** Non-commercial free tier; regional grid estimates do not capture hyper-local roadside or biomass-burning spikes. **Never labeled as a CPCB station measurement.**
- **Required Attribution:** Open-Meteo & Copernicus Atmosphere Monitoring Service (CAMS).

## 2. Open-Meteo Geocoding API (Default, Keyless)

- **Endpoint:** `https://geocoding-api.open-meteo.com/v1/search`
- **Docs:** https://open-meteo.com/en/docs/geocoding-api
- **Behavior:** User-triggered only (never fires per keystroke); filters `countryCode=IN` first.
- **Limitations:** Some 6-digit Indian PIN codes are not indexed in GeoNames; the app includes sample PINs for major presets and prompts users to search by city/town name if a PIN is not found.
- **Required Attribution:** GeoNames (https://www.geonames.org/).

## 3. CPCB Real-Time AQI via data.gov.in (Optional, Key Required)

- **Catalog:** https://data.gov.in/catalog/real-time-air-quality-index
- **Key setup:** Register at https://data.gov.in/help and set `DATA_GOV_IN_API_KEY` in your server environment.
- **Kind:** `measured` (Station measurement)
- **Limitations:** Live instrument feeds can occasionally contain abnormal or delayed values; routed strictly through `server.js` (`/api/air-quality?provider=cpcb`).

## 4. OpenAQ API v3 (Optional, Key Required)

- **Docs:** https://docs.openaq.org/using-the-api/quick-start
- **Key setup:** Set `OPENAQ_API_KEY` in your server environment.
- **Kind:** `measured` (Station measurement)
- **Limitations:** Sensor coverage varies by Indian city; `server.js` queries within a 15 km radius and preserves station name, timestamp, and units without substituting for CPCB or modeled data.

## 5. Google Gemini API (Optional, Key Required)

- **Docs & Pricing:** https://ai.google.dev/gemini-api/docs/pricing
- **Key setup:** Set `GEMINI_API_KEY` (and optional `GEMINI_MODEL`) in your server environment.
- **Behavior:** Called only via `POST /api/assistant` on `server.js` with the current normalized air-quality context. If unconfigured, offline, or out of quota, the app automatically falls back to reviewed deterministic guidance in `src/logic/assistant.js`.

## Adding a New Provider Adapter

1. Add a server-side proxy handler in `server.js` if the provider requires an API key.
2. Return the normalized shape from `src/data/air-quality.js`:
   - `providerId`, `provider`, `kind` (`'measured'` or `'modeled'`), `kindLabel`
   - `location` (`name`, `area`, `admin1`, `country`, `latitude`, `longitude`)
   - `observedAt`, `fetchedAt`, `freshnessLabel`
   - `pollutants` (`pm2_5`, `pm10`, `no2`, `o3` with `{ value, unit, label }`)
   - `hourly` (array of `{ time, pm2_5, pm10, no2, o3, aqi }`), `hasHourlySignal`
   - `sourceUrl`, `attribution`, `notes`
3. Never silently substitute one provider's data under another provider's label.
