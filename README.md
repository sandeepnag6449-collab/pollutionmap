# SaafHawa — GenAI Urban Air Quality Assistant

A mobile-first, zero-dependency web portal helping Indian residents, commuters, and families make calm, practical daily decisions during winter smog.

## Features

- **Location selection:** Indian city/PIN search (Open-Meteo Geocoding / GeoNames), quick Indian city presets, optional one-time device location, and local preference saving.
- **Source-aware dashboard:** Clearly distinguishes **model-based estimates** (Open-Meteo + CAMS) from **measured station readings** (optional CPCB / OpenAQ v3) and **sample demo data**.
- **Today plan:** Actionable morning, commute, outdoor activity, and evening guidance tailored to household profile (`general`, `commute`, `exercise`, `sensitive`), with explicit reasoning tied to the returned data.
- **Ask the assistant:** Optional plain-language Q&A backed by a server-side Gemini proxy when configured, or reviewed deterministic guidance offline / without a key.
- **Indoor air & Travel:** Evidence-aware, low-cost indoor steps and lower-emission travel options with transparent per-trip CO₂e assumptions.
- **Resilient & accessible:** Local caching with stale indicators, loading skeletons, retry & sample fallbacks, semantic HTML, keyboard navigation, and reduced-motion support.

## Quick Start (Static / Keyless Default)

No build step or `npm install` is required. Serve the repository root with any static HTTP server:

```bash
# Using Python 3
python -m http.server 8080

# Or using Node.js (also supports optional /api/* proxy routes)
node server.js
```

Then open `http://localhost:8080` (or `http://localhost:3000` for `node server.js`).

## Optional Server-Side Providers (CPCB, OpenAQ v3, Gemini)

1. Copy `.env.example` to `.env` and set any optional keys (`DATA_GOV_IN_API_KEY`, `OPENAQ_API_KEY`, `GEMINI_API_KEY`).
2. Set `proxyEnabled: true` in `src/config.js`.
3. Run `node server.js` (Node 18+ required for built-in `fetch`).

Never place API keys in `src/` or commit `.env`.

## Deployment

- **Keyless default:** Deploy the repository as a static site on GitHub Pages, Cloudflare Pages, Netlify, or Vercel.
- **With optional keys:** Deploy `server.js` (or adapt `handleCpcbProxy`, `handleOpenAqProxy`, and `handleAssistantProxy` to serverless functions) with environment variables configured in your host.

## Repository Size Check

To verify the tracked source stays well under the 1 MiB (1,048,576 bytes) budget:

```powershell
# PowerShell (Windows)
(Get-ChildItem -Recurse -File | Where-Object { $_.FullName -notmatch '\\\.git\\' } | Measure-Object -Property Length -Sum).Sum
```

```bash
# POSIX / Git Bash
git ls-files -z | xargs -0 wc -c | tail -n 1
```
