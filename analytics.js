(function (global) {
  "use strict";

  function sortReadings(readings) {
    return [...(readings || [])].sort((a, b) => (a.day ?? 0) - (b.day ?? 0));
  }

  function latestLabValue(readings, field) {
    const sorted = sortReadings(readings);
    for (let i = sorted.length - 1; i >= 0; i--) {
      const val = sorted[i][field];
      if (val !== null && val !== undefined && val !== "" && !Number.isNaN(Number(val))) {
        return Number(val);
      }
    }
    return null;
  }

  function firstLabValue(readings, field) {
    const sorted = sortReadings(readings);
    for (let i = 0; i < sorted.length; i++) {
      const val = sorted[i][field];
      if (val !== null && val !== undefined && val !== "" && !Number.isNaN(Number(val))) {
        return Number(val);
      }
    }
    return null;
  }

  function classifyCN(cn) {
    if (cn === null || cn === undefined || Number.isNaN(cn)) {
      return { label: "No C/N", className: "status-active", code: "none" };
    }
    if (cn > 20) {
      return { label: "Active (C/N > 20)", className: "status-active", code: "active" };
    }
    if (cn >= 10) {
      return { label: "Mature (10–20)", className: "status-mature", code: "mature" };
    }
    return { label: "Low C/N (< 10)", className: "status-low", code: "low" };
  }

  function computeBatchMetrics(batch) {
    const sorted = sortReadings(batch.readings);
    const first = sorted[0] || {};
    const latest = sorted[sorted.length - 1] || {};

    const initialDay = Number(first.day ?? 0);
    const latestDay = Number(latest.day ?? 0);
    const elapsedDays = Math.max(0, latestDay - initialDay);

    const initialWeight = Number(first.wormWeight ?? 0);
    const latestWeight = Number(latest.wormWeight ?? initialWeight);
    const weightGain = latestWeight - initialWeight;
    const weightGainPct = initialWeight > 0 ? (weightGain / initialWeight) * 100 : 0;
    const dailyGrowthRate = elapsedDays > 0 ? weightGain / elapsedDays : 0;

    const initialCN = firstLabValue(sorted, "cn");
    const latestCN = latestLabValue(sorted, "cn");
    const cnChange = initialCN !== null && latestCN !== null ? latestCN - initialCN : null;
    const cnReductionPct =
      initialCN !== null && latestCN !== null && initialCN > 0
        ? ((initialCN - latestCN) / initialCN) * 100
        : null;

    const initialN = firstLabValue(sorted, "n");
    const latestN = latestLabValue(sorted, "n");
    const nGainPct =
      initialN !== null && latestN !== null && initialN > 0
        ? ((latestN - initialN) / initialN) * 100
        : null;

    const latestP = latestLabValue(sorted, "p");
    const latestK = latestLabValue(sorted, "k");
    const latestCa = latestLabValue(sorted, "ca");
    const latestMg = latestLabValue(sorted, "mg");
    const latestFe = latestLabValue(sorted, "fe");
    const latestMn = latestLabValue(sorted, "mn");
    const latestCu = latestLabValue(sorted, "cu");
    const latestEC = latestLabValue(sorted, "ec");

    return {
      sortedReadings: sorted,
      readingCount: sorted.length,
      initialDay,
      latestDay,
      elapsedDays,
      initialWeight,
      latestWeight,
      weightGain,
      weightGainPct,
      dailyGrowthRate,
      initialCount: first.wormCount ?? null,
      latestCount: latest.wormCount ?? null,
      latestCocoons: latest.cocoonCount ?? null,
      latestMoisture: latest.moisture ?? null,
      latestPH: latest.ph ?? null,
      latestTemp: latest.temp ?? null,
      initialCN,
      latestCN,
      cnChange,
      cnReductionPct,
      cnStatus: classifyCN(latestCN),
      initialN,
      latestN,
      nGainPct,
      latestP,
      latestK,
      latestCa,
      latestMg,
      latestFe,
      latestMn,
      latestCu,
      latestEC
    };
  }

  function estimateMixProperties(mixRatio, catalog) {
    let totalParts = 0;
    let weightedOC = 0;
    let weightedN = 0;
    let weightedMoisture = 0;

    Object.entries(mixRatio || {}).forEach(([code, pct]) => {
      const part = Number(pct) || 0;
      const sub = catalog[code];
      if (part > 0 && sub) {
        totalParts += part;
        weightedOC += part * sub.typicalOC;
        weightedN += part * sub.typicalN;
        weightedMoisture += part * sub.typicalMoisture;
      }
    });

    if (totalParts <= 0 || weightedN <= 0) {
      return { totalParts: 0, estCN: null, estMoisture: null, estOC: null, estN: null };
    }

    const estOC = weightedOC / totalParts;
    const estN = weightedN / totalParts;
    return {
      totalParts,
      estOC,
      estN,
      estCN: estOC / estN,
      estMoisture: weightedMoisture / totalParts
    };
  }

  function formatMixSummary(mixRatio) {
    return Object.entries(mixRatio || {})
      .filter(([, val]) => Number(val) > 0)
      .map(([code, val]) => `${code} ${val}%`)
      .join(" · ");
  }

  function fmt(val, decimals = 1, fallback = "—") {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return fallback;
    return Number(val).toFixed(decimals);
  }

  function generateCSV(batches) {
    const headers = [
      "Batch_Code",
      "Treatment_Name",
      "Mix_Ratio",
      "Species",
      "Day",
      "Date",
      "Initial_Worm_g",
      "Latest_Worm_g",
      "Worm_Gain_g",
      "Worm_Gain_Pct",
      "Growth_Rate_g_day",
      "Initial_CN",
      "Latest_CN",
      "CN_Change",
      "CN_Reduction_Pct",
      "Moisture_Pct",
      "pH",
      "Temp_C",
      "OC_Pct",
      "N_Pct",
      "P_Pct",
      "K_Pct",
      "Ca_Pct",
      "Mg_Pct",
      "EC_dSm",
      "Fe_mg_kg",
      "Mn_mg_kg",
      "Cu_mg_kg"
    ];

    const rows = batches.map((b) => {
      const m = computeBatchMetrics(b);
      const latest = m.sortedReadings[m.sortedReadings.length - 1] || {};
      const cols = [
        b.code,
        `"${(b.name || "").replace(/"/g, '""')}"`,
        `"${formatMixSummary(b.mixRatio)}"`,
        `"${b.species || ""}"`,
        m.latestDay,
        latest.date || "",
        fmt(m.initialWeight, 1, ""),
        fmt(m.latestWeight, 1, ""),
        fmt(m.weightGain, 1, ""),
        fmt(m.weightGainPct, 1, ""),
        fmt(m.dailyGrowthRate, 2, ""),
        fmt(m.initialCN, 1, ""),
        fmt(m.latestCN, 1, ""),
        fmt(m.cnChange, 1, ""),
        fmt(m.cnReductionPct, 1, ""),
        fmt(m.latestMoisture, 1, ""),
        fmt(m.latestPH, 2, ""),
        fmt(m.latestTemp, 1, ""),
        fmt(latestLabValue(m.sortedReadings, "oc"), 1, ""),
        fmt(m.latestN, 2, ""),
        fmt(m.latestP, 2, ""),
        fmt(m.latestK, 2, ""),
        fmt(m.latestCa, 2, ""),
        fmt(m.latestMg, 2, ""),
        fmt(m.latestEC, 2, ""),
        fmt(m.latestFe, 0, ""),
        fmt(m.latestMn, 0, ""),
        fmt(m.latestCu, 1, "")
      ];
      return cols.join(",");
    });

    return [headers.join(","), ...rows].join("\n");
  }

  function generateLatexTable(batches) {
    const lines = [
      "\\begin{table}[htbp]",
      "\\centering",
      "\\caption{Vermicomposting earthworm biomass growth, C/N stabilization, and final nutrient profile across treatments.}",
      "\\label{tab:vermicompost_summary}",
      "\\begin{tabular}{llrrrrrrr}",
      "\\hline",
      "Code & Treatment & Gain (\\%) & C/N$_0$ & C/N$_f$ & $\\Delta$C/N (\\%) & N (\\%) & P (\\%) & K (\\%) \\\\",
      "\\hline"
    ];

    batches.forEach((b) => {
      const m = computeBatchMetrics(b);
      const safeName = (b.name || "").replace(/&/g, "\\&").replace(/%/g, "\\%");
      lines.push(
        `${b.code} & ${safeName} & ${fmt(m.weightGainPct, 1)} & ${fmt(m.initialCN, 1)} & ${fmt(m.latestCN, 1)} & ${fmt(m.cnReductionPct, 1)} & ${fmt(m.latestN, 2)} & ${fmt(m.latestP, 2)} & ${fmt(m.latestK, 2)} \\\\`
      );
    });

    lines.push("\\hline", "\\end{tabular}", "\\end{table}");
    return lines.join("\n");
  }

  function computePctEnrichment(batch, field) {
    const sorted = sortReadings(batch.readings);
    const initial = firstLabValue(sorted, field);
    const latest = latestLabValue(sorted, field);
    if (initial === null || latest === null || initial <= 0) return null;
    return ((latest - initial) / initial) * 100;
  }

  global.VermiAnalytics = {
    sortReadings,
    latestLabValue,
    firstLabValue,
    classifyCN,
    computeBatchMetrics,
    computePctEnrichment,
    estimateMixProperties,
    formatMixSummary,
    fmt,
    generateCSV,
    generateLatexTable
  };
})(window);
