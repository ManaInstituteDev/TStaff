import { useEffect, useMemo, useState } from "react";
import { IRAN_PROVINCES, type SupervisorWorkspaceUser } from "@tstaff/contracts";
import { apiClient } from "../../shared/api-client.js";
import { provincePeopleStats, type ProvincePerson } from "./province-people-stats.js";
import { loadProvincialPeople } from "./provincial-workspace.js";

const number = new Intl.NumberFormat("fa-IR");

export function ProvincePeopleMap({ provincial, selected, onSelect }: {
  provincial: boolean;
  selected: string;
  onSelect: (id: string) => void;
}) {
  const [previewId, setPreviewId] = useState("");
  const [paths, setPaths] = useState<Readonly<Record<string, string>> | null>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const [people, setPeople] = useState<ProvincePerson[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    void import("./iran-province-paths.js").then(({ iranProvincePaths }) => {
      if (current) setPaths(iranProvincePaths);
    }, () => {
      if (current) setMapFailed(true);
    });
    return () => { current = false; };
  }, []);

  useEffect(() => {
    let current = true;
    setPeople(null);
    setFailed(false);
    const request = provincial
      ? loadProvincialPeople()
      : apiClient.get<{ users: SupervisorWorkspaceUser[] }>("/scientific-supervisors/me/workspace")
        .then(({ users }) => users);
    request.then((users) => {
      if (current) setPeople(users);
    }, () => {
      if (current) setFailed(true);
    });
    return () => { current = false; };
  }, [provincial, attempt]);

  const stats = useMemo(() => new Map(people && IRAN_PROVINCES.map(({ id }) =>
    [id, provincePeopleStats(people, id)] as const,
  )), [people]);
  const preview = IRAN_PROVINCES.find(({ id }) => id === previewId);
  const province = IRAN_PROVINCES.find(({ id }) => id === selected);
  const summary = preview && stats.get(preview.id);
  const details = stats.get(selected);

  return (
    <section aria-label="آمار کاربران به تفکیک استان" className="space-y-4 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4">
      <div className="flex flex-col items-center gap-3">
        <label className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          استان
          <select value={selected} onChange={(event) => onSelect(event.target.value)}
            className="min-h-10 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3">
            <option value="">انتخاب استان</option>
            {IRAN_PROVINCES.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        {paths && <svg viewBox="-12 -4 800 720" role="group" aria-label="نقشهٔ استان‌های ایران"
          className={selected ? "w-full max-w-[260px]" : "w-full max-w-[520px]"}>
          {IRAN_PROVINCES.map(({ id, name }) => (
            <path key={id} d={paths[id]} role="button" tabIndex={0}
              aria-label={name} aria-pressed={selected === id} fillRule="evenodd"
              onMouseEnter={() => setPreviewId(id)} onMouseLeave={() => setPreviewId("")}
              onFocus={() => setPreviewId(id)} onBlur={() => setPreviewId("")}
              onClick={() => onSelect(id)}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                onSelect(id);
              }}
              stroke="var(--forest)" strokeWidth={1} vectorEffect="non-scaling-stroke"
              className={`cursor-pointer hover:fill-[var(--forest)] focus:fill-[var(--forest)] ${id === selected ? "fill-[var(--forest)]" : "fill-[var(--surface-muted)]"}`} />
          ))}
        </svg>}
        {mapFailed && <p role="status" className="text-sm">نقشه بارگذاری نشد. استان را از فهرست انتخاب کنید.</p>}
        <div className="min-h-12 text-center text-sm" aria-live="polite">
          {preview && <strong>{preview.name}</strong>}
          {summary && <p>
            پژوهش فعال {number.format(summary.active)} · پژوهش آرشیوشده {number.format(summary.archived)} · کاربران {number.format(summary.total)}
          </p>}
          {!preview && !selected && <p>برای مشاهدهٔ آمار، یک استان را انتخاب کنید.</p>}
        </div>
      </div>
      {failed ? (
        <div role="alert" className="text-sm">
          دریافت آمار استان‌ها ناموفق بود.{" "}
          <button type="button" className="underline" onClick={() => setAttempt((value) => value + 1)}>تلاش دوباره</button>
        </div>
      ) : !people && <p role="status">در حال دریافت آمار استان‌ها…</p>}
      {province && details && (
        <div className="space-y-3">
          <h2 className="font-bold">آمار استان {province.name}</h2>
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
            {[
              ["پژوهش فعال", details.active],
              ["پژوهش آرشیوشده", details.archived],
              ["کل کاربران", details.total],
              ["کارآموز", details.apprentices],
              ["پژوهشگر", details.researchers],
            ].map(([label, count]) => (
              <div key={label} className="rounded-lg bg-[var(--surface-muted)] p-2">
                <dt>{label}</dt><dd className="font-bold">{number.format(Number(count))}</dd>
              </div>
            ))}
          </dl>
          <h3 className="text-sm font-bold">پژوهش‌های فعال به تفکیک مرحله</h3>
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            {details.stages.map(({ status, label, count }) => (
              <div key={status} className="rounded-lg bg-[var(--surface-muted)] p-2">
                <dt>{label}</dt><dd className="font-bold">{number.format(count)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
