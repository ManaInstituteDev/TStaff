/**
 * Jalali (Solar Hijri) <-> Gregorian conversion backed by the platform's `Intl` Persian calendar,
 * so results always match the official calendar. Dates are stored as Gregorian ISO strings.
 */

const formatter = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", {
  timeZone: "UTC",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

const DAY_MS = 86_400_000;
const utcNoon = (gy: number, gm: number, gd: number) => Date.UTC(gy, gm - 1, gd, 12);

export function toJalali(gy: number, gm: number, gd: number) {
  return fromTimestamp(utcNoon(gy, gm, gd));
}

function fromTimestamp(timestamp: number) {
  const parts = formatter.formatToParts(new Date(timestamp));
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { jy: read("year"), jm: read("month"), jd: read("day") };
}

const ordinal = ({ jy, jm, jd }: { jy: number; jm: number; jd: number }) => jy * 10_000 + jm * 100 + jd;

function jalaliToTimestamp(jy: number, jm: number, jd: number) {
  let timestamp = Date.UTC(jy + 621, 2, 21, 12) + Math.round(((jm - 1) * 30.4 + jd - 1) * DAY_MS);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const current = fromTimestamp(timestamp);
    if (ordinal(current) === ordinal({ jy, jm, jd })) return timestamp;
    // Move by the approximate day difference (at least one day) toward the target.
    const approxDiff = (jy - current.jy) * 365 + (jm - current.jm) * 30 + (jd - current.jd);
    const step = approxDiff === 0 ? (ordinal({ jy, jm, jd }) > ordinal(current) ? 1 : -1) : Math.sign(approxDiff) * Math.max(1, Math.abs(approxDiff) > 3 ? Math.floor(Math.abs(approxDiff) / 2) : 1);
    timestamp += step * DAY_MS;
  }
  return timestamp;
}

export function toGregorian(jy: number, jm: number, jd: number) {
  const date = new Date(jalaliToTimestamp(jy, jm, jd));
  return { gy: date.getUTCFullYear(), gm: date.getUTCMonth() + 1, gd: date.getUTCDate() };
}

export function jalaliMonthLength(jy: number, jm: number) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  const nextDay = fromTimestamp(jalaliToTimestamp(jy, 12, 29) + DAY_MS);
  return nextDay.jm === 12 && nextDay.jd === 30 ? 30 : 29;
}

export function isJalaliLeap(jy: number) {
  return jalaliMonthLength(jy, 12) === 30;
}

export const JALALI_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"];

/** ISO Gregorian ("2000-03-20") -> Jalali parts, or null. */
export function isoToJalaliParts(iso: string | null | undefined) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!match) return null;
  return toJalali(Number(match[1]), Number(match[2]), Number(match[3]));
}

/** Jalali parts -> ISO Gregorian string. */
export function jalaliPartsToIso(jy: number, jm: number, jd: number) {
  const { gy, gm, gd } = toGregorian(jy, jm, jd);
  return `${String(gy).padStart(4, "0")}-${String(gm).padStart(2, "0")}-${String(gd).padStart(2, "0")}`;
}

/** Display an ISO Gregorian date as Jalali, e.g. "۱۳۷۹/۰۱/۰۱". Returns "" when empty/invalid. */
export function formatJalaliDate(iso: string | null | undefined) {
  const parts = isoToJalaliParts(iso);
  if (!parts) return iso ?? "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${parts.jy}/${pad(parts.jm)}/${pad(parts.jd)}`.replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]!);
}
