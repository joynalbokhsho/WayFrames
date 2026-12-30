import { story } from "./story";
export const modeName = (mode: string) =>
  ({
    IN_PASSENGER_VEHICLE: "Car",
    IN_VEHICLE: "Vehicle",
    IN_CAR: "Car",
    MOTORCYCLING: "Motorcycle",
    IN_MOTORCYCLE: "Motorcycle",
    WALKING: "Walking",
    ON_FOOT: "On foot",
    CYCLING: "Cycling",
    IN_BUS: "Bus",
    IN_TRAIN: "Train",
    IN_SUBWAY: "Subway",
    FLYING: "Flight",
    IN_FLIGHT: "Flight",
    IN_AIRPLANE: "Flight",
    RUNNING: "Running",
    IN_FERRY: "Ferry",
  })[mode] || "Unclassified";
export const cityKey = (p) =>
  p.place?.city
    ? [p.place.city, p.place.district, p.place.code].filter(Boolean).join(", ")
    : "";
export const dayLabel = (date: string) =>
  new Date(date + "T12:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const gap = (a, b) =>
  Math.hypot(a.x - b.x, a.y - b.y) * 40075 * Math.cos((a.lat * Math.PI) / 180);
function distance(a, b) {
  const rad = Math.PI / 180;
  return (
    12742 *
    Math.asin(
      Math.min(
        1,
        Math.hypot(
          Math.sin(((a.lat - b.lat) * rad) / 2),
          Math.sqrt(Math.cos(a.lat * rad) * Math.cos(b.lat * rad)) *
            Math.sin(((a.lon - b.lon) * rad) / 2),
        ),
      ),
    )
  );
}
export function yearly(rows, history) {
  const groups = new Map<string, any[]>();
  for (const p of rows) {
    const y = p.date.slice(0, 4);
    if (!groups.has(y)) groups.set(y, []);
    groups.get(y).push(p);
  }
  const first = new Map<string, string>();
  // Prior visits only establish whether a place is new in this period.
  for (const p of history) {
    const key = cityKey(p);
    if (key && !first.has(key)) first.set(key, p.date);
  }
  const years = [];
  for (const [year, group] of groups) {
    const unique = new Set(group.map(cityKey).filter(Boolean));
    try {
      const s = story(group);
      years.push({ year, km: s.km, active: s.active, cities: unique.size });
    } catch {
      /* no usable movement */
    }
  }
  return { years, first };
}
export function analyze(
  s: ReturnType<typeof story>,
  first: Map<string, string>,
) {
  const { pts, km } = s;
  const places = new Map<string, any>(),
    districts = new Set<string>(),
    countries = new Set<string>(),
    modes = new Map<string, number>(),
    daily = new Map<string, Set<string>>();
  const areas = new Map<string, { days: Set<string>; point: any }>();
  let duration = 0,
    longest = 0,
    leg = 0,
    overnights = 0,
    weekend = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i],
      q = pts[i - 1],
      place = p.place,
      key = cityKey(p);
    if (place?.country) countries.add(place.country);
    if (place?.district) districts.add(place.district + " · " + place.code);
    if (key) {
      if (!places.has(key))
        places.set(key, { key, p, days: new Set<string>(), nights: 0 });
      const entry = places.get(key);
      entry.days.add(p.date);
      if (!daily.has(p.date)) daily.set(p.date, new Set());
      daily.get(p.date).add(key);
      // Consecutive last/first observations close together are overnight clues, not hotel stays.
      if (
        q &&
        p.calendarDay - q.calendarDay === 1 &&
        key === cityKey(q) &&
        p.t - q.t >= 4 * 36e5 &&
        gap(p, q) < 3
      ) {
        entry.nights++;
        overnights++;
      }
    }
    const cell = Math.floor(p.x * 10000) + ":" + Math.floor(p.y * 10000);
    if (!areas.has(cell)) areas.set(cell, { days: new Set(), point: p });
    areas.get(cell).days.add(p.date);
    if (p.cut) {
      leg = 0;
      continue;
    }
    const d = p.km - q.km;
    const mode = modeName(
      p.modeStart != null && p.modeStart > (p.t + q.t) / 2 ? null : p.mode,
    );
    modes.set(mode, (modes.get(mode) || 0) + d);
    leg += d;
    longest = Math.max(longest, leg);
    if (p.modeStart != null && mode !== "Unclassified")
      duration += Math.max(0, p.t - Math.max(q.t, p.modeStart));
    if ([0, 6].includes(new Date(p.date).getUTCDay())) weekend += d;
  }
  const base = [...areas.values()].reduce((a, b) =>
    a.days.size >= b.days.size ? a : b,
  ).point;
  let far = base,
    radius = 0;
  for (const p of pts) {
    const d = distance(base, p);
    if (d > radius) {
      radius = d;
      far = p;
    }
  }
  let stay = 0,
    stayCity = "",
    newCities = 0;
  for (const city of places.values()) {
    let last = -Infinity,
      run = 0;
    for (const day of city.days) {
      const t = Date.parse(day);
      run = t - last === 86400000 ? run + 1 : 1;
      last = t;
      if (run > stay) {
        stay = run;
        stayCity = city.p.place.city;
      }
    }
    if (first.get(city.key) === city.p.date) newCities++;
  }
  const cities = [...places.values()].sort((a, b) => b.days.size - a.days.size);
  const most = [...daily].sort((a, b) => b[1].size - a[1].size)[0];
  const badges = [
    [countries.size >= 2, "Globetrotter", "Recorded in multiple countries"],
    [cities.length >= 10, "Explorer", "10+ nearby cities or towns"],
    [
      weekend > km * 0.5,
      "Weekend explorer",
      "Over half of distance on weekends",
    ],
    [
      (modes.get("Car") || 0) + (modes.get("Motorcycle") || 0) > 500,
      "Road warrior",
      "Over 500 km by car or motorcycle",
    ],
    [
      (modes.get("Flight") || 0) > 1000,
      "High flyer",
      "Over 1,000 km of flight segments",
    ],
    [s.active >= 100, "Always moving", "100+ active days"],
    [stay >= 7, "Urban regular", "Same town on 7+ consecutive days"],
    [km > 0, "Trail starter", "Recorded your first route"],
  ].filter((b) => b[0]);
  return {
    cities,
    districts: [...districts].sort(),
    countries: [...countries].sort(),
    modes: [...modes].sort((a, b) => b[1] - a[1]),
    duration,
    longest,
    overnights,
    far,
    base,
    radius,
    stay,
    stayCity,
    newCities,
    most,
    badges,
  };
}
