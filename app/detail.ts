import { cachedTile, saveTile } from "./tileStore";
import { clamp } from "./story";
// Tab-only caches. Keep compressed images longer than decoded GPU resources.
const blobs = new Map<string, Blob>();
export function detail(signal: AbortSignal, persist = false) {
  const ready = new Map<string, ImageBitmap>(),
    pending = new Map<string, Promise<void>>();
  const waiting: Array<() => void> = [];

  let latency = 0;
  const retryAfter = new Map<string, number>();
  let active = 0;
  function pump() {
    while (active < 10 && waiting.length) {
      active++;
      waiting.shift()();
    }
  }

  const loading = new Map<string, Promise<Blob>>();
  const cached = new Set<string>();
  async function fetchTile(key: string) {
    let blob = blobs.get(key);
    if (!blob && persist) {
      blob = await cachedTile(key);
      if (blob) cached.add(key);
    }
    if (!blob) {
      const started = performance.now();
      for (let i = 0; i < 3; i++) {
        try {
          const r = await fetch(
            "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/" +
              key +
              ".jpg",
            {
              signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
            },
          );
          if (!r.ok) throw Error("Tile unavailable");
          blob = await r.blob();
          break;
        } catch (e) {
          if (i === 2 || signal.aborted) throw e;
        }
      }
      latency = 0.8 * latency + 0.2 * (performance.now() - started);
      if (persist) void saveTile(key, blob);
    }

    blobs.set(key, blob);
    if (blobs.size > 3000) blobs.delete(blobs.keys().next().value);
    return blob;
  }
  function source(key: string) {
    if (!loading.has(key))
      loading.set(
        key,
        fetchTile(key).finally(() => loading.delete(key)),
      );
    return loading.get(key)!;
  }
  function get(key: string) {
    if (ready.has(key)) {
      const img = ready.get(key);
      ready.delete(key);
      ready.set(key, img);
      return;
    }
    if (pending.has(key)) return pending.get(key);
    const task = new Promise<void>((resolve, reject) => {
      waiting.push(async () => {
        try {
          signal.throwIfAborted();
          const blob = await source(key);
          const img = await createImageBitmap(blob);
          if (signal.aborted) {
            img.close();
            signal.throwIfAborted();
          }
          ready.set(key, img);
          if (ready.size > 384) {
            const first = ready.keys().next().value;
            ready.get(first).close();
            ready.delete(first);
          }
          resolve();
        } catch {
          reject(
            Error(
              "Satellite detail unavailable. Check your connection and retry.",
            ),
          );
        } finally {
          active--;
          pending.delete(key);
          queueMicrotask(pump);
        }
      });
    });
    pending.set(key, task);
    pump();
    return task;
  }
  signal.addEventListener("abort", () => {
    ready.forEach((i) => i.close());
    ready.clear();
  });
  function visible({ scale, X, Y, W, H, lens }) {
    if (lens) {
      const tiles = new Map();
      // Bound the far horizon working set on tall, rotated views.
      let divisor = 1;
      do {
        tiles.clear();
        for (const band of lens.bands) {
          for (const tile of region({ ...band, scale: band.scale / divisor }))
            tiles.set(tile.n + ":" + tile.x + ":" + tile.y, tile);
        }
        divisor *= 2;
      } while (tiles.size > 320 && divisor <= 16384);
      return Array.from(tiles.values()).sort((a, b) => a.n - b.n);
    }
    const left = -X(0) / scale,
      top = -Y(0) / scale;
    return region({
      left,
      top,
      right: left + W / scale,
      bottom: top + H / scale,
      scale,
    });
  }
  function region({ scale, left, right, top, bottom }) {
    const z = clamp(Math.ceil(Math.log2(scale / 256) - 0.22), 1, 14),
      n = 2 ** z;

    const list = [];
    for (let x = Math.floor(left * n); x < right * n; x++)
      for (
        let y = Math.max(0, Math.floor(top * n));
        y < Math.min(n, bottom * n);
        y++
      )
        list.push({
          key: z + "/" + y + "/" + (((x % n) + n) % n),
          x: x / n,
          y: y / n,
          n,
        });
    return list;
  }
  return {
    plan(frame, keys: Set<string>) {
      for (const t of visible(frame)) keys.add(t.key);
    },
    async prepare(keys: Set<string>, onProgress) {
      const iter = keys.values();
      let done = 0,
        hits = 0;
      await Promise.all(
        Array.from({ length: 12 }, async () => {
          for (const key of iter) {
            signal.throwIfAborted();
            await source(key);
            if (cached.has(key)) hits++;
            onProgress(++done, keys.size, hits);
          }
        }),
      );
    },
    horizon() {
      return clamp(5 + latency / 250, 5, 10);
    },
    preload(frames) {
      // Reserve capacity for the current viewport. Avoid queues of obsolete
      // requests when scrubbing or moving across many regions.
      const now = performance.now();
      for (let i = 0; i < frames.length; i++) {
        for (const { key } of visible(frames[i])) {
          if (pending.size >= (i === 0 ? 18 : 10)) return;
          if (pending.has(key) || (retryAfter.get(key) || 0) > now) continue;
          get(key)?.catch(() => retryAfter.set(key, performance.now() + 15000));
        }
      }
    },
    async load(frames) {
      const keys = new Set<string>();
      for (const frame of frames)
        for (const tile of visible(frame)) keys.add(tile.key);
      await Promise.all([...keys].map(get));
    },
    tiles(frame) {
      return visible(frame)
        .map((t) => ({ ...t, img: ready.get(t.key) }))
        .filter((t) => t.img);
    },
    complete(frame) {
      return visible(frame).every((t) => ready.has(t.key));
    },
  };
}
