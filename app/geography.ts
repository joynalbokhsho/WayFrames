import cityUrl from "cities.json?url";
import districtUrl from "cities.json/admin2.json?url";
import atlasUrl from "world-atlas/countries-50m.json?url";
import codes from "i18n-iso-countries/codes.json";
import { feature } from "topojson-client";

// All three requests are fixed assets. No user coordinates enter a URL.
const load = async (url: string) => {
  const r = await fetch(url);
  if (!r.ok) throw Error("Dataset unavailable");
  return r.json();
};
function inside(ring, x, y) {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [c, d] = ring[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
}
self.onmessage = async ({ data }) => {
  try {
    const [cities, districts, atlas] = await Promise.all(
      [cityUrl, districtUrl, atlasUrl].map(load),
    );
    const regions = new Map(districts.map((d) => [d.code, d.name]));
    const iso = new Map(codes.map((c) => [Number(c[2]), c[0]]));
    const polygons = [];
    for (const f of feature(atlas, atlas.objects.countries).features) {
      const { coordinates, type } = f.geometry;
      const code = iso.get(Number(f.id));
      if (!code) continue;
      for (const rings of type === "Polygon" ? [coordinates] : coordinates) {
        let l = 180,
          r = -180,
          t = -90,
          b = 90;
        for (const [x, y] of rings[0]) {
          l = Math.min(l, x);
          r = Math.max(r, x);
          t = Math.max(y, t);
          b = Math.min(b, y);
        }
        polygons.push({ l, r, t, b, rings, code });
      }
    }
    const grid = new Map<number, any[]>();
    const key = (x, y) => ((x + 180) % 360) * 200 + y;
    for (const c of cities) {
      c.lat = Number(c.lat);
      c.lng = Number(c.lng);
      const k = key(Math.floor(c.lng), Math.floor(c.lat));
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(c);
    }
    const cache = new Map();
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    const places = data.map(([lat, lon]) => {
      const cell = Math.round(lat * 500) + ":" + Math.round(lon * 500);
      if (cache.has(cell)) return cache.get(cell);
      const land = polygons.find(
        (p) =>
          p.l <= lon &&
          p.r >= lon &&
          p.b <= lat &&
          p.t >= lat &&
          inside(p.rings[0], lon, lat) &&
          !p.rings.slice(1).some((r) => inside(r, lon, lat)),
      );
      const cos = Math.cos((lat * Math.PI) / 180);
      let best = 20,
        city;
      for (
        let i = Math.floor(lon - 0.19 / cos);
        i <= Math.floor(lon + 0.19 / cos);
        i++
      )
        for (let j = Math.floor(lat - 0.19); j <= Math.floor(lat + 0.19); j++)
          for (const c of grid.get(key(i, j)) || []) {
            if (land && c.country !== land.code) continue;
            const d =
              111.2 *
              Math.hypot(
                lat - c.lat,
                cos * (((lon - c.lng + 540) % 360) - 180),
              );
            if (d < best) {
              best = d;
              city = c;
            }
          }
      const code = land?.code || city?.country;
      const district =
        city && regions.get([code, city.admin1, city.admin2].join("."));
      const result = {
        city: city?.name,
        district,
        country: code ? names.of(code) : undefined,
        code,
      };
      cache.set(cell, result);
      return result;
    });
    self.postMessage(places);
  } catch {
    self.postMessage(null);
  }
};
