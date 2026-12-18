(function (global) {
  "use strict";

  const STORAGE_KEY = "vermitrack_experiments_v1";

  const SUBSTRATE_CATALOG = {
    CD: {
      code: "CD",
      name: "Cow Dung",
      role: "Baseline & Microbial Inoculum",
      typicalCN: 22.0,
      typicalMoisture: 74,
      typicalOC: 34.0,
      typicalN: 1.55,
      color: "#6b4f35",
      notes: "Standard bedding & microbial starter (notes: CD). Stabilizes pH and boosts earthworm acclimation."
    },
    RS: {
      code: "RS",
      name: "Rice Straw (Paddy Straw)",
      role: "High-C Lignocellulosic Bulking",
      typicalCN: 64.0,
      typicalMoisture: 14,
      typicalOC: 42.5,
      typicalN: 0.66,
      color: "#b5892e",
      notes: "Carbon-rich bulking fiber (notes: RS / PS). Balances N-rich wastes and improves bed aeration."
    },
    PM: {
      code: "PM",
      name: "Pressmud",
      role: "Sugarcane Filter Cake (Ca, P, Micronutrients)",
      typicalCN: 18.5,
      typicalMoisture: 66,
      typicalOC: 31.5,
      typicalN: 1.70,
      color: "#4d385c",
      notes: "Nutrient-dense sugar mill byproduct (notes: PM). Raises Ca, Mg, P, and Fe in finished casts."
    },
    BS: {
      code: "BS",
      name: "Biogas Slurry",
      role: "Digested N & Moisture Amendment",
      typicalCN: 13.5,
      typicalMoisture: 82,
      typicalOC: 25.0,
      typicalN: 1.85,
      color: "#2d6a78",
      notes: "Anaerobically digested slurry (notes: BS). Accelerates C/N reduction and microbial turnover."
    },
    FPW: {
      code: "FPW",
      name: "Fish Processing Waste",
      role: "High-N / Protein & P/Ca Source",
      typicalCN: 6.2,
      typicalMoisture: 74,
      typicalOC: 29.0,
      typicalN: 4.68,
      color: "#c4682b",
      notes: "High nitrogen & bone-mineral amendment. Best paired with RS + CD (15–25%) to keep C/N > 20 initially and avoid ammonia stress."
    },
    PL: {
      code: "PL",
      name: "Poultry Litter",
      role: "High-N Amendment",
      typicalCN: 11.5,
      typicalMoisture: 40,
      typicalOC: 28.0,
      typicalN: 2.43,
      color: "#7f6382",
      notes: "Optional high-N amendment noted in lab sheet (notes: PL). Pre-compost 7–10 days before worm inoculation."
    }
  };

  const SERIES_COLORS = [
    "#1e4d3b",
    "#c4682b",
    "#2b6cb0",
    "#7c4d8b",
    "#b5892e",
    "#1f7a4c",
    "#b83737",
    "#0f766e"
  ];

  function createSampleData() {
    return [
      {
        id: "batch-t1",
        code: "T1",
        name: "Control: Cow Dung + Rice Straw",
        species: "Eisenia fetida",
        student: "Anand",
        replicate: "R1 (10 kg bed)",
        startDate: "2026-10-15",
        mixRatio: { CD: 50, RS: 50 },
        readings: [
          {
            id: "r-t1-0", day: 0, date: "2026-10-15", student: "Anand",
            moisture: 71.0, ph: 7.45, temp: 26.2, wormWeight: 100.0, wormCount: 150, cocoonCount: 0,
            oc: 38.2, n: 1.08, cn: 35.4, p: 0.42, k: 0.78, ca: 1.12, mg: 0.38, fe: 980, mn: 165, cu: 24.5, ec: 1.62,
            notes: "Pre-decomposed 10 days before inoculating Eisenia fetida."
          },
          {
            id: "r-t1-15", day: 15, date: "2026-10-30", student: "Anand",
            moisture: 68.5, ph: 7.28, temp: 25.8, wormWeight: 128.4, wormCount: 152, cocoonCount: 18,
            oc: 34.0, n: 1.24, cn: 27.4, p: null, k: null, ca: null, mg: null, fe: null, mn: null, cu: null, ec: 1.75,
            notes: "Active feeding along straw surface; watered 400 mL."
          },
          {
            id: "r-t1-30", day: 30, date: "2026-11-14", student: "Anand",
            moisture: 67.2, ph: 7.12, temp: 25.1, wormWeight: 164.0, wormCount: 178, cocoonCount: 62,
            oc: 29.8, n: 1.42, cn: 21.0, p: 0.56, k: 0.94, ca: 1.34, mg: 0.45, fe: 1120, mn: 184, cu: 28.0, ec: 1.92,
            notes: "Casts visible in upper 10 cm."
          },
          {
            id: "r-t1-45", day: 45, date: "2026-11-29", student: "Anand",
            moisture: 65.4, ph: 7.01, temp: 24.4, wormWeight: 196.5, wormCount: 224, cocoonCount: 110,
            oc: 26.4, n: 1.54, cn: 17.1, p: null, k: null, ca: null, mg: null, fe: null, mn: null, cu: null, ec: 2.04,
            notes: "Entered target C/N 10–20 maturity range."
          },
          {
            id: "r-t1-60", day: 60, date: "2026-12-14", student: "Anand",
            moisture: 63.8, ph: 6.95, temp: 23.9, wormWeight: 218.0, wormCount: 268, cocoonCount: 142,
            oc: 24.1, n: 1.62, cn: 14.9, p: 0.68, k: 1.14, ca: 1.56, mg: 0.52, fe: 1240, mn: 202, cu: 31.4, ec: 2.18,
            notes: "Harvest-ready dark earthy odor, uniform granular texture."
          }
        ]
      },
      {
        id: "batch-t2",
        code: "T2",
        name: "Pressmud + Biogas Slurry + Rice Straw",
        species: "Eisenia fetida",
        student: "Jaydeep",
        replicate: "R1 (10 kg bed)",
        startDate: "2026-10-15",
        mixRatio: { CD: 30, RS: 25, PM: 30, BS: 15 },
        readings: [
          {
            id: "r-t2-0", day: 0, date: "2026-10-15", student: "Jaydeep",
            moisture: 73.5, ph: 7.52, temp: 26.8, wormWeight: 100.0, wormCount: 150, cocoonCount: 0,
            oc: 34.8, n: 1.38, cn: 25.2, p: 0.64, k: 0.92, ca: 1.78, mg: 0.49, fe: 1290, mn: 195, cu: 30.2, ec: 2.05,
            notes: "Pressmud + biogas slurry blended smoothly with chopped RS."
          },
          {
            id: "r-t2-15", day: 15, date: "2026-10-30", student: "Jaydeep",
            moisture: 71.2, ph: 7.31, temp: 26.1, wormWeight: 142.5, wormCount: 158, cocoonCount: 34,
            oc: 30.2, n: 1.58, cn: 19.1, p: null, k: null, ca: null, mg: null, fe: null, mn: null, cu: null, ec: 2.21,
            notes: "Rapid colonization; C/N already crossed below 20."
          },
          {
            id: "r-t2-30", day: 30, date: "2026-11-14", student: "Jaydeep",
            moisture: 69.0, ph: 7.18, temp: 25.3, wormWeight: 194.0, wormCount: 205, cocoonCount: 98,
            oc: 26.8, n: 1.79, cn: 15.0, p: 0.88, k: 1.19, ca: 2.18, mg: 0.64, fe: 1510, mn: 228, cu: 36.8, ec: 2.38,
            notes: "Strong cocoon deposition."
          },
          {
            id: "r-t2-45", day: 45, date: "2026-11-29", student: "Jaydeep",
            moisture: 66.8, ph: 7.04, temp: 24.7, wormWeight: 241.0, wormCount: 274, cocoonCount: 165,
            oc: 24.2, n: 1.94, cn: 12.5, p: null, k: null, ca: null, mg: null, fe: null, mn: null, cu: null, ec: 2.52,
            notes: "High cast density; minimal undigested fiber remaining."
          },
          {
            id: "r-t2-60", day: 60, date: "2026-12-14", student: "Jaydeep",
            moisture: 64.5, ph: 6.98, temp: 24.0, wormWeight: 276.0, wormCount: 332, cocoonCount: 218,
            oc: 22.8, n: 2.04, cn: 11.2, p: 1.06, k: 1.38, ca: 2.46, mg: 0.74, fe: 1690, mn: 252, cu: 41.2, ec: 2.64,
            notes: "Highest biomass & mineral enrichment among agro-waste blends."
          }
        ]
      },
      {
        id: "batch-t3",
        code: "T3",
        name: "Rice Straw + Biogas Slurry + CD",
        species: "Eisenia fetida",
        student: "Neha",
        replicate: "R1 (10 kg bed)",
        startDate: "2026-10-15",
        mixRatio: { CD: 40, RS: 35, BS: 25 },
        readings: [
          {
            id: "r-t3-0", day: 0, date: "2026-10-15", student: "Neha",
            moisture: 74.8, ph: 7.48, temp: 26.5, wormWeight: 100.0, wormCount: 150, cocoonCount: 0,
            oc: 36.1, n: 1.24, cn: 29.1, p: 0.51, k: 0.85, ca: 1.28, mg: 0.41, fe: 1060, mn: 174, cu: 26.4, ec: 1.84,
            notes: "Biogas slurry provided high initial moisture."
          },
          {
            id: "r-t3-15", day: 15, date: "2026-10-30", student: "Neha",
            moisture: 71.9, ph: 7.30, temp: 25.9, wormWeight: 135.2, wormCount: 154, cocoonCount: 25,
            oc: 31.6, n: 1.44, cn: 21.9, p: null, k: null, ca: null, mg: null, fe: null, mn: null, cu: null, ec: 1.98,
            notes: "Good aeration; no waterlogging."
          },
          {
            id: "r-t3-30", day: 30, date: "2026-11-14", student: "Neha",
            moisture: 68.4, ph: 7.15, temp: 25.0, wormWeight: 179.0, wormCount: 192, cocoonCount: 78,
            oc: 27.9, n: 1.63, cn: 17.1, p: 0.70, k: 1.04, ca: 1.52, mg: 0.51, fe: 1210, mn: 198, cu: 30.8, ec: 2.15,
            notes: "Straw softening rapidly."
          },
          {
            id: "r-t3-45", day: 45, date: "2026-11-29", student: "Neha",
            moisture: 66.0, ph: 7.02, temp: 24.5, wormWeight: 216.0, wormCount: 242, cocoonCount: 134,
            oc: 25.1, n: 1.76, cn: 14.3, p: null, k: null, ca: null, mg: null, fe: null, mn: null, cu: null, ec: 2.26,
            notes: "Uniform cast formation."
          },
          {
            id: "r-t3-60", day: 60, date: "2026-12-14", student: "Neha",
            moisture: 64.0, ph: 6.96, temp: 23.8, wormWeight: 242.5, wormCount: 294, cocoonCount: 176,
            oc: 23.4, n: 1.85, cn: 12.6, p: 0.84, k: 1.24, ca: 1.75, mg: 0.59, fe: 1360, mn: 216, cu: 34.0, ec: 2.39,
            notes: "Stable C/N within 10–20 target."
          }
        ]
      },
      {
        id: "batch-t4",
        code: "T4",
        name: "Fish Processing Waste + Rice Straw + CD",
        species: "Eudrilus eugeniae",
        student: "Darshil",
        replicate: "R1 (10 kg bed)",
        startDate: "2026-10-15",
        mixRatio: { CD: 40, RS: 40, FPW: 20 },
        readings: [
          {
            id: "r-t4-0", day: 0, date: "2026-10-15", student: "Darshil",
            moisture: 72.4, ph: 7.68, temp: 27.9, wormWeight: 100.0, wormCount: 150, cocoonCount: 0,
            oc: 35.4, n: 1.54, cn: 23.0, p: 0.72, k: 0.81, ca: 1.94, mg: 0.44, fe: 1090, mn: 162, cu: 29.0, ec: 2.32,
            notes: "Fish waste pre-composted 14 days with RS+CD to eliminate thermophilic spike."
          },
          {
            id: "r-t4-15", day: 15, date: "2026-10-30", student: "Darshil",
            moisture: 70.1, ph: 7.42, temp: 26.6, wormWeight: 146.0, wormCount: 156, cocoonCount: 30,
            oc: 30.8, n: 1.78, cn: 17.3, p: null, k: null, ca: null, mg: null, fe: null, mn: null, cu: null, ec: 2.48,
            notes: "No foul odor after day 10; active Eudrilus burrowing."
          },
          {
            id: "r-t4-30", day: 30, date: "2026-11-14", student: "Darshil",
            moisture: 67.8, ph: 7.21, temp: 25.4, wormWeight: 208.5, wormCount: 198, cocoonCount: 89,
            oc: 27.0, n: 1.98, cn: 13.6, p: 1.02, k: 1.02, ca: 2.38, mg: 0.56, fe: 1280, mn: 185, cu: 34.2, ec: 2.68,
            notes: "Noticeable increase in P and Ca from fish bone breakdown."
          },
          {
            id: "r-t4-45", day: 45, date: "2026-11-29", student: "Darshil",
            moisture: 65.5, ph: 7.06, temp: 24.6, wormWeight: 262.0, wormCount: 258, cocoonCount: 152,
            oc: 24.5, n: 2.14, cn: 11.4, p: null, k: null, ca: null, mg: null, fe: null, mn: null, cu: null, ec: 2.79,
            notes: "High protein substrate accelerated worm weight gain."
          },
          {
            id: "r-t4-60", day: 60, date: "2026-12-14", student: "Darshil",
            moisture: 63.2, ph: 6.94, temp: 24.1, wormWeight: 292.0, wormCount: 318, cocoonCount: 204,
            oc: 22.9, n: 2.26, cn: 10.1, p: 1.24, k: 1.18, ca: 2.72, mg: 0.63, fe: 1410, mn: 204, cu: 37.9, ec: 2.91,
            notes: "Highest N, P, Ca and worm biomass gain; C/N right at lower 10.1 boundary."
          }
        ]
      },
      {
        id: "batch-t5",
        code: "T5",
        name: "Pressmud + Fish Waste + Rice Straw",
        species: "Eudrilus eugeniae",
        student: "Krushna",
        replicate: "R1 (10 kg bed)",
        startDate: "2026-10-15",
        mixRatio: { CD: 30, RS: 35, PM: 20, FPW: 15 },
        readings: [
          {
            id: "r-t5-0", day: 0, date: "2026-10-15", student: "Krushna",
            moisture: 71.8, ph: 7.60, temp: 27.4, wormWeight: 100.0, wormCount: 150, cocoonCount: 0,
            oc: 34.9, n: 1.49, cn: 23.4, p: 0.74, k: 0.90, ca: 2.08, mg: 0.51, fe: 1250, mn: 188, cu: 31.5, ec: 2.28,
            notes: "Combined agro-industrial + marine waste trial."
          },
          {
            id: "r-t5-15", day: 15, date: "2026-10-30", student: "Krushna",
            moisture: 69.4, ph: 7.35, temp: 26.2, wormWeight: 149.0, wormCount: 160, cocoonCount: 38,
            oc: 30.1, n: 1.72, cn: 17.5, p: null, k: null, ca: null, mg: null, fe: null, mn: null, cu: null, ec: 2.41,
            notes: "Steady moisture retention from pressmud."
          },
          {
            id: "r-t5-30", day: 30, date: "2026-11-14", student: "Krushna",
            moisture: 67.5, ph: 7.16, temp: 25.1, wormWeight: 214.0, wormCount: 212, cocoonCount: 106,
            oc: 26.2, n: 1.92, cn: 13.6, p: 1.04, k: 1.15, ca: 2.52, mg: 0.66, fe: 1490, mn: 222, cu: 37.6, ec: 2.58,
            notes: "Excellent granulation."
          },
          {
            id: "r-t5-45", day: 45, date: "2026-11-29", student: "Krushna",
            moisture: 65.2, ph: 7.02, temp: 24.4, wormWeight: 268.0, wormCount: 276, cocoonCount: 174,
            oc: 23.9, n: 2.09, cn: 11.4, p: null, k: null, ca: null, mg: null, fe: null, mn: null, cu: null, ec: 2.71,
            notes: "High clitellate worm proportion."
          },
          {
            id: "r-t5-60", day: 60, date: "2026-12-14", student: "Krushna",
            moisture: 63.6, ph: 6.97, temp: 23.9, wormWeight: 304.0, wormCount: 344, cocoonCount: 229,
            oc: 22.1, n: 2.20, cn: 10.0, p: 1.28, k: 1.34, ca: 2.84, mg: 0.75, fe: 1640, mn: 248, cu: 42.1, ec: 2.82,
            notes: "Peak mineral & worm reproduction performance."
          }
        ]
      }
    ];
  }

  function storageKeyFor(userId) {
    return userId ? `vermitrack_data_${userId}` : STORAGE_KEY;
  }

  function hasUserData(userId) {
    return localStorage.getItem(storageKeyFor(userId)) !== null;
  }

  function loadBatches(userId) {
    const key = storageKeyFor(userId);
    try {
      const raw = localStorage.getItem(key);
      if (raw !== null) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch (err) {
      console.warn("Failed to read stored batches:", err);
    }
    if (!userId) {
      const seed = createSampleData();
      saveBatches(seed, userId);
      return seed;
    }
    return [];
  }

  function saveBatches(batches, userId) {
    try {
      localStorage.setItem(storageKeyFor(userId), JSON.stringify(batches));
    } catch (err) {
      console.warn("Failed to save batches:", err);
    }
  }

  function resetToSampleData(userId) {
    const seed = createSampleData();
    saveBatches(seed, userId);
    return seed;
  }

  global.VermiData = {
    SUBSTRATE_CATALOG,
    SERIES_COLORS,
    hasUserData,
    loadBatches,
    saveBatches,
    resetToSampleData,
    createSampleData
  };
})(window);
