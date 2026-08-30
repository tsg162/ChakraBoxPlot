export type BoxValue = number | string;
export type BoxPlotMode = "auto" | "category" | "standalone" | "single";
export type Orientation = "vertical" | "horizontal";
export type BoxLabelPosition = "auto" | "top" | "bottom" | "left" | "right" | "center";
export type BoxDataLabelMetric = "lowerWhisker" | "q1" | "median" | "q3" | "upperWhisker";
export type BoxDataLabelFit = "auto" | "all";
export type DensityBandwidth = "auto" | number;
export type BoxDataRow = Record<string, unknown> | BoxValue | BoxValue[];

export type Padding = {
  top: number | string;
  right: number | string;
  bottom: number | string;
  left: number | string;
};

export type BoxStats = {
  count: number;
  min: number | null;
  max: number | null;
  q1: number | null;
  median: number | null;
  q3: number | null;
  iqr: number | null;
  lowerFence: number | null;
  upperFence: number | null;
  lowerWhisker: number | null;
  upperWhisker: number | null;
  outliers: number[];
  inliers: number[];
  values: number[];
};

export type DensityPoint = {
  value: number;
  density: number;
};

export type DensityResult = {
  count: number;
  bandwidth: number | null;
  domain: [number, number];
  points: DensityPoint[];
  maxDensity: number;
};

export type NormalizedPoint = {
  value: number;
  index: number;
  label?: unknown;
  category: string;
  series: string;
  metadata?: unknown;
};

export type NormalizedGroup = {
  id: string;
  categoryId: string;
  categoryLabel: string;
  categoryIndex: number;
  seriesId: string;
  seriesLabel: string;
  seriesIndex: number;
  values: number[];
  points: NormalizedPoint[];
  rawRows: unknown[];
  stats: BoxStats;
  density: DensityResult;
};

export type NormalizedBoxData = {
  categories: Array<{ id: string; label: string; value: unknown; index: number }>;
  series: Array<{ id: string; label: string; value: unknown; index: number }>;
  groups: NormalizedGroup[];
};

export type AxisOptions = {
  visible?: boolean;
  label?: string;
  min?: BoxValue;
  max?: BoxValue;
  ticks?: number | number[];
  line?: boolean;
  tickLine?: boolean;
  gridLine?: boolean;
  tickFormat?: (value: unknown) => string;
};

export type ProbeInfo = {
  /** Data value under the pointer along the active value axis. */
  value: number;
  /** Interpolated kernel density estimate at `value`. */
  density: number;
  /** Empirical mid-rank percentile of `value` within the group, from 0 to 100. */
  percentile: number;
  countBelow: number;
  countAbove: number;
  /** The sample closest in value to the probe, including its source metadata. */
  nearestPoint: NormalizedPoint | null;
};

export type TooltipContext = {
  type: "box" | "outlier" | "raw";
  group: NormalizedGroup;
  point: NormalizedPoint | { value: number; index: number } | null;
  category: { id: string; label: string };
  series: { id: string; label: string; color: string };
  stats: BoxStats;
  density: DensityResult;
  value: number | null;
  formattedValue: string;
  /** Present while pointer or keyboard interaction probes the distribution. */
  probe?: ProbeInfo | null;
  chart: BoxPlot;
};

export type BoxLabelContext = {
  group: NormalizedGroup;
  category: { id: string; label: string };
  series: { id: string; label: string; color: string };
  stats: BoxStats;
  chart: BoxPlot;
};

export type BoxDataLabelContext = BoxLabelContext & {
  metric: { key: BoxDataLabelMetric; label: string; value: number };
  formattedValue: string;
  orientation: Orientation;
};

export type BoxPlotOptions = {
  mode?: BoxPlotMode;
  data?: BoxDataRow[] | Record<string, BoxDataRow>;
  categoryKey?: string;
  seriesKey?: string | null;
  valueKey?: string;
  labelKey?: string | null;
  height?: number;
  orientation?: Orientation;
  style?: {
    background?: string;
    foreground?: string;
    fontFamily?: string;
    fontSize?: number | string;
    borderRadius?: number | string;
    padding?: number | string | Partial<Padding>;
    plotPadding?: number | string | Partial<Padding>;
  };
  theme?: {
    colors?: Record<string, string>;
    seriesColors?: string[];
  };
  stats?: {
    iqrMultiplier?: number;
  };
  density?: {
    bandwidth?: DensityBandwidth;
    trim?: boolean;
    samples?: number;
    extent?: number;
  };
  boxes?: {
    widthRatio?: number;
    minWidth?: number;
    maxWidth?: number;
    fillOpacity?: number;
    strokeWidth?: number;
    medianStrokeWidth?: number;
    whiskerStrokeWidth?: number;
  };
  layout?: {
    groupWidthRatio?: number;
  };
  boxLabels?: {
    visible?: boolean;
    text?: string | ((context: BoxLabelContext) => string) | null;
    position?: BoxLabelPosition;
    offset?: number;
    fill?: string | null;
    fontSize?: number;
    fontWeight?: number | string;
  };
  dataLabels?: {
    visible?: boolean;
    fit?: BoxDataLabelFit;
    metrics?: BoxDataLabelMetric[];
    formatter?: ((context: BoxDataLabelContext) => string) | null;
    offset?: number;
    fill?: string | null;
    fontSize?: number;
    minFontSize?: number;
    adaptiveFontSize?: boolean;
    gap?: number;
    fontWeight?: number | string;
  };
  rawPoints?: {
    visible?: boolean;
    jitter?: number;
    radius?: number;
    opacity?: number;
    fill?: string | null;
    stroke?: string | null;
    strokeWidth?: number;
  };
  outliers?: {
    visible?: boolean;
    radius?: number;
    fill?: string;
    strokeWidth?: number;
    swarm?: boolean;
    swarmPadding?: number;
    swarmWidthRatio?: number;
    maxSwarmWidth?: number | null;
  };
  grid?: {
    x?: boolean;
    y?: boolean;
    strokeWidth?: number;
    strokeDasharray?: string;
    opacity?: number;
  };
  xAxis?: AxisOptions;
  yAxis?: AxisOptions;
  valueScale?: {
    domain?: [BoxValue, BoxValue] | null;
    nice?: boolean;
    zero?: boolean;
    padding?: number;
  };
  tooltip?: {
    enabled?: boolean;
    render?: (context: TooltipContext) => string | HTMLElement | SVGElement | DocumentFragment;
    followCursor?: boolean;
    /** Shows a KDE sparkline in the built-in tooltip. Ignored by custom renderers. */
    distribution?: boolean;
  };
  probe?: {
    /** Enables value-axis probing and live density-tooltip details. */
    enabled?: boolean;
  };
  legend?: {
    enabled?: boolean;
    position?: "top" | "bottom" | "left" | "right";
    interactive?: boolean;
    allowToggleSeries?: boolean;
  };
  accessibility?: {
    label?: string;
    description?: string;
  };
  states?: {
    loading?: { enabled?: boolean; message?: string };
    empty?: { message?: string };
    error?: { enabled?: boolean; message?: string };
  };
  onRender?: (state: ChartState) => void;
  onUpdate?: (state: ChartState) => void;
  onResize?: (state: ChartState) => void;
  onHover?: (context: TooltipContext, state: ChartState) => void;
  onLegendToggle?: (context: unknown) => void;
};

export type ChartState = {
  id: string;
  dimensions: unknown;
  data: NormalizedBoxData;
  series: NormalizedBoxData["series"];
  categories: NormalizedBoxData["categories"];
  groups: NormalizedGroup[];
  visibleGroups: NormalizedGroup[];
  hiddenSeries: string[];
  hover: TooltipContext | null;
};

export class BoxPlot {
  constructor(element: HTMLElement, options?: BoxPlotOptions);
  element: HTMLElement;
  update(options?: Partial<BoxPlotOptions>): this;
  setData(data: BoxPlotOptions["data"]): this;
  resize(): this;
  destroy(): void;
  on(eventName: string, handler: (payload: unknown, state: ChartState) => void): () => void;
  off(eventName: string, handler: (payload: unknown, state: ChartState) => void): this;
  getState(): ChartState;
}

export function createBoxPlot(target: string | HTMLElement, options?: BoxPlotOptions): BoxPlot;
export function computeBoxStats(values?: BoxValue[], options?: { iqrMultiplier?: number }): BoxStats;
export function computeDensity(
  values?: BoxValue[],
  options?: {
    bandwidth?: DensityBandwidth;
    trim?: boolean;
    samples?: number;
    extent?: number;
  }
): DensityResult;
export function normalizeData(options?: BoxPlotOptions): NormalizedBoxData;
