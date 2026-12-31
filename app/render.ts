import {
  cameraDetail,
  stabilize,
  cinematicLens,
  cinematicProgress,
} from "./cinematic";
import { modeName } from "./insights";
import { historyLayer } from "./preview";
import { clamp, counterDistance, trailStart, inTrail } from "./story";

function websiteCredit() {
  const value = import.meta.env.VITE_WEBSITE_URL?.trim();
  if (value === "off") return "";
  if (!value && import.meta.env.DEV) return "";
  try {
    const url = value
      ? new URL(/^https?:\/\//i.test(value) ? value : "https://" + value)
      : self.location;
    if (!value && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
      return "";
    return url.host + (value ? url.pathname.replace(/\/$/, "") : "");
  } catch {
    return "";
  }
}
export const website = websiteCredit();
// Glow gradients append two hex digits for opacity, so use six-digit RGB.
const routeColors: Record<string, string> = {
  Lime: "#00ff00",
  Cyan: "#00ffff",
  Gold: "#ffd700",
  Orange: "#ffa500",
  Pink: "#ffc0cb",
};
const colors = [
  "#44ff84",
  "#ffdd45",
  "#42ddff",
  "#ff61bd",
  "#ffa744",
  "#a590ff",
];
const ease = (x) => x * x * (3 - 2 * x);
const mix = (a, b, f) => a + (b - a) * f;
const formatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
});
const date = (d) => formatter.format(new Date(d + "T12:00:00"));
const glows = new Map();
function glow(color) {
  if (!glows.has(color)) {
    const c =
      typeof document === "undefined"
        ? new OffscreenCanvas(128, 128)
        : document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d"),
      r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, "white");
    r.addColorStop(0.1, color);
    r.addColorStop(0.38, color + "55");
    r.addColorStop(1, color + "00");
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    glows.set(color, c);
  }
  return glows.get(color);
}

// Normalized travel progress at five-second intervals in the supplied 40s reference.
function pace(t) {
  const stops = [0.85, 5, 10, 15, 20, 25, 30, 35, 35.75];
  const fractions = [
    0, 0.07785, 0.26797, 0.46122, 0.632, 0.70893, 0.79542, 0.96487, 1,
  ];
  const i = stops.findIndex((n) => n >= t);
  if (i === 0) return 0;
  if (i < 0) return 1;
  const slope = (j) =>
    (fractions[j + 1] - fractions[j]) / (stops[j + 1] - stops[j]);
  const tangent = (j) =>
    j === 0 || j === stops.length - 1
      ? 0
      : 2 / (1 / slope(j - 1) + 1 / slope(j));
  const dt = stops[i] - stops[i - 1],
    u = (t - stops[i - 1]) / dt;
  return (
    mix(fractions[i - 1], fractions[i], ease(u)) +
    dt * u * (1 - u) * ((1 - u) * tangent(i - 1) - u * tangent(i))
  );
}

export function positionForDate(s, o, day) {
  const point = s.pts.find((p) => p.date >= day);
  if (!point) return 0.91;
  let a = 0,
    b = 36;
  for (let i = 0; i < 24; i++) {
    const mid = (a + b) / 2;
    if (travelProgress(s, mid, o.pace) * s.km <= point.km) a = mid;
    else b = mid;
  }
  return b / 40;
}
// Cache expiry times in playback coordinates so seeking and exporting yield
// the same fading trails, even across days with no recorded travel.
const expirations = new WeakMap<
  object,
  { key: string; events: { time: number; indices: number[] }[] }
>();
function trailEvents(s, o) {
  const key = o.history + "/" + o.pace;
  const cached = expirations.get(s);
  if (cached?.key === key) return cached.events;
  const byDay = new Map<number, number[]>();
  const events = [];
  let oldest = Infinity;
  for (let i = 1; i < s.pts.length; i++) {
    const point = s.pts[i];
    if (point.cut) continue;
    const day = point.calendarDay;
    const first = trailStart(day, o.history);
    if (first > oldest) {
      const indices = [];
      for (const [date, segments] of byDay)
        if (date < first) {
          for (const index of segments) indices.push(index);
          byDay.delete(date);
        }
      if (indices.length) {
        const target = s.pts[i - 1].km / s.km;
        let a = 0.85,
          b = 35.75;
        for (let j = 0; j < 24; j++) {
          const mid = (a + b) / 2;
          if (travelProgress(s, mid, o.pace) < target) a = mid;
          else b = mid;
        }
        events.push({ time: b / 40, indices });
      }
      oldest = Math.min(...byDay.keys());
    }
    oldest = Math.min(oldest, day);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(i);
  }
  expirations.set(s, { key, events });
  return events;
}
function fadingTrails(g: CanvasRenderingContext2D, s, o, time, frame, palette) {
  if (!Number.isFinite(frame.trailStart)) return;
  const { X, Y, U, W, H, pts } = frame;
  const duration = Math.min(1.4 / (o.duration || 60), 0.065);
  const events = trailEvents(s, o);
  g.save();
  g.lineCap = "round";
  for (const event of events) {
    if (event.time > time) break;
    const age = (time - event.time) / duration;
    if (age >= 1) continue;
    const drift = ease(age),
      alpha = 1 - drift;
    const paths = new Map<number, Path2D>();
    const wisps = new Set<number>();
    for (const i of event.indices) {
      const r = pts[i],
        q = pts[i - 1];
      const x = X(r.x),
        y = Y(r.y),
        a = X(q.x),
        b = Y(q.y);
      if (
        Math.max(a, x) < -32 * U ||
        Math.min(a, x) > W + 32 * U ||
        Math.max(b, y) < -32 * U ||
        Math.min(b, y) > H + 32 * U
      )
        continue;
      const k = (r.day % palette.length) * 2 + Number(r.dash);
      if (!paths.has(k)) paths.set(k, new Path2D());
      const path = paths.get(k)!;
      const steps = Math.min(
        48,
        Math.max(1, Math.ceil(Math.hypot(x - a, y - b) / (10 * U))),
      );
      for (let j = 0; j <= steps; j++) {
        const u = mix(a, x, j / steps),
          v = mix(b, y, j / steps);
        const wave =
          Math.sin(u / (24 * U) + age * 3) + Math.cos(v / (17 * U) - age * 2);
        const px = u + drift * U * 6 * wave,
          py = v - drift * U * (17 + 4 * wave);
        if (j === 0) path.moveTo(px, py);
        else path.lineTo(px, py);
        // One soft puff per cell prevents dense GPS clusters turning opaque.
        const cell = Math.floor(px / (8 * U)) + 4096 * Math.floor(py / (8 * U));
        if (j && !wisps.has(cell)) {
          wisps.add(cell);
          const radius = (6 + drift * (15 + 3 * wave)) * U;
          g.globalAlpha = 0.46 * Math.sin(Math.PI * age) * alpha;
          g.drawImage(
            glow(palette[k >> 1]),
            px - radius,
            py - radius,
            radius * 2,
            radius * 2,
          );
        }
      }
    }
    for (const [k, path] of paths) {
      g.strokeStyle = palette[k >> 1];
      g.setLineDash(k % 2 ? [3 * U, 4 * U] : []);
      for (const [width, opacity] of [
        [7 + 17 * drift, 0.065 * o.glow],
        [3 + 10 * drift, 0.19 * o.glow],
        [0.92 + 5 * drift, 0.79 * alpha * alpha],
      ]) {
        g.lineWidth = width * U * o.weight;
        g.globalAlpha = opacity * alpha;
        g.stroke(path);
      }
    }
  }
  g.restore();
}
function travelProgress(s, t, mode) {
  if (mode === "Cinematic") return cinematicProgress(s, t);
  return mode === "Reference" ? pace(t) : clamp((t - 0.85) / 34.9);
}
function pointAt(pts, target) {
  let lo = 0,
    hi = pts.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (pts[m].km < target) lo = m + 1;
    else hi = m;
  }
  const p = pts[lo],
    prev = pts[Math.max(0, lo - 1)],
    f = clamp((target - prev.km) / (p.km - prev.km || 1));
  const x = mix(prev.x, p.x, f),
    y = mix(prev.y, p.y, f);

  return { lo, p, x, y };
}

type ViewSample = { x: number; y: number; width: number };
const tracks = new WeakMap<object, Map<string, ViewSample[]>>();
// Build a deterministic camera track on a fixed clock, independent of render
// FPS and seek order. Cinematic also filters the completed track.
function trackingView(s, mode, aspect, t, modern, stable, detail) {
  let cache = tracks.get(s);
  if (!cache) {
    cache = new Map();
    tracks.set(s, cache);
  }
  // Observe motion over a fixed number of ticks. In longer films each
  // tick spans less distance but lasts longer in real playback seconds.
  const hz = Math.round(40 * detail);
  const key = [mode, aspect, modern, stable, hz].join(":");
  let track = cache.get(key);
  if (!track) {
    track = [];
    const history = [];
    const lens = modern ? cinematicLens(aspect, 40, s.km, hz / 40) : null;
    const opening = modern
      ? lens([pointAt(s.pts, 0)], 0)
      : 1080 / (256 * 2 ** 14);
    let logWidth = Math.log(opening),
      velocity = 0;
    let cx = s.pts[0].x,
      cy = s.pts[0].y;
    for (let i = 0; i <= 40 * hz; i++) {
      const target = travelProgress(s, i / hz, mode) * s.km;
      const point = pointAt(s.pts, target);
      history.push(point);
      // Fade older positions out of the framing calculation instead of
      // dropping a distant extremum from the viewport in a single frame.
      let span = 0;
      if (!modern)
        for (let j = 0; j <= Math.min(i, 4 * hz); j++) {
          const q = history[i - j];
          const weight = 1 - ease(clamp((j / hz - 1.6) / 2.4));
          span = Math.max(
            span,
            weight * Math.hypot(point.x - q.x, (point.y - q.y) * aspect),
          );
        }
      const desired = Math.log(
        modern ? lens(history, i) : Math.hypot(opening, span * 1.55),
      );
      // Damped response in log space bounds the zoom ratio per tick.
      velocity += modern
        ? 0.23 * (clamp((desired - logWidth) * 0.11, -0.078, 0.069) - velocity)
        : 0.2 * (clamp((desired - logWidth) * 0.075, -0.033, 0.045) - velocity);
      logWidth += velocity;
      cx += (point.x - cx) * 0.12;
      cy += (point.y - cy) * 0.12;
      // Keep room for the moving marker without dragging the map at
      // marker speed when the route crosses a whole city in a few frames.
      if (modern) {
        const required = Math.max(
          Math.abs(cx - point.x) / 0.35,
          (Math.abs(cy - point.y) * aspect) / 0.23,
        );
        if (required > Math.exp(logWidth)) {
          logWidth = Math.min(
            Math.log(required),
            Math.log(track[i - 1]?.width ?? opening) + 0.135,
          );
          velocity = Math.max(velocity, 0);
        }
      }
      track.push({ x: cx, y: cy, width: Math.exp(logWidth) });
    }
    if (stable)
      track = stabilize(track, aspect, 40, (tick) =>
        pointAt(s.pts, travelProgress(s, tick / hz, mode) * s.km),
      );
    if (cache.size >= 8) cache.delete(cache.keys().next().value);
    cache.set(key, track);
  }
  // Interpolate between completed ticks only, never the next sample.
  const tick = clamp(t * hz, 0, track.length - 1);
  const i = Math.floor(tick),
    a = track[Math.max(0, i - 1)],
    b = track[i],
    f = tick - i;
  return {
    x: mix(a.x, b.x, f),
    y: mix(a.y, b.y, f),
    width: mix(a.width, b.width, f),
  };
}
export function camera(canvas, s, o, time, view = { x: 0, y: 0, z: 1 }) {
  const W = canvas.width,
    H = canvas.height,
    U = Math.min(W, (H * 9) / 16) / 405;
  const { pts, full } = s;
  const t = time * 40,
    progress = travelProgress(s, t, o.pace),
    target = progress * s.km;
  const { lo, p, x, y } = pointAt(pts, target);
  const overview = o.camera === "Overview";
  const end = ease(clamp((t - 35.75) / 1.75));
  const wide = overview ? 1 : end;
  const fullWidth = Math.max(full.w * 1.38, ((full.h * W) / H) * 1.59, 0.00055);
  const follow = overview
    ? { ...full, width: fullWidth }
    : trackingView(
        s,
        o.pace,
        W / H,
        t,
        o.camera !== "Classic" && o.camera !== "Follow",
        o.camera === "Cinematic",
        o.camera === "Cinematic" ? cameraDetail(o.duration, o.cameraDetail) : 1,
      );
  const smooth = o.camera === "Cinematic";
  const fit = follow.width;
  const width =
    Math.exp(mix(Math.log(fit), Math.log(fullWidth), wide)) / view.z;
  const scale = W / width;
  // Soft limits keep the marker visible while the smoothed center catches up.
  const leash = (delta, limit) => limit * Math.tanh(delta / limit);
  // Blend screen offsets, so a distant overview center cannot pull the
  // marker outside the frame while the final zoom is still close.
  const blend = (wide * width * view.z) / fullWidth;
  const cx = mix(
    smooth
      ? x + clamp(follow.x - x, -fit * 0.39, fit * 0.39)
      : x + leash(follow.x - x, follow.width * 0.29),
    full.x,
    blend,
  );
  const cy = mix(
    smooth
      ? y +
          clamp(follow.y - y, ((-fit * H) / W) * 0.235, ((fit * H) / W) * 0.235)
      : y + leash(follow.y - y, ((follow.width * H) / W) * 0.22),
    full.y,
    blend,
  );
  const custom = o.camera === "Custom";
  const anchored = custom || o.camera === "Centered";
  const anchorX = custom ? o.pointX / 100 : 0.5;
  const anchorY = custom ? o.pointY / 100 : 0.5;
  const X = (v) =>
    anchored
      ? (v - x) * scale + W * anchorX
      : (v - cx) * scale + W * (0.5 + view.x);
  const Y = (v) =>
    anchored
      ? (v - y) * scale + H * anchorY
      : (v - cy) * scale + H * (0.52 + view.y);

  return {
    trailStart: trailStart(p.calendarDay, o.history),
    W,
    H,
    U,
    t,
    progress,
    target,
    lo,
    p,
    x,
    y,
    end,
    scale,
    X,
    Y,
    pts,
  };
}
// Cache bounds of contiguous route sections. Cull only complete sections,
// keeping the original full-resolution vector strokes and their draw order.
const blockSize = 64;
function routeBounds(pts) {
  const blocks = [];
  for (let i = 1; i < pts.length; i += blockSize) {
    const end = Math.min(i + blockSize, pts.length);
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity,
      latest = -Infinity;
    for (let j = i - 1; j < end; j++) {
      const { x, y, calendarDay } = pts[j];
      left = Math.min(x, left);
      right = Math.max(x, right);
      top = Math.min(y, top);
      bottom = Math.max(y, bottom);
      latest = Math.max(latest, calendarDay);
    }
    blocks.push({ left, right, top, bottom, latest, end });
  }
  return blocks;
}
const bounds = new WeakMap<object, ReturnType<typeof routeBounds>>();
// Fade the new period in without changing its actual counter value.
function counterReveal(s, o, p, t) {
  const distance =
    o.counter === "Daily"
      ? p.dayKm
      : o.counter === "Weekly"
        ? p.weekKm
        : p.monthKm;
  const start = p.km - distance;
  if (start <= 0 || t < 0.85) return 1;
  const earlier = travelProgress(s, Math.max(0, t - 0.13), o.pace) * s.km;
  if (earlier >= start) return 1;
  return ease(
    clamp(
      (travelProgress(s, t, o.pace) * s.km - start) /
        (travelProgress(s, t, o.pace) * s.km - earlier || 1),
    ),
  );
}
const monthName = new Intl.DateTimeFormat("en", { month: "long" });
const recaps = new WeakMap<object, { months: number; longest: number }>();
function recapStats(s) {
  let stats = recaps.get(s);
  if (!stats) {
    const months = new Set<string>();
    let longest = 0;
    for (const [date, d] of s.days) {
      if (d > 0) months.add(date.slice(0, 7));
      longest = Math.max(longest, d);
    }
    stats = { months: months.size, longest };
    recaps.set(s, stats);
  }
  return stats;
}
export function draw(
  canvas,
  s,
  map,
  o,
  time,
  view?,
  preview = false,
  frame = camera(canvas, s, o, time, view),
) {
  const g: CanvasRenderingContext2D = canvas.getContext("2d", { alpha: false });

  const { W, H, U, t, progress, target, lo, p, x, y, end, scale, X, Y, pts } =
    frame;
  g.imageSmoothingQuality = preview ? "low" : "high";
  g.globalAlpha = 1;
  g.fillStyle = "#102821";
  g.fillRect(0, 0, W, H);
  for (const tile of [
    ...(map?.tiles || []),
    ...(map?.detail?.tiles(frame) || []),
  ]) {
    const w = scale / tile.n,
      v = Y(tile.y),
      u = X(tile.x);
    if (u < W && v < H && v + w > 0 && u + w > 0)
      g.drawImage(tile.img, u, v, w + 0.5, w + 0.5);
  }
  g.fillStyle =
    o.style === "Dark"
      ? "#001423b8"
      : o.style === "Light"
        ? "#f7f2da66"
        : "#00141855";
  g.fillRect(0, 0, W, H);
  const shade = g.createLinearGradient(0, 0, 0, H);
  for (const [pos, alpha] of [
    [0, 0.91],
    [0.35, 0.13],
    [0.65, 0.09],
    [1, 0.91],
  ])
    shade.addColorStop(pos, "rgba(0,5,11," + alpha + ")");
  g.fillStyle = shade;
  g.fillRect(0, 0, W, H);
  const single = routeColors[o.color];
  const palette = single ? [single] : colors;

  fadingTrails(g, s, o, time, frame, palette);
  const modern = o.camera !== "Classic" && o.camera !== "Follow";
  const cachedPreview = preview && !modern;
  const nearestHistory = cachedPreview
    ? historyLayer(canvas, g, frame, o, palette, glow)
    : null;
  const stride = palette.length * 2;
  const paths = Array.from(
    { length: stride * (modern ? 3 : 1) },
    () => new Path2D(),
  );
  const tail = modern
    ? Math.min(
        s.km * 0.003,
        (W / scale) * 40075 * Math.cos((p.lat * Math.PI) / 180) * 0.17,
      )
    : s.km * 0.003;
  // Bin segments by screen row, including the label fade radius.
  const row = (y) => Math.floor(y / (64 * U));
  const rows: number[][] = [];
  const recent = new Path2D();
  const seen = new Set();
  g.globalCompositeOperation = "lighter";

  let first = 1;
  if (cachedPreview) {
    first = Math.max(1, lo);
    while (first > 1 && target - pts[first - 2].km < s.km * 0.003) first--;
  }
  if (!cachedPreview && !bounds.has(pts)) bounds.set(pts, routeBounds(pts));
  const blocks = cachedPreview ? null : bounds.get(pts);
  for (let i = first; i <= lo; i++) {
    if (blocks && (i - 1) % blockSize === 0) {
      const b = blocks[(i - 1) / blockSize];
      if (
        b.end <= lo &&
        (b.latest < frame.trailStart ||
          X(b.right) < 0 ||
          X(b.left) > W ||
          Y(b.bottom) < 0 ||
          Y(b.top) > H)
      ) {
        i = b.end - 1;
        continue;
      }
    }
    const r = pts[i],
      q = pts[i - 1];
    if (r.cut || !inTrail(r.calendarDay, frame.trailStart, p.calendarDay))
      continue;
    const u = X(i === lo ? x : r.x),
      v = Y(i === lo ? y : r.y),
      j = X(q.x),
      l = Y(q.y);
    if (
      Math.max(u, j) < 0 ||
      Math.min(u, j) > W ||
      Math.max(v, l) < 0 ||
      Math.min(v, l) > H
    )
      continue;

    if (cachedPreview && i < lo) {
      recent.moveTo(j, l);
      recent.lineTo(u, v);
      continue;
    }
    const ci = r.day % palette.length,
      age = p.calendarDay - r.calendarDay,
      band = !modern || age < 2 ? 0 : age < 14 ? 1 : 2,
      path = paths[band * stride + ci * 2 + Number(r.dash)];
    path.moveTo(j, l);
    path.lineTo(u, v);
    if (o.labels) {
      const last = row(Math.min(H, Math.max(l, v) + 19 * U));
      for (let k = row(Math.max(0, Math.min(l, v) - 19 * U)); k <= last; k++)
        (rows[k] ??= []).push(j, l, u - j, v - l);
    }
    if (target - q.km < tail) {
      recent.moveTo(j, l);
      recent.lineTo(u, v);
    }
    if (i % 8 === 0 && o.glow && !band) {
      const id = Math.floor(u / U / 3) + ":" + Math.floor(v / U / 3);
      if (!seen.has(id)) {
        seen.add(id);
        g.globalAlpha = 0.12 * o.glow;
        g.drawImage(glow(palette[ci]), u - 6 * U, v - 6 * U, 12 * U, 12 * U);
      }
    }
  }
  g.globalCompositeOperation = "source-over";
  g.lineCap = "round";
  const density = modern ? 1 / (1 + seen.size / 35) : 1;
  for (let k = 0; k < paths.length; k++) {
    const i = modern ? (2 - Math.floor(k / stride)) * stride + (k % stride) : k;
    const ageAlpha = mix([1, 0.54, 0.28][Math.floor(i / stride)], 1, end);
    g.strokeStyle = palette[(i % stride) >> 1];
    g.setLineDash(i % 2 ? [3 * U, 4 * U] : []);
    for (const [w, alpha] of [
      [7, 0.065 * o.glow],
      [3, 0.19 * o.glow],
      [0.92, 0.79],
    ]) {
      g.lineWidth = w * U * o.weight;
      g.globalAlpha = alpha * ageAlpha * (w > 1 ? density : 1);
      g.stroke(paths[i]);
    }
  }
  g.setLineDash([]);
  g.strokeStyle = palette[p.day % palette.length];
  g.shadowBlur = 9 * U * o.glow;
  g.shadowColor = palette[p.day % palette.length];
  g.lineWidth = 1.7 * U * o.weight;
  g.globalAlpha = 0.92 * (1 - end);
  g.stroke(recent);
  g.shadowBlur = 0;
  g.globalCompositeOperation = "lighter";
  const color = palette[p.day % palette.length];
  if (modern && end < 1) {
    g.save();
    g.globalAlpha = 0.9 * (1 - end);
    g.strokeStyle = "#ffffff";
    g.lineWidth = 1.1 * U;
    g.beginPath();
    g.arc(X(x), Y(y), 4.5 * U, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }
  if (modern && t < 1.6) {
    g.save();
    g.globalAlpha = 1 - t / 1.6;
    g.strokeStyle = color;
    g.lineWidth = 1.6 * U;
    g.beginPath();
    g.arc(X(x), Y(y), (5 + t * 15) * U, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }
  g.globalAlpha = (1 - end) * Math.min(1, o.glow);
  for (const radius of [24 + 3 * Math.sin(t * 4), 13, 5])
    g.drawImage(
      glow(color),
      X(x) - radius * U,
      Y(y) - radius * U,
      2 * radius * U,
      2 * radius * U,
    );
  g.globalCompositeOperation = "source-over";
  g.globalAlpha = 1;

  function text(
    str,
    px,
    py,
    size,
    weight = 700,
    align: CanvasTextAlign = "center",
    opacity = 1,
    max = W * 0.91,
  ) {
    g.save();
    g.font = weight + " " + size * U + "px Montserrat Variable, sans-serif";
    g.fillStyle = "white";
    g.textAlign = align;
    g.shadowColor = "#000a";
    g.shadowBlur = 3 * U;
    g.globalAlpha = opacity;
    g.fillText(str, px, py, max);
    g.restore();
  }
  if (o.labels) {
    const boxes = [];
    const widthKm = (W / scale) * 40075 * Math.cos((p.lat * Math.PI) / 180);
    const opening = map?.startName && t < (modern ? 1.2 : 2.4);
    let featured = "";
    if (modern && t < 35.75) {
      // Only identify places close to the actual marker. At regional
      // scales prefer cities; never assign the nearest distant town.
      const radius = Math.min(W * 0.14, (W * 8) / widthKm);
      // A name should not flash for one frame on a fast pass-through.
      const prior = pointAt(pts, travelProgress(s, t - 0.12, o.pace) * s.km);
      let best = radius,
        nearest = null;
      for (const label of map?.labels || []) {
        if (label.rank >= 40 && widthKm > 35) continue;
        const dx = (label.x - x) * scale,
          dy = (label.y - y) * scale;
        if (Math.abs(dx) > best || Math.abs(dy) > best) continue;
        const distance = Math.max(
          Math.hypot(dx, dy),
          Math.hypot(label.x - prior.x, label.y - prior.y) * scale * 0.65,
        );
        if (distance < best) {
          nearest = label;
          best = distance;
        }
      }
      featured = opening ? map.startName : nearest?.name;
      if (featured) {
        const alpha = opening
          ? 1 - ease(clamp((t - 0.85) / 0.35))
          : ease(clamp((radius - best) / (0.4 * radius))) *
            ease(clamp((t - 1.2) / 0.25));
        const u = clamp(X(x), W * 0.26, W * 0.74);
        const v = Y(y) > H * 0.42 ? Y(y) - 30 * U : Y(y) + 35 * U;
        if (v > H * 0.31 && v < H * 0.78) {
          boxes.push({ u, v });
          g.save();
          g.font = "700 " + 12 * U + "px Montserrat Variable, sans-serif";
          const w = Math.min(W * 0.46, g.measureText(featured).width) + 16 * U;
          g.globalAlpha = alpha;
          g.fillStyle = "#071913df";
          g.beginPath();
          g.roundRect(u - w / 2, v - 16 * U, w, 22 * U, 7 * U);
          g.fill();
          g.restore();
          text(featured, u, v, 12, 700, "center", alpha, W * 0.46);
        }
      }
    }
    if (modern && end < 1) boxes.push({ u: X(x), v: Y(y) });
    if (opening && !modern) {
      const u = clamp(X(pts[0].x), W * 0.24, W * 0.76),
        v = clamp(Y(pts[0].y) - 28 * U, H * 0.34, H * 0.76);
      if (v > H * 0.31 && v < H * 0.8) {
        boxes.push({ u, v });
        text(
          map.startName,
          u,
          v,
          14,
          750,
          "center",
          1 - ease(clamp((t - 1.7) / 0.7)),
          W * 0.46,
        );
      }
    }
    for (const label of map?.labels || []) {
      if ((opening && label.name === map.startName) || label.name === featured)
        continue;
      if (modern && boxes.some((b) => b.name === label.name)) continue;
      if (
        modern &&
        ((label.rank >= 40 && widthKm > 35) ||
          (label.rank >= 20 && widthKm > 180) ||
          boxes.length >= 7)
      )
        continue;
      if (label.rank >= 20 && boxes.length >= 4) break;
      const u = X(label.x),
        v = Y(label.y);
      if (
        u < 28 * U ||
        u > W - 24 * U ||
        v < H * 0.32 ||
        v > H * (modern && o.recap && t >= 35.75 ? 0.73 : 0.81) ||
        boxes.some(
          (b) => Math.abs(b.u - u) < 81 * U && Math.abs(b.v - v) < 36 * U,
        )
      )
        continue;
      // Distance to the nearest already-drawn segment in screen space.
      const segments = rows[row(v)] || [];
      let nearest = nearestHistory?.(u, v) ?? Infinity;
      for (let i = 0; i < segments.length; i += 4) {
        const dx = segments[i + 2],
          dy = segments[i + 3],
          a = u - segments[i],
          b = v - segments[i + 1];
        const f = clamp((a * dx + b * dy) / (dx * dx + dy * dy || 1));
        nearest = Math.min(nearest, (a - f * dx) ** 2 + (b - f * dy) ** 2);
      }
      const opacity =
        ease(clamp((19 - Math.sqrt(nearest) / U) / 8)) *
        ease(clamp(Math.min(v - H * 0.32, H * 0.81 - v) / (18 * U)));
      if (opacity < 0.04) continue;
      boxes.push({ u, v, name: label.name });
      text(
        label.name,
        u,
        v - 6 * U,
        modern ? 10 : 9,
        680,
        "center",
        opacity,
        modern ? 80 * U : 90 * U,
      );
    }
  }
  const dist = (d) =>
    Math.round(d * (o.miles ? 0.621371 : 1)).toLocaleString("en-US") +
    (o.miles ? " mi" : " km");
  const summary = t >= 35.75;

  if (o.distance) text(dist(target), W / 2, H * 0.168, 47, 750);
  if (o.dates)
    text(
      summary ? s.active + " days on the move" : date(p.date),
      W / 2,
      H * 0.214,
      17,
      750,
    );
  text(
    summary ? date(pts[0].date) + " – " + date(pts.at(-1).date) : o.title,
    W / 2,
    H * 0.249,
    11,
    500,
  );
  const now = target < p.km ? pts[Math.max(0, lo - 1)] : p;
  if (!summary) {
    const lines = [];
    if (o.placeOverlay) {
      lines.push(
        [now.place?.city, now.place?.country].filter(Boolean).join(" · "),
      );
      lines.push(
        now.cityCount + " towns & cities · " + now.districtCount + " districts",
      );
    }
    if (o.travelOverlay) {
      const activity = modeName(p.mode);
      if (activity !== "Unclassified")
        lines.push(
          ({
            Walking: "🚶",
            Car: "🚗",
            Motorcycle: "🏍",
            Train: "🚆",
            Bus: "🚌",
            Cycling: "🚲",
            Flight: "✈",
            Subway: "🚇",
          }[activity] || "➜") +
            " " +
            activity,
        );
    }
    lines
      .filter(Boolean)
      .reverse()
      .forEach((line, i) =>
        text(line, W / 2, H * (0.823 - i * 0.035), 11, 700),
      );
    if (o.milestones) {
      const value = target * (o.miles ? 0.621371 : 1),
        total = s.km * (o.miles ? 0.621371 : 1),
        step = total >= 5000 ? 1000 : total >= 500 ? 100 : 10;
      const milestone = Math.floor(value / step) * step,
        phase = (value - milestone) / step;
      if (milestone && phase < 0.45)
        text(
          "✦ " +
            milestone.toLocaleString("en-US") +
            (o.miles ? " mi" : " km") +
            " reached",
          W / 2,
          H * 0.307,
          15,
          780,
          "center",
          Math.sin((Math.PI * phase) / 0.45),
        );
    }
  } else if (modern && o.recap && !(o.handle.trim() && o.outro && t > 37.35)) {
    const stats = recapStats(s);
    const items = [
      pts.at(-1).cityCount
        ? pts.at(-1).cityCount + " cities & towns"
        : s.days.size + " recorded days",
      ...(o.distance ? ["Longest day · " + dist(stats.longest)] : []),
      stats.months + (stats.months === 1 ? " active month" : " active months"),
    ];
    items.forEach((item, i) => {
      const fade = ease(clamp((t - 35.85 - i * 0.35) / 0.45));
      text(
        item,
        W / 2,
        H * (0.775 + i * 0.048) + 5 * U * (1 - fade),
        13,
        720,
        "center",
        fade,
      );
    });
  } else if (o.recap && !(o.handle.trim() && o.outro && t > 37.35)) {
    g.fillStyle = "#071b17df";
    g.fillRect(0, H * 0.38, W, H * 0.24);
    text("JOURNEY SUMMARY", W / 2, H * 0.44, 13, 750);
    text(
      dist(s.km) + " · " + s.active + " active days",
      W / 2,
      H * 0.505,
      18,
      750,
    );
    text(
      now.cityCount
        ? now.cityCount +
            " cities & towns · " +
            now.countryCount +
            (now.countryCount === 1 ? " country" : " countries")
        : s.days.size + " recorded days",
      W / 2,
      H * 0.565,
      13,
    );
  }
  const handle = o.handle.trim().replace(/^@/, "");
  function instagram(u, v, r) {
    g.save();
    g.translate(u, v);
    g.scale(r, r);
    g.strokeStyle = "white";
    if (r > 14 * U) {
      const grad = g.createLinearGradient(-1, 1, 1, -1);
      grad.addColorStop(0, "#ffb233");
      grad.addColorStop(0.5, "#ff2266");
      grad.addColorStop(1, "#9c32ef");
      g.strokeStyle = grad;
    }
    g.lineWidth = 0.18;
    g.beginPath();
    g.roundRect(-1, -1, 2, 2, 0.53);
    g.stroke();
    g.beginPath();
    g.arc(0, 0, 0.48, 0, 7);
    g.stroke();
    g.fillStyle = "white";
    g.beginPath();
    g.arc(0.57, -0.56, 0.13, 0, 7);
    g.fill();
    g.restore();
  }
  if (handle) {
    instagram(W - 36 * U, H * 0.256, 11 * U);
    text("@" + handle, W - 24 * U, H * 0.294, 11, 750, "right");
  }
  if (o.distance && t < (modern ? 35.75 : 36.5)) {
    const d = counterDistance(p, target, o.counter) * (o.miles ? 0.621371 : 1);

    const reveal = modern ? counterReveal(s, o, p, t) : 1;
    if (modern) {
      const title =
        o.counter === "Daily"
          ? "Today's distance"
          : o.counter === "Weekly"
            ? "This week's distance"
            : monthName.format(new Date(p.date + "T12:00:00")) + " distance";

      text(
        title.toUpperCase(),
        W / 2,
        H * 0.846,
        10,
        680,
        "center",
        0.65 + 0.35 * reveal,
      );
    }
    text(
      "+" +
        d.toLocaleString("en-US", {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }) +
        (o.miles ? " mi" : " km"),
      W / 2,
      H * (modern ? 0.886 : 0.876) + 4 * U * (1 - reveal),
      23,
      800,
      "center",
      clamp((36.5 - t) * 3) * (0.4 + 0.6 * reveal),
    );
  }
  if (handle && o.outro && t > 37.35) {
    g.fillStyle = "rgba(0,0,0," + 0.8 * clamp((t - 37.35) * 1.7) + ")";
    g.fillRect(0, 0, W, H);
    instagram(W / 2, H * 0.46, 18 * U);
    text("@" + handle, W / 2, H * 0.535, 21, 750);
  }
  text(
    "Sentinel-2 cloudless by EOX (modified Copernicus Sentinel data 2016) · CC BY 4.0 · colours changed",
    W / 2,
    H * 0.95,
    5.5,
    500,
    "center",
    0.82,
  );
  text(
    "© OpenStreetMap contributors · OpenMapTiles · OpenFreeMap",
    W / 2,
    H * 0.964,
    5.5,
    500,
    "center",
    0.82,
  );
  if (t < 0.65) {
    g.fillStyle = "rgba(0,0,0," + 0.32 * (1 - t / 0.65) + ")";
    g.fillRect(0, 0, W, H);
  }
  if (website)
    text("© " + website, W / 2, H * 0.918, 13, 650, "center", 0.95, W * 0.86);
}
