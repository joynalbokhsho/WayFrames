import { TravelStats } from "./TravelStats";
import React, { useMemo, useRef, useState, useEffect } from "react";
import { analyze, yearly, dayLabel, cityKey } from "./insights";
import "./insights.css";

const formats = [
  { ratio: "9:16", title: "Portrait", size: "1080 × 1920", file: "Travel-Map" },
  {
    ratio: "16:9",
    title: "Landscape",
    size: "1920 × 1080",
    file: "Travel-Map-16x9",
  },
];

function MapDialog({ prepare, close }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [urls, setUrls] = useState<string[]>([]);
  const [error, setError] = useState(false);
  useEffect(() => {
    dialog.current.showModal();
    let cancelled = false;
    const previews: string[] = [];
    async function render() {
      for (const format of formats) {
        const blob = await prepare("Travel map " + format.ratio);
        if (cancelled) return;
        previews.push(URL.createObjectURL(blob));
      }
      setUrls(previews);
    }
    render().catch(() => {
      if (!cancelled) setError(true);
    });
    return () => {
      cancelled = true;
      previews.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);
  return (
    <dialog
      className="map-dialog"
      ref={dialog}
      aria-labelledby="map-title"
      onClose={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) dialog.current.close();
      }}
    >
      <div>
        <button
          className="map-close"
          aria-label="Close preview"
          onClick={() => dialog.current.close()}
        >
          ×
        </button>
        <h3 id="map-title">Download your travel map</h3>
        <small>
          Choose a format. Check your route for private places before sharing.
        </small>
        {!urls.length ? (
          <p role="status">
            {error
              ? "Could not create previews. Close and try again."
              : "Preparing both previews…"}
          </p>
        ) : (
          <div className="map-options">
            {formats.map(({ ratio, title, size, file }, i) => (
              <a
                key={ratio}
                href={urls[i]}
                download={"WayFrames-" + file + ".png"}
              >
                <img src={urls[i]} alt={title + " travel map preview"} />
                <b>
                  {title} · {ratio}
                </b>
                <small>{size} px</small>
                <span>Download PNG ↓</span>
              </a>
            ))}
          </div>
        )}
      </div>
    </dialog>
  );
}

function Activity({ s, dist, jump, disabled }) {
  const data = useMemo(() => {
    const dates = new Map<string, number>([[s.pts[0].date, 0], ...s.days]);
    const entries = [...dates.keys()].sort();
    const start = Date.parse(entries[0]),
      end = Date.parse(entries.at(-1));
    const values = Array.from(
      { length: 1 + Math.round((end - start) / 86400000) },
      (_, i) => new Date(start + 86400000 * i).toISOString().slice(0, 10),
    );
    return {
      dates,
      values,
      offset: (new Date(start).getUTCDay() + 6) % 7,
      max: Math.max(...dates.values()),
    };
  }, [s]);
  const [focus, setFocus] = useState(s.pts[0].date);
  return (
    <div className="ins-panel">
      <div className="travel-heading">
        <h3>Travel calendar</h3>
        <output>
          {dayLabel(focus)} ·{" "}
          {data.dates.has(focus) ? dist(data.dates.get(focus)) : "No records"}
        </output>
      </div>
      <div className="days-scroll">
        <div className="ins-days">
          {Array.from({ length: data.offset }, (_, i) => (
            <i key={i} />
          ))}
          {data.values.map((date) => {
            const km = data.dates.get(date);
            const label =
              dayLabel(date) + " · " + (km == null ? "No records" : dist(km));
            return (
              <button
                key={date}
                title={label}
                aria-label={label}
                disabled={disabled || km == null}
                style={{
                  background:
                    km == null
                      ? "transparent"
                      : "hsl(102 70% " +
                        (14 + 60 * Math.sqrt(km / data.max)) +
                        "%)",
                }}
                onFocus={() => setFocus(date)}
                onMouseEnter={() => setFocus(date)}
                onClick={() => {
                  setFocus(date);
                  jump(date);
                }}
              />
            );
          })}
        </div>
      </div>
      <small>
        Monday to Sunday, top to bottom. Brighter green means greater distance.
        Empty squares have no records. Select a day to replay it.
      </small>
    </div>
  );
}

function Atlas({ s, map, info, jump, disabled }) {
  const [mode, setMode] = useState("Density"),
    [month, setMonth] = useState(""),
    [zoom, setZoom] = useState(1),
    [pan, setPan] = useState([0, 0]),
    [focus, setFocus] = useState<any>(null);
  const canvas = useRef<HTMLCanvasElement>(null),
    drag = useRef(null);
  const months = useMemo(
    () => [...new Set<string>(s.pts.map((p) => p.date.slice(0, 7)))],
    [s],
  );
  const pts = useMemo(
    () => s.pts.filter((p) => p.date.startsWith(month)),
    [s, month],
  );
  useEffect(() => {
    const el = canvas.current,
      g = el.getContext("2d");
    const W = el.width,
      H = el.height;
    const scale =
      0.83 *
      zoom *
      Math.min(W / Math.max(0.0001, s.full.w), H / Math.max(0.0001, s.full.h));
    const x = (v) => (v - s.full.x) * scale + W / 2 + pan[0],
      y = (v) => (v - s.full.y) * scale + H / 2 + pan[1];
    g.fillStyle = "#0c211c";
    g.fillRect(0, 0, W, H);
    for (const t of map?.tiles || [])
      g.drawImage(t.img, x(t.x), y(t.y), scale / t.n + 0.5, scale / t.n + 0.5);
    g.fillStyle = mode === "Coverage" ? "#061716ca" : "#06171688";
    g.fillRect(0, 0, W, H);
    const bins = new Map<string, number>();
    g.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i],
        a = x(p.x),
        b = y(p.y);
      if (mode === "Routes") {
        if (!i || p.cut || pts[i - 1].date !== p.date) {
          g.strokeStyle = "#9cffc760";
          g.lineWidth = 2;
          g.stroke();
          g.beginPath();
          if (i && !p.cut) {
            g.moveTo(x(pts[i - 1].x), y(pts[i - 1].y));
            g.lineTo(a, b);
          } else g.moveTo(a, b);
        } else g.lineTo(a, b);
      } else if (a >= 0 && a < W && b >= 0 && b < H) {
        const id = Math.floor(a / 12) + ":" + Math.floor(b / 12);
        bins.set(id, (bins.get(id) || 0) + 1);
      }
    }
    if (mode === "Routes") {
      g.strokeStyle = "#9cffc774";
      g.lineWidth = 2;
      g.stroke();
    } else {
      const max = Math.max(1, ...bins.values());
      g.globalCompositeOperation = "lighter";
      for (const [key, n] of bins) {
        const [a, b] = key.split(":").map((t) => +t * 12 + 6);
        if (mode === "Coverage") {
          g.fillStyle = "#86f4ce8c";
          g.fillRect(a - 5, b - 5, 10, 10);
          continue;
        }
        const k = Math.log1p(n) / Math.log1p(max);
        const gradient = g.createRadialGradient(a, b, 0, a, b, 16 + 25 * k);
        gradient.addColorStop(0, k > 0.5 ? "#ff9931" : "#42e8a6");
        gradient.addColorStop(1, "#198d6b00");
        g.globalAlpha = 0.25 + 0.6 * k;
        g.fillStyle = gradient;
        g.fillRect(a - 42, b - 42, 84, 84);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = "source-over";
    }
    g.font = "bold 17px sans-serif";
    g.textAlign = "center";
    g.shadowColor = "#000";
    g.shadowBlur = 6;
    const labels = [];
    const visibleCities = new Set(pts.map(cityKey));
    for (const city of focus ? [focus] : info.cities.slice(0, 12)) {
      if (!visibleCities.has(city.key)) continue;
      const a = x(city.p.x),
        b = y(city.p.y);
      if (
        a < 0 ||
        a > W ||
        b < 0 ||
        b > H ||
        labels.some(([u, v]) => Math.abs(a - u) < 105 && Math.abs(b - v) < 42)
      )
        continue;
      labels.push([a, b]);
      g.fillStyle = focus ? "#ffda60" : "white";
      g.beginPath();
      g.arc(a, b, focus ? 10 : 4, 0, 7);
      g.fill();
      g.fillText(
        city.p.place.city,
        Math.max(54, Math.min(a, W - 54)),
        Math.max(20, b - 14),
        105,
      );
    }
  }, [s, map, pts, focus, zoom, pan, mode, info]);
  const reset = () => {
    setFocus(null);
    setPan([0, 0]);
    setZoom(1);
  };
  const [limit, expand] = useState(6);
  return (
    <>
      <div className="ins-grid">
        <div className="ins-panel">
          <div className="travel-heading">
            <h3>Travel heatmap</h3>
            <select
              aria-label="Map month"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                reset();
              }}
            >
              <option value="">Entire period</option>
              {months.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="ins-tools">
            {["Density", "Routes", "Coverage"].map((m) => (
              <button
                key={m}
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
              >
                {m}
              </button>
            ))}
          </div>
          <canvas
            className="heat"
            aria-label="Recorded locations, drag to pan"
            width="960"
            height="600"
            ref={canvas}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              drag.current = [e.clientX, e.clientY, ...pan];
            }}
            onPointerMove={(e) => {
              if (!drag.current) return;
              const [a, b, u, v] = drag.current;
              setPan([
                u + (960 * (e.clientX - a)) / e.currentTarget.clientWidth,
                v + (600 * (e.clientY - b)) / e.currentTarget.clientHeight,
              ]);
            }}
            onLostPointerCapture={() => (drag.current = null)}
          />
          <div className="ins-tools">
            <button
              aria-label="Zoom out"
              onClick={() => setZoom(Math.max(1, zoom / 1.6))}
            >
              −
            </button>
            <button
              aria-label="Zoom in"
              onClick={() => setZoom(Math.min(64, zoom * 1.6))}
            >
              +
            </button>
            <button onClick={reset}>Reset</button>
          </div>
          <small>
            {mode === "Density"
              ? "Brighter areas have more recorded points."
              : mode === "Routes"
                ? "Overlapping paths show repeated routes."
                : "Lit cells contain records. Dark areas may have missing data."}{" "}
            Satellite © EOX Sentinel-2 cloudless · CC BY 4.0
          </small>
        </div>
        <div className="ins-panel">
          <h3>Most recorded places</h3>
          <small>
            Nearby towns and cities by distinct day, including pass-throughs.
          </small>
          <div className="place-list">
            {info.cities.slice(0, limit).map((c) => (
              <button
                key={c.key}
                aria-pressed={focus === c}
                onClick={() => {
                  setMonth("");
                  setFocus(c);
                  setZoom(1);
                  setPan([0, 0]);
                }}
              >
                <span>
                  {c.p.place.city} · {c.p.place.code}
                </span>
                <span>{c.days.size} d</span>
                <i
                  style={{
                    width: (100 * c.days.size) / info.cities[0].days.size + "%",
                  }}
                />
              </button>
            ))}
          </div>
          {info.cities.length > 6 && (
            <button
              onClick={() => expand(limit === 6 ? info.cities.length : 6)}
            >
              {limit === 6 ? "Show all" : "Show fewer"}
            </button>
          )}
          {focus && (
            <div className="ins-focus">
              {focus.key}
              <br />
              {focus.nights} possible overnight stays
              <br />
              <button disabled={disabled} onClick={() => jump(focus.p.date)}>
                Replay {dayLabel(focus.p.date)} ↗
              </button>
            </div>
          )}
          {!info.cities.length && <small>No nearby city matches.</small>}
        </div>
      </div>
      <details>
        <summary>
          {info.countries.length}{" "}
          {info.countries.length === 1 ? "country" : "countries"} ·{" "}
          {info.districts.length} districts or counties · {info.cities.length}{" "}
          towns and cities
        </summary>
        <p>{info.countries.join(" · ")}</p>
        <small>{info.districts.join(" / ")}</small>
      </details>
      <small>
        Country boundaries from Natural Earth. Cities within 20 km and their
        districts are estimates from{" "}
        <a href="https://www.geonames.org/">GeoNames</a> via cities.json (
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>).
        Borders and sparsely covered areas may be inaccurate.
      </small>
    </>
  );
}

export const Insights = React.memo(function Insights({
  rows,
  history,
  s,
  map,
  miles,
  jump,
  disabled,
}: {
  rows: any[];
  history: any[];
  s: ReturnType<typeof import("./story").story>;
  map: any;
  miles: boolean;
  jump: (date: string) => void;
  disabled: boolean;
}) {
  const { years, first } = useMemo(
    () => yearly(rows, history),
    [rows, history],
  );
  const info = useMemo(() => analyze(s, first), [s, first]);
  const dist = (km: number) =>
    (km * (miles ? 0.621371 : 1)).toLocaleString("en-US", {
      maximumFractionDigits: 1,
    }) + (miles ? " mi" : " km");
  const [status, setStatus] = useState("");
  const [preview, setPreview] = useState(false);
  const prepare = async (kind: string) =>
    (await import("./report")).save(
      kind,
      s,
      info,
      dist,
      years,
      facts,
      miles,
      map,
    );
  const facts = [
    ["Longest continuous route", dist(info.longest)],
    [
      "Matched travel time",
      info.duration
        ? (info.duration / 36e5).toFixed(1) + " h"
        : "No activity labels",
    ],
    ["Around Earth", (s.km / 40075).toFixed(2) + "×"],
    ["Distance to the Moon", ((s.km / 384400) * 100).toFixed(2) + "%"],
    [
      "Longest place streak",
      info.stay ? info.stayCity + " · " + info.stay + " d" : "—",
    ],
    ["First recorded this period", info.newCities],
    [
      "Most places in a day",
      info.most ? info.most[1].size + " · " + dayLabel(info.most[0]) : "—",
    ],
    ["Possible overnight stays", info.overnights],
    [
      "Farthest from frequent area",
      dist(info.radius) +
        " · " +
        (info.far.place?.city || dayLabel(info.far.date)),
    ],
  ];
  return (
    <>
      <section
        className="report-downloads"
        aria-label="Travel report downloads"
      >
        <div className="ins-panel">
          <h3>Save your travel report</h3>
          <small>
            Download your travel map for Stories (1080 × 1920) or landscape
            screens (1920 × 1080). Review your routes and report details before
            sharing.
          </small>
          <div className="ins-tools">
            <button
              disabled={!map}
              aria-haspopup="dialog"
              onClick={() => {
                setStatus("");
                setPreview(true);
              }}
            >
              Travel map
            </button>
            {preview && (
              <MapDialog prepare={prepare} close={() => setPreview(false)} />
            )}
            {["Story", "Square", "Recap", "PDF", "CSV"].map((kind) => (
              <button
                key={kind}
                onClick={async () => {
                  setStatus("Preparing " + kind + "…");
                  try {
                    await prepare(kind);
                    setStatus(kind + " ready.");
                  } catch {
                    setStatus("Could not create the report. Please try again.");
                  }
                }}
              >
                {kind}
                {kind !== "PDF" && kind !== "CSV" ? " PNG" : ""} ↓
              </button>
            ))}
          </div>
          {status}
        </div>
      </section>
      <TravelStats
        journey={s}
        miles={miles}
        disabled={disabled}
        onJump={jump}
      />
      <section className="insights" aria-label="Personal travel insights">
        <Atlas {...{ s, map, info, jump, disabled }} />
        <Activity {...{ s, dist, jump, disabled }} />
        <div className="ins-grid">
          <div className="ins-panel">
            <h3>How you travelled</h3>
            {info.modes.map(([mode, km]) => (
              <div className="ins-mode" key={mode}>
                <div className="travel-heading">
                  <span>{mode}</span>
                  <span>
                    {dist(km)} · {Math.round((km / s.km) * 100)}%
                  </span>
                </div>
                <i style={{ width: (100 * km) / s.km + "%" }} />
              </div>
            ))}
            <small>
              Based on Timeline activity labels. Unmatched segments stay
              unclassified.
            </small>
          </div>
          <div className="ins-panel">
            <div className="eyebrow">TRAVEL PROFILE</div>
            <h3 className="ins-title">{info.badges[0][1]}</h3>
            {info.badges.map(([, name, reason]) => (
              <div className="ins-badge" key={String(name)}>
                ✦ {name}
                <small>{reason}</small>
              </div>
            ))}
          </div>
        </div>
        <dl>
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        <small>
          Time counts intervals matched to travel labels and may miss
          unclassified movement. A route ends at a recording gap or speed
          cutoff. Your frequent area is the grid cell seen on the most days.
          Overnight estimates require nearby records on consecutive dates at
          least four hours apart. New places are first seen in this period
          across your imported history.
        </small>
        <div className="ins-panel">
          <h3>{years.length > 1 ? "Year by year" : "Period summary"}</h3>
          <small>
            {dayLabel(rows[0].date)} – {dayLabel(rows.at(-1).date)}
          </small>
          <div className="ins-table">
            <table>
              <thead>
                <tr>
                  {[
                    "Year",
                    "Distance",
                    "Change",
                    "Active days",
                    "Cities & towns",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {years.map((y, i) => {
                  const prev = years[i - 1];
                  return (
                    <tr key={y.year}>
                      <td>{y.year}</td>
                      <td>{dist(y.km)}</td>
                      <td>
                        {prev && +prev.year + 1 === +y.year
                          ? ((y.km / prev.km - 1) * 100).toLocaleString(
                              "en-US",
                              {
                                signDisplay: "always",
                                maximumFractionDigits: 1,
                              },
                            ) + "%"
                          : "—"}
                      </td>
                      <td>{y.active}</td>
                      <td>{y.cities}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </>
  );
});
