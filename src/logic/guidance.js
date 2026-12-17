import { classifyPm25Level } from '../data/air-quality.js';

function formatHourLabel(isoOrLocal) {
  if (!isoOrLocal) return '';
  const match = String(isoOrLocal).match(/T(\d{2}):(\d{2})/);
  if (!match) return '';
  const hour = Number(match[1]);
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${suffix}`;
}

/**
 * Find the lowest-PM2.5 upcoming daytime window if hourly data has a real signal.
 * Returns null if hourly data is missing or lacks a meaningful spread.
 */
function findClearerWindow(hourly) {
  if (!Array.isArray(hourly) || hourly.length < 6) return null;

  const nowMs = Date.now();
  const upcoming = hourly.filter((h) => {
    const tMs = Date.parse(h.time);
    if (Number.isNaN(tMs)) return false;
    const diffH = (tMs - nowMs) / 3600000;
    const hourMatch = String(h.time).match(/T(\d{2}):/);
    const hr = hourMatch ? Number(hourMatch[1]) : 12;
    return diffH >= -1 && diffH <= 24 && h.pm2_5 !== null && hr >= 7 && hr <= 19;
  });

  if (upcoming.length < 4) return null;

  let minPoint = upcoming[0];
  let maxPoint = upcoming[0];
  for (const pt of upcoming) {
    if (pt.pm2_5 < minPoint.pm2_5) minPoint = pt;
    if (pt.pm2_5 > maxPoint.pm2_5) maxPoint = pt;
  }

  // Only claim a time-specific window if there is at least a 15% or 12 µg/m³ difference
  if (maxPoint.pm2_5 - minPoint.pm2_5 < Math.max(12, maxPoint.pm2_5 * 0.15)) {
    return null;
  }

  return {
    bestTime: formatHourLabel(minPoint.time),
    bestPm25: Math.round(minPoint.pm2_5),
    peakTime: formatHourLabel(maxPoint.time),
    peakPm25: Math.round(maxPoint.pm2_5)
  };
}

/**
 * Build the 4-card Today Plan grounded strictly in returned air data + profile.
 */
export function buildDailyPlan(aqData, profileId = 'general') {
  const pm25 = aqData?.pollutants?.pm2_5?.value ?? null;
  const level = aqData?.level || classifyPm25Level(pm25);
  const hasHourly = Boolean(aqData?.hasHourlySignal);
  const windowInfo = hasHourly ? findClearerWindow(aqData.hourly) : null;
  const isSensitive = profileId === 'sensitive';
  const isExercise = profileId === 'exercise';
  const isCommute = profileId === 'commute';
  const sourceTag = aqData?.kind === 'measured'
    ? `Measured (${aqData.provider})`
    : aqData?.kind === 'sample'
      ? 'Sample demo data'
      : `Modeled estimate (${aqData?.provider || 'Open-Meteo'})`;

  const noHourlyNote =
    'This source does not provide a reliable hour-by-hour spread right now, so this uses general winter timing rather than a specific hour.';

  // 1. Morning
  let morningTitle = 'Ease into the morning indoors';
  let morningAdvice =
    'Keep windows closed during early morning haze and delay outdoor chores until sunlight warms the air.';
  if (pm25 !== null && pm25 <= 60) {
    morningTitle = 'Comfortable morning air';
    morningAdvice = isSensitive
      ? 'Levels are low to satisfactory. Brief morning outdoor time is fine, though keep an eye on local traffic dust.'
      : 'Good conditions for morning errands or opening windows briefly to air out your home.';
  } else if (pm25 !== null && pm25 > 120) {
    morningTitle = 'Skip early outdoor activity';
    morningAdvice = isSensitive
      ? 'Keep children and older adults indoors this morning and close street-facing windows.'
      : 'Winter inversions often trap smoke near the ground early in the day. Wait for midday before stepping out if possible.';
  }

  const morningReason = windowInfo
    ? `${sourceTag}: current PM2.5 is ${Math.round(pm25 ?? 0)} µg/m³ (${level.shortLabel}); forecast peaks around ${windowInfo.peakTime} (~${windowInfo.peakPm25} µg/m³).`
    : `${sourceTag}: PM2.5 is ${pm25 !== null ? `${Math.round(pm25)} µg/m³ (${level.shortLabel})` : 'unavailable'}. ${hasHourly ? '' : noHourlyNote}`;

  // 2. Commute
  let commuteTitle = 'Choose lower-exposure routes';
  let commuteAdvice =
    'Prefer metro, bus, or carpooling over open two-wheelers on busy roads. Keep car ventilation on recirculate in heavy traffic.';
  if (pm25 !== null && pm25 <= 60) {
    commuteTitle = 'Normal commute conditions';
    commuteAdvice = isCommute
      ? 'Air quality is relatively favourable for walking, cycling, or public transit on safe routes.'
      : 'Walking or public transit are good options today with low particle build-up.';
  } else if (pm25 !== null && pm25 > 120) {
    commuteTitle = 'Protect yourself in transit';
    commuteAdvice =
      'If you must commute, use metro or closed-window shared transit when possible, and wear a snug N95/KN95 mask outdoors.';
  }

  const commuteReason = aqData?.pollutants?.no2
    ? `${sourceTag}: PM2.5 is ${pm25 !== null ? Math.round(pm25) : '—'} µg/m³ and NO₂ (traffic-linked gas) is ${Math.round(aqData.pollutants.no2.value)} µg/m³.`
    : `${sourceTag}: based on current PM2.5 (${pm25 !== null ? `${Math.round(pm25)} µg/m³` : 'unavailable'}) and ${profileId} profile.`;

  // 3. Outdoor activity
  let outdoorTitle = 'Keep outdoor exertion light';
  let outdoorAdvice =
    'Prefer gentle walks over intense running, and take breaks if you notice throat irritation.';
  if (pm25 !== null && pm25 <= 60) {
    outdoorTitle = 'Good window for outdoor activity';
    outdoorAdvice = isExercise
      ? 'Conditions support outdoor walks or workouts. Parks away from main roads are still preferable.'
      : 'Safe for normal outdoor play, errands, and brisk walking.';
  } else if (pm25 !== null && pm25 > 120) {
    outdoorTitle = 'Move exercise indoors today';
    outdoorAdvice = isSensitive
      ? 'Avoid outdoor play or exercise for children and older adults today; choose indoor stretching or games.'
      : 'High particle levels mean heavy breathing draws more smoke deep into the lungs. Shift workouts indoors.';
  } else if (windowInfo) {
    outdoorTitle = `Aim for around ${windowInfo.bestTime}`;
    outdoorAdvice = isExercise
      ? `Forecast suggests relatively lower PM2.5 (~${windowInfo.bestPm25} µg/m³) around ${windowInfo.bestTime}. Keep intensity moderate.`
      : `If you need to step out, aim for around ${windowInfo.bestTime} when modeled PM2.5 dips.`;
  }

  const outdoorReason = windowInfo
    ? `${sourceTag}: hourly trend shows a dip around ${windowInfo.bestTime} (~${windowInfo.bestPm25} µg/m³) compared to ${windowInfo.peakTime} (~${windowInfo.peakPm25} µg/m³).`
    : `${sourceTag}: ${pm25 !== null ? `PM2.5 is ${Math.round(pm25)} µg/m³ (${level.shortLabel})` : 'no PM2.5 reading'}. ${noHourlyNote}`;

  // 4. Evening
  let eveningTitle = 'Close up before evening chill';
  let eveningAdvice =
    'As temperatures drop after sunset, smoke and dust settle closer to the ground. Shut windows and avoid burning waste or incense.';
  if (pm25 !== null && pm25 <= 60) {
    eveningTitle = 'Calm evening expected';
    eveningAdvice =
      'Levels are currently low, though winter evenings can still turn smoky near busy roads or local burning.';
  }

  const eveningReason = `${sourceTag}: evening cooling typically reduces air mixing; current band is ${level.shortLabel}.`;

  return [
    { id: 'morning', slot: 'Morning', title: morningTitle, advice: morningAdvice, reason: morningReason },
    { id: 'commute', slot: 'Commute', title: commuteTitle, advice: commuteAdvice, reason: commuteReason },
    { id: 'outdoor', slot: 'Outdoor activity', title: outdoorTitle, advice: outdoorAdvice, reason: outdoorReason },
    { id: 'evening', slot: 'Evening', title: eveningTitle, advice: eveningAdvice, reason: eveningReason }
  ];
}

/**
 * Evidence-aware, low-cost indoor air guidance.
 * Avoids unsupported claims about houseplants or improvised gadgets.
 */
export function getIndoorGuidance(aqData) {
  const pm25 = aqData?.pollutants?.pm2_5?.value ?? null;
  const highPollution = pm25 !== null && pm25 > 90;

  return {
    statusNote: highPollution
      ? `Outdoor PM2.5 is elevated (${Math.round(pm25)} µg/m³, ${aqData?.level?.shortLabel || ''}). Prioritize keeping outdoor smoke out and avoiding indoor smoke sources.`
      : 'Even on clearer days, indoor cooking smoke, incense, and dry sweeping can spike room particle levels.',
    steps: [
      {
        id: 'no-smoke',
        priority: 'High impact · Free',
        title: 'Avoid indoor smoke, incense, and coils',
        detail:
          'Agarbatti, dhoop, mosquito coils, candles, and tobacco release fine particles indoors. Use a kitchen exhaust fan or open a nearby window briefly while frying or tempering.'
      },
      {
        id: 'damp-dust',
        priority: 'High impact · Free',
        title: 'Damp-dust and wet-mop instead of dry sweeping',
        detail:
          'Dry brooms and dusters kick settled PM10 and fine dust back into breathing height. Wipe surfaces with a damp cloth and mop floors with water.'
      },
      {
        id: 'seal-peaks',
        priority: 'High impact · Free',
        title: 'Close windows during morning and evening smog peaks',
        detail:
          'During winter inversions, outdoor smog is often thickest early morning and after sunset. Keep exterior doors and windows closed during those hours.'
      },
      {
        id: 'ventilate-window',
        priority: 'Timing · Free',
        title: 'Cross-ventilate only when outdoor air is clearer',
        detail:
          'If afternoon outdoor air improves (often mid-afternoon when wind picks up), open opposite windows for 15–20 minutes to clear stale indoor CO₂ and cooking fumes.'
      },
      {
        id: 'filtration',
        priority: 'Optional · Paid',
        title: 'True HEPA filtration (optional, if budget allows)',
        detail:
          'A properly sized HEPA air purifier in the bedroom can lower indoor PM2.5 when windows stay closed. Avoid relying on houseplants or unverified improvised devices—studies show plants do not meaningfully remove particles during urban smog.'
      }
    ]
  };
}
