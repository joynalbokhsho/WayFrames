import { Insights } from "./TravelInsights";
import { analyticsEnabled, trackRender } from "./analytics";
import { PublicStats, recordRender } from "./PublicStats";
import { TimelineGuide } from "./TimelineGuide";
import { pruneTiles } from "./tileStore";
import {
  defaultTrack,
  tracks,
  loadMusic,
  rate as sampleRate,
  offset,
  level,
} from "./music";
import React, { useState, useMemo, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import "@fontsource-variable/montserrat";
import { demo } from "./bangladesh";
import { story, clamp } from "./story";
import { maps } from "./maps";
import { camera, draw, positionForDate } from "./render";
import { dimensions } from "./dimensions";
import "./style.css";
import "./polish.css";
import { Extras, Trust, FAQs, BadgeLinks, screen, clock } from "./Polish";

const sample = demo(),
  initial = {
    year: "2026",
    title: "My Travel Timeline 2026",
    handle: "",
    duration: 60,
    res: 1080,
    fps: 30,
    cache: true,
    format: "MP4",
    ratio: "9:16",
    pace: "Cinematic",
    style: "Satellite",
    camera: "Cinematic",
    cameraDetail: "Auto",
    pointX: 50,
    pointY: 50,
    color: "Multi",
    weight: 1,
    glow: 1,
    history: "All routes",
    counter: "Monthly",
    labels: true,
    dates: true,
    distance: true,
    miles: false,
    outro: true,
    music: true,
    track: defaultTrack,
    audioFile: null as File | null,
    placeOverlay: false,
    travelOverlay: false,
    milestones: false,
    recap: true,
    volume: 65,
    from: "",
    to: "",
  };
const origin = { x: 0, y: 0, z: 1 };

function ExportPanel({ report, pct, options, cancel }) {
  const percent = Math.round(pct * 100);
  const eta = report?.eta;
  const remaining =
    eta == null
      ? "Estimating time…"
      : eta >= 60
        ? "About " + Math.floor(eta / 60) + "m " + (eta % 60) + "s left"
        : "About " + Math.max(1, eta) + "s left";
  return (
    <div className="export-panel">
      <div className="export-heading">
        <svg
          className="export-orbit"
          width="42"
          height="42"
          viewBox="0 0 44 44"
          fill="none"
          stroke="currentColor"
          aria-hidden="true"
        >
          <circle cx="22" cy="22" r="20" opacity=".2" />
          <g>
            <path d="M2 22a20 20 0 0 1 20-20" strokeWidth="2" />
            <circle cx="22" cy="2" r="2" fill="currentColor" />
          </g>
          <path
            d="M15 29l5-15 10 10-15 5Z"
            transform="rotate(30 22 22)"
            fill="currentColor"
          />
        </svg>
        <div>
          <strong role="status">{report?.stage || "Starting export"}</strong>
          <span>{pct >= 0.99 ? "Finishing your file…" : remaining}</span>
        </div>
        <b>{percent}%</b>
      </div>
      <div
        className="export-track"
        role="progressbar"
        aria-label="Video export"
        aria-valuenow={percent}
      >
        <div style={{ width: pct * 100 + "%" }} />
      </div>
      <div className="export-metrics">
        <div>
          Map tiles
          <strong>
            {report?.tiles ?? 0} <span>/ {report?.required ?? "–"}</span>
          </strong>
        </div>
        <div>
          Cached<strong>{report?.hits ?? 0}</strong>
        </div>
        <div>
          Frames
          <strong>
            {(report?.required != null ? report.done : 0).toLocaleString(
              "en-US",
            )}{" "}
            <span>
              /{" "}
              {Math.round(options.duration * options.fps).toLocaleString(
                "en-US",
              )}
            </span>
          </strong>
        </div>
      </div>
      <div className="export-footer">
        <div>
          {options.res}p · {options.fps} fps
          <span>
            {report?.hardware
              ? "Hardware encoding requested"
              : "Automatic encoding"}
          </span>
        </div>
        <button onClick={cancel}>Cancel export</button>
      </div>
    </div>
  );
}
function App() {
  const [rows, setRows] = useState<any[]>(null),
    [o, set] = useState(initial),
    [notice, msg] = useState(""),
    [busy, loading] = useState(false),
    [map, tiles] = useState(null),
    [loaded, load] = useState(0),
    [report, setReport] = useState(null),
    [pct, render] = useState(-1),
    [wantsPlayback, toggle] = useState(true),
    [inView, setInView] = useState(false),
    [foreground, setForeground] = useState(
      () => !document.hidden && document.hasFocus(),
    ),
    [pos, seek] = useState(0),
    [speed, rate] = useState(1),
    [customView, move] = useState(origin),
    [muted, mute] = useState(false),
    [ios, phone] = useState(
      () =>
        /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1),
    ),
    [watchingGuide, setWatchingGuide] = useState(false),
    [retry, again] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null),
    abort = useRef<AbortController>(null),
    drag = useRef(null),
    at = useRef(0);
  // Visibility controls only the live preview. Export uses its own frame clock.
  const exporting = pct >= 0;
  const play =
    wantsPlayback && foreground && inView && !exporting && !watchingGuide;
  const view = o.camera === "Custom" ? customView : origin;
  const canDrag = !!rows && o.camera === "Custom" && pct < 0;
  const years = useMemo(
    () =>
      Array.from(new Set<string>((rows || []).map((r) => r.date.slice(0, 4))))
        .sort()
        .reverse(),
    [rows],
  );
  const periodRows = useMemo(() => {
    if (!rows) return sample;
    if (o.year === "All time") return rows;
    return rows.filter((p) =>
      o.year === "Custom"
        ? p.date >= o.from && p.date <= o.to
        : p.date.startsWith(o.year),
    );
  }, [rows, o.year, o.from, o.to]);
  const s = useMemo(() => {
    try {
      return story(periodRows);
    } catch {
      return null;
    }
  }, [periodRows]);

  const hasPreview = !!s;
  useEffect(() => {
    const surface = canvas.current;
    if (!surface) {
      setInView(false);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.at(-1).isIntersecting;
      if (!visible) seek(at.current);
      setInView(visible);
    });
    observer.observe(surface);
    return () => observer.disconnect();
  }, [hasPreview]);

  const player = useRef<AudioContext>(null);
  const volumeNode = useRef<GainNode>(null);
  useEffect(() => {
    const pause = () => {
      // Stop the frame and audio effects before the browser freezes the page.
      flushSync(() => {
        seek(at.current);
        setForeground(false);
      });
    };
    const resume = () => {
      if (!document.hidden && document.hasFocus()) setForeground(true);
    };
    const visibilityChanged = () => {
      if (document.hidden) pause();
      else resume();
    };
    window.addEventListener("blur", pause);
    window.addEventListener("pagehide", pause);
    window.addEventListener("focus", resume);
    window.addEventListener("pageshow", resume);
    document.addEventListener("visibilitychange", visibilityChanged);
    setForeground(!document.hidden && document.hasFocus());
    return () => {
      window.removeEventListener("blur", pause);
      window.removeEventListener("pagehide", pause);
      window.removeEventListener("focus", resume);
      window.removeEventListener("pageshow", resume);
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, []);
  const [demoAudio, enableAudio] = useState(false);
  const [musicError, setMusicError] = useState("");
  useEffect(() => {
    const node = volumeNode.current;
    if (node)
      node.gain.setTargetAtTime(
        o.volume / 100,
        node.context.currentTime,
        0.015,
      );
  }, [o.volume]);
  useEffect(() => {
    setMusicError("");
    if (
      (!rows && !demoAudio) ||
      muted ||
      !o.music ||
      !play ||
      !map ||
      (o.track === "Custom" && !o.audioFile)
    )
      return;
    let stopped = false,
      timer,
      source: AudioBufferSourceNode;
    const duration = Math.max(5, o.duration);
    async function start() {
      const ctx = (player.current ??= new AudioContext());
      const output = (volumeNode.current = ctx.createGain());
      output.gain.value = o.volume / 100;
      output.connect(ctx.destination);
      const [music] = await Promise.all([loadMusic(o), ctx.resume()]);
      if (stopped) return;
      const n = music.channels[0].length;
      const buffer = ctx.createBuffer(music.channels.length, n, sampleRate);
      music.channels.forEach((channel, i) =>
        buffer.getChannelData(i).set(channel),
      );
      let origin = -Infinity;
      function sync() {
        if (stopped) return;
        const now = ctx.currentTime,
          t = at.current * duration;
        if (Math.abs((now - origin) * speed - t) < 0.22) return;
        origin = now - t / speed;
        source?.stop();
        source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        source.loopStart = music.start / sampleRate;
        source.playbackRate.value = speed;
        const fade = ctx.createGain();
        source.connect(fade).connect(output);
        fade.gain.setValueAtTime(level(t, duration), now);
        if (t < 0.5)
          fade.gain.linearRampToValueAtTime(1, now + (0.5 - t) / speed);
        if (t < duration - 1.6)
          fade.gain.setValueAtTime(1, now + (duration - 1.6 - t) / speed);
        fade.gain.linearRampToValueAtTime(0, now + (duration - t) / speed);
        source.start(
          now,
          offset(Math.floor(t * sampleRate), n, music.start) / sampleRate,
        );
      }
      sync();
      timer = setInterval(sync, 80);
    }
    start().catch(() => {
      if (!stopped)
        setMusicError(
          "Cannot play this soundtrack. Try another audio file or press Play again.",
        );
    });
    return () => {
      stopped = true;
      clearInterval(timer);
      source?.stop();
      volumeNode.current?.disconnect();
      volumeNode.current = null;
    };
  }, [
    rows,
    muted,
    demoAudio,
    o.music,
    o.track,
    o.audioFile,
    play,
    map,
    speed,
    o.duration,
  ]);
  const jump = React.useCallback((v) => {
    at.current = v;
    seek(v);
  }, []);
  const showTravelDay = React.useCallback(
    (date: string) => {
      toggle(false);
      jump(positionForDate(s, o, date));
      canvas.current?.scrollIntoView({ block: "center" });
    },
    [s, o, jump],
  );
  useEffect(() => {
    const c = new AbortController();
    tiles(null);
    load(0);
    jump(0);
    move(origin);
    if (s)
      maps(s.full, load, c.signal, s.pts[0]).then((m) => {
        if (!c.signal.aborted) tiles(m);
      });
    return () => c.abort();
  }, [s, retry]);
  useEffect(() => {
    if (!s || !canvas.current || exporting) return;

    const surface = canvas.current;
    let disposed = false,
      id = 0,
      last = performance.now(),
      next = last,
      preloadAt = -Infinity,
      reportAt = -Infinity;
    const duration = Math.max(5, o.duration);
    const interval = 1000 / 30;
    const paint = () => draw(surface, s, map, o, at.current, view, true);
    if (!play || !map) {
      paint();
      if (map) {
        const frame = camera(surface, s, o, at.current, view);
        if (!map.detail.complete(frame))
          map.detail
            .load([frame])
            .then(() => {
              if (!disposed) paint();
            })
            .catch(() => {
              if (!disposed)
                msg("Showing the base map. Detailed tiles are unavailable.");
            });
      }
      return () => {
        disposed = true;
      };
    }
    const tick = (now) => {
      id = requestAnimationFrame(tick);
      if (now + 1 < next) return;
      next += interval;
      if (next < now) next = now + interval;
      // Keep time independent of tile I/O. Skip late frames, never queue redraws.
      at.current =
        (at.current + (Math.max(0, now - last) * speed) / (1000 * duration)) %
        1;
      last = now;
      if (now - reportAt >= 100) {
        seek(at.current);
        reportAt = now;
      }
      if (now - preloadAt >= 200) {
        preloadAt = now;
        const frames = [];
        const horizon = map.detail.horizon();
        for (let i = 0; i <= Math.ceil(horizon * 3); i++) {
          const dt = i === 0 ? 0 : i === 1 ? 0.15 : (i - 1) / 3;
          const time = at.current + (dt * speed) / duration;
          if (time > 1) break;
          frames.push(camera(surface, s, o, time, view));
        }
        map.detail.preload(frames);
      }
      paint();
    };
    tick(last);
    return () => {
      disposed = true;
      cancelAnimationFrame(id);
    };
  }, [s, map, o, view, play, speed, exporting, play ? 0 : pos]);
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
    w.onmessage = async ({ data }) => {
      if (data.error) {
        finish();
        return msg(data.error);
      }
      try {
        const geo = new Worker(new URL("./geography.ts", import.meta.url), {
          type: "module",
        });
        try {
          const places = await new Promise<any[]>((resolve, reject) => {
            const timer = setTimeout(() => reject(Error()), 30000);
            geo.onmessage = (e) => {
              clearTimeout(timer);
              resolve(e.data);
            };
            geo.onerror = () => {
              clearTimeout(timer);
              reject(Error());
            };
            geo.postMessage(data.map((p) => [p.lat, p.lon]));
          });
          if (!places) throw Error();
          data.forEach((p, i) => (p.place = places[i]));
        } finally {
          geo.terminate();
        }
      } catch {
        msg("Place estimates unavailable. You can still use the editor.");
      }
      finish();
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
      toggle(!document.hidden && document.hasFocus());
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
    setReport(null);
    render(0);
    msg("");
    abort.current = new AbortController();
    try {
      const ext = await (
        await import("./export")
      ).encode(
        s,
        map,
        o,
        (p) => {
          setReport((prev) => (p.percent >= 0.99 ? { ...prev, ...p } : p));
          render(p.percent);
        },
        abort.current.signal,
      );
      trackRender();
      void recordRender().catch(() => {});
      msg(ext.toUpperCase() + " ready. Check your saved files.");
    } catch (e) {
      msg(e.message);
    } finally {
      render(-1);
    }
  }
  const [w, h] = dimensions(o, 540),
    sec = Math.floor(pos * Math.max(5, o.duration));
  return (
    <>
      <header id="top" data-exporting={exporting}>
        <strong>
          <i>⌁</i> WayFrames
        </strong>
        <nav className="top-links" aria-label="Project and social links">
          <a
            href="https://github.com/joynalbokhsho/WayFrames"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub
          </a>
          <a
            href="https://facebook.com/joynal.official"
            target="_blank"
            rel="noopener noreferrer"
          >
            Facebook
          </a>
          <a
            href="https://instagram.com/jo_jo.503"
            target="_blank"
            rel="noopener noreferrer"
          >
            Instagram
          </a>
        </nav>
        {rows ? (
          <button
            disabled={pct >= 0}
            onClick={() => {
              setRows(null);
              mute(false);
              enableAudio(false);
              jump(0);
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
      <main id="app" className={!rows ? "landing" : ""}>
        <section>
          {!rows ? (
            <>
              <div className="eyebrow">
                GOOGLE MAPS TIMELINE &nbsp; / &nbsp; VIDEO MAKER
              </div>
              <svg
                className="sky-route"
                viewBox="0 0 480 160"
                aria-hidden="true"
              >
                <path
                  d="M5 142 Q140 45 258 97 T466 14"
                  fill="none"
                  stroke="currentColor"
                  strokeDasharray="5 8"
                />
                <circle cx="466" cy="14" r="5" fill="currentColor" />
              </svg>
              <h1 className="hero-title">
                <span>Every mile,</span>
                <br />
                <em>in motion.</em>
              </h1>
              <p>
                Turn your Google Maps Timeline into a travel film. Pick a year,
                follow your routes and save the video.
              </p>
              <label
                className="drop"
                aria-busy={busy}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.add("hovering");
                }}
                onDragLeave={(e) =>
                  e.currentTarget.classList.remove("hovering")
                }
                onDrop={(e) => {
                  e.preventDefault();
                  e.currentTarget.classList.remove("hovering");
                  read(e.dataTransfer.files);
                }}
              >
                <div className="filemark">.json</div>
                <span className="primary" role="status">
                  {busy ? (
                    <span className="import-spinner" aria-hidden="true" />
                  ) : (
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
                  )}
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
                {busy ? (
                  <span className="import-route" aria-hidden="true">
                    <i />
                  </span>
                ) : (
                  "or drop the .json here"
                )}
              </label>
              <small className="formats">
                Timeline.json · Records.json · Monthly Takeout JSON
              </small>
              <div className="small export-help">
                <span>
                  No file yet? <a href="#guide">See how to export it</a>
                </span>
                <WatchGuideButton onWatch={() => setWatchingGuide(true)} />
                <button
                  className="try"
                  disabled={busy}
                  onClick={() => {
                    set({
                      ...initial,
                      from: sample[0].date,
                      to: sample.at(-1).date,
                    });
                    setRows(sample);
                    jump(0);
                    toggle(true);
                    msg("");
                    document.getElementById("app")?.scrollIntoView();
                  }}
                >
                  Try demo ↗
                </button>
              </div>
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
                  <a href="/privacy/" target="_blank" rel="noopener">
                    Privacy Policy
                  </a>
                </div>
              </aside>
            </>
          ) : (
            <>
              <div className="eyebrow">
                {rows === sample ? "DEMO · BANGLADESH" : "FILM STUDIO"}
              </div>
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
                {!s && (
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
                  <summary>Video insights</summary>
                  <small>
                    Optional overlays appear in your video. Review nearby places
                    before sharing.
                  </small>
                  {rows[0]?.place &&
                    check(
                      "placeOverlay",
                      "Nearby city, country and place counts",
                    )}
                  {check("travelOverlay", "Transport icon and activity")}
                  {check("milestones", "Distance milestones")}
                  {check("recap", "Final travel summary")}
                </details>
                {check("music", "Background music")}
                {o.music && (
                  <>
                    {select("track", "Soundtrack", [
                      ...Object.keys(tracks),
                      "Custom",
                    ])}
                    {o.track === "Custom" && (
                      <label>
                        Choose your own music
                        <input
                          type="file"
                          accept="audio/*"
                          onChange={(e) =>
                            change("audioFile", e.target.files?.[0] ?? null)
                          }
                        />
                        <small>
                          {o.audioFile?.name ||
                            "Choose an audio file you have permission to use."}{" "}
                          Audio stays on this device.
                        </small>
                      </label>
                    )}
                    {musicError && <small role="alert">{musicError}</small>}
                    <label>
                      Music volume · {o.volume}%
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={o.volume}
                        onChange={(e) =>
                          change("volume", Number(e.target.value))
                        }
                      />
                    </label>
                  </>
                )}
                <details>
                  <summary>Map and video settings</summary>
                  <div className="grid">
                    {select("pace", "Pacing", [
                      "Cinematic",
                      "Reference",
                      "Even",
                    ])}
                    {select("style", "Map", ["Satellite", "Dark", "Light"])}
                    {select("camera", "Camera", [
                      "Cinematic",
                      "Classic",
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
                    {o.camera === "Cinematic" && (
                      <div style={{ gridColumn: "1 / -1" }}>
                        {select("cameraDetail", "Camera detail", [
                          "Auto",
                          "Wide",
                          "Balanced",
                          "Close",
                          "Ultra close",
                        ])}
                        <small>
                          Auto follows more closely in longer films. Balanced
                          keeps the 60-second framing.
                        </small>
                      </div>
                    )}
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
                    <label style={{ gridColumn: "1 / -1" }}>
                      Export preset
                      <select
                        value={o.res + "-" + o.fps}
                        onChange={(e) => {
                          const [res, fps] = e.target.value
                            .split("-")
                            .map(Number);
                          set({ ...o, res, fps });
                        }}
                      >
                        {!["720-24", "1080-30", "1080-60"].includes(
                          o.res + "-" + o.fps,
                        ) && (
                          <option disabled value={o.res + "-" + o.fps}>
                            Custom
                          </option>
                        )}
                        <option value="720-24">Fast · 720p / 24 fps</option>
                        <option value="1080-30">
                          Balanced · 1080p / 30 fps
                        </option>
                        <option value="1080-60">
                          Maximum · 1080p / 60 fps
                        </option>
                      </select>
                    </label>
                    {select("res", "Resolution", [720, 1080])}
                    {select("fps", "FPS", [24, 30, 60])}
                    {select("format", "Video", ["MP4", "WebM"])}
                    {select("history", "Route history", [
                      "All routes",
                      "Current day",
                      "Last 7 days",
                      "Last 30 days",
                    ])}
                  </div>
                  {select("counter", "Bottom counter", [
                    "Daily",
                    "Weekly",
                    "Monthly",
                  ])}
                  <div className="grid settings-toggles">
                    {check("labels", "Place names")}
                    {check("dates", "Date")}
                    {check("distance", "Distance")}
                    {check("miles", "Use miles")}
                    {check("outro", "Social outro")}
                    {check("cache", "Cache export tiles")}
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={() =>
                        pruneTiles(true).then(
                          () => msg("Export tile cache cleared."),
                          () => msg("Storage unavailable."),
                        )
                      }
                    >
                      Clear export tile cache
                    </button>
                  </div>
                </details>

                {pct < 0 && (
                  <>
                    <button
                      className="primary"
                      disabled={
                        !map?.tiles.length ||
                        !s ||
                        o.duration < 5 ||
                        (o.music && o.track === "Custom" && !o.audioFile)
                      }
                      onClick={download}
                    >
                      Download video ↓
                    </button>
                    <small>
                      MP4 falls back to WebM if needed. Review private places
                      before sharing. Export uses your selected camera mode.
                    </small>
                  </>
                )}
              </fieldset>
            </>
          )}
          {pct >= 0 ? (
            <ExportPanel
              report={report}
              pct={pct}
              options={o}
              cancel={() => abort.current.abort()}
            />
          ) : (
            <div role="status">{notice}</div>
          )}
        </section>
        <section className="preview">
          {s && (
            <>
              <div
                className="frame"
                data-playing={play && !!map}
                style={{ aspectRatio: w + "/" + h }}
              >
                <canvas
                  width={w}
                  height={h}
                  ref={canvas}
                  className={canDrag ? "movable" : undefined}
                  onPointerDown={(e) => {
                    if (!canDrag || !e.isPrimary) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    drag.current = [e.clientX, e.clientY, o.pointX, o.pointY];
                  }}
                  onPointerUp={() => (drag.current = null)}
                  onPointerCancel={() => (drag.current = null)}
                  onPointerMove={(e) => {
                    if (canDrag && drag.current && e.isPrimary) {
                      const [x, y, startX, startY] = drag.current;
                      toggle(false);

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
                    }
                  }}
                />

                {!map && (
                  <div
                    className={"loading" + (!rows ? " poster" : "")}
                    role="status"
                  >
                    <span>
                      <i className="import-spinner" aria-hidden="true" />
                      Preparing map · {Math.round(loaded * 100)}%
                      <progress value={loaded} />
                    </span>
                    {!rows && (
                      <small>Sentinel-2 cloudless by EOX · CC BY 4.0</small>
                    )}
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
                  disabled={exporting}
                  onClick={() => {
                    seek(at.current);
                    toggle(!play);
                  }}
                >
                  {play ? "Ⅱ" : "▶"}
                </button>
                <input
                  aria-label="Seek"
                  disabled={exporting}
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
                  {clock(sec)} / {clock(Math.max(5, o.duration))}
                </b>
              </div>
              <div className="preview-tools">
                <button
                  disabled={exporting || !o.music}
                  onClick={() => {
                    if (!rows) enableAudio(true);
                    mute(rows || demoAudio ? !muted : false);
                  }}
                >
                  {!o.music
                    ? "Music off"
                    : muted || (!rows && !demoAudio)
                      ? "Unmute"
                      : "Mute"}
                </button>
                <button
                  disabled={exporting}
                  aria-label={"Playback speed " + speed + "×"}
                  onClick={() => rate(speed === 2 ? 0.5 : speed * 2)}
                >
                  {speed}×
                </button>
                <button
                  onClick={() =>
                    screen(canvas.current.parentElement.parentElement)
                  }
                >
                  <span className="screen-open">Full screen</span>
                  <span className="screen-close">Exit full screen</span>
                </button>
              </div>
              {rows ? (
                <div className="tabs">
                  {canDrag && (
                    <>
                      {" "}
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
                        onClick={() => {
                          move(origin);

                          set((old) => ({ ...old, pointX: 50, pointY: 50 }));
                        }}
                      >
                        Reset
                      </button>
                    </>
                  )}{" "}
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
                <small>BANGLADESH / DEMO FILM</small>
              )}
            </>
          )}
        </section>
      </main>
      {rows && s && (
        <Insights
          key={`insights-${o.year}-${o.from}-${o.to}`}
          rows={periodRows}
          history={rows}
          s={s}
          map={map}
          miles={o.miles}
          jump={showTravelDay}
          disabled={pct >= 0}
        />
      )}
      <Trust />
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
          <WatchGuideButton onWatch={() => setWatchingGuide(true)} />
        </div>
        {watchingGuide && (
          <ExportTutorial onClose={() => setWatchingGuide(false)} />
        )}
        <TimelineGuide ios={ios} />
        <a className="ready-file" href="#app">
          {rows ? "Back to editor" : "I have my file"} ↑
        </a>
      </article>
      <PublicStats exporting={exporting} />
      <article id="privacy">
        <h2>Your location history stays with you</h2>
        <p>
          We read your file and render video in this tab. No account or file
          upload is required. EOX and OpenFreeMap receive requests for the map
          areas shown, which can reveal approximate locations. Your export may
          contain sensitive routes. When public statistics are enabled, a random
          browser ID estimates unique visitors. Completed renders send a
          separate random ID. Neither event includes travel data. Export tiles
          are cached locally by default. Their keys reveal map areas. Tiles
          expire after seven days and are cleaned up after cached exports. Clear
          them in Map and video settings.
        </p>
        <p>
          <a href="/privacy/" target="_blank" rel="noopener">
            Read the full Privacy Policy ↗
          </a>
        </p>
        <h3>Frequently asked questions</h3>
        <FAQs />
        <details>
          <summary>Which files work?</summary>
          <p>
            Choose a phone Timeline JSON, Records.json or monthly Takeout files.
            Format support varies. Distance estimates use recorded paths and
            omit some gaps and GPS jumps.
          </p>
        </details>
        <details>
          <summary>How do I save a video?</summary>
          <p>
            Choose a year and select Download video. Keep this tab open while it
            renders. For large exports try desktop Chrome or Edge.
          </p>
        </details>
      </article>
      <footer>
        <div className="footer-credit">
          <div>
            <strong>
              <img src="/favicon.svg" width="26" alt="" /> WayFrames
            </strong>
            <p>Turn your travels into a film.</p>
            <BadgeLinks />
          </div>
          <nav aria-label="Product">
            <b>Product</b>
            <a href="#app">Film studio</a>
            <a href="#guide">Export guide</a>
            <a href="#privacy">FAQ</a>
          </nav>

          <nav aria-label="Project and social links">
            <b>Community</b>
            <a
              href="https://github.com/joynalbokhsho/WayFrames"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub repository
            </a>
            <a
              href="https://facebook.com/joynal.official"
              target="_blank"
              rel="noopener noreferrer"
            >
              Facebook
            </a>
            <a
              href="https://instagram.com/jo_jo.503"
              target="_blank"
              rel="noopener noreferrer"
            >
              Instagram
            </a>
          </nav>
          <nav aria-label="Legal">
            <b>Legal</b>
            {analyticsEnabled && (
              <button type="button" data-analytics>
                Analytics settings
              </button>
            )}
            <a href="/privacy/" target="_blank" rel="noopener">
              Privacy Policy
            </a>
            <a href="/terms/" target="_blank" rel="noopener">
              Terms and Conditions
            </a>
          </nav>
        </div>
        <p>
          © {new Date().getFullYear()} WayFrames by Joynal Bokhsho · Open source
          under{" "}
          <a
            href="https://www.gnu.org/licenses/agpl-3.0.html"
            target="_blank"
            rel="noopener"
          >
            GNU AGPLv3
          </a>
          .{" "}
          <a href="/terms/#source" target="_blank" rel="noopener">
            Licensing and source requests
          </a>
        </p>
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
      <Extras />
    </>
  );
}
function WatchGuideButton({ onWatch }: { onWatch: () => void }) {
  return (
    <button
      type="button"
      className="watch-guide"
      aria-haspopup="dialog"
      aria-label="Watch video about exporting your Timeline on Android"
      onClick={onWatch}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <path fill="currentColor" d="M3 2v12l11-6z" />
      </svg>
      Watch video <small>0:14</small>
    </button>
  );
}

function ExportTutorial({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="export-tutorial"
      aria-labelledby="tutorial-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current.close();
      }}
    >
      <div>
        <div className="tutorial-heading">
          <h3 id="tutorial-title">Export on Android</h3>
          <button
            type="button"
            aria-label="Close video"
            onClick={() => dialog.current.close()}
          >
            ×
          </button>
        </div>
        <video
          src="/export-timeline.webm"
          aria-label="How to export Google Maps Timeline on Android"
          loop
          autoPlay
          playsInline
          muted
        />
      </div>
    </dialog>
  );
}

createRoot(document.getElementById("root")).render(<App />);
