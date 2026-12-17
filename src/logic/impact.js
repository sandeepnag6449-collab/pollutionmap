/**
 * Low-emission travel options & transparent impact estimates.
 *
 * Emission factors are approximate per-passenger-km averages based on
 * India GHG Program / IPCC transport reference ranges (for educational
 * comparison only, not a certified carbon audit).
 */

export const TRAVEL_BASELINES = {
  car_petrol: {
    id: 'car_petrol',
    label: 'Solo petrol car',
    gco2PerKm: 170,
    source: 'India GHG Program / standard mid-size petrol car (~170 g CO₂e/pkm)'
  },
  two_wheeler: {
    id: 'two_wheeler',
    label: 'Solo petrol two-wheeler',
    gco2PerKm: 55,
    source: 'India GHG Program / typical 110–150cc motorcycle/scooter (~55 g CO₂e/pkm)'
  },
  auto_cng: {
    id: 'auto_cng',
    label: 'Solo CNG auto-rickshaw',
    gco2PerKm: 80,
    source: 'Approximate urban CNG three-wheeler occupancy-1 estimate (~80 g CO₂e/pkm)'
  }
};

export const TRAVEL_ALTERNATIVES = [
  {
    id: 'metro',
    name: 'Metro / Suburban rail',
    gco2PerKm: 28,
    exposureNote: 'Enclosed stations/coaches often reduce direct roadside exhaust exposure compared to open vehicles.',
    suitability: 'all'
  },
  {
    id: 'bus',
    name: 'City bus (CNG / Electric)',
    gco2PerKm: 35,
    exposureNote: 'Shares road space efficiently; choose AC/closed-window buses on high-smog days when available.',
    suitability: 'all'
  },
  {
    id: 'carpool',
    name: 'Shared carpool (3+ riders)',
    gco2PerKm: 57,
    exposureNote: 'Splits tailpipe emissions across riders; use cabin air recirculation in heavy traffic.',
    suitability: 'all'
  },
  {
    id: 'walk_cycle',
    name: 'Walking or cycling (short trips)',
    gco2PerKm: 0,
    exposureNote: 'Zero tailpipe emissions, but increases breathing rate outdoors.',
    suitability: 'clear_only'
  }
];

export function evaluateTravelOptions(aqData, baselineId = 'car_petrol', distanceKm = 8) {
  const pm25 = aqData?.pollutants?.pm2_5?.value ?? null;
  const baseline = TRAVEL_BASELINES[baselineId] || TRAVEL_BASELINES.car_petrol;
  const safeDistance = Math.max(1, Math.min(100, Number(distanceKm) || 8));
  const isHighSmog = pm25 !== null && pm25 > 120;
  const isModerateSmog = pm25 !== null && pm25 > 60 && pm25 <= 120;

  const options = TRAVEL_ALTERNATIVES.map((alt) => {
    const savedGrams = Math.max(0, Math.round((baseline.gco2PerKm - alt.gco2PerKm) * safeDistance));
    const savedKg = (savedGrams / 1000).toFixed(2);

    let safetyStatus = 'Recommended';
    let safetyCaveat = '';

    if (alt.suitability === 'clear_only') {
      if (isHighSmog) {
        safetyStatus = 'Use caution / Pause';
        safetyCaveat =
          `PM2.5 is high (${Math.round(pm25)} µg/m³). Heavy breathing outdoors increases particle intake—prefer metro or closed transit today, or wear a snug N95 mask for essential short walks on quiet streets.`;
      } else if (isModerateSmog) {
        safetyStatus = 'Prefer quiet side-streets';
        safetyCaveat =
          `PM2.5 is moderate (${Math.round(pm25)} µg/m³). Choose shaded side lanes away from main arterial traffic and keep pace gentle.`;
      } else {
        safetyStatus = 'Good conditions';
        safetyCaveat = 'Check footpath/lighting safety and avoid busy junctions where possible.';
      }
    }

    return {
      ...alt,
      safetyStatus,
      safetyCaveat,
      estimate: {
        baselineLabel: baseline.label,
        baselineFactor: baseline.gco2PerKm,
        alternativeFactor: alt.gco2PerKm,
        distanceKm: safeDistance,
        savedKg,
        isSavings: savedGrams > 0,
        methodNote: `Approximate estimate: (${baseline.gco2PerKm} − ${alt.gco2PerKm}) g/km × ${safeDistance} km = ${savedKg} kg CO₂e avoided vs. ${baseline.label.toLowerCase()}. Source: ${baseline.source}.`
      }
    };
  });

  return {
    pm25,
    isHighSmog,
    baseline,
    distanceKm: safeDistance,
    options,
    generalCaveat:
      'These figures are approximate per-trip CO₂e estimates for everyday comparison. Actual savings depend on vehicle occupancy, fuel type, congestion, and local grid mix.'
  };
}
