import { APP_CONFIG } from '../config.js';
import { buildDailyPlan, getIndoorGuidance } from './guidance.js';

function buildBasedOnSummary(aqData, profileId) {
  if (!aqData) {
    return 'No air-quality reading is currently loaded. Answers use general winter air-quality guidance only.';
  }
  const pm25 = aqData.pollutants?.pm2_5
    ? `PM2.5 ${Math.round(aqData.pollutants.pm2_5.value)} ${aqData.pollutants.pm2_5.unit}`
    : 'PM2.5 unavailable';
  const pm10 = aqData.pollutants?.pm10
    ? `PM10 ${Math.round(aqData.pollutants.pm10.value)} ${aqData.pollutants.pm10.unit}`
    : 'PM10 unavailable';
  const kindText = aqData.kind === 'measured'
    ? 'measured station reading'
    : aqData.kind === 'sample'
      ? 'sample demo data (not live)'
      : 'modeled estimate';
  const cacheText = aqData.isCached ? ' · cached' : '';
  return `${aqData.location?.name || 'Selected area'} · ${aqData.provider} (${kindText}${cacheText}) · ${pm25}, ${pm10} · Profile: ${profileId}`;
}

/**
 * Deterministic, reviewed fallback Q&A when no GenAI model is configured,
 * offline, or out of quota. Never invents readings or medical advice.
 */
function deterministicAnswer(question, aqData, profileId) {
  const q = String(question || '').toLowerCase();
  const basedOn = buildBasedOnSummary(aqData, profileId);

  if (!aqData) {
    return {
      mode: 'rules',
      modeLabel: 'Reviewed guidance (no live data loaded)',
      answer:
        'Live air-quality data is not loaded right now, so I cannot give a location-specific reading. In general during winter smog: keep indoor smoke (incense, coils, open cooking smoke) low, damp-dust instead of dry sweeping, and prefer enclosed public transit over open two-wheelers during morning/evening haze. Refresh or select a city above to see current data.',
      basedOn,
      caveat: 'Informational guidance only, not medical advice.'
    };
  }

  const pm25 = aqData.pollutants?.pm2_5?.value ?? null;
  const level = aqData.level?.shortLabel || 'Unknown';
  const plan = buildDailyPlan(aqData, profileId);
  const indoor = getIndoorGuidance(aqData);
  const incompleteNote = pm25 === null
    ? ' Note: PM2.5 is missing from this source, so guidance is general.'
    : '';

  let answer = '';

  if (q.includes('window') || q.includes('ventilat') || q.includes('indoor') || q.includes('incense') || q.includes('plant')) {
    const sealStep = indoor.steps[2];
    const ventStep = indoor.steps[3];
    answer = `${indoor.statusNote} ${sealStep.title}: ${sealStep.detail} ${ventStep.title}: ${ventStep.detail} (Note: houseplants do not meaningfully clean indoor smog particles.)`;
  } else if (q.includes('walk') || q.includes('run') || q.includes('jog') || q.includes('exercise') || q.includes('outside') || q.includes('outdoor')) {
    const outdoorCard = plan.find((c) => c.id === 'outdoor');
    answer = `${outdoorCard.title}. ${outdoorCard.advice} (${outdoorCard.reason})`;
  } else if (q.includes('commute') || q.includes('travel') || q.includes('bus') || q.includes('metro') || q.includes('car') || q.includes('bike')) {
    const commuteCard = plan.find((c) => c.id === 'commute');
    answer = `${commuteCard.title}. ${commuteCard.advice} (${commuteCard.reason})`;
  } else if (q.includes('cpcb') || q.includes('station') || q.includes('source') || q.includes('accurate') || q.includes('model')) {
    answer = `Current data is from ${aqData.provider} and is labeled "${aqData.kindLabel}". ${aqData.notes} It is not a substitute for an official local CPCB monitoring station.`;
  } else if (q.includes('pm2.5') || q.includes('pm10') || q.includes('mean') || q.includes('no2')) {
    answer = `PM2.5 refers to fine particles (2.5 microns or smaller) that can reach deep into the airways, while PM10 includes coarser road and construction dust. For ${aqData.location?.name}, current PM2.5 is ${pm25 !== null ? `${Math.round(pm25)} µg/m³ (${level})` : 'unavailable'}. ${aqData.level?.summary || ''}`;
  } else {
    const outdoorCard = plan.find((c) => c.id === 'outdoor');
    const morningCard = plan.find((c) => c.id === 'morning');
    answer = `For ${aqData.location?.name}, PM2.5 is ${pm25 !== null ? `${Math.round(pm25)} µg/m³ (${level})` : 'unavailable'}. ${morningCard.advice} For outdoor time: ${outdoorCard.advice}`;
  }

  return {
    mode: 'rules',
    modeLabel: 'Reviewed guidance (offline/rule-based)',
    answer: `${answer}${incompleteNote}`,
    basedOn,
    caveat: 'Informational guidance only, not medical advice. Consult a doctor for breathing symptoms.'
  };
}

/**
 * Ask the assistant a plain-language question.
 * Uses server-side GenAI proxy only when enabled and reachable; otherwise
 * falls back cleanly to deterministic reviewed guidance.
 */
export async function askAssistant(question, aqData, profileId = 'general') {
  const trimmed = String(question || '').trim();
  if (!trimmed) {
    return {
      mode: 'rules',
      modeLabel: 'Prompt needed',
      answer: 'Type a question such as "When is outdoor air clearest today?" or "Should I open windows?"',
      basedOn: buildBasedOnSummary(aqData, profileId),
      caveat: 'Informational guidance only, not medical advice.'
    };
  }

  if (!APP_CONFIG.proxyEnabled || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
    return deterministicAnswer(trimmed, aqData, profileId);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), APP_CONFIG.requestTimeoutMs);

    const payload = {
      question: trimmed,
      profile: profileId,
      context: aqData
        ? {
            locationName: aqData.location?.name,
            provider: aqData.provider,
            kind: aqData.kind,
            observedAt: aqData.observedAt,
            pollutants: aqData.pollutants,
            levelLabel: aqData.level?.shortLabel,
            hasHourlySignal: aqData.hasHourlySignal
          }
        : null
    };

    const res = await fetch(`${APP_CONFIG.proxyBaseUrl}/assistant`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    clearTimeout(timer);

    if (!res.ok) {
      return deterministicAnswer(trimmed, aqData, profileId);
    }

    const body = await res.json();
    if (!body || !body.answer) {
      return deterministicAnswer(trimmed, aqData, profileId);
    }

    return {
      mode: 'genai',
      modeLabel: `AI-rephrased (${body.model || 'Gemini'})`,
      answer: body.answer,
      basedOn: buildBasedOnSummary(aqData, profileId),
      caveat: 'AI-assisted summary grounded in current app data. Informational only, not medical advice.'
    };
  } catch {
    return deterministicAnswer(trimmed, aqData, profileId);
  }
}
