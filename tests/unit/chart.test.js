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
