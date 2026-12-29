import React, { useState, useMemo, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/montserrat";
import { demo, story, clamp } from "./story";
import { maps } from "./maps";
import { camera, draw, positionForDate } from "./render";
import { dimensions } from "./dimensions";
import "./style.css";

const sample = demo(),
  initial = {
    year: "2026",
    title: "My Travel Timeline 2026",
    handle: "",
    duration: 60,
    res: 1080,
    fps: 30,
    format: "MP4",
    ratio: "9:16",
    pace: "Reference",
    style: "Satellite",
    camera: "Follow",
    pointX: 50,
    pointY: 50,
    color: "Multi",
    weight: 1,
    glow: 1,
    history: true,
    labels: true,
    dates: true,
    distance: true,
    miles: false,
    outro: true,
    from: "",
    to: "",
  };
const origin = { x: 0, y: 0, z: 1 };
function App() {
  const [buffering, buffer] = useState(false);
  const [rows, setRows] = useState<any[]>(null),
    [o, set] = useState(initial),
    [notice, msg] = useState(""),
    [busy, loading] = useState(false),
    [map, tiles] = useState(null),
    [loaded, load] = useState(0),
    [pct, render] = useState(-1),
    [play, toggle] = useState(true),
    [pos, seek] = useState(0),
    [speed, rate] = useState(1),
    [view, move] = useState(origin),
    [ios, phone] = useState(false),
    [retry, again] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null),
    abort = useRef<AbortController>(null),
    drag = useRef(null),
    at = useRef(0);
  const years = useMemo(
    () =>
      Array.from(new Set<string>((rows || []).map((r) => r.date.slice(0, 4))))
        .sort()
        .reverse(),
    [rows],
  );
  const s = useMemo(() => {
    try {
      return story(
        !rows
          ? sample
          : rows.filter(
              (p) =>
                o.year === "All time" ||
                (o.year === "Custom"
                  ? p.date >= o.from && p.date <= o.to
                  : p.date.startsWith(o.year)),
            ),
      );
    } catch {
      return null;
    }
  }, [rows, o.year, o.from, o.to]);
  const jump = (v) => {
    at.current = v;
    seek(v);
  };
  useEffect(() => {
    const c = new AbortController();
    tiles(null);
    load(0);
    jump(rows ? 0 : 0.12);
    move(origin);
    if (s)
      maps(s.full, load, c.signal, s.pts[0]).then((m) => {
        if (!c.signal.aborted) tiles(m);
      });
    return () => c.abort();
  }, [s, retry]);
  useEffect(() => {
    if (!s || !canvas.current) return;
    buffer(false);
    let lastPreload = -Infinity,
      disposed = false,
      fetching = false;
    let id,
      last = performance.now();
    const tick = (now) => {
      if (
        play &&
        map &&
        pct < 0 &&
        map.detail.complete(camera(canvas.current, s, o, at.current, view))
      ) {
        const v =
          at.current +
          (clamp((now - last) / 1000, 0, 0.15) * speed) /
            (rows ? Math.max(5, o.duration) : 23);
        jump(v > 1 ? 0 : v);
      }
      last = now;

      if (map && pct < 0) {
        const frame = camera(canvas.current, s, o, at.current, view);

        const missing = !map.detail.complete(frame);
        buffer(missing);
        if (!fetching && (missing || (play && now - lastPreload > 300))) {
          lastPreload = now;
          fetching = true;
          const frames = [frame];
          if (play)
            for (const dt of [0.15, 0.35, 0.65, 1])
              frames.push(
                camera(
                  canvas.current,
                  s,
                  o,
                  Math.min(
                    1,
                    at.current +
                      (dt * speed) / (rows ? Math.max(5, o.duration) : 23),
                  ),
                  view,
                ),
              );
          map.detail
            .load(frames)
            .then(() => {
              if (!disposed && !play) buffer(false);
              if (!disposed && !play)
                draw(canvas.current, s, map, o, at.current, view);
            })
            .catch((e) => {
              if (!disposed) {
                msg(e.message);
                buffer(false);
                if (play) toggle(false);
              }
            })
            .finally(() => (fetching = false));
        }
      }
      if (
        !map ||
        map.detail.complete(camera(canvas.current, s, o, at.current, view))
      )
        draw(canvas.current, s, map, o, at.current, view);
      if (play && map && pct < 0) id = requestAnimationFrame(tick);
    };
    tick(last);
    return () => {
      disposed = true;
      cancelAnimationFrame(id);
    };
  }, [s, map, o, view, play, speed, pct < 0, play ? 0 : pos]);
  function read(files) {
    if (!files?.length || busy) return;
    loading(true);
    msg("");
    const w = new Worker(new URL("./import.ts", import.meta.url), {
      type: "module",
    });
    const finish = () => {
      w.terminate();
      loading(false);
    };
    w.onerror = () => {
      finish();
      msg("Could not open this export. Try a smaller file.");
    };
    w.onmessage = ({ data }) => {
      finish();
      if (data.error) return msg(data.error);
      const dates = data.map((r) => r.date).sort(),
        year = dates.at(-1).slice(0, 4);
      set({
        ...initial,
        year,
        title: "My Travel Timeline " + year,
        from: dates[0],
        to: dates.at(-1),
      });
      setRows(data);
      toggle(true);
    };
    w.postMessage(Array.from(files));
  }
  const change = (key, v) => {
    set((old) => ({ ...old, [key]: v }));
    msg("");
  };
  const select = (key, label, list) => (
    <label>
      {label}
      <select
        value={o[key]}
        onChange={(e) =>
          change(
            key,
            typeof o[key] === "number"
              ? Number(e.target.value)
              : e.target.value,
          )
        }
      >
        {list.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
    </label>
  );
  const check = (key, label) => (
    <label className="check">
      <input
        type="checkbox"
        checked={o[key]}
        onChange={(e) => change(key, e.target.checked)}
      />
      {label}
    </label>
  );
  async function download() {
    toggle(false);
    render(0);
    msg("");
    abort.current = new AbortController();
    try {
      const ext = await (
        await import("./export")
      ).encode(s, map, o, render, abort.current.signal);
      msg(ext.toUpperCase() + " ready. Check your saved files.");
    } catch (e) {
      msg(e.message);
    } finally {
      render(-1);
    }
  }
  const [w, h] = dimensions(o, 540),
    sec = Math.floor(pos * (rows ? Math.max(5, o.duration) : 23));
  return (
    <>
      <header>
        <strong>
          <i>⌁</i> Wayframe
        </strong>
        {rows ? (
          <button
            disabled={pct >= 0}
            onClick={() => {
              setRows(null);
              set(initial);
              msg("");
              toggle(true);
              rate(1);
            }}
          >
            Start over ↺
          </button>
        ) : (
          <a href="#guide">How to export</a>
        )}
      </header>
      <main id="app">
        <section>
          {!rows ? (
            <>
              <div className="eyebrow">
                GOOGLE TIMELINE &nbsp; / &nbsp; FILM STUDIO
              </div>
              <h1>
                Every mile,
                <br />
                <em>in motion.</em>
              </h1>
              <p>
                Turn your Google Maps Timeline into a travel film. Pick a year,
                follow your routes and save the video.
              </p>
              <label
                className="drop"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  read(e.dataTransfer.files);
                }}
              >
                <div className="filemark">.json</div>
                <span className="primary">
                  <svg
                    width="23"
                    height="23"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.3"
                  >
                    <path d="M12 16V3m-6 6 6-6 6 6M3 14v6h18v-6" />
                  </svg>
                  {busy ? "Reading timeline…" : "Choose Timeline file"}
                </span>
                <input
                  aria-label="Choose Timeline file"
                  type="file"
                  disabled={busy}
                  accept=".json"
                  multiple
                  onChange={(e) => {
                    read(e.target.files);
                    e.target.value = "";
                  }}
                />
                or drop the .json here
              </label>
              <p className="small">
                No file yet? <a href="#guide">See how to export it</a>
              </p>
              <aside>
                <svg
                  width="31"
                  height="38"
                  viewBox="0 0 30 38"
                  fill="none"
                  stroke="#ffdf32"
                  strokeWidth="3"
                >
                  <rect x="3" y="16" width="24" height="19" rx="4" />
                  <path d="M8 16V9a7 7 0 0 1 14 0v7M15 23v5" />
                </svg>
                <div>
                  <b>Your file stays on your device</b>
                  <br />
                  Map services see the areas shown.{" "}
                  <a href="#privacy">How it works</a>
                </div>
              </aside>
            </>
          ) : (
            <>
              <div className="eyebrow">FILM STUDIO</div>
              <h2>Edit your journey</h2>
              <fieldset disabled={pct >= 0}>
                <b>Travel period</b>
                <div className="tabs">
                  {[...years, "All time", "Custom"].map((y) => (
                    <button
                      key={y}
                      aria-pressed={o.year === y}
                      onClick={() => {
                        set({
                          ...o,
                          year: y,
                          title:
                            "My Travel Timeline" +
                            (years.includes(y) ? " " + y : ""),
                        });
                        msg("");
                      }}
                    >
                      {y}
                    </button>
                  ))}
                </div>
                {o.year === "Custom" && (
                  <div className="grid">
                    {["from", "to"].map((k) => (
                      <label key={k}>
                        {k}
                        <input
                          type="date"
                          value={o[k]}
                          onChange={(e) => change(k, e.target.value)}
                        />
                      </label>
                    ))}
                  </div>
                )}
                {s ? (
                  <p className="stats">
                    {Math.round(
                      s.km * (o.miles ? 0.621371 : 1),
                    ).toLocaleString()}{" "}
                    {o.miles ? "mi" : "km"} · {s.active} days on the move ·{" "}
                    {s.pts.length.toLocaleString()} points
                  </p>
                ) : (
                  <p>
                    No usable routes in this period. Select a wider date range.
                  </p>
                )}
                <label>
                  Video title
                  <input
                    value={o.title}
                    maxLength={64}
                    onChange={(e) => change("title", e.target.value)}
                  />
                </label>
                <label>
                  Instagram username (optional)
                  <input
                    value={o.handle}
                    placeholder="@username"
                    maxLength={32}
                    onChange={(e) => change("handle", e.target.value)}
                  />
                </label>
                <div className="grid">
                  <label>
                    Seconds · 5–1,000
                    <input
                      type="number"
                      min="5"
                      max="1000"
                      value={o.duration || ""}
                      onChange={(e) =>
                        change(
                          "duration",
                          Math.min(1000, Math.max(0, +e.target.value)),
                        )
                      }
                      onBlur={() => change("duration", Math.max(5, o.duration))}
                    />
                  </label>
                  {select("ratio", "Aspect ratio", [
                    "9:16",
                    "16:9",
                    "1:1",
                    "4:5",
                  ])}
                </div>
                <details>
                  <summary>Map and video settings</summary>
                  <div className="grid">
                    {select("pace", "Pacing", ["Reference", "Even"])}
                    {select("style", "Map", ["Satellite", "Dark", "Light"])}
                    {select("camera", "Camera", [
                      "Follow",
                      "Centered",
                      "Custom",
                      "Overview",
                    ])}
                    {select("color", "Route", [
                      "Multi",
                      "Lime",
                      "Cyan",
                      "Gold",
                      "Orange",
                      "Pink",
                    ])}
                    {o.camera === "Custom" && (
                      <div style={{ gridColumn: "1 / -1" }}>
                        <b>Camera position</b>
                        <small>
                          Drag the preview or use these sliders to place the
                          moving point in your video.
                        </small>
                        <label>
                          Horizontal · {o.pointX}%
                          <input
                            type="range"
                            min={10}
                            max={90}
                            value={o.pointX}
                            onChange={(e) => change("pointX", +e.target.value)}
                          />
                        </label>
                        <label>
                          Vertical · {o.pointY}%
                          <input
                            type="range"
                            min={32}
                            max={78}
                            value={o.pointY}
                            onChange={(e) => change("pointY", +e.target.value)}
                          />
                        </label>
                      </div>
                    )}
                    {select("weight", "Line width", [0.5, 1, 2, 3])}
                    {select("glow", "Glow", [0, 0.5, 1, 2])}
                    {select("res", "Resolution", [720, 1080])}
                    {select("fps", "FPS", [24, 30, 60])}
                    {select("format", "Video", ["MP4", "WebM"])}
                    {check("history", "Past routes")}
                    {check("labels", "Place names")}
                    {check("distance", "Distance")}
                    {check("dates", "Date")}
                    {check("miles", "Use miles")}
                    {check("outro", "Social outro")}
                  </div>
                </details>
                <button
                  className="primary"
                  disabled={!map?.tiles.length || !s || o.duration < 5}
                  onClick={download}
                >
                  {pct >= 0
                    ? "Rendering " + Math.round(pct * 100) + "%"
                    : "Download video ↓"}
                </button>
                <small>
                  MP4 falls back to WebM if needed. Review private places before
                  sharing. Export uses your selected camera mode.
                </small>
              </fieldset>
              {pct >= 0 && (
                <button onClick={() => abort.current.abort()}>
                  Cancel export
                </button>
              )}
            </>
          )}
          <div role="status">{notice}</div>
        </section>
        <section className="preview">
          {s && (
            <>
              <div className="frame" style={{ aspectRatio: w + "/" + h }}>
                <canvas
                  width={w}
                  height={h}
                  ref={canvas}
                  onPointerDown={(e) => {
                    if (!rows || o.camera === "Centered" || pct >= 0) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    drag.current = [
                      e.clientX,
                      e.clientY,
                      view,
                      o.pointX,
                      o.pointY,
                    ];
                  }}
                  onPointerUp={() => (drag.current = null)}
                  onPointerCancel={() => (drag.current = null)}
                  onPointerMove={(e) => {
                    if (drag.current) {
                      const [x, y, v, startX, startY] = drag.current;
                      toggle(false);
                      if (o.camera === "Custom") {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pointX = clamp(
                          Math.round(
                            startX + (100 * (e.clientX - x)) / rect.width,
                          ),
                          10,
                          90,
                        );
                        const pointY = clamp(
                          Math.round(
                            startY + (100 * (e.clientY - y)) / rect.height,
                          ),
                          32,
                          78,
                        );
                        set((old) => ({ ...old, pointX, pointY }));
                        return;
                      }
                      move({
                        ...v,
                        x: v.x + (e.clientX - x) / e.currentTarget.clientWidth,
                        y: v.y + (e.clientY - y) / e.currentTarget.clientHeight,
                      });
                    }
                  }}
                />
                {buffering && map && (
                  <div className="loading">Loading satellite detail…</div>
                )}{" "}
                {!map && (
                  <div className="loading">
                    Loading map <progress value={loaded} />
                  </div>
                )}
              </div>
              {map && (map.failed > 0 || !map.tiles.length) && (
                <button onClick={() => again(retry + 1)}>
                  {map.tiles.length
                    ? "Some map details missing"
                    : "Map unavailable"}{" "}
                  · Retry
                </button>
              )}
              <div className="controls">
                <button
                  aria-label={play ? "Pause" : "Play"}
                  onClick={() => toggle(!play)}
                >
                  {play ? "Ⅱ" : "▶"}
                </button>
                <input
                  aria-label="Seek"
                  type="range"
                  min="0"
                  max="1"
                  step=".001"
                  value={pos}
                  onChange={(e) => {
                    toggle(false);
                    jump(+e.target.value);
                  }}
                />
                <b>
                  {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}
                </b>
              </div>
              {rows ? (
                <div className="tabs">
                  <button
                    onClick={() =>
                      move({ ...view, z: clamp(view.z * 1.5, 0.5, 8) })
                    }
                  >
                    ＋
                  </button>
                  <button
                    onClick={() =>
                      move({ ...view, z: clamp(view.z / 1.5, 0.5, 8) })
                    }
                  >
                    −
                  </button>
                  <button
                    disabled={pct >= 0}
                    onClick={() => {
                      move(origin);
                      if (o.camera === "Custom")
                        set((old) => ({ ...old, pointX: 50, pointY: 50 }));
                    }}
                  >
                    Reset
                  </button>
                  <button onClick={() => rate(speed === 2 ? 0.5 : speed * 2)}>
                    {speed}×
                  </button>
                  <button onClick={() => canvas.current.requestFullscreen?.()}>
                    Full screen
                  </button>
                  <label className="date">
                    Jump to date{" "}
                    <input
                      type="date"
                      min={s.pts[0].date}
                      max={s.pts.at(-1).date}
                      key={o.year}
                      onChange={(e) => {
                        if (e.target.value) {
                          toggle(false);
                          jump(positionForDate(s, o, e.target.value));
                        }
                      }}
                    />
                  </label>
                </div>
              ) : (
                <small>LISBON / DEMO FILM</small>
              )}
            </>
          )}
        </section>
      </main>
      <article id="guide">
        <h2>How to export your Timeline</h2>
        <p>Use the phone where you record your travels.</p>
        <div className="tabs">
          <button aria-pressed={!ios} onClick={() => phone(false)}>
            Android
          </button>
          <button aria-pressed={ios} onClick={() => phone(true)}>
            iPhone
          </button>
        </div>
        <ol>
          {(ios
            ? [
                "Open Google Maps and tap your profile picture.",
                "Choose Settings, then Personal content.",
                "Tap Export Timeline data and save the JSON to Files.",
              ]
            : [
                "Open Settings and choose Location.",
                "Tap Location services, then Timeline.",
                "Choose Export Timeline data and save the JSON file.",
              ]
          ).map((step, i) => (
            <li key={i}>
              <svg
                width="82"
                height="105"
                viewBox="0 0 82 105"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              >
                <rect
                  x="10"
                  y="2"
                  width="62"
                  height="100"
                  rx="11"
                  fill="white"
                />
                <path d="M34 10h14M34 95h14" />
                <rect
                  x="16"
                  y={24 + 18 * i}
                  width="50"
                  height="16"
                  rx="5"
                  fill="#ffdf32"
                  stroke="none"
                />
                {[0, 1, 2].map((j) => (
                  <path key={j} d={"M23 " + (32 + 18 * j) + "h2m7 0h23"} />
                ))}
              </svg>
              <b>{i + 1}</b>
              {step}
            </li>
          ))}
        </ol>
        <a href="#app">I have my file ↑</a>
      </article>
      <article id="privacy">
        <h2>Your location history stays with you</h2>
        <p>
          We read your file and render video in this tab. No account or file
          upload is required. EOX and OpenFreeMap receive requests for the map
          areas shown, which can reveal approximate locations. Your export may
          contain sensitive routes.
        </p>
        <details>
          <summary>Which files work?</summary>Choose a phone Timeline JSON,
          Records.json or monthly Takeout files. Format support varies. Distance
          estimates use recorded paths and omit some gaps and GPS jumps.
        </details>
        <details>
          <summary>How do I save a video?</summary>Choose a year and select
          Download video. Keep this tab open while it renders. For large exports
          try desktop Chrome or Edge.
        </details>
      </article>
      <footer>
        Satellite imagery ©{" "}
        <a href="https://cloudless.eox.at/">EOX Sentinel-2 cloudless</a>{" "}
        (modified Copernicus Sentinel data 2016, colours changed),{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
        Labels ©{" "}
        <a href="https://openstreetmap.org/copyright">
          OpenStreetMap contributors
        </a>
        , <a href="https://openmaptiles.org/">OpenMapTiles</a>,{" "}
        <a href="https://openfreemap.org/">OpenFreeMap</a>. Independent of
        Google and Instagram.
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
