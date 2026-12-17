"""Figures for the Uzbek research report (docs/report/).

Every figure is drawn from files committed in this repository (data/processed/, results/v1/)
plus one FAOSTAT extract (world apricot producers) saved next to the report datasets.
Labels are in Uzbek (Latin script). Run from the repository root:

    uv run python docs/report/make_figures.py OUT_DIR [FAOSTAT_TOP10_CSV]
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch, Polygon, Rectangle  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
RES = ROOT / "results" / "v1"
PROC = ROOT / "data" / "processed"

ACCENT = "#257de0"
GREY = "#8c8c8c"
LIGHT = "#d9d9d9"
TEXT = "#191919"
TEXT2 = "#666666"
GRID = "#ebebeb"

plt.rcParams.update(
    {
        "font.family": "DejaVu Sans",
        "font.size": 9,
        "axes.edgecolor": "#bdbdbd",
        "axes.labelcolor": TEXT,
        "axes.titlesize": 10,
        "axes.titleweight": "bold",
        "axes.titlelocation": "left",
        "xtick.color": TEXT2,
        "ytick.color": TEXT2,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.grid": True,
        "axes.axisbelow": True,
        "grid.color": GRID,
        "grid.linewidth": 0.8,
        "savefig.dpi": 200,
        "savefig.bbox": "tight",
        "savefig.facecolor": "white",
    }
)

REGION_UZ = {
    "andijan": "Andijon",
    "bukhara": "Buxoro",
    "fergana": "Fargʻona",
    "jizzakh": "Jizzax",
    "karakalpakstan": "Qoraqalpogʻiston R.",
    "kashkadarya": "Qashqadaryo",
    "khorezm": "Xorazm",
    "namangan": "Namangan",
    "navoi": "Navoiy",
    "samarkand": "Samarqand",
    "surkhandarya": "Surxondaryo",
    "syrdarya": "Sirdaryo",
    "tashkent_city": "Toshkent sh.",
    "tashkent_region": "Toshkent v.",
}

MODEL_UZ = {
    "region_mean": "Hudud oʻrtachasi",
    "region_mean_trend": "Hudud oʻrtachasi + trend",
    "persistence": "Oʻtgan yil qiymati",
    "grand_mean": "Umumiy oʻrtacha",
    "grand_mean_trend": "Umumiy oʻrtacha + trend",
    "ols_fe_trend": "EKK, hudud effektlari + trendlar",
    "ridge": "Ridge regressiyasi",
    "lasso": "Lasso",
    "elastic_net": "Elastic net",
    "mixed_random_intercept": "Aralash model",
    "knn": "K eng yaqin qoʻshni",
    "svr": "Tayanch vektorlar regressiyasi (SVR)",
    "random_forest": "Tasodifiy oʻrmon",
    "xgboost": "XGBoost",
    "mlp": "Neyron tarmoq (MLP)",
}

FEATURE_UZ = {
    "bloom_frost_days": "Gullashdagi sovuq kunlar (< −2,8 °C)",
    "bloom_min_tmin": "Gullashdagi eng sovuq tun",
    "bloom_mean_t_anomaly": "Gullash davri harorat anomaliyasi",
    "gdd0_to_bloom_end": "Gullash oxirigacha daraja-kunlar",
    "winter_mean_t_anomaly": "Qishki harorat anomaliyasi",
    "winter_chill_portions": "Qishki sovuq yigʻindisi (CP)",
    "fruitdev_heat_days": "Meva oʻsishidagi issiq kunlar (> 35 °C)",
    "fruitdev_mean_t_anomaly": "Meva oʻsishi davri harorat anomaliyasi",
    "preharvest_heat_days": "Hosil oldidan issiq kunlar",
    "prev_summer_t_anomaly": "Oʻtgan yoz harorat anomaliyasi",
    "prev_summer_heat_days": "Oʻtgan yozdagi issiq kunlar",
    "mar_may_precip_anomaly_chirps": "Bahorgi yogʻin anomaliyasi (CHIRPS)",
    "winter_precip_anomaly_chirps": "Qishki yogʻin anomaliyasi (CHIRPS)",
    "era5m_mar_may_precip_anomaly": "Bahorgi yogʻin anomaliyasi (ERA5)",
    "era5m_winter_precip_anomaly": "Qishki yogʻin anomaliyasi (ERA5)",
    "era5m_bloom_rh": "Gullashdagi nisbiy namlik (ERA5)",
}


def uz_num(x: float, nd: int = 2) -> str:
    """Uzbek number format: space between thousands, decimal comma, true minus sign."""
    s = f"{x:,.{nd}f}".replace(",", "\u00a0").replace(".", ",")
    return s.replace("-", "−")


def _tick(v: float, _pos=None) -> str:
    s = f"{v:.6g}"
    if "e" in s:
        s = f"{v:.3f}"
    return s.replace(".", ",").replace("-", "−")


def save(fig, out: Path, name: str) -> None:
    from matplotlib.ticker import FuncFormatter, ScalarFormatter

    for ax in fig.axes:
        for axis in (ax.xaxis, ax.yaxis):
            if isinstance(axis.get_major_formatter(), ScalarFormatter):
                axis.set_major_formatter(FuncFormatter(_tick))
    fig.savefig(out / f"{name}.png")
    plt.close(fig)
    print("wrote", name)


def load_json(name: str) -> dict:
    return json.loads((RES / f"{name}.json").read_text())


def panel() -> pd.DataFrame:
    return pd.read_csv(PROC / "panel.csv")


# --------------------------------------------------------------------------------------------
def fig_world(out: Path, top_csv: Path) -> None:
    t = pd.read_csv(top_csv)
    t = t[t.Year == 2024].sort_values("Value", ascending=True)
    names = {
        "Türkiye": "Turkiya",
        "Uzbekistan": "Oʻzbekiston",
        "Tajikistan": "Tojikiston",
        "Iran (Islamic Republic of)": "Eron",
        "Italy": "Italiya",
        "Algeria": "Jazoir",
        "Pakistan": "Pokiston",
        "Afghanistan": "Afgʻoniston",
        "France": "Fransiya",
        "Spain": "Ispaniya",
        "Greece": "Gretsiya",
        "Morocco": "Marokash",
        "Egypt": "Misr",
        "China": "Xitoy",
        "Armenia": "Armaniston",
        "Syrian Arab Republic": "Suriya",
        "Ukraine": "Ukraina",
        "Japan": "Yaponiya",
        "South Africa": "Janubiy Afrika",
        "Lebanon": "Livan",
    }
    fig, ax = plt.subplots(figsize=(7.2, 3.6))
    y = np.arange(len(t))
    cols = [ACCENT if a == "Uzbekistan" else GREY for a in t.Area]
    ax.barh(y, t.Value / 1000, color=cols, height=0.62)
    for yi, (v, s) in enumerate(zip(t.Value, t.world_share_pct, strict=True)):
        ax.text(v / 1000 + 12, yi, f"{uz_num(v / 1000, 1)} ming t  ({uz_num(s, 1)} %)", va="center", fontsize=8, color=TEXT)
    ax.set_yticks(y, [names.get(a, a) for a in t.Area])
    ax.set_xlabel("Oʻrik yetishtirish, 2024 yil, ming tonna (qavs ichida jahon jamiga ulushi)")
    ax.grid(axis="y", visible=False)
    ax.set_xlim(0, t.Value.max() / 1000 * 1.32)
    save(fig, out, "rasm01_jahon_yetishtiruvchilar")


def _rings(geom: dict) -> list[np.ndarray]:
    if geom["type"] == "Polygon":
        return [np.asarray(geom["coordinates"][0])]
    return [np.asarray(p[0]) for p in geom["coordinates"]]


def _centroid(ring: np.ndarray) -> tuple[float, float]:
    x, y = ring[:, 0], ring[:, 1]
    a = x[:-1] * y[1:] - x[1:] * y[:-1]
    area = a.sum() / 2
    cx = ((x[:-1] + x[1:]) * a).sum() / (6 * area)
    cy = ((y[:-1] + y[1:]) * a).sum() / (6 * area)
    return float(cx), float(cy)


def fig_map(out: Path) -> None:
    g = json.loads((RES / "web" / "regions.geo.json").read_text())
    p = panel()
    tot = p.groupby("region_key").production_kt.sum()
    share = 100 * tot / tot.sum()
    bins = [0, 2, 5, 10, 20, 100]
    shades = ["#eaf2fc", "#bcd6f6", "#83b3ec", "#4a8fe2", "#1f63b5"]
    fig, ax = plt.subplots(figsize=(7.4, 4.6))
    for f in g["features"]:
        k = f["properties"]["key"]
        s = share[k]
        c = shades[np.searchsorted(bins, s, side="right") - 1]
        rings = _rings(f["geometry"])
        for r in rings:
            ax.add_patch(Polygon(r, closed=True, facecolor=c, edgecolor="white", linewidth=0.8))
        big = max(rings, key=len)
        cx, cy = _centroid(big)
        offsets = {
            "tashkent_city": (67.8, 42.8),
            "tashkent_region": (70.7, 42.95),
            "andijan": (73.4, 39.7),
            "namangan": (72.3, 42.3),
            "fergana": (71.0, 39.35),
            "syrdarya": (69.2, 39.55),
            "jizzakh": (67.3, 41.25),
        }
        lx, ly = offsets.get(k, (cx, cy))
        dark = s >= 10
        pct = "< 0,1 %" if s < 0.1 else f"{uz_num(s, 1)} %"
        txt = f"{REGION_UZ[k]}\n{pct}"
        ax.text(lx, ly, txt, ha="center", va="center", fontsize=7.2, color="white" if dark and k not in offsets else TEXT)
        if k in offsets:
            ax.annotate("", xy=(cx, cy), xytext=(lx, ly), arrowprops={"arrowstyle": "-", "color": TEXT2, "lw": 0.6, "shrinkA": 9, "shrinkB": 0})
    ax.set_aspect(1 / np.cos(np.deg2rad(41.5)))
    ax.autoscale_view()
    ax.set_axis_off()
    handles = [Rectangle((0, 0), 1, 1, facecolor=c, edgecolor="#bdbdbd", lw=0.4) for c in shades]
    labels = ["< 2 %", "2–5 %", "5–10 %", "10–20 %", "≥ 20 %"]
    ax.legend(handles, labels, title="2017–2024 yillardagi\noʻrik hosilidagi ulush", loc="lower left", frameon=False, fontsize=7.5, title_fontsize=7.5)
    save(fig, out, "rasm02_hududlar_xaritasi")


def fig_calendar(out: Path) -> None:
    # months on a continuous axis: 0 = 1 June of year t-1 ... 15 = 1 September of year t
    rows = [
        ("Oʻtgan yoz (gul kurtaklari shakllanadi)", 0, 3, "iyun–avgust, t−1"),
        ("Qishki sovuq yigʻindisi (Dinamik model)", 5, 9, "1-noyabr – 28-fevral"),
        ("Qish (harorat, yogʻin)", 6, 9, "dekabr–fevral"),
        ("Daraja-kunlar (0 °C asos)", 7, 11, "1-yanvar – aprel oxiri"),
        ("Gullash (sovuq kunlar, harorat)", 9, 11, "mart–aprel"),
        ("Gullash, sezgirlik oynasi", 8.47, 11, "15-fevral – 30-aprel"),
        ("Bahorgi yogʻin", 9, 12, "mart–may"),
        ("Meva oʻsishi (issiq kunlar)", 11, 13, "may–iyun"),
        ("Hosil oldidan", 12, 14, "iyun–iyul"),
    ]
    fig, ax = plt.subplots(figsize=(7.6, 3.5))
    for i, (name, a, b, lab) in enumerate(rows[::-1]):
        c = ACCENT if name.startswith("Gullash (") else ("#b0b0b0" if "sezgirlik" not in name else "#cfe0f7")
        ax.add_patch(FancyBboxPatch((a, i - 0.32), b - a, 0.64, boxstyle="round,pad=0,rounding_size=0.12", facecolor=c, edgecolor="none"))
        ax.text(b + 0.12, i, lab, va="center", fontsize=7.5, color=TEXT2)
    ax.set_yticks(range(len(rows)), [r[0] for r in rows[::-1]], fontsize=8)
    months = ["iyn", "iyl", "avg", "sen", "okt", "noy", "dek", "yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg"]
    ax.set_xticks(np.arange(15) + 0.5, months, fontsize=7.5)
    ax.set_xticks(np.arange(16), minor=True)
    ax.tick_params(axis="x", which="major", length=0)
    ax.grid(axis="y", visible=False)
    ax.grid(axis="x", which="minor", color=GRID)
    ax.grid(axis="x", which="major", visible=False)
    ax.axvline(7, color=TEXT2, lw=0.8, ls="--")
    ax.text(3.5, len(rows) - 0.35, "t−1 yil", ha="center", fontsize=8, color=TEXT2)
    ax.text(11, len(rows) - 0.35, "t yil (hosil yili)", ha="center", fontsize=8, color=TEXT2)
    ax.set_xlim(0, 17.4)
    ax.set_ylim(-0.7, len(rows) - 0.1)
    save(fig, out, "rasm03_fenologik_kalendar")


def fig_faostat(out: Path) -> None:
    d = json.loads((RES / "web" / "panel.json").read_text())["national_production"]
    n = pd.DataFrame(d["data"], columns=d["columns"])
    fig, axes = plt.subplots(1, 3, figsize=(7.6, 2.7))
    spec = [
        ("production_t", 1e-3, "Yetishtirish, ming t"),
        ("area_ha", 1e-3, "Hosil yigʻilgan maydon, ming ga"),
        ("yield_kg_ha", 1e-3, "Hosildorlik, t/ga"),
    ]
    for ax, (col, k, title) in zip(axes, spec, strict=True):
        ax.axvspan(2016.5, 2024.5, color="#f3f3f3", lw=0)
        ax.plot(n.year, n[col] * k, color=GREY, lw=1.2, zorder=2)
        off = ~n.official
        ax.scatter(n.year[off], n[col][off] * k, s=12, facecolor="white", edgecolor=GREY, lw=0.9, zorder=3)
        ax.scatter(n.year[n.official], n[col][n.official] * k, s=12, color=ACCENT, zorder=4)
        ax.set_title(title, fontsize=8.5)
        ax.set_xticks([1995, 2005, 2015, 2024])
        ax.set_ylim(bottom=0)
    axes[0].text(2016.9, axes[0].get_ylim()[1] * 0.04, "hududiy\npanel", fontsize=7, color=TEXT2)
    fig.legend(
        handles=[
            plt.Line2D([], [], marker="o", ls="", color=ACCENT, ms=4),
            plt.Line2D([], [], marker="o", ls="", mfc="white", mec=GREY, ms=4),
        ],
        labels=["rasmiy qiymat (A belgisi)", "tashqi manba, baholangan yoki toʻldirilgan qiymat"],
        loc="lower center", ncol=2, frameon=False, fontsize=7.5, bbox_to_anchor=(0.5, -0.06),
    )
    fig.tight_layout(rect=(0, 0.06, 1, 1))
    save(fig, out, "rasm05_faostat_respublika")


def fig_regional(out: Path) -> None:
    p = panel()
    order = p.groupby("region_key").production_kt.sum().sort_values(ascending=False)
    share = 100 * order / order.sum()
    fig, axes = plt.subplots(4, 4, figsize=(7.6, 6.6), sharex=True)
    for ax, k in zip(axes.flat, order.index, strict=False):
        s = p[p.region_key == k].sort_values("year")
        ax.plot(s.year, s.production_kt, color=GREY, lw=1.3)
        ax.scatter(s.year, s.production_kt, color=GREY, s=8, zorder=3)
        big = s[s.production_kt.pct_change().abs() > 0.4]
        if k in ("bukhara", "navoi", "tashkent_city"):
            ax.scatter(big.year, big.production_kt, color=ACCENT, s=18, zorder=4)
        pct = "< 0,1 %" if share[k] < 0.1 else f"{uz_num(share[k], 1)} %"
        ax.set_title(f"{REGION_UZ[k]}  ({pct})", fontsize=8)
        ax.set_ylim(0, s.production_kt.max() * 1.18)
        ax.tick_params(labelsize=7)
        ax.set_xticks([2017, 2020, 2024])
    for ax in list(axes.flat)[len(order):]:
        ax.set_visible(False)
    fig.text(0.0, 0.5, "Oʻrik yetishtirish, ming tonna (har panelda oʻz shkalasi)", rotation=90, va="center", fontsize=8.5)
    fig.tight_layout(rect=(0.02, 0, 1, 1))
    save(fig, out, "rasm04_hududiy_qatorlar")


def _trends() -> pd.DataFrame:
    d = json.loads((RES / "web" / "panel.json").read_text())["trends"]
    return pd.DataFrame(d["data"], columns=d["columns"])


def fig_climate_trends(out: Path) -> None:
    h = pd.read_parquet(PROC / "climate_history.parquet")
    n = h[h.unit == "uzbekistan"].sort_values("year")
    tr = _trends()
    tr = tr[tr.unit == "uzbekistan"].set_index("variable")
    spec = [
        ("bloom_mean_t", "Gullash davri harorati (mart–aprel)", "°C"),
        ("bloom_frost_days", "Gullashdagi sovuq kunlar (< −2,8 °C)", "kun"),
        ("gdd0_to_bloom_end", "Daraja-kunlar (1-yanvar – 30-aprel)", "°C·kun"),
        ("winter_chill_portions", "Qishki sovuq yigʻindisi (noyabr–fevral)", "CP"),
        ("fruitdev_heat_days", "Issiq kunlar, may–iyun (> 35 °C)", "kun"),
        ("winter_precip_chirps_mm", "Qishki yogʻin, dekabr–fevral (CHIRPS)", "mm"),
    ]
    fig, axes = plt.subplots(3, 2, figsize=(7.6, 7.0), sharex=True)
    for ax, (col, title, unit) in zip(axes.flat, spec, strict=True):
        t = tr.loc[col]
        sig = (t.low > 0) or (t.high < 0)
        ax.plot(n.year, n[col], color=GREY, lw=1.1, marker="o", ms=2.5)
        ax.plot([t.first_year, t.last_year], [t.fit_first, t.fit_last], color=ACCENT if sig else TEXT2, lw=2, ls="-" if sig else "--")
        nd = 2 if abs(t.slope_per_decade) < 10 else 0
        lab = f"{uz_num(t.slope_per_decade, nd)} {unit}/10 yil\n95 % oraliq: [{uz_num(t.low, nd)}; {uz_num(t.high, nd)}]"
        ax.text(0.02, 0.97, lab, transform=ax.transAxes, va="top", fontsize=7.5, color=ACCENT if sig else TEXT2,
                bbox={"facecolor": "white", "edgecolor": "none", "alpha": 0.85, "pad": 1.5})
        ax.set_title(title, fontsize=8.3)
        ax.set_ylabel(unit, fontsize=8)
        ax.tick_params(labelsize=7.5)
    save(fig, out, "rasm09_iqlim_tendensiyalari")


def fig_regional_trends(out: Path) -> None:
    tr = _trends()
    p = panel()
    order = p.groupby("region_key").production_kt.sum().sort_values(ascending=True).index.tolist()
    spec = [
        ("bloom_mean_t", "Gullash davri harorati\n°C / 10 yil"),
        ("bloom_frost_days", "Gullashdagi sovuq kunlar\nkun / 10 yil"),
        ("fruitdev_heat_days", "May–iyundagi issiq kunlar\nkun / 10 yil"),
    ]
    fig, axes = plt.subplots(1, 3, figsize=(7.6, 4.2), sharey=True)
    for ax, (col, title) in zip(axes, spec, strict=True):
        t = tr[tr.variable == col].set_index("unit")
        units = order + ["uzbekistan"]
        for i, u in enumerate(units):
            r = t.loc[u]
            sig = (r.low > 0) or (r.high < 0)
            c = ACCENT if u == "uzbekistan" else (TEXT if sig else GREY)
            ax.plot([r.low, r.high], [i, i], color=c, lw=1.2)
            ax.scatter([r.slope_per_decade], [i], color=c, s=16, zorder=3, facecolor=c if sig else "white")
        ax.axvline(0, color=TEXT2, lw=0.8)
        ax.set_title(title, fontsize=8)
        ax.grid(axis="y", visible=False)
        ax.tick_params(labelsize=7.5)
    axes[0].set_yticks(range(len(order) + 1), [REGION_UZ[k] for k in order] + ["Oʻzbekiston (bogʻ vaznli)"], fontsize=7.5)
    fig.text(0.5, -0.02, "Nuqta: Theil–Sen qiyaligi; chiziq: 95 % oraliq; toʻldirilgan nuqta: oraliq noldan farqli (1992–2024)", ha="center", fontsize=7.5, color=TEXT2)
    fig.tight_layout()
    save(fig, out, "rasm10_hududiy_tendensiyalar")


def fig_sources(out: Path) -> None:
    a = pd.read_parquet(PROC / "panel.parquet")[["region_key", "year", "bloom_min_tmin", "bloom_frost_days"]]
    b = pd.read_parquet(PROC / "panel_power.parquet")[["region_key", "year", "bloom_min_tmin", "bloom_frost_days"]]
    m = a.merge(b, on=["region_key", "year"], suffixes=("_e", "_p"))
    d = m.bloom_min_tmin_e - m.bloom_min_tmin_p
    diff = d.abs().median()
    warmer = 100 * (d > 0).mean()
    ratio = m.bloom_frost_days_p.sum() / m.bloom_frost_days_e.sum()
    fig, axes = plt.subplots(1, 2, figsize=(7.6, 3.5))
    ax = axes[0]
    ax.scatter(m.bloom_min_tmin_e, m.bloom_min_tmin_p, s=12, color=GREY, alpha=0.8, edgecolor="white", lw=0.3)
    lo = min(m.bloom_min_tmin_e.min(), m.bloom_min_tmin_p.min()) - 0.5
    hi = max(m.bloom_min_tmin_e.max(), m.bloom_min_tmin_p.max()) + 0.5
    ax.plot([lo, hi], [lo, hi], color=TEXT2, lw=0.8, ls="--")
    ax.text(hi - 0.3, hi - 0.9, "1:1", fontsize=7.5, color=TEXT2, ha="right")
    ax.set_xlabel("ERA5-Land, °C")
    ax.set_ylabel("NASA POWER, °C")
    ax.set_title("Gullashdagi eng sovuq tun (Tmin)", fontsize=8.5)
    ax.text(0.03, 0.97, f"mutlaq farq medianasi: {uz_num(diff, 2)} °C;\nERA5-Land {uz_num(warmer, 0)} % hollarda iliqroq", transform=ax.transAxes, va="top", fontsize=7.5, color=ACCENT)
    ax = axes[1]
    ax.scatter(m.bloom_frost_days_e, m.bloom_frost_days_p, s=12, color=GREY, alpha=0.8, edgecolor="white", lw=0.3)
    hi2 = max(m.bloom_frost_days_e.max(), m.bloom_frost_days_p.max()) + 1
    ax.plot([0, hi2], [0, hi2], color=TEXT2, lw=0.8, ls="--")
    ax.set_xlabel("ERA5-Land, kun")
    ax.set_ylabel("NASA POWER, kun")
    ax.set_title("Gullashdagi sovuq kunlar (< −2,8 °C)", fontsize=8.5)
    ax.text(0.97, 0.04, f"POWER sovuq kunlari jami\nERA5-Landnikidan {uz_num(ratio, 2)} marta koʻp", transform=ax.transAxes, va="bottom", ha="right", fontsize=7.5, color=ACCENT)
    fig.tight_layout()
    save(fig, out, "rasm06_manbalar_taqqoslash")
    print(f"  median diff {diff:.3f}, ratio {ratio:.3f}, n={len(m)}")


def fig_bukhara(out: Path) -> None:
    p = panel()
    pw = pd.read_parquet(PROC / "panel_power.parquet")
    b = p[p.region_key == "bukhara"].sort_values("year")
    bp = pw[pw.region_key == "bukhara"].sort_values("year")
    fig, axes = plt.subplots(2, 1, figsize=(7.2, 4.4), sharex=True, gridspec_kw={"height_ratios": [1.2, 1]})
    ax = axes[0]
    ax.bar(b.year, b.production_kt, color=[ACCENT if y == 2021 else GREY for y in b.year], width=0.62)
    for y, v in zip(b.year, b.production_kt, strict=True):
        ax.text(y, v + 3, uz_num(v, 1), ha="center", fontsize=7.5, color=TEXT)
    ax.set_ylabel("ming t")
    ax.set_title("Buxoro viloyati: oʻrik yetishtirish", fontsize=8.5)
    ax.set_ylim(0, b.production_kt.max() * 1.2)
    ax.grid(axis="x", visible=False)
    ax = axes[1]
    w = 0.36
    ax.bar(b.year - w / 2, b.bloom_frost_days, width=w, color=TEXT2, label="ERA5-Land")
    ax.bar(bp.year + w / 2, bp.bloom_frost_days, width=w, color=LIGHT, label="NASA POWER")
    ax.set_ylabel("kun")
    ax.set_title("Gullashdagi sovuq kunlar (mart–aprel, Tmin < −2,8 °C), bogʻ vaznli", fontsize=8.5)
    ax.legend(frameon=False, fontsize=7.5, loc="upper right")
    ax.grid(axis="x", visible=False)
    ax.set_xticks(b.year)
    fig.tight_layout()
    save(fig, out, "rasm11_buxoro_2021")


def _box(ax, x, y, w, h, text, fc="#f2f2f2", ec="#bdbdbd", tc=TEXT, fs=7.6, bold=False):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0.02,rounding_size=0.08", facecolor=fc, edgecolor=ec, lw=0.8))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=fs, color=tc, fontweight="bold" if bold else "normal", linespacing=1.25)


def _arrow(ax, a, b):
    ax.add_patch(FancyArrowPatch(a, b, arrowstyle="-|>", mutation_scale=9, color=TEXT2, lw=0.9))


def fig_workflow(out: Path) -> None:
    fig, ax = plt.subplots(figsize=(7.8, 3.9))
    ax.set_xlim(0, 10.4)
    ax.set_ylim(1.3, 6.3)
    ax.set_axis_off()
    col = [0.05, 2.65, 5.25, 7.85]
    w, h = 2.4, 1.2
    ys = [4.55, 3.0, 1.45]
    fs = 7.0
    _box(ax, col[0], ys[0], w, h, "SIAT: 14 hudud × 8 yil\noʻrik hosili, 2017–2024\n(+ FAOSTAT 1992–2024)", fs=fs)
    _box(ax, col[0], ys[1], w, h, "ERA5-Land soatlik (0,1°)\nERA5 oylik (0,25°)\nCHIRPS, NASA POWER", fs=fs)
    _box(ax, col[0], ys[2], w, h, "Tuman meva maydoni\n(SIAT, 194 tuman),\nESA WorldCover 2021", fs=fs)
    _box(ax, col[1], ys[0], w, h, "Agronomik chegaralar\nva oynalar (21 ta,\nvaqtinchalik)", fs=fs)
    _box(ax, col[1], ys[1], w, h, "Bogʻ vaznli hududiy\niqlim belgilari:\n22 ta (6 tasi asosiy)", fs=fs)
    _box(ax, col[1], ys[2], w, h, "Panel: 112 hudud-yil,\nlog(yetishtirish)\n+ belgilar", fs=fs)
    _box(ax, col[2], ys[0], w, h, "Tahlil rejasi v1.0\noldindan muzlatilgan\n(2026-yil 16-dekabr)", fc="#eaf2fc", ec=ACCENT, fs=fs)
    _box(ax, col[2], ys[1], w, h, "Ichma-ich CV:\nLOYO (asosiy), LORO,\nketma-ket; 3 bazaviy\n+ 10 ta model", fs=fs)
    _box(ax, col[2], ys[2], w, h, "132 korrelyatsiya (BH-FDR),\nikki tomonlama FE, SHAP,\n23 sezgirlik holati", fs=fs)
    _box(ax, col[3], ys[0], w, h, "Veb-ilova (oʻzbek/ingliz),\nAPI, hisobotlar", fs=fs)
    _box(ax, col[3], ys[1], w, h, "Yaxshilanish, bootstrap\n95 % oraliq, max-statistik\npermutatsiya testi", fs=fs)
    _box(ax, col[3], ys[2], w, h, "Qaror qoidasi (3 shart)\nNatija: ushbu hajmdagi\nmaʼlumotlarda iqlim\ntaʼsiri aniqlanmadi", fc="#eaf2fc", ec=ACCENT, fs=fs)
    mid = [y + h / 2 for y in ys]
    _arrow(ax, (col[0] + w, mid[0]), (col[1], mid[1] + 0.25))
    _arrow(ax, (col[0] + w, mid[1]), (col[1], mid[1]))
    _arrow(ax, (col[0] + w, mid[2]), (col[1], mid[1] - 0.25))
    _arrow(ax, (col[1] + w / 2, ys[0]), (col[1] + w / 2, ys[1] + h))
    _arrow(ax, (col[1] + w / 2, ys[1]), (col[1] + w / 2, ys[2] + h))
    _arrow(ax, (col[1] + w, mid[2] + 0.2), (col[2], mid[1] - 0.2))
    _arrow(ax, (col[1] + w, mid[2]), (col[2], mid[2]))
    _arrow(ax, (col[2] + w / 2, ys[0]), (col[2] + w / 2, ys[1] + h))
    _arrow(ax, (col[2] + w, mid[1]), (col[3], mid[1]))
    _arrow(ax, (col[3] + w / 2, ys[1]), (col[3] + w / 2, ys[2] + h))
    _arrow(ax, (col[3] + w / 2, ys[1] + h), (col[3] + w / 2, ys[0]))
    labels = ["1. Maʼlumotlar", "2. Belgilar va panel", "3. Tahlil", "4. Baholash va natija"]
    for c, lab in zip(col, labels, strict=True):
        ax.text(c, 5.95, lab, fontsize=8, fontweight="bold", color=TEXT, va="bottom")
    save(fig, out, "rasm07_tadqiqot_sxemasi")


def fig_cv(out: Path) -> None:
    years = list(range(2017, 2025))
    regions = [REGION_UZ[k] for k in sorted(REGION_UZ, key=lambda k: REGION_UZ[k])]
    fig, axes = plt.subplots(1, 3, figsize=(7.6, 3.6), sharey=True)
    titles = [
        "LOYO: 2021-yil chetda\n(8 ta tashqi qatlam)",
        "LORO: Buxoro chetda\n(14 ta tashqi qatlam)",
        "Ketma-ket: 2017–2020 → 2021\n(sinov yillari 2020–2024)",
    ]
    for s, ax in enumerate(axes):
        for i, r in enumerate(regions):
            for j, y in enumerate(years):
                if s == 0:
                    c = ACCENT if y == 2021 else "#c8c8c8"
                elif s == 1:
                    c = ACCENT if r == "Buxoro" else "#c8c8c8"
                else:
                    c = "#c8c8c8" if y <= 2020 else (ACCENT if y == 2021 else "white")
                ax.add_patch(Rectangle((j, i), 0.92, 0.86, facecolor=c, edgecolor="#e0e0e0" if c == "white" else c, lw=0.5))
        ax.set_xlim(-0.1, 8)
        ax.set_ylim(-0.1, len(regions))
        ax.invert_yaxis()
        ax.set_xticks(np.arange(8) + 0.46, [str(y)[2:] for y in years], fontsize=7)
        ax.set_title(titles[s], fontsize=8)
        ax.grid(False)
        for sp in ax.spines.values():
            sp.set_visible(False)
        ax.tick_params(length=0)
    axes[0].set_yticks(np.arange(len(regions)) + 0.43, regions, fontsize=7)
    fig.legend(
        handles=[Rectangle((0, 0), 1, 1, color="#c8c8c8"), Rectangle((0, 0), 1, 1, color=ACCENT), Rectangle((0, 0), 1, 1, facecolor="white", edgecolor="#bdbdbd")],
        labels=["oʻqitish", "sinov", "bu qatlamda ishlatilmaydi"], loc="lower center", ncol=3, frameon=False, fontsize=7.5, bbox_to_anchor=(0.55, -0.04),
    )
    fig.tight_layout(rect=(0, 0.05, 1, 1))
    save(fig, out, "rasm08_validatsiya_sxemalari")


def _skill_rows(ev: dict) -> pd.DataFrame:
    rows = []
    for m in ev["models"]:
        if m["kind"] == "baseline":
            continue
        ci = m.get("skill_ci") or [np.nan, np.nan]
        rows.append({"name": m["name"], "skill": m["skill"], "lo": ci[0], "hi": ci[1]})
    return pd.DataFrame(rows)


def fig_skill(out: Path) -> None:
    ev = load_json("evaluation_loyo")
    r = _skill_rows(ev).iloc[::-1].reset_index(drop=True)
    sel = ev["selection"]["selected"]
    best = ev["selection"]["best"]
    xmin = -1.0
    fig, ax = plt.subplots(figsize=(7.6, 3.9))
    for i, row in r.iterrows():
        c = ACCENT if row["name"] == sel else (TEXT if row["name"] == best else GREY)
        lo = max(row.lo, xmin)
        ax.plot([lo, row.hi], [i, i], color=c, lw=1.6)
        if row.lo < xmin:
            ax.annotate("", xy=(xmin, i), xytext=(xmin + 0.06, i), arrowprops={"arrowstyle": "-|>", "color": c, "lw": 1.2})
        ax.scatter([max(row.skill, xmin)], [i], color=c, s=26, zorder=3)
        ax.text(0.33, i, f"{uz_num(row.skill, 3)}  [{uz_num(row.lo, 3)}; {uz_num(row.hi, 3)}]", va="center", fontsize=7.5, color=c)
    ax.axvline(0, color=TEXT, lw=1)
    ax.text(-0.01, len(r) - 0.35, "bazaviy model = 0\n(hudud oʻrtachasi + trend)", fontsize=7, color=TEXT2, va="bottom", ha="right")
    ax.set_yticks(range(len(r)), [MODEL_UZ[n] + ("  ← tanlangan (1-SE)" if n == sel else ("  ← eng yaxshi" if n == best else "")) for n in r["name"]], fontsize=7.8)
    ax.set_xlim(xmin - 0.03, 0.95)
    ax.set_ylim(-0.6, len(r) + 0.4)
    ax.set_xticks([-1.0, -0.75, -0.5, -0.25, 0, 0.25])
    ax.set_xticklabels([uz_num(v, 2) for v in [-1.0, -0.75, -0.5, -0.25, 0, 0.25]])
    ax.set_xlabel("Yaxshilanish = 1 − MSE(model) / MSE(eng yaxshi bazaviy model)")
    ax.grid(axis="y", visible=False)
    ax.text(0.33, len(r) - 0.3, "qiymat  [95 % oraliq]", fontsize=7.5, color=TEXT2, va="bottom")
    ax.spines["left"].set_visible(False)
    ax.tick_params(axis="y", length=0)
    save(fig, out, "rasm13_loyo_yaxshilanish")


def fig_permutation(out: Path) -> None:
    specs = [
        ("permutation_loyo_all", "LOYO, yil ichida aralashtirish\n(P = 199)"),
        ("permutation_loro_all", "LORO, yil ichida aralashtirish\n(P = 99)"),
        ("permutation_loro_hist", "LORO, hudud tarixlari almashtirilgan\n(P = 99)"),
    ]
    fig, axes = plt.subplots(1, 3, figsize=(7.6, 2.9))
    for ax, (name, title) in zip(axes, specs, strict=True):
        d = load_json(name)
        null = np.asarray(d["null_statistic"])
        obs = d["observed_statistic"]
        ax.hist(null, bins=24, color="#c4c4c4", edgecolor="white", lw=0.4)
        ax.axvline(obs, color=ACCENT, lw=2)
        ax.text(0.97, 0.95, f"kuzatilgan: {uz_num(obs, 3)}\np = {uz_num(d['p_value'], 3)}", transform=ax.transAxes, ha="right", va="top", fontsize=7.5, color=ACCENT,
                bbox={"facecolor": "white", "edgecolor": "none", "alpha": 0.85, "pad": 1.5})
        ax.set_title(title, fontsize=8)
        ax.set_xlabel("Modellar boʻyicha maksimal yaxshilanish", fontsize=7.5)
        ax.tick_params(labelsize=7)
        ax.grid(axis="x", visible=False)
    axes[0].set_ylabel("Permutatsiyalar soni", fontsize=8)
    fig.tight_layout()
    save(fig, out, "rasm14_permutatsiya_nol_taqsimoti")


def fig_correlations(out: Path) -> None:
    d = load_json("correlations")
    r = pd.DataFrame(d["rows"])
    w = r[(r.view == "within") & (r.method == "pearson")].copy()
    w["label"] = w.apply(lambda x: FEATURE_UZ.get(x.feature, x.feature) + (" (oldingi yil)" if x.lag == 1 else ""), axis=1)
    w = w.sort_values("r").reset_index(drop=True)
    fig, ax = plt.subplots(figsize=(7.6, 5.6))
    for i, x in w.iterrows():
        nominal = x.p_perm < 0.05
        c = ACCENT if nominal else GREY
        ax.plot([x.ci_low, x.ci_high], [i, i], color=c, lw=1.3)
        ax.scatter([x.r], [i], s=20, color=c, facecolor=c if nominal else "white", zorder=3)
        ax.text(0.47, i, f"p = {uz_num(x.p_perm, 3)};  q = {uz_num(x.q_bh, 2)}", va="center", fontsize=7, color=c)
    ax.axvline(0, color=TEXT, lw=0.9)
    ax.set_yticks(range(len(w)), w.label, fontsize=7.5)
    ax.set_xlim(-0.55, 0.75)
    ax.set_xticks([-0.4, -0.2, 0, 0.2, 0.4])
    ax.set_xticklabels([uz_num(v, 1) for v in [-0.4, -0.2, 0, 0.2, 0.4]])
    ax.set_xlabel("Hudud ichidagi (xususiy) Pirson korrelyatsiyasi, r, 95 % klaster-bootstrap oraligʻi bilan")
    ax.grid(axis="y", visible=False)
    ax.text(0.47, len(w) - 0.2, "permutatsion p;  BH q", fontsize=7, color=TEXT2, va="bottom")
    save(fig, out, "rasm12_korrelyatsiyalar")


SENS_UZ = {
    "S01": "Toshkent sh. va Qoraqalpogʻistonsiz",
    "S02-2017": "2017-yilsiz",
    "S02-2018": "2018-yilsiz",
    "S02-2019": "2019-yilsiz",
    "S02-2020": "2020-yilsiz",
    "S02-2021": "2021-yilsiz",
    "S02-2022": "2022-yilsiz",
    "S02-2023": "2023-yilsiz",
    "S02-2024": "2024-yilsiz",
    "S03": "Buxoro 2021siz",
    "S05": "Kechikkan belgilarsiz",
    "S06": "Faqat ERA5 oylik + CHIRPS",
    "S07": "CHIRPS oʻrniga ERA5 yogʻini",
    "S08": "NASA POWER kunlik harorati",
    "S09-frost0p0": "Sovuq chegarasi 0,0 °C",
    "S09-frostm2p2": "Sovuq chegarasi −2,2 °C",
    "S09-frostm4p4": "Sovuq chegarasi −4,4 °C",
    "S09-heat32p0": "Issiqlik chegarasi 32 °C",
    "S09-heat38p0": "Issiqlik chegarasi 38 °C",
    "S10": "Gullash oynasi 15-fevraldan",
    "S11": "Meva maydoni kovariatasi bilan",
    "S12a": "Bogʻ vaznlari, ekin niqobisiz",
    "S12b": "Oddiy maydon vaznli oʻrtacha",
}


def fig_sensitivity(out: Path) -> None:
    d = load_json("sensitivity")
    ev = load_json("evaluation_loyo")
    ridge = next(m for m in ev["models"] if m["name"] == "ridge")
    rows = [{"label": "Asosiy tahlil (ridge)", "skill": ridge["skill"], "lo": ridge["skill_ci"][0], "hi": ridge["skill_ci"][1], "sel": "ridge", "primary": True}]
    for c in d["cases"]:
        rows.append({"label": SENS_UZ[c["id"]], "skill": c["selected_skill"], "lo": c["selected_skill_ci"][0], "hi": c["selected_skill_ci"][1], "sel": c["selected"], "primary": False})
    r = pd.DataFrame(rows).iloc[::-1].reset_index(drop=True)
    short = {"ridge": "ridge", "lasso": "lasso", "knn": "KNN", "ols_fe_trend": "EKK"}
    fig, ax = plt.subplots(figsize=(7.6, 6.2))
    xmin = -0.8
    for i, x in r.iterrows():
        c = ACCENT if x.primary else GREY
        ax.plot([max(x.lo, xmin), x.hi], [i, i], color=c, lw=1.4)
        if x.lo < xmin:
            ax.annotate("", xy=(xmin, i), xytext=(xmin + 0.05, i), arrowprops={"arrowstyle": "-|>", "color": c, "lw": 1.1})
        ax.scatter([x.skill], [i], color=c if x.primary else TEXT2, s=18, zorder=3)
        ax.text(0.40, i, f"{short.get(x.sel, x.sel)}: {uz_num(x.skill, 3)} [{uz_num(x.lo, 3)}; {uz_num(x.hi, 3)}]", va="center", fontsize=7, color=c if x.primary else TEXT)
    ax.axvline(0, color=TEXT, lw=0.9)
    ax.set_yticks(range(len(r)), r.label, fontsize=7.5)
    ax.set_xlim(xmin - 0.02, 1.05)
    ax.set_xticks([-0.75, -0.5, -0.25, 0, 0.25])
    ax.set_xticklabels([uz_num(v, 2) for v in [-0.75, -0.5, -0.25, 0, 0.25]])
    ax.set_xlabel("1-SE qoidasi tanlagan modelning yaxshilanishi va 95 % oraligʻi (LOYO)")
    ax.grid(axis="y", visible=False)
    ax.text(0.40, len(r) - 0.3, "tanlangan model: qiymat [95 % oraliq]", fontsize=7, color=TEXT2, va="bottom")
    save(fig, out, "rasm15_sezgirlik")


def main() -> None:
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    if len(sys.argv) > 2:
        fig_world(out, Path(sys.argv[2]))
    fig_map(out)
    fig_calendar(out)
    fig_faostat(out)
    fig_regional(out)
    fig_climate_trends(out)
    fig_regional_trends(out)
    fig_sources(out)
    fig_bukhara(out)
    fig_workflow(out)
    fig_cv(out)
    fig_skill(out)
    fig_permutation(out)
    fig_correlations(out)
    fig_sensitivity(out)


if __name__ == "__main__":
    main()
