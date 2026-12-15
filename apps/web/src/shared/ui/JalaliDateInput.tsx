import { useState } from "react";
import {
  JALALI_MONTHS,
  isoToJalaliParts,
  jalaliMonthLength,
  jalaliPartsToIso,
  toJalali,
} from "../jalali.js";

interface JalaliDateInputProps {
  label: string;
  /** Gregorian ISO date (YYYY-MM-DD) or empty string. */
  value: string;
  onChange: (isoDate: string) => void;
  className?: string;
  required?: boolean;
  disabled?: boolean;
}

const fa = (value: number) => value.toLocaleString("fa-IR", { useGrouping: false });

export function JalaliDateInput({ label, value, onChange, className = "", required, disabled }: JalaliDateInputProps) {
  const today = new Date();
  const todayJalali = toJalali(today.getFullYear(), today.getMonth() + 1, today.getDate());
  const currentYear = todayJalali.jy;
  const committed = isoToJalaliParts(value);
  const [draft, setDraft] = useState({ jy: committed?.jy ?? 0, jm: committed?.jm ?? 0, jd: committed?.jd ?? 0 });
  const [syncedValue, setSyncedValue] = useState(value);
  if (value !== syncedValue) {
    setSyncedValue(value);
    setDraft({ jy: committed?.jy ?? 0, jm: committed?.jm ?? 0, jd: committed?.jd ?? 0 });
  }

  const maxMonthForYear = (jy: number) => (jy === todayJalali.jy ? todayJalali.jm : 12);
  const maxDayFor = (jy: number, jm: number) => {
    const monthMax = jy && jm ? jalaliMonthLength(jy, jm) : 31;
    return jy === todayJalali.jy && jm === todayJalali.jm ? Math.min(monthMax, todayJalali.jd) : monthMax;
  };

  const update = (patch: Partial<typeof draft>) => {
    const next = { ...draft, ...patch };
    if (next.jy && next.jm > maxMonthForYear(next.jy)) {
      next.jm = maxMonthForYear(next.jy);
    }
    if (next.jy && next.jm && next.jd) {
      next.jd = Math.min(next.jd, maxDayFor(next.jy, next.jm));
    }
    setDraft(next);
    if (next.jy && next.jm && next.jd) {
      const iso = jalaliPartsToIso(next.jy, next.jm, next.jd);
      setSyncedValue(iso);
      onChange(iso);
    } else if (syncedValue !== "") {
      setSyncedValue("");
      onChange("");
    }
  };

  const hasPartial = Boolean(draft.jd || draft.jm || draft.jy);
  const fieldRequired = Boolean(required || hasPartial);
  const years = Array.from({ length: 111 }, (_, index) => currentYear - index);
  const maxMonth = draft.jy ? maxMonthForYear(draft.jy) : 12;
  const days = Array.from({ length: maxDayFor(draft.jy, draft.jm) }, (_, index) => index + 1);

  return (
    <div className="min-w-0 text-sm" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="grid grid-cols-3 gap-2">
        <select aria-label="روز تولد" className={className} disabled={disabled} required={fieldRequired} value={draft.jd || ""}
          onChange={(event) => update({ jd: Number(event.target.value) })}>
          <option value="">روز</option>
          {days.map((day) => <option key={day} value={day}>{fa(day)}</option>)}
        </select>
        <select aria-label="ماه تولد" className={className} disabled={disabled} required={fieldRequired} value={draft.jm || ""}
          onChange={(event) => update({ jm: Number(event.target.value) })}>
          <option value="">ماه</option>
          {JALALI_MONTHS.slice(0, maxMonth).map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
        </select>
        <select aria-label="سال تولد" className={className} disabled={disabled} required={fieldRequired} value={draft.jy || ""}
          onChange={(event) => update({ jy: Number(event.target.value) })}>
          <option value="">سال</option>
          {years.map((year) => <option key={year} value={year}>{fa(year)}</option>)}
        </select>
      </div>
    </div>
  );
}
