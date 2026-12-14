import { useEffect, useState } from "react";
import { CalendarDays } from "../icons/index.js";

const dashboardDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: "Asia/Tehran", weekday: "long", day: "numeric", month: "long", year: "numeric",
});

const gregorianDate = new Intl.DateTimeFormat("fa-IR-u-ca-gregory", {
  timeZone: "Asia/Tehran",
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function DailyCalendar({ title, showTitle = true }: { title: string; showTitle?: boolean }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const { weekday, day, month, year } = Object.fromEntries(
    dashboardDate.formatToParts(now).map(({ type, value }) => [type, value]),
  );

  return (
    <header className="scientific-dashboard__date">
      {showTitle && <h1 className="sr-only">{title}</h1>}
      <CalendarDays className="scientific-dashboard__calendar-icon" aria-hidden="true" />
      <div className="scientific-dashboard__calendar-text">
        <p>تقویم امروز · تهران</p>
        <time dateTime={now.toISOString()}>{weekday}، {day} {month} {year}</time>
        <p>{gregorianDate.format(now)}</p>
      </div>
    </header>
  );
}
