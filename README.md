# Chakra Box Plot

A framework-free SVG box plot library for dashboard distributions. It handles grouped categories, quartiles, medians, IQR fences, whiskers, outliers, optional jittered raw points, responsive rendering, safe tooltips, legend toggles, keyboard exploration, and themeable chart surfaces.

```js
import { createBoxPlot, computeBoxStats } from "@chakra-box-plot/core";

const chart = createBoxPlot("#cycle-time", {
  data: [
    { step: "Pick", team: "A", hours: 3.2 },
    { step: "Pick", team: "A", hours: 4.1 },
    { step: "Pack", team: "B", hours: 7.6 }
  ],
  categoryKey: "step",
  seriesKey: "team",
  valueKey: "hours",
  yAxis: { label: "Hours" },
  rawPoints: { visible: true }
});

const stats = computeBoxStats([3, 4, 5, 8, 40]);
console.log(stats.outliers);
```

## Development

```sh
npm install
npm run dev
npm test
npm run build
npm run shot
```

The demo gallery covers category distributions, grouped series, raw jittered points, outlier hover targets, horizontal orientation, state surfaces, theme switching, keyboard exploration, and mobile responsive rendering.
