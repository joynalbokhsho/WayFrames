import React, { useState, useEffect } from "react";

import { Count } from "./Count";
import { LiveVisitors, type CountryPeriods } from "./LiveVisitors";

const labels = {
  today: "Visitors today",
  weekly: "Visitors this week",
  total: "All-time visitors",
  renders: "Videos rendered",
};
type Stats = Record<keyof typeof labels, number> & {
  history?: Partial<Record<keyof typeof labels, number>>[];
  countries?: Record<string, number>;
  countryPeriods?: CountryPeriods;
};
const local =
  import.meta.env.DEV ||
  ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
let sequence = 0;
async function request(action: string, id?: string) {
  const ticket = ++sequence;
  const response = await fetch(
    "/api/" + action,
    id
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
          keepalive: true,
        }
      : {},
  );
  if (!response.ok) throw Error("Analytics unavailable");
  if (response.status !== 200 || ticket !== sequence) return;
  const data = await response.json();
  if (
    !Object.keys(labels).every(
      (k) => Number.isSafeInteger(data[k]) && data[k] >= 0,
    )
  )
    return;
  window.dispatchEvent(
    new CustomEvent("wayframe:counts", {
      detail: { ...data, preserveLive: action === "render" },
    }),
  );
  return true;
}

export async function recordRender() {
  if (!local) await request("render", crypto.randomUUID());
}

const format = new Intl.NumberFormat("en-US");
function Trend({
  stats,
  metric,
}: {
  stats: Stats;
  metric: keyof typeof labels;
}) {
  const points = (stats.history ?? []).map((item) => item[metric]);
  const prior = points.at(-1);
  const values = [...points, stats[metric]].filter(Number.isFinite);
  if (values.length < 2) return null;
  const lo = Math.min(...values),
    hi = Math.max(...values);
  const change = prior > 0 ? ((stats[metric] - prior) * 100) / prior : null;
  const period = metric === "weekly" ? "last week" : "yesterday";
  return (
    <div className="trend">
      <svg
        viewBox="0 0 100 24"
        role="img"
        aria-label={
          labels[metric] + " snapshots, oldest first: " + values.join(", ")
        }
      >
        <polyline
          stroke="currentColor"
          strokeWidth="2"
          fill="none"
          points={values
            .map((v, i) =>
              [
                2 + (96 * i) / (values.length - 1),
                hi === lo ? 12 : 22 - (20 * (v - lo)) / (hi - lo),
              ].join(","),
            )
            .join(" ")}
        />
      </svg>
      {change != null && (
        <small>
          {change > 0 ? "+" : ""}
          {change.toFixed(1)}% vs {period}
        </small>
      )}
    </div>
  );
}
export const PublicStats = React.memo(function PublicStats({
  exporting,
}: {
  exporting: boolean;
}) {
  const [pending, wait] = useState(!local);
  const [updated, stamp] = useState("");
  const [compact, shorten] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    if (local) return;
    const receive = (event: CustomEvent<Stats & { preserveLive: boolean }>) => {
      if (!event.detail.preserveLive)
        stamp(
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        );
      setStats((previous) => ({
        ...event.detail,
        countries: event.detail.preserveLive
          ? previous?.countries
          : event.detail.countries,
      }));
    };
    window.addEventListener("wayframe:counts", receive);
    let id: string = crypto.randomUUID();
    try {
      id = localStorage.getItem("wayframe:visitor") || id;
      localStorage.setItem("wayframe:visitor", id);
    } catch {
      // With storage disabled, read aggregates without creating extra visitors.
      id = "";
    }
    let last = 0;
    const refresh = async () => {
      if (document.hidden || Date.now() - last < 10000) return;
      last = Date.now();
      if (id && (await request("visit", id).catch(() => false))) return;
      if (!(await request("stats").catch(() => false))) {
        setStats(
          (previous) => previous && { ...previous, countries: undefined },
        );
      }
    };
    void refresh().finally(() => wait(false));
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("wayframe:counts", receive);
    };
  }, []);
  if (!stats)
    return pending ? (
      <section
        className="public-stats pending"
        aria-label="Loading visitor counts"
      >
        {Object.values(labels).map((label) => (
          <div key={label}>
            <i />
            {label}
          </div>
        ))}
      </section>
    ) : null;
  return (
    <>
      <div className="stats-heading">
        <b>WayFrames activity</b>
        <button aria-pressed={compact} onClick={() => shorten(!compact)}>
          Compact numbers
        </button>
      </div>
      <section className="public-stats" aria-label="WayFrames activity">
        {(Object.keys(labels) as (keyof typeof labels)[]).map((k, i) => (
          <div key={k}>
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path
                d={
                  [
                    "M3 12h4l3-8 4 16 3-8h4",
                    "M4 6h16v14H4zM8 4v4m8-4v4M4 11h16m-12 4h2m4 0h2",
                    "M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18",
                    "M3 5h18v14H3zM10 9l5 3-5 3z",
                  ][i]
                }
              />
            </svg>
            {compact || exporting ? (
              <span aria-hidden="true">
                {compact
                  ? Intl.NumberFormat("en", {
                      notation: "compact",
                      maximumFractionDigits: 1,
                    }).format(stats[k])
                  : format.format(stats[k])}
              </span>
            ) : (
              <Count value={stats[k]} />
            )}
            <small>
              {labels[k]}
              <span className="count-readable"> {format.format(stats[k])}</span>
            </small>
            <Trend stats={stats} metric={k} />
          </div>
        ))}
      </section>
      <LiveVisitors
        updated={updated}
        exporting={exporting}
        countries={stats.countries}
        periods={stats.countryPeriods}
      />
    </>
  );
});
