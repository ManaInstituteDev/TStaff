import type { CSSProperties, ReactNode } from "react";
import "./segmented-switch.css";

export function SegmentedSwitch<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: Value;
  options: ReadonlyArray<{ id: Value; label: string; icon?: ReactNode }>;
  onChange: (value: Value) => void;
}) {
  const active = options.findIndex(({ id }) => id === value);
  const total = options.length + 0.4;
  const style = {
    gridTemplateColumns: options
      .map(({ id }) => `minmax(0, ${id === value ? 1.4 : 1}fr)`)
      .join(" "),
    "--segment-start": `${(active / total) * 100}%`,
    "--segment-width": `${(1.4 / total) * 100}%`,
  } as CSSProperties;

  return (
    <div className="rounded-xl bg-[var(--surface-muted)] p-1 text-sm font-semibold">
      <div
        className="segmented-switch"
        role="group"
        aria-label={label}
        style={style}
      >
        {options.map(({ id, label, icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === value}
            onClick={() => onChange(id)}
          >
            {icon}
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
