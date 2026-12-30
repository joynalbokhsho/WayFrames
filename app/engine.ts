import {
  Output,
  AudioSample,
  AudioSampleSource,
  BufferTarget,
  StreamTarget,
  Mp4OutputFormat,
  WebMOutputFormat,
  CanvasSource,
  canEncodeVideo,
} from "mediabunny";
import { detail } from "./detail";
import { camera, draw } from "./render";
import { level } from "./music";
import { pruneTiles } from "./tileStore";

export async function run(job, progress, signal) {
  const { width, height, codec, bitrate, mp4, o, s, music, file } = job;
  const canvas =
    typeof document === "undefined"
      ? new OffscreenCanvas(width, height)
      : document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const map = { ...job.map, detail: detail(signal, o.cache) };
  const count = Math.round(o.duration * o.fps);
  const hardware = await canEncodeVideo(codec, {
    width,
    height,
    bitrate,
    frameRate: o.fps,
    hardwareAcceleration: "prefer-hardware",
  }).catch(() => false);
  const keys = new Set<string>();
  const frameAt = (i) => camera(canvas, s, o, i / count);
  for (let i = 0; i < count; i++) {
    map.detail.plan(frameAt(i), keys);
    if (i % 500 === 0) {
      signal.throwIfAborted();
      progress({
        stage: "Planning camera",
        done: i,
        total: count,
        percent: (0.04 * i) / count,
      });
    }
  }
  let tiles = 0,
    hits = 0,
    frames = 0,
    last = 0;
  const started = performance.now();
  let renderTime = 0,
    held = false;
  function report(force = false) {
    const now = performance.now();
    if (!force && now - last < 120) return;
    last = now;
    const remainingTiles = tiles
      ? ((now - started) * (keys.size - tiles)) / tiles
      : 0;
    const remainingFrames = frames
      ? (renderTime * (count - frames)) / frames
      : 0;
    progress({
      stage: frames ? "Rendering video" : "Preparing map tiles",
      done: frames,
      total: count,
      tiles,
      required: keys.size,
      hits,
      hardware,
      eta:
        frames >= 45
          ? Math.ceil(Math.max(remainingTiles, remainingFrames) / 1000)
          : null,
      percent:
        0.04 +
        (0.32 * tiles) / Math.max(1, keys.size) +
        (0.62 * frames) / count,
    });
  }
  report(true);
  // Fetch compressed tiles in first-use order while decoding only the next views.
  let failure;
  const preload = map.detail
    .prepare(keys, (done, total, cached) => {
      tiles = done;
      hits = cached;
      report();
    })
    .catch((e) => {
      failure = e;
    });
  const audio = music
    ? new AudioSampleSource({ codec: mp4 ? "aac" : "opus", bitrate: 160000 })
    : null;
  const writable = file ? await file.createWritable() : null;
  const buffer = new BufferTarget();
  const output = new Output({
    format: mp4
      ? new Mp4OutputFormat(writable ? { fastStart: false } : {})
      : new WebMOutputFormat(),
    target: writable
      ? new StreamTarget(
          new WritableStream({ write: (chunk) => writable.write(chunk) }),
          { chunked: true },
        )
      : buffer,
  });
  const track = new CanvasSource(canvas, {
    codec,
    bitrate,
    hardwareAcceleration: hardware ? "prefer-hardware" : "no-preference",
  });
  output.addVideoTrack(track, { frameRate: o.fps });
  if (audio) output.addAudioTrack(audio);
  await output.start();

  try {
    for (let i = 0; i < count; i++) {
      signal.throwIfAborted();
      if (failure) throw failure;
      const frame = frameAt(i);
      if (i % 6 === 0)
        map.detail.preload([
          frame,
          ...[3, 6, 12, 18]
            .filter((n) => n + i < count)
            .map((n) => frameAt(n + i)),
        ]);
      if (!map.detail.complete(frame)) await map.detail.load([frame]);
      if (!map.detail.complete(frame))
        throw Error("Map detail missing. Retry export.");
      const begin = performance.now();
      // At the end the map, routes and counters are stationary. Keep submitting
      // every frame, redrawing through any smoke or social overlay animation.
      const stationary =
        frame.end === 1 &&
        (!(o.outro && o.handle.trim()) || frame.t >= 38) &&
        (!Number.isFinite(frame.trailStart) || frame.t > 38.36);
      if (!held) draw(canvas, s, map, o, i / count, undefined, false, frame);
      held = stationary;
      if (audio && i % o.fps === 0) {
        const second = i / o.fps,
          rate = 48000;
        const data = new Float32Array(
          2 * Math.min(rate, Math.round((count / o.fps - second) * rate)),
        );
        for (let j = 0; j < data.length / 2; j++) {
          const gain = level(second + j / rate, count / o.fps, o.volume);
          const offset = (second % 60) * rate + j;
          data[j * 2] = (music[0][offset] || 0) * gain;
          data[j * 2 + 1] = (music[1][offset] || 0) * gain;
        }
        const sample = new AudioSample({
          data,
          format: "f32",
          numberOfChannels: 2,
          sampleRate: rate,
          timestamp: second,
        });
        try {
          await audio.add(sample);
        } finally {
          sample.close();
        }
      }
      await track.add(i / o.fps, 1 / o.fps);
      renderTime += performance.now() - begin;
      frames = i + 1;
      report();
      if (typeof document !== "undefined" && i % 30 === 0)
        await new Promise((r) => setTimeout(r, 0));
    }
    signal.throwIfAborted();
    await preload;
    if (failure) throw failure;
    progress({
      stage: "Finalizing " + (mp4 ? "MP4" : "WebM"),
      done: count,
      total: count,
      percent: 0.99,
    });
    if (o.cache) await pruneTiles().catch(() => {});
    await output.finalize();
    if (writable) {
      await writable.close();
      return null;
    }
  } catch (e) {
    await output.cancel().catch(() => {});
    if (writable) await writable.abort().catch(() => {});
    throw e;
  }

  return buffer.buffer;
}
