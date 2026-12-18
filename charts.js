(function (global) {
  "use strict";

  const { SERIES_COLORS } = global.VermiData;
  const { sortReadings, computeBatchMetrics, computePctEnrichment, fmt } = global.VermiAnalytics;

  const SVG_NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs = {}, text = null) {
    const node = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => {
      if (v !== null && v !== undefined) node.setAttribute(k, String(v));
    });
    if (text !== null) node.textContent = text;
    return node;
  }

  function niceMax(val, stepHint = 5) {
    if (!Number.isFinite(val) || val <= 0) return stepHint;
    const raw = val * 1.12;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    let nice = 10;
    if (norm <= 1.2) nice = 1.2;
    else if (norm <= 1.5) nice = 1.5;
    else if (norm <= 2) nice = 2;
    else if (norm <= 2.5) nice = 2.5;
    else if (norm <= 3) nice = 3;
    else if (norm <= 4) nice = 4;
    else if (norm <= 5) nice = 5;
    else if (norm <= 6) nice = 6;
    else if (norm <= 8) nice = 8;
    return nice * mag;
  }

  function attachTooltip(container, svg) {
    let tip = container.querySelector(".chart-tooltip");
    if (!tip) {
      tip = document.createElement("div");
      tip.className = "chart-tooltip";
      tip.hidden = true;
      container.appendChild(tip);
    }

    svg.addEventListener("mousemove", (e) => {
      const target = e.target.closest("[data-tip]");
      if (!target) {
        tip.hidden = true;
        return;
      }
      tip.innerHTML = target.getAttribute("data-tip");
      tip.hidden = false;
      const rect = container.getBoundingClientRect();
      const left = Math.min(rect.width - tip.offsetWidth - 8, Math.max(8, e.clientX - rect.left + 12));
      const top = Math.max(8, e.clientY - rect.top - tip.offsetHeight - 10);
      tip.style.left = `${left}px`;
      tip.style.top = `${top}px`;
    });

    svg.addEventListener("mouseleave", () => {
      tip.hidden = true;
    });
  }

  function renderEmptyChart(container, msg) {
    container.innerHTML = `<div style="padding:36px 16px;text-align:center;color:#55655c;font-size:0.88rem;border:1px dashed #dde3d5;border-radius:10px;">${msg}</div>`;
  }

  function drawLegend(svg, items, xStart, yStart, width) {
    let x = xStart;
    let y = yStart;
    items.forEach((item) => {
      const estW = item.label.length * 6.5 + 26;
      if (x + estW > width - 16 && x > xStart) {
        x = xStart;
        y += 18;
      }
      svg.appendChild(el("rect", { x, y: y - 8, width: 10, height: 10, rx: 2, fill: item.color }));
      svg.appendChild(
        el("text", { x: x + 14, y, fill: "#17231d", "font-size": 11, "font-weight": 600 }, item.label)
      );
      x += estW;
    });
  }

  function renderLineChart(container, { batches, field, yLabel, yMinForced = null, yMaxForced = null, band = null, refLine = null }) {
    container.innerHTML = "";
    if (!batches.length) {
      return renderEmptyChart(container, "Select at least one treatment above to display the figure.");
    }

    const allDays = [];
    const allVals = [];
    const series = batches.map((b, idx) => {
      const pts = sortReadings(b.readings)
        .filter((r) => r[field] !== null && r[field] !== undefined && !Number.isNaN(Number(r[field])))
        .map((r) => {
          const day = Number(r.day);
          const val = Number(r[field]);
          allDays.push(day);
          allVals.push(val);
          return { day, val, date: r.date };
        });
      return {
        batch: b,
        color: SERIES_COLORS[idx % SERIES_COLORS.length],
        pts
      };
    });

    if (!allVals.length) {
      return renderEmptyChart(container, `No ${yLabel} measurements logged for the selected treatments.`);
    }

    const W = 640;
    const H = 340;
    const pad = { top: 44, right: 24, bottom: 48, left: 56 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const minDay = Math.min(0, ...allDays);
    const maxDay = Math.max(15, ...allDays);
    const rawMinY = yMinForced !== null ? yMinForced : Math.min(0, ...allVals);
    const rawMaxY = yMaxForced !== null ? yMaxForced : niceMax(Math.max(...allVals, band ? band.max : 0, refLine ? refLine.value : 0));

    const xScale = (d) => pad.left + ((d - minDay) / (maxDay - minDay || 1)) * plotW;
    const yScale = (v) => pad.top + plotH - ((v - rawMinY) / (rawMaxY - rawMinY || 1)) * plotH;

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, xmlns: SVG_NS });
    svg.appendChild(el("rect", { x: 0, y: 0, width: W, height: H, fill: "#ffffff" }));

    // Shaded optimal/target band
    if (band) {
      const yTop = Math.max(pad.top, yScale(Math.min(rawMaxY, band.max)));
      const yBot = Math.min(pad.top + plotH, yScale(Math.max(rawMinY, band.min)));
      if (yBot > yTop) {
        svg.appendChild(el("rect", { x: pad.left, y: yTop, width: plotW, height: yBot - yTop, fill: band.fill || "rgba(31,122,76,0.10)" }));
        svg.appendChild(
          el("text", { x: pad.left + plotW - 6, y: yTop + 13, "text-anchor": "end", fill: "#1f7a4c", "font-size": 10, "font-weight": 700 }, band.label)
        );
      }
    }

    // Y Gridlines
    const yTicks = 5;
    for (let i = 0; i <= yTicks; i++) {
      const v = rawMinY + ((rawMaxY - rawMinY) * i) / yTicks;
      const y = yScale(v);
      svg.appendChild(el("line", { x1: pad.left, y1: y, x2: pad.left + plotW, y2: y, stroke: "#e7ece0", "stroke-width": 1 }));
      svg.appendChild(
        el("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", fill: "#55655c", "font-size": 11 }, v.toFixed(rawMaxY <= 15 ? 1 : 0))
      );
    }

    // X Gridlines
    const uniqueDays = [...new Set(allDays)].sort((a, b) => a - b);
    const xTickVals = uniqueDays.length <= 8 ? uniqueDays : [0, 15, 30, 45, 60].filter((d) => d <= maxDay);
    xTickVals.forEach((d) => {
      const x = xScale(d);
      svg.appendChild(el("line", { x1: x, y1: pad.top, x2: x, y2: pad.top + plotH, stroke: "#f1f4ec", "stroke-width": 1 }));
      svg.appendChild(
        el("text", { x, y: pad.top + plotH + 18, "text-anchor": "middle", fill: "#55655c", "font-size": 11 }, `Day ${d}`)
      );
    });

    // Reference threshold line
    if (refLine && refLine.value >= rawMinY && refLine.value <= rawMaxY) {
      const ry = yScale(refLine.value);
      svg.appendChild(
        el("line", {
          x1: pad.left,
          y1: ry,
          x2: pad.left + plotW,
          y2: ry,
          stroke: refLine.color || "#b36b15",
          "stroke-width": 1.4,
          "stroke-dasharray": "5 4"
        })
      );
      svg.appendChild(
        el("text", { x: pad.left + 6, y: ry - 5, fill: refLine.color || "#b36b15", "font-size": 10, "font-weight": 700 }, refLine.label)
      );
    }

    // Axes
    svg.appendChild(el("line", { x1: pad.left, y1: pad.top, x2: pad.left, y2: pad.top + plotH, stroke: "#9aa89e", "stroke-width": 1.2 }));
    svg.appendChild(el("line", { x1: pad.left, y1: pad.top + plotH, x2: pad.left + plotW, y2: pad.top + plotH, stroke: "#9aa89e", "stroke-width": 1.2 }));

    // Axis titles
    svg.appendChild(
      el("text", { x: pad.left + plotW / 2, y: H - 8, "text-anchor": "middle", fill: "#17231d", "font-size": 12, "font-weight": 600 }, "Composting Duration (Days)")
    );
    svg.appendChild(
      el("text", {
        x: 16,
        y: pad.top + plotH / 2,
        transform: `rotate(-90 16 ${pad.top + plotH / 2})`,
        "text-anchor": "middle",
        fill: "#17231d",
        "font-size": 12,
        "font-weight": 600
      }, yLabel)
    );

    // Series paths & points
    series.forEach((s) => {
      if (!s.pts.length) return;
      const dAttr = s.pts.map((p, i) => `${i === 0 ? "M" : "L"}${xScale(p.day).toFixed(1)},${yScale(p.val).toFixed(1)}`).join(" ");
      svg.appendChild(el("path", { d: dAttr, fill: "none", stroke: s.color, "stroke-width": 2.4, "stroke-linejoin": "round", "stroke-linecap": "round" }));

      s.pts.forEach((p) => {
        const cx = xScale(p.day);
        const cy = yScale(p.val);
        const tip = `<strong>${s.batch.code}</strong> (Day ${p.day})<br>${yLabel}: <strong>${p.val.toFixed(p.val < 15 ? 2 : 1)}</strong>`;
        svg.appendChild(
          el("circle", {
            cx,
            cy,
            r: 4.5,
            fill: "#ffffff",
            stroke: s.color,
            "stroke-width": 2.3,
            "data-tip": tip,
            style: "cursor:pointer"
          })
        );
      });
    });

    // Legend
    drawLegend(
      svg,
      series.map((s) => ({ color: s.color, label: `${s.batch.code}: ${s.batch.name.slice(0, 20)}` })),
      pad.left,
      18,
      W
    );

    container.appendChild(svg);
    attachTooltip(container, svg);
  }

  function renderGroupedBarChart(container, { categories, groups, yLabel, decimals = 1 }) {
    container.innerHTML = "";
    if (!categories.length || !groups.length) {
      return renderEmptyChart(container, "Select at least one treatment with logged values.");
    }

    const allVals = [];
    groups.forEach((g) => g.values.forEach((v) => { if (v !== null && v !== undefined) allVals.push(v); }));
    if (!allVals.length) {
      return renderEmptyChart(container, `No measurements recorded yet for ${yLabel}.`);
    }

    const W = 640;
    const H = 340;
    const pad = { top: 44, right: 20, bottom: 54, left: 58 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const maxY = niceMax(Math.max(...allVals));
    const yScale = (v) => pad.top + plotH - (v / (maxY || 1)) * plotH;

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, xmlns: SVG_NS });
    svg.appendChild(el("rect", { x: 0, y: 0, width: W, height: H, fill: "#ffffff" }));

    // Gridlines
    const ticks = 5;
    for (let i = 0; i <= ticks; i++) {
      const v = (maxY * i) / ticks;
      const y = yScale(v);
      svg.appendChild(el("line", { x1: pad.left, y1: y, x2: pad.left + plotW, y2: y, stroke: "#e7ece0", "stroke-width": 1 }));
      svg.appendChild(
        el("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", fill: "#55655c", "font-size": 11 }, maxY <= 10 ? v.toFixed(1) : Math.round(v))
      );
    }

    // Axes
    svg.appendChild(el("line", { x1: pad.left, y1: pad.top, x2: pad.left, y2: pad.top + plotH, stroke: "#9aa89e", "stroke-width": 1.2 }));
    svg.appendChild(el("line", { x1: pad.left, y1: pad.top + plotH, x2: pad.left + plotW, y2: pad.top + plotH, stroke: "#9aa89e", "stroke-width": 1.2 }));

    svg.appendChild(
      el("text", {
        x: 16,
        y: pad.top + plotH / 2,
        transform: `rotate(-90 16 ${pad.top + plotH / 2})`,
        "text-anchor": "middle",
        fill: "#17231d",
        "font-size": 12,
        "font-weight": 600
      }, yLabel)
    );

    const catWidth = plotW / categories.length;
    const innerPad = Math.min(18, catWidth * 0.16);
    const barSlot = (catWidth - innerPad * 2) / groups.length;
    const barW = Math.min(34, Math.max(8, barSlot - 4));

    categories.forEach((cat, cIdx) => {
      const catX = pad.left + cIdx * catWidth;
      svg.appendChild(
        el("text", {
          x: catX + catWidth / 2,
          y: pad.top + plotH + 19,
          "text-anchor": "middle",
          fill: "#17231d",
          "font-size": 11,
          "font-weight": 700
        }, cat.label)
      );
      if (cat.sublabel) {
        svg.appendChild(
          el("text", {
            x: catX + catWidth / 2,
            y: pad.top + plotH + 34,
            "text-anchor": "middle",
            fill: "#55655c",
            "font-size": 9.5
          }, cat.sublabel)
        );
      }

      groups.forEach((g, gIdx) => {
        const val = g.values[cIdx];
        if (val === null || val === undefined || Number.isNaN(val)) return;
        const bx = catX + innerPad + gIdx * barSlot + (barSlot - barW) / 2;
        const by = yScale(val);
        const bh = Math.max(1, pad.top + plotH - by);
        const tip = `<strong>${cat.label}</strong> · ${g.name}<br>${yLabel}: <strong>${Number(val).toFixed(decimals)}</strong>`;
        svg.appendChild(
          el("rect", {
            x: bx,
            y: by,
            width: barW,
            height: bh,
            rx: 3,
            fill: g.color,
            "data-tip": tip,
            style: "cursor:pointer"
          })
        );
        if (barW >= 18) {
          svg.appendChild(
            el("text", {
              x: bx + barW / 2,
              y: by - 4,
              "text-anchor": "middle",
              fill: "#17231d",
              "font-size": 9.5,
              "font-weight": 600
            }, Number(val).toFixed(decimals > 1 ? 1 : decimals))
          );
        }
      });
    });

    drawLegend(
      svg,
      groups.map((g) => ({ color: g.color, label: g.name })),
      pad.left,
      18,
      W
    );

    container.appendChild(svg);
    attachTooltip(container, svg);
  }

  function renderScatterChart(container, { points, xLabel, yLabel }) {
    container.innerHTML = "";
    const valid = points.filter(
      (p) => p.x !== null && p.x !== undefined && !Number.isNaN(p.x) && p.y !== null && p.y !== undefined && !Number.isNaN(p.y)
    );
    if (!valid.length) {
      return renderEmptyChart(container, "Select treatments with both C/N and worm weight data.");
    }

    const W = 640;
    const H = 340;
    const pad = { top: 40, right: 30, bottom: 48, left: 60 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const minX = Math.max(0, Math.floor(Math.min(...valid.map((p) => p.x)) * 0.85));
    const maxX = niceMax(Math.max(...valid.map((p) => p.x), 10));
    const minY = Math.max(0, Math.floor(Math.min(...valid.map((p) => p.y)) * 0.85));
    const maxY = niceMax(Math.max(...valid.map((p) => p.y), 10));

    const xScale = (v) => pad.left + ((v - minX) / (maxX - minX || 1)) * plotW;
    const yScale = (v) => pad.top + plotH - ((v - minY) / (maxY - minY || 1)) * plotH;

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, xmlns: SVG_NS });
    svg.appendChild(el("rect", { x: 0, y: 0, width: W, height: H, fill: "#ffffff" }));

    for (let i = 0; i <= 5; i++) {
      const yv = minY + ((maxY - minY) * i) / 5;
      const y = yScale(yv);
      svg.appendChild(el("line", { x1: pad.left, y1: y, x2: pad.left + plotW, y2: y, stroke: "#e7ece0", "stroke-width": 1 }));
      svg.appendChild(el("text", { x: pad.left - 8, y: y + 4, "text-anchor": "end", fill: "#55655c", "font-size": 11 }, Math.round(yv)));

      const xv = minX + ((maxX - minX) * i) / 5;
      const x = xScale(xv);
      svg.appendChild(el("line", { x1: x, y1: pad.top, x2: x, y2: pad.top + plotH, stroke: "#f1f4ec", "stroke-width": 1 }));
      svg.appendChild(el("text", { x, y: pad.top + plotH + 18, "text-anchor": "middle", fill: "#55655c", "font-size": 11 }, Math.round(xv)));
    }

    // Study mean crosshairs
    const meanX = valid.reduce((a, p) => a + p.x, 0) / valid.length;
    const meanY = valid.reduce((a, p) => a + p.y, 0) / valid.length;
    svg.appendChild(el("line", { x1: xScale(meanX), y1: pad.top, x2: xScale(meanX), y2: pad.top + plotH, stroke: "#b36b15", "stroke-width": 1.1, "stroke-dasharray": "4 4" }));
    svg.appendChild(el("line", { x1: pad.left, y1: yScale(meanY), x2: pad.left + plotW, y2: yScale(meanY), stroke: "#b36b15", "stroke-width": 1.1, "stroke-dasharray": "4 4" }));
    svg.appendChild(el("text", { x: pad.left + plotW - 4, y: yScale(meanY) - 5, "text-anchor": "end", fill: "#b36b15", "font-size": 9.5, "font-weight": 600 }, `Mean Gain ${meanY.toFixed(0)}%`));

    // Axes
    svg.appendChild(el("line", { x1: pad.left, y1: pad.top, x2: pad.left, y2: pad.top + plotH, stroke: "#9aa89e", "stroke-width": 1.2 }));
    svg.appendChild(el("line", { x1: pad.left, y1: pad.top + plotH, x2: pad.left + plotW, y2: pad.top + plotH, stroke: "#9aa89e", "stroke-width": 1.2 }));
    svg.appendChild(el("text", { x: pad.left + plotW / 2, y: H - 8, "text-anchor": "middle", fill: "#17231d", "font-size": 12, "font-weight": 600 }, xLabel));
    svg.appendChild(
      el("text", {
        x: 16,
        y: pad.top + plotH / 2,
        transform: `rotate(-90 16 ${pad.top + plotH / 2})`,
        "text-anchor": "middle",
        fill: "#17231d",
        "font-size": 12,
        "font-weight": 600
      }, yLabel)
    );

    valid.forEach((p) => {
      const cx = xScale(p.x);
      const cy = yScale(p.y);
      const tip = `<strong>${p.code}</strong> — ${p.name}<br>${xLabel}: <strong>${p.x.toFixed(1)}%</strong><br>${yLabel}: <strong>+${p.y.toFixed(1)}%</strong>`;
      svg.appendChild(el("circle", { cx, cy, r: 8, fill: p.color, opacity: 0.88, stroke: "#ffffff", "stroke-width": 2, "data-tip": tip, style: "cursor:pointer" }));
      svg.appendChild(el("text", { x: cx + 11, y: cy + 4, fill: "#17231d", "font-size": 11, "font-weight": 700 }, p.code));
    });

    drawLegend(svg, valid.map((p) => ({ color: p.color, label: p.code })), pad.left, 18, W);
    container.appendChild(svg);
    attachTooltip(container, svg);
  }

  function renderRadarChart(container, { batches }) {
    container.innerHTML = "";
    if (!batches.length) {
      return renderEmptyChart(container, "Select at least one treatment to render the multi-metric profile.");
    }

    const axes = [
      { key: "weightGainPct", label: "Worm Gain (%)", getter: (m) => m.weightGainPct },
      { key: "cnReductionPct", label: "C/N Drop (%)", getter: (m) => m.cnReductionPct },
      { key: "latestN", label: "Final N (%)", getter: (m) => m.latestN },
      { key: "latestP", label: "Final P (%)", getter: (m) => m.latestP },
      { key: "latestK", label: "Final K (%)", getter: (m) => m.latestK },
      { key: "latestCa", label: "Final Ca (%)", getter: (m) => m.latestCa }
    ];

    const rawMatrix = batches.map((b) => {
      const m = computeBatchMetrics(b);
      return {
        batch: b,
        vals: axes.map((a) => {
          const v = a.getter(m);
          return v !== null && v !== undefined && !Number.isNaN(v) ? Math.max(0, Number(v)) : 0;
        })
      };
    });

    const axisMaxes = axes.map((_, i) => Math.max(1e-6, ...rawMatrix.map((row) => row.vals[i])));

    const W = 640;
    const H = 360;
    const cx = 250;
    const cy = 190;
    const radius = 118;

    const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, xmlns: SVG_NS });
    svg.appendChild(el("rect", { x: 0, y: 0, width: W, height: H, fill: "#ffffff" }));

    const angleFor = (idx) => -Math.PI / 2 + (idx * 2 * Math.PI) / axes.length;

    // Concentric rings (25%, 50%, 75%, 100%)
    [0.25, 0.5, 0.75, 1].forEach((lvl) => {
      const pts = axes
        .map((_, idx) => {
          const a = angleFor(idx);
          return `${(cx + Math.cos(a) * radius * lvl).toFixed(1)},${(cy + Math.sin(a) * radius * lvl).toFixed(1)}`;
        })
        .join(" ");
      svg.appendChild(el("polygon", { points: pts, fill: "none", stroke: "#e2e8da", "stroke-width": 1 }));
      svg.appendChild(el("text", { x: cx + 4, y: cy - radius * lvl + 10, fill: "#7a8980", "font-size": 9 }, `${Math.round(lvl * 100)}%`));
    });

    // Spokes & labels
    axes.forEach((ax, idx) => {
      const a = angleFor(idx);
      const x2 = cx + Math.cos(a) * radius;
      const y2 = cy + Math.sin(a) * radius;
      svg.appendChild(el("line", { x1: cx, y1: cy, x2, y2, stroke: "#d5ddd0", "stroke-width": 1 }));
      const lx = cx + Math.cos(a) * (radius + 18);
      const ly = cy + Math.sin(a) * (radius + 18);
      const anchor = Math.abs(Math.cos(a)) < 0.2 ? "middle" : Math.cos(a) > 0 ? "start" : "end";
      svg.appendChild(el("text", { x: lx, y: ly + 4, "text-anchor": anchor, fill: "#17231d", "font-size": 10.5, "font-weight": 700 }, ax.label));
    });

    // Treatment polygons
    rawMatrix.forEach((row, bIdx) => {
      const color = SERIES_COLORS[bIdx % SERIES_COLORS.length];
      const polyPts = row.vals
        .map((v, idx) => {
          const norm = v / axisMaxes[idx];
          const a = angleFor(idx);
          return `${(cx + Math.cos(a) * radius * norm).toFixed(1)},${(cy + Math.sin(a) * radius * norm).toFixed(1)}`;
        })
        .join(" ");
      svg.appendChild(el("polygon", { points: polyPts, fill: color, "fill-opacity": 0.13, stroke: color, "stroke-width": 2.2 }));

      row.vals.forEach((v, idx) => {
        const norm = v / axisMaxes[idx];
        const a = angleFor(idx);
        const px = cx + Math.cos(a) * radius * norm;
        const py = cy + Math.sin(a) * radius * norm;
        const tip = `<strong>${row.batch.code}</strong> · ${axes[idx].label}<br>Value: <strong>${v.toFixed(v >= 10 ? 1 : 2)}</strong> (${Math.round(norm * 100)}% of peak)`;
        svg.appendChild(el("circle", { cx: px, cy: py, r: 4, fill: color, stroke: "#fff", "stroke-width": 1.5, "data-tip": tip, style: "cursor:pointer" }));
      });
    });

    // Right-side vertical legend for Radar
    rawMatrix.forEach((row, bIdx) => {
      const color = SERIES_COLORS[bIdx % SERIES_COLORS.length];
      const ly = 56 + bIdx * 24;
      svg.appendChild(el("rect", { x: 438, y: ly - 9, width: 11, height: 11, rx: 2, fill: color }));
      svg.appendChild(el("text", { x: 454, y: ly, fill: "#17231d", "font-size": 11, "font-weight": 700 }, `${row.batch.code}: ${row.batch.name.slice(0, 22)}`));
    });

    container.appendChild(svg);
    attachTooltip(container, svg);
  }

  function renderAllCharts(batches, opts) {
    const { wormMode, nutrientGroup, envMetric, enrichmentGroup, reproMode } = opts;

    // Fig 1: C/N Ratio Trajectory
    renderLineChart(document.getElementById("chart-cn"), {
      batches,
      field: "cn",
      yLabel: "C/N Ratio",
      yMinForced: 0,
      band: { min: 10, max: 20, label: "Target Maturity (10–20)", fill: "rgba(31,122,76,0.11)" },
      refLine: { value: 20, label: "Threshold C/N = 20", color: "#b36b15" }
    });

    // Fig 2: Earthworm Biomass Growth
    const wormContainer = document.getElementById("chart-worm");
    if (wormMode === "curve") {
      renderLineChart(wormContainer, {
        batches,
        field: "wormWeight",
        yLabel: "Worm Biomass (g)",
        yMinForced: 0
      });
    } else if (wormMode === "gain") {
      const categories = batches.map((b) => ({ label: b.code, sublabel: b.species.split(" ")[0] }));
      const gains = batches.map((b) => computeBatchMetrics(b).weightGainPct);
      renderGroupedBarChart(wormContainer, {
        categories,
        groups: [{ name: "Biomass Gain (%)", color: "#1e4d3b", values: gains }],
        yLabel: "Worm Biomass Gain (%)",
        decimals: 1
      });
    } else {
      const categories = batches.map((b) => ({ label: b.code, sublabel: `+${fmt(computeBatchMetrics(b).weightGainPct, 0)}%` }));
      const initVals = batches.map((b) => computeBatchMetrics(b).initialWeight);
      const latestVals = batches.map((b) => computeBatchMetrics(b).latestWeight);
      renderGroupedBarChart(wormContainer, {
        categories,
        groups: [
          { name: "Day 0 Biomass (g)", color: "#9db4a7", values: initVals },
          { name: "Latest Biomass (g)", color: "#1e4d3b", values: latestVals }
        ],
        yLabel: "Worm Biomass (g)",
        decimals: 1
      });
    }

    // Fig 3: Nutrient Profile
    const nutContainer = document.getElementById("chart-nutrients");
    const categories = batches.map((b) => ({ label: b.code, sublabel: `Day ${computeBatchMetrics(b).latestDay}` }));
    if (nutrientGroup === "camg") {
      renderGroupedBarChart(nutContainer, {
        categories,
        groups: [
          { name: "Calcium Ca (%)", color: "#1e4d3b", values: batches.map((b) => computeBatchMetrics(b).latestCa) },
          { name: "Magnesium Mg (%)", color: "#c4682b", values: batches.map((b) => computeBatchMetrics(b).latestMg) }
        ],
        yLabel: "Concentration (%)",
        decimals: 2
      });
    } else if (nutrientGroup === "micro") {
      renderGroupedBarChart(nutContainer, {
        categories,
        groups: [
          { name: "Fe (mg/kg)", color: "#4d385c", values: batches.map((b) => computeBatchMetrics(b).latestFe) },
          { name: "Mn (mg/kg)", color: "#2d6a78", values: batches.map((b) => computeBatchMetrics(b).latestMn) },
          { name: "Cu (mg/kg)", color: "#c4682b", values: batches.map((b) => computeBatchMetrics(b).latestCu) }
        ],
        yLabel: "Micronutrients (mg/kg)",
        decimals: 0
      });
    } else {
      renderGroupedBarChart(nutContainer, {
        categories,
        groups: [
          { name: "Total N (%)", color: "#1e4d3b", values: batches.map((b) => computeBatchMetrics(b).latestN) },
          { name: "Total P (%)", color: "#c4682b", values: batches.map((b) => computeBatchMetrics(b).latestP) },
          { name: "Total K (%)", color: "#2b6cb0", values: batches.map((b) => computeBatchMetrics(b).latestK) }
        ],
        yLabel: "NPK (%)",
        decimals: 2
      });
    }

    // Fig 4: Process Parameters
    const envContainer = document.getElementById("chart-env");
    if (envMetric === "ph") {
      renderLineChart(envContainer, {
        batches,
        field: "ph",
        yLabel: "Bed pH",
        yMinForced: 5.5,
        yMaxForced: 8.8,
        band: { min: 6.5, max: 8.0, label: "Optimal pH (6.5–8.0)", fill: "rgba(31,122,76,0.10)" }
      });
    } else if (envMetric === "temp") {
      renderLineChart(envContainer, {
        batches,
        field: "temp",
        yLabel: "Temperature (°C)",
        yMinForced: 15,
        yMaxForced: 35,
        band: { min: 20, max: 30, label: "Optimal Temp (20–30 °C)", fill: "rgba(31,122,76,0.10)" }
      });
    } else {
      renderLineChart(envContainer, {
        batches,
        field: "moisture",
        yLabel: "Moisture (%)",
        yMinForced: 40,
        yMaxForced: 90,
        band: { min: 60, max: 80, label: "Optimal Moisture (60–80%)", fill: "rgba(31,122,76,0.10)" }
      });
    }

    // Fig 5: C/N Reduction vs Worm Biomass Gain Scatter
    renderScatterChart(document.getElementById("chart-correlation"), {
      points: batches.map((b, idx) => {
        const m = computeBatchMetrics(b);
        return {
          code: b.code,
          name: b.name,
          x: m.cnReductionPct,
          y: m.weightGainPct,
          color: SERIES_COLORS[idx % SERIES_COLORS.length]
        };
      }),
      xLabel: "C/N Ratio Reduction (%)",
      yLabel: "Worm Biomass Gain (%)"
    });

    // Fig 6: Nutrient Enrichment (% Change from Day 0)
    const enrichContainer = document.getElementById("chart-enrichment");
    const enrichCategories = batches.map((b) => ({ label: b.code, sublabel: b.species.split(" ")[0] }));
    if (enrichmentGroup === "secondary") {
      renderGroupedBarChart(enrichContainer, {
        categories: enrichCategories,
        groups: [
          { name: "Ca Gain (%)", color: "#1e4d3b", values: batches.map((b) => computePctEnrichment(b, "ca")) },
          { name: "Mg Gain (%)", color: "#c4682b", values: batches.map((b) => computePctEnrichment(b, "mg")) },
          { name: "EC Change (%)", color: "#2b6cb0", values: batches.map((b) => computePctEnrichment(b, "ec")) }
        ],
        yLabel: "Enrichment from Day 0 (%)",
        decimals: 1
      });
    } else if (enrichmentGroup === "micro") {
      renderGroupedBarChart(enrichContainer, {
        categories: enrichCategories,
        groups: [
          { name: "Fe Gain (%)", color: "#4d385c", values: batches.map((b) => computePctEnrichment(b, "fe")) },
          { name: "Mn Gain (%)", color: "#2d6a78", values: batches.map((b) => computePctEnrichment(b, "mn")) },
          { name: "Cu Gain (%)", color: "#c4682b", values: batches.map((b) => computePctEnrichment(b, "cu")) }
        ],
        yLabel: "Enrichment from Day 0 (%)",
        decimals: 1
      });
    } else {
      renderGroupedBarChart(enrichContainer, {
        categories: enrichCategories,
        groups: [
          { name: "N Gain (%)", color: "#1e4d3b", values: batches.map((b) => computePctEnrichment(b, "n")) },
          { name: "P Gain (%)", color: "#c4682b", values: batches.map((b) => computePctEnrichment(b, "p")) },
          { name: "K Gain (%)", color: "#2b6cb0", values: batches.map((b) => computePctEnrichment(b, "k")) }
        ],
        yLabel: "Enrichment from Day 0 (%)",
        decimals: 1
      });
    }

    // Fig 7: Reproduction & Daily Growth Rate
    const reproContainer = document.getElementById("chart-repro");
    if (reproMode === "rate") {
      renderGroupedBarChart(reproContainer, {
        categories: batches.map((b) => ({ label: b.code, sublabel: `${computeBatchMetrics(b).elapsedDays}d` })),
        groups: [
          { name: "Daily Biomass Rate (g/day)", color: "#1e4d3b", values: batches.map((b) => computeBatchMetrics(b).dailyGrowthRate) }
        ],
        yLabel: "Biomass Growth Rate (g/day)",
        decimals: 2
      });
    } else {
      renderGroupedBarChart(reproContainer, {
        categories: batches.map((b) => ({ label: b.code, sublabel: `Day ${computeBatchMetrics(b).latestDay}` })),
        groups: [
          { name: "Initial Worms", color: "#9db4a7", values: batches.map((b) => computeBatchMetrics(b).initialCount) },
          { name: "Latest Worms", color: "#1e4d3b", values: batches.map((b) => computeBatchMetrics(b).latestCount) },
          { name: "Cocoons", color: "#c4682b", values: batches.map((b) => computeBatchMetrics(b).latestCocoons) }
        ],
        yLabel: "Count (Individuals / Cocoons)",
        decimals: 0
      });
    }

    // Fig 8: Multi-Metric Performance Radar
    renderRadarChart(document.getElementById("chart-radar"), { batches });
  }

  function exportChartSVG(containerId, filename) {
    const svg = document.querySelector(`#${containerId} svg`);
    if (!svg) return false;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    triggerDownload(blob, `${filename}.svg`);
    return true;
  }

  function exportChartPNG(containerId, filename) {
    const svg = document.querySelector(`#${containerId} svg`);
    if (!svg) return false;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const svgBlob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = function () {
      const scale = 3; // High-DPI (~300 DPI equivalent for papers)
      const vb = svg.viewBox && svg.viewBox.baseVal ? svg.viewBox.baseVal : null;
      const w = vb && vb.width ? vb.width : 640;
      const h = vb && vb.height ? vb.height : 340;
      const canvas = document.createElement("canvas");
      canvas.width = w * scale;
      canvas.height = h * scale;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (blob) triggerDownload(blob, `${filename}.png`);
      }, "image/png");
    };
    img.src = url;
    return true;
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  global.VermiCharts = {
    renderAllCharts,
    exportChartSVG,
    exportChartPNG,
    triggerDownload
  };
})(window);
