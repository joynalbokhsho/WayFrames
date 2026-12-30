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
// Illustrative Bangladesh tour, independent of imported location history.
export function demo() {
  const stops = [
    [90.41, 23.81],
    [90.28, 23.96],
    [90.08, 24.12],
    [89.92, 24.25],
    [89.75, 24.4],
    [89.54, 24.44],
    [89.37, 24.85],
    [89.24, 25.33],
    [89.25, 25.75], // Rangpur
    [88.63, 25.63],
    [88.89, 25.1],
    [88.93, 24.8],
    [88.6, 24.37], // Rajshahi
    [88.99, 24.4],
    [89.06, 24.14],
    [89.12, 23.91],
    [89.18, 23.54],
    [89.21, 23.17],
    [89.45, 23.01],
    [89.55, 22.82], // Khulna
    [89.78, 22.66],
    [89.98, 22.59],
    [90.18, 22.65],
    [90.35, 22.7],
    [90.23, 23.02],
    [90.18, 23.34],
    [90.29, 23.51],
    [90.41, 23.81],
    [90.72, 23.91],
    [90.98, 24.05],
    [91.32, 24.14],
    [91.52, 24.39],
    [91.66, 24.64],
    [91.87, 24.89], // Sylhet
    [91.78, 24.48],
    [91.73, 24.31],
    [91.39, 24.06],
    [91.1, 23.96],
    [91.12, 23.65],
    [91.18, 23.46],
    [91.28, 23.18],
    [91.4, 23.02],
    [91.67, 22.62],
    [91.82, 22.36], // Chattogram
    [92.01, 22.24],
    [92.07, 21.96],
    [92.04, 21.76],
    [91.98, 21.43], // Cox's Bazar
  ];
  return stops.slice(1).flatMap((end, j) => {
    const start = stops[j];
    return Array.from({ length: 32 }, (_, i) => {
      const k = (i + 1) / 32;
      const t = Date.UTC(2026, 3, 1, 6, (j * 32 + i) * 3);
      const at = (n: number) =>
        start[n] +
        (end[n] - start[n]) * k +
        0.012 * Math.sin(Math.PI * k) * Math.sin(7 * k + j + n);
      return {
        lon: at(0),
        lat: at(1),
        t,
        date: new Date(t).toISOString().slice(0, 10),
      };
    });
  });
}
