"""Phase 0 data audit. Writes docs/DATA_AUDIT.md, docs/figures/audit_*.png and
results/phase0/audit_summary.json. No modelling and no climate-production comparison here.

Usage:
    uv run python -m lab.audit.phase0
"""

from __future__ import annotations

import json
from datetime import UTC, datetime
from typing import Any

import numpy as np
import pandas as pd

from lab import viz
from lab.ingest import chirps, faostat, siat
from lab.ingest.probes import (
    END,
    PROBE_DIR,
    START,
    summarise_era5_land_s3,
    summarise_nasa_power,
    summarise_open_meteo,
)
from lab.paths import DOCS, FIGURES, INTERIM, RESULTS, ROOT
from lab.spatial import assign_cells, crosswalk, regions

OUT_MD = DOCS / "DATA_AUDIT.md"
OUT_JSON = RESULTS / "phase0" / "audit_summary.json"
JUMP_THRESHOLD = 0.5  # |year-on-year change in log production| flagged for review
NORMAL = (1991, 2020)


def md_table(df: pd.DataFrame, floatfmt: str = "{:,.1f}") -> str:
    def fmt(v: Any) -> str:
        if isinstance(v, bool | np.bool_):
            return str(v)
        if isinstance(v, int | np.integer):
            return str(v)
        if isinstance(v, float | np.floating):
            return "" if np.isnan(v) else floatfmt.format(v)
        return str(v)

    cols = [str(c) for c in df.columns]
    lines = ["| " + " | ".join(cols) + " |", "|" + "|".join("---" for _ in cols) + "|"]
    for row in df.astype(object).itertuples(index=False):
        lines.append("| " + " | ".join(fmt(v) for v in row) + " |")
    return "\n".join(lines)


def fig_link(name: str, alt: str) -> str:
    return f"![{alt}](figures/{name})"


# --------------------------------------------------------------------------- SIAT apricot
def audit_siat(cw: pd.DataFrame) -> tuple[str, dict[str, Any]]:
    ind = siat.load("siat_apricot")
    d = ind.data.copy()
    nat = d[d["soato"] == siat.NATIONAL_SOATO].set_index("year")["value"]
    reg = d[d["soato"] != siat.NATIONAL_SOATO].merge(
        cw[["soato", "region_key", "name_en"]].rename(columns={"name_en": "region"}), on="soato"
    )
    n_regions, years = reg["soato"].nunique(), sorted(reg["year"].unique())
    missing = int(reg["value"].isna().sum())
    zeros = int((reg["value"] == 0).sum())

    sums = reg.groupby("year")["value"].sum()
    check = pd.DataFrame(
        {
            "year": years,
            "national (kt)": nat.loc[years].to_numpy(),
            "sum of 14 regions (kt)": sums.loc[years].round(1).to_numpy(),
        }
    )
    check["difference (kt)"] = (check["sum of 14 regions (kt)"] - check["national (kt)"]).round(1)
    max_abs_diff = float(check["difference (kt)"].abs().max())

    reg = reg.sort_values(["soato", "year"])
    reg["dlog"] = reg.groupby("soato")["value"].transform(lambda s: np.log(s).diff())
    jumps = reg[reg["dlog"].abs() > JUMP_THRESHOLD][["region", "year", "value", "dlog"]]
    jumps = jumps.assign(prev=lambda t: t["value"] / np.exp(t["dlog"]))
    jump_tbl = pd.DataFrame(
        {
            "region": jumps["region"],
            "year": jumps["year"],
            "previous (kt)": jumps["prev"].round(1),
            "value (kt)": jumps["value"],
            "change in log": jumps["dlog"].round(2),
        }
    )

    share = (reg.groupby("region")["value"].sum() / reg["value"].sum() * 100).sort_values(
        ascending=False
    )
    top3 = share.head(3)
    share_tbl = (
        share.round(1).reset_index().rename(columns={"value": "share of 2017-2024 total (%)"})
    )
    small = reg.groupby("region")["value"].mean().sort_values().head(3)

    fao = faostat.apricot_uzbekistan()
    fao_p = fao[fao["element"] == "Production"].set_index("year")["value"] / 1000.0
    cmp = pd.DataFrame(
        {
            "year": years,
            "SIAT national (kt)": nat.loc[years].to_numpy(),
            "FAOSTAT (kt)": fao_p.reindex(years).round(1).to_numpy(),
        }
    )
    cmp["difference (%)"] = (
        (cmp["FAOSTAT (kt)"] - cmp["SIAT national (kt)"]) / cmp["SIAT national (kt)"] * 100
    ).round(2)

    # figure: small multiples, own y scale, flagged jumps in accent
    viz.apply()
    import matplotlib.pyplot as plt

    order = share.index.tolist()
    fig, axes = plt.subplots(4, 4, figsize=(10, 7.5), sharex=True)
    for ax, name in zip(axes.flat, order, strict=False):
        s = reg[reg["region"] == name]
        ax.plot(s["year"], s["value"], color=viz.INK, lw=1.2, marker="o", ms=2.5)
        flagged = s[s["dlog"].abs() > JUMP_THRESHOLD]
        ax.plot(flagged["year"], flagged["value"], "o", color=viz.ACCENT, ms=5)
        ax.set_title(name.replace(" region", ""))
        ax.set_ylim(bottom=0)
        ax.tick_params(labelsize=7)
    for ax in list(axes.flat)[len(order) :]:
        ax.axis("off")
    fig.suptitle(
        "Apricot production by region, thousand tonnes (SIAT 1.03.03.0052); "
        "orange = year-on-year change in log > 0.5",
        fontsize=9,
    )
    fig.tight_layout()
    viz.save(fig, FIGURES / "audit_siat_regional_series.png")

    md = f"""## 1. Apricot production (SIAT indicator {ind.metadata.get("code")})

- Unit: {ind.metadata.get("unit")}; periodicity: {ind.metadata.get("periodicity")}; last modified
  upstream: {ind.metadata.get("last_modified")}.
- Coverage: {n_regions} regions x {len(years)} years ({years[0]}-{years[-1]}) =
  **{n_regions * len(years)} region-years**; missing values: {missing}; zeros: {zeros}.
- SIAT's own note: the apricot indicator was not collected in 2010-2016 statistical reports;
  apricot is part of the stone-fruit total (SIAT 1.03.03.0048).
- Conversion: SIAT states values are reported in centners and divided by 10 to give tonnes;
  the published unit is thousand tonnes with one decimal, so the resolution is 100 t.

### 1.1 Regions sum to the national total
{md_table(check)}

Largest absolute difference: **{max_abs_diff:.1f} kt** (rounding level). The national row is
excluded from the regional panel to avoid double counting.

### 1.2 Large year-on-year changes (|change in log| > {JUMP_THRESHOLD})
{md_table(jump_tbl) if not jump_tbl.empty else "None."}

These are flagged, not removed. Bukhara 2021 (-74%) coincides with press reports of late-February
and March 2021 frosts that farmers said destroyed 80-90% of early-blossoming apricots in Bukhara
(EastFruit, 11 March 2021,
<https://east-fruit.com/en/news/uzbekistan-early-apricots-and-cherries-lost-in-central-region-new-frosts-may-increase-damage>).
That makes a real shock more likely than a recording error, but it is a single influential
observation: every analysis will be repeated without it (sensitivity analysis).

### 1.3 Concentration
The top three regions ({", ".join(top3.index)}) produce {top3.sum():.0f}% of the 2017-2024 total.
The smallest producers ({", ".join(f"{k} {v:.1f} kt" for k, v in small.items())}) are near the
100 t rounding resolution, so their relative changes are noisy; Tashkent city in particular
(0.1-0.3 kt) carries little information and is a planned sensitivity exclusion.

{md_table(share_tbl)}

{fig_link("audit_siat_regional_series.png", "Regional apricot production 2017-2024")}

### 1.4 SIAT national total vs FAOSTAT
{md_table(cmp, "{:,.2f}")}

FAOSTAT carries official figures (flag A) for these years; the largest difference from SIAT is
{cmp["difference (%)"].abs().max():.2f}%, consistent with small later revisions on one side.
"""
    summary = {
        "region_years": n_regions * len(years),
        "years": [int(years[0]), int(years[-1])],
        "missing": missing,
        "zeros": zeros,
        "max_abs_sum_minus_national_kt": max_abs_diff,
        "flagged_jumps": [
            {"region": r, "year": int(y), "dlog": round(float(v), 3)}
            for r, y, v in zip(jumps["region"], jumps["year"], jumps["dlog"], strict=True)
        ],
        "top3_share_pct": round(float(top3.sum()), 1),
    }
    return md, summary


# --------------------------------------------------------------------------- siblings
def audit_siblings(cw: pd.DataFrame) -> tuple[str, dict[str, Any]]:
    area = siat.load("siat_fruit_berry_area")
    stone = siat.load("siat_stone_fruit_production")
    fruit = siat.load("siat_fruit_berry_production")
    a = area.data
    a_reg = a[a["soato"].astype(str).str.len() == 4]
    n_districts = int((a["soato"].astype(str).str.len() == 7).sum() / a["year"].nunique())
    a_reg = a_reg[a_reg["soato"] != siat.NATIONAL_SOATO].merge(
        cw[["soato", "name_en"]].rename(columns={"name_en": "region"}), on="soato"
    )
    a_reg = a_reg.sort_values(["soato", "year"])
    a_reg["dlog"] = a_reg.groupby("soato")["value"].transform(
        lambda s: np.log(s.where(s > 0)).diff()
    )
    breaks = a_reg[a_reg["dlog"].abs() > JUMP_THRESHOLD]
    zero_years = a_reg[a_reg["value"] == 0].groupby("region")["year"].agg(["min", "max"])
    brk_tbl = pd.DataFrame(
        {
            "region": breaks["region"],
            "year": breaks["year"],
            "area (ha)": breaks["value"].round(0),
            "change in log": breaks["dlog"].round(2),
        }
    )

    s = stone.data
    st_nat = s[s["soato"] == siat.NATIONAL_SOATO].set_index("year")["value"]
    ap_nat = siat.load("siat_apricot").data
    ap_nat = ap_nat[ap_nat["soato"] == siat.NATIONAL_SOATO].set_index("year")["value"]
    ratio = (ap_nat / st_nat.reindex(ap_nat.index) * 100).round(1)
    f = fruit.data
    f_nat = f[f["soato"] == siat.NATIONAL_SOATO].set_index("year")["value"]
    jump_2025 = float(f_nat.loc[2025] / f_nat.loc[2024] - 1) * 100 if 2025 in f_nat.index else None

    viz.apply()
    import matplotlib.pyplot as plt

    fig, ax = plt.subplots(figsize=(8, 4))
    for name, grp in a_reg.groupby("region"):
        is_brk = name in set(breaks["region"])
        ax.plot(
            grp["year"],
            grp["value"] / 1000,
            color=viz.ACCENT if is_brk else viz.GRID,
            lw=1.8 if is_brk else 1.0,
            zorder=3 if is_brk else 1,
        )
        if is_brk:
            ax.annotate(
                name.replace(" region", ""),
                (grp["year"].iloc[-1], grp["value"].iloc[-1] / 1000),
                xytext=(4, 0),
                textcoords="offset points",
                fontsize=7,
                color=viz.ACCENT,
            )
    ax.set_ylabel("thousand ha")
    ax.set_title("Fruit and berry area by region (SIAT 1.03.03.0020); highlighted: series breaks")
    viz.save(fig, FIGURES / "audit_fruit_area.png")

    md = f"""## 2. Related SIAT indicators (searched 2026-12-16)

SIAT has **no apricot area or apricot yield indicator**. The closest relatives:

| Indicator | Code | Unit | Years | Spatial detail |
|---|---|---|---|---|
| Fruit and berry area, all farm categories | {area.metadata.get("code")} | {area.metadata.get("unit")} | {a["year"].min()}-{a["year"].max()} | 14 regions + {n_districts} districts |
| Stone fruit production, total | {stone.metadata.get("code")} | {stone.metadata.get("unit")} | {s["year"].min()}-{s["year"].max()} | 14 regions |
| Fruit and berry production, total | {fruit.metadata.get("code")} | {fruit.metadata.get("unit")} | {f["year"].min()}-{f["year"].max()} | 14 regions |

- Apricot is {ratio.min():.0f}-{ratio.max():.0f}% of national stone-fruit production in
  2017-2024, so stone fruit is a longer (15-year) companion series, not a substitute.
- Fruit and berry area series breaks (|change in log| > {JUMP_THRESHOLD}):

{md_table(brk_tbl, "{:,.2f}") if not brk_tbl.empty else "None."}

- Zeros that are probably "not reported" rather than true zeros:
  {"; ".join(f"{r} {int(v['min'])}-{int(v['max'])}" for r, v in zero_years.iterrows()) or "none"}.
- National fruit and berry production changes by {jump_2025:+.0f}% from 2024 to 2025, far
  outside the 2010-2024 year-on-year range; likely a methodology change or preliminary figure.
  Not used until explained.

{fig_link("audit_fruit_area.png", "Fruit and berry area by region")}

Use in Phase 1: fruit area (ha) is the best available control for orchard expansion
(production ~ area x yield). It is all fruit, not apricot, and has the breaks above, so it
enters as a covariate and a sensitivity analysis, not as a denominator for apricot yield.
"""
    summary = {
        "apricot_share_of_stone_fruit_pct": [float(ratio.min()), float(ratio.max())],
        "fruit_area_breaks": [
            {"region": r, "year": int(y)}
            for r, y in zip(breaks["region"], breaks["year"], strict=True)
        ],
        "fruit_production_2025_jump_pct": None if jump_2025 is None else round(jump_2025, 1),
    }
    return md, summary


# --------------------------------------------------------------------------- FAOSTAT
def audit_faostat() -> tuple[str, dict[str, Any]]:
    fao = faostat.apricot_uzbekistan()
    flags = faostat.flags().set_index("Flag")["Description"].to_dict()
    w = fao.pivot(index="year", columns="element", values="value")
    fl = fao.pivot(index="year", columns="element", values="flag")
    counts = fl["Production"].value_counts().to_dict()
    all_a = (fl == "A").all(axis=1)
    # first year from which every later year is official for all three elements
    official_from = int(all_a[::-1].cummin()[::-1].idxmax()) if all_a.iloc[-1] else None
    early, late = w.loc[1992:1996].mean(), w.loc[2013:2017].mean()
    growth_p = float(late["Production"] / early["Production"])
    growth_a = float(late["Area harvested"] / early["Area harvested"])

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
    axes[0].legend(fontsize=7, loc="upper left")
    fig.suptitle("Uzbekistan apricots, FAOSTAT QCL item 526", fontsize=9)
    fig.tight_layout()
    viz.save(fig, FIGURES / "audit_faostat_national.png")

    flag_lines = "\n".join(f"  - {k} ({flags.get(k, '?')}): {v} years" for k, v in counts.items())
    md = f"""## 3. FAOSTAT national apricot series (confirmed available)

- Item 526 Apricots, area 235 Uzbekistan: **area harvested (ha), yield and production (t),
  {w.index.min()}-{w.index.max()} ({len(w)} years)**.
- Flags for production:
{flag_lines}
- All three elements are official (A) continuously from {official_from}; earlier years are
  mostly figures from external organisations (X), imputed (I) or estimated (E), with official
  figures only in isolated years. A 1992-2024 national analysis is possible but must flag or
  down-weight the non-official years.
- Production in 2013-2017 is {growth_p:.1f}x its 1992-1996 level while area harvested is
  {growth_a:.1f}x: any national climate signal must be separated from this structural trend
  (detrending inside training folds).
- National area harvested exists officially for 2017-2024, which suggests the Statistics
  Committee holds apricot area at regional level too (worth requesting).

{fig_link("audit_faostat_national.png", "FAOSTAT apricot production, area and yield")}
"""
    summary = {
        "years": [int(w.index.min()), int(w.index.max())],
        "production_flags": {str(k): int(v) for k, v in counts.items()},
        "official_from": official_from,
    }
    return md, summary


# --------------------------------------------------------------------------- ERA5 + CHIRPS
def audit_climate(cw: pd.DataFrame) -> tuple[str, dict[str, Any]]:
    era = pd.read_parquet(INTERIM / "era5_uzb_monthly.parquet")
    n_cells = era.groupby(["latitude", "longitude"]).ngroups
    n_months = era["time"].nunique()
    t0, t1 = era["time"].min(), era["time"].max()
    gaps = int(era.isna().sum().sum())
    neg_p = int((era["precipitation_mm"] < 0).sum())
    td_gt_t = float((era["dewpoint_c"] > era["temperature_c"] + 0.05).mean() * 100)
    p_min = float(era["pressure_hpa"].min())
    share_lt_900 = float((era["pressure_hpa"] < 900).mean() * 100)

    regs = regions()
    cells = assign_cells(era[["latitude", "longitude"]], regs)
    per_region = cells.groupby("region_key").agg(
        cells=("fallback", "size"), fallback=("fallback", "any")
    )
    era_r = era.merge(cells, on=["latitude", "longitude"])
    era_r["year"] = era_r["time"].dt.year
    era_r["month"] = era_r["time"].dt.month
    nrm = era_r[era_r["year"].between(*NORMAL)]
    monthly = (
        nrm.groupby(["region_key", "year", "month"])[["temperature_c", "precipitation_mm"]]
        .mean()
        .reset_index()
    )
    era_annual = monthly.groupby(["region_key", "year"])["precipitation_mm"].sum()
    era_annual = era_annual.groupby("region_key").mean()
    clim = monthly.groupby(["region_key", "month"])["temperature_c"].mean().unstack()
    july_gt_jan = bool((clim[7] > clim[1]).all())

    ch = chirps.admin1(final_only=True)
    ch = ch.merge(cw[["wfp_pcode", "region_key"]], left_on="pcode", right_on="wfp_pcode")
    ch["year"] = ch["date"].dt.year
    ch_annual = (
        (ch[ch["year"].between(*NORMAL)].groupby(["region_key", "year"])["rfh"].sum())
        .groupby("region_key")
        .mean()
    )

    comp = (
        pd.DataFrame({"ERA5 (mm/yr)": era_annual, "CHIRPS (mm/yr)": ch_annual})
        .join(per_region)
        .join(cw.set_index("region_key")[["name_en"]])
    )
    comp["ERA5 / CHIRPS"] = comp["ERA5 (mm/yr)"] / comp["CHIRPS (mm/yr)"]
    comp["July - January (deg C)"] = clim[7] - clim[1]
    comp = comp.sort_values("CHIRPS (mm/yr)")
    ratio_med = float(comp["ERA5 / CHIRPS"].median())
    rank_rho = float(comp["ERA5 (mm/yr)"].corr(comp["CHIRPS (mm/yr)"], method="spearman"))

    tbl = pd.DataFrame(
        {
            "region": comp["name_en"],
            "ERA5 cells": comp["cells"].astype(int).astype(str)
            + np.where(comp["fallback"], " (nearest)", ""),
            "CHIRPS mm/yr": comp["CHIRPS (mm/yr)"].round(0),
            "ERA5 mm/yr": comp["ERA5 (mm/yr)"].round(0),
            "ERA5/CHIRPS": comp["ERA5 / CHIRPS"].round(2),
            "July-Jan T (deg C)": comp["July - January (deg C)"].round(1),
        }
    )

    # CHIRPS structure checks
    allc = chirps.load(final_only=False)
    versions = allc["version"].value_counts().to_dict()
    fin = allc[allc["version"] == "final"]
    final_end = fin["date"].max()
    a2_dupe = allc[allc["adm_level"] == 2].duplicated(["pcode", "date", "version"], keep=False)
    dupe_pcodes = sorted(allc.loc[allc["adm_level"] == 2].loc[a2_dupe, "pcode"].unique())
    ch_sorted = ch.sort_values(["pcode", "date"])
    r1h_calc = ch_sorted.groupby("pcode")["rfh"].transform(lambda s: s.rolling(3).sum())
    r1h_ok = float((ch_sorted["r1h"] - r1h_calc).abs().max())
    rfq_calc = 100 * (ch["rfh"] + 5) / (ch["rfh_avg"] + 5)
    rfq_ok = float((ch["rfq"] - rfq_calc).abs().max())

    viz.apply()
    import matplotlib.pyplot as plt

    fig, ax = plt.subplots(figsize=(5, 4.6))
    ax.plot([0, 900], [0, 900], color=viz.MUTED, lw=0.8, ls="--")
    ax.scatter(comp["CHIRPS (mm/yr)"], comp["ERA5 (mm/yr)"], color=viz.ACCENT, s=18, zorder=3)
    for k, (_, r) in enumerate(comp.iterrows()):
        ax.annotate(
            r["name_en"].replace(" region", "").replace("Republic of ", ""),
            (r["CHIRPS (mm/yr)"], r["ERA5 (mm/yr)"]),
            xytext=(6, 10 - 9 * (k % 3)),
            textcoords="offset points",
            fontsize=6.5,
        )
    ax.set_xlabel("CHIRPS annual precipitation, 1991-2020 mean (mm)")
    ax.set_ylabel("ERA5 annual precipitation, 1991-2020 mean (mm)")
    ax.set_title("ERA5 is wetter than CHIRPS in every region (dashed: 1:1)")
    ax.set_xlim(0, 900)
    ax.set_ylim(0, 900)
    viz.save(fig, FIGURES / "audit_era5_vs_chirps_precip.png")

    fig, ax = plt.subplots(figsize=(7, 3.6))
    for key, row in clim.iterrows():
        ax.plot(
            range(1, 13),
            row.to_numpy(),
            color=viz.GRID if key != "fergana" else viz.ACCENT,
            lw=1 if key != "fergana" else 1.8,
        )
    ax.set_xticks(range(1, 13))
    ax.set_xlabel("month")
    ax.set_ylabel("deg C")
    ax.set_title(
        "ERA5 monthly mean 2 m temperature, 1991-2020, all 14 regions (Fergana highlighted)"
    )
    viz.save(fig, FIGURES / "audit_era5_seasonal_cycle.png")

    md = f"""## 4. ERA5-derived monthly grid (Hugging Face `NaaVrug/weather-geo-era5`)

- Tile `lat_p30_p60__lon_045_090.parquet` (390.3 MB) downloaded once; SHA-256 matches the
  Hub's LFS hash (pinned in `config/sources.yaml`).
- Read with row-group pruning: 174 of 444 row groups touched; never loaded whole.
- Extract: **{n_cells} cells x {n_months} months** ({t0:%Y-%m} to {t1:%Y-%m}), monthly step
  confirmed (one timestamp per month, day 1, 00:00). Missing values: {gaps}.
- `time` is stored as a string, not datetime as the card says; parsed explicitly.
- **`precipitation_mm` is a monthly total in mm**: annual sums are in the range of roughly 100
  to 800 mm and order the regions much like CHIRPS does (Spearman rank correlation of the
  regional 1991-2020 means: {rank_rho:.2f}). Negative values: {neg_p}.
- **ERA5 is wetter than CHIRPS in every region** (median ratio {ratio_med:.2f}; largest in the
  foothill regions). Without station data we cannot say which is closer to the truth, so both are
  kept as separate feature sets and compared in a sensitivity analysis.
- **`pressure_hpa` is surface pressure, not mean sea-level pressure** as the card says:
  minimum {p_min:.0f} hPa, {share_lt_900:.1f}% of values below 900 hPa (mountain cells).
  Not needed for modelling; noted for correctness.
- Dewpoint above temperature in {td_gt_t:.2f}% of cell-months (expected near zero for monthly
  means; humidity proxies from monthly means are approximate).
- July is warmer than January in every region: {july_gt_jan}.
- Grid cells per region use cell-centre-in-polygon; Tashkent city has no cell centre inside and
  uses the nearest cell. A 0.25 deg cell (~25 km) cannot resolve orchards inside an oblast; see
  the cropland-mask item in the gap report.

{md_table(tbl, "{:,.2f}")}

{fig_link("audit_era5_vs_chirps_precip.png", "ERA5 vs CHIRPS annual precipitation")}

{fig_link("audit_era5_seasonal_cycle.png", "ERA5 seasonal temperature cycle")}

## 5. CHIRPS dekadal rainfall by admin unit (WFP via HDX, Hugging Face copy)

- Repo resolved: `electricsheepasia/asia-climate-uzbekistan-rainfall-subnational` works;
  `electricsheepafrica/...` returns HTTP 401 (does not exist publicly).
- {len(allc):,} rows; versions: {versions}. Final data run to {final_end:%Y-%m-%d}; later dekads
  are preliminary or forecast and are excluded from modelling.
- Admin level 1 has exactly the 14 regions (WFP pcodes UZ03 ... UZ35), complete 36 dekads per
  year from 1981 to 2025. Pairing to SOATO codes verified by area (Section 6).
- Admin level 2: pcode(s) {", ".join(dupe_pcodes) or "none"} appear twice per dekad with
  different pixel counts (two districts share one pcode upstream). Irrelevant at admin 1.
- Definitions verified from the data: `r1h` = sum of the last 3 dekads (max error {r1h_ok:.4f}
  mm); `rfq` = 100 x (rfh + 5) / (rfh_avg + 5) (max error {rfq_ok:.4f}), i.e. WFP adds 5 mm to
  stabilise ratios in dry periods. We compute our own anomalies inside training folds.
"""
    summary = {
        "era5_cells": int(n_cells),
        "era5_months": int(n_months),
        "era5_period": [f"{t0:%Y-%m}", f"{t1:%Y-%m}"],
        "era5_precip_is_monthly_total_mm": True,
        "era5_pressure_is_surface_pressure": True,
        "era5_vs_chirps_median_ratio": round(ratio_med, 3),
        "era5_vs_chirps_spearman": round(rank_rho, 3),
        "chirps_final_end": f"{final_end:%Y-%m-%d}",
        "chirps_versions": {str(k): int(v) for k, v in versions.items()},
        "july_warmer_than_january_all_regions": july_gt_jan,
    }
    return md, summary


# --------------------------------------------------------------------------- boundaries
def audit_boundaries(cw: pd.DataFrame) -> tuple[str, dict[str, Any]]:
    regs = regions()
    valid = bool(regs.geometry.is_valid.all())
    tbl = cw[
        ["region_key", "soato", "wfp_pcode", "codab_pcode", "iso_3166_2", "name_uz", "area_ratio"]
    ]
    md = f"""## 6. Boundaries and region crosswalk

- OCHA COD-AB for Uzbekistan via HDX (CC BY-IGO), 2026 edition: 14 admin-1 polygons, EPSG:4326,
  geometries valid: {valid}. Its pcodes (`UZB.001` ...) differ from the WFP pcodes used by the
  rainfall data (`UZ03` ...), so a crosswalk is required.
- geoBoundaries gbOpen ADM1 (ODbL, OpenStreetMap-derived) downloaded as a cross-check only.
- `data/reference/region_crosswalk.csv` links SOATO (SIAT) <-> WFP pcode <-> COD-AB pcode <->
  ISO 3166-2, with uz (Latin and Cyrillic), ru and en names taken from SIAT.
- Verification: each region's COD-AB area matches its CHIRPS pixel count x pixel area within
  3.2% for 13 regions. Karakalpakstan's ratio is {float(cw.loc[cw.region_key == "karakalpakstan", "area_ratio"].iloc[0]):.2f}
  (the COD-AB polygon includes Aral Sea basin area outside the WFP unit); its pairing is
  unambiguous by elimination and by the SOATO pattern (UZ35 <-> 1735).
- Source quirk: SIAT's Cyrillic label for Andijan begins with a Latin "A". Kept as published.

{md_table(tbl, "{:,.3f}")}
"""
    return md, {"codab_valid": valid, "regions": len(regs)}


# --------------------------------------------------------------------------- probes
def audit_probes() -> tuple[str, dict[str, Any]]:
    om = summarise_open_meteo(PROBE_DIR / f"open_meteo_era5_{START}_{END}.json")
    s3 = summarise_era5_land_s3(PROBE_DIR / f"era5_land_s3_t2m_hourly_{START}_{END}.csv")
    npw = summarise_nasa_power(PROBE_DIR / f"nasa_power_{START}_{END}.json")

    om_daily = pd.DataFrame(
        json.loads((PROBE_DIR / f"open_meteo_era5_{START}_{END}.json").read_text())["daily"]
    )
    om_daily["time"] = pd.to_datetime(om_daily["time"])
    np_js = json.loads((PROBE_DIR / f"nasa_power_{START}_{END}.json").read_text())
    np_daily = pd.DataFrame(np_js["properties"]["parameter"])
    np_daily.index = pd.to_datetime(np_daily.index, format="%Y%m%d")
    s3h = pd.read_csv(
        PROBE_DIR / f"era5_land_s3_t2m_hourly_{START}_{END}.csv", parse_dates=["time_utc"]
    )
    s3d = s3h.set_index(s3h["time_utc"] + pd.Timedelta(hours=5))["temperature_2m_c"]
    s3d = s3d.resample("D").min().loc[START:END]

    viz.apply()
    import matplotlib.pyplot as plt

    fig, ax = plt.subplots(figsize=(8, 3.4))
    ax.plot(
        om_daily["time"],
        om_daily["temperature_2m_min"],
        label="Open-Meteo API, ERA5 (0.25 deg)",
        color=viz.OKABE_ITO[5],
    )
    ax.plot(
        s3d.index,
        s3d.to_numpy(),
        label="ERA5-Land hourly via AWS open data (0.1 deg)",
        color=viz.OKABE_ITO[3],
    )
    ax.plot(
        np_daily.index,
        np_daily["T2M_MIN"],
        label="NASA POWER, MERRA-2 (0.5 x 0.625 deg)",
        color=viz.OKABE_ITO[6],
    )
    ax.axhline(0, color=viz.MUTED, lw=0.6)
    import matplotlib.dates as mdates

    ax.xaxis.set_major_locator(mdates.WeekdayLocator(byweekday=mdates.MO, interval=2))
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%d %b"))
    ax.set_ylabel("daily minimum temperature (deg C)")
    ax.set_title("Same point (Fergana, 40.40 N 71.75 E), spring 2021: sources disagree on frost")
    ax.legend(fontsize=7, loc="upper left")
    viz.save(fig, FIGURES / "audit_probe_daily_tmin.png")

    lows = [om["tmin_min"], s3["tmin_min"], npw["tmin_min"]]
    frost_days = {
        "Open-Meteo ERA5": int((om_daily["temperature_2m_min"] < 0).sum()),
        "ERA5-Land (S3)": int((s3d < 0).sum()),
        "NASA POWER": int((np_daily["T2M_MIN"] < 0).sum()),
    }
    md = f"""## 7. Daily sources (one small test request each, {START} to {END}, Fergana point)

| Source | Works from here | Grid point | Variables | Lowest daily Tmin | Days with Tmin < 0 |
|---|---|---|---|---|---|
| Open-Meteo Historical API, ERA5 | yes (quota permitting) | {om["grid_point"]}, {om["elevation_m"]} m | Tmin, Tmax, Tmean, precipitation, shortwave radiation, ET0, soil moisture 0-100 cm | {om["tmin_min"]:.1f} | {frost_days["Open-Meteo ERA5"]} |
| Open-Meteo Historical API, ERA5-Land | **no: HTTP 429 "Daily API request limit exceeded"** on the shared cloud IP | - | - | - | - |
| Open-Meteo open data on AWS (`s3://openmeteo`), ERA5-Land hourly | yes, range reads, no quota | {s3["grid_point"]} | hourly 2 m temperature (also dewpoint, soil moisture/temperature) | {s3["tmin_min"]:.2f} | {frost_days["ERA5-Land (S3)"]} |
| NASA POWER daily point API | yes | ({npw["grid_point"][1]}, {npw["grid_point"][0]}), {npw["grid_point"][2]:.0f} m | T2M_MIN, T2M_MAX, T2M, PRECTOTCORR, ALLSKY_SFC_SW_DWN, RH2M | {npw["tmin_min"]:.2f} | {frost_days["NASA POWER"]} |

Findings:
- Parameter names `T2M_MIN`, `T2M_MAX`, `PRECTOTCORR` confirmed for NASA POWER (units deg C,
  mm/day; sources MERRA-2 + CERES SYN1deg). No fill values in the test window.
- The Open-Meteo free API allows 10,000 calls/day per IP and is for non-commercial use only.
  From this shared cloud IP the quota was nearly used up by others (405 calls left at the first
  request, then HTTP 429), so the API is not a reliable bulk source here.
- Open-Meteo's open-data bucket (CC BY 4.0 per the AWS Registry of Open Data) serves the full
  ERA5-Land hourly archive. Reading one cell-season took under 2 seconds. Hourly data also allow
  proper chill models (which need hourly temperatures).
- **Sources disagree materially on frost**: the lowest spring-2021 Tmin at the same point ranges
  from {min(lows):.2f} to {max(lows):.2f} deg C across the three sources. Frost-day counts depend on the source,
  grid and elevation, so frost features will be computed from one primary source with a second
  source as a sensitivity analysis.

{fig_link("audit_probe_daily_tmin.png", "Daily minimum temperature from three sources")}
"""
    return md, {
        "probes": {"open_meteo_era5": om, "era5_land_s3": s3, "nasa_power": npw},
        "frost_days_spring_2021_fergana": frost_days,
    }


def main() -> None:
    cw = crosswalk()
    sections, summary = [], {}
    for name, fn in (
        ("siat_apricot", lambda: audit_siat(cw)),
        ("siat_siblings", lambda: audit_siblings(cw)),
        ("faostat", audit_faostat),
        ("climate", lambda: audit_climate(cw)),
        ("boundaries", lambda: audit_boundaries(cw)),
        ("daily_probes", audit_probes),
    ):
        md, s = fn()
        sections.append(md)
        summary[name] = s
        print(f"audited {name}")

    manifest = pd.read_csv(ROOT / "data/reference/raw_manifest.csv")
    generated = datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")
    header = f"""# Data audit (Phase 0)

Generated by `uv run python -m lab.audit.phase0` on {generated} from the raw files listed in
`data/reference/raw_manifest.csv` ({len(manifest)} files, each with a SHA-256). Do not edit by
hand; change the script and re-run.

Scope: coverage, missingness, units, consistency between sources, and fitness for the planned
analysis. There is deliberately **no comparison of climate with apricot production** here; that
starts only after `docs/ANALYSIS_PLAN.md` is fixed.

**Bottom line.** The apricot panel is 14 regions x 8 years (2017-2024) = 112 region-years, internally
consistent (regions sum to the national total) and matching FAOSTAT's official figures. It is
short, concentrated in three regions, and contains one dominant shock (Bukhara 2021). Climate
inputs are complete for the period. Daily temperature is obtainable without API quotas from
ERA5-Land hourly (AWS open data) or NASA POWER. The largest gaps are apricot area/yield by region
and a longer regional history; FAOSTAT gives 33 years of national area, yield and production.
"""
    OUT_MD.write_text(header + "\n" + "\n".join(sections), encoding="utf-8")
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(summary, indent=2, default=str), encoding="utf-8")
    print(f"wrote {OUT_MD.relative_to(ROOT)} and {OUT_JSON.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
