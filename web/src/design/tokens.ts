/**
 * Design tokens for code (charts, animations). Colours point at CSS variables from
 * src/styles/tokens.css so both themes work without re-rendering.
 */

export const motion = {
  fast: 0.15,
  base: 0.2,
  slow: 0.3,
  ease: [0.2, 0, 0, 1] as const,
};

export const space = (n: number): number => n * 4;

export const okabeIto = {
  black: "var(--oi-black)",
  orange: "var(--oi-orange)",
  skyblue: "var(--oi-skyblue)",
  green: "var(--oi-green)",
  yellow: "var(--oi-yellow)",
  blue: "var(--oi-blue)",
  vermillion: "var(--oi-vermillion)",
  purple: "var(--oi-purple)",
} as const;

export type Marker = "circle" | "square" | "diamond" | "triangle" | "ring";

export interface SeriesStyle {
  color: string;
  marker: Marker;
  /** Light Okabe-Ito colours need an outline to reach 3:1 against light surfaces. */
  outline: boolean;
  dashed: boolean;
}

/**
 * Every model keeps the same colour and marker everywhere (ADR 0012). Okabe-Ito has eight
 * colours for ten models, so two pairs share a colour and differ by marker: the two
 * effects models (neutral ink) and SVR / MLP (reddish purple). Baselines are grey rings with
 * dashed lines.
 */
export const modelStyle: Record<string, SeriesStyle> = {
  ols_fe_trend: { color: okabeIto.black, marker: "square", outline: false, dashed: false },
  mixed_random_intercept: {
    color: okabeIto.black,
    marker: "diamond",
    outline: false,
    dashed: false,
  },
  ridge: { color: okabeIto.blue, marker: "circle", outline: false, dashed: false },
  lasso: { color: okabeIto.skyblue, marker: "circle", outline: true, dashed: false },
  elastic_net: { color: okabeIto.green, marker: "circle", outline: false, dashed: false },
  knn: { color: okabeIto.yellow, marker: "triangle", outline: true, dashed: false },
  svr: { color: okabeIto.purple, marker: "triangle", outline: false, dashed: false },
  random_forest: { color: okabeIto.orange, marker: "square", outline: true, dashed: false },
  xgboost: { color: okabeIto.vermillion, marker: "square", outline: false, dashed: false },
  mlp: { color: okabeIto.purple, marker: "diamond", outline: false, dashed: false },
};

const baselineStyle: SeriesStyle = {
  color: "var(--baseline)",
  marker: "ring",
  outline: false,
  dashed: true,
};

export function styleFor(name: string): SeriesStyle {
  return modelStyle[name] ?? baselineStyle;
}

export const chart = {
  font: 12,
  tick: 4,
  margin: { top: 12, right: 16, bottom: 36, left: 48 },
  pointRadius: 4,
  stroke: 1.5,
};

/**
 * Distinct colours for the 14 regions on the 3D maps (ADR 0018). They help the eye find a
 * region; they carry no value, and the region's name is always shown next to its colour
 * (labels on the map, the list beside it), so no reader depends on telling hues apart.
 * Neighbouring regions get hues from different families.
 */
export const regionColors: Record<string, string> = {
  karakalpakstan: "#7fb0ec",
  khorezm: "#f29aa3",
  navoi: "#efc85f",
  bukhara: "#6fc9ad",
  samarkand: "#f39a4f",
  kashkadarya: "#a493ee",
  surkhandarya: "#e9826a",
  jizzakh: "#62bfdc",
  syrdarya: "#b2d677",
  tashkent_region: "#5a84ef",
  tashkent_city: "#e0628c",
  namangan: "#f1b257",
  andijan: "#7ccb73",
  fergana: "#c588de",
};
