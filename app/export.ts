import { loadMusic } from "./music";
import { canEncodeAudio, canEncodeVideo } from "mediabunny";
import { dimensions } from "./dimensions";
async function background(job, report, signal): Promise<ArrayBuffer | null> {
  const worker = new Worker(new URL("./encodeWorker.ts", import.meta.url), {
    type: "module",
  });
  const stop = () => worker.postMessage({ cancel: true });
  signal.addEventListener("abort", stop);
  try {
    return await new Promise((resolve, reject) => {
      worker.onerror = (e) =>
        reject(Error(e.message || "Background export failed"));
      worker.onmessage = ({ data }) => {
        if (data.progress) report(data.progress);
        else if (data.error) reject(Error(data.error));
        else resolve(data.buffer);
      };
      worker.postMessage({ job });
    });
  } finally {
    signal.removeEventListener("abort", stop);
    worker.terminate();
  }
}
export async function encode(s, map, o, progress, signal) {
  const [width, height] = dimensions(o, o.res);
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

  const job = {
    width,
    height,
    codec,
    bitrate,
    mp4,
    file,
    s,
    o,
    music: music ? [music.getChannelData(0), music.getChannelData(1)] : null,
    map: { labels: map.labels, startName: map.startName },
  };
  signal.throwIfAborted();
  const result =
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined" &&
    typeof VideoEncoder !== "undefined"
      ? await background(job, progress, signal)
      : await (await import("./engine")).run(job, progress, signal);
  if (!result) return ext;
  const url = URL.createObjectURL(new Blob([result], { type: "video/" + ext }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "travel-timeline-" + o.year + "." + ext;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return ext;
}
