import { perspective, paintGround } from "./perspective";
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
const website = websiteCredit();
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
    const g = c.getContext("2d") as
        CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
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
    if (
      (o.pace === "Reference" ? pace(mid) : clamp((mid - 0.85) / 34.9)) *
        s.km <=
      point.km
    )
      a = mid;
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
          if (
            (o.pace === "Reference" ? pace(mid) : (mid - 0.85) / 34.9) < target
          )
            a = mid;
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
      const to = frame.lens?.project(r.x, r.y),
        from = frame.lens?.project(q.x, q.y),
        x = to?.u ?? X(r.x),
        y = to?.v ?? Y(r.y),
        a = from?.u ?? X(q.x),
        b = from?.v ?? Y(q.y);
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
function travelProgress(t, mode) {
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

type ViewSample = {
  tilt: number;
  angle: number;
  x: number;
  y: number;
  width: number;
};
const tracks = new WeakMap<object, Map<string, ViewSample[]>>();
// Build a deterministic camera track on a fixed clock, independent of render
// FPS and seek order. Every sample sees only the path drawn up to that tick.
function trackingView(s, mode, aspect, t, o) {
  let cache = tracks.get(s);
  if (!cache) {
    cache = new Map();
    tracks.set(s, cache);
  }
  const key = [mode, aspect, o.perspective, o.direction].join(":");
  let track = cache.get(key);
  const hz = 40;
  if (!track) {
    track = [];
    const history = [];
    const adaptive = o.perspective === "Auto" || o.perspective === "Cinematic";
    // A single road trip can occupy the entire film. Allow a longer
    // playback window on short timelines to observe the same displacement.
    const lookback = Math.ceil(hz * clamp((34.9 * 130) / s.km, 1, 35));
    let legStart = 0,
      previousIndex = 0;
    const opening = 1080 / (256 * 2 ** 14);
    let logWidth = Math.log(opening),
      velocity = 0;
    let tilt = 0,
      angle = 0,
      turn = 0;
    let cx = s.pts[0].x,
      cy = s.pts[0].y;
    for (let i = 0; i <= 40 * hz; i++) {
      const target = travelProgress(i / hz, mode) * s.km;
      const point = pointAt(s.pts, target);
      for (let j = previousIndex + 1; j <= point.lo; j++)
        if (s.pts[j].cut) legStart = i;
      previousIndex = point.lo;
      history.push({ ...point, target });
      // Fade older positions out of the framing calculation instead of
      // dropping a distant extremum from the viewport in a single frame.
      let span = 0;
      for (let j = 0; j <= Math.min(i, 4 * hz); j++) {
        const q = history[i - j];
        // A compressed year can put several weeks inside the playback window.
        // Leave Classic unchanged, but let local stays settle into a close-up.
        const days = point.p.calendarDay - q.p.calendarDay;
        const age = Math.max(
          (j / hz - 1.6) / 2.4,
          adaptive ? (days - 1) / 4 : 0,
        );
        const weight = 1 - ease(clamp(age));
        span = Math.max(
          span,
          weight * Math.hypot(point.x - q.x, (point.y - q.y) * aspect),
        );
      }
      const desired = Math.log(Math.hypot(opening, span * 1.55));
      // Damped response in log space bounds the zoom ratio per tick.
      velocity +=
        0.2 *
        (clamp(
          (desired - logWidth) * 0.075,
          adaptive ? -0.058 : -0.033,
          0.045,
        ) -
          velocity);
      logWidth += velocity;
      cx += (point.x - cx) * 0.12;
      cy += (point.y - cy) * 0.12;
      // Detect sustained displacement over a recent continuous leg, ignoring
      // travel gaps and old destinations. Only completed movement drives tilt.
      let back = point;
      for (let j = i - 1; j >= Math.max(legStart, i - lookback); j--) {
        const q = history[j];
        if (
          point.p.calendarDay - q.p.calendarDay > 1 ||
          target - q.target > 130 ||
          point.p.cut
        )
          break;
        back = q;
      }
      const east = point.x - back.x,
        south = point.y - back.y;
      const km =
        Math.hypot(east, south) *
        40075 *
        Math.cos((point.p.lat * Math.PI) / 180);
      const cinematic = o.perspective === "Cinematic";
      const demand = ease(
        clamp((km - (cinematic ? 2 : 18)) / (cinematic ? 16 : 38)),
      );
      tilt += clamp((demand - tilt) * 0.085, -0.022, 0.035);
      const heading =
        Math.atan2(east, south) +
        (o.direction === "Follow travel" ? Math.PI : 0);
      // Rotate independently of pitch. Unwind gently, even when movement stops abruptly.
      const delta =
        demand > 0.05 && o.direction !== "North up"
          ? heading - angle
          : tilt < 0.45
            ? -angle
            : 0;
      turn +=
        0.15 *
        (clamp(
          Math.atan2(Math.sin(delta), Math.cos(delta)) * 0.07,
          -0.036,
          0.036,
        ) -
          turn);
      if (i / hz <= 35.75) angle += turn;
      track.push({
        tilt: ease(clamp((tilt - 0.045) / 0.955)),
        angle,
        x: cx,
        y: cy,
        width: Math.exp(logWidth),
      });
    }
    cache.set(key, track);
  }
  // Interpolate between completed ticks only, never the next sample.
  const tick = clamp(t * hz, 0, track.length - 1);
  const i = Math.floor(tick),
    a = track[Math.max(0, i - 1)],
    b = track[i],
    f = tick - i;
  return {
    tilt: mix(a.tilt, b.tilt, f),
    angle: mix(a.angle, b.angle, f),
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
    progress = travelProgress(t, o.pace),
    target = progress * s.km;
  const { lo, p, x, y } = pointAt(pts, target);
  const overview = o.camera === "Overview";
  const end = ease(clamp((t - 35.75) / 1.75));
  const wide = overview ? 1 : end;
  const fullWidth = Math.max(full.w * 1.38, ((full.h * W) / H) * 1.59, 0.00055);
  const follow = overview
    ? { ...full, width: fullWidth }
    : trackingView(s, o.pace, W / H, t, o);
  const width =
    Math.exp(mix(Math.log(follow.width), Math.log(fullWidth), wide)) / view.z;
  const scale = W / width;
  // Soft limits keep the marker visible while the smoothed center catches up.
  const leash = (delta, limit) => limit * Math.tanh(delta / limit);
  // Blend screen offsets, so a distant overview center cannot pull the
  // marker outside the frame while the final zoom is still close.
  const blend = (wide * width * view.z) / fullWidth;
  const cx = mix(x + leash(follow.x - x, follow.width * 0.29), full.x, blend);
  const cy = mix(
    y + leash(follow.y - y, ((follow.width * H) / W) * 0.22),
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

  const frame = {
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
  const lens =
    !overview && o.perspective && o.perspective !== "Classic"
      ? perspective(frame, o, follow)
      : null;
  return { ...frame, lens };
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
  const tiles = [...(map?.tiles || []), ...(map?.detail?.tiles(frame) || [])];
  const lens = frame.lens;
  if (lens) {
    paintGround(g, frame, tiles);
    preview = false;
  } else
    for (const tile of tiles) {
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
  if (lens) {
    const haze = g.createLinearGradient(0, 0, 0, H * 0.57);
    haze.addColorStop(0, "rgba(178,212,223," + lens.amount * 0.25 + ")");
    haze.addColorStop(1, "rgba(178,212,223,0)");
    g.fillStyle = haze;
    g.fillRect(0, 0, W, H);
  }
  const single = routeColors[o.color];
  const palette = single ? [single] : colors;

  fadingTrails(g, s, o, time, frame, palette);
  const nearestHistory = preview
    ? historyLayer(canvas, g, frame, o, palette, glow)
    : null;
  const paths = Array.from(
    { length: palette.length * (lens ? 6 : 2) },
    () => new Path2D(),
  );
  // Bin segments by screen row, including the label fade radius.
  const row = (y) => Math.floor(y / (64 * U));
  const rows: number[][] = [];
  const recent = new Path2D();
  const seen = new Set();
  g.globalCompositeOperation = "lighter";

  let first = 1;
  if (preview) {
    first = Math.max(1, lo);
    while (first > 1 && target - pts[first - 2].km < s.km * 0.003) first--;
  }
  if (!preview && !bounds.has(pts)) bounds.set(pts, routeBounds(pts));
  const blocks = preview || lens ? null : bounds.get(pts);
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
    const rx = i === lo ? x : r.x,
      ry = i === lo ? y : r.y;
    const to = lens?.project(rx, ry),
      from = lens?.project(q.x, q.y);
    const u = to?.u ?? X(rx),
      v = to?.v ?? Y(ry),
      j = from?.u ?? X(q.x),
      l = from?.v ?? Y(q.y);
    if (
      Math.max(u, j) < 0 ||
      Math.min(u, j) > W ||
      Math.max(v, l) < 0 ||
      Math.min(v, l) > H
    )
      continue;

    if (preview && i < lo) {
      recent.moveTo(j, l);
      recent.lineTo(u, v);
      continue;
    }
    const ci = r.day % palette.length,
      depth = lens ? clamp(Math.floor(((v + l) * 1.5) / H), 0, 2) : 0,
      path = paths[(depth * palette.length + ci) * 2 + Number(r.dash)];
    path.moveTo(j, l);
    path.lineTo(u, v);
    if (o.labels) {
      const last = row(Math.min(H, Math.max(l, v) + 19 * U));
      for (let k = row(Math.max(0, Math.min(l, v) - 19 * U)); k <= last; k++)
        (rows[k] ??= []).push(j, l, u - j, v - l);
    }
    if (target - q.km < s.km * 0.003) {
      recent.moveTo(j, l);
      recent.lineTo(u, v);
    }
    if (i % 8 === 0 && o.glow) {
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
  for (let i = 0; i < paths.length; i++) {
    g.strokeStyle = palette[(i >> 1) % palette.length];
    g.setLineDash(i % 2 ? [3 * U, 4 * U] : []);
    for (const [w, alpha] of [
      [7, 0.065 * o.glow],
      [3, 0.19 * o.glow],
      [0.92, 0.79],
    ]) {
      g.lineWidth =
        w *
        U *
        o.weight *
        (lens
          ? 1 + 0.24 * lens.amount * (Math.floor(i / (palette.length * 2)) - 1)
          : 1);
      g.globalAlpha = alpha;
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
  g.globalAlpha = (1 - end) * Math.min(1, o.glow);
  for (const radius of [24 + 3 * Math.sin(t * 4), 13, 5])
    g.drawImage(
      glow(color),
      (lens?.ax ?? X(x)) - radius * U,
      (lens?.ay ?? Y(y)) - radius * U,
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
    const opening = map?.startName && t < 2.4;
    if (opening) {
      const u = clamp(
          lens?.project(pts[0].x, pts[0].y).u ?? X(pts[0].x),
          W * 0.24,
          W * 0.76,
        ),
        v = clamp(
          (lens?.project(pts[0].x, pts[0].y).v ?? Y(pts[0].y)) - 28 * U,
          H * 0.34,
          H * 0.76,
        );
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
      if (opening && label.name === map.startName) continue;
      if (label.rank >= 20 && boxes.length >= 4) break;
      const pos = lens?.project(label.x, label.y),
        u = pos?.u ?? X(label.x),
        v = pos?.v ?? Y(label.y);
      if (
        u < 28 * U ||
        u > W - 24 * U ||
        v < H * 0.32 ||
        v > H * 0.81 ||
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
      boxes.push({ u, v });
      text(label.name, u, v - 6 * U, 9, 680, "center", opacity, 90 * U);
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
  if (o.distance && t < 36.5) {
    const d = counterDistance(p, target, o.counter) * (o.miles ? 0.621371 : 1);

    text(
      "+" + d.toFixed(1) + (o.miles ? " mi" : " km"),
      W / 2,
      H * 0.876,
      23,
      800,
      "center",
      clamp((36.5 - t) * 3),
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
