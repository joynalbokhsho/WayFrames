import React, { useEffect, useRef, useState } from "react";
import { feature } from "topojson-client";
import atlasUrl from "world-atlas/countries-50m.json?url";
import codes from "i18n-iso-countries/codes.json";
import { Count } from "./Count";
import "./live.css";
import { screen } from "./Polish";

const flags = import.meta.glob<string>(
  "../node_modules/flag-icons/flags/4x3/*.svg",
  {
    eager: true,
    query: "?url&no-inline",
    import: "default",
  },
);
const names = new Intl.DisplayNames(["en"], { type: "region" });
const format = new Intl.NumberFormat("en-US");
type Point = [number, number];
type Countries = Record<string, number>;

function drawWorld(canvas: HTMLCanvasElement, atlas: any) {
  const ctx = canvas.getContext("2d")!;
  const positions = new Map<string, Point>();
  const iso = new Map(codes.map((row) => [Number(row[2]), row[0]]));
  const land = new Path2D();
  for (const f of feature(atlas, atlas.objects.countries).features) {
    const code =
      iso.get(Number(f.id)) ?? (f.properties.name === "Kosovo" ? "XK" : "");
    const { type, coordinates } = f.geometry;
    let largest = 0;
    for (const [ring] of type === "Polygon" ? [coordinates] : coordinates) {
      let left = 360,
        right = 0,
        top = 180,
        bottom = 0;
      const shape = new Path2D();
      for (const [lon, lat] of ring) {
        const x = 180 + lon,
          y = 86 - lat;
        shape.lineTo(x, y);
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
      shape.closePath();
      land.addPath(shape);
      // Pick an interior point near the center of the largest mainland.
      const area = (right - left) * (bottom - top);
      if (!code || area <= largest) continue;
      largest = area;
      const x = (left + right) / 2,
        y = (top + bottom) / 2;
      let nearest = Infinity;
      for (let i = -6; i <= 6; i++)
        for (let j = -6; j <= 6; j++) {
          if (i * i + j * j >= nearest) continue;
          const px = x + (i * (right - left)) / 13,
            py = y + (j * (bottom - top)) / 13;
          if (ctx.isPointInPath(shape, px, py)) {
            nearest = i * i + j * j;
            positions.set(code, [px / 3.6, py / 1.5]);
          }
        }
    }
  }
  ctx.scale(4, 4);
  ctx.fillStyle = "#1e3933";
  ctx.fill(land);
  ctx.clip(land);
  ctx.fillStyle = "#558778";
  ctx.beginPath();
  for (let y = 1; y < 150; y += 2.2)
    for (let x = 1; x < 360; x += 2.2) {
      ctx.moveTo(x + 0.72, y);
      ctx.arc(x, y, 0.72, 0, 2 * Math.PI);
    }
  ctx.fill();
  return positions;
}

const ranges = {
  realtime: "Realtime",
  today: "Today",
  weekly: "This week",
  total: "All time",
};
type Range = keyof typeof ranges;
export type CountryPeriods = Record<Exclude<Range, "realtime">, Countries>;

export function LiveVisitors({
  countries,
  updated,
  exporting,
  periods,
}: {
  updated: string;
  exporting: boolean;
  countries?: Countries;
  periods?: CountryPeriods;
}) {
  const world = useRef<HTMLElement>(null);
  const previous = useRef<{ range: Range; data: Countries }>(null);
  const [range, setRange] = useState<Range>("realtime");
  const canvas = useRef<HTMLCanvasElement>(null);
  const [positions, setPositions] = useState<Map<string, Point>>();
  const [expanded, setExpanded] = useState(false);
  const [selected, select] = useState("");
  const [failed, setFailed] = useState(false);
  const realtime = range === "realtime";
  const data = range === "realtime" ? countries : periods?.[range];
  const ready = !!(countries || periods);
  useEffect(() => {
    const node = canvas.current;
    if (!node || !ready) return;
    setFailed(false);
    const controller = new AbortController();
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        fetch(atlasUrl, { signal: controller.signal })
          .then((r) => r.json())
          .then((atlas) => {
            if (!controller.signal.aborted)
              setPositions(drawWorld(node, atlas));
          })
          .catch(() => {
            if (!controller.signal.aborted) setFailed(true);
          });
      },
      { rootMargin: "400px" },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      controller.abort();
    };
  }, [ready]);
  useEffect(() => {
    previous.current = { range, data };
  }, [range, data]);
  if (!ready) return null;
  const rows = Object.entries(data ?? {}).sort(
    ([a, x], [b, y]) =>
      Number(a === "ZZ") - Number(b === "ZZ") || y - x || a.localeCompare(b),
  );
  const countryCount = rows.filter(([code]) => code !== "ZZ").length;
  const total = rows.reduce((sum, [, n]) => sum + n, 0);
  const label = (code: string) =>
    code === "ZZ" ? "Unknown" : (names.of(code) ?? code);
  const active = data?.[selected]
    ? selected
    : rows.find(([code]) => code !== "ZZ")?.[0];
  return (
    <section
      ref={world}
      className="live-world"
      aria-label="Visitors by country"
    >
      <div className="live-heading">
        <div>
          <small>
            {realtime && data ? (
              <>
                <i /> LIVE · LAST 30 MINUTES
              </>
            ) : (
              "VISITORS · " + ranges[range].toUpperCase()
            )}
          </small>
          <h2>{realtime ? "Live around the world" : "Visitors by country"}</h2>
        </div>
        <div
          className="live-number"
          role="status"
          aria-label={
            ranges[range] +
            ": " +
            (data ? format.format(total) + " visitors" : "Unavailable")
          }
        >
          {data ? (
            exporting ? (
              format.format(total)
            ) : (
              <Count value={total} />
            )
          ) : (
            <span>—</span>
          )}{" "}
          <span>{total === 1 ? "visitor" : "visitors"}</span>
        </div>
      </div>
      <div className="country-periods" role="group" aria-label="Visitor period">
        {(Object.keys(ranges) as Range[]).map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={range === key}
            onClick={() => {
              setRange(key);
              select("");
              setExpanded(false);
            }}
          >
            {ranges[key]}
          </button>
        ))}
      </div>
      <div className="map-meta">
        <span>
          {data && (
            <>
              {countryCount} {countryCount === 1 ? "country" : "countries"} ·
              Updated {updated}
            </>
          )}
        </span>
        <button onClick={() => screen(world.current)}>
          <span className="screen-open">Expand map</span>
          <span className="screen-close">Exit full screen</span>
        </button>
      </div>
      <div className="live-layout">
        <div>
          <div className="live-map" hidden={failed}>
            <canvas ref={canvas} width="1440" height="600" />
            {rows.map(([code, n]) => {
              const pos = positions?.get(code);
              if (!pos) return null;
              return (
                <i
                  key={range + code + n}
                  role="button"
                  tabIndex={0}
                  aria-label={label(code) + ", " + n + " visitors"}
                  aria-pressed={active === code}
                  onMouseEnter={() => select(code)}
                  onFocus={() => select(code)}
                  onClick={() => {
                    select(code);
                    if (!expanded && rows.findIndex(([c]) => c === code) >= 5)
                      setExpanded(true);
                    requestAnimationFrame(() => {
                      const list = world.current?.querySelector(".live-list");
                      const item = list?.querySelector<HTMLElement>(
                        '[aria-pressed="true"]',
                      );
                      if (item && list.scrollHeight > list.clientHeight)
                        list.scrollTop +=
                          item.getBoundingClientRect().top -
                          list.getBoundingClientRect().top -
                          list.clientHeight / 2 +
                          item.clientHeight / 2;
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      e.currentTarget.click();
                    }
                  }}
                  className={
                    (code === active ? "lit" : "") +
                    (previous.current?.range === range &&
                    previous.current.data &&
                    (previous.current.data[code] ?? 0) < n
                      ? " increased"
                      : "")
                  }
                  style={{
                    left: pos[0] + "%",
                    top: pos[1] + "%",
                    width: 7 + 8 * Math.sqrt(n / total),
                  }}
                />
              );
            })}
          </div>
          <p>
            {active && (
              <strong key={range + active} className="map-focus">
                {label(active)} · {format.format(data[active])} ·{" "}
                {Math.round((100 * data[active]) / total)}%
              </strong>
            )}
            {failed ? "Map unavailable. " : ""}
            {realtime
              ? "Approximate countries by network location · Updated every minute"
              : "First known network country per browser." +
                (range === "weekly" ? " Weeks start on Monday." : "") +
                (data?.ZZ
                  ? " Unknown includes visits before country tracking began."
                  : "")}
          </p>
        </div>
        <div className="live-list" key={range}>
          {!data ? (
            <p>Country counts are temporarily unavailable.</p>
          ) : (
            !total && (
              <p>
                {realtime
                  ? "No active visitors in the last 30 minutes."
                  : "No visitors in this period."}
              </p>
            )
          )}
          {(expanded ? rows : rows.slice(0, 5)).map(([code, n]) => {
            const flag =
              flags[
                "../node_modules/flag-icons/flags/4x3/" +
                  code.toLowerCase() +
                  ".svg"
              ];
            const pct = (n * 100) / total;
            return (
              <button
                key={code}
                type="button"
                onMouseEnter={() => select(code)}
                onFocus={() => select(code)}
                aria-pressed={active === code}
                onClick={() => select(code)}
              >
                {flag ? (
                  <img src={flag} alt="" loading="lazy" />
                ) : (
                  <span>—</span>
                )}
                <span>{label(code)}</span>
                <b>{format.format(n)}</b>
                <small>{pct < 1 ? "<1" : Math.round(pct)}%</small>
                <span className="live-track">
                  <i style={{ width: pct + "%" }} />
                </span>
              </button>
            );
          })}
          {rows.length > 5 && (
            <button
              type="button"
              className="live-more"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Show less" : "Show all (" + rows.length + ")"}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
