import { detail } from "./detail";
import { clamp } from "./story";
import { VectorTile } from "@mapbox/vector-tile";
import Pbf from "pbf";
export async function maps(box, progress, signal, start?) {
  const span = Math.max(box.w, box.h * 0.65, 0.0004);
  const z = clamp(Math.floor(Math.log2(6 / span)), 2, 12);
  const tiles = [],
    labels = [],
    jobs = [];
  const load = async (url) => {
    const r = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    });
    if (!r.ok) throw Error("Map request failed");
    return r;
  };
  const url = load("https://tiles.openfreemap.org/planet")
    .then((r) => r.json())
    .then((j) => j.tiles[0])
    .catch(() => null);
  for (const level of [Math.max(1, z - 2), z]) {
    const n = 2 ** level,
      pad = level === z ? 0.34 : 1.8;
    const dx = box.w / 2 + span * pad,
      dy = box.h / 2 + span * pad * 1.6;
    for (
      let x = Math.floor((box.x - dx) * n);
      x <= Math.floor((box.x + dx) * n) && x < Math.floor((box.x - dx) * n) + n;
      x++
    )
      for (
        let y = Math.max(0, Math.floor((box.y - dy) * n));
        y <= Math.min(n - 1, Math.floor((box.y + dy) * n));
        y++
      ) {
        const tx = ((x % n) + n) % n;
        jobs.push(async () => {
          const r = await load(
            "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/" +
              level +
              "/" +
              y +
              "/" +
              tx +
              ".jpg",
          );
          tiles.push({
            x: x / n,
            y: y / n,
            n,
            img: await createImageBitmap(await r.blob()),
          });
        });
        if (
          level === z &&
          Math.abs(x / n - box.x) < box.w / 2 + span * 0.28 + 1 / n &&
          Math.abs(y / n - box.y) < box.h / 2 + span * 0.28 + 1 / n
        )
          jobs.push(async () => {
            const template = await url;
            if (!template) return;
            const r = await load(
              template
                .replace("{z}", level)
                .replace("{x}", tx)
                .replace("{y}", y),
            );
            const layer = new VectorTile(
              new Pbf(new Uint8Array(await r.arrayBuffer())),
            ).layers.place;
            for (let i = 0; i < (layer?.length || 0); i++) {
              const f = layer.feature(i),
                p = f.properties,
                q = f.loadGeometry()[0][0];
              const name = p["name:en"] || p["name:latin"] || p.name;
              if (
                name &&
                ["city", "town", "village", "suburb"].includes(String(p.class))
              )
                labels.push({
                  name: String(name).toUpperCase(),
                  x: (x + q.x / f.extent) / n,
                  y: (y + q.y / f.extent) / n,
                  rank:
                    Number(p.rank || 10) +
                    (p.class === "city" ? 0 : p.class === "town" ? 20 : 40),
                });
            }
          });
      }
  }

  // Overview tiles can omit the neighbourhood around the first fix.
  const local = [];
  if (start) {
    const n = 4096,
      left = Math.floor(start.x * n - 0.5),
      top = Math.floor(start.y * n - 0.5);
    for (let x = left; x <= left + 1; x++)
      for (let y = top; y <= top + 1; y++) {
        if (y < 0 || y >= n) continue;
        jobs.unshift(async () => {
          const template = await url;
          if (!template) return;
          const r = await load(
            template
              .replace("{z}", "12")
              .replace("{x}", String(((x % n) + n) % n))
              .replace("{y}", String(y)),
          );
          const layer = new VectorTile(
            new Pbf(new Uint8Array(await r.arrayBuffer())),
          ).layers.place;
          for (let i = 0; i < (layer?.length || 0); i++) {
            const f = layer.feature(i),
              p = f.properties;
            if (
              ![
                "city",
                "town",
                "village",
                "suburb",
                "neighbourhood",
                "quarter",
                "hamlet",
              ].includes(String(p.class))
            )
              continue;
            const name = p["name:en"] || p["name:latin"] || p.name;
            if (!name) continue;
            const q = f.loadGeometry()[0][0];
            local.push({
              rank: 45,
              name: String(name).toUpperCase(),
              x: (x + q.x / f.extent) / n,
              y: (y + q.y / f.extent) / n,
            });
          }
        });
      }
  }
  let failed = 0,
    done = 0,
    total = jobs.length;
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (jobs.length && !signal.aborted) {
        try {
          await jobs.shift()();
        } catch {
          failed++;
        }
        if (!signal.aborted) progress(++done / total);
      }
    }),
  );
  return {
    startName: start ? nearestPlace(start, [...local, ...labels]) : null,
    detail: detail(signal),
    failed,
    tiles: tiles.sort((a, b) => a.n - b.n),
    labels: labels.concat(local).sort((a, b) => a.rank - b.rank || a.x - b.x),
  };
}

export function nearestPlace(start, places) {
  let best = 8000,
    name = null;
  for (const p of places) {
    const metres =
      Math.hypot(start.x - p.x, start.y - p.y) *
      40075017 *
      Math.cos((start.lat * Math.PI) / 180);
    if (metres < best) {
      best = metres;
      name = p.name;
    }
  }
  return name;
}
