import { clamp } from "./story";

// Allocate time to recorded movement, never to gaps. Use one continuous
// distance clock for seeking, preview, trail expiry and the export worker.
const clocks = new WeakMap<object, ReturnType<typeof makeClock>>();
function makeClock(s) {
  const days = new Map<
    string,
    { start: number; end: number; extent: number; event: number }
  >();
  for (let i = 1; i < s.pts.length; i++) {
    const p = s.pts[i],
      q = s.pts[i - 1];
    if (p.km <= q.km) continue;
    let d = days.get(p.date);
    if (!d) {
      d = { start: q.km, end: p.km, extent: 0, event: 0 };
      days.set(p.date, d);
    }
    d.end = p.km;
  }
  const anchors = new Map();
  for (let i = 1; i < s.pts.length; i++) {
    const p = s.pts[i],
      q = s.pts[i - 1],
      d = days.get(p.date);
    if (!d || p.cut) continue;
    if (!anchors.has(p.date) || q.cut) anchors.set(p.date, q);
    const a = anchors.get(p.date);
    d.extent = Math.max(
      d.extent,
      Math.hypot(p.x - a.x, p.y - a.y) *
        40075 *
        Math.cos((p.lat * Math.PI) / 180),
    );
  }
  const list = [...days.values()];
  let extent = 0,
    events = 0;
  for (const d of list) {
    // A substantial excursion earns a little more time, without allowing
    // one flight to consume the entire events budget.
    d.event = clamp(d.extent / 35);
    extent += d.extent;
    events += d.event;
  }
  let sum = 0;
  const schedule = list.map((d) => {
    const fraction = (d.end - d.start) / s.km;
    const start = sum;
    sum +=
      0.4 * fraction +
      0.3 / list.length +
      0.2 * (extent ? d.extent / extent : fraction) +
      0.1 * (events ? d.event / events : fraction);
    return { start, end: sum, from: d.start / s.km, to: d.end / s.km };
  });
  // Slow the first kilometres after a local stay. Redistribute each day's
  // own time, so dates retain their assigned weights. Long uninterrupted
  // trips then build up speed as the field of view grows.
  return schedule.map((d, i) => {
    const distance = (d.to - d.from) * s.km;
    const departure = clamp((list[i].extent - 15) / 55);
    return { ...d, ramp: departure * clamp(distance / 80) };
  });
}
function scheduled(s, u: number) {
  if (u === 0 || u === 1) return u;
  let clock = clocks.get(s);
  if (!clock) {
    clock = makeClock(s);
    clocks.set(s, clock);
  }
  if (!clock.length) return u;
  let a = 0,
    b = clock.length - 1;
  while (a < b) {
    const m = (a + b) >> 1;
    if (clock[m].end < u) a = m + 1;
    else b = m;
  }
  const d = clock[a];
  const f = clamp((u - d.start) / (d.end - d.start));
  const eased = f * f * (3 - 2 * f);
  return d.from + (d.to - d.from) * (f + (eased - f) * d.ramp * 0.88);
}

// Budget extra frames for rapid changes of geographical scale. Estimate
// the spread at a fixed sampling rate so seeking and frame rate never
// change the timetable. Only playback speed changes, never the route.
const transitions = new WeakMap<object, Float64Array>();
const samples = 5600;
function transitionClock(s) {
  const times = new Float64Array(samples + 1);
  const pts = s.pts;
  let index = 1,
    cx = pts[0].x,
    cy = pts[0].y,
    width = 4;
  for (let i = 1; i <= samples; i++) {
    const km = scheduled(s, i / samples) * s.km;
    while (index < pts.length - 1 && pts[index].km < km) index++;
    const p = pts[index],
      q = pts[index - 1];
    const f = clamp((km - q.km) / (p.km - q.km || 1));
    const x = q.x + (p.x - q.x) * f,
      y = q.y + (p.y - q.y) * f;
    const deviation =
      Math.hypot(x - cx, y - cy) * 40075 * Math.cos((p.lat * Math.PI) / 180);
    const next = Math.max(4, width * 0.985, 3 * deviation);
    const cost = Math.max(0, Math.log(next / width) - 0.014);
    times[i] = times[i - 1] + 1 + cost * 30;
    width = next;
    cx += (x - cx) * 0.03;
    cy += (y - cy) * 0.03;
  }
  return times;
}
export function cinematicProgress(s, t: number) {
  const u = clamp((t - 0.85) / 34.9);
  if (!u || u === 1) return u;
  let times = transitions.get(s);
  if (!times) {
    times = transitionClock(s);
    transitions.set(s, times);
  }
  let a = 0,
    b = samples;
  const target = u * times[b];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (times[m] < target) a = m;
    else b = m;
  }
  return scheduled(
    s,
    (a + (target - times[a]) / (times[b] - times[a])) / samples,
  );
}
export function cameraDetail(duration = 60, choice = "Auto") {
  if (choice === "Balanced") return 1;
  const seconds = clamp(duration || 60, 5, 1000);
  const auto = clamp((seconds / 60) ** (seconds < 60 ? 0.17 : 0.43), 0.65, 3.2);
  const bias =
    choice === "Wide"
      ? 0.75
      : choice === "Close"
        ? 1.35
        : choice === "Ultra close"
          ? 1.8
          : 1;
  return clamp(auto * bias, 0.5, 4);
}

// A causal state machine. The wider travel window only becomes active
// after departure. A short local window detects arrival even on a return trip.
export function cinematicLens(
  aspect: number,
  hz: number,
  totalKm: number,
  detail = 1,
) {
  // A standalone trip may span the whole film. Stretch the observation
  // window for shorter selections so the same crossing still opens up.
  const windowScale = clamp(2500 / totalKm, 1, 32);
  let state: "local" | "departure" | "journey" | "arrival" = "local";
  let quiet = 0,
    cruise = 0;
  return (history, i) => {
    const p = history[i],
      km = 1 / (40075 * Math.cos((p.p.lat * Math.PI) / 180));
    let local = 0,
      wide = 0,
      range = 0;
    for (let j = 1; j <= Math.min(i, Math.ceil(1.8 * hz * windowScale)); j++) {
      const q = history[i - j],
        age = j / (hz * windowScale);
      const dx = p.x - q.x,
        dy = p.y - q.y;
      const size = Math.max(Math.abs(dx), Math.abs(dy) * aspect) / km;
      wide = Math.max(wide, size * clamp((1.8 - age) / 0.8));
      if (age < 0.38) {
        const fade = clamp((0.38 - age) / 0.16);
        local = Math.max(local, size * fade);
        range = Math.max(range, (Math.hypot(dx, dy) / km) * fade);
      }
    }
    if (range > 21 && (state === "local" || state === "arrival")) {
      state = "departure";
      cruise = local;
      quiet = 0;
    }
    if (state === "departure" || state === "journey") {
      quiet = range < 16 ? quiet + 1 : 0;
      cruise = Math.max(cruise * 0.994, Math.min(wide, local * 3.2));
      if (quiet >= hz * 0.11) {
        state = "arrival";
        cruise = 0;
      } else if (range > 32) state = "journey";
    } else if (state === "arrival" && range < 8) state = "local";
    // Keep existing close-ups. Avoid adding magnification past two
    // output pixels per source pixel at the highest satellite level.
    const nativeWidth = 1080 / (256 * 2 ** 14);
    const baseline = Math.min(3.8 * Math.max(1, aspect) * km, nativeWidth);
    const minimum = Math.max(
      baseline / detail,
      Math.min(baseline, nativeWidth / 2),
    );
    const reach =
      state === "journey"
        ? Math.max(local, cruise)
        : state === "departure"
          ? Math.max(local, cruise * 0.8)
          : local;
    return Math.hypot(minimum, km * reach * 1.58);
  };
}

// Filter the camera once per track. Leave the actual route and its timing intact.
export function stabilize(track, aspect, hz, sample) {
  const radius = Math.round(hz * 0.36);
  const weights = Array.from({ length: radius + 1 }, (_, j) =>
    Math.exp(-4.5 * (j / radius) ** 2),
  );
  const last = track.length - 1;
  const filtered = track.map((frame, i) => {
    let x = 0,
      y = 0,
      sum = 0;
    for (let j = -radius; j <= radius; j++) {
      const q = track[clamp(i + j, 0, last)];
      // A remote excursion should have little influence on a nearby close-up.
      const w =
        weights[Math.abs(j)] * Math.min(1, (frame.width / q.width) ** 2);
      x += q.x * w;
      y += q.y * w;
      sum += w;
    }
    x /= sum;
    y /= sum;
    let width = frame.width;
    for (let j = i; j <= Math.min(last, i + 2); j += 0.125) {
      const point = sample(j);
      width = Math.max(
        width,
        Math.abs(point.x - x) / 0.27,
        (Math.abs(point.y - y) * aspect) / 0.16,
      );
    }
    return { x, y, width };
  });
  // Round the peaks of the framing envelope to avoid snapping back at turns.
  for (let i = last - 1; i >= 0; i--)
    filtered[i].width = Math.max(
      filtered[i].width,
      filtered[i + 1].width * Math.exp(-3.8 / hz),
    );
  for (let i = 1; i <= last; i++)
    filtered[i].width = Math.max(
      filtered[i].width,
      filtered[i - 1].width * Math.exp(-2.8 / hz),
    );
  return filtered.map((frame, i) => {
    let width = 0,
      sum = 0;
    for (let j = -radius; j <= radius; j++) {
      const w = weights[Math.abs(j)];
      width += filtered[clamp(i + j, 0, last)].width * w;
      sum += w;
    }
    return { ...frame, width: width / sum };
  });
}
