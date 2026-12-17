/**
 * Optional zero-dependency local server & secret-key proxy.
 *
 * - Serves static files for the web portal.
 * - Routes /api/air-quality (CPCB via data.gov.in, OpenAQ v3) and
 *   /api/assistant (Google Gemini API) using environment variables so no
 *   API keys are ever placed in browser code.
 *
 * Usage:
 *   node server.js
 *   (Set proxyEnabled: true in src/config.js if using /api/* routes)
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.md': 'text/markdown; charset=utf-8'
};

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

async function handleCpcbProxy(city) {
  const apiKey = process.env.DATA_GOV_IN_API_KEY;
  const resourceId = process.env.DATA_GOV_IN_CPCB_RESOURCE_ID || '3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69';
  if (!apiKey) {
    return { status: 501, body: { error: 'DATA_GOV_IN_API_KEY is not configured on the server.' } };
  }

  const params = new URLSearchParams({
    'api-key': apiKey,
    format: 'json',
    limit: '20'
  });
  if (city) params.set('filters[city]', city);

  const url = `https://api.data.gov.in/resource/${resourceId}?${params.toString()}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    return { status: resp.status, body: { error: `data.gov.in returned HTTP ${resp.status}` } };
  }
  const raw = await resp.json();
  const records = Array.isArray(raw?.records) ? raw.records : [];
  if (records.length === 0) {
    return { status: 404, body: { error: `No CPCB station records found for "${city}".` } };
  }

  // Group pollutants for the first matching station
  const firstStation = records[0].station;
  const stationRecords = records.filter((r) => r.station === firstStation);
  const pollutants = {};

  for (const rec of stationRecords) {
    const id = String(rec.pollutant_id || '').toUpperCase();
    const val = Number(rec.avg_value);
    if (!Number.isFinite(val)) continue;
    if (id === 'PM2.5') pollutants.pm2_5 = { value: val, unit: 'µg/m³', label: 'PM2.5' };
    if (id === 'PM10') pollutants.pm10 = { value: val, unit: 'µg/m³', label: 'PM10' };
    if (id === 'NO2') pollutants.no2 = { value: val, unit: 'µg/m³', label: 'NO₂' };
    if (id === 'OZONE' || id === 'O3') pollutants.o3 = { value: val, unit: 'µg/m³', label: 'O₃' };
  }

  return {
    status: 200,
    body: {
      providerId: 'cpcb',
      provider: 'CPCB via data.gov.in',
      kind: 'measured',
      kindLabel: 'Station measurement',
      location: {
        name: records[0].city || city,
        area: firstStation || 'CPCB Station',
        admin1: records[0].state || '',
        country: 'India',
        latitude: Number(records[0].latitude) || null,
        longitude: Number(records[0].longitude) || null
      },
      observedAt: records[0].last_update || new Date().toISOString(),
      fetchedAt: new Date().toISOString(),
      pollutants,
      units: { pm2_5: 'µg/m³', pm10: 'µg/m³', no2: 'µg/m³', o3: 'µg/m³' },
      aqi: null,
      hourly: [],
      hasHourlySignal: false,
      sourceUrl: 'https://data.gov.in/catalog/real-time-air-quality-index',
      attribution: 'Station readings from CPCB via data.gov.in.',
      notes: 'Live station instrument data; data.gov.in notes that unvalidated live instruments may occasionally show abnormal values.'
    }
  };
}

async function handleOpenAqProxy(lat, lon, city) {
  const apiKey = process.env.OPENAQ_API_KEY;
  if (!apiKey) {
    return { status: 501, body: { error: 'OPENAQ_API_KEY is not configured on the server.' } };
  }

  const url = `https://api.openaq.org/v3/locations?coordinates=${lat},${lon}&radius=15000&limit=3`;
  const resp = await fetch(url, { headers: { 'X-API-Key': apiKey } });
  if (!resp.ok) {
    return { status: resp.status, body: { error: `OpenAQ v3 returned HTTP ${resp.status}` } };
  }
  const raw = await resp.json();
  const loc = Array.isArray(raw?.results) ? raw.results[0] : null;
  if (!loc) {
    return { status: 404, body: { error: 'No OpenAQ v3 monitors found within 15 km.' } };
  }

  const latestResp = await fetch(`https://api.openaq.org/v3/locations/${loc.id}/latest`, {
    headers: { 'X-API-Key': apiKey }
  });
  const latestRaw = latestResp.ok ? await latestResp.json() : { results: [] };
  const pollutants = {};
  for (const m of latestRaw?.results || []) {
    const val = Number(m.value);
    if (!Number.isFinite(val)) continue;
    const param = String(m.sensorsId || m.parameter || '').toLowerCase();
    if (param.includes('pm25')) pollutants.pm2_5 = { value: val, unit: 'µg/m³', label: 'PM2.5' };
    if (param.includes('pm10')) pollutants.pm10 = { value: val, unit: 'µg/m³', label: 'PM10' };
  }

  return {
    status: 200,
    body: {
      providerId: 'openaq',
      provider: `OpenAQ v3 (${loc.name || 'Nearby monitor'})`,
      kind: 'measured',
      kindLabel: 'Station measurement',
      location: {
        name: city || loc.locality || loc.name,
        area: loc.name || 'OpenAQ monitor',
        admin1: '',
        country: loc.country?.name || 'India',
        latitude: loc.coordinates?.latitude ?? Number(lat),
        longitude: loc.coordinates?.longitude ?? Number(lon)
      },
      observedAt: loc.datetimeLast?.utc || new Date().toISOString(),
      fetchedAt: new Date().toISOString(),
      pollutants,
      units: { pm2_5: 'µg/m³', pm10: 'µg/m³' },
      aqi: null,
      hourly: [],
      hasHourlySignal: false,
      sourceUrl: 'https://docs.openaq.org/using-the-api/quick-start',
      attribution: 'Monitor data via OpenAQ v3.',
      notes: 'Community or government station measurement via OpenAQ v3.'
    }
  };
}

async function handleAssistantProxy(reqBody) {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  if (!apiKey) {
    return { status: 501, body: { error: 'GEMINI_API_KEY not configured; use client-side reviewed guidance.' } };
  }

  const prompt = [
    'You are a calm, practical urban air-quality assistant for Indian residents.',
    'Rules: Use ONLY the provided JSON context. Do not invent readings, AQI categories, medical advice, or emissions numbers.',
    'Keep the answer under 90 words in plain English. State clearly if data is modeled or incomplete.',
    `Context: ${JSON.stringify(reqBody.context || {})}`,
    `Profile: ${reqBody.profile || 'general'}`,
    `Question: ${reqBody.question || ''}`
  ].join('\n');

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }]
    })
  });

  if (!resp.ok) {
    return { status: resp.status, body: { error: `Gemini API returned HTTP ${resp.status}` } };
  }

  const data = await resp.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!text) {
    return { status: 502, body: { error: 'Empty response from Gemini API' } };
  }
  return { status: 200, body: { answer: text.trim(), model } };
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://localhost:${PORT}`);

  if (urlObj.pathname === '/api/air-quality' && req.method === 'GET') {
    try {
      const provider = urlObj.searchParams.get('provider');
      const city = urlObj.searchParams.get('city') || '';
      const lat = urlObj.searchParams.get('lat') || '';
      const lon = urlObj.searchParams.get('lon') || '';

      const result = provider === 'cpcb'
        ? await handleCpcbProxy(city)
        : provider === 'openaq'
          ? await handleOpenAqProxy(lat, lon, city)
          : { status: 400, body: { error: 'Unsupported proxy provider.' } };

      return sendJson(res, result.status, result.body);
    } catch (err) {
      return sendJson(res, 500, { error: err.message || 'Server proxy error' });
    }
  }

  if (urlObj.pathname === '/api/assistant' && req.method === 'POST') {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 32768) req.destroy();
    });
    req.on('end', async () => {
      try {
        const parsed = JSON.parse(raw || '{}');
        const result = await handleAssistantProxy(parsed);
        sendJson(res, result.status, result.body);
      } catch (err) {
        sendJson(res, 400, { error: err.message || 'Invalid JSON body' });
      }
    });
    return;
  }

  // Static file serving
  let reqPath = urlObj.pathname === '/' ? '/index.html' : urlObj.pathname;
  const safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, '');
  const fullPath = path.join(ROOT, safePath);

  if (!fullPath.startsWith(ROOT) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }

  const ext = path.extname(fullPath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
  fs.createReadStream(fullPath).pipe(res);
});

server.listen(PORT, () => {
  console.log(`SaafHawa server running at http://localhost:${PORT}`);
});
