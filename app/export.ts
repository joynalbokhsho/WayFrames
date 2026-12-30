import { loadMusic, musicChunk } from "./music";
import {
  Output,
  AudioBufferSource,
  canEncodeAudio,
  BufferTarget,
  StreamTarget,
  Mp4OutputFormat,
  WebMOutputFormat,
  CanvasSource,
  canEncodeVideo,
} from "mediabunny";
import { camera, draw } from "./render";
import { dimensions } from "./dimensions";
export async function encode(s, map, o, progress, signal) {
  const canvas = document.createElement("canvas");
  const [width, height] = dimensions(o, o.res);
  canvas.width = width;
  canvas.height = height;
  const bitrate = o.res === 1080 ? 13500000 : 6500000;
  const mp4 =
    o.format === "MP4" &&
    (await canEncodeVideo("avc", { width, height, bitrate })) &&
    (!o.music ||
      (await canEncodeAudio("aac", {
        sampleRate: 48000,
        numberOfChannels: 2,
      })));
  const codec = mp4 ? "avc" : "vp9";
  if (!mp4 && !(await canEncodeVideo(codec, { width, height, bitrate })))
    throw Error(
      "Video encoding unavailable. Try Chrome or Edge on desktop at 720p.",
    );

  const ext = mp4 ? "mp4" : "webm";
  const filename = "travel-timeline-" + o.year + "." + ext;
  // Avoid allocating a contiguous multi-gigabyte buffer for long films.
  const picker = (window as any).showSaveFilePicker;
  const file =
    o.duration > 180 && picker
      ? await window["showSaveFilePicker"]({ suggestedName: filename })
      : null;
  const music = o.music ? await loadMusic(signal) : null;
  const audio = music
    ? new AudioBufferSource({ codec: mp4 ? "aac" : "opus", bitrate: 160000 })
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
  const track = new CanvasSource(canvas, { codec, bitrate });
  output.addVideoTrack(track, { frameRate: o.fps });
  if (audio) output.addAudioTrack(audio);
  await output.start();
  const count = Math.round(o.duration * o.fps);
  try {
    for (let i = 0; i < count; i++) {
      if (signal.aborted) throw Error("Export cancelled.");

      const frame = camera(canvas, s, o, i / count);
      if (i % 6 === 0) {
        const ahead = [3, 6, 9, 12]
          .filter((j) => i + j < count)
          .map((j) => camera(canvas, s, o, (i + j) / count));
        map.detail.load(ahead).catch(() => {});
      }
      if (!map.detail.complete(frame)) await map.detail.load([frame]);
      if (!map.detail.complete(frame))
        throw Error("Map detail missing. Retry export.");
      draw(canvas, s, map, o, i / count);
      if (audio && i % o.fps === 0)
        await audio.add(musicChunk(music, i / o.fps, count / o.fps, o.volume));
      await track.add(i / o.fps, 1 / o.fps);
      if (i % 5 === 0) {
        progress((i + 1) / count);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    await output.finalize();
    if (writable) {
      await writable.close();
      return ext;
    }
  } catch (e) {
    await output.cancel().catch(() => {});
    if (writable) await writable.abort().catch(() => {});
    throw e;
  }

  const url = URL.createObjectURL(
    new Blob([buffer.buffer], { type: "video/" + ext }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "travel-timeline-" + o.year + "." + ext;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return ext;
}
