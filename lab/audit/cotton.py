"""Cotton data audit. Writes docs/DATA_AUDIT.md, docs/figures/audit_*.png and
results/audit/audit_summary.json. No modelling and no climate-yield comparison here.

Usage:
    uv run python -m lab.audit.cotton
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from typing import Any

import numpy as np
import pandas as pd

from lab import config, viz
from lab.ingest import chirps, faostat, siat
from lab.paths import DOCS, FIGURES, INTERIM, RESULTS, ROOT
from lab.spatial import assign_cells, crosswalk, regions

OUT_MD = DOCS / "DATA_AUDIT.md"
OUT_JSON = RESULTS / "audit" / "audit_summary.json"
JUMP_THRESHOLD = 0.25  # |year-on-year change in log yield| flagged for review
NORMAL = (1991, 2020)


def md_table(df: pd.DataFrame, floatfmt: str = "{:,.1f}") -> str:
    cols = list(df.columns)
    lines = ["| " + " | ".join(str(c) for c in cols) + " |", "|" + "---|" * len(cols)]
    for _, r in df.iterrows():
        cells = [floatfmt.format(v) if isinstance(v, float) else str(v) for v in r]
        lines.append("| " + " | ".join(cells) + " |")
    return "\n".join(lines)


def fig_link(name: str, alt: str) -> str:
    return f"![{alt}](figures/{name})"


def _regional(key: str) -> pd.DataFrame:
    d = siat.load(key).data
    cw = crosswalk()[["soato", "region_key", "name_en"]]
    return d.drop(columns="name_en").merge(cw, on="soato", how="left")


def audit_siat() -> tuple[str, dict[str, Any]]:
    cfg = config.load("analysis")["panel"]
    first, last = (int(y) for y in cfg["years"])
    excluded = set(cfg["exclude_regions"])
    prod = _regional("siat_cotton_production")
    area = _regional("siat_cotton_area")
    area_reg = area[area["soato"].astype(str).str.len() == 4]
    area_dist = area[area["soato"].astype(str).str.len() == 7].copy()
    area_dist["region_soato"] = area_dist["soato"] // 1000

    nat_p = prod[prod["soato"] == siat.NATIONAL_SOATO].set_index("year")["value"]
    nat_a = area_reg[area_reg["soato"] == siat.NATIONAL_SOATO].set_index("year")["value"]
    reg_p = prod[prod["soato"] != siat.NATIONAL_SOATO]
    reg_a = area_reg[area_reg["soato"] != siat.NATIONAL_SOATO]
    sum_gap_p = (reg_p.groupby("year")["value"].sum() - nat_p).abs()
    sum_gap_a = (reg_a.groupby("year")["value"].sum() - nat_a).abs()
    dist_sum = area_dist.groupby(["region_soato", "year"])["value"].sum()
    reg_tot = reg_a.set_index(["soato", "year"])["value"]
    reg_tot.index = reg_tot.index.set_names(["region_soato", "year"])
    dist_gap_all = (dist_sum - reg_tot.reindex(dist_sum.index)).abs()
    dist_years = sorted(int(yr) for yr, g in dist_sum.groupby(level="year") if (g > 0).all())
    dist_gap = dist_gap_all[dist_gap_all.index.get_level_values("year").isin(dist_years)]

    panel_p = reg_p[reg_p["year"].between(first, last) & ~reg_p["region_key"].isin(excluded)]
    panel_a = reg_a[reg_a["year"].between(first, last) & ~reg_a["region_key"].isin(excluded)]
    y = panel_p.merge(
        panel_a[["region_key", "year", "value"]], on=["region_key", "year"], suffixes=("_p", "_a")
    )
    y["yield"] = y["value_p"] * 1000 / y["value_a"]
    y = y.sort_values(["region_key", "year"])
    y["dlog"] = np.log(y["yield"]).groupby(y["region_key"]).diff()
    jumps = y[y["dlog"].abs() >= JUMP_THRESHOLD]
    shares = panel_p.groupby("region_key")["value"].sum().sort_values(ascending=False)
    top3 = float(shares.head(3).sum() / shares.sum() * 100)
    nat_yield = nat_p * 1000 / nat_a
    area_change = float((nat_a.loc[last] / nat_a.loc[first] - 1) * 100)
    years_p = sorted(prod["year"].unique())
    excluded_zero = {
        k: bool((reg_p.loc[reg_p["region_key"] == k, "value"] == 0).all()) for k in excluded
    }

    viz.apply()
    import matplotlib.pyplot as plt

    fig, axes = plt.subplots(1, 3, figsize=(11, 3.4))
    series = ((axes[0], "value_p", 1), (axes[1], "value_a", 1e-3), (axes[2], "yield", 1))
    for _, g in y.groupby("region_key"):
        for ax, col, k in series:
            ax.plot(g["year"], g[col] * k, color=viz.GRID, lw=1)
    axes[0].plot(nat_p.index, nat_p / 13, color=viz.ACCENT, lw=1.6, label="national / 13")
    axes[1].plot(nat_a.index, nat_a * 1e-3 / 13, color=viz.ACCENT, lw=1.6)
    axes[2].plot(nat_yield.index, nat_yield, color=viz.ACCENT, lw=1.6, label="national")
    axes[0].set_title("Production (thousand t)")
    axes[1].set_title("Sown area (thousand ha)")
    axes[2].set_title("Yield = production / sown area (t/ha)")
    axes[0].legend(fontsize=7)
    fig.suptitle("SIAT cotton by region (grey) and national (accent), 2010-2024", fontsize=9)
    fig.tight_layout()
    viz.save(fig, FIGURES / "audit_siat_cotton.png")

    tbl = pd.DataFrame(
        {
            "region": y.groupby("region_key")["name_en"].first(),
            "production 2010-24 (kt)": y.groupby("region_key")["value_p"].sum().round(0),
            "mean area (kha)": (y.groupby("region_key")["value_a"].mean() / 1000).round(1),
            "mean yield (t/ha)": y.groupby("region_key")["yield"].mean().round(2),
            "yield CV (%)": (
                y.groupby("region_key")["yield"].std()
                / y.groupby("region_key")["yield"].mean()
                * 100
            ).round(1),
        }
    ).sort_values("production 2010-24 (kt)", ascending=False)
    jump_lines = "\n".join(
        f"  - {r.name_en}, {int(r.year)}: yield change {np.expm1(r.dlog) * 100:+.0f}%"
        for r in jumps.itertuples()
    )
    md = f"""## 1. SIAT cotton production and sown area

- Production: SIAT 1.03.03.0073, thousand t, {years_p[0]}-{years_p[-1]}, national row and 14
  regions. Sown area: SIAT 1.03.03.0069, ha, by region and district, 2010-2024. SIAT publishes
  no yield; yield here is production / sown area (t/ha).
- Panel: {len(y)} region-years ({y["region_key"].nunique()} regions x {first}-{last}); missing
  values: {int(y[["value_p", "value_a"]].isna().sum().sum())}. Excluded: {", ".join(sorted(excluded))}
  (zero in every year: {excluded_zero}).
- Regions sum to the national total: largest gap {float(sum_gap_p.max()):.2f} thousand t
  (production), {float(sum_gap_a.max()):.0f} ha (area). District areas are published for
  {dist_years[0]}-{dist_years[-1]} only (other years are zero-filled); in those years districts
  sum to their region's area within {float(dist_gap.max()):.0f} ha.
- National sown area changed by {area_change:+.1f}% from {first} to {last}; the three largest
  producers hold {top3:.1f}% of production in {first}-{last}.
- Year-on-year changes in regional log yield of {JUMP_THRESHOLD} or more ({len(jumps)} cases):
{jump_lines or "  - none"}

{md_table(tbl.reset_index(drop=True))}

{fig_link("audit_siat_cotton.png", "SIAT cotton production, area and yield")}
"""
    summary = {
        "years_production": [int(years_p[0]), int(years_p[-1])],
        "panel_rows": len(y),
        "panel_regions": int(y["region_key"].nunique()),
        "missing": int(y[["value_p", "value_a"]].isna().sum().sum()),
        "max_abs_sum_minus_national_kt": round(float(sum_gap_p.max()), 3),
        "max_abs_area_sum_minus_national_ha": round(float(sum_gap_a.max()), 1),
        "max_abs_district_minus_region_ha": round(float(dist_gap.max()), 1),
        "district_years": [dist_years[0], dist_years[-1]],
        "top3_share_pct": round(top3, 1),
        "area_change_pct": round(area_change, 1),
        "area_first_last_ha": [float(nat_a.loc[first]), float(nat_a.loc[last])],
        "national_yield_t_ha": {str(int(k)): round(float(v), 3) for k, v in nat_yield.items()},
        "flagged_jumps": [
            {
                "region": r.name_en,
                "region_key": r.region_key,
                "year": int(r.year),
                "dlog": round(float(r.dlog), 4),
            }
            for r in jumps.itertuples()
        ],
    }
    return md, summary


def audit_faostat() -> tuple[str, dict[str, Any]]:
    fao = faostat.cotton_uzbekistan()
    w = fao.pivot(index="year", columns="element", values="value")
    fl = fao.pivot(index="year", columns="element", values="flag")
    counts = fl["Production"].value_counts().to_dict()
    all_a = (fl == "A").all(axis=1)
    official_from = int(all_a[::-1].cummin()[::-1].idxmax()) if all_a.iloc[-1] else None
    nat = siat.load("siat_cotton_production").data
    nat = nat[nat["soato"] == siat.NATIONAL_SOATO].set_index("year")["value"] * 1000
    common = w.index.intersection(nat.index)
    diff_pct = ((w.loc[common, "Production"] / nat.loc[common] - 1) * 100).abs()

    viz.apply()
    import matplotlib.pyplot as plt

    fig, axes = plt.subplots(1, 3, figsize=(10, 3))
    spec = [
        ("Production", 1e-3, "thousand t"),
        ("Area harvested", 1e-3, "thousand ha"),
        ("Yield", 1e-3, "t/ha"),
    ]
    for ax, (el, k, unit) in zip(axes, spec, strict=True):
        off = fl[el] == "A"
        ax.plot(w.index, w[el] * k, color=viz.MUTED, lw=1)
        ax.plot(w.index[off], (w[el] * k)[off], "o", color=viz.INK, ms=3, label="official (A)")
        ax.plot(
            w.index[~off],
            (w[el] * k)[~off],
            "o",
            mfc="white",
            mec=viz.MUTED,
            ms=3,
            label="estimated / imputed / external",
        )
        ax.set_title(f"{el} ({unit})")
        ax.set_ylim(bottom=0)
    axes[0].legend(fontsize=7, loc="lower left")
    fig.suptitle("Uzbekistan seed cotton, FAOSTAT QCL item 328", fontsize=9)
    fig.tight_layout()
    viz.save(fig, FIGURES / "audit_faostat_cotton.png")

    flag_lines = "\n".join(f"  - {k}: {v} years" for k, v in counts.items())
    md = f"""## 2. FAOSTAT national seed-cotton series

- Item 328 (seed cotton, unginned), area 235 Uzbekistan: area harvested, yield and production,
  {w.index.min()}-{w.index.max()} ({len(w)} years). Flags for production:
{flag_lines}
- All three elements are official (A) continuously from {official_from}.
- FAOSTAT production equals SIAT's national production within {float(diff_pct.max()):.2f}%
  over {len(common)} common years ({common.min()}-{common.max()}).
- FAOSTAT area is harvested area; SIAT area is sown area, so the two yields differ slightly.

{fig_link("audit_faostat_cotton.png", "FAOSTAT seed cotton production, area and yield")}
"""
    return md, {
        "years": [int(w.index.min()), int(w.index.max())],
        "production_flags": {str(k): int(v) for k, v in counts.items()},
        "official_from": official_from,
        "max_abs_diff_vs_siat_pct": round(float(diff_pct.max()), 3),
    }


def audit_climate(cw: pd.DataFrame) -> tuple[str, dict[str, Any]]:
    era = pd.read_parquet(INTERIM / "era5_uzb_monthly.parquet")
    cells = assign_cells(era[["latitude", "longitude"]], regions())
    era_r = era.merge(cells, on=["latitude", "longitude"])
    era_r["year"] = era_r["time"].dt.year
    nrm = era_r[era_r["year"].between(*NORMAL)]
    era_annual = (
        nrm.groupby(["region_key", "year", nrm["time"].dt.month])["precipitation_mm"]
        .mean()
        .groupby(["region_key", "year"])
        .sum()
        .groupby("region_key")
        .mean()
    )
    ch = chirps.admin1(final_only=True)
    ch = ch.merge(cw[["wfp_pcode", "region_key"]], left_on="pcode", right_on="wfp_pcode")
    ch["year"] = ch["date"].dt.year
    ch_annual = (
        (ch[ch["year"].between(*NORMAL)].groupby(["region_key", "year"])["rfh"].sum())
        .groupby("region_key")
        .mean()
    )
    comp = pd.DataFrame({"era5": era_annual, "chirps": ch_annual}).dropna()
    ratio = comp["era5"] / comp["chirps"]
    md = f"""## 3. Climate inputs

- ERA5 monthly grid (0.25 deg): {era.groupby(["latitude", "longitude"]).ngroups} cells,
  {era["time"].nunique()} months ({era["time"].min():%Y-%m} to {era["time"].max():%Y-%m}).
- ERA5 is wetter than CHIRPS in {int((ratio > 1).sum())} of {len(ratio)} regions (median ratio
  {float(ratio.median()):.2f}, 1991-2020 annual means), so precipitation features from the two
  sources are kept apart and compared in a sensitivity analysis.
- Hourly ERA5-Land 2 m temperature (0.1 deg, 1991-2024) and NASA POWER daily temperatures at the
  main cotton districts are audited in the feature pipeline (no missing hours or days).
"""
    return md, {
        "era5_vs_chirps_median_ratio": round(float(ratio.median()), 3),
        "era5_wetter_regions": int((ratio > 1).sum()),
    }


def main() -> None:
    cw = crosswalk()
    sections, summary = [], {}
    for name, fn in (
        ("siat_cotton", audit_siat),
        ("faostat", audit_faostat),
        ("climate", lambda: audit_climate(cw)),
    ):
        md, s = fn()
        sections.append(md)
        summary[name] = s
        print(f"audited {name}")
    manifest = pd.read_csv(ROOT / "data/reference/raw_manifest.csv")
    generated = datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")
    header = f"""# Data audit (cotton)

Generated by `uv run python -m lab.audit.cotton` on {generated} from the raw files listed in
`data/reference/raw_manifest.csv` ({len(manifest)} files, each with a SHA-256). Do not edit by
hand; change the script and re-run.

Scope: coverage, missingness, units and consistency between sources. There is deliberately
**no comparison of climate with cotton yield** here; that is done only by the pre-registered
analysis in `docs/ANALYSIS_PLAN.md`.
"""
    OUT_MD.write_text(header + "\n" + "\n".join(sections), encoding="utf-8")
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(summary, indent=2, default=str), encoding="utf-8")
    print(f"wrote {OUT_MD.relative_to(ROOT)} and {OUT_JSON.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
