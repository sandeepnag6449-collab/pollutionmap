import { APP_CONFIG } from './config.js';
import { getAirQuality, getSampleWinterSmogData } from './data/air-quality.js';
import { loadPreferences, savePreferences } from './data/cache.js';
import { requestOneTimeLocation, searchLocations } from './data/geocoding.js';
import { askAssistant } from './logic/assistant.js';
import { buildDailyPlan, getIndoorGuidance } from './logic/guidance.js';
import { evaluateTravelOptions } from './logic/impact.js';

const state = {
  prefs: loadPreferences(),
  activeTab: 'today',
  aqData: null,
  aqError: null,
  isLoading: true,
  travelBaseline: 'car_petrol',
  travelDistance: 8
};

const els = {
  profileSelect: document.getElementById('profile-select'),
  activeLocationLabel: document.getElementById('active-location-label'),
  useLocationBtn: document.getElementById('use-location-btn'),
  refreshBtn: document.getElementById('refresh-btn'),
  searchForm: document.getElementById('location-search-form'),
  locationInput: document.getElementById('location-input'),
  searchFeedback: document.getElementById('search-feedback'),
  searchResults: document.getElementById('search-results'),
  presetButtons: document.getElementById('preset-buttons'),
  tabButtons: Array.from(document.querySelectorAll('.tab-btn')),
  panels: {
    today: document.getElementById('panel-today'),
    indoor: document.getElementById('panel-indoor'),
    travel: document.getElementById('panel-travel'),
    about: document.getElementById('panel-about')
  },
  statusBanner: document.getElementById('status-banner'),
  airSummarySection: document.getElementById('air-summary-section'),
  airSummaryContent: document.getElementById('air-summary-content'),
  profileSummaryNote: document.getElementById('profile-summary-note'),
  dailyPlanGrid: document.getElementById('daily-plan-grid'),
  trendSourceNote: document.getElementById('trend-source-note'),
  hourlyTrendContainer: document.getElementById('hourly-trend-container'),
  assistantForm: document.getElementById('assistant-form'),
  assistantInput: document.getElementById('assistant-input'),
  assistantModeBadge: document.getElementById('assistant-mode-badge'),
  assistantResponse: document.getElementById('assistant-response'),
  indoorContent: document.getElementById('indoor-content'),
  travelBaseline: document.getElementById('travel-baseline'),
  travelDistance: document.getElementById('travel-distance'),
  travelContent: document.getElementById('travel-content')
};

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatTimestamp(iso) {
  if (!iso) return 'Unknown';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function renderStatusIcon(tone) {
  if (tone === 'good' || tone === 'satisfactory') {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M8.5 12.5l2.5 2.5 4.5-5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  if (tone === 'moderate') {
    return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2"/><path d="M12 8v5M12 16h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  }
  return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3L2.5 20h19L12 3z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 9v5M12 17h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
}

function renderPresets() {
  const activeId = state.prefs.location?.id;
  els.presetButtons.innerHTML = APP_CONFIG.cityPresets
    .map(
      (city) => `
      <button
        type="button"
        class="chip-btn ${city.id === activeId ? 'is-active' : ''}"
        data-preset-id="${escapeHtml(city.id)}"
      >${escapeHtml(city.name)}</button>
    `
    )
    .join('');
}

function renderLocationHeader() {
  const loc = state.prefs.location;
  const sub = [loc?.area, loc?.admin1].filter(Boolean).join(' · ');
  els.activeLocationLabel.textContent = sub ? `${loc.name} — ${sub}` : loc?.name || 'Select a city';
}

function renderStatusBanner() {
  const err = state.aqError;
  const aq = state.aqData;

  if (!err && !aq?.isCached && aq?.kind !== 'sample') {
    els.statusBanner.hidden = true;
    els.statusBanner.innerHTML = '';
    return;
  }

  let message = '';
  let showSampleBtn = false;

  if (aq?.kind === 'sample') {
    message = 'Showing built-in SAMPLE winter smog data for offline demonstration. These are not live readings.';
  } else if (err && aq?.isCached) {
    message = `${err}`;
  } else if (err && !aq) {
    message = `${err}`;
    showSampleBtn = true;
  } else if (aq?.isCached) {
    message = `Showing locally cached reading (${aq.cacheAgeMinutes} min old${aq.isStale ? ', stale' : ''}). Click Refresh for latest data.`;
  }

  els.statusBanner.hidden = false;
  els.statusBanner.innerHTML = `
    <span>${escapeHtml(message)}</span>
    <div class="location-actions-inline">
      <button type="button" id="banner-retry-btn" class="btn btn-secondary btn-sm">Retry live</button>
      ${showSampleBtn ? '<button type="button" id="load-sample-btn" class="btn btn-secondary btn-sm">Load sample demo data</button>' : ''}
    </div>
  `;

  document.getElementById('banner-retry-btn')?.addEventListener('click', () => loadAirData(true));
  document.getElementById('load-sample-btn')?.addEventListener('click', () => {
    state.aqData = getSampleWinterSmogData(state.prefs.location);
    state.aqError = null;
    state.isLoading = false;
    renderAll();
  });
}

function renderAirSummary() {
  if (state.isLoading) {
    els.airSummaryContent.innerHTML = `
      <h2 id="air-status-heading" class="sr-only">Loading air quality</h2>
      <div class="skeleton skeleton-lg" aria-hidden="true"></div>
      <div class="skeleton" aria-hidden="true"></div>
      <div class="skeleton" style="width: 75%" aria-hidden="true"></div>
      <p class="helper-text">Fetching latest air quality for ${escapeHtml(state.prefs.location?.name)}...</p>
    `;
    return;
  }

  const aq = state.aqData;
  if (!aq) {
    els.airSummaryContent.innerHTML = `
      <h2 id="air-status-heading" class="card-title">Air-quality data unavailable</h2>
      <p>We could not load live readings or find a recent cached reading for ${escapeHtml(state.prefs.location?.name)}.</p>
      <p class="helper-text">You can retry above, switch to another city preset, or still review the Indoor air and Travel guides.</p>
    `;
    return;
  }

  const kindBadgeClass =
    aq.kind === 'measured' ? 'badge-measured' : aq.kind === 'sample' ? 'badge-sample' : 'badge-modeled';

  const pollutantEntries = Object.values(aq.pollutants || {});
  const pollutantCards = pollutantEntries.length > 0
    ? pollutantEntries
        .map(
          (p) => `
          <div class="pollutant-box">
            <div class="pollutant-name">${escapeHtml(p.label)}</div>
            <div class="pollutant-value">${escapeHtml(Math.round(p.value))} <span class="pollutant-unit">${escapeHtml(p.unit)}</span></div>
          </div>
        `
        )
        .join('')
    : '<p class="helper-text">No individual pollutant values were returned by this source.</p>';

  const aqiNote = aq.aqi
    ? `<p class="helper-text">${escapeHtml(aq.aqi.scale)}: <strong>${escapeHtml(aq.aqi.value)}</strong> (${escapeHtml(aq.aqi.note)})</p>`
    : '';

  els.airSummaryContent.innerHTML = `
    <div class="air-header">
      <div>
        <h2 id="air-status-heading" class="section-eyebrow">Current air status · ${escapeHtml(aq.location?.name)}</h2>
        <div class="level-pill tone-${escapeHtml(aq.level.tone)}">
          ${renderStatusIcon(aq.level.tone)}
          <span>PM2.5 Level: ${escapeHtml(aq.level.label)}</span>
        </div>
      </div>
      <div class="air-badges">
        <span class="badge ${kindBadgeClass}">${escapeHtml(aq.kindLabel)}</span>
        ${aq.isCached ? `<span class="badge ${aq.isStale ? 'badge-stale' : 'badge-neutral'}">${aq.isStale ? 'Cached · Stale' : 'Cached'}</span>` : ''}
      </div>
    </div>

    <p class="air-meaning"><strong>What this means:</strong> ${escapeHtml(aq.level.summary)}</p>

    <div class="pollutant-grid" aria-label="Available pollutant concentrations">
      ${pollutantCards}
    </div>
    ${aqiNote}

    <div class="source-meta">
      <div><strong>Source:</strong> ${escapeHtml(aq.provider)} · <strong>Area:</strong> ${escapeHtml(aq.location?.area || 'Approximate')}</div>
      <div><strong>Time:</strong> ${escapeHtml(formatTimestamp(aq.observedAt))} · <strong>Freshness:</strong> ${escapeHtml(aq.freshnessLabel)}</div>
      <div>${escapeHtml(aq.notes)}</div>
      <div><em>Informational only, not medical advice.</em></div>
    </div>
  `;
}

function renderHourlyTrend() {
  const aq = state.aqData;
  if (state.isLoading) {
    els.trendSourceNote.textContent = 'Loading...';
    els.hourlyTrendContainer.innerHTML = '<div class="skeleton" aria-hidden="true"></div>';
    return;
  }

  if (!aq || !Array.isArray(aq.hourly) || aq.hourly.length < 4) {
    els.trendSourceNote.textContent = 'Unavailable';
    els.hourlyTrendContainer.innerHTML =
      '<p class="helper-text">Hourly trend data is not available from the current source. Guidance uses general winter timing.</p>';
    return;
  }

  const points = aq.hourly.filter((h) => typeof h.pm2_5 === 'number');
  if (points.length < 4) {
    els.trendSourceNote.textContent = 'Insufficient points';
    els.hourlyTrendContainer.innerHTML =
      '<p class="helper-text">Not enough hourly PM2.5 points to plot a reliable trend.</p>';
    return;
  }

  els.trendSourceNote.textContent = aq.kind === 'measured' ? 'Measured history' : aq.kind === 'sample' ? 'Sample curve' : 'Model forecast';

  const width = 640;
  const height = 150;
  const padX = 28;
  const padY = 18;
  const maxVal = Math.max(60, ...points.map((p) => p.pm2_5));
  const minVal = Math.min(...points.map((p) => p.pm2_5));

  const coords = points.map((p, idx) => {
    const x = padX + (idx / (points.length - 1)) * (width - padX * 2);
    const y = height - padY - (p.pm2_5 / maxVal) * (height - padY * 2);
    return { x: x.toFixed(1), y: y.toFixed(1), val: Math.round(p.pm2_5), time: p.time };
  });

  const polyline = coords.map((c) => `${c.x},${c.y}`).join(' ');
  const firstTime = points[0].time.slice(11, 16);
  const midTime = points[Math.floor(points.length / 2)].time.slice(11, 16);
  const lastTime = points[points.length - 1].time.slice(11, 16);

  els.hourlyTrendContainer.innerHTML = `
    <svg class="trend-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="PM2.5 hourly trend from ${Math.round(minVal)} to ${Math.round(maxVal)} micrograms per cubic meter">
      <line x1="${padX}" y1="${height - padY}" x2="${width - padX}" y2="${height - padY}" stroke="#d5cec0" stroke-width="1"/>
      <polyline fill="none" stroke="#1b5e55" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" points="${polyline}"/>
      <text x="${padX}" y="14" font-size="11" fill="#4b5752">Peak ~${Math.round(maxVal)} µg/m³</text>
      <text x="${padX}" y="${height - 3}" font-size="11" fill="#4b5752">${escapeHtml(firstTime)}</text>
      <text x="${width / 2 - 14}" y="${height - 3}" font-size="11" fill="#4b5752">${escapeHtml(midTime)}</text>
      <text x="${width - padX - 32}" y="${height - 3}" font-size="11" fill="#4b5752">${escapeHtml(lastTime)}</text>
    </svg>
    <p class="trend-caption">
      Summary: PM2.5 ranges between <strong>${Math.round(minVal)}</strong> and <strong>${Math.round(maxVal)} µg/m³</strong> across this window.
    </p>
  `;
}

function renderTodayPlan() {
  const profileObj = APP_CONFIG.profiles.find((p) => p.id === state.prefs.profile) || APP_CONFIG.profiles[0];
  els.profileSummaryNote.textContent = `Tailored for: ${profileObj.label} — ${profileObj.description}`;

  const plan = buildDailyPlan(state.aqData, state.prefs.profile);
  els.dailyPlanGrid.innerHTML = plan
    .map(
      (item) => `
      <article class="card">
        <div class="plan-slot">${escapeHtml(item.slot)}</div>
        <h3 class="card-title">${escapeHtml(item.title)}</h3>
        <p>${escapeHtml(item.advice)}</p>
        <p class="plan-reason"><strong>Why:</strong> ${escapeHtml(item.reason)}</p>
      </article>
    `
    )
    .join('');
}

function renderIndoor() {
  const indoor = getIndoorGuidance(state.aqData);
  els.indoorContent.innerHTML = `
    <div class="card" style="margin-bottom: 12px;">
      <strong>Current context:</strong> ${escapeHtml(indoor.statusNote)}
    </div>
    <div class="indoor-grid">
      ${indoor.steps
        .map(
          (step) => `
          <article class="card">
            <div class="plan-slot">${escapeHtml(step.priority)}</div>
            <h3 class="card-title">${escapeHtml(step.title)}</h3>
            <p>${escapeHtml(step.detail)}</p>
          </article>
        `
        )
        .join('')}
    </div>
  `;
}

function renderTravel() {
  const evalResult = evaluateTravelOptions(state.aqData, state.travelBaseline, state.travelDistance);
  els.travelContent.innerHTML = `
    <div class="travel-grid">
      ${evalResult.options
        .map(
          (opt) => `
          <article class="card">
            <div class="plan-slot">${escapeHtml(opt.safetyStatus)}</div>
            <h3 class="card-title">${escapeHtml(opt.name)}</h3>
            <p>${escapeHtml(opt.exposureNote)}</p>
            ${opt.safetyCaveat ? `<p class="helper-text"><strong>Air-quality note:</strong> ${escapeHtml(opt.safetyCaveat)}</p>` : ''}
            <div class="impact-box">
              <strong>Estimated emissions difference:</strong>
              ${opt.estimate.isSavings
                ? `~${escapeHtml(opt.estimate.savedKg)} kg CO₂e avoided per ${escapeHtml(opt.estimate.distanceKm)} km trip`
                : 'No CO₂e reduction vs. selected baseline'}
              <div class="helper-text">${escapeHtml(opt.estimate.methodNote)}</div>
            </div>
          </article>
        `
        )
        .join('')}
    </div>
    <p class="helper-text" style="margin-top: 10px;">${escapeHtml(evalResult.generalCaveat)}</p>
  `;
}

function renderAll() {
  els.profileSelect.value = state.prefs.profile;
  renderLocationHeader();
  renderPresets();
  renderStatusBanner();
  renderAirSummary();
  renderTodayPlan();
  renderHourlyTrend();
  renderIndoor();
  renderTravel();
}

async function loadAirData(forceRefresh = false) {
  state.isLoading = true;
  renderAirSummary();
  renderHourlyTrend();

  const { data, error } = await getAirQuality(
    state.prefs.location,
    state.prefs.preferredProvider || 'open-meteo',
    { forceRefresh }
  );

  state.aqData = data;
  state.aqError = error;
  state.isLoading = false;
  renderAll();
}

function selectLocation(location) {
  state.prefs = savePreferences({ location });
  els.searchResults.hidden = true;
  els.searchResults.innerHTML = '';
  els.searchFeedback.textContent = `Selected ${location.name}. Saved locally.`;
  loadAirData(false);
}

function switchTab(tabId) {
  state.activeTab = tabId;
  els.tabButtons.forEach((btn) => {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  Object.entries(els.panels).forEach(([id, panel]) => {
    panel.hidden = id !== tabId;
  });

  // Keep summary visible on Today/Indoor/Travel; hide on About data for clarity
  els.airSummarySection.hidden = tabId === 'about';
}

async function handleSearch(e) {
  e.preventDefault();
  const query = els.locationInput.value;
  els.searchFeedback.textContent = 'Searching...';
  els.searchResults.hidden = true;

  const { results, error } = await searchLocations(query);
  els.searchFeedback.textContent = error || (results.length ? `Found ${results.length} location(s). Choose one below:` : '');

  if (results.length > 0) {
    els.searchResults.hidden = false;
    els.searchResults.innerHTML = results
      .map(
        (loc, idx) => `
        <li>
          <button type="button" class="search-result-btn" data-result-idx="${idx}">
            <span><strong>${escapeHtml(loc.name)}</strong> — ${escapeHtml(loc.area)}</span>
            <span class="badge badge-neutral">Select</span>
          </button>
        </li>
      `
      )
      .join('');

    els.searchResults.querySelectorAll('.search-result-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = results[Number(btn.dataset.resultIdx)];
        if (chosen) selectLocation(chosen);
      });
    });
  }
}

async function handleAssistantSubmit(questionText) {
  els.assistantResponse.hidden = false;
  els.assistantResponse.innerHTML = '<p>Checking current air data and guidance...</p>';

  const res = await askAssistant(questionText, state.aqData, state.prefs.profile);
  els.assistantModeBadge.textContent = res.modeLabel;
  els.assistantResponse.innerHTML = `
    <p>${escapeHtml(res.answer)}</p>
    <p class="assistant-meta"><strong>Based on:</strong> ${escapeHtml(res.basedOn)}</p>
    <p class="assistant-meta">${escapeHtml(res.caveat)}</p>
  `;
}

function bindEvents() {
  els.profileSelect.addEventListener('change', (e) => {
    state.prefs = savePreferences({ profile: e.target.value });
    renderTodayPlan();
  });

  els.refreshBtn.addEventListener('click', () => loadAirData(true));

  els.useLocationBtn.addEventListener('click', async () => {
    els.searchFeedback.textContent = 'Requesting one-time device location...';
    const { location, error } = await requestOneTimeLocation();
    if (error) {
      els.searchFeedback.textContent = error;
      return;
    }
    if (location) selectLocation(location);
  });

  els.searchForm.addEventListener('submit', handleSearch);

  els.presetButtons.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset-id]');
    if (!btn) return;
    const preset = APP_CONFIG.cityPresets.find((c) => c.id === btn.dataset.presetId);
    if (preset) selectLocation(preset);
  });

  els.tabButtons.forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  els.travelBaseline.addEventListener('change', (e) => {
    state.travelBaseline = e.target.value;
    renderTravel();
  });

  els.travelDistance.addEventListener('input', (e) => {
    state.travelDistance = e.target.value;
    renderTravel();
  });

  els.assistantForm.addEventListener('submit', (e) => {
    e.preventDefault();
    handleAssistantSubmit(els.assistantInput.value);
  });

  document.querySelectorAll('.assistant-prompts [data-question]').forEach((btn) => {
    btn.addEventListener('click', () => {
      els.assistantInput.value = btn.dataset.question;
      handleAssistantSubmit(btn.dataset.question);
    });
  });
}

bindEvents();
renderAll();
loadAirData(false);
