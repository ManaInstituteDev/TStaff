export function CountBars({
  items,
}: {
  items: { label: string; value: number; detail?: string }[];
}) {
  const maximum = Math.max(1, ...items.map(({ value }) => value));

  return (
    <dl className="space-y-3">
      {items.map(({ label, value, detail }) => (
        <div
          key={label}
          className="grid grid-cols-[minmax(5rem,1fr)_minmax(3rem,1fr)] items-center gap-2 text-xs"
        >
          <dt>{label}</dt>
          <dd>
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--line)]"
              >
                <span
                  className="block h-full rounded-full bg-[var(--forest)]"
                  style={{ width: `${(100 * value) / maximum}%` }}
                />
              </span>
              <strong className="tabular-nums">
                {value.toLocaleString("fa-IR")}
              </strong>
            </div>
            {detail && (
              <span className="block text-[var(--muted)]">{detail}</span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
