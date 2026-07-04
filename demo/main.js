import { createBoxPlot } from "../src/index.js";

let seed = 73;
const charts = {};

const SERIES_VARS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)"
];

const THEMES = {
  light: {
    foreground: "#172033",
    colors: {
      text: "#172033",
      mutedText: "#687085",
      grid: "#dbe1ec",
      axis: "#b4bccb",
      tooltipBackground: "#ffffff",
      tooltipText: "#172033",
      tooltipBorder: "#d8dee9",
      surface: "#ffffff",
      surfaceText: "#172033",
      markerStroke: "#ffffff",
      rawPointStroke: "#ffffff"
    }
  },
  midnight: {
    foreground: "#f4f4f5",
    colors: {
      text: "#f4f4f5",
      mutedText: "#a1a1aa",
      grid: "rgba(255, 255, 255, 0.08)",
      axis: "rgba(255, 255, 255, 0.22)",
      tooltipBackground: "#1c1c20",
      tooltipText: "#f4f4f5",
      tooltipBorder: "rgba(255, 255, 255, 0.14)",
      surface: "#1c1c20",
      surfaceText: "#f4f4f5",
      markerStroke: "#111114",
      rawPointStroke: "#111114"
    }
  },
  copper: {
    foreground: "#27211c",
    colors: {
      text: "#27211c",
      mutedText: "#75695e",
      grid: "rgba(117, 105, 94, 0.20)",
      axis: "rgba(117, 105, 94, 0.38)",
      tooltipBackground: "#fffdf8",
      tooltipText: "#27211c",
      tooltipBorder: "#d8cfc0",
      surface: "#fffdf8",
      surfaceText: "#27211c",
      markerStroke: "#fffdf8",
      rawPointStroke: "#fffdf8"
    }
  }
};

const STORAGE_KEY = "cbp-demo-theme";
let activeTheme = resolveInitialTheme();

const hours = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1
});

function rng() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}

function sample(center, spread) {
  const curve = rng() + rng() + rng() - 1.5;
  return Math.max(0.1, center + curve * spread);
}

function resolveInitialTheme() {
  let stored = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
  } catch {
    stored = null;
  }
  if (stored && THEMES[stored]) return stored;
  const prefersDark =
    typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
  return prefersDark ? "midnight" : "light";
}

function themeBase() {
  const theme = THEMES[activeTheme];
  return {
    style: { background: "transparent", foreground: theme.foreground },
    theme: { colors: { ...theme.colors }, seriesColors: [...SERIES_VARS] }
  };
}

function merge(base, override) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      base[key] &&
      typeof base[key] === "object" &&
      !Array.isArray(base[key])
    ) {
      out[key] = merge(base[key], value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function destroyCharts() {
  Object.values(charts).forEach((chart) => chart.destroy?.());
  Object.keys(charts).forEach((key) => delete charts[key]);
}

function mountCharts() {
  destroyCharts();
  document.documentElement.dataset.theme = activeTheme;
  updateThemeButtons();
  const base = themeBase();

  charts.category = createBoxPlot("#chart-category", merge(base, {
    data: makeCycleRows(),
    categoryKey: "stage",
    valueKey: "hours",
    height: 320,
    xAxis: { label: "Workflow stage" },
    yAxis: { label: "Hours", tickFormat: (value) => `${hours.format(value)}h` },
    tooltip: {
      render: (ctx) =>
        `${ctx.category.label}\nMedian ${hours.format(ctx.stats.median)}h from ${ctx.stats.count} orders`
    },
    accessibility: { label: "Fulfillment cycle time distribution by workflow stage" }
  }));

  charts.grouped = createBoxPlot("#chart-grouped", merge(base, {
    data: makeGroupedRows(),
    categoryKey: "queue",
    seriesKey: "region",
    valueKey: "minutes",
    height: 340,
    yAxis: { label: "Minutes", tickFormat: (value) => `${Math.round(value)}m` },
    xAxis: { label: "Support queue" },
    legend: { position: "top" },
    accessibility: { label: "Grouped SLA spread by support queue and region" }
  }));

  charts.raw = createBoxPlot("#chart-raw", merge(base, {
    data: makeRawRows(),
    categoryKey: "release",
    seriesKey: "shift",
    valueKey: "defects",
    labelKey: "ticket",
    height: 300,
    rawPoints: { visible: true, radius: 2.7, opacity: 0.48 },
    yAxis: { label: "Defects" },
    tooltip: {
      render: (ctx) =>
        ctx.type === "raw"
          ? `${ctx.point.label}\n${ctx.series.label}: ${ctx.formattedValue} defects`
          : `${ctx.category.label} / ${ctx.series.label}\nMedian ${ctx.formattedValue || hours.format(ctx.stats.median)}`
    },
    accessibility: { label: "Raw defect samples overlaid on release box plots" }
  }));

  charts.horizontal = createBoxPlot("#chart-horizontal", merge(base, {
    data: makeQualityRows(),
    categoryKey: "metric",
    valueKey: "score",
    height: 300,
    orientation: "horizontal",
    style: { plotPadding: { top: 18, right: 24, bottom: 46, left: 92 } },
    xAxis: { label: "Quality score", tickFormat: (value) => `${Math.round(value)}%` },
    yAxis: { label: "Metric" },
    tooltip: {
      render: (ctx) => `${ctx.category.label}\nMedian ${Math.round(ctx.stats.median)}%`
    },
    accessibility: { label: "Horizontal box plot of quality score bands" }
  }));

  charts.outliers = createBoxPlot("#chart-outliers", merge(base, {
    data: makeOutlierRows(),
    categoryKey: "channel",
    seriesKey: "tier",
    valueKey: "latency",
    height: 330,
    yAxis: { label: "Seconds", tickFormat: (value) => `${hours.format(value)}s` },
    xAxis: { label: "Integration channel" },
    tooltip: {
      render: (ctx) =>
        ctx.type === "outlier"
          ? `Outlier ${ctx.category.label} / ${ctx.series.label}\n${hours.format(ctx.value)} seconds`
          : `${ctx.category.label} / ${ctx.series.label}\nMedian ${hours.format(ctx.stats.median)} seconds`
    },
    accessibility: { label: "Exception monitoring box plot with outlier hover targets" }
  }));

  charts.loading = createBoxPlot("#chart-loading", merge(base, {
    height: 118,
    states: { loading: { enabled: true, message: "Loading distribution data" } }
  }));

  charts.empty = createBoxPlot("#chart-empty", merge(base, {
    data: [],
    height: 118,
    states: { empty: { message: "No samples in this filter" } }
  }));

  charts.error = createBoxPlot("#chart-error", merge(base, {
    height: 118,
    states: { error: { enabled: true, message: "Unable to compute quartiles" } }
  }));

  window.demoCharts = charts;
}

function makeCycleRows() {
  return [
    ...makeDistribution("Intake", null, 5.3, 1.8, 26, "hours", "stage"),
    ...makeDistribution("Pick", null, 8.8, 2.1, 26, "hours", "stage"),
    ...makeDistribution("Pack", null, 6.6, 1.5, 26, "hours", "stage"),
    ...makeDistribution("Ship", null, 12.4, 2.8, 26, "hours", "stage"),
    { stage: "Ship", hours: 26.4 }
  ];
}

function makeGroupedRows() {
  const rows = [];
  for (const queue of ["Priority", "Standard", "Deferred"]) {
    for (const region of ["North", "South", "West"]) {
      const queueBase = queue === "Priority" ? 28 : queue === "Standard" ? 44 : 68;
      const regionOffset = region === "North" ? -4 : region === "South" ? 2 : 7;
      rows.push(...makeDistribution(queue, region, queueBase + regionOffset, 9, 18, "minutes", "queue"));
    }
  }
  rows.push({ queue: "Deferred", region: "West", minutes: 126 });
  return rows;
}

function makeRawRows() {
  const rows = [];
  for (const release of ["3.8", "3.9", "4.0"]) {
    for (const shift of ["Day", "Night"]) {
      const base = Number(release) * 3 + (shift === "Night" ? 3 : 0);
      rows.push(
        ...Array.from({ length: 18 }, (_, index) => ({
          release,
          shift,
          ticket: `${release}-${shift[0]}-${index + 1}`,
          defects: Math.round(sample(base, 4))
        }))
      );
    }
  }
  rows.push({ release: "4.0", shift: "Night", ticket: "4.0-N-99", defects: 32 });
  return rows;
}

function makeQualityRows() {
  return [
    ...makeDistribution("Search", null, 88, 5.5, 24, "score", "metric"),
    ...makeDistribution("Checkout", null, 82, 7, 24, "score", "metric"),
    ...makeDistribution("Invoice", null, 91, 4.8, 24, "score", "metric"),
    ...makeDistribution("Support", null, 76, 8, 24, "score", "metric")
  ];
}

function makeOutlierRows() {
  const rows = [];
  for (const channel of ["API", "EDI", "Portal", "Batch"]) {
    for (const tier of ["Gold", "Core"]) {
      const base = channel === "API" ? 3.8 : channel === "EDI" ? 6.2 : channel === "Portal" ? 4.7 : 10.8;
      rows.push(...makeDistribution(channel, tier, base + (tier === "Core" ? 1.4 : 0), 1.6, 20, "latency", "channel"));
    }
  }
  rows.push(
    { channel: "EDI", tier: "Core", latency: 18.8 },
    { channel: "Batch", tier: "Gold", latency: 24.6 },
    { channel: "Portal", tier: "Core", latency: 13.9 }
  );
  return rows;
}

function makeDistribution(category, series, center, spread, count, valueKey, categoryKey) {
  return Array.from({ length: count }, () => ({
    [categoryKey]: category,
    ...(series ? { region: series, tier: series, shift: series } : {}),
    [valueKey]: Number(sample(center, spread).toFixed(2))
  }));
}

function updateThemeButtons() {
  document.querySelectorAll(".theme-option").forEach((button) => {
    button.setAttribute("aria-checked", button.dataset.themeValue === activeTheme ? "true" : "false");
  });
}

document.querySelectorAll(".theme-option").forEach((button) => {
  button.addEventListener("click", () => {
    activeTheme = button.dataset.themeValue;
    try {
      localStorage.setItem(STORAGE_KEY, activeTheme);
    } catch {
      // Ignore storage errors in restricted browsers.
    }
    mountCharts();
  });
});

document.querySelector("#regenerate").addEventListener("click", () => {
  seed += 9973;
  mountCharts();
});

mountCharts();
