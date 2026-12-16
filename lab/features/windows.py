"""Calendar windows (inclusive dates) for a harvest year, read from config/agro_thresholds.yaml."""

from __future__ import annotations

from dataclasses import dataclass

import pandas as pd

from lab import config


@dataclass(frozen=True)
class Window:
    key: str
    start_month: int
    start_day: int
    end_month: int
    end_day: int | None  # None = last day of end_month
    offset_start: int = 0
    offset_end: int = 0

    def dates(self, harvest_year: int) -> tuple[pd.Timestamp, pd.Timestamp]:
        start = pd.Timestamp(harvest_year + self.offset_start, self.start_month, self.start_day)
        end_year = harvest_year + self.offset_end
        if self.end_day is None:
            end = pd.Timestamp(end_year, self.end_month, 1) + pd.offsets.MonthEnd(0)
        else:
            end = pd.Timestamp(end_year, self.end_month, self.end_day)
        if end < start:
            raise ValueError(f"window {self.key} ends before it starts for {harvest_year}")
        return start, end

    def months(self, harvest_year: int) -> list[pd.Period]:
        start, end = self.dates(harvest_year)
        return list(pd.period_range(start, end, freq="M"))


def phenological(key: str) -> Window:
    v = config.load("agro_thresholds")["phenological_windows"][key]["value"]
    return Window(
        key=key,
        start_month=int(v["start_month"]),
        start_day=1,
        end_month=int(v["end_month"]),
        end_day=None,
        offset_start=int(v.get("year_offset_start", 0)),
        offset_end=int(v.get("year_offset_end", 0)),
    )


def _month_day(text: str) -> tuple[int, int]:
    m, d = text.split("-")
    return int(m), int(d)


def chill_season() -> Window:
    v = config.load("agro_thresholds")["chilling"]["accumulation_period"]["value"]
    (sm, sd), (em, ed) = _month_day(v["start"]), _month_day(v["end"])
    return Window("chill_season", sm, sd, em, ed, offset_start=int(v["year_offset_start"]))


def bloom_shifted() -> Window:
    """Sensitivity bloom window from config/analysis.yaml (``bloom_window_shift``)."""
    for item in config.load("analysis")["sensitivity"]:
        if isinstance(item, dict) and "bloom_window_shift" in item:
            v = item["bloom_window_shift"]
            (sm, sd), (em, ed) = _month_day(v["start"]), _month_day(v["end"])
            return Window("bloom_shifted", sm, sd, em, ed)
    raise KeyError("bloom_window_shift not in config/analysis.yaml")


def gdd_season() -> Window:
    """From the GDD start date to the end of the bloom window."""
    g = config.load("agro_thresholds")["growing_degree_days"]["start_of_accumulation"]["value"]
    bloom = phenological("bloom")
    return Window("gdd_season", int(g["month"]), int(g["day"]), bloom.end_month, None)
