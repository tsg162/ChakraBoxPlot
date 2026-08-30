import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeBoxStats, computeDensity, createBoxPlot, normalizeData } from "../../src/index.js";

beforeEach(() => {
  document.body.replaceChildren();
});

function mount(width = 720, height = 360) {
  const element = document.createElement("div");
  Object.defineProperty(element, "clientWidth", {
    configurable: true,
    value: width
  });
  element.getBoundingClientRect = () => ({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: width,
    bottom: height,
    width,
    height,
    toJSON: () => ({})
  });
  document.body.append(element);
  return element;
}

describe("box statistics", () => {
  it("computes quartiles, whiskers, and outliers without mutating input", () => {
    const values = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 40]);
    const stats = computeBoxStats(values);

    expect(stats.count).toBe(9);
    expect(stats.q1).toBe(3);
    expect(stats.median).toBe(5);
    expect(stats.q3).toBe(7);
    expect(stats.iqr).toBe(4);
    expect(stats.lowerWhisker).toBe(1);
    expect(stats.upperWhisker).toBe(8);
    expect(stats.outliers).toEqual([40]);
    expect(values).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 40]);
  });

  it("normalizes row data into category and series groups", () => {
    const rows = Object.freeze([
      Object.freeze({ stage: "Pick", team: "A", hours: 4 }),
      Object.freeze({ stage: "Pick", team: "A", hours: [5, 6] }),
      Object.freeze({ stage: "Pack", team: "B", hours: 9 })
    ]);

    const normalized = normalizeData({
      data: rows,
      categoryKey: "stage",
      seriesKey: "team",
      valueKey: "hours"
    });

    expect(normalized.categories.map((item) => item.id)).toEqual(["Pick", "Pack"]);
    expect(normalized.series.map((item) => item.id)).toEqual(["A", "B"]);
    expect(normalized.groups).toHaveLength(2);
    expect(normalized.groups[0].values).toEqual([4, 5, 6]);
    expect(normalized.groups[0].density.count).toBe(3);
    expect(normalized.groups[0].density.points).toHaveLength(64);
    expect(rows[1]).toEqual({ stage: "Pick", team: "A", hours: [5, 6] });
  });

  it("normalizes bare values as one standalone distribution", () => {
    const normalized = normalizeData({
      data: [18, 22, 25, 28, 31, 34]
    });

    expect(normalized.categories.map((item) => item.id)).toEqual(["Distribution"]);
    expect(normalized.series.map((item) => item.id)).toEqual(["Distribution"]);
    expect(normalized.groups).toHaveLength(1);
    expect(normalized.groups[0].values).toEqual([18, 22, 25, 28, 31, 34]);
  });
});

describe("distribution density", () => {
  it("computes a deterministic Gaussian KDE with sibling-compatible defaults", () => {
    const density = computeDensity([0, 1], {
      bandwidth: 1,
      trim: true,
      samples: 16
    });
    const expectedAtZero =
      (1 / Math.sqrt(2 * Math.PI) + Math.exp(-0.5) / Math.sqrt(2 * Math.PI)) / 2;

    expect(density.count).toBe(2);
    expect(density.bandwidth).toBe(1);
    expect(density.domain).toEqual([0, 1]);
    expect(density.points).toHaveLength(16);
    expect(density.points[0].density).toBeCloseTo(expectedAtZero, 10);
    expect(computeDensity([0, 1], { bandwidth: 1, samples: 16 })).toEqual(density);
  });

  it("handles empty and zero-span distributions without non-finite output", () => {
    expect(computeDensity([])).toEqual({
      count: 0,
      bandwidth: null,
      domain: [0, 1],
      points: [],
      maxDensity: 0
    });

    const density = computeDensity([10, 10, 10]);
    expect(density.domain[0]).toBeLessThan(10);
    expect(density.domain[1]).toBeGreaterThan(10);
    expect(density.points.every((point) => Number.isFinite(point.density))).toBe(true);
  });
});

describe("rendering and lifecycle", () => {
  it("renders grouped boxes, outliers, and cleans up on destroy", () => {
    const target = mount();
    const chart = createBoxPlot(target, {
      data: [
        ...[1, 2, 3, 4, 5, 6, 7, 40].map((value) => ({ category: "A", team: "East", value })),
        ...[2, 3, 4, 5, 6, 7, 8].map((value) => ({ category: "B", team: "West", value }))
      ],
      seriesKey: "team"
    });

    expect(target.querySelectorAll(".cbp-box")).toHaveLength(2);
    expect(target.querySelectorAll(".cbp-outlier")).toHaveLength(1);
    expect(chart.getState().groups[0].stats.median).toBe(4.5);

    chart.setData([{ category: "Only", value: 10 }, { category: "Only", value: 12 }]);
    expect(target.querySelectorAll(".cbp-box")).toHaveLength(1);

    chart.destroy();
    expect(target.querySelector(".cbp-root")).toBeNull();
  });

  it("swarms dense outlier clusters within the configured width", () => {
    const target = mount();
    const core = Array.from({ length: 42 }, (_, index) => ({
      category: "Dense",
      value: Number((10 + Math.sin(index * 1.3) * 0.8).toFixed(2))
    }));
    const outliers = [22, 22.1, 22.2, 22.4, 22.6, 22.8, 23.1, 24.5].map((value) => ({
      category: "Dense",
      value
    }));

    createBoxPlot(target, {
      data: [...core, ...outliers],
      outliers: { radius: 3, maxSwarmWidth: 64, swarmPadding: 1.2 }
    });

    const nodes = Array.from(target.querySelectorAll(".cbp-outlier"));
    const xPositions = nodes.map((node) => Number(node.getAttribute("cx")));
    const uniqueRoundedPositions = new Set(xPositions.map((position) => Math.round(position)));

    expect(nodes).toHaveLength(8);
    expect(uniqueRoundedPositions.size).toBeGreaterThan(3);
    expect(Math.max(...xPositions) - Math.min(...xPositions)).toBeLessThanOrEqual(64);
  });

  it("clusters multi-series boxes tighter than category spacing", () => {
    const target = mount();
    const rows = [];
    for (const category of ["Priority", "Standard"]) {
      for (const team of ["North", "South", "West"]) {
        rows.push(...[1, 2, 3, 4, 5].map((value) => ({ category, team, value })));
      }
    }

    createBoxPlot(target, {
      data: rows,
      seriesKey: "team"
    });

    const centers = Array.from(target.querySelectorAll(".cbp-box")).map((node) => {
      const x = Number(node.getAttribute("x"));
      const width = Number(node.getAttribute("width"));
      return x + width / 2;
    });
    const sameCategoryGap = centers[1] - centers[0];
    const nextCategoryGap = centers[3] - centers[2];

    expect(sameCategoryGap).toBeGreaterThan(0);
    expect(nextCategoryGap).toBeGreaterThan(sameCategoryGap * 1.5);
  });

  it("keeps grouped box and data labels inside the plot without collisions", () => {
    const target = mount(280);
    const rows = [];
    for (const team of ["Trial", "Paid", "Enterprise"]) {
      rows.push(...[20, 30, 40, 50, 60].map((value) => ({ category: "Scale", team, value })));
    }

    const chart = createBoxPlot(target, {
      data: rows,
      seriesKey: "team",
      boxLabels: { visible: true, position: "top", fontSize: 10 },
      dataLabels: { visible: true, fontSize: 8, minFontSize: 7 }
    });

    const labels = Array.from(
      target.querySelectorAll(".cbp-box-label, .cbp-data-label")
    ).map((label) => ({
      text: label.textContent,
      left: Number(label.dataset.labelLeft),
      right: Number(label.dataset.labelRight),
      top: Number(label.dataset.labelTop),
      bottom: Number(label.dataset.labelBottom)
    }));
    const plot = chart.getState().dimensions.plot;

    expect(target.querySelectorAll(".cbp-box-label")).toHaveLength(3);
    expect(labels.length).toBeGreaterThan(3);
    expect(
      labels.every(
        (label) =>
          label.left >= plot.x - 0.01 &&
          label.right <= plot.x + plot.width + 0.01 &&
          label.top >= plot.y - 0.01 &&
          label.bottom <= plot.y + plot.height + 0.01
      )
    ).toBe(true);
    for (let first = 0; first < labels.length; first += 1) {
      for (let second = first + 1; second < labels.length; second += 1) {
        const a = labels[first];
        const b = labels[second];
        const overlaps =
          Math.min(a.right, b.right) > Math.max(a.left, b.left) &&
          Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top);
        expect(overlaps, `${a.text} overlaps ${b.text}`).toBe(false);
      }
    }
  });

  it("renders optional box labels for a standalone non-axis distribution", () => {
    const target = mount();
    createBoxPlot(target, {
      mode: "standalone",
      data: [18, 22, 25, 28, 31, 34],
      boxLabels: { visible: true, text: "Current week" }
    });

    const label = target.querySelector(".cbp-box-label");
    expect(label.textContent).toBe("Current week");
    expect(label.getAttribute("data-category-id")).toBe("Distribution");
    expect(target.querySelector(".cbp-category-tick")).toBeNull();
    expect(target.querySelector(".cbp-x-axis-line")).toBeNull();
  });

  it("renders a horizontal standalone distribution with only a labeled value axis", () => {
    const target = mount();
    createBoxPlot(target, {
      mode: "standalone",
      orientation: "horizontal",
      data: [18, 22, 25, 28, 31, 34],
      xAxis: { label: "Minutes" }
    });

    expect(target.querySelectorAll(".cbp-box")).toHaveLength(1);
    expect(target.querySelector(".cbp-category-tick")).toBeNull();
    expect(target.querySelector(".cbp-y-axis-line")).toBeNull();
    expect(target.querySelector(".cbp-x-axis-line")).not.toBeNull();
    expect(target.querySelector(".cbp-axis-label").textContent).toBe("Minutes");
  });

  it("applies independent min and max bounds to the active value axis", () => {
    const data = [10, 20, 30, 40, 50].map((value) => ({ category: "A", value }));
    const verticalMin = createBoxPlot(mount(), {
      data,
      xAxis: { min: -100 },
      yAxis: { min: 0 },
      valueScale: { nice: false, padding: 0 }
    });
    const verticalMax = createBoxPlot(mount(), {
      data,
      yAxis: { max: 60 },
      valueScale: { nice: false, padding: 0 }
    });
    const horizontal = createBoxPlot(mount(), {
      data,
      orientation: "horizontal",
      xAxis: { min: 0, max: 60 },
      yAxis: { min: -100, max: 100 },
      valueScale: { nice: false, padding: 0 }
    });

    expect(verticalMin.resolveValueDomain()).toEqual([0, 50]);
    expect(verticalMax.resolveValueDomain()).toEqual([10, 60]);
    expect(horizontal.resolveValueDomain()).toEqual([0, 60]);
  });

  it("keeps automatic ticks inside a one-sided bounded domain", () => {
    const target = mount();
    const chart = createBoxPlot(target, {
      data: [25, 123, 246, 370, 431].map((value) => ({ category: "A", value })),
      yAxis: { min: 0 }
    });
    const plot = chart.getState().dimensions.plot;
    const tickPositions = Array.from(target.querySelectorAll(".cbp-grid-y")).map((node) =>
      Number(node.getAttribute("y1"))
    );

    expect(tickPositions.length).toBeGreaterThan(1);
    expect(
      tickPositions.every((position) => position >= plot.y && position <= plot.y + plot.height)
    ).toBe(true);
  });

  it("renders vertical data labels for quartiles, median, and whisker min/max", () => {
    const target = mount();
    createBoxPlot(target, {
      data: [1, 2, 3, 4, 5, 100].map((value) => ({ category: "A", value })),
      valueScale: { domain: [0, 6] },
      dataLabels: { visible: true }
    });

    const labels = Array.from(target.querySelectorAll(".cbp-data-label"));
    const box = target.querySelector(".cbp-box");
    const boxRight = Number(box.getAttribute("x")) + Number(box.getAttribute("width"));

    expect(labels.map((label) => label.textContent)).toEqual([
      "1",
      "2.25",
      "3.5",
      "4.75",
      "5"
    ]);
    expect(labels.map((label) => label.getAttribute("data-metric"))).toEqual([
      "lowerWhisker",
      "q1",
      "median",
      "q3",
      "upperWhisker"
    ]);
    expect(labels.map((label) => label.textContent)).not.toContain("100");
    expect(labels.every((label) => Number(label.getAttribute("x")) > boxRight)).toBe(true);
  });

  it("adapts vertical data labels when the metric positions are cramped", () => {
    const target = mount();
    createBoxPlot(target, {
      data: [48, 49, 49.2, 49.4, 50].map((value) => ({ category: "A", value })),
      valueScale: { domain: [0, 1000] },
      dataLabels: { visible: true }
    });

    const labels = Array.from(target.querySelectorAll(".cbp-data-label"));

    expect(labels).toHaveLength(1);
    expect(labels[0].getAttribute("data-metric")).toBe("median");
    expect(labels[0].textContent).toBe("49.2");
  });

  it("shrinks adaptive data labels before dropping metrics", () => {
    const target = mount();
    createBoxPlot(target, {
      data: [0, 4, 8, 12, 16].map((value) => ({ category: "A", value })),
      valueScale: { domain: [-4, 94] },
      dataLabels: { visible: true, fontSize: 10, minFontSize: 8 }
    });

    const labels = Array.from(target.querySelectorAll(".cbp-data-label"));

    expect(labels).toHaveLength(5);
    expect(labels.map((label) => label.getAttribute("font-size"))).toEqual([
      "8",
      "8",
      "8",
      "8",
      "8"
    ]);
  });

  it("supports smaller fixed data label font sizes", () => {
    const target = mount();
    createBoxPlot(target, {
      data: [1, 2, 3, 4, 5].map((value) => ({ category: "A", value })),
      dataLabels: { visible: true, fontSize: 6, adaptiveFontSize: false }
    });

    const labels = Array.from(target.querySelectorAll(".cbp-data-label"));

    expect(labels).toHaveLength(5);
    expect(labels.every((label) => label.getAttribute("font-size") === "6")).toBe(true);
    expect(labels.every((label) => getComputedStyle(label).fontSize === "6px")).toBe(true);
  });

  it("does not duplicate outliers in the raw point overlay", () => {
    const data = [1, 2, 3, 4, 5, 6, 7, 8, 40].map((value, index) => ({
      category: "A",
      label: `P${index + 1}`,
      value
    }));
    const vertical = mount();
    const horizontal = mount();

    createBoxPlot(vertical, {
      data,
      labelKey: "label",
      rawPoints: { visible: true }
    });
    createBoxPlot(horizontal, {
      data,
      labelKey: "label",
      orientation: "horizontal",
      rawPoints: { visible: true }
    });

    expect(vertical.querySelectorAll(".cbp-raw-point")).toHaveLength(8);
    expect(vertical.querySelectorAll(".cbp-outlier")).toHaveLength(1);
    expect(horizontal.querySelectorAll(".cbp-raw-point")).toHaveLength(8);
    expect(horizontal.querySelectorAll(".cbp-outlier")).toHaveLength(1);
  });

  it("renders horizontal data labels directly underneath the box", () => {
    const target = mount();
    createBoxPlot(target, {
      orientation: "horizontal",
      data: [10, 20, 30, 40, 50].map((value) => ({ category: "A", value })),
      xAxis: { tickFormat: (value) => `${value}%` },
      dataLabels: { visible: true }
    });

    const labels = Array.from(target.querySelectorAll(".cbp-data-label"));
    const box = target.querySelector(".cbp-box");
    const boxBottom = Number(box.getAttribute("y")) + Number(box.getAttribute("height"));

    expect(labels.map((label) => label.textContent)).toEqual([
      "10%",
      "20%",
      "30%",
      "40%",
      "50%"
    ]);
    expect(labels.every((label) => Number(label.getAttribute("y")) > boxBottom)).toBe(true);
    expect(labels.every((label) => label.getAttribute("text-anchor") === "middle")).toBe(true);
  });

  it("renders empty, loading, and error states", () => {
    const empty = mount();
    const loading = mount();
    const error = mount();

    createBoxPlot(empty, { data: [], states: { empty: { message: "Nothing here" } } });
    createBoxPlot(loading, { states: { loading: { enabled: true, message: "Loading rows" } } });
    createBoxPlot(error, { states: { error: { enabled: true, message: "Failed stats" } } });

    expect(empty.querySelector('.cbp-state[data-state="empty"]').textContent).toContain("Nothing here");
    expect(loading.querySelector('.cbp-state[data-state="loading"]').textContent).toContain("Loading rows");
    expect(error.querySelector('.cbp-state[data-state="error"]').textContent).toContain("Failed stats");
  });

  it("uses a theme-only text color for legend content", () => {
    const target = mount();
    createBoxPlot(target, {
      data: [
        ...[1, 2, 3].map((value) => ({ category: "A", team: "North", value })),
        ...[4, 5, 6].map((value) => ({ category: "A", team: "South", value }))
      ],
      seriesKey: "team",
      theme: { colors: { text: "#ffffff" } }
    });

    const root = target.querySelector(".cbp-root");
    const legendItem = target.querySelector(".cbp-legend-item");

    expect(root.style.color).toBe("rgb(255, 255, 255)");
    expect(legendItem.closest(".cbp-root")).toBe(root);
    expect(getComputedStyle(legendItem).color).toBe("inherit");
  });

  it("uses a theme-only text color for chart states", () => {
    const target = mount();
    createBoxPlot(target, {
      theme: { colors: { text: "#ffffff" } },
      states: { loading: { enabled: true, message: "Loading themed rows" } }
    });

    const root = target.querySelector(".cbp-root");
    const state = target.querySelector('.cbp-state[data-state="loading"]');

    expect(root.style.color).toBe("rgb(255, 255, 255)");
    expect(state.closest(".cbp-root")).toBe(root);
    expect(getComputedStyle(state).color).toBe("inherit");
  });

  it("treats string tooltip render output as text, not HTML", () => {
    const target = mount();
    const renderTooltip = vi.fn(() => "<strong>Unsafe</strong>");
    createBoxPlot(target, {
      data: [1, 2, 3, 4, 5].map((value) => ({ category: "Safe", value })),
      tooltip: { render: renderTooltip }
    });

    const box = target.querySelector(".cbp-box");
    box.dispatchEvent(
      new MouseEvent("pointermove", {
        bubbles: true,
        clientX: 120,
        clientY: 90
      })
    );

    const tooltip = target.querySelector(".cbp-tooltip");
    expect(tooltip.dataset.visible).toBe("true");
    expect(tooltip.textContent).toBe("<strong>Unsafe</strong>");
    expect(tooltip.querySelector("strong")).toBeNull();
    expect(renderTooltip.mock.calls[0][0].density.count).toBe(5);
    expect(renderTooltip.mock.calls[0][0].probe).toMatchObject({
      countBelow: expect.any(Number),
      countAbove: expect.any(Number)
    });
  });

  it("renders a rich default tooltip with a distribution chart", () => {
    const target = mount();
    createBoxPlot(target, {
      data: [1, 2, 3, 4, 20].map((value) => ({
        category: "Priority",
        team: "North",
        value
      })),
      seriesKey: "team"
    });

    target.querySelector(".cbp-box").dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 150, clientY: 100 })
    );
    const tooltip = target.querySelector(".cbp-tooltip");
    expect(tooltip.querySelector(".cbp-tt-title").textContent).toBe("Priority / North");
    expect(tooltip.querySelector(".cbp-tt-count").textContent).toBe("n=5");
    expect(tooltip.querySelector(".cbp-tt-spark-area")).not.toBeNull();
    expect(tooltip.querySelector(".cbp-tt-spark-iqr")).not.toBeNull();
    expect(tooltip.querySelector(".cbp-tt-spark-median")).not.toBeNull();
    expect(tooltip.querySelector(".cbp-tt-probe").dataset.active).toBe("true");
    expect(tooltip.querySelector(".cbp-tt-probe-meta").textContent).toMatch(
      /percentile · \d+ below · \d+ above/
    );
    expect(tooltip.textContent).toContain("Whiskers");
    expect(tooltip.textContent).toContain("KDE bandwidth");

    target.querySelector(".cbp-outlier").dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 160, clientY: 80 })
    );
    expect(tooltip.querySelector(".cbp-tt-observation-label").textContent).toBe("Outlier");
    expect(tooltip.querySelector(".cbp-tt-spark-value")).not.toBeNull();
    expect(tooltip.querySelector(".cbp-tt-spark-value-dot")).not.toBeNull();
  });

  it("maps pointer position through vertical and horizontal value axes", () => {
    const vertical = mount(720, 360);
    const horizontal = mount(720, 360);
    const verticalContexts = [];
    const horizontalContexts = [];
    const data = [0, 2, 4, 6, 8, 10];

    createBoxPlot(vertical, {
      data,
      valueScale: { domain: [0, 10] },
      tooltip: { render: (context) => verticalContexts.push(context) && "vertical" }
    });
    createBoxPlot(horizontal, {
      data,
      orientation: "horizontal",
      valueScale: { domain: [0, 10] },
      tooltip: { render: (context) => horizontalContexts.push(context) && "horizontal" }
    });

    const verticalBox = vertical.querySelector(".cbp-box");
    verticalBox.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 320, clientY: 70 })
    );
    verticalBox.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 320, clientY: 220 })
    );
    expect(verticalContexts[0].probe.value).toBeGreaterThan(verticalContexts[1].probe.value);

    const horizontalBox = horizontal.querySelector(".cbp-box");
    horizontalBox.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 120, clientY: 150 })
    );
    horizontalBox.dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 580, clientY: 150 })
    );
    expect(horizontalContexts[1].probe.value).toBeGreaterThan(horizontalContexts[0].probe.value);
    expect(horizontalContexts[1].probe.percentile).toBeGreaterThan(
      horizontalContexts[0].probe.percentile
    );
  });

  it("can disable the built-in distribution chart", () => {
    const target = mount();
    createBoxPlot(target, {
      data: [1, 2, 3, 4, 5],
      tooltip: { distribution: false }
    });

    target.querySelector(".cbp-box").dispatchEvent(
      new MouseEvent("pointermove", { bubbles: true, clientX: 150, clientY: 100 })
    );
    const tooltip = target.querySelector(".cbp-tooltip");
    expect(tooltip.querySelector(".cbp-tt-spark")).toBeNull();
    expect(tooltip.textContent).not.toContain("KDE bandwidth");
  });

  it("anchors the tooltip to the hovered mark when followCursor is false", () => {
    const target = mount();
    createBoxPlot(target, {
      data: [1, 2, 3, 4, 5].map((value) => ({ category: "Anchored", value })),
      tooltip: { followCursor: false }
    });

    const box = target.querySelector(".cbp-box");
    box.dispatchEvent(
      new MouseEvent("pointermove", {
        bubbles: true,
        clientX: 80,
        clientY: 70
      })
    );
    const tooltip = target.querySelector(".cbp-tooltip");
    const firstPosition = [tooltip.style.left, tooltip.style.top];

    box.dispatchEvent(
      new MouseEvent("pointermove", {
        bubbles: true,
        clientX: 620,
        clientY: 310
      })
    );

    expect([tooltip.style.left, tooltip.style.top]).toEqual(firstPosition);
  });

  it("renders tick lines only for axes that enable them", () => {
    const vertical = mount();
    const horizontal = mount();
    const data = [
      ...[1, 2, 3].map((value) => ({ category: "A", value })),
      ...[2, 3, 4].map((value) => ({ category: "B", value }))
    ];

    createBoxPlot(vertical, {
      data,
      xAxis: { tickLine: true },
      yAxis: { tickLine: false }
    });
    createBoxPlot(horizontal, {
      data,
      orientation: "horizontal",
      xAxis: { tickLine: true },
      yAxis: { tickLine: true }
    });

    expect(vertical.querySelectorAll(".cbp-x-axis-tick-line")).toHaveLength(2);
    expect(vertical.querySelectorAll(".cbp-y-axis-tick-line")).toHaveLength(0);
    expect(horizontal.querySelectorAll(".cbp-x-axis-tick-line").length).toBeGreaterThan(0);
    expect(horizontal.querySelectorAll(".cbp-y-axis-tick-line")).toHaveLength(2);
  });

  it("applies the documented style surface", () => {
    const target = mount();
    createBoxPlot(target, {
      data: [1, 2, 3, 4, 5].map((value) => ({ category: "Styled", value })),
      style: {
        background: "#f1f5f9",
        foreground: "#123456",
        fontFamily: "Georgia",
        fontSize: 15,
        borderRadius: 9,
        padding: { top: 1, right: 2, bottom: 3, left: 4 },
        plotPadding: { top: 31, right: 32, bottom: 33, left: 34 }
      },
      theme: { colors: { text: "#ffffff" } }
    });

    const root = target.querySelector(".cbp-root");
    const surface = target.querySelector(".cbp-surface");
    const box = target.querySelector(".cbp-box");

    expect(root.style.background).toBe("rgb(241, 245, 249)");
    expect(root.style.color).toBe("rgb(18, 52, 86)");
    expect(root.style.fontFamily).toBe("Georgia");
    expect(root.style.fontSize).toBe("15px");
    expect(root.style.borderRadius).toBe("9px");
    expect(root.style.padding).toBe("1px 2px 3px 4px");
    expect(surface.getAttribute("fill")).toBe("#f1f5f9");
    expect(Number(box.getAttribute("x"))).toBeGreaterThan(34);
  });

  it.each(["top", "bottom", "left", "right"])(
    "lays out the legend at the accepted %s position",
    (position) => {
      const target = mount();
      createBoxPlot(target, {
        data: [
          ...[1, 2, 3].map((value) => ({ category: "A", team: "North", value })),
          ...[4, 5, 6].map((value) => ({ category: "A", team: "South", value }))
        ],
        seriesKey: "team",
        legend: { position }
      });

      const root = target.querySelector(".cbp-root");
      const legend = target.querySelector(".cbp-legend");
      const svg = target.querySelector(".cbp-svg");
      const legendIndex = Array.from(root.children).indexOf(legend);
      const svgIndex = Array.from(root.children).indexOf(svg);

      expect(root.dataset.legendPosition).toBe(position);
      expect(legend.dataset.position).toBe(position);
      expect(legendIndex < svgIndex).toBe(position === "top" || position === "left");
      expect(getComputedStyle(root).display).toBe(
        position === "left" || position === "right" ? "grid" : "block"
      );
      expect(getComputedStyle(legend).flexDirection).toBe(
        position === "left" || position === "right" ? "column" : "row"
      );
    }
  );

  it("supports keyboard exploration and hover callbacks", () => {
    const target = mount();
    const onHover = vi.fn();
    createBoxPlot(target, {
      data: [1, 2, 3, 4, 50].map((value) => ({ category: "Keyboard", value })),
      onHover
    });

    const root = target.querySelector(".cbp-root");
    root.focus();
    root.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));

    expect(target.querySelector(".cbp-tooltip").dataset.visible).toBe("true");
    expect(target.querySelector(".cbp-active")).not.toBeNull();
    expect(onHover).toHaveBeenCalledWith(
      expect.objectContaining({
        category: expect.objectContaining({ label: "Keyboard" })
      }),
      expect.objectContaining({ id: expect.stringMatching(/^cbp-/) })
    );
  });

  it("toggles legend series and hides raw points with the series", () => {
    const target = mount();
    const chart = createBoxPlot(target, {
      data: [
        ...[1, 2, 3].map((value) => ({ category: "Q1", team: "North", value })),
        ...[4, 5, 6].map((value) => ({ category: "Q1", team: "South", value }))
      ],
      seriesKey: "team",
      rawPoints: { visible: true }
    });

    expect(target.querySelectorAll(".cbp-raw-point")).toHaveLength(6);
    target.querySelector('.cbp-legend-item[data-series-id="South"]').click();

    expect(chart.getState().hiddenSeries).toEqual(["South"]);
    expect(target.querySelectorAll('.cbp-box[data-series-id="South"]')).toHaveLength(0);
    expect(target.querySelectorAll('.cbp-raw-point[data-series-id="South"]')).toHaveLength(0);
    expect(target.querySelectorAll(".cbp-raw-point")).toHaveLength(3);
  });
});
