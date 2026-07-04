# Chakra Box Plot — Vanilla JS Project Spec

## Product vision

Chakra Box Plot is a small, framework-free JavaScript/SVG charting primitive for comparing distributions in product dashboards. The library focuses on the statistical shape of a group: quartiles, median, IQR, whiskers, and outliers, with optional raw point overlays when analysts need more detail.

## Design principles

The library should be:

**Statistically explicit.** Quartile and outlier calculations are exposed through `computeBoxStats` so callers can test and reuse the same logic.

**Dashboard-native.** Defaults favor compact chart panels, readable labels, responsive SVG, safe tooltips, and theme integration over decorative effects.

**Framework-independent.** The core package is plain JavaScript and SVG. It works from an ES module import or the generated IIFE bundle.

**Interactive but predictable.** Hover, keyboard exploration, legend toggles, raw points, and state surfaces are included without introducing a state-management framework.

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

Rows may provide a single numeric value or an array of numeric values at `valueKey`. Internally, `normalizeData` groups values by category and optional series.

## Core API

- `createBoxPlot(target, options)`
- `computeBoxStats(values, options)`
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
