import React, { useMemo } from "react";
import type { story } from "./story";

const dateLabel = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const monthLabel = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  year: "numeric",
});

export function TravelStats({
  journey,
  miles,
  onJump,
}: {
  journey: ReturnType<typeof story>;
  miles: boolean;
  onJump: (date: string) => void;
}) {
  const { months, peak, recorded } = useMemo(() => {
    const totals = new Map<string, number>();
    const days = new Map<string, number>([
      [journey.pts[0].date, 0],
      ...journey.days,
    ]);
    let peak = { date: journey.pts[0].date, km: 0 };
    for (const [date, km] of days) {
      const month = date.slice(0, 7);
      totals.set(month, (totals.get(month) ?? 0) + km);
      if (km > peak.km) peak = { date, km };
    }
    return { months: [...totals], peak, recorded: days.size };
  }, [journey]);
  const distance = (km: number) =>
    (km * (miles ? 0.621371 : 1)).toLocaleString("en-US", {
      maximumFractionDigits: 1,
    }) + (miles ? " mi" : " km");
  const max = Math.max(...months.map(([, km]) => km));
  return (
    <section className="stats" aria-label="Your travel statistics">
      <div className="eyebrow">Your travel stats</div>
      <dl>
        <div>
          <dt>Total distance</dt>
          <dd>{distance(journey.km)}</dd>
        </div>
        <div>
          <dt>Days on the move</dt>
          <dd>{journey.active}</dd>
        </div>
        <div>
          <dt>Avg. per recorded day</dt>
          <dd>{distance(journey.km / recorded)}</dd>
        </div>
        <div>
          <dt>Longest day</dt>
          <dd>{distance(peak.km)}</dd>
        </div>
      </dl>
      <button
        type="button"
        className="peak-day"
        onClick={() => onJump(peak.date)}
      >
        View longest day · {dateLabel.format(new Date(peak.date + "T12:00:00"))}{" "}
        →
      </button>
      <details>
        <summary>Distance by month</summary>
        <div className="month-list">
          {months.map(([month, km]) => (
            <div key={month}>
              <span>{monthLabel.format(new Date(month + "-01T12:00:00"))}</span>
              <div aria-hidden="true">
                <i style={{ width: (100 * km) / max + "%" }} />
              </div>
              <span>{distance(km)}</span>
            </div>
          ))}
        </div>
        <small>
          {recorded.toLocaleString()} recorded {recorded === 1 ? "day" : "days"}{" "}
          · {journey.pts.length.toLocaleString()} points. Days on the move
          include more than 1 km of travel. Calculated on your device.
        </small>
      </details>
    </section>
  );
}
