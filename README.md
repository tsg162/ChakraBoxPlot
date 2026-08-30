# Chakra Box Plot

A framework-free SVG box plot library for dashboard distributions. It handles grouped categories, quartiles, medians, IQR fences, whiskers, swarmed outliers, optional jittered raw points, responsive rendering, safe tooltips with density charts, legend toggles, keyboard exploration, and themeable chart surfaces.

```js
import { createBoxPlot, computeBoxStats, computeDensity } from "@chakra-box-plot/core";

const chart = createBoxPlot("#cycle-time", {
  data: [
    { step: "Pick", team: "A", hours: 3.2 },
    { step: "Pick", team: "A", hours: 4.1 },
    { step: "Pack", team: "B", hours: 7.6 }
  ],
  categoryKey: "step",
  seriesKey: "team",
  valueKey: "hours",
  yAxis: { label: "Hours", min: 0 },
  layout: { groupWidthRatio: 0.64 },
  boxLabels: { visible: true },
  dataLabels: { visible: true, fontSize: 9, minFontSize: 6 },
  rawPoints: { visible: true },
  outliers: { swarm: true, maxSwarmWidth: 64 }
});

const stats = computeBoxStats([3, 4, 5, 8, 40]);
console.log(stats.outliers);

const density = computeDensity([3, 4, 5, 8, 40]);
console.log(density.points);
```

The built-in hover tooltip includes a compact Gaussian KDE chart for the hovered group, with its IQR shaded and median marked. Moving along the value axis adds a live probe with the corresponding value, empirical percentile, below/above sample counts, and density marker. Vertical plots read pointer Y; horizontal plots read pointer X. Raw-point and outlier tooltips also retain the hovered observation details. Configure the estimate with `density.bandwidth`, `density.trim`, `density.samples`, and `density.extent`, disable probing with `probe: { enabled: false }`, or hide only the chart with `tooltip: { distribution: false }`. A custom `tooltip.render` callback continues to replace the complete built-in tooltip and receives both `density` and `probe` in its context.

Use `yAxis.min` and `yAxis.max` to set either bound of a vertical plot's value axis. In horizontal mode, use `xAxis.min` and `xAxis.max` instead. Automatic padding and nice rounding still apply to an unspecified bound, while a configured bound remains exact. A complete `valueScale.domain` continues to take precedence over axis bounds.

Set `dataLabels.visible` to annotate each box with value labels for whisker min, Q1, median, Q3, and whisker max. Vertical box plots place those values on the right side of each box; horizontal box plots place them underneath. By default labels adapt per box: the chart tries all five values, then min/median/max, then min/max, then median. `fontSize` sets the preferred label size, `minFontSize` allows automatic shrinking, and `fit: "all"` forces every requested metric.

Standalone single-distribution plots can use bare numeric data and suppress the category axis:

```js
createBoxPlot("#current-week", {
  mode: "standalone",
  data: [18, 22, 25, 28, 31, 34, 91],
  yAxis: { label: "Minutes" },
  boxLabels: { visible: true, text: "Current week" }
});
```

## Development

```sh
npm install
npm run dev
npm test
npm run build
npm run shot
```

The demo gallery covers category distributions, grouped series, standalone labeled boxes in both vertical and horizontal orientation, raw jittered points, dense swarmed outlier clusters, horizontal orientation, state surfaces, theme switching, keyboard exploration, and mobile responsive rendering.
