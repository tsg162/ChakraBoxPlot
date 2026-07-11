import { beforeEach, describe, expect, it, vi } from "vitest";
import { computeBoxStats, createBoxPlot, normalizeData } from "../../src/index.js";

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

  it("treats string tooltip render output as text, not HTML", () => {
    const target = mount();
    createBoxPlot(target, {
      data: [1, 2, 3, 4, 5].map((value) => ({ category: "Safe", value })),
      tooltip: { render: () => "<strong>Unsafe</strong>" }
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
  });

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
