import { createBoxPlot } from "../src/index.js";

const initialParams = new URLSearchParams(location.search);
const requestedSeed = Number(initialParams.get("seed"));
let dataSeed = initialParams.has("seed") && Number.isSafeInteger(requestedSeed) && requestedSeed >= 0 ? requestedSeed : 73;
let seed = dataSeed;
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
  const requested = new URLSearchParams(location.search).get("theme");
  if (requested && THEMES[requested]) return requested;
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
    theme: { colors: { ...theme.colors }, seriesColors: [...SERIES_VARS] },
    dataLabels: { visible: true, fontSize: 9, minFontSize: 6, offset: 6 }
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
  seed = dataSeed;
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

  charts.labeled = createBoxPlot("#chart-labeled", merge(base, {
    data: makeLabeledRows(),
    categoryKey: "segment",
    seriesKey: "plan",
    valueKey: "score",
    height: 300,
    style: { plotPadding: { top: 42, right: 24, bottom: 48, left: 58 } },
    boxLabels: { visible: true, position: "top", fontSize: 10 },
    yAxis: { label: "Adoption", tickFormat: (value) => `${Math.round(value)}%` },
    xAxis: { label: "Customer segment" },
    legend: { position: "top" },
    tooltip: {
      render: (ctx) =>
        `${ctx.category.label} / ${ctx.series.label}\nMedian ${Math.round(ctx.stats.median)}%`
    },
    accessibility: { label: "Labeled grouped adoption box plots by customer segment" }
  }));

  charts.single = createBoxPlot("#chart-single", merge(base, {
    mode: "standalone",
    data: makeSingleValues(),
    height: 300,
    style: { plotPadding: { top: 42, right: 24, bottom: 24, left: 58 } },
    yAxis: { label: "Minutes", tickFormat: (value) => `${Math.round(value)}m` },
    boxLabels: { visible: true, text: "Current week", position: "top" },
    tooltip: {
      render: (ctx) =>
        `Current week\nMedian ${Math.round(ctx.stats.median)}m from ${ctx.stats.count} samples`
    },
    accessibility: { label: "Standalone current week resolution time box plot" }
  }));

  charts.singleHorizontal = createBoxPlot("#chart-single-horizontal", merge(base, {
    mode: "standalone",
    data: makeSingleLatencyValues(),
    height: 170,
    orientation: "horizontal",
    style: { plotPadding: { top: 18, right: 28, bottom: 46, left: 28 } },
    xAxis: { label: "Response time", tickFormat: (value) => `${Math.round(value)}ms` },
    boxLabels: { visible: true, text: "Checkout API", position: "top" },
    tooltip: {
      render: (ctx) =>
        ctx.type === "outlier"
          ? `Slow response\n${Math.round(ctx.value)}ms`
          : `Checkout API\nMedian ${Math.round(ctx.stats.median)}ms from ${ctx.stats.count} requests`
    },
    accessibility: { label: "Standalone horizontal checkout API response time box plot" }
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
      render: (ctx) => {
        if (ctx.type === "raw") return `${ctx.point.label}\n${ctx.series.label}: ${ctx.formattedValue} defects`;
        if (ctx.type === "outlier") {
          return `${ctx.point?.label || "Outlier"}\n${ctx.series.label}: ${ctx.formattedValue} defects`;
        }
        return `${ctx.category.label} / ${ctx.series.label}\nMedian ${hours.format(ctx.stats.median)}`;
      }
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
    outliers: { radius: 3.2, maxSwarmWidth: 46, swarmPadding: 1.2 },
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

  charts.swarm = createBoxPlot("#chart-swarm", merge(base, {
    data: makeSwarmRows(),
    categoryKey: "process",
    valueKey: "duration",
    height: 340,
    style: { plotPadding: { top: 24, right: 28, bottom: 52, left: 58 } },
    outliers: { radius: 2.9, maxSwarmWidth: 78, swarmPadding: 1.4 },
    yAxis: { label: "Minutes", tickFormat: (value) => `${Math.round(value)}m` },
    xAxis: { label: "Operational process" },
    tooltip: {
      render: (ctx) =>
        ctx.type === "outlier"
          ? `Swarmed outlier\n${ctx.category.label}: ${hours.format(ctx.value)} minutes`
          : `${ctx.category.label}\nMedian ${hours.format(ctx.stats.median)} minutes\n${ctx.stats.outliers.length} outliers`
    },
    accessibility: { label: "Dense swarmed clusters of operational outliers" }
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

function updateUrl() {
  const url = new URL(location.href);
  url.searchParams.set("theme", activeTheme);
  url.searchParams.set("seed", String(dataSeed));
  history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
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

function makeLabeledRows() {
  const rows = [];
  for (const segment of ["Starter", "Growth", "Scale"]) {
    for (const plan of ["Trial", "Paid"]) {
      const segmentBase = segment === "Starter" ? 64 : segment === "Growth" ? 72 : 79;
      rows.push(...makeDistribution(segment, plan, segmentBase + (plan === "Paid" ? 5 : 0), 5.8, 22, "score", "segment"));
    }
  }
  return rows;
}

function makeSingleValues() {
  return [...Array.from({ length: 34 }, () => Number(sample(42, 11).toFixed(2))), 91];
}

function makeSingleLatencyValues() {
  const core = Array.from({ length: 40 }, (_, index) => {
    const wave = Math.sin((index + 1) * 1.9) * 0.52 + Math.cos((index + 2) * 0.83) * 0.36;
    return Number((240 + wave * 46).toFixed(1));
  });
  return [...core, 512, 545];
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
    ...[17.9, 18.2, 18.4, 18.7, 19.2, 22.5].map((latency) => ({
      channel: "EDI",
      tier: "Core",
      latency
    })),
    ...[23.8, 24.1, 24.3, 24.6, 24.9, 29.4].map((latency) => ({
      channel: "Batch",
      tier: "Gold",
      latency
    })),
    ...[13.4, 13.7, 13.9, 14.2, 14.8].map((latency) => ({
      channel: "Portal",
      tier: "Core",
      latency
    }))
  );
  return rows;
}

function makeSwarmRows() {
  return [
    ...makeFixedOutlierGroup(
      "Retry queue",
      42,
      6,
      56,
      [65.8, 66.1, 66.4, 66.9, 67.2, 67.4, 69.8, 70.1, 70.4, 73.2, 78.5, 83.1]
    ),
    ...makeFixedOutlierGroup(
      "Carrier sync",
      34,
      4.8,
      58,
      [11.2, 12.1, 12.4, 12.9, 13.3, 51.7, 52, 52.2, 52.6, 53.2, 56.8, 60.4]
    ),
    ...makeFixedOutlierGroup(
      "Billing audit",
      51,
      5.4,
      60,
      [76, 76.2, 76.5, 77.1, 77.5, 78, 78.6, 82.4, 82.9, 88.2, 94.5]
    ),
    ...makeFixedOutlierGroup(
      "Webhook drain",
      28,
      3.9,
      54,
      [43.2, 43.4, 43.8, 44.1, 44.6, 45, 45.2, 46, 47.5, 50.8, 54.2, 59.7]
    )
  ];
}

function makeFixedOutlierGroup(process, center, spread, count, outliers) {
  const core = Array.from({ length: count }, (_, index) => {
    const wave = Math.sin((index + 1) * 1.7) * 0.56 + Math.cos((index + 3) * 0.77) * 0.34;
    return {
      process,
      duration: Number((center + wave * spread).toFixed(2))
    };
  });
  return [
    ...core,
    ...outliers.map((duration, index) => ({
      process,
      event: `${process}-${index + 1}`,
      duration
    }))
  ];
}

function makeDistribution(category, series, center, spread, count, valueKey, categoryKey) {
  return Array.from({ length: count }, () => ({
    [categoryKey]: category,
    ...(series ? { region: series, tier: series, shift: series, plan: series } : {}),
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
    updateUrl();
    mountCharts();
  });
});

document.querySelector("#regenerate").addEventListener("click", () => {
  dataSeed += 9973;
  updateUrl();
  mountCharts();
});

window.addEventListener("popstate", () => {
  const params = new URLSearchParams(location.search);
  const nextSeed = Number(params.get("seed"));
  if (Number.isSafeInteger(nextSeed) && nextSeed >= 0) dataSeed = nextSeed;
  if (THEMES[params.get("theme")]) activeTheme = params.get("theme");
  mountCharts();
});

updateUrl();
mountCharts();
