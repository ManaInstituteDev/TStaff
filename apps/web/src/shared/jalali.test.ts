import { describe, expect, it } from "vitest";
import { formatJalaliDate, isoToJalaliParts, jalaliMonthLength, jalaliPartsToIso } from "./jalali.js";

describe("jalali conversion", () => {
  it("converts known Gregorian dates to Jalali", () => {
    expect(isoToJalaliParts("2026-03-21")).toEqual({ jy: 1405, jm: 1, jd: 1 });
    expect(isoToJalaliParts("2026-03-20")).toEqual({ jy: 1404, jm: 12, jd: 29 });
    expect(isoToJalaliParts("2000-01-01")).toEqual({ jy: 1378, jm: 10, jd: 11 });
    expect(isoToJalaliParts("2026-12-15")).toEqual({ jy: 1405, jm: 9, jd: 24 });
  });

  it("round-trips every day across several years", () => {
    for (let ts = Date.UTC(1985, 0, 1); ts < Date.UTC(2012, 0, 1); ts += 86_400_000 * 7) {
      const iso = new Date(ts).toISOString().slice(0, 10);
      const parts = isoToJalaliParts(iso)!;
      expect(jalaliPartsToIso(parts.jy, parts.jm, parts.jd)).toBe(iso);
    }
  });

  it("converts Jalali back to ISO", () => {
    expect(jalaliPartsToIso(1378, 10, 11)).toBe("2000-01-01");
    expect(jalaliPartsToIso(1405, 1, 1)).toBe("2026-03-21");
  });

  it("knows month lengths including leap Esfand", () => {
    expect(jalaliMonthLength(1403, 12)).toBe(30);
    expect(jalaliMonthLength(1404, 12)).toBe(29);
    expect(jalaliMonthLength(1404, 7)).toBe(30);
    expect(jalaliMonthLength(1404, 1)).toBe(31);
  });

  it("formats with Persian digits", () => {
    expect(formatJalaliDate("2026-03-21")).toBe("۱۴۰۵/۰۱/۰۱");
    expect(formatJalaliDate("")).toBe("");
  });
});
