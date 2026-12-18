(function () {
  "use strict";

  const { SUBSTRATE_CATALOG, SERIES_COLORS, loadBatches, saveBatches, resetToSampleData } = window.VermiData;
  const {
    getCurrentUser,
    registerUser,
    loginUser,
    loginDemo,
    logout,
    listRegisteredProfiles
  } = window.VermiAuth;
  const {
    computeBatchMetrics,
    estimateMixProperties,
    formatMixSummary,
    fmt,
    generateCSV,
    generateLatexTable
  } = window.VermiAnalytics;
  const { renderAllCharts, exportChartSVG, exportChartPNG, triggerDownload } = window.VermiCharts;

  const state = {
    currentUser: null,
    batches: [],
    activeView: "batches",
    selectedIngredients: new Set(),
    matchAllIngredients: false,
    chartIngredientFilter: new Set(),
    searchQuery: "",
    selectedChartBatchIds: new Set(),
    detailBatchId: null,
    mixCalc: { CD: 40, RS: 30, PM: 15, BS: 15, FPW: 0, PL: 0 }
  };

  function persistCurrentBatches() {
    if (!state.currentUser) return;
    saveBatches(state.batches, state.currentUser.id);
  }

  function renderSavedProfilesList() {
    const container = document.getElementById("auth-saved-profiles");
    const profiles = listRegisteredProfiles();
    if (!profiles.length) {
      container.innerHTML = "";
      return;
    }
    container.innerHTML = `
      <div>Registered profiles on this browser (click to fill username):</div>
      <div class="saved-profile-chips">
        ${profiles
          .map(
            (p) =>
              `<button type="button" class="saved-profile-chip" data-fill-username="${escapeHtml(p.username)}">${escapeHtml(p.name)} (@${escapeHtml(p.username)})</button>`
          )
          .join("")}
      </div>
    `;
  }

  function showAuthScreen(mode = "login") {
    state.currentUser = null;
    state.batches = [];
    state.selectedChartBatchIds.clear();
    document.getElementById("app-shell").hidden = true;
    document.getElementById("auth-screen").hidden = false;
    document.getElementById("auth-error").hidden = true;
    switchAuthTab(mode);
    renderSavedProfilesList();
  }

  function switchAuthTab(tab) {
    document.querySelectorAll("[data-auth-tab]").forEach((btn) => {
      const active = btn.getAttribute("data-auth-tab") === tab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.getElementById("form-login").hidden = tab !== "login";
    document.getElementById("form-register").hidden = tab !== "register";
    document.getElementById("auth-error").hidden = true;
  }

  function showAuthError(msg) {
    const el = document.getElementById("auth-error");
    el.textContent = msg;
    el.hidden = false;
  }

  function enterAppForUser(user) {
    state.currentUser = user;
    state.batches = loadBatches(user.id);
    state.selectedIngredients.clear();
    state.matchAllIngredients = false;
    state.chartIngredientFilter.clear();
    state.searchQuery = "";
    state.selectedChartBatchIds = new Set(state.batches.map((b) => b.id));

    document.getElementById("user-avatar").textContent = (user.name || user.username || "U").slice(0, 1).toUpperCase();
    document.getElementById("user-display-name").textContent = `${user.name} · ${user.role}`;
    document.getElementById("auth-screen").hidden = true;
    document.getElementById("app-shell").hidden = false;
    switchView("batches");
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  let toastTimer = null;
  function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 2600);
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function daysBetween(startISO, endISO) {
    if (!startISO || !endISO) return 0;
    const ms = new Date(endISO).getTime() - new Date(startISO).getTime();
    return Math.max(0, Math.round(ms / 86400000));
  }

  // Navigation
  function switchView(viewName) {
    state.activeView = viewName;
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${viewName}`));
    document.querySelectorAll("[data-view]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-view") === viewName);
    });

    if (viewName === "charts") {
      renderChartSection();
    } else if (viewName === "lab") {
      renderLabTables();
    } else if (viewName === "mix") {
      renderMixCalculator();
    } else {
      renderBatchesView();
    }
  }

  // View 1: Batches & KPIs
  function renderBatchesView() {
    renderIngredientFilterCheckboxes();
    renderKPIStrip();
    renderBatchGrid();
  }

  function renderIngredientFilterCheckboxes() {
    const container = document.getElementById("substrate-checkbox-filter");
    container.innerHTML = Object.values(SUBSTRATE_CATALOG)
      .map((sub) => {
        const checked = state.selectedIngredients.has(sub.code);
        return `
          <label class="ingredient-check-pill ${checked ? "checked" : ""}">
            <input type="checkbox" data-filter-ingredient="${escapeHtml(sub.code)}" ${checked ? "checked" : ""} />
            <span>${escapeHtml(sub.code)} · ${escapeHtml(sub.name)}</span>
          </label>
        `;
      })
      .join("");
  }

  function renderKPIStrip() {
    const strip = document.getElementById("kpi-strip");
    const totalBatches = state.batches.length;
    const metrics = state.batches.map((b) => computeBatchMetrics(b));
    const matureCount = metrics.filter((m) => m.latestCN !== null && m.latestCN >= 10 && m.latestCN <= 20).length;
    const avgGain =
      metrics.length > 0
        ? metrics.reduce((acc, m) => acc + (m.weightGainPct || 0), 0) / metrics.length
        : 0;
    const cnReductions = metrics.map((m) => m.cnReductionPct).filter((v) => v !== null);
    const avgCNRed =
      cnReductions.length > 0
        ? cnReductions.reduce((acc, v) => acc + v, 0) / cnReductions.length
        : 0;

    strip.innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">Active Batches</div>
        <div class="kpi-value">${totalBatches}</div>
        <div class="kpi-sub">${metrics.reduce((s, m) => s + m.readingCount, 0)} logged samples</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Mature (C/N 10–20)</div>
        <div class="kpi-value">${matureCount} / ${totalBatches}</div>
        <div class="kpi-sub">Target maturity window</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Mean Worm Gain</div>
        <div class="kpi-value">+${fmt(avgGain, 1)}%</div>
        <div class="kpi-sub">Across treatments</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Mean C/N Drop</div>
        <div class="kpi-value">-${fmt(avgCNRed, 1)}%</div>
        <div class="kpi-sub">From Day 0 baseline</div>
      </div>
    `;
  }

  function getFilteredBatches() {
    const q = state.searchQuery.trim().toLowerCase();
    const selected = [...state.selectedIngredients];
    return state.batches.filter((b) => {
      if (selected.length > 0) {
        const mix = b.mixRatio || {};
        const matches = state.matchAllIngredients
          ? selected.every((code) => Number(mix[code] || 0) > 0)
          : selected.some((code) => Number(mix[code] || 0) > 0);
        if (!matches) return false;
      }
      if (q) {
        const hay = `${b.code} ${b.name} ${b.student} ${b.species} ${formatMixSummary(b.mixRatio)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderBatchGrid() {
    const grid = document.getElementById("batch-grid");
    const filtered = getFilteredBatches();

    if (!filtered.length) {
      const isEmptyAccount = state.batches.length === 0;
      grid.innerHTML = isEmptyAccount
        ? `
          <div class="card" style="grid-column:1/-1;text-align:center;padding:34px 16px;">
            <h3 style="margin-bottom:6px;">Your Workspace Is Ready</h3>
            <p class="muted-text" style="margin-bottom:14px;">No experiments logged yet for ${escapeHtml(state.currentUser ? state.currentUser.name : "this account")}.</p>
            <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" id="btn-empty-new-batch" type="button">+ Start First Batch</button>
              <button class="btn btn-outline btn-sm" id="btn-empty-load-sample" type="button">Load Sample Study (T1–T5)</button>
            </div>
          </div>
        `
        : `
          <div class="card" style="grid-column:1/-1;text-align:center;padding:34px 16px;">
            <p class="muted-text">No batches match this filter. Try another ingredient or clear the filter.</p>
          </div>
        `;
      return;
    }

    grid.innerHTML = filtered
      .map((b) => {
        const m = computeBatchMetrics(b);
        const mixChips = Object.entries(b.mixRatio || {})
          .filter(([, pct]) => Number(pct) > 0)
          .map(([code, pct]) => `<span class="mix-chip">${escapeHtml(code)} ${pct}%</span>`)
          .join("");

        const moistureOk = m.latestMoisture !== null && m.latestMoisture >= 60 && m.latestMoisture <= 80;
        const phOk = m.latestPH !== null && m.latestPH >= 6.5 && m.latestPH <= 8.0;
        const tempOk = m.latestTemp !== null && m.latestTemp >= 20 && m.latestTemp <= 30;

        return `
          <article class="batch-card" data-batch-id="${escapeHtml(b.id)}">
            <div class="batch-card-top">
              <div>
                <div class="batch-code-row">
                  <span class="batch-code">${escapeHtml(b.code)}</span>
                  <span class="batch-day-badge">Day ${m.latestDay} · ${m.readingCount} logs</span>
                </div>
                <h3 class="batch-title">${escapeHtml(b.name)}</h3>
                <p class="batch-meta">${escapeHtml(b.species)} · ${escapeHtml(b.student || "Student")}</p>
              </div>
              <span class="status-badge ${m.cnStatus.className}">${m.cnStatus.label}</span>
            </div>

            <div class="mix-chips">${mixChips}</div>

            <div class="batch-metrics">
              <div class="metric-cell">
                <span class="metric-label">Worm Wt</span>
                <span class="metric-val">${fmt(m.latestWeight, 1)} g</span>
                <span class="metric-delta delta-good">+${fmt(m.weightGainPct, 1)}%</span>
              </div>
              <div class="metric-cell">
                <span class="metric-label">C/N Ratio</span>
                <span class="metric-val">${fmt(m.latestCN, 1)}</span>
                <span class="metric-delta ${m.cnReductionPct !== null ? "delta-good" : ""}">
                  ${m.cnReductionPct !== null ? `-${fmt(m.cnReductionPct, 1)}%` : "Pending"}
                </span>
              </div>
              <div class="metric-cell">
                <span class="metric-label">Moisture</span>
                <span class="metric-val">${fmt(m.latestMoisture, 1)}%</span>
                <span class="metric-delta ${moistureOk ? "delta-good" : "delta-warn"}">${moistureOk ? "Optimal" : "Adjust"}</span>
              </div>
              <div class="metric-cell">
                <span class="metric-label">pH</span>
                <span class="metric-val">${fmt(m.latestPH, 2)}</span>
                <span class="metric-delta ${phOk ? "delta-good" : "delta-warn"}">${phOk ? "Optimal" : "Check"}</span>
              </div>
              <div class="metric-cell">
                <span class="metric-label">Temp</span>
                <span class="metric-val">${fmt(m.latestTemp, 1)}°C</span>
                <span class="metric-delta ${tempOk ? "delta-good" : "delta-warn"}">${tempOk ? "Optimal" : "Check"}</span>
              </div>
              <div class="metric-cell">
                <span class="metric-label">N / P / K</span>
                <span class="metric-val">${fmt(m.latestN, 2)}%</span>
                <span class="metric-delta">${fmt(m.latestP, 2)} / ${fmt(m.latestK, 2)}</span>
              </div>
            </div>

            <div class="batch-card-footer">
              <button class="btn btn-outline btn-sm" data-open-detail="${escapeHtml(b.id)}" type="button">History &amp; Lab</button>
              <button class="btn btn-primary btn-sm" data-quick-log-batch="${escapeHtml(b.id)}" type="button">+ Log Day</button>
            </div>
          </article>
        `;
      })
      .join("");
  }

  // View 2: Paper Charts
  function renderChartSection() {
    const ingContainer = document.getElementById("chart-ingredient-filter");
    ingContainer.innerHTML = Object.values(SUBSTRATE_CATALOG)
      .map((sub) => {
        const checked = state.chartIngredientFilter.has(sub.code);
        return `
          <label class="ingredient-check-pill ${checked ? "checked" : ""}">
            <input type="checkbox" data-chart-ingredient="${escapeHtml(sub.code)}" ${checked ? "checked" : ""} />
            <span>${escapeHtml(sub.code)} · ${escapeHtml(sub.name)}</span>
          </label>
        `;
      })
      .join("");

    const chipsContainer = document.getElementById("chart-batch-chips");
    chipsContainer.innerHTML = state.batches
      .map((b, idx) => {
        const selected = state.selectedChartBatchIds.has(b.id);
        const color = SERIES_COLORS[idx % SERIES_COLORS.length];
        return `
          <button type="button" class="batch-select-chip ${selected ? "selected" : ""}" data-toggle-chart-batch="${escapeHtml(b.id)}">
            <span class="color-dot" style="background:${color}"></span>
            <span>${escapeHtml(b.code)}: ${escapeHtml(b.name)}</span>
          </button>
        `;
      })
      .join("");

    const selectedBatches = state.batches.filter((b) => state.selectedChartBatchIds.has(b.id));
    document.getElementById("chart-selected-count").textContent = `${selectedBatches.length} of ${state.batches.length} selected`;

    renderAllCharts(selectedBatches, {
      wormMode: document.getElementById("worm-chart-mode").value,
      nutrientGroup: document.getElementById("nutrient-chart-group").value,
      envMetric: document.getElementById("env-chart-metric").value,
      enrichmentGroup: document.getElementById("enrichment-chart-group").value,
      reproMode: document.getElementById("repro-chart-mode").value
    });
  }

  // View 3: Lab & Stats Tables
  function renderLabTables() {
    const growthTable = document.getElementById("summary-growth-table");
    const labTable = document.getElementById("summary-lab-table");

    growthTable.innerHTML = `
      <thead>
        <tr>
          <th>Code</th>
          <th>Treatment &amp; Mix</th>
          <th>Days</th>
          <th>Worm Wt<sub>0</sub> (g)</th>
          <th>Worm Wt<sub>f</sub> (g)</th>
          <th>Gain (g)</th>
          <th>Gain (%)</th>
          <th>Rate (g/day)</th>
          <th>C/N<sub>0</sub></th>
          <th>C/N<sub>f</sub></th>
          <th>C/N Change</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        ${state.batches
          .map((b) => {
            const m = computeBatchMetrics(b);
            return `
              <tr>
                <td><strong>${escapeHtml(b.code)}</strong></td>
                <td>${escapeHtml(b.name)}</td>
                <td>${m.latestDay}</td>
                <td>${fmt(m.initialWeight, 1)}</td>
                <td>${fmt(m.latestWeight, 1)}</td>
                <td>+${fmt(m.weightGain, 1)}</td>
                <td><strong>+${fmt(m.weightGainPct, 1)}%</strong></td>
                <td>${fmt(m.dailyGrowthRate, 2)}</td>
                <td>${fmt(m.initialCN, 1)}</td>
                <td><strong>${fmt(m.latestCN, 1)}</strong></td>
                <td>${m.cnChange !== null ? `${fmt(m.cnChange, 1)} (-${fmt(m.cnReductionPct, 1)}%)` : "—"}</td>
                <td><span class="status-badge ${m.cnStatus.className}">${m.cnStatus.label}</span></td>
              </tr>
            `;
          })
          .join("")}
      </tbody>
    `;

    labTable.innerHTML = `
      <thead>
        <tr>
          <th>Code</th>
          <th>pH</th>
          <th>EC (dS/m)</th>
          <th>N (%)</th>
          <th>P (%)</th>
          <th>K (%)</th>
          <th>Ca (%)</th>
          <th>Mg (%)</th>
          <th>Fe (mg/kg)</th>
          <th>Mn (mg/kg)</th>
          <th>Cu (mg/kg)</th>
        </tr>
      </thead>
      <tbody>
        ${state.batches
          .map((b) => {
            const m = computeBatchMetrics(b);
            return `
              <tr>
                <td><strong>${escapeHtml(b.code)}</strong></td>
                <td>${fmt(m.latestPH, 2)}</td>
                <td>${fmt(m.latestEC, 2)}</td>
                <td>${fmt(m.latestN, 2)}</td>
                <td>${fmt(m.latestP, 2)}</td>
                <td>${fmt(m.latestK, 2)}</td>
                <td>${fmt(m.latestCa, 2)}</td>
                <td>${fmt(m.latestMg, 2)}</td>
                <td>${fmt(m.latestFe, 0)}</td>
                <td>${fmt(m.latestMn, 0)}</td>
                <td>${fmt(m.latestCu, 1)}</td>
              </tr>
            `;
          })
          .join("")}
      </tbody>
    `;
  }

  // View 4: Mix Calculator & Reference Guide
  function renderMixCalculator() {
    const slidersEl = document.getElementById("mix-calculator-sliders");
    slidersEl.innerHTML = Object.values(SUBSTRATE_CATALOG)
      .map((sub) => {
        const val = state.mixCalc[sub.code] || 0;
        const checked = val > 0;
        return `
          <div class="mix-slider-check ${checked ? "active" : ""}">
            <div class="mix-slider-body">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                <label class="mix-check-label" for="mix-check-${sub.code}">
                  <input type="checkbox" id="mix-check-${sub.code}" data-mix-toggle="${sub.code}" ${checked ? "checked" : ""} />
                  <span>${escapeHtml(sub.code)} — ${escapeHtml(sub.name)} <span class="muted-text">(C/N ~${sub.typicalCN})</span></span>
                </label>
                <span class="mix-slider-val" id="mix-val-${sub.code}">${val}%</span>
              </div>
              <input type="range" id="mix-range-${sub.code}" data-mix-code="${sub.code}" min="0" max="100" step="5" value="${val}" ${checked ? "" : "disabled"} />
            </div>
          </div>
        `;
      })
      .join("");

    updateMixResultBox();

    const refList = document.getElementById("substrate-ref-list");
    refList.innerHTML = Object.values(SUBSTRATE_CATALOG)
      .map(
        (sub) => `
          <div class="substrate-ref-item">
            <div class="substrate-ref-top">
              <span>${escapeHtml(sub.code)} · ${escapeHtml(sub.name)}</span>
              <span class="hint-tag">${escapeHtml(sub.role)}</span>
            </div>
            <div class="substrate-ref-stats">
              Typical C/N: ${sub.typicalCN} · OC: ${sub.typicalOC}% · N: ${sub.typicalN}% · Moisture: ${sub.typicalMoisture}%
            </div>
            <p class="substrate-ref-note">${escapeHtml(sub.notes)}</p>
          </div>
        `
      )
      .join("");
  }

  function updateMixResultBox() {
    const est = estimateMixProperties(state.mixCalc, SUBSTRATE_CATALOG);
    const box = document.getElementById("mix-calculator-result");
    const cnNote =
      est.estCN === null
        ? "Add substrates"
        : est.estCN >= 22 && est.estCN <= 35
        ? "Optimal start (22–35)"
        : est.estCN < 22
        ? "Low C/N — add RS"
        : "High C/N — add N/BS/FPW";

    box.innerHTML = `
      <div class="metric-cell">
        <span class="metric-label">Total Mix</span>
        <span class="metric-val">${est.totalParts}%</span>
        <span class="metric-delta ${est.totalParts === 100 ? "delta-good" : "delta-warn"}">${est.totalParts === 100 ? "Balanced" : "Normalize to 100%"}</span>
      </div>
      <div class="metric-cell">
        <span class="metric-label">Est. Initial C/N</span>
        <span class="metric-val">${fmt(est.estCN, 1)}</span>
        <span class="metric-delta ${est.estCN >= 22 && est.estCN <= 35 ? "delta-good" : "delta-warn"}">${cnNote}</span>
      </div>
      <div class="metric-cell">
        <span class="metric-label">Est. Moisture</span>
        <span class="metric-val">${fmt(est.estMoisture, 0)}%</span>
        <span class="metric-delta">${est.estMoisture >= 60 && est.estMoisture <= 80 ? "Target 60–80%" : "Adjust water"}</span>
      </div>
    `;
  }

  // Modal helpers
  function openModal(id) {
    document.getElementById(id).hidden = false;
  }

  function closeModal(id) {
    document.getElementById(id).hidden = true;
  }

  // Quick Log Modal
  function openQuickLogModal(preselectBatchId = null) {
    if (!state.batches.length) {
      showToast("Create a batch first before logging readings.");
      openNewBatchModal();
      return;
    }

    const select = document.getElementById("log-batch-id");
    select.innerHTML = state.batches
      .map((b) => `<option value="${escapeHtml(b.id)}">${escapeHtml(b.code)} — ${escapeHtml(b.name)}</option>`)
      .join("");

    if (preselectBatchId) {
      select.value = preselectBatchId;
    }

    prefillLogDefaults(select.value);
    openModal("modal-log");
  }

  function prefillLogDefaults(batchId) {
    const batch = state.batches.find((b) => b.id === batchId);
    if (!batch) return;
    const m = computeBatchMetrics(batch);
    const today = todayISO();
    document.getElementById("log-date").value = today;
    const suggestedDay = Math.max(m.latestDay + 1, daysBetween(batch.startDate, today));
    document.getElementById("log-day").value = suggestedDay;
    document.getElementById("log-student").value = batch.student || (state.currentUser ? state.currentUser.name : "");

    // Clear numeric inputs while showing latest as placeholders
    document.getElementById("log-moisture").value = "";
    document.getElementById("log-moisture").placeholder = fmt(m.latestMoisture, 1, "68.0");
    document.getElementById("log-ph").value = "";
    document.getElementById("log-ph").placeholder = fmt(m.latestPH, 2, "7.10");
    document.getElementById("log-temp").value = "";
    document.getElementById("log-temp").placeholder = fmt(m.latestTemp, 1, "25.0");
    document.getElementById("log-worm-weight").value = "";
    document.getElementById("log-worm-weight").placeholder = fmt(m.latestWeight, 1, "150.0");

    ["log-worm-count", "log-cocoon-count", "log-oc", "log-n", "log-cn", "log-p", "log-k", "log-ec", "log-ca", "log-mg", "log-fe", "log-mn", "log-cu", "log-notes"].forEach(
      (id) => {
        document.getElementById(id).value = "";
      }
    );
  }

  function autoCalcLogCN() {
    const oc = parseFloat(document.getElementById("log-oc").value);
    const n = parseFloat(document.getElementById("log-n").value);
    const cnInput = document.getElementById("log-cn");
    const badge = document.getElementById("log-cn-auto-badge");
    if (Number.isFinite(oc) && Number.isFinite(n) && n > 0) {
      cnInput.value = (oc / n).toFixed(1);
      badge.textContent = "OC / N";
    } else {
      badge.textContent = "Auto";
    }
  }

  // New Batch Modal
  function openNewBatchModal(prefillMix = null) {
    document.getElementById("batch-code").value = `T${state.batches.length + 1}`;
    document.getElementById("batch-name").value = "";
    document.getElementById("batch-student").value = state.currentUser ? state.currentUser.name : "";
    document.getElementById("batch-start-date").value = todayISO();
    document.getElementById("batch-replicate").value = "R1 (10 kg bed)";

    const mix = prefillMix || { CD: 40, RS: 40, PM: 0, BS: 20, FPW: 0, PL: 0 };
    const builder = document.getElementById("new-batch-mix-inputs");
    builder.innerHTML = Object.values(SUBSTRATE_CATALOG)
      .map((sub) => {
        const pct = mix[sub.code] || 0;
        const checked = pct > 0;
        return `
          <div class="mix-check-row ${checked ? "active" : ""}" data-mix-row="${sub.code}">
            <label class="mix-check-label" for="new-mix-check-${sub.code}">
              <input type="checkbox" id="new-mix-check-${sub.code}" data-new-mix-check="${sub.code}" ${checked ? "checked" : ""} />
              <span>${escapeHtml(sub.code)} · ${escapeHtml(sub.name.split(" ")[0])}</span>
            </label>
            <div style="display:flex;align-items:center;gap:4px;">
              <input type="number" id="new-mix-${sub.code}" data-new-mix="${sub.code}" class="input-control mix-pct-input" min="0" max="100" step="5" value="${pct}" ${checked ? "" : "disabled"} />
              <span class="muted-text">%</span>
            </div>
          </div>
        `;
      })
      .join("");

    updateNewBatchMixPreview();
    openModal("modal-batch");
  }

  function updateNewBatchMixPreview() {
    const ratio = {};
    document.querySelectorAll("[data-new-mix]").forEach((inp) => {
      const code = inp.getAttribute("data-new-mix");
      const check = document.querySelector(`[data-new-mix-check="${code}"]`);
      const isChecked = check ? check.checked : true;
      ratio[code] = isChecked ? Number(inp.value) || 0 : 0;
    });
    const est = estimateMixProperties(ratio, SUBSTRATE_CATALOG);
    const preview = document.getElementById("new-batch-mix-preview");
    preview.textContent = `Total: ${est.totalParts}% · Est. Initial C/N: ${fmt(est.estCN, 1)} · Est. Moisture: ${fmt(est.estMoisture, 0)}%`;
    if (est.estCN) {
      document.getElementById("batch-init-cn").value = est.estCN.toFixed(1);
    }
    if (est.estMoisture) {
      document.getElementById("batch-init-moisture").value = Math.round(est.estMoisture);
    }
  }

  // Batch Detail Modal
  function openBatchDetailModal(batchId) {
    const batch = state.batches.find((b) => b.id === batchId);
    if (!batch) return;
    state.detailBatchId = batchId;
    const m = computeBatchMetrics(batch);

    document.getElementById("modal-detail-title").textContent = `${batch.code} — ${batch.name}`;
    document.getElementById("modal-detail-subtitle").textContent = `${batch.species} · ${formatMixSummary(batch.mixRatio)} · Lead: ${batch.student || "Student"}`;

    const body = document.getElementById("modal-detail-body");
    body.innerHTML = `
      <div class="detail-summary-grid">
        <div class="kpi-card">
          <div class="kpi-label">Worm Growth</div>
          <div class="kpi-value">+${fmt(m.weightGainPct, 1)}%</div>
          <div class="kpi-sub">${fmt(m.initialWeight, 1)} → ${fmt(m.latestWeight, 1)} g</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">C/N Change</div>
          <div class="kpi-value">${fmt(m.initialCN, 1)} → ${fmt(m.latestCN, 1)}</div>
          <div class="kpi-sub">${m.cnReductionPct !== null ? `-${fmt(m.cnReductionPct, 1)}%` : "Pending"}</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">NPK (%)</div>
          <div class="kpi-value">${fmt(m.latestN, 2)} / ${fmt(m.latestP, 2)} / ${fmt(m.latestK, 2)}</div>
          <div class="kpi-sub">Ca ${fmt(m.latestCa, 2)}% · Mg ${fmt(m.latestMg, 2)}%</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Fe / Mn / Cu</div>
          <div class="kpi-value">${fmt(m.latestFe, 0)} / ${fmt(m.latestMn, 0)} / ${fmt(m.latestCu, 1)}</div>
          <div class="kpi-sub">mg/kg · EC ${fmt(m.latestEC, 2)} dS/m</div>
        </div>
      </div>

      <div class="section-divider">Chronological Readings (${m.readingCount})</div>
      ${m.sortedReadings
        .slice()
        .reverse()
        .map(
          (r) => `
          <div class="reading-item">
            <div class="reading-item-top">
              <span>Day ${r.day} (${escapeHtml(r.date)}) · ${escapeHtml(r.student || "")}</span>
              <button class="btn btn-danger-outline btn-xs" data-delete-reading="${escapeHtml(r.id)}" type="button">Remove</button>
            </div>
            <div class="reading-item-stats">
              Moist: ${fmt(r.moisture, 1)}% · pH: ${fmt(r.ph, 2)} · Temp: ${fmt(r.temp, 1)}°C · Worms: ${fmt(r.wormWeight, 1)}g
              ${r.wormCount ? ` (${r.wormCount} worms${r.cocoonCount !== null && r.cocoonCount !== undefined ? `, ${r.cocoonCount} cocoons` : ""})` : ""}
            </div>
            ${
              r.cn || r.n || r.p || r.ca || r.fe
                ? `<div class="reading-item-stats">Lab: C/N=${fmt(r.cn, 1)} · OC=${fmt(r.oc, 1)}% · N=${fmt(r.n, 2)}% · P=${fmt(r.p, 2)}% · K=${fmt(r.k, 2)}% · Ca=${fmt(r.ca, 2)}% · Mg=${fmt(r.mg, 2)}% · Fe=${fmt(r.fe, 0)} · Mn=${fmt(r.mn, 0)} · Cu=${fmt(r.cu, 1)}</div>`
                : ""
            }
            ${r.notes ? `<div class="reading-item-notes">${escapeHtml(r.notes)}</div>` : ""}
          </div>
        `
        )
        .join("")}
    `;

    openModal("modal-detail");
  }

  // Event Wiring
  function initEvents() {
    // View navigation
    document.querySelectorAll("[data-view]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.getAttribute("data-view")));
    });

    // Ingredient checkbox filter (Batches view)
    document.getElementById("substrate-checkbox-filter").addEventListener("change", (e) => {
      const cb = e.target.closest("[data-filter-ingredient]");
      if (!cb) return;
      const code = cb.getAttribute("data-filter-ingredient");
      if (cb.checked) state.selectedIngredients.add(code);
      else state.selectedIngredients.delete(code);
      renderIngredientFilterCheckboxes();
      renderBatchGrid();
    });

    document.getElementById("filter-match-all").addEventListener("change", (e) => {
      state.matchAllIngredients = e.target.checked;
      renderBatchGrid();
    });

    document.getElementById("btn-clear-ingredient-filter").addEventListener("click", () => {
      state.selectedIngredients.clear();
      state.matchAllIngredients = false;
      document.getElementById("filter-match-all").checked = false;
      renderIngredientFilterCheckboxes();
      renderBatchGrid();
    });

    document.getElementById("batch-search").addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      renderBatchGrid();
    });

    // Quick log openers
    ["btn-quick-log-top", "btn-quick-log-hero", "btn-quick-log-fab"].forEach((id) => {
      document.getElementById(id).addEventListener("click", () => openQuickLogModal());
    });

    document.getElementById("btn-new-batch").addEventListener("click", () => openNewBatchModal());

    // Batch card actions (delegated)
    document.getElementById("batch-grid").addEventListener("click", (e) => {
      const logBtn = e.target.closest("[data-quick-log-batch]");
      if (logBtn) {
        openQuickLogModal(logBtn.getAttribute("data-quick-log-batch"));
        return;
      }
      const detailBtn = e.target.closest("[data-open-detail]");
      if (detailBtn) {
        openBatchDetailModal(detailBtn.getAttribute("data-open-detail"));
      }
    });

    // Close modals
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => closeModal(btn.getAttribute("data-close-modal")));
    });

    document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) backdrop.hidden = true;
      });
    });

    // Log reading form
    document.getElementById("log-batch-id").addEventListener("change", (e) => prefillLogDefaults(e.target.value));
    document.getElementById("log-oc").addEventListener("input", autoCalcLogCN);
    document.getElementById("log-n").addEventListener("input", autoCalcLogCN);

    document.getElementById("form-log-reading").addEventListener("submit", (e) => {
      e.preventDefault();
      const batchId = document.getElementById("log-batch-id").value;
      const batch = state.batches.find((b) => b.id === batchId);
      if (!batch) return;

      const optNum = (id) => {
        const raw = document.getElementById(id).value.trim();
        return raw === "" ? null : Number(raw);
      };

      const reading = {
        id: `r-${Date.now()}`,
        day: Number(document.getElementById("log-day").value),
        date: document.getElementById("log-date").value,
        student: document.getElementById("log-student").value.trim() || batch.student || "Student",
        moisture: Number(document.getElementById("log-moisture").value),
        ph: Number(document.getElementById("log-ph").value),
        temp: Number(document.getElementById("log-temp").value),
        wormWeight: Number(document.getElementById("log-worm-weight").value),
        wormCount: optNum("log-worm-count"),
        cocoonCount: optNum("log-cocoon-count"),
        oc: optNum("log-oc"),
        n: optNum("log-n"),
        cn: optNum("log-cn"),
        p: optNum("log-p"),
        k: optNum("log-k"),
        ec: optNum("log-ec"),
        ca: optNum("log-ca"),
        mg: optNum("log-mg"),
        fe: optNum("log-fe"),
        mn: optNum("log-mn"),
        cu: optNum("log-cu"),
        notes: document.getElementById("log-notes").value.trim()
      };

      batch.readings.push(reading);
      persistCurrentBatches();
      closeModal("modal-log");
      renderBatchesView();
      if (state.activeView === "charts") renderChartSection();
      if (state.activeView === "lab") renderLabTables();
      showToast(`Saved Day ${reading.day} reading for ${batch.code}`);
    });

    // New batch form (ingredient checkboxes + % inputs)
    document.getElementById("new-batch-mix-inputs").addEventListener("change", (e) => {
      const cb = e.target.closest("[data-new-mix-check]");
      if (!cb) return;
      const code = cb.getAttribute("data-new-mix-check");
      const inp = document.getElementById(`new-mix-${code}`);
      const row = document.querySelector(`[data-mix-row="${code}"]`);
      if (cb.checked) {
        inp.disabled = false;
        if (Number(inp.value) <= 0) inp.value = 20;
        row.classList.add("active");
      } else {
        inp.disabled = true;
        inp.value = 0;
        row.classList.remove("active");
      }
      updateNewBatchMixPreview();
    });

    document.getElementById("new-batch-mix-inputs").addEventListener("input", updateNewBatchMixPreview);

    document.getElementById("btn-new-batch-normalize").addEventListener("click", () => {
      const checkedInputs = [...document.querySelectorAll("[data-new-mix-check]")]
        .filter((cb) => cb.checked)
        .map((cb) => document.getElementById(`new-mix-${cb.getAttribute("data-new-mix-check")}`));
      if (!checkedInputs.length) return;
      const sum = checkedInputs.reduce((acc, inp) => acc + (Number(inp.value) || 0), 0);
      let running = 0;
      checkedInputs.forEach((inp, idx) => {
        if (idx === checkedInputs.length - 1) {
          inp.value = Math.max(0, 100 - running);
        } else {
          const val = sum > 0 ? Math.round(((Number(inp.value) || 0) / sum) * 100) : Math.round(100 / checkedInputs.length);
          inp.value = val;
          running += val;
        }
      });
      updateNewBatchMixPreview();
    });

    document.getElementById("form-new-batch").addEventListener("submit", (e) => {
      e.preventDefault();
      const mixRatio = {};
      document.querySelectorAll("[data-new-mix]").forEach((inp) => {
        const code = inp.getAttribute("data-new-mix");
        const cb = document.querySelector(`[data-new-mix-check="${code}"]`);
        const val = cb && cb.checked ? Number(inp.value) || 0 : 0;
        if (val > 0) mixRatio[code] = val;
      });
      if (!Object.keys(mixRatio).length) {
        showToast("Select at least one ingredient and enter a percentage.");
        return;
      }

      const startDate = document.getElementById("batch-start-date").value;
      const student = document.getElementById("batch-student").value.trim() || "Student";
      const initWorms = Number(document.getElementById("batch-init-worms").value);
      const initCount = Number(document.getElementById("batch-init-count").value) || null;
      const initCN = Number(document.getElementById("batch-init-cn").value);
      const initMoisture = Number(document.getElementById("batch-init-moisture").value);
      const initPH = Number(document.getElementById("batch-init-ph").value);
      const initTemp = Number(document.getElementById("batch-init-temp").value);

      const newBatch = {
        id: `batch-${Date.now()}`,
        code: document.getElementById("batch-code").value.trim(),
        name: document.getElementById("batch-name").value.trim(),
        species: document.getElementById("batch-species").value,
        student,
        replicate: document.getElementById("batch-replicate").value.trim(),
        startDate,
        mixRatio,
        readings: [
          {
            id: `r-${Date.now()}`,
            day: 0,
            date: startDate,
            student,
            moisture: initMoisture,
            ph: initPH,
            temp: initTemp,
            wormWeight: initWorms,
            wormCount: initCount,
            cocoonCount: 0,
            oc: null,
            n: null,
            cn: initCN,
            p: null,
            k: null,
            ca: null,
            mg: null,
            fe: null,
            mn: null,
            cu: null,
            ec: null,
            notes: "Day 0 initial baseline."
          }
        ]
      };

      state.batches.push(newBatch);
      state.selectedChartBatchIds.add(newBatch.id);
      persistCurrentBatches();
      closeModal("modal-batch");
      switchView("batches");
      showToast(`Created batch ${newBatch.code}`);
    });

    // Detail modal actions
    document.getElementById("btn-detail-add-log").addEventListener("click", () => {
      const id = state.detailBatchId;
      closeModal("modal-detail");
      openQuickLogModal(id);
    });

    document.getElementById("btn-delete-batch").addEventListener("click", () => {
      const batch = state.batches.find((b) => b.id === state.detailBatchId);
      if (!batch) return;
      if (!confirm(`Delete batch ${batch.code} (${batch.name}) and all its readings?`)) return;
      state.batches = state.batches.filter((b) => b.id !== batch.id);
      state.selectedChartBatchIds.delete(batch.id);
      persistCurrentBatches();
      closeModal("modal-detail");
      renderBatchesView();
      showToast(`Deleted batch ${batch.code}`);
    });

    document.getElementById("modal-detail-body").addEventListener("click", (e) => {
      const delBtn = e.target.closest("[data-delete-reading]");
      if (!delBtn) return;
      const batch = state.batches.find((b) => b.id === state.detailBatchId);
      if (!batch) return;
      if (batch.readings.length <= 1) {
        showToast("A batch must keep at least its Day 0 baseline reading.");
        return;
      }
      const rid = delBtn.getAttribute("data-delete-reading");
      batch.readings = batch.readings.filter((r) => r.id !== rid);
      persistCurrentBatches();
      openBatchDetailModal(batch.id);
      renderBatchesView();
      showToast("Reading removed.");
    });

    // Charts interactions
    document.getElementById("chart-ingredient-filter").addEventListener("change", (e) => {
      const cb = e.target.closest("[data-chart-ingredient]");
      if (!cb) return;
      const code = cb.getAttribute("data-chart-ingredient");
      if (cb.checked) state.chartIngredientFilter.add(code);
      else state.chartIngredientFilter.delete(code);

      const selectedIngs = [...state.chartIngredientFilter];
      if (selectedIngs.length === 0) {
        state.selectedChartBatchIds = new Set(state.batches.map((b) => b.id));
      } else {
        state.selectedChartBatchIds = new Set(
          state.batches
            .filter((b) => selectedIngs.some((ing) => Number((b.mixRatio || {})[ing] || 0) > 0))
            .map((b) => b.id)
        );
      }
      renderChartSection();
    });

    document.getElementById("btn-clear-chart-ingredients").addEventListener("click", () => {
      state.chartIngredientFilter.clear();
      state.selectedChartBatchIds = new Set(state.batches.map((b) => b.id));
      renderChartSection();
    });

    document.getElementById("chart-batch-chips").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-toggle-chart-batch]");
      if (!chip) return;
      const id = chip.getAttribute("data-toggle-chart-batch");
      if (state.selectedChartBatchIds.has(id)) {
        state.selectedChartBatchIds.delete(id);
      } else {
        state.selectedChartBatchIds.add(id);
      }
      renderChartSection();
    });

    document.getElementById("btn-select-all-charts").addEventListener("click", () => {
      state.chartIngredientFilter.clear();
      state.batches.forEach((b) => state.selectedChartBatchIds.add(b.id));
      renderChartSection();
    });

    ["worm-chart-mode", "nutrient-chart-group", "env-chart-metric", "enrichment-chart-group", "repro-chart-mode"].forEach((id) => {
      document.getElementById(id).addEventListener("change", renderChartSection);
    });

    document.querySelectorAll("[data-export-chart]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-export-chart");
        const fmtType = btn.getAttribute("data-format");
        const containerMap = {
          cn: "chart-cn",
          worm: "chart-worm",
          nutrients: "chart-nutrients",
          env: "chart-env",
          correlation: "chart-correlation",
          enrichment: "chart-enrichment",
          repro: "chart-repro",
          radar: "chart-radar"
        };
        const cid = containerMap[key];
        const fname = `vermicompost_${key}_comparison`;
        const ok = fmtType === "svg" ? exportChartSVG(cid, fname) : exportChartPNG(cid, fname);
        if (ok) showToast(`Downloaded ${fname}.${fmtType}`);
      });
    });

    // Exports & Imports
    document.getElementById("btn-export-json").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.batches, null, 2)], { type: "application/json" });
      triggerDownload(blob, `vermitrack_study_${todayISO()}.json`);
      showToast("Exported JSON backup.");
    });

    document.getElementById("btn-export-csv").addEventListener("click", () => {
      const csv = generateCSV(state.batches);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      triggerDownload(blob, `vermitrack_summary_${todayISO()}.csv`);
      showToast("Downloaded CSV table.");
    });

    document.getElementById("btn-copy-latex").addEventListener("click", async () => {
      const latex = generateLatexTable(state.batches);
      try {
        await navigator.clipboard.writeText(latex);
        showToast("Copied LaTeX table to clipboard.");
      } catch {
        const blob = new Blob([latex], { type: "text/plain;charset=utf-8" });
        triggerDownload(blob, "vermitrack_table.tex");
        showToast("Downloaded LaTeX table (.tex).");
      }
    });

    document.getElementById("btn-import-json").addEventListener("click", () => {
      document.getElementById("import-json-input").click();
    });

    document.getElementById("import-json-input").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!Array.isArray(parsed)) throw new Error("Invalid JSON array");
          state.batches = parsed;
          state.selectedChartBatchIds = new Set(parsed.map((b) => b.id));
          persistCurrentBatches();
          renderBatchesView();
          renderLabTables();
          showToast(`Imported ${parsed.length} batches.`);
        } catch {
          showToast("Invalid JSON file format.");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    document.getElementById("btn-reset-sample").addEventListener("click", () => {
      if (!confirm("Restore default sample study data for this account?")) return;
      state.batches = resetToSampleData(state.currentUser ? state.currentUser.id : undefined);
      state.selectedChartBatchIds = new Set(state.batches.map((b) => b.id));
      renderBatchesView();
      renderLabTables();
      showToast("Restored sample study dataset.");
    });

    // Mix Calculator (ingredient checkboxes + sliders)
    document.getElementById("mix-calculator-sliders").addEventListener("change", (e) => {
      const toggle = e.target.closest("[data-mix-toggle]");
      if (!toggle) return;
      const code = toggle.getAttribute("data-mix-toggle");
      state.mixCalc[code] = toggle.checked ? Math.max(15, state.mixCalc[code] || 15) : 0;
      renderMixCalculator();
    });

    document.getElementById("mix-calculator-sliders").addEventListener("input", (e) => {
      const code = e.target.getAttribute("data-mix-code");
      if (!code) return;
      const val = Number(e.target.value);
      state.mixCalc[code] = val;
      document.getElementById(`mix-val-${code}`).textContent = `${val}%`;
      updateMixResultBox();
    });

    document.getElementById("btn-reset-mix").addEventListener("click", () => {
      const entries = Object.entries(state.mixCalc);
      const sum = entries.reduce((acc, [, v]) => acc + v, 0);
      if (sum <= 0) {
        state.mixCalc = { CD: 40, RS: 30, PM: 15, BS: 15, FPW: 0, PL: 0 };
      } else {
        let running = 0;
        entries.forEach(([k, v], idx) => {
          if (idx === entries.length - 1) {
            state.mixCalc[k] = Math.max(0, 100 - running);
          } else {
            const norm = Math.round((v / sum) * 100);
            state.mixCalc[k] = norm;
            running += norm;
          }
        });
      }
      renderMixCalculator();
    });

    document.getElementById("btn-create-from-mix").addEventListener("click", () => {
      openNewBatchModal({ ...state.mixCalc });
    });

    // Empty workspace shortcuts inside batch grid
    document.getElementById("batch-grid").addEventListener("click", (e) => {
      if (e.target.closest("#btn-empty-new-batch")) {
        openNewBatchModal();
        return;
      }
      if (e.target.closest("#btn-empty-load-sample")) {
        state.batches = resetToSampleData(state.currentUser ? state.currentUser.id : undefined);
        state.selectedChartBatchIds = new Set(state.batches.map((b) => b.id));
        renderBatchesView();
        showToast("Loaded sample study (T1–T5) into your workspace.");
      }
    });

    // Auth Events
    document.querySelectorAll("[data-auth-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchAuthTab(btn.getAttribute("data-auth-tab")));
    });

    document.getElementById("auth-saved-profiles").addEventListener("click", (e) => {
      const chip = e.target.closest("[data-fill-username]");
      if (!chip) return;
      switchAuthTab("login");
      document.getElementById("login-username").value = chip.getAttribute("data-fill-username");
      document.getElementById("login-password").focus();
    });

    document.getElementById("form-login").addEventListener("submit", (e) => {
      e.preventDefault();
      const res = loginUser({
        username: document.getElementById("login-username").value,
        password: document.getElementById("login-password").value
      });
      if (!res.ok) {
        showAuthError(res.error);
        return;
      }
      document.getElementById("login-password").value = "";
      enterAppForUser(res.user);
      showToast(`Welcome back, ${res.user.name}`);
    });

    document.getElementById("btn-demo-login").addEventListener("click", () => {
      const res = loginDemo();
      if (!res.ok) {
        showAuthError(res.error);
        return;
      }
      enterAppForUser(res.user);
      showToast("Signed in to Demo Study Account");
    });

    document.getElementById("form-register").addEventListener("submit", (e) => {
      e.preventDefault();
      const res = registerUser({
        name: document.getElementById("reg-name").value,
        role: document.getElementById("reg-role").value,
        username: document.getElementById("reg-username").value,
        password: document.getElementById("reg-password").value,
        seedSample: document.getElementById("reg-seed-sample").checked
      });
      if (!res.ok) {
        showAuthError(res.error);
        return;
      }
      document.getElementById("form-register").reset();
      enterAppForUser(res.user);
      showToast(`Account created for ${res.user.name}`);
    });

    document.getElementById("btn-logout").addEventListener("click", () => {
      logout();
      showAuthScreen("login");
      showToast("Signed out.");
    });
  }

  // Boot
  initEvents();
  const activeUser = getCurrentUser();
  if (activeUser) {
    enterAppForUser(activeUser);
  } else {
    showAuthScreen("login");
  }
})();
