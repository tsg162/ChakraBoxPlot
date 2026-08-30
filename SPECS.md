# Chakra Box Plot — Vanilla JS Project Spec

## Product vision

Chakra Box Plot is a small, framework-free JavaScript/SVG charting primitive for comparing distributions in product dashboards. The library focuses on the statistical shape of a group: quartiles, median, IQR, whiskers, and outliers, with optional raw point overlays when analysts need more detail.

## Design principles

The library should be:

**Statistically explicit.** Quartile and outlier calculations are exposed through `computeBoxStats` so callers can test and reuse the same logic.

**Dashboard-native.** Defaults favor compact chart panels, readable labels, responsive SVG, safe tooltips with distribution context, and theme integration over decorative effects.

**Framework-independent.** The core package is plain JavaScript and SVG. It works from an ES module import or the generated IIFE bundle.

**Interactive but predictable.** Hover, keyboard exploration, legend toggles, raw points, swarmed outliers, and state surfaces are included without introducing a state-management framework.

## Input model

The primary input is table-like row data:

```js
createBoxPlot("#chart", {
  data: rows,
  categoryKey: "stage",
  seriesKey: "team",
  valueKey: "hours"
});
```

Rows may provide a single numeric value or an array of numeric values at `valueKey`. Internally, `normalizeData` groups values by category and optional series. Multi-series categories render as compact clusters with a wider gap between adjacent categories, and callers can enable `boxLabels` for standalone or per-series distribution labels.

Callers can enable `dataLabels` to show value labels for the five key box metrics on every rendered box: whisker min, Q1, median, Q3, and whisker max. Vertical boxes render these values to the right of the box; horizontal boxes render them underneath. Labels fit adaptively by default, trying all five values first, then min/median/max, min/max, and median-only while shrinking from `fontSize` down to `minFontSize` when allowed.

Outliers retain their exact value-axis position and can be swarmed across the perpendicular axis so dense clusters remain visible and hoverable. Callers can tune `outliers.maxSwarmWidth`, `outliers.swarmWidthRatio`, and `outliers.swarmPadding` for crowded dashboard layouts.

The default tooltip renders a compact Gaussian KDE for each group, with an IQR band, median marker, summary grid, and KDE bandwidth. Pointer movement along the active value axis drives a live probe: Y for vertical plots and X for horizontal plots. The tooltip reports the probed value, empirical mid-rank percentile, below/above counts, and interpolated density while moving its curve marker in place. Raw-point and outlier details remain visible alongside the probe. KDEs use the sibling-compatible `density.bandwidth`, `density.trim`, `density.samples`, and `density.extent` options; callers can disable probing with `probe.enabled`, disable the built-in chart with `tooltip.distribution`, or replace the entire tooltip with `tooltip.render`.

For one distribution with no category axis, callers can pass bare values and `mode: "standalone"`:

```js
createBoxPlot("#chart", {
  mode: "standalone",
  data: [18, 22, 25, 28, 31, 34],
  boxLabels: { visible: true, text: "Current week" }
});
```

Standalone mode works in both orientations and keeps only the labeled value axis: vertical charts hide the x axis and keep the y axis, while `orientation: "horizontal"` hides the y axis and keeps the x axis.

The active value axis accepts independent `min` and `max` bounds: `yAxis` for vertical plots and `xAxis` for horizontal plots. Configured bounds remain exact; omitted bounds retain automatic padding and nice rounding. A complete `valueScale.domain` overrides these axis bounds.

## Core API

- `createBoxPlot(target, options)`
- `computeBoxStats(values, options)`
- `computeDensity(values, options)`
- `normalizeData(options)`
- `BoxPlot`

Chart instances expose:

- `update(options)`
- `setData(data)`
- `resize()`
- `destroy()`
- `getState()`
- `on(eventName, handler)`
- `off(eventName, handler)`

## Non-goals

- No React, Vue, Svelte, Angular, JSX, or CSS framework dependency.
- No data fetching or dashboard layout system.
- No animation engine.
- No kitchen-sink statistical package.
- No mutation of caller-provided data rows.
