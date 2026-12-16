"""Phase 0: one small, polite test request per candidate daily-weather source.

Each response is stored under data/raw/probes/ (checksummed like any raw file) and
summarised for docs/DATA_AUDIT.md. These probes decide which daily source Phase 1 uses;
they are not analysis inputs.

Usage:
    uv run python -m lab.ingest.probes
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

from lab.ingest.download import fetch, record
from lab.paths import RAW

PROBE_DIR = RAW / "probes"
# Fergana valley orchard area (Fergana region), a single test point.
POINT = {"latitude": "40.40", "longitude": "71.75"}
START, END = "2021-03-01", "2021-04-30"

OPEN_METEO_DAILY = [
    "temperature_2m_max",
    "temperature_2m_min",
    "temperature_2m_mean",
    "precipitation_sum",
    "shortwave_radiation_sum",
    "et0_fao_evapotranspiration",
    "soil_moisture_0_to_7cm_mean",
    "soil_moisture_7_to_28cm_mean",
    "soil_moisture_28_to_100cm_mean",
]
NASA_POWER_PARAMS = ["T2M_MIN", "T2M_MAX", "T2M", "PRECTOTCORR", "ALLSKY_SFC_SW_DWN", "RH2M"]


def probe_open_meteo(model: str) -> Path:
    params = {
        **POINT,
        "start_date": START,
        "end_date": END,
        "daily": ",".join(OPEN_METEO_DAILY),
        "models": model,
        "timezone": "Asia/Tashkent",
    }
    dest = PROBE_DIR / f"open_meteo_{model}_{START}_{END}.json"
    fetch("https://archive-api.open-meteo.com/v1/archive", dest, params=params, pause_s=2.0)
    return dest


def probe_nasa_power() -> Path:
    params = {
        "parameters": ",".join(NASA_POWER_PARAMS),
        "community": "AG",
        "longitude": POINT["longitude"],
        "latitude": POINT["latitude"],
        "start": START.replace("-", ""),
        "end": END.replace("-", ""),
        "format": "JSON",
    }
    dest = PROBE_DIR / f"nasa_power_{START}_{END}.json"
    fetch(
        "https://power.larc.nasa.gov/api/temporal/daily/point",
        dest,
        params=params,
        timeout=180,
        pause_s=2.0,
    )
    return dest


ERA5_LAND_S3 = "s3://openmeteo/data/copernicus_era5_land/temperature_2m/year_{year}.om"
ERA5_LAND_RES_DEG = 0.1


def probe_era5_land_s3() -> Path:
    """Read hourly ERA5-Land 2 m temperature for the test point from Open-Meteo's AWS open data.

    The global yearly file is ~9.5 GB; only the needed bytes are fetched with range reads.
    Grid: 0.1 deg, latitude index 0 = 90S (south to north), longitude index 0 = 180W, hourly UTC.
    """
    import fsspec
    import numpy as np
    from omfiles import OmFileReader

    dest = PROBE_DIR / f"era5_land_s3_t2m_hourly_{START}_{END}.csv"
    if dest.exists():
        return dest
    start, end = pd.Timestamp(START), pd.Timestamp(END) + pd.Timedelta(days=1)
    year_start = pd.Timestamp(year=start.year, month=1, day=1)
    h0 = int((start - year_start) / pd.Timedelta(hours=1))
    h1 = int((end - year_start) / pd.Timedelta(hours=1))
    lat, lon = float(POINT["latitude"]), float(POINT["longitude"])
    i = round((lat + 90.0) / ERA5_LAND_RES_DEG)
    j = round((lon + 180.0) / ERA5_LAND_RES_DEG)
    url = ERA5_LAND_S3.format(year=start.year)
    fs = fsspec.filesystem("s3", anon=True, client_kwargs={"region_name": "us-west-2"})
    with fs.open(url, "rb", block_size=1 << 16, cache_type="none") as fh:
        values = np.asarray(OmFileReader(fh)[i : i + 1, j : j + 1, h0:h1]).reshape(-1)
    out = pd.DataFrame(
        {
            "time_utc": pd.date_range(start, periods=len(values), freq="h"),
            "temperature_2m_c": values.round(2),
            "grid_lat": round(i * ERA5_LAND_RES_DEG - 90.0, 2),
            "grid_lon": round(j * ERA5_LAND_RES_DEG - 180.0, 2),
        }
    )
    dest.parent.mkdir(parents=True, exist_ok=True)
    out.to_csv(dest, index=False)
    record(dest, url)
    return dest


def summarise_era5_land_s3(path: Path) -> dict[str, object]:
    df = pd.read_csv(path, parse_dates=["time_utc"])
    local = df.set_index(df["time_utc"] + pd.Timedelta(hours=5))["temperature_2m_c"]
    daily = local.resample("D").agg(["min", "max"]).dropna()
    daily = daily.loc[START:END]
    return {
        "grid_point": (float(df["grid_lat"].iloc[0]), float(df["grid_lon"].iloc[0])),
        "hours": len(df),
        "missing": int(df["temperature_2m_c"].isna().sum()),
        "days": len(daily),
        "tmin_min": float(daily["min"].min()),
        "tmax_max": float(daily["max"].max()),
    }


def summarise_open_meteo(path: Path) -> dict[str, object]:
    js = json.loads(path.read_text(encoding="utf-8"))
    daily = pd.DataFrame(js["daily"])
    return {
        "grid_point": (js.get("latitude"), js.get("longitude")),
        "elevation_m": js.get("elevation"),
        "days": len(daily),
        "variables_returned": [c for c in daily.columns if c != "time"],
        "all_null": [c for c in daily.columns if daily[c].isna().all()],
        "tmin_min": float(daily["temperature_2m_min"].min()),
        "tmax_max": float(daily["temperature_2m_max"].max()),
        "units": js.get("daily_units"),
    }


def summarise_nasa_power(path: Path) -> dict[str, object]:
    js = json.loads(path.read_text(encoding="utf-8"))
    param = js["properties"]["parameter"]
    df = pd.DataFrame(param)
    fill = js.get("header", {}).get("fill_value")
    return {
        "grid_point": js["geometry"]["coordinates"],
        "days": len(df),
        "variables_returned": list(df.columns),
        "fill_values": int((df == fill).sum().sum()) if fill is not None else None,
        "tmin_min": float(df["T2M_MIN"].min()),
        "tmax_max": float(df["T2M_MAX"].max()),
        "sources": js.get("header", {}).get("sources"),
        "units": {k: v.get("units") for k, v in js.get("parameters", {}).items()},
    }


def main() -> None:
    # Open-Meteo's free API allows 10,000 calls/day per IP. From shared cloud IPs that quota
    # is often already used up (HTTP 429), so only the ERA5 model is probed through the API;
    # ERA5-Land is read from Open-Meteo's open-data bucket instead (no quota).
    path = probe_open_meteo("era5")
    print(f"open-meteo api era5: {summarise_open_meteo(path)}", flush=True)
    path = probe_era5_land_s3()
    print(f"open-meteo s3 era5-land: {summarise_era5_land_s3(path)}", flush=True)
    path = probe_nasa_power()
    print(f"nasa-power: {summarise_nasa_power(path)}", flush=True)


if __name__ == "__main__":
    main()
