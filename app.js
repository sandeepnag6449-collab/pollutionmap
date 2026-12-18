(function () {
  const state = {
    lang: "en",
    activeView: "report",
    complaints: window.CIVIC_DATA.loadComplaints(),
    photoDataUrl: null,
    photoName: "",
    isListening: false,
    recognition: null,
    lastTrackedId: null
  };

  // DOM helpers
  const $ = (id) => document.getElementById(id);

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function urgencyBadgeHtml(urgency) {
    const map = {
      Critical: { cls: "badge-danger", icon: "▲" },
      High: { cls: "badge-warning", icon: "●" },
      Medium: { cls: "badge-primary", icon: "◆" },
      Low: { cls: "badge-neutral", icon: "○" }
    };
    const cfg = map[urgency] || map.Medium;
    return `<span class="badge ${cfg.cls}"><span aria-hidden="true">${cfg.icon}</span> ${escapeHtml(urgency)}</span>`;
  }

  function statusBadgeHtml(status) {
    const map = {
      Registered: "badge-neutral",
      Assigned: "badge-primary",
      "In Progress": "badge-warning",
      Resolved: "badge-success"
    };
    return `<span class="badge ${map[status] || "badge-neutral"}">${escapeHtml(status)}</span>`;
  }

  // Translation
  function t(key) {
    return window.I18N[state.lang][key] || window.I18N.en[key] || key;
  }

  function applyTranslations() {
    document.documentElement.lang = state.lang === "hi" ? "hi" : "en";
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (key && t(key)) {
        el.textContent = t(key);
      }
    });
    $("voiceBtnLabel").textContent = state.isListening ? t("voiceStop") : t("voiceStart");
    if (state.lastTrackedId) {
      renderTrackingResult(state.lastTrackedId);
    }
  }

  function updateAiModePill() {
    const hasKey = Boolean(window.AI_ENGINE.getApiKey());
    $("aiModeLabel").textContent = hasKey ? "Live Gemini" : "Demo AI";
    $("aiModeDot").classList.toggle("is-live", hasKey);
    $("aiSourceBadge").textContent = hasKey ? "Live Gemini AI" : "Local NLP Fallback";
  }

  // View Switching
  function switchView(viewName) {
    state.activeView = viewName;
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      const active = btn.dataset.view === viewName;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".view-section").forEach((sec) => {
      sec.classList.toggle("is-active", sec.id === `view-${viewName}`);
    });
    if (viewName === "track") {
      renderRecentIdChips();
      if (!state.lastTrackedId && state.complaints.length) {
        renderTrackingResult(state.complaints[0].id);
      }
    }
    if (viewName === "dashboard") {
      renderDashboard();
    }
  }

  // Photo Upload
  function handlePhotoFile(file) {
    const errBox = $("formError");
    errBox.classList.add("is-hidden");
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      errBox.textContent = t("errFileType");
      errBox.classList.remove("is-hidden");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      errBox.textContent = t("errFileSize");
      errBox.classList.remove("is-hidden");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      state.photoDataUrl = reader.result;
      state.photoName = file.name;
      $("previewImg").src = state.photoDataUrl;
      $("previewName").textContent = file.name;
      $("uploadPrompt").classList.add("is-hidden");
      $("uploadPreview").classList.remove("is-hidden");
    };
    reader.readAsDataURL(file);
  }

  function clearPhoto() {
    state.photoDataUrl = null;
    state.photoName = "";
    $("photoInput").value = "";
    $("previewImg").removeAttribute("src");
    $("uploadPreview").classList.add("is-hidden");
    $("uploadPrompt").classList.remove("is-hidden");
  }

  // Voice Input (Web Speech API)
  function toggleVoiceInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const statusEl = $("voiceStatus");

    if (!SpeechRecognition) {
      statusEl.textContent = t("voiceUnsupported");
      return;
    }

    if (state.isListening && state.recognition) {
      state.recognition.stop();
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = state.lang === "hi" ? "hi-IN" : "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      state.isListening = true;
      $("voiceBtn").classList.add("is-listening");
      $("voiceBtnLabel").textContent = t("voiceStop");
      statusEl.textContent = t("voiceListening");
    };

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        const box = $("complaintText");
        box.value = box.value ? `${box.value.trim()} ${transcript}` : transcript;
      }
    };

    recognition.onerror = (event) => {
      statusEl.textContent = `Voice error: ${event.error}. You can continue typing.`;
    };

    recognition.onend = () => {
      state.isListening = false;
      $("voiceBtn").classList.remove("is-listening");
      $("voiceBtnLabel").textContent = t("voiceStart");
    };

    state.recognition = recognition;
    recognition.start();
  }

  // AI Analysis & Submission
  function validateComplaintForm() {
    const text = $("complaintText").value.trim();
    const errBox = $("formError");
    errBox.classList.add("is-hidden");

    if (!text) {
      errBox.textContent = t("errEmptyDesc");
      errBox.classList.remove("is-hidden");
      return null;
    }
    if (text.length < 10) {
      errBox.textContent = t("errShortDesc");
      errBox.classList.remove("is-hidden");
      return null;
    }
    return {
      citizenName: $("citizenName").value.trim() || "Anonymous Citizen",
      phone: $("citizenPhone").value.trim() || "Not provided",
      location: $("complaintLocation").value.trim(),
      text,
      hasPhoto: Boolean(state.photoDataUrl)
    };
  }

  function renderAiResult(analysis, submittedId) {
    $("aiEmptyState").classList.add("is-hidden");
    $("aiLoadingState").classList.add("is-hidden");
    $("aiPopulatedState").classList.remove("is-hidden");

    $("aiSourceBadge").textContent = analysis.aiSource;
    $("resCategory").textContent = analysis.category;
    $("resDepartment").textContent = analysis.department;
    $("resUrgencyBadge").innerHTML = urgencyBadgeHtml(analysis.urgency);
    $("resLocation").textContent = analysis.detectedLocation;
    $("resReasoning").textContent = analysis.reasoning;
    $("resSla").textContent = analysis.sla;

    $("resSignals").innerHTML = (analysis.signals || [])
      .map((sig) => `<span class="signal-tag">${escapeHtml(sig)}</span>`)
      .join("");

    const banner = $("submissionSuccessBanner");
    if (submittedId) {
      banner.classList.remove("is-hidden");
      $("generatedIdDisplay").textContent = submittedId;
      $("trackThisBtn").onclick = () => {
        switchView("track");
        $("trackIdInput").value = submittedId;
        renderTrackingResult(submittedId);
      };
    } else {
      banner.classList.add("is-hidden");
    }
  }

  async function runAnalysis({ submit }) {
    const payload = validateComplaintForm();
    if (!payload) return;

    $("aiEmptyState").classList.add("is-hidden");
    $("aiPopulatedState").classList.add("is-hidden");
    $("aiLoadingState").classList.remove("is-hidden");

    // Brief visual feedback for responsiveness
    const analysis = await window.AI_ENGINE.analyzeComplaint(payload);

    if (!submit) {
      renderAiResult(analysis, null);
      return;
    }

    const newId = window.CIVIC_DATA.generateComplaintId(state.complaints);
    const now = new Date().toISOString();
    const record = {
      id: newId,
      citizenName: payload.citizenName,
      phone: payload.phone,
      location: analysis.detectedLocation,
      text: payload.text,
      language: analysis.language,
      category: analysis.category,
      department: analysis.department,
      urgency: analysis.urgency,
      status: "Registered",
      sla: analysis.sla,
      reasoning: analysis.reasoning,
      signals: analysis.signals,
      authorityNote: "Automatically routed to department queue.",
      createdAt: now,
      updatedAt: now,
      aiSource: analysis.aiSource
    };

    state.complaints.unshift(record);
    window.CIVIC_DATA.saveComplaints(state.complaints);
    renderAiResult(analysis, newId);
  }

  // Tracking View
  function renderRecentIdChips() {
    const container = $("recentIdChips");
    container.innerHTML = state.complaints
      .slice(0, 6)
      .map(
        (c) =>
          `<button type="button" class="chip-btn" data-track-id="${escapeHtml(c.id)}">${escapeHtml(c.id)}</button>`
      )
      .join("");
  }

  function renderTrackingResult(complaintId) {
    const cleanId = String(complaintId || "").trim().toUpperCase();
    const item = state.complaints.find((c) => c.id.toUpperCase() === cleanId);

    if (!item) {
      $("trackResultContainer").classList.add("is-hidden");
      $("trackNotFound").classList.remove("is-hidden");
      return;
    }

    state.lastTrackedId = item.id;
    $("trackNotFound").classList.add("is-hidden");
    $("trackResultContainer").classList.remove("is-hidden");

    $("trackResultId").textContent = item.id;
    $("trackStatusBadge").innerHTML = statusBadgeHtml(item.status);
    $("trackUrgencyBadge").innerHTML = urgencyBadgeHtml(item.urgency);
    $("trackDepartment").textContent = item.department;

    const dateStr = new Date(item.createdAt).toLocaleString();
    $("trackMetaLine").textContent = `${item.category} • ${item.location} • ${dateStr}`;

    const steps = t("steps");
    const currentIndex = steps.findIndex((s) => s.key === item.status);
    $("trackTimeline").innerHTML = steps
      .map((step, idx) => {
        let cls = "";
        if (idx < currentIndex || (item.status === "Resolved" && idx === currentIndex)) {
          cls = "is-done";
        } else if (idx === currentIndex) {
          cls = "is-current";
        }
        return `
          <div class="timeline-step ${cls}">
            <span class="timeline-step-title">${escapeHtml(step.title)}</span>
            <span class="timeline-step-sub">${escapeHtml(step.sub)}</span>
          </div>
        `;
      })
      .join("");

    $("trackUpdateLangBadge").textContent = state.lang === "hi" ? "हिन्दी" : "English";
    $("trackAiSummary").textContent = window.AI_ENGINE.generateCitizenStatusUpdate(item, state.lang);
    $("trackOriginalText").textContent = item.text;
    $("trackAuthorityNote").textContent = item.authorityNote
      ? `Department Note: ${item.authorityNote}`
      : "";
  }

  // Authority Dashboard
  function populateDeptFilter() {
    const select = $("filterDept");
    const current = select.value;
    select.innerHTML = `<option value="all">All Departments</option>` +
      window.CIVIC_DATA.DEPARTMENTS.map(
        (d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`
      ).join("");
    select.value = current || "all";
  }

  function renderDashboard() {
    const list = state.complaints;
    const total = list.length;
    const resolved = list.filter((c) => c.status === "Resolved").length;
    const pending = total - resolved;
    const priorityList = list.filter(
      (c) => (c.urgency === "Critical" || c.urgency === "High") && c.status !== "Resolved"
    );

    $("kpiTotal").textContent = total;
    $("kpiPending").textContent = pending;
    $("kpiResolved").textContent = resolved;
    $("kpiPriority").textContent = priorityList.length;
    $("priorityCountBadge").textContent = priorityList.length;

    // Category distribution
    const counts = {};
    list.forEach((c) => {
      counts[c.category] = (counts[c.category] || 0) + 1;
    });
    const sortedCats = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    $("categoryChart").innerHTML = sortedCats
      .map(([cat, count]) => {
        const pct = total ? Math.round((count / total) * 100) : 0;
        return `
          <div class="bar-row">
            <div class="bar-label-row">
              <span>${escapeHtml(cat)}</span>
              <span>${count} (${pct}%)</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join("");

    // Priority cases
    if (!priorityList.length) {
      $("priorityCasesList").innerHTML = `<p class="page-lead">No open Critical or High priority cases.</p>`;
    } else {
      $("priorityCasesList").innerHTML = priorityList
        .map(
          (c) => `
            <div class="priority-item">
              <div>
                <div class="priority-item-title">${escapeHtml(c.id)} — ${escapeHtml(c.category)}</div>
                <div class="priority-item-sub">${escapeHtml(c.location)} • ${escapeHtml(c.department)}</div>
              </div>
              ${urgencyBadgeHtml(c.urgency)}
            </div>
          `
        )
        .join("");
    }

    // Queue table
    const deptFilter = $("filterDept").value;
    const statusFilter = $("filterStatus").value;
    const urgencyFilter = $("filterUrgency").value;

    const filtered = list.filter((c) => {
      if (deptFilter !== "all" && c.department !== deptFilter) return false;
      if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (urgencyFilter !== "all" && c.urgency !== urgencyFilter) return false;
      return true;
    });

    if (!filtered.length) {
      $("complaintTableBody").innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:24px;">No complaints match the selected filters.</td></tr>`;
      return;
    }

    $("complaintTableBody").innerHTML = filtered
      .map(
        (c) => `
          <tr>
            <td>
              <button type="button" class="table-id-btn" data-open-track="${escapeHtml(c.id)}">${escapeHtml(c.id)}</button>
            </td>
            <td>
              <div class="table-issue-text">${escapeHtml(c.text.slice(0, 95))}${c.text.length > 95 ? "..." : ""}</div>
              <div class="table-loc-text">${escapeHtml(c.location)}</div>
            </td>
            <td>
              <div><strong>${escapeHtml(c.category)}</strong></div>
              <div class="table-loc-text">${escapeHtml(c.department)}</div>
            </td>
            <td>${urgencyBadgeHtml(c.urgency)}</td>
            <td>${statusBadgeHtml(c.status)}</td>
            <td>
              <select class="status-select" data-status-id="${escapeHtml(c.id)}" aria-label="Update status for ${escapeHtml(c.id)}">
                <option value="Registered" ${c.status === "Registered" ? "selected" : ""}>Registered</option>
                <option value="Assigned" ${c.status === "Assigned" ? "selected" : ""}>Assigned</option>
                <option value="In Progress" ${c.status === "In Progress" ? "selected" : ""}>In Progress</option>
                <option value="Resolved" ${c.status === "Resolved" ? "selected" : ""}>Resolved</option>
              </select>
            </td>
          </tr>
        `
      )
      .join("");
  }

  // Event Wiring
  function initEvents() {
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });

    document.querySelectorAll(".lang-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.lang = btn.dataset.lang;
        document.querySelectorAll(".lang-btn").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.lang === state.lang);
        });
        applyTranslations();
      });
    });

    // Quick samples
    document.querySelectorAll("[data-sample]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sample = window.CIVIC_DATA.QUICK_SAMPLES[btn.dataset.sample];
        if (!sample) return;
        $("citizenName").value = sample.name;
        $("citizenPhone").value = sample.phone;
        $("complaintLocation").value = sample.location;
        $("complaintText").value = sample.text;
        $("formError").classList.add("is-hidden");
      });
    });

    // Voice & Photo
    $("voiceBtn").addEventListener("click", toggleVoiceInput);
    $("browsePhotoBtn").addEventListener("click", () => $("photoInput").click());
    $("photoInput").addEventListener("change", (e) => handlePhotoFile(e.target.files?.[0]));
    $("removePhotoBtn").addEventListener("click", clearPhoto);

    const uploadBox = $("uploadBox");
    uploadBox.addEventListener("dragover", (e) => {
      e.preventDefault();
      uploadBox.classList.add("is-dragover");
    });
    uploadBox.addEventListener("dragleave", () => uploadBox.classList.remove("is-dragover"));
    uploadBox.addEventListener("drop", (e) => {
      e.preventDefault();
      uploadBox.classList.remove("is-dragover");
      handlePhotoFile(e.dataTransfer?.files?.[0]);
    });

    // Form preview & submit
    $("analyzePreviewBtn").addEventListener("click", () => runAnalysis({ submit: false }));
    $("complaintForm").addEventListener("submit", (e) => {
      e.preventDefault();
      runAnalysis({ submit: true });
    });

    // Tracking search & chips
    $("trackSearchForm").addEventListener("submit", (e) => {
      e.preventDefault();
      renderTrackingResult($("trackIdInput").value);
    });
    $("recentIdChips").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-track-id]");
      if (!btn) return;
      $("trackIdInput").value = btn.dataset.trackId;
      renderTrackingResult(btn.dataset.trackId);
    });

    // Dashboard filters & inline status updates
    ["filterDept", "filterStatus", "filterUrgency"].forEach((id) => {
      $(id).addEventListener("change", renderDashboard);
    });

    $("complaintTableBody").addEventListener("change", (e) => {
      const sel = e.target.closest("[data-status-id]");
      if (!sel) return;
      const id = sel.dataset.statusId;
      const target = state.complaints.find((c) => c.id === id);
      if (!target) return;
      target.status = sel.value;
      target.updatedAt = new Date().toISOString();
      if (sel.value === "Resolved") {
        target.authorityNote = "Marked Resolved by municipal authority on ICCC dashboard.";
      } else if (sel.value === "In Progress") {
        target.authorityNote = "Field team dispatched and work is currently in progress.";
      }
      window.CIVIC_DATA.saveComplaints(state.complaints);
      renderDashboard();
    });

    $("complaintTableBody").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-open-track]");
      if (!btn) return;
      const id = btn.dataset.openTrack;
      switchView("track");
      $("trackIdInput").value = id;
      renderTrackingResult(id);
    });

    // Reset Demo
    $("resetDemoBtn").addEventListener("click", () => {
      state.complaints = window.CIVIC_DATA.resetComplaints();
      if (state.activeView === "dashboard") renderDashboard();
      if (state.activeView === "track") {
        renderRecentIdChips();
        renderTrackingResult(state.complaints[0].id);
      }
    });

    // AI Modal
    $("aiSettingsBtn").addEventListener("click", () => {
      $("geminiKeyInput").value = window.AI_ENGINE.getApiKey();
      $("aiModalStatus").textContent = "";
      $("aiModalBackdrop").classList.remove("is-hidden");
    });
    $("closeAiModalBtn").addEventListener("click", () => {
      $("aiModalBackdrop").classList.add("is-hidden");
    });
    $("saveAiKeyBtn").addEventListener("click", () => {
      const key = $("geminiKeyInput").value.trim();
      window.AI_ENGINE.setApiKey(key);
      updateAiModePill();
      $("aiModalStatus").textContent = key
        ? "Gemini API key saved for this browser session."
        : "Using Local Demo AI fallback.";
      setTimeout(() => $("aiModalBackdrop").classList.add("is-hidden"), 600);
    });
    $("clearAiKeyBtn").addEventListener("click", () => {
      window.AI_ENGINE.setApiKey("");
      $("geminiKeyInput").value = "";
      updateAiModePill();
      $("aiModalStatus").textContent = "Switched to Local Demo AI fallback.";
      setTimeout(() => $("aiModalBackdrop").classList.add("is-hidden"), 600);
    });
  }

  // Boot
  populateDeptFilter();
  updateAiModePill();
  applyTranslations();
  initEvents();
})();
