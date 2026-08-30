const SVG_NS = "http://www.w3.org/2000/svg";

const DEFAULT_COLORS = [
  "#2563eb",
  "#d94636",
  "#12805c",
  "#d97706",
  "#7c3aed",
  "#0891b2",
  "#be185d",
  "#4f46e5"
];

const DATA_LABEL_METRICS = [
  { key: "lowerWhisker", label: "Min" },
  { key: "q1", label: "Q1" },
  { key: "median", label: "Median" },
  { key: "q3", label: "Q3" },
  { key: "upperWhisker", label: "Max" }
];

const DEFAULT_OPTIONS = {
  mode: "auto",
  data: [],
  categoryKey: "category",
  seriesKey: null,
  valueKey: "value",
  labelKey: null,
  height: 320,
  orientation: "vertical",
  style: {
    background: "transparent",
    foreground: null,
    fontFamily:
      'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    fontSize: 12,
    borderRadius: 0,
    padding: 0,
    plotPadding: { top: 24, right: 24, bottom: 48, left: 58 }
  },
  theme: {
    colors: {
      text: "#172033",
      mutedText: "#687085",
      grid: "#d8dee9",
      axis: "#aab2c1",
      tooltipBackground: "#ffffff",
      tooltipText: "#172033",
      tooltipBorder: "#d8dee9",
      surface: "#ffffff",
      surfaceText: "#172033",
      markerStroke: "#ffffff",
      rawPointStroke: "#ffffff"
    },
    seriesColors: DEFAULT_COLORS
  },
  stats: {
    iqrMultiplier: 1.5
  },
  boxes: {
    widthRatio: 0.58,
    minWidth: 14,
    maxWidth: 42,
    fillOpacity: 0.28,
    strokeWidth: 2,
    medianStrokeWidth: 2.4,
    whiskerStrokeWidth: 1.7
  },
  layout: {
    groupWidthRatio: 0.64
  },
  boxLabels: {
    visible: false,
    text: null,
    position: "auto",
    offset: 8,
    fill: null,
    fontSize: 11,
    fontWeight: 760
  },
  dataLabels: {
    visible: false,
    fit: "auto",
    metrics: DATA_LABEL_METRICS.map((metric) => metric.key),
    formatter: null,
    offset: 8,
    fill: null,
    fontSize: 10,
    minFontSize: 7,
    adaptiveFontSize: true,
    gap: 2,
    fontWeight: 700
  },
  rawPoints: {
    visible: false,
    jitter: 0.34,
    radius: 2.4,
    opacity: 0.42,
    fill: null,
    stroke: null,
    strokeWidth: 0.8
  },
  outliers: {
    visible: true,
    radius: 3.6,
    fill: "#ffffff",
    strokeWidth: 1.8,
    swarm: true,
    swarmPadding: 1,
    swarmWidthRatio: 0.9,
    maxSwarmWidth: null
  },
  grid: {
    x: false,
    y: true,
    strokeWidth: 1,
    strokeDasharray: "",
    opacity: 1
  },
  xAxis: {
    visible: true,
    label: "",
    ticks: 6,
    line: true,
    tickLine: false,
    gridLine: false,
    tickFormat: null
  },
  yAxis: {
    visible: true,
    label: "",
    ticks: 5,
    line: true,
    tickLine: false,
    gridLine: true,
    tickFormat: null
  },
  valueScale: {
    domain: null,
    nice: true,
    zero: false,
    padding: 0.08
  },
  tooltip: {
    enabled: true,
    render: null,
    followCursor: true
  },
  legend: {
    enabled: true,
    position: "top",
    interactive: true,
    allowToggleSeries: true
  },
  accessibility: {
    label: "Box plot",
    description: ""
  },
  states: {
    loading: { enabled: false, message: "Loading..." },
    empty: { message: "No data" },
    error: { enabled: false, message: "Unable to render chart" }
  }
};

let chartIdCounter = 0;
let stylesInstalled = false;

export function createBoxPlot(target, options = {}) {
  return new BoxPlot(resolveTarget(target), options);
}

export function computeBoxStats(values = [], options = {}) {
  const sorted = values
    .map(asNumber)
    .filter((value) => value !== null)
    .sort((a, b) => a - b);

  if (!sorted.length) {
    return {
      count: 0,
      min: null,
      max: null,
      q1: null,
      median: null,
      q3: null,
      iqr: null,
      lowerFence: null,
      upperFence: null,
      lowerWhisker: null,
      upperWhisker: null,
      outliers: [],
      inliers: [],
      values: []
    };
  }

  const q1 = quantile(sorted, 0.25);
  const median = quantile(sorted, 0.5);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;
  const multiplier = Number.isFinite(options.iqrMultiplier)
    ? options.iqrMultiplier
    : DEFAULT_OPTIONS.stats.iqrMultiplier;
  const lowerFence = q1 - iqr * multiplier;
  const upperFence = q3 + iqr * multiplier;
  const inliers = sorted.filter((value) => value >= lowerFence && value <= upperFence);
  const outliers = sorted.filter((value) => value < lowerFence || value > upperFence);

  return {
    count: sorted.length,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    q1,
    median,
    q3,
    iqr,
    lowerFence,
    upperFence,
    lowerWhisker: inliers[0] ?? sorted[0],
    upperWhisker: inliers[inliers.length - 1] ?? sorted[sorted.length - 1],
    outliers,
    inliers,
    values: sorted
  };
}

export function normalizeData(options = {}) {
  const rows = toRows(options.data);
  const mode = resolvePlotMode(options.mode, rows);
  const standalone = mode === "standalone";
  const categoryKey = options.categoryKey ?? DEFAULT_OPTIONS.categoryKey;
  const seriesKey = options.seriesKey ?? null;
  const valueKey = options.valueKey ?? DEFAULT_OPTIONS.valueKey;
  const labelKey = options.labelKey ?? null;
  const categories = new Map();
  const series = new Map();
  const groups = new Map();
  let valueIndex = 0;

  const ensureCategory = (rawValue) => {
    const label =
      rawValue === null || rawValue === undefined || rawValue === "" ? "Category" : String(rawValue);
    if (!categories.has(label)) {
      categories.set(label, {
        id: label,
        label,
        value: rawValue,
        index: categories.size
      });
    }
    return categories.get(label);
  };

  const ensureSeries = (rawValue) => {
    const label =
      rawValue === null || rawValue === undefined || rawValue === "" ? "Distribution" : String(rawValue);
    if (!series.has(label)) {
      series.set(label, {
        id: label,
        label,
        value: rawValue,
        index: series.size
      });
    }
    return series.get(label);
  };

  const addValue = (row, rawValue) => {
    const value = asNumber(rawValue);
    if (value === null) return;

    const category = standalone ? ensureCategory("Distribution") : ensureCategory(row?.[categoryKey]);
    const seriesItem = standalone
      ? ensureSeries("Distribution")
      : ensureSeries(seriesKey ? row?.[seriesKey] : "Distribution");
    const groupId = `${category.id}::${seriesItem.id}`;
    if (!groups.has(groupId)) {
      groups.set(groupId, {
        id: groupId,
        categoryId: category.id,
        categoryLabel: category.label,
        categoryIndex: category.index,
        seriesId: seriesItem.id,
        seriesLabel: seriesItem.label,
        seriesIndex: seriesItem.index,
        values: [],
        points: [],
        rawRows: []
      });
    }

    const group = groups.get(groupId);
    const point = {
      value,
      index: valueIndex,
      label: labelKey && isPlainObject(row) ? row?.[labelKey] : undefined,
      category: category.label,
      series: seriesItem.label,
      metadata: cloneObject(row)
    };
    valueIndex += 1;
    group.values.push(value);
    group.points.push(point);
    group.rawRows.push(row);
  };

  for (const row of rows) {
    const raw = standalone && !isPlainObject(row) ? row : row?.[valueKey];
    if (Array.isArray(raw)) {
      raw.forEach((value) => addValue(row, value));
    } else {
      addValue(row, raw);
    }
  }

  const statsOptions = options.stats || {};
  const normalizedGroups = Array.from(groups.values()).map((group) => ({
    ...group,
    stats: computeBoxStats(group.values, statsOptions)
  }));

  return {
    categories: Array.from(categories.values()),
    series: Array.from(series.values()),
    groups: normalizedGroups
  };
}

export class BoxPlot {
  constructor(element, options = {}) {
    ensureStyles();
    this.element = element;
    this.id = `cbp-${++chartIdCounter}`;
    this.root = document.createElement("div");
    this.root.className = "cbp-root";
    this.root.tabIndex = 0;
    this.rawOptions = cloneObject(options);
    this.options = normalizeOptions(mergeOptions(DEFAULT_OPTIONS, this.rawOptions));
    this.hiddenSeries = new Set();
    this.listeners = new Map();
    this.interactiveItems = [];
    this.keyboardIndex = -1;
    this.hoverContext = null;
    this.dimensions = null;
    this.normalized = { categories: [], series: [], groups: [] };
    this.destroyed = false;

    this.handlePointerMove = this.handlePointerMove.bind(this);
    this.handlePointerLeave = this.handlePointerLeave.bind(this);
    this.handleKeydown = this.handleKeydown.bind(this);
    this.handleClick = this.handleClick.bind(this);

    this.element.replaceChildren(this.root);
    this.attachEvents();
    this.attachResizeObserver();
    this.render();
  }

  update(nextOptions = {}) {
    if (this.destroyed) return this;
    this.rawOptions = mergeOptions(this.rawOptions, nextOptions);
    this.options = normalizeOptions(mergeOptions(DEFAULT_OPTIONS, this.rawOptions));
    this.pruneHiddenSeries();
    this.render();
    this.emit("update", this.getState());
    this.options.onUpdate?.(this.getState());
    return this;
  }

  setData(data) {
    return this.update({ data });
  }

  resize() {
    if (this.destroyed) return this;
    this.render();
    this.emit("resize", this.getState());
    this.options.onResize?.(this.getState());
    return this;
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.root.removeEventListener("pointermove", this.handlePointerMove);
    this.root.removeEventListener("pointerleave", this.handlePointerLeave);
    this.root.removeEventListener("keydown", this.handleKeydown);
    this.root.removeEventListener("click", this.handleClick);
    this.resizeObserver?.disconnect();
    this.element.replaceChildren();
    this.listeners.clear();
  }

  on(eventName, handler) {
    if (!this.listeners.has(eventName)) this.listeners.set(eventName, new Set());
    this.listeners.get(eventName).add(handler);
    return () => this.off(eventName, handler);
  }

  off(eventName, handler) {
    this.listeners.get(eventName)?.delete(handler);
    return this;
  }

  getState() {
    return {
      id: this.id,
      dimensions: this.dimensions,
      data: this.normalized,
      series: this.normalized.series,
      categories: this.normalized.categories,
      groups: this.normalized.groups,
      visibleGroups: this.visibleGroups || [],
      hiddenSeries: Array.from(this.hiddenSeries),
      hover: this.hoverContext
    };
  }

  attachEvents() {
    this.root.addEventListener("pointermove", this.handlePointerMove);
    this.root.addEventListener("pointerleave", this.handlePointerLeave);
    this.root.addEventListener("keydown", this.handleKeydown);
    this.root.addEventListener("click", this.handleClick);
  }

  attachResizeObserver() {
    if (typeof ResizeObserver !== "function") return;
    this.resizeObserver = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect?.width || this.element.clientWidth || 0;
      if (Math.abs(width - (this.observedWidth || 0)) < 0.5) return;
      this.observedWidth = width;
      this.resize();
    });
    this.resizeObserver.observe(this.element);
  }

  pruneHiddenSeries() {
    const known = new Set(normalizeData(this.options).series.map((item) => item.id));
    for (const id of Array.from(this.hiddenSeries)) {
      if (!known.has(id)) this.hiddenSeries.delete(id);
    }
  }

  render() {
    if (this.destroyed) return;

    this.options = normalizeOptions(mergeOptions(DEFAULT_OPTIONS, this.rawOptions));
    this.normalized = normalizeData(this.options);
    this.interactiveItems = [];
    this.keyboardIndex = -1;
    this.hoverContext = null;
    this.visibleGroups = [];
    this.labelBounds = [];

    const colors = this.options.theme.colors;
    this.root.replaceChildren();
    this.root.style.background = this.options.style.background;
    this.root.style.color = this.options.style.foreground ?? colors.text;
    this.root.style.fontFamily = this.options.style.fontFamily;
    this.root.style.fontSize = `${toNumber(this.options.style.fontSize, 12)}px`;
    this.root.style.borderRadius = toCssSize(this.options.style.borderRadius);
    this.root.style.padding = toCssPadding(this.options.style.padding);
    this.root.style.setProperty("--cbp-tooltip-bg", colors.tooltipBackground);
    this.root.style.setProperty("--cbp-tooltip-text", colors.tooltipText);
    this.root.style.setProperty("--cbp-tooltip-border", colors.tooltipBorder);
    this.root.dataset.legendPosition = "none";
    this.root.setAttribute("role", "img");
    this.root.setAttribute("aria-label", this.options.accessibility.label || "Box plot");
    if (this.options.accessibility.description) {
      this.root.setAttribute("aria-description", this.options.accessibility.description);
    }

    if (this.options.states.loading?.enabled) {
      this.renderState("loading", this.options.states.loading.message);
      return;
    }
    if (this.options.states.error?.enabled) {
      this.renderState("error", this.options.states.error.message);
      return;
    }
    if (!this.normalized.groups.some((group) => group.stats.count > 0)) {
      this.renderState("empty", this.options.states.empty?.message || "No data");
      return;
    }

    const legendPosition = this.options.legend.position;
    const hasLegend = this.options.legend.enabled && this.normalized.series.length > 1;
    const legendBeforeChart = legendPosition === "top" || legendPosition === "left";
    if (hasLegend) this.root.dataset.legendPosition = legendPosition;
    if (hasLegend && legendBeforeChart) this.renderLegend();
    this.renderSvg();
    if (hasLegend && !legendBeforeChart) this.renderLegend();

    this.tooltipEl = document.createElement("div");
    this.tooltipEl.className = "cbp-tooltip";
    this.tooltipEl.dataset.visible = "false";
    this.root.append(this.tooltipEl);

    this.emit("render", this.getState());
    this.options.onRender?.(this.getState());
  }

  renderState(kind, message) {
    this.dimensions = this.measureDimensions();
    const state = document.createElement("div");
    state.className = "cbp-state";
    state.dataset.state = kind;
    state.style.minHeight = `${Math.max(96, Math.min(this.dimensions.height, 160))}px`;

    const title = document.createElement("strong");
    title.textContent = message || kind;
    state.append(title);

    const detail = document.createElement("span");
    detail.textContent =
      kind === "loading"
        ? "Waiting for distribution data"
        : kind === "error"
          ? "Check the data source or chart options"
          : "Add rows with a numeric value";
    state.append(detail);
    this.root.append(state);
  }

  renderLegend() {
    if (!this.options.legend.enabled || this.normalized.series.length <= 1) return;
    const legend = document.createElement("div");
    legend.className = "cbp-legend";
    legend.dataset.position = this.options.legend.position;

    this.normalized.series.forEach((series, index) => {
      const color = this.colorForSeries(series, index);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "cbp-legend-item";
      button.dataset.seriesId = series.id;
      button.setAttribute("aria-pressed", this.hiddenSeries.has(series.id) ? "false" : "true");
      if (this.hiddenSeries.has(series.id)) button.dataset.muted = "true";
      if (!this.options.legend.interactive || !this.options.legend.allowToggleSeries) {
        button.disabled = true;
      }

      const swatch = document.createElement("span");
      swatch.className = "cbp-legend-swatch";
      swatch.style.background = color;
      button.append(swatch);

      const label = document.createElement("span");
      label.textContent = series.label;
      button.append(label);
      legend.append(button);
    });

    this.root.append(legend);
  }

  renderSvg() {
    this.dimensions = this.measureDimensions();
    const svg = svgEl("svg", {
      class: "cbp-svg",
      width: "100%",
      height: this.dimensions.height,
      viewBox: `0 0 ${this.dimensions.width} ${this.dimensions.height}`,
      role: "img",
      "aria-label": this.options.accessibility.label || "Box plot"
    });

    svg.append(
      svgEl("rect", {
        class: "cbp-surface",
        x: 0,
        y: 0,
        width: this.dimensions.width,
        height: this.dimensions.height,
        fill: this.options.style.background || "transparent"
      })
    );

    if (this.options.orientation === "horizontal") {
      this.drawHorizontal(svg);
    } else {
      this.drawVertical(svg);
    }

    this.svgEl = svg;
    this.root.append(svg);
  }

  drawVertical(svg) {
    const { plot } = this.dimensions;
    const colors = this.options.theme.colors;
    const visibleSeries = this.normalized.series.filter((series) => !this.hiddenSeries.has(series.id));
    const visibleIds = visibleSeries.map((series) => series.id);
    const categoryCount = Math.max(this.normalized.categories.length, 1);
    const categoryBand = plot.width / categoryCount;
    const valueDomain = this.resolveValueDomain();
    const valueScale = createLinearScale(valueDomain, [plot.y + plot.height, plot.y]);
    const valueTicks = getTicks(valueDomain, this.options.yAxis.ticks);

    const axisGroup = svgEl("g", { class: "cbp-axis-layer" });
    if (this.options.yAxis.visible) {
      for (const tick of valueTicks) {
        const y = valueScale(tick);
        if (this.options.grid.y || this.options.yAxis.gridLine) {
          axisGroup.append(
            svgEl("line", {
              class: "cbp-grid-line cbp-grid-y",
              x1: plot.x,
              x2: plot.x + plot.width,
              y1: y,
              y2: y,
              stroke: colors.grid,
              "stroke-width": this.options.grid.strokeWidth,
              "stroke-dasharray": this.options.grid.strokeDasharray,
              opacity: this.options.grid.opacity
            })
          );
        }
        axisGroup.append(
          svgText(formatTick(tick, this.options.yAxis.tickFormat), {
            class: "cbp-axis-tick",
            x: plot.x - 9,
            y: y + 4,
            "text-anchor": "end",
            fill: colors.mutedText
          })
        );
        if (this.options.yAxis.tickLine) {
          axisGroup.append(
            svgEl("line", {
              class: "cbp-axis-tick-line cbp-y-axis-tick-line",
              x1: plot.x - 5,
              x2: plot.x,
              y1: y,
              y2: y,
              stroke: colors.axis
            })
          );
        }
      }
      if (this.options.yAxis.line) {
        axisGroup.append(
          svgEl("line", {
            class: "cbp-axis-line cbp-y-axis-line",
            x1: plot.x,
            x2: plot.x,
            y1: plot.y,
            y2: plot.y + plot.height,
            stroke: colors.axis
          })
        );
      }
      if (this.options.yAxis.label) {
        axisGroup.append(
          svgText(this.options.yAxis.label, {
            class: "cbp-axis-label",
            x: 16,
            y: plot.y + plot.height / 2,
            transform: `rotate(-90 16 ${plot.y + plot.height / 2})`,
            "text-anchor": "middle",
            fill: colors.text
          })
        );
      }
    }

    if (this.options.xAxis.visible) {
      this.normalized.categories.forEach((category, index) => {
        const x = plot.x + categoryBand * index + categoryBand / 2;
        axisGroup.append(
          svgText(formatTick(category.label, this.options.xAxis.tickFormat), {
            class: "cbp-axis-tick cbp-category-tick",
            x,
            y: plot.y + plot.height + 20,
            "text-anchor": "middle",
            fill: colors.mutedText
          })
        );
        if (this.options.xAxis.tickLine) {
          axisGroup.append(
            svgEl("line", {
              class: "cbp-axis-tick-line cbp-x-axis-tick-line",
              x1: x,
              x2: x,
              y1: plot.y + plot.height,
              y2: plot.y + plot.height + 5,
              stroke: colors.axis
            })
          );
        }
      });
      if (this.options.xAxis.line) {
        axisGroup.append(
          svgEl("line", {
            class: "cbp-axis-line cbp-x-axis-line",
            x1: plot.x,
            x2: plot.x + plot.width,
            y1: plot.y + plot.height,
            y2: plot.y + plot.height,
            stroke: colors.axis
          })
        );
      }
      if (this.options.xAxis.label) {
        axisGroup.append(
          svgText(this.options.xAxis.label, {
            class: "cbp-axis-label",
            x: plot.x + plot.width / 2,
            y: this.dimensions.height - 8,
            "text-anchor": "middle",
            fill: colors.text
          })
        );
      }
    }
    svg.append(axisGroup);

    const layer = svgEl("g", { class: "cbp-box-layer" });
    const visibleGroups = this.normalized.groups.filter((group) => !this.hiddenSeries.has(group.seriesId));
    this.visibleGroups = visibleGroups;
    for (const group of visibleGroups) {
      if (!group.stats.count) continue;
      const seriesPosition = Math.max(visibleIds.indexOf(group.seriesId), 0);
      const slotCount = Math.max(visibleIds.length, 1);
      const clusterWidth = categoryBand * (slotCount > 1 ? this.options.layout.groupWidthRatio : 1);
      const slotWidth = clusterWidth / slotCount;
      const cx =
        plot.x +
        group.categoryIndex * categoryBand +
        categoryBand / 2 +
        (seriesPosition - (slotCount - 1) / 2) * slotWidth;
      const boxWidth = clamp(
        slotWidth * this.options.boxes.widthRatio,
        this.options.boxes.minWidth,
        this.options.boxes.maxWidth
      );
      this.drawVerticalGroup(layer, group, cx, boxWidth, valueScale, slotWidth);
    }
    svg.append(layer);
  }

  drawHorizontal(svg) {
    const { plot } = this.dimensions;
    const colors = this.options.theme.colors;
    const visibleSeries = this.normalized.series.filter((series) => !this.hiddenSeries.has(series.id));
    const visibleIds = visibleSeries.map((series) => series.id);
    const categoryCount = Math.max(this.normalized.categories.length, 1);
    const categoryBand = plot.height / categoryCount;
    const valueDomain = this.resolveValueDomain();
    const valueScale = createLinearScale(valueDomain, [plot.x, plot.x + plot.width]);
    const valueTicks = getTicks(valueDomain, this.options.xAxis.ticks);

    const axisGroup = svgEl("g", { class: "cbp-axis-layer" });
    if (this.options.xAxis.visible) {
      for (const tick of valueTicks) {
        const x = valueScale(tick);
        if (this.options.grid.x || this.options.xAxis.gridLine || this.options.grid.y) {
          axisGroup.append(
            svgEl("line", {
              class: "cbp-grid-line cbp-grid-x",
              x1: x,
              x2: x,
              y1: plot.y,
              y2: plot.y + plot.height,
              stroke: colors.grid,
              "stroke-width": this.options.grid.strokeWidth,
              "stroke-dasharray": this.options.grid.strokeDasharray,
              opacity: this.options.grid.opacity
            })
          );
        }
        axisGroup.append(
          svgText(formatTick(tick, this.options.xAxis.tickFormat), {
            class: "cbp-axis-tick",
            x,
            y: plot.y + plot.height + 20,
            "text-anchor": "middle",
            fill: colors.mutedText
          })
        );
        if (this.options.xAxis.tickLine) {
          axisGroup.append(
            svgEl("line", {
              class: "cbp-axis-tick-line cbp-x-axis-tick-line",
              x1: x,
              x2: x,
              y1: plot.y + plot.height,
              y2: plot.y + plot.height + 5,
              stroke: colors.axis
            })
          );
        }
      }
      if (this.options.xAxis.line) {
        axisGroup.append(
          svgEl("line", {
            class: "cbp-axis-line cbp-x-axis-line",
            x1: plot.x,
            x2: plot.x + plot.width,
            y1: plot.y + plot.height,
            y2: plot.y + plot.height,
            stroke: colors.axis
          })
        );
      }
      if (this.options.xAxis.label) {
        axisGroup.append(
          svgText(this.options.xAxis.label, {
            class: "cbp-axis-label",
            x: plot.x + plot.width / 2,
            y: this.dimensions.height - 8,
            "text-anchor": "middle",
            fill: colors.text
          })
        );
      }
    }

    if (this.options.yAxis.visible) {
      this.normalized.categories.forEach((category, index) => {
        const y = plot.y + categoryBand * index + categoryBand / 2 + 4;
        axisGroup.append(
          svgText(formatTick(category.label, this.options.yAxis.tickFormat), {
            class: "cbp-axis-tick cbp-category-tick",
            x: plot.x - 10,
            y,
            "text-anchor": "end",
            fill: colors.mutedText
          })
        );
        if (this.options.yAxis.tickLine) {
          axisGroup.append(
            svgEl("line", {
              class: "cbp-axis-tick-line cbp-y-axis-tick-line",
              x1: plot.x - 5,
              x2: plot.x,
              y1: y - 4,
              y2: y - 4,
              stroke: colors.axis
            })
          );
        }
      });
      if (this.options.yAxis.line) {
        axisGroup.append(
          svgEl("line", {
            class: "cbp-axis-line cbp-y-axis-line",
            x1: plot.x,
            x2: plot.x,
            y1: plot.y,
            y2: plot.y + plot.height,
            stroke: colors.axis
          })
        );
      }
      if (this.options.yAxis.label) {
        axisGroup.append(
          svgText(this.options.yAxis.label, {
            class: "cbp-axis-label",
            x: 16,
            y: plot.y + plot.height / 2,
            transform: `rotate(-90 16 ${plot.y + plot.height / 2})`,
            "text-anchor": "middle",
            fill: colors.text
          })
        );
      }
    }
    svg.append(axisGroup);

    const layer = svgEl("g", { class: "cbp-box-layer" });
    const visibleGroups = this.normalized.groups.filter((group) => !this.hiddenSeries.has(group.seriesId));
    this.visibleGroups = visibleGroups;
    for (const group of visibleGroups) {
      if (!group.stats.count) continue;
      const seriesPosition = Math.max(visibleIds.indexOf(group.seriesId), 0);
      const slotCount = Math.max(visibleIds.length, 1);
      const clusterHeight = categoryBand * (slotCount > 1 ? this.options.layout.groupWidthRatio : 1);
      const slotHeight = clusterHeight / slotCount;
      const cy =
        plot.y +
        group.categoryIndex * categoryBand +
        categoryBand / 2 +
        (seriesPosition - (slotCount - 1) / 2) * slotHeight;
      const boxWidth = clamp(
        slotHeight * this.options.boxes.widthRatio,
        this.options.boxes.minWidth,
        this.options.boxes.maxWidth
      );
      this.drawHorizontalGroup(layer, group, cy, boxWidth, valueScale, slotHeight);
    }
    svg.append(layer);
  }

  drawVerticalGroup(layer, group, cx, boxWidth, scale, slotWidth) {
    const stats = group.stats;
    const color = this.colorForGroup(group);
    const colors = this.options.theme.colors;
    const q1Y = scale(stats.q1);
    const q3Y = scale(stats.q3);
    const medianY = scale(stats.median);
    const lowerY = scale(stats.lowerWhisker);
    const upperY = scale(stats.upperWhisker);
    const boxX = cx - boxWidth / 2;
    const boxY = Math.min(q1Y, q3Y);
    const boxHeight = Math.max(1, Math.abs(q1Y - q3Y));

    if (this.options.rawPoints.visible) {
      group.points.forEach((point, pointIndex) => {
        if (this.options.outliers.visible && isStatisticalOutlier(stats, point.value)) return;
        const jitter = deterministicJitter(`${group.id}:${pointIndex}`) * boxWidth * this.options.rawPoints.jitter;
        const item = this.addInteractiveItem("raw", group, point, cx + jitter, scale(point.value));
        layer.append(
          svgEl("circle", {
            class: "cbp-raw-point cbp-interactive",
            "data-cbp-index": item.index,
            "data-series-id": group.seriesId,
            "data-category-id": group.categoryId,
            cx: item.x,
            cy: item.y,
            r: this.options.rawPoints.radius,
            fill: this.options.rawPoints.fill || color,
            stroke: this.options.rawPoints.stroke || colors.rawPointStroke,
            "stroke-width": this.options.rawPoints.strokeWidth,
            opacity: this.options.rawPoints.opacity,
            tabindex: 0
          })
        );
      });
    }

    layer.append(
      svgEl("line", {
        class: "cbp-whisker-line",
        x1: cx,
        x2: cx,
        y1: upperY,
        y2: lowerY,
        stroke: color,
        "stroke-width": this.options.boxes.whiskerStrokeWidth
      }),
      svgEl("line", {
        class: "cbp-whisker-cap",
        x1: boxX,
        x2: boxX + boxWidth,
        y1: upperY,
        y2: upperY,
        stroke: color,
        "stroke-width": this.options.boxes.whiskerStrokeWidth
      }),
      svgEl("line", {
        class: "cbp-whisker-cap",
        x1: boxX,
        x2: boxX + boxWidth,
        y1: lowerY,
        y2: lowerY,
        stroke: color,
        "stroke-width": this.options.boxes.whiskerStrokeWidth
      })
    );

    const boxItem = this.addInteractiveItem("box", group, null, cx, medianY);
    layer.append(
      svgEl("rect", {
        class: "cbp-box cbp-interactive",
        "data-cbp-index": boxItem.index,
        "data-series-id": group.seriesId,
        "data-category-id": group.categoryId,
        x: boxX,
        y: boxY,
        width: boxWidth,
        height: boxHeight,
        rx: 2,
        fill: color,
        "fill-opacity": this.options.boxes.fillOpacity,
        stroke: color,
        "stroke-width": this.options.boxes.strokeWidth,
        tabindex: 0
      }),
      svgEl("line", {
        class: "cbp-median-line",
        x1: boxX,
        x2: boxX + boxWidth,
        y1: medianY,
        y2: medianY,
        stroke: color,
        "stroke-width": this.options.boxes.medianStrokeWidth
      })
    );

    if (this.options.outliers.visible) {
      const outlierOffsets = resolveOutlierOffsets(
        stats.outliers,
        scale,
        boxWidth,
        this.options.outliers,
        slotWidth
      );
      const claimedOutlierPointIndexes = new Set();
      stats.outliers.forEach((value, outlierIndex) => {
        const offset = outlierOffsets[outlierIndex] || 0;
        const point = resolveOutlierPoint(group, value, claimedOutlierPointIndexes, outlierIndex);
        const item = this.addInteractiveItem(
          "outlier",
          group,
          point,
          cx + offset,
          scale(value)
        );
        layer.append(
          svgEl("circle", {
            class: "cbp-outlier cbp-interactive",
            "data-cbp-index": item.index,
            "data-series-id": group.seriesId,
            "data-category-id": group.categoryId,
            cx: item.x,
            cy: item.y,
            r: this.options.outliers.radius,
            fill: this.options.outliers.fill,
            stroke: color,
            "stroke-width": this.options.outliers.strokeWidth,
            tabindex: 0
          })
        );
      });
    }

    const labelGeometry = {
      orientation: "vertical",
      color,
      plot: this.dimensions.plot,
      cx,
      boxX,
      boxY,
      boxWidth,
      boxHeight,
      minX: boxX,
      maxX: boxX + boxWidth,
      minY: Math.min(upperY, lowerY, boxY),
      maxY: Math.max(upperY, lowerY, boxY + boxHeight),
      metricPositions: {
        lowerWhisker: { x: cx, y: lowerY },
        q1: { x: cx, y: q1Y },
        median: { x: cx, y: medianY },
        q3: { x: cx, y: q3Y },
        upperWhisker: { x: cx, y: upperY }
      }
    };
    this.drawBoxLabel(layer, group, labelGeometry);
    this.drawBoxDataLabels(layer, group, labelGeometry);
  }

  drawHorizontalGroup(layer, group, cy, boxWidth, scale, slotWidth) {
    const stats = group.stats;
    const color = this.colorForGroup(group);
    const colors = this.options.theme.colors;
    const q1X = scale(stats.q1);
    const q3X = scale(stats.q3);
    const medianX = scale(stats.median);
    const lowerX = scale(stats.lowerWhisker);
    const upperX = scale(stats.upperWhisker);
    const boxX = Math.min(q1X, q3X);
    const boxY = cy - boxWidth / 2;
    const boxLength = Math.max(1, Math.abs(q3X - q1X));

    if (this.options.rawPoints.visible) {
      group.points.forEach((point, pointIndex) => {
        if (this.options.outliers.visible && isStatisticalOutlier(stats, point.value)) return;
        const jitter = deterministicJitter(`${group.id}:${pointIndex}`) * boxWidth * this.options.rawPoints.jitter;
        const item = this.addInteractiveItem("raw", group, point, scale(point.value), cy + jitter);
        layer.append(
          svgEl("circle", {
            class: "cbp-raw-point cbp-interactive",
            "data-cbp-index": item.index,
            "data-series-id": group.seriesId,
            "data-category-id": group.categoryId,
            cx: item.x,
            cy: item.y,
            r: this.options.rawPoints.radius,
            fill: this.options.rawPoints.fill || color,
            stroke: this.options.rawPoints.stroke || colors.rawPointStroke,
            "stroke-width": this.options.rawPoints.strokeWidth,
            opacity: this.options.rawPoints.opacity,
            tabindex: 0
          })
        );
      });
    }

    layer.append(
      svgEl("line", {
        class: "cbp-whisker-line",
        x1: lowerX,
        x2: upperX,
        y1: cy,
        y2: cy,
        stroke: color,
        "stroke-width": this.options.boxes.whiskerStrokeWidth
      }),
      svgEl("line", {
        class: "cbp-whisker-cap",
        x1: lowerX,
        x2: lowerX,
        y1: boxY,
        y2: boxY + boxWidth,
        stroke: color,
        "stroke-width": this.options.boxes.whiskerStrokeWidth
      }),
      svgEl("line", {
        class: "cbp-whisker-cap",
        x1: upperX,
        x2: upperX,
        y1: boxY,
        y2: boxY + boxWidth,
        stroke: color,
        "stroke-width": this.options.boxes.whiskerStrokeWidth
      })
    );

    const boxItem = this.addInteractiveItem("box", group, null, medianX, cy);
    layer.append(
      svgEl("rect", {
        class: "cbp-box cbp-interactive",
        "data-cbp-index": boxItem.index,
        "data-series-id": group.seriesId,
        "data-category-id": group.categoryId,
        x: boxX,
        y: boxY,
        width: boxLength,
        height: boxWidth,
        rx: 2,
        fill: color,
        "fill-opacity": this.options.boxes.fillOpacity,
        stroke: color,
        "stroke-width": this.options.boxes.strokeWidth,
        tabindex: 0
      }),
      svgEl("line", {
        class: "cbp-median-line",
        x1: medianX,
        x2: medianX,
        y1: boxY,
        y2: boxY + boxWidth,
        stroke: color,
        "stroke-width": this.options.boxes.medianStrokeWidth
      })
    );

    if (this.options.outliers.visible) {
      const outlierOffsets = resolveOutlierOffsets(
        stats.outliers,
        scale,
        boxWidth,
        this.options.outliers,
        slotWidth
      );
      const claimedOutlierPointIndexes = new Set();
      stats.outliers.forEach((value, outlierIndex) => {
        const offset = outlierOffsets[outlierIndex] || 0;
        const point = resolveOutlierPoint(group, value, claimedOutlierPointIndexes, outlierIndex);
        const item = this.addInteractiveItem(
          "outlier",
          group,
          point,
          scale(value),
          cy + offset
        );
        layer.append(
          svgEl("circle", {
            class: "cbp-outlier cbp-interactive",
            "data-cbp-index": item.index,
            "data-series-id": group.seriesId,
            "data-category-id": group.categoryId,
            cx: item.x,
            cy: item.y,
            r: this.options.outliers.radius,
            fill: this.options.outliers.fill,
            stroke: color,
            "stroke-width": this.options.outliers.strokeWidth,
            tabindex: 0
          })
        );
      });
    }

    const labelGeometry = {
      orientation: "horizontal",
      color,
      plot: this.dimensions.plot,
      cy,
      boxX,
      boxY,
      boxWidth,
      boxLength,
      minX: Math.min(lowerX, upperX, boxX),
      maxX: Math.max(lowerX, upperX, boxX + boxLength),
      minY: boxY,
      maxY: boxY + boxWidth,
      metricPositions: {
        lowerWhisker: { x: lowerX, y: cy },
        q1: { x: q1X, y: cy },
        median: { x: medianX, y: cy },
        q3: { x: q3X, y: cy },
        upperWhisker: { x: upperX, y: cy }
      }
    };
    this.drawBoxLabel(layer, group, labelGeometry);
    this.drawBoxDataLabels(layer, group, labelGeometry);
  }

  drawBoxLabel(layer, group, geometry) {
    if (!this.options.boxLabels.visible) return;
    const label = this.resolveBoxLabel(group);
    if (!label) return;

    const options = this.options.boxLabels;
    const position = resolveBoxLabelPosition(options.position, geometry.orientation);
    const fontSize = toNumber(options.fontSize, DEFAULT_OPTIONS.boxLabels.fontSize);
    const offset = Math.max(0, toNumber(options.offset, DEFAULT_OPTIONS.boxLabels.offset));
    const plot = geometry.plot;
    const attrs = {
      class: "cbp-box-label",
      "data-series-id": group.seriesId,
      "data-category-id": group.categoryId,
      fill: options.fill || geometry.color || this.options.theme.colors.text,
      "font-size": fontSize,
      "font-weight": options.fontWeight
    };

    if (geometry.orientation === "vertical") {
      const centerY = geometry.boxY + geometry.boxHeight / 2;
      const labelY = {
        top: clamp(geometry.minY - offset, plot.y + fontSize, plot.y + plot.height - 2),
        bottom: clamp(geometry.maxY + offset, plot.y + fontSize, plot.y + plot.height - 2),
        center: clamp(centerY, plot.y + fontSize, plot.y + plot.height - 2),
        left: clamp(centerY, plot.y + fontSize, plot.y + plot.height - 2),
        right: clamp(centerY, plot.y + fontSize, plot.y + plot.height - 2)
      };
      const labelX = {
        top: geometry.cx,
        bottom: geometry.cx,
        center: geometry.cx,
        left: geometry.minX - offset,
        right: geometry.maxX + offset
      };
      const anchor = position === "left" ? "end" : position === "right" ? "start" : "middle";
      this.appendCollisionAwareLabel(
        layer,
        svgText(label, {
          ...attrs,
          x: labelX[position],
          y: labelY[position],
          "text-anchor": anchor,
          "dominant-baseline":
            position === "center" || position === "left" || position === "right"
              ? "middle"
              : "auto"
        }),
        geometry
      );
      return;
    }

    const centerX = geometry.boxX + geometry.boxLength / 2;
    const centerY = geometry.cy;
    const rightFits = geometry.maxX + offset < plot.x + plot.width - fontSize;
    const leftFits = geometry.minX - offset > plot.x + fontSize;
    const labelX = {
      top: centerX,
      bottom: centerX,
      center: centerX,
      left: leftFits ? geometry.minX - offset : geometry.minX + offset,
      right: rightFits ? geometry.maxX + offset : geometry.maxX - offset
    };
    const labelY = {
      top: clamp(geometry.minY - offset, plot.y + fontSize, plot.y + plot.height - 2),
      bottom: clamp(geometry.maxY + offset, plot.y + fontSize, plot.y + plot.height - 2),
      center: centerY,
      left: centerY,
      right: centerY
    };
    const anchor =
      position === "left"
        ? leftFits
          ? "end"
          : "start"
        : position === "right"
          ? rightFits
            ? "start"
            : "end"
          : "middle";
    this.appendCollisionAwareLabel(
      layer,
      svgText(label, {
        ...attrs,
        x: labelX[position],
        y: labelY[position],
        "text-anchor": anchor,
        "dominant-baseline": position === "top" ? "auto" : "middle"
      }),
      geometry
    );
  }

  drawBoxDataLabels(layer, group, geometry) {
    if (!this.options.dataLabels.visible) return;

    const options = this.options.dataLabels;
    const metrics = resolveDataLabelMetrics(options.metrics);
    if (!metrics.length) return;

    const offset = Math.max(0, toNumber(options.offset, DEFAULT_OPTIONS.dataLabels.offset));
    const valueFormatter =
      geometry.orientation === "horizontal"
        ? this.options.xAxis.tickFormat
        : this.options.yAxis.tickFormat;
    const labels = metrics
      .map((metric) => {
        const value = group.stats[metric.key];
        const position = geometry.metricPositions?.[metric.key];
        if (value === null || value === undefined || !position) return null;
        const formattedValue = formatTick(value, valueFormatter);
        const text = this.resolveDataLabel(group, metric, value, formattedValue, geometry.orientation);
        if (!text) return null;
        return {
          key: metric.key,
          label: metric.label,
          value,
          text,
          x: position.x,
          y: position.y
        };
      })
      .filter(Boolean);

    if (!labels.length) return;

    const layout = resolveDataLabelLayout(labels, geometry, options);
    if (!layout) return;

    const attrs = {
      class: "cbp-data-label",
      "data-series-id": group.seriesId,
      "data-category-id": group.categoryId,
      fill: options.fill || geometry.color || this.options.theme.colors.text,
      "font-size": layout.fontSize,
      "font-weight": options.fontWeight
    };
    const labelGroup = svgEl("g", {
      class: "cbp-data-labels",
      "data-series-id": group.seriesId,
      "data-category-id": group.categoryId
    });

    if (geometry.orientation === "vertical") {
      layout.labels.forEach((label) => {
        this.appendCollisionAwareLabel(
          labelGroup,
          svgText(label.text, {
            ...attrs,
            "data-metric": label.key,
            "data-value": label.value,
            x: geometry.maxX + offset,
            y: label.position,
            "text-anchor": "start",
            "dominant-baseline": "middle"
          }),
          geometry
        );
      });
      layer.append(labelGroup);
      return;
    }

    layout.labels.forEach((label) => {
      this.appendCollisionAwareLabel(
        labelGroup,
        svgText(label.text, {
          ...attrs,
          "data-metric": label.key,
          "data-value": label.value,
          x: label.position,
          y: layout.y,
          "text-anchor": "middle",
          "dominant-baseline": "hanging"
        }),
        geometry
      );
    });
    layer.append(labelGroup);
  }

  appendCollisionAwareLabel(parent, node, geometry) {
    const placement = placeCollisionAwareText(
      {
        text: node.textContent,
        x: Number(node.getAttribute("x")),
        y: Number(node.getAttribute("y")),
        fontSize: Number(node.getAttribute("font-size")),
        anchor: node.getAttribute("text-anchor") || "start",
        baseline: node.getAttribute("dominant-baseline") || "auto"
      },
      geometry.orientation,
      geometry.plot,
      this.labelBounds
    );
    node.setAttribute("x", placement.x);
    node.setAttribute("y", placement.y);
    node.style.fontSize = `${placement.fontSize}px`;
    node.dataset.labelLeft = placement.bounds.left.toFixed(2);
    node.dataset.labelRight = placement.bounds.right.toFixed(2);
    node.dataset.labelTop = placement.bounds.top.toFixed(2);
    node.dataset.labelBottom = placement.bounds.bottom.toFixed(2);
    this.labelBounds.push(placement.bounds);
    parent.append(node);
  }

  resolveBoxLabel(group) {
    const labelText = this.options.boxLabels.text;
    if (typeof labelText === "function") {
      return String(labelText(this.createBoxLabelContext(group)) ?? "");
    }
    if (labelText !== null && labelText !== undefined) return String(labelText);

    if (this.normalized.series.length > 1) return group.seriesLabel;
    if (group.categoryLabel && group.categoryLabel !== "Category") return group.categoryLabel;
    if (this.normalized.categories.length > 1) return group.categoryLabel;
    if (group.seriesLabel && group.seriesLabel !== "Distribution") return group.seriesLabel;
    return "";
  }

  resolveDataLabel(group, metric, value, formattedValue, orientation) {
    const formatter = this.options.dataLabels.formatter;
    if (typeof formatter === "function") {
      return String(
        formatter(this.createDataLabelContext(group, metric, value, formattedValue, orientation)) ?? ""
      );
    }
    return formattedValue;
  }

  createBoxLabelContext(group) {
    return {
      group,
      category: {
        id: group.categoryId,
        label: group.categoryLabel
      },
      series: {
        id: group.seriesId,
        label: group.seriesLabel,
        color: this.colorForGroup(group)
      },
      stats: group.stats,
      chart: this
    };
  }

  createDataLabelContext(group, metric, value, formattedValue, orientation) {
    return {
      group,
      category: {
        id: group.categoryId,
        label: group.categoryLabel
      },
      series: {
        id: group.seriesId,
        label: group.seriesLabel,
        color: this.colorForGroup(group)
      },
      stats: group.stats,
      metric: {
        key: metric.key,
        label: metric.label,
        value
      },
      formattedValue,
      orientation,
      chart: this
    };
  }

  addInteractiveItem(type, group, point, x, y) {
    const value = point?.value ?? null;
    const item = {
      index: this.interactiveItems.length,
      type,
      group,
      point,
      value,
      x,
      y,
      context: this.createTooltipContext(type, group, point, value)
    };
    this.interactiveItems.push(item);
    return item;
  }

  createTooltipContext(type, group, point, value) {
    return {
      type,
      group,
      point,
      category: {
        id: group.categoryId,
        label: group.categoryLabel
      },
      series: {
        id: group.seriesId,
        label: group.seriesLabel,
        color: this.colorForGroup(group)
      },
      stats: group.stats,
      value,
      formattedValue: value === null ? "" : formatNumber(value),
      chart: this
    };
  }

  resolveValueDomain() {
    const domain = this.options.valueScale.domain;
    if (Array.isArray(domain) && domain.length === 2) {
      const min = asNumber(domain[0]);
      const max = asNumber(domain[1]);
      if (min !== null && max !== null && min !== max) return [Math.min(min, max), Math.max(min, max)];
    }

    const valueAxis = this.options.orientation === "horizontal"
      ? this.options.xAxis
      : this.options.yAxis;
    let configuredMin = asNumber(valueAxis.min);
    let configuredMax = asNumber(valueAxis.max);
    if (configuredMin !== null && configuredMax !== null && configuredMin >= configuredMax) {
      configuredMin = null;
      configuredMax = null;
    }

    const sourceGroups = this.visibleGroups?.length
      ? this.visibleGroups
      : this.normalized.groups.filter((group) => group.stats.count > 0);
    const values = sourceGroups.flatMap((group) => group.stats.values);
    let min = Math.min(...values);
    let max = Math.max(...values);

    if (!Number.isFinite(min) || !Number.isFinite(max)) return [0, 1];
    if (this.options.valueScale.zero) {
      min = Math.min(min, 0);
      max = Math.max(max, 0);
    }
    min = configuredMin ?? min;
    max = configuredMax ?? max;
    if (min >= max) {
      const offset = Math.abs(min || 1) * 0.1;
      if (configuredMin !== null) {
        max = min + offset;
      } else if (configuredMax !== null) {
        min = max - Math.abs(max || 1) * 0.1;
      } else {
        min -= offset;
        max += offset;
      }
    }

    const span = max - min;
    const padding = clamp(Number(this.options.valueScale.padding) || 0, 0, 0.5);
    if (configuredMin === null) min -= span * padding;
    if (configuredMax === null) max += span * padding;
    const resolved = this.options.valueScale.nice ? niceDomain([min, max]) : [min, max];
    if (configuredMin !== null) resolved[0] = configuredMin;
    if (configuredMax !== null) resolved[1] = configuredMax;
    return resolved;
  }

  measureDimensions() {
    const rect = this.element.getBoundingClientRect?.();
    const width = Math.max(280, this.element.clientWidth || rect?.width || 640);
    const height = Math.max(120, toNumber(this.options.height, DEFAULT_OPTIONS.height));
    this.observedWidth = width;
    const padding = expandPadding(this.options.style.plotPadding);
    const plot = {
      x: padding.left,
      y: padding.top,
      width: Math.max(10, width - padding.left - padding.right),
      height: Math.max(10, height - padding.top - padding.bottom)
    };
    return { width, height, plot, padding };
  }

  colorForGroup(group) {
    const seriesIndex = Math.max(group.seriesIndex, 0);
    return this.colorForSeries({ id: group.seriesId }, seriesIndex);
  }

  colorForSeries(series, fallbackIndex = 0) {
    const index = this.normalized.series.findIndex((item) => item.id === series.id);
    const colors = this.options.theme.seriesColors || DEFAULT_COLORS;
    return colors[(index >= 0 ? index : fallbackIndex) % colors.length];
  }

  handlePointerMove(event) {
    const target = event.target.closest?.(".cbp-interactive");
    if (!target || !this.root.contains(target)) return;
    const index = Number(target.dataset.cbpIndex);
    const item = this.interactiveItems[index];
    if (!item) return;
    item.node = target;
    this.keyboardIndex = index;
    this.setActiveItem(index);
    const local = this.options.tooltip.followCursor
      ? localPoint(this.root, event)
      : this.resolveInteractivePoint(item);
    this.showTooltip(item.context, local);
    this.hoverContext = item.context;
    this.emit("hover", item.context);
    this.options.onHover?.(item.context, this.getState());
  }

  handlePointerLeave() {
    this.hideTooltip();
    this.setActiveItem(-1);
    this.hoverContext = null;
  }

  handleKeydown(event) {
    if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp", "Home", "End"].includes(event.key)) {
      return;
    }
    if (!this.interactiveItems.length) return;
    event.preventDefault();

    if (event.key === "Home") {
      this.keyboardIndex = 0;
    } else if (event.key === "End") {
      this.keyboardIndex = this.interactiveItems.length - 1;
    } else {
      const delta = event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 1;
      this.keyboardIndex =
        this.keyboardIndex < 0
          ? 0
          : (this.keyboardIndex + delta + this.interactiveItems.length) % this.interactiveItems.length;
    }

    const item = this.interactiveItems[this.keyboardIndex];
    this.setActiveItem(this.keyboardIndex);
    this.showTooltip(item.context, { x: item.x + 14, y: item.y + 8 });
    this.hoverContext = item.context;
    this.emit("hover", item.context);
    this.options.onHover?.(item.context, this.getState());
  }

  handleClick(event) {
    const legendItem = event.target.closest?.(".cbp-legend-item");
    if (!legendItem || !this.root.contains(legendItem)) return;
    if (!this.options.legend.interactive || !this.options.legend.allowToggleSeries) return;
    const id = legendItem.dataset.seriesId;
    if (!id) return;
    if (this.hiddenSeries.has(id)) {
      this.hiddenSeries.delete(id);
    } else {
      this.hiddenSeries.add(id);
    }
    this.render();
    const context = { seriesId: id, hiddenSeries: Array.from(this.hiddenSeries), chart: this };
    this.emit("legendToggle", context);
    this.options.onLegendToggle?.(context);
  }

  setActiveItem(index) {
    this.root.querySelectorAll(".cbp-active").forEach((node) => {
      node.classList.remove("cbp-active");
    });
    if (index < 0) return;
    const node = this.root.querySelector(`.cbp-interactive[data-cbp-index="${index}"]`);
    node?.classList.add("cbp-active");
  }

  showTooltip(context, point) {
    if (!this.options.tooltip.enabled || !this.tooltipEl) return;
    const content = this.options.tooltip.render
      ? this.options.tooltip.render(context)
      : defaultTooltipContent(context);

    this.tooltipEl.replaceChildren();
    if (isNode(content)) {
      this.tooltipEl.append(content);
    } else {
      this.tooltipEl.textContent = String(content ?? "");
    }

    this.tooltipEl.dataset.visible = "true";
    const width = this.dimensions?.width || this.root.clientWidth || 640;
    const left = clamp(point.x + 12, 8, Math.max(8, width - 210));
    const top = clamp(point.y + 10, 8, Math.max(8, (this.dimensions?.height || 320) - 70));
    this.tooltipEl.style.left = `${left}px`;
    this.tooltipEl.style.top = `${top}px`;
  }

  resolveInteractivePoint(item) {
    const rootRect = this.root.getBoundingClientRect?.();
    const svgRect = this.svgEl?.getBoundingClientRect?.();
    const renderedWidth = svgRect?.width || this.dimensions?.width || 1;
    const renderedHeight = svgRect?.height || this.dimensions?.height || 1;
    const scaleX = renderedWidth / (this.dimensions?.width || renderedWidth);
    const scaleY = renderedHeight / (this.dimensions?.height || renderedHeight);
    return {
      x: (svgRect?.left || 0) - (rootRect?.left || 0) + item.x * scaleX,
      y: (svgRect?.top || 0) - (rootRect?.top || 0) + item.y * scaleY
    };
  }

  hideTooltip() {
    if (this.tooltipEl) this.tooltipEl.dataset.visible = "false";
  }

  emit(eventName, payload) {
    this.listeners.get(eventName)?.forEach((handler) => {
      handler(payload, this.getState());
    });
  }
}

function ensureStyles() {
  if (stylesInstalled || typeof document === "undefined") return;
  stylesInstalled = true;
  const style = document.createElement("style");
  style.dataset.chakraBoxPlot = "true";
  style.textContent = `
.cbp-root {
  position: relative;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  outline: none;
}
.cbp-root[data-legend-position="left"],
.cbp-root[data-legend-position="right"] {
  display: grid;
  align-items: start;
  column-gap: 10px;
}
.cbp-root[data-legend-position="left"] {
  grid-template-columns: max-content minmax(0, 1fr);
}
.cbp-root[data-legend-position="right"] {
  grid-template-columns: minmax(0, 1fr) max-content;
}
.cbp-root:focus-visible {
  outline: 2px solid color-mix(in srgb, currentColor 28%, transparent);
  outline-offset: 3px;
}
.cbp-svg {
  display: block;
  width: 100%;
  overflow: visible;
}
.cbp-surface {
  pointer-events: none;
}
.cbp-axis-tick,
.cbp-axis-label {
  font-family: inherit;
  font-size: 11px;
  letter-spacing: 0;
}
.cbp-box-label,
.cbp-data-label {
  font-family: inherit;
  letter-spacing: 0;
  pointer-events: none;
}
.cbp-axis-label {
  font-weight: 760;
}
.cbp-grid-line,
.cbp-axis-line,
.cbp-axis-tick-line,
.cbp-whisker-line,
.cbp-whisker-cap,
.cbp-median-line {
  vector-effect: non-scaling-stroke;
  shape-rendering: crispEdges;
  pointer-events: none;
}
.cbp-axis-tick,
.cbp-axis-label,
.cbp-surface {
  pointer-events: none;
}
.cbp-box,
.cbp-outlier,
.cbp-raw-point {
  cursor: pointer;
  outline: none;
  transition: opacity 120ms ease, stroke-width 120ms ease;
}
.cbp-box:hover,
.cbp-box.cbp-active,
.cbp-outlier:hover,
.cbp-outlier.cbp-active,
.cbp-raw-point:hover,
.cbp-raw-point.cbp-active {
  opacity: 1;
  stroke-width: 3;
}
.cbp-legend {
  display: flex;
  flex-direction: row;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0 0 6px;
}
.cbp-legend[data-position="bottom"] {
  margin: 8px 0 0;
}
.cbp-legend[data-position="left"],
.cbp-legend[data-position="right"] {
  flex-direction: column;
  align-items: stretch;
  margin: 0;
}
.cbp-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 28px;
  border: 1px solid color-mix(in srgb, currentColor 16%, transparent);
  border-radius: 7px;
  padding: 4px 9px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
  font-size: 12px;
  font-weight: 760;
}
.cbp-legend-item[data-muted="true"] {
  opacity: 0.45;
}
.cbp-legend-swatch {
  width: 10px;
  height: 10px;
  border-radius: 999px;
}
.cbp-tooltip {
  position: absolute;
  z-index: 5;
  max-width: 230px;
  border: 1px solid var(--cbp-tooltip-border, #d8dee9);
  border-radius: 7px;
  padding: 8px 10px;
  background: var(--cbp-tooltip-bg, #ffffff);
  color: var(--cbp-tooltip-text, #172033);
  box-shadow: 0 14px 34px rgba(15, 23, 42, 0.16);
  font-size: 12px;
  line-height: 1.35;
  white-space: pre-line;
  pointer-events: none;
  opacity: 0;
  transform: translateY(2px);
  transition: opacity 100ms ease, transform 100ms ease;
}
.cbp-tooltip[data-visible="true"] {
  opacity: 1;
  transform: translateY(0);
}
.cbp-state {
  display: grid;
  place-items: center;
  align-content: center;
  gap: 5px;
  border: 1px dashed color-mix(in srgb, currentColor 20%, transparent);
  border-radius: 8px;
  color: inherit;
  text-align: center;
}
.cbp-state strong {
  font-size: 13px;
}
.cbp-state span {
  color: color-mix(in srgb, currentColor 62%, transparent);
  font-size: 12px;
}
`;
  document.head.append(style);
}

function defaultTooltipContent(context) {
  if (context.type === "box") {
    return `${context.category.label} / ${context.series.label}
Median: ${formatNumber(context.stats.median)}
IQR: ${formatNumber(context.stats.q1)} - ${formatNumber(context.stats.q3)}
Whiskers: ${formatNumber(context.stats.lowerWhisker)} - ${formatNumber(context.stats.upperWhisker)}
n=${context.stats.count}`;
  }
  const label = context.point?.label ? `${context.point.label}: ` : "";
  return `${context.type === "outlier" ? "Outlier" : "Value"} ${context.category.label} / ${context.series.label}
${label}${formatNumber(context.value)}`;
}

function resolveTarget(target) {
  const element = typeof target === "string" ? document.querySelector(target) : target;
  if (!element) {
    throw new Error(`Chakra Box Plot could not find target "${String(target)}".`);
  }
  if (typeof HTMLElement !== "undefined" && !(element instanceof HTMLElement)) {
    throw new Error("Chakra Box Plot target must be an HTMLElement.");
  }
  return element;
}

function normalizeOptions(options) {
  const next = cloneObject(options);
  next.mode = resolvePlotMode(next.mode, toRows(next.data));
  next.orientation = next.orientation === "horizontal" ? "horizontal" : "vertical";
  next.height = toNumber(next.height, DEFAULT_OPTIONS.height);
  if (next.mode === "standalone") {
    if (next.orientation === "horizontal") {
      next.yAxis.visible = false;
    } else {
      next.xAxis.visible = false;
    }
  }
  next.style.plotPadding = expandPadding(next.style.plotPadding);
  next.tooltip.followCursor = next.tooltip.followCursor !== false;
  next.legend.position = ["top", "bottom", "left", "right"].includes(next.legend.position)
    ? next.legend.position
    : "top";
  next.layout.groupWidthRatio = clamp(
    toNumber(next.layout.groupWidthRatio, DEFAULT_OPTIONS.layout.groupWidthRatio),
    0.25,
    1
  );
  next.boxLabels.position = resolveBoxLabelPosition(next.boxLabels.position, next.orientation);
  next.boxLabels.offset = Math.max(
    0,
    toNumber(next.boxLabels.offset, DEFAULT_OPTIONS.boxLabels.offset)
  );
  next.boxLabels.fontSize = Math.max(
    8,
    toNumber(next.boxLabels.fontSize, DEFAULT_OPTIONS.boxLabels.fontSize)
  );
  next.dataLabels.metrics = resolveDataLabelMetrics(next.dataLabels.metrics).map(
    (metric) => metric.key
  );
  next.dataLabels.offset = Math.max(
    0,
    toNumber(next.dataLabels.offset, DEFAULT_OPTIONS.dataLabels.offset)
  );
  next.dataLabels.fontSize = Math.max(
    4,
    toNumber(next.dataLabels.fontSize, DEFAULT_OPTIONS.dataLabels.fontSize)
  );
  next.dataLabels.minFontSize = Math.min(
    next.dataLabels.fontSize,
    Math.max(4, toNumber(next.dataLabels.minFontSize, DEFAULT_OPTIONS.dataLabels.minFontSize))
  );
  next.dataLabels.adaptiveFontSize = next.dataLabels.adaptiveFontSize !== false;
  next.dataLabels.fit = next.dataLabels.fit === "all" ? "all" : "auto";
  next.dataLabels.gap = Math.max(
    0,
    toNumber(next.dataLabels.gap, DEFAULT_OPTIONS.dataLabels.gap)
  );
  next.outliers.radius = Math.max(0, toNumber(next.outliers.radius, DEFAULT_OPTIONS.outliers.radius));
  next.outliers.strokeWidth = Math.max(
    0,
    toNumber(next.outliers.strokeWidth, DEFAULT_OPTIONS.outliers.strokeWidth)
  );
  next.outliers.swarm = next.outliers.swarm !== false;
  next.outliers.swarmPadding = Math.max(
    0,
    toNumber(next.outliers.swarmPadding, DEFAULT_OPTIONS.outliers.swarmPadding)
  );
  next.outliers.swarmWidthRatio = clamp(
    toNumber(next.outliers.swarmWidthRatio, DEFAULT_OPTIONS.outliers.swarmWidthRatio),
    0,
    4
  );
  next.outliers.maxSwarmWidth =
    next.outliers.maxSwarmWidth === null || next.outliers.maxSwarmWidth === undefined
      ? null
      : Math.max(0, toNumber(next.outliers.maxSwarmWidth, 0));
  return next;
}

function toRows(data) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") return Object.values(data);
  return [];
}

function resolvePlotMode(mode, rows = []) {
  if (mode === "standalone" || mode === "single") return "standalone";
  if (mode === "category") return "category";
  const hasRows = rows.length > 0;
  const allBareValues = hasRows && rows.every((row) => Array.isArray(row) || asNumber(row) !== null);
  return allBareValues ? "standalone" : "category";
}

function asNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  return null;
}

function quantile(sorted, p) {
  if (sorted.length === 1) return sorted[0];
  const index = (sorted.length - 1) * p;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

function isStatisticalOutlier(stats, value) {
  return (
    Number.isFinite(stats?.lowerFence) &&
    Number.isFinite(stats?.upperFence) &&
    (value < stats.lowerFence || value > stats.upperFence)
  );
}

function resolveOutlierPoint(group, value, claimedIndexes, outlierIndex) {
  const point = group.points.find(
    (candidate) =>
      candidate.value === value &&
      isStatisticalOutlier(group.stats, candidate.value) &&
      !claimedIndexes.has(candidate.index)
  );
  if (!point) return { value, index: outlierIndex };

  claimedIndexes.add(point.index);
  return point;
}

function createLinearScale(domain, range) {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0 || 1;
  return (value) => r0 + ((value - d0) / span) * (r1 - r0);
}

function getTicks(domain, requested = 5) {
  if (Array.isArray(requested)) return requested.map(asNumber).filter((value) => value !== null);
  const count = Math.max(2, Math.min(10, Math.round(Number(requested) || 5)));
  const [min, max] = domain;
  const span = max - min || 1;
  const step = niceStep(span / (count - 1));
  const start = Math.ceil(min / step) * step;
  const ticks = [];
  const epsilon = Math.abs(step) * 1e-9;
  for (let value = start; value <= max + epsilon; value += step) {
    ticks.push(roundToStep(value, step));
  }
  return ticks.length ? ticks : [min, max];
}

function niceDomain(domain) {
  const [min, max] = domain;
  const span = max - min || 1;
  const step = niceStep(span / 5);
  return [Math.floor(min / step) * step, Math.ceil(max / step) * step];
}

function niceStep(rawStep) {
  const exponent = Math.floor(Math.log10(rawStep || 1));
  const power = 10 ** exponent;
  const fraction = rawStep / power;
  const niceFraction = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return niceFraction * power;
}

function roundToStep(value, step) {
  const decimals = Math.max(0, -Math.floor(Math.log10(step)) + 1);
  return Number(value.toFixed(decimals));
}

function formatTick(value, formatter) {
  if (typeof formatter === "function") return String(formatter(value));
  return typeof value === "number" ? formatNumber(value) : String(value);
}

function formatNumber(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return "";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
}

function svgEl(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  Object.entries(attrs).forEach(([key, value]) => {
    if (value === null || value === undefined) return;
    node.setAttribute(key, String(value));
  });
  children.flat().forEach((child) => {
    if (child) node.append(child);
  });
  return node;
}

function svgText(text, attrs = {}) {
  const node = svgEl("text", attrs);
  node.textContent = text;
  return node;
}

function expandPadding(value) {
  if (typeof value === "number" || typeof value === "string") {
    const number = toNumber(value, 0);
    return { top: number, right: number, bottom: number, left: number };
  }
  return {
    top: toNumber(value?.top, DEFAULT_OPTIONS.style.plotPadding.top),
    right: toNumber(value?.right, DEFAULT_OPTIONS.style.plotPadding.right),
    bottom: toNumber(value?.bottom, DEFAULT_OPTIONS.style.plotPadding.bottom),
    left: toNumber(value?.left, DEFAULT_OPTIONS.style.plotPadding.left)
  };
}

function toNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function toCssSize(value) {
  if (typeof value === "number") return `${value}px`;
  if (typeof value === "string") return value;
  return "0";
}

function toCssPadding(value) {
  if (typeof value === "number" || typeof value === "string") return toCssSize(value);
  const padding = {
    top: toCssSize(value?.top),
    right: toCssSize(value?.right),
    bottom: toCssSize(value?.bottom),
    left: toCssSize(value?.left)
  };
  return `${padding.top} ${padding.right} ${padding.bottom} ${padding.left}`;
}

function deterministicJitter(input) {
  let hash = 2166136261;
  const text = String(input);
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) / 4294967295 - 0.5) * 2;
}

function spreadOffset(index, total, span) {
  if (total <= 1) return 0;
  return ((index / (total - 1)) - 0.5) * span * 0.48;
}

function resolveOutlierOffsets(values, scale, boxWidth, options, availableWidth = boxWidth) {
  if (!options.swarm) {
    return values.map((_, index) => spreadOffset(index, values.length, boxWidth));
  }
  if (values.length <= 1) return values.map(() => 0);

  const radius = Math.max(0, toNumber(options.radius, DEFAULT_OPTIONS.outliers.radius));
  const minDistance = Math.max(1, radius * 2 + toNumber(options.swarmPadding, 0));
  const requestedSwarmWidth =
    options.maxSwarmWidth === null || options.maxSwarmWidth === undefined
      ? boxWidth * toNumber(options.swarmWidthRatio, DEFAULT_OPTIONS.outliers.swarmWidthRatio)
      : toNumber(options.maxSwarmWidth, boxWidth);
  const fittedSwarmWidth = Math.max(boxWidth, availableWidth * 0.86);
  const swarmWidth = Math.min(requestedSwarmWidth, fittedSwarmWidth);
  const maxOffset = Math.max(minDistance / 2, swarmWidth / 2);
  const step = Math.max(1, minDistance * 0.72);
  const candidates = swarmCandidates(maxOffset, step);
  const placed = [];
  const offsets = Array(values.length).fill(0);
  const ordered = values
    .map((value, index) => ({ value, index, primary: scale(value) }))
    .sort((a, b) => a.primary - b.primary || a.index - b.index);

  for (const point of ordered) {
    const nearby = placed.filter((other) => Math.abs(point.primary - other.primary) < minDistance);
    let offset = candidates.find((candidate) =>
      nearby.every((other) => {
        const primaryGap = point.primary - other.primary;
        const crossGap = candidate - other.offset;
        return primaryGap * primaryGap + crossGap * crossGap >= minDistance * minDistance;
      })
    );

    if (offset === undefined) {
      offset = bestAvailableSwarmOffset(point.primary, nearby, candidates);
    }

    offsets[point.index] = offset;
    placed.push({ ...point, offset });
  }

  return offsets;
}

function swarmCandidates(maxOffset, step) {
  const offsets = [0];
  const steps = Math.max(1, Math.floor(maxOffset / step));
  for (let index = 1; index <= steps; index += 1) {
    const offset = Math.min(maxOffset, index * step);
    offsets.push(-offset, offset);
  }
  if (offsets[offsets.length - 2] !== -maxOffset) offsets.push(-maxOffset, maxOffset);
  return Array.from(new Set(offsets.map((offset) => Number(offset.toFixed(3)))));
}

function bestAvailableSwarmOffset(primary, nearby, candidates) {
  let best = candidates[0] || 0;
  let bestScore = -Infinity;
  for (const candidate of candidates) {
    const score = nearby.reduce((minimum, other) => {
      const primaryGap = primary - other.primary;
      const crossGap = candidate - other.offset;
      return Math.min(minimum, primaryGap * primaryGap + crossGap * crossGap);
    }, Infinity);
    const centeredScore = score - Math.abs(candidate) * 0.01;
    if (centeredScore > bestScore) {
      best = candidate;
      bestScore = centeredScore;
    }
  }
  return best;
}

function resolveBoxLabelPosition(position, orientation) {
  if (["top", "bottom", "left", "right", "center"].includes(position)) return position;
  return orientation === "horizontal" ? "right" : "top";
}

function resolveDataLabelMetrics(metrics) {
  const keys = Array.isArray(metrics) ? metrics : DEFAULT_OPTIONS.dataLabels.metrics;
  return keys
    .map((key) => DATA_LABEL_METRICS.find((metric) => metric.key === key))
    .filter(Boolean);
}

function resolveDataLabelLayout(labels, geometry, options) {
  const fontSizes = dataLabelFontSizes(options);
  const gap = Math.max(0, toNumber(options.gap, DEFAULT_OPTIONS.dataLabels.gap));
  const fit = options.fit === "all" ? "all" : "auto";

  if (fit === "all") {
    for (const fontSize of fontSizes) {
      const placed = placeDataLabels(labels, geometry, fontSize, gap, true, options);
      if (placed) return { ...placed, fontSize };
    }
    const placed = placeDataLabels(labels, geometry, fontSizes[fontSizes.length - 1], gap, false, options);
    return placed ? { ...placed, fontSize: fontSizes[fontSizes.length - 1] } : null;
  }

  for (const tier of dataLabelFitTiers(labels)) {
    const tierLabels = labels.filter((label) => tier.includes(label.key));
    if (!tierLabels.length) continue;
    for (const fontSize of fontSizes) {
      const placed = placeDataLabels(tierLabels, geometry, fontSize, gap, true, options);
      if (placed) return { ...placed, fontSize };
    }
  }

  return null;
}

function dataLabelFontSizes(options) {
  const maxFontSize = Math.max(4, toNumber(options.fontSize, DEFAULT_OPTIONS.dataLabels.fontSize));
  const minFontSize =
    options.adaptiveFontSize === false
      ? maxFontSize
      : Math.min(
          maxFontSize,
          Math.max(4, toNumber(options.minFontSize, DEFAULT_OPTIONS.dataLabels.minFontSize))
        );
  const sizes = [];
  for (let size = maxFontSize; size >= minFontSize; size -= 1) {
    sizes.push(Number(size.toFixed(2)));
  }
  if (sizes[sizes.length - 1] !== minFontSize) sizes.push(Number(minFontSize.toFixed(2)));
  return Array.from(new Set(sizes));
}

function dataLabelFitTiers(labels) {
  const requestedKeys = labels.map((label) => label.key);
  const tierKeys = [
    requestedKeys,
    ["lowerWhisker", "median", "upperWhisker"],
    ["lowerWhisker", "upperWhisker"],
    ["median"]
  ];
  const seen = new Set();
  return tierKeys
    .map((tier) => tier.filter((key) => requestedKeys.includes(key)))
    .filter((tier) => {
      if (!tier.length) return false;
      const id = tier.join("|");
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
}

function placeDataLabels(labels, geometry, fontSize, gap, requireFit, options) {
  return geometry.orientation === "vertical"
    ? placeVerticalDataLabels(labels, geometry, fontSize, gap, requireFit)
    : placeHorizontalDataLabels(labels, geometry, fontSize, gap, requireFit, options);
}

function placeVerticalDataLabels(labels, geometry, fontSize, gap, requireFit) {
  const { plot } = geometry;
  const min = plot.y + fontSize / 2;
  const max = plot.y + plot.height - fontSize / 2;
  if (requireFit && min > max) return null;

  if (!requireFit) {
    return {
      labels: distributeLabelPositions(
        labels.map((label) => ({
          ...label,
          target: label.y,
          size: fontSize
        })),
        plot.y,
        plot.y + plot.height,
        gap
      )
    };
  }

  const placed = labels.map((label) => ({
    ...label,
    size: fontSize,
    position: clampLabelPosition(label.y, min, max)
  }));
  return labelIntervalsFit(placed, gap) ? { labels: placed } : null;
}

function placeHorizontalDataLabels(labels, geometry, fontSize, gap, requireFit, options) {
  const { plot } = geometry;
  const offset = Math.max(0, toNumber(options.offset, DEFAULT_OPTIONS.dataLabels.offset));
  const y = clamp(geometry.maxY + offset, plot.y, plot.y + plot.height - fontSize);

  if (!requireFit) {
    return {
      y,
      labels: distributeLabelPositions(
        labels.map((label) => ({
          ...label,
          target: label.x,
          size: estimateTextWidth(label.text, fontSize)
        })),
        plot.x,
        plot.x + plot.width,
        gap
      )
    };
  }

  const placed = [];
  for (const label of labels) {
    const size = estimateTextWidth(label.text, fontSize);
    const min = plot.x + size / 2;
    const max = plot.x + plot.width - size / 2;
    if (min > max) return null;
    placed.push({
      ...label,
      size,
      position: clampLabelPosition(label.x, min, max)
    });
  }
  return labelIntervalsFit(placed, gap) ? { labels: placed, y } : null;
}

function labelIntervalsFit(labels, gap) {
  const ordered = [...labels].sort((a, b) => a.position - b.position);
  for (let index = 1; index < ordered.length; index += 1) {
    const previous = ordered[index - 1];
    const current = ordered[index];
    const previousEnd = previous.position + previous.size / 2;
    const currentStart = current.position - current.size / 2;
    if (currentStart - previousEnd < gap) return false;
  }
  return true;
}

function estimateTextWidth(text, fontSize) {
  return Math.max(fontSize * 2.5, String(text).length * fontSize * 0.56);
}

function placeCollisionAwareText(label, orientation, plot, occupiedBounds, gap = 2) {
  const fontSize = Math.max(1, toNumber(label.fontSize, 11));
  const base = fitTextInsidePlot(
    {
      ...label,
      fontSize,
      x: Number.isFinite(label.x) ? label.x : plot.x,
      y: Number.isFinite(label.y) ? label.y : plot.y + fontSize
    },
    plot
  );
  const step = fontSize * 1.25 + gap;
  const span = orientation === "vertical" ? plot.height : plot.width;
  const steps = Math.max(1, Math.ceil(span / step));
  const offsets = [0];
  for (let index = 1; index <= steps; index += 1) {
    offsets.push(-index * step, index * step);
  }

  let best = null;
  for (const offset of offsets) {
    const candidate = fitTextInsidePlot(
      {
        ...base,
        x: base.x + (orientation === "horizontal" ? offset : 0),
        y: base.y + (orientation === "vertical" ? offset : 0)
      },
      plot
    );
    const overlaps = occupiedBounds.filter((bounds) =>
      labelBoundsOverlap(candidate.bounds, bounds, gap)
    );
    if (!overlaps.length) return candidate;

    const overlapArea = overlaps.reduce(
      (total, bounds) => total + labelBoundsOverlapArea(candidate.bounds, bounds),
      0
    );
    if (!best || overlapArea < best.overlapArea) {
      best = { ...candidate, overlapArea };
    }
  }
  return best || base;
}

function fitTextInsidePlot(label, plot) {
  let x = label.x;
  let y = label.y;
  let bounds = estimateSvgTextBounds({ ...label, x, y });

  if (bounds.left < plot.x) x += plot.x - bounds.left;
  if (bounds.right > plot.x + plot.width) x -= bounds.right - (plot.x + plot.width);
  if (bounds.top < plot.y) y += plot.y - bounds.top;
  if (bounds.bottom > plot.y + plot.height) y -= bounds.bottom - (plot.y + plot.height);

  bounds = estimateSvgTextBounds({ ...label, x, y });
  return { ...label, x, y, bounds };
}

function estimateSvgTextBounds({ text, x, y, fontSize, anchor, baseline }) {
  const width = estimateTextWidth(text, fontSize);
  const height = fontSize * 1.2;
  const left = anchor === "middle" ? x - width / 2 : anchor === "end" ? x - width : x;
  const top = baseline === "middle" ? y - height / 2 : baseline === "hanging" ? y : y - fontSize;
  return {
    left,
    right: left + width,
    top,
    bottom: top + height
  };
}

function labelBoundsOverlap(first, second, gap = 0) {
  return !(
    first.right + gap <= second.left ||
    second.right + gap <= first.left ||
    first.bottom + gap <= second.top ||
    second.bottom + gap <= first.top
  );
}

function labelBoundsOverlapArea(first, second) {
  const width = Math.max(0, Math.min(first.right, second.right) - Math.max(first.left, second.left));
  const height = Math.max(0, Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top));
  return width * height;
}

function distributeLabelPositions(items, min, max, gap = 0) {
  const ordered = items
    .map((item, index) => {
      const target = Number(item.target);
      return {
        ...item,
        index,
        size: Math.max(0, Number(item.size) || 0),
        target: Number.isFinite(target) ? target : min,
        position: Number.isFinite(target) ? target : min
      };
    })
    .sort((a, b) => a.target - b.target || a.index - b.index);

  for (let index = 0; index < ordered.length; index += 1) {
    const item = ordered[index];
    const lower =
      index === 0
        ? min + item.size / 2
        : ordered[index - 1].position + (ordered[index - 1].size + item.size) / 2 + gap;
    const upper = max - item.size / 2;
    item.position = clampLabelPosition(item.target, lower, upper);
  }

  for (let index = ordered.length - 1; index >= 0; index -= 1) {
    const item = ordered[index];
    const lower = min + item.size / 2;
    const upper =
      index === ordered.length - 1
        ? max - item.size / 2
        : ordered[index + 1].position - (ordered[index + 1].size + item.size) / 2 - gap;
    item.position = clampLabelPosition(item.position, lower, upper);
  }

  for (let index = 0; index < ordered.length; index += 1) {
    const item = ordered[index];
    const lower =
      index === 0
        ? min + item.size / 2
        : ordered[index - 1].position + (ordered[index - 1].size + item.size) / 2 + gap;
    const upper = max - item.size / 2;
    item.position = clampLabelPosition(item.position, lower, upper);
  }

  return ordered.sort((a, b) => a.index - b.index);
}

function clampLabelPosition(value, min, max) {
  if (min > max) return (min + max) / 2;
  return clamp(value, min, max);
}

function localPoint(root, event) {
  const rect = root.getBoundingClientRect?.();
  return {
    x: event.clientX - (rect?.left || 0),
    y: event.clientY - (rect?.top || 0)
  };
}

function isNode(value) {
  return typeof Node !== "undefined" && value instanceof Node;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function mergeOptions(base, override) {
  if (!isPlainObject(base) || !isPlainObject(override)) return cloneObject(override ?? base);
  const output = cloneObject(base);
  for (const [key, value] of Object.entries(override)) {
    if (isPlainObject(value) && isPlainObject(output[key])) {
      output[key] = mergeOptions(output[key], value);
    } else {
      output[key] = cloneObject(value);
    }
  }
  return output;
}

function cloneObject(value) {
  if (Array.isArray(value)) return value.map(cloneObject);
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneObject(item)]));
}

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) !== null &&
    Object.getPrototypeOf(value) !== Date.prototype &&
    !isNode(value)
  );
}
