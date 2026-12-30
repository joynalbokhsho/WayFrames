import React, { useMemo, useState } from "react";
import type { story } from "./story";
const dateLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const monthLabel = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const dayName = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  timeZone: "UTC",
});
const dayMs = 86400000;
function summarize(journey: ReturnType<typeof story>) {
  const days = new Map<string, number>([
    [journey.pts[0].date, 0],
    ...journey.days,
  ]);
  const monthly = new Map<string, number>(),
    weekly = new Map<number, number>();
  const weekdays = Array(7).fill(0);
  let streak = 0,
    best = 0,
    last = -Infinity,
    weekend = 0;
  for (const [date, km] of days) {
    const stamp = Date.parse(date),
      weekday = new Date(stamp).getUTCDay();
    const monday = stamp - ((weekday + 6) % 7) * dayMs;
    const month = date.slice(0, 7);
    weekly.set(monday, (weekly.get(monday) ?? 0) + km);
    monthly.set(month, (monthly.get(month) ?? 0) + km);
    weekdays[weekday] += km;
    if (weekday === 0 || weekday === 6) weekend += km;
    if (km > 1) {
      streak = stamp - last === dayMs ? streak + 1 : 1;
      best = Math.max(streak, best);
      last = stamp;
    }
  }
  const months = [...monthly];
  const peakMonth = months.reduce((a, b) => (a[1] >= b[1] ? a : b));
  const peakWeek = [...weekly].reduce((a, b) => (a[1] >= b[1] ? a : b));
  const longest = [...days].sort((a, b) => b[1] - a[1]).slice(0, 3);
  const weekday = dayName.format(
    Date.UTC(2023, 0, 1 + weekdays.indexOf(Math.max(...weekdays))),
  );
  return {
    months,
    peakMonth,
    peakWeek,
    longest,
    weekday,
    best,
    weekend,
    recorded: days.size,
  };
}

export const TravelStats = React.memo(function TravelStats({
  journey,
  miles,
  onJump,
  disabled,
}: {
  journey: ReturnType<typeof story>;
  miles: boolean;
  onJump: (date: string) => void;
  disabled: boolean;
}) {
  const {
    months,
    peakMonth,
    peakWeek,
    longest,
    weekday,
    best,
    weekend,
    recorded,
  } = useMemo(() => summarize(journey), [journey]);
  const [selection, select] = useState<string>();
  const selected = months.find(([m]) => m === selection) ?? peakMonth;
  const distance = (km: number) =>
    (km * (miles ? 0.621371 : 1)).toLocaleString("en-US", {
      maximumFractionDigits: 1,
    }) + (miles ? " mi" : " km");
  const month = (m: string) => monthLabel.format(Date.parse(m + "-01"));
  const weekendShare = Math.round((100 * weekend) / journey.km);
  const metrics = [
    ["Recorded days", recorded],
    ["Days on the move", journey.active],
    ["Longest streak", best + (best === 1 ? " day" : " days")],
    ["Daily average", distance(journey.km / recorded)],
    ["Most distance by weekday", weekday],
    [
      "Top week",
      distance(peakWeek[1]),
      "From " + dateLabel.format(peakWeek[0]),
    ],
    ["Top month", distance(peakMonth[1]), month(peakMonth[0])],
    ["Location points", journey.pts.length.toLocaleString("en-US")],
  ];
  return (
    <section className="stats" aria-label="Your travel statistics">
      <div className="eyebrow">
        PERSONAL TIMELINE &nbsp; / &nbsp; ON THIS DEVICE
      </div>
      <div className="travel-heading">
        <h2>Your travel stats</h2>
        <span>
          {dateLabel.format(Date.parse(journey.pts[0].date))} –{" "}
          {dateLabel.format(Date.parse(journey.pts.at(-1).date))}
        </span>
      </div>
      <div className="travel-grid">
        <div className="travel-chart">
          <span>Total distance</span>
          <div className="trip-total">{distance(journey.km)}</div>
          <div className="travel-heading">
            <h3>Monthly distance</h3>
            <output>
              {month(selected[0])} · {distance(selected[1])}
            </output>
          </div>
          <div className="travel-bars">
            {months.map(([m, km]) => (
              <button
                key={m}
                type="button"
                aria-label={month(m) + " " + distance(km)}
                aria-pressed={m === selected[0]}
                onClick={() => select(m)}
                onFocus={() => select(m)}
              >
                <span className="month-column">
                  <i style={{ height: Math.max(1, (km / peakMonth[1]) * 128) }} />
                  <span>{distance(km)}</span>
                </span>
                {month(m).slice(0, 3)}
                {months[0][0].slice(0, 4) !== months.at(-1)[0].slice(0, 4) &&
                  " ’" + m.slice(2, 4)}
              </button>
            ))}
          </div>
        </div>
        <div className="travel-highlights">
          <h3>Longest travel days</h3>
          {longest.map(([date, km]) => (
            <button
              key={date}
              type="button"
              disabled={disabled}
              onClick={() => onJump(date)}
              title="Jump to this date in the preview"
            >
              {dateLabel.format(Date.parse(date))}
              <span>{distance(km)} ↗</span>
            </button>
          ))}
          <h3>Distance split</h3>
          <div className="travel-split">
            <i style={{ width: 100 - weekendShare + "%" }} />
          </div>
          <div className="travel-heading">
            <span>Weekdays {100 - weekendShare}%</span>
            <span>Sat–Sun {weekendShare}%</span>
          </div>
        </div>
      </div>
      <dl>
        {metrics.map(([label, value, detail]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
            {detail && <small>{detail}</small>}
          </div>
        ))}
      </dl>
      <small>
        Daily average uses recorded days. Active days and streaks count days
        with more than {miles ? "0.62 mi" : "1 km"} of movement. Weeks begin on
        Monday.
      </small>
    </section>
  );
});
