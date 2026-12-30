export const clamp = (v: number, l = 0, h = 1) => Math.min(h, Math.max(l, v));
export const project = (lat: number, lon: number) => ({
  x: lon / 360 + 0.5,
  y: 0.5 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / (2 * Math.PI),
});
type Fix = { lat: number; lon: number; date: string; t: number };
// Count recorded calendar dates, including days with no movement.
export function trailStart(day: number, history: string) {
  if (history === "Current day") return day;
  if (history === "Last 7 days") return day - 6;
  if (history === "Last 30 days") return day - 29;
  return -Infinity;
}
export function inTrail(day: number, first: number, current: number) {
  return first === -Infinity || (day >= first && day <= current);
}
function measure(rows: Fix[], noise: number) {
  let km = 0,
    last,
    days = new Map<string, number>(),
    skipped = 0;
  const pts = [];
  for (const r of rows) {
    const { lat, lon, date, t } = r;
    const p = {
      ...project(lat, lon),
      lat,
      lon,
      t,
      date,
      calendarDay: Date.parse(date) / 86400000,
      km,
      dayKm: 0,
      weekKm: 0,
      monthKm: 0,
      cut: true,
      dash: false,
      day: days.size,
    };
    if (last) {
      const rad = Math.PI / 180;
      const d =
        12742 *
        Math.asin(
          Math.min(
            1,
            Math.hypot(
              Math.sin(((lat - last.lat) * rad) / 2),
              Math.sqrt(Math.cos(lat * rad) * Math.cos(last.lat * rad)) *
                Math.sin(((lon - last.lon) * rad) / 2),
            ),
          ),
        );
      const h = (t - last.t) / 36e5;
      if (h <= 0 || d < noise || (d > 1 && d / h > 1100)) {
        skipped++;
        continue;
      }
      p.x += Math.round(last.x - p.x);
      p.cut = h >= 2 || d / h >= 900;
      p.dash = h > 0.35 || d > 3;
      if (!p.cut) km += d;
      p.km = km;
      const segmentKm = km - last.km;
      days.set(date, (days.get(date) || 0) + segmentKm);
      p.dayKm = (last.date === date ? last.dayKm : 0) + segmentKm;
      // Epoch day zero was Thursday. Offset by three to reset on Monday.
      const sameWeek =
        Math.floor((last.calendarDay + 3) / 7) ===
        Math.floor((p.calendarDay + 3) / 7);
      p.weekKm = (sameWeek ? last.weekKm : 0) + segmentKm;
      const sameMonth = date.slice(0, 7) === last.date.slice(0, 7);
      p.monthKm = (sameMonth ? last.monthKm : 0) + segmentKm;
    }
    pts.push(p);
    last = p;
  }
  if (!km) throw Error("No movement in this period. Try a wider date range.");
  return { pts, km, days, skipped };
}
// Subtract the undrawn part of this segment so seeking works in either direction.
export function counterDistance(
  point: { dayKm: number; weekKm: number; monthKm: number; km: number },
  target: number,
  period = "Monthly",
) {
  const total =
    period === "Daily"
      ? point.dayKm
      : period === "Weekly"
        ? point.weekKm
        : point.monthKm;
  return clamp(total - (point.km - target), 0, total);
}
export function story(rows: Fix[]) {
  // Suppress stationary drift for drawing. Count active days before simplification.
  const { pts, km, days, skipped } = measure(rows, 0.0025);
  const active = [...measure(rows, 0).days.values()].filter(
    (d) => d > 1,
  ).length;
  const bounds = (arr) => {
    let l = Infinity,
      r = -Infinity,
      u = Infinity,
      b = -Infinity;
    for (const p of arr) {
      l = Math.min(l, p.x);
      r = Math.max(r, p.x);
      u = Math.min(u, p.y);
      b = Math.max(b, p.y);
    }
    return { x: (l + r) / 2, y: (u + b) / 2, w: r - l, h: b - u };
  };

  const daily = new Map();
  for (const p of pts) {
    if (!daily.has(p.date)) daily.set(p.date, []);
    daily.get(p.date).push(p);
  }
  for (const group of daily.values()) {
    const box = bounds(group);
    const color =
      box.h > box.w * 1.4 && box.h > 0.002
        ? 1
        : box.w > 0.002
          ? 0
          : group[0].day % 6;
    for (const p of group) {
      p.day = color;
      p.box = box;
    }
  }
  const full = bounds(pts);

  const cameras = [];
  let i = 0;
  for (let n = 0; n <= 200; n++) {
    const target = (km * n) / 200;
    while (i < pts.length - 1 && pts[i].km < target) i++;
    let a = i,
      b = i;
    const reach = Math.min(km * 0.045, Math.max(5, km * 0.014));
    while (a > 0 && pts[a].km > target - reach) a--;
    while (b < pts.length - 1 && pts[b].km < target + reach) b++;
    const local = bounds(pts.slice(a, b + 1)),
      day = pts[i].box;
    const box =
      day.h > 0.002 && day.h > day.w * 1.4
        ? { ...day, w: day.w * 1.3, h: day.h * 1.7 }
        : local;
    cameras.push({
      ...box,
      x: box.x * 0.6 + pts[i].x * 0.4,
      y: box.y * 0.6 + pts[i].y * 0.4,
    });
  }
  const smooth = cameras.map((_, i) => {
    const a = cameras.slice(Math.max(0, i - 4), i + 5);
    const avg = (k) => a.reduce((sum, v) => sum + v[k], 0) / a.length;
    return { x: avg("x"), y: avg("y"), w: avg("w"), h: avg("h") };
  });
  return { pts, km, days, full, cameras: smooth, skipped, active };
}
export function demo() {
  const stops = [
    [-9.14, 38.71],
    [-9.21, 38.69],
    [-9.42, 38.7],
    [-9.39, 38.8],
    [-9.15, 38.76],
    [-9.09, 38.77],
    [-9.14, 38.71],
    [-8.89, 38.52],
    [-9.1, 38.44],
    [-9.14, 38.71],
  ];
  return Array.from({ length: 900 }, (_, i) => {
    const j = Math.floor(i / 100),
      k = (i % 100) / 100,
      t = Date.UTC(2026, 3, j + 1, 0, i % 100);
    const at = (n) =>
      stops[j][n] * (1 - k) +
      stops[j + 1][n] * k +
      0.002 * Math.sin(i * 0.35 + n);
    return {
      lon: at(0),
      lat: at(1),
      t,
      date: new Date(t).toISOString().slice(0, 10),
    };
  });
}
