import { describe, expect, it } from "vitest";
import { fixed, formatNumber, interval, isoDate, percent, pValue, signed } from "./format";

const NBSP = "\u00a0";
const MINUS = "\u2212";

describe("formatNumber", () => {
  it("uses comma decimals and non-breaking group spaces in Uzbek and Russian", () => {
    expect(fixed(-1234.5, "uz")).toBe(`${MINUS}1${NBSP}234,50`);
    expect(fixed(-1234.5, "ru")).toBe(`${MINUS}1${NBSP}234,50`);
  });

  it("uses point decimals and comma groups in English", () => {
    expect(fixed(-1234.5, "en")).toBe(`${MINUS}1,234.50`);
  });

  it("accepts regional language tags", () => {
    expect(fixed(0.1, "uz-Latn-UZ")).toBe("0,10");
    expect(fixed(0.1, "en-GB")).toBe("0.10");
  });

  it("prints missing values as an en dash", () => {
    expect(formatNumber(null, "uz")).toBe("\u2013");
    expect(formatNumber(Number.NaN, "en")).toBe("\u2013");
  });

  it("signs non-zero values only", () => {
    expect(signed(0.0971, "uz")).toBe("+0,10");
    expect(signed(-0.08, "en")).toBe(`${MINUS}0.08`);
    expect(signed(0, "en")).toBe("0.00");
  });

  it("formats percentages, p-values and intervals", () => {
    expect(percent(-0.74, "uz")).toBe(`${MINUS}74%`);
    expect(pValue(0.0004, "en")).toBe("< 0.001");
    expect(pValue(0.0213, "uz")).toBe("0,021");
    expect(interval(-0.296, 0.012, "uz")).toBe(`[${MINUS}0,30; +0,01]`);
  });
});

describe("isoDate", () => {
  it("prints calendar dates as YYYY-MM-DD", () => {
    expect(isoDate("2026-12-16T20:11:00+00:00")).toBe("2026-12-16");
    expect(isoDate("not a date")).toBe("\u2013");
  });
});
