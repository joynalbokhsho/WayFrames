export const tracks = {
  Horizon: new URL("./horizon.mp3", import.meta.url).href,
  Cinematic: new URL("./cinematic.mp3", import.meta.url).href,
  Emotional: new URL("./emotional.mp3", import.meta.url).href,
  Adventure: new URL("./adventure.mp3", import.meta.url).href,
  Relaxing: new URL("./relaxing.mp3", import.meta.url).href,
};
export const defaultTrack = "Adventure";
export const rate = 48000;
export type Music = { channels: Float32Array[]; start: number };
let cached: { key: File | string; duration: number; data: Promise<Music> };
export function loadMusic(o): Promise<Music> {
  const key = o.track === "Custom" ? o.audioFile : tracks[o.track || defaultTrack];
  if (!key) throw Error("Choose an audio file first.");
  if (cached?.key === key && cached.duration === o.duration) return cached.data;
  const data = decode(key, o.duration);
  cached = { key, duration: o.duration, data };
  data.catch(() => {
    if (cached?.data === data) cached = null;
  });
  return data;
}
async function decode(key: File | string, duration: number) {
  const file = typeof key === "string" ? await fetch(key) : key;
  if (file instanceof Response && !file.ok)
    throw Error("Could not load soundtrack.");
  const buffer = await new OfflineAudioContext(2, 1, rate).decodeAudioData(
    await file.arrayBuffer(),
  );
  const channels = Array.from(
    { length: Math.min(2, buffer.numberOfChannels) },
    (_, i) => buffer.getChannelData(i),
  );
  const n = buffer.length;
  if (n < 2) throw Error("Empty audio file.");
  // Blend the opening into the tail once. Repeats resume just after that opening.
  const start =
    duration > buffer.duration ? Math.min(3 * rate, Math.floor(n / 5)) : 0;
  for (let i = 0; i < start; i++) {
    const angle = (Math.PI * i) / (2 * start);
    const a = Math.cos(angle),
      b = Math.sin(angle);
    for (const channel of channels) {
      const j = n - start + i;
      channel[j] = Math.max(-1, Math.min(1, channel[j] * a + channel[i] * b));
    }
  }
  return { channels, start };
}
export function level(t: number, duration: number) {
  return Math.max(0, Math.min(1, t / 0.5, (duration - t) / 1.6));
}
export function offset(frame: number, n: number, start: number) {
  return frame < n ? frame : start + ((frame - n) % (n - start));
}
export function audioChunk(
  music: Music,
  second: number,
  duration: number,
  volume: number,
) {
  const {
    channels: [left, right = left],
    start,
  } = music;
  const data = new Float32Array(
    2 * Math.min(rate, Math.round((duration - second) * rate)),
  );
  for (let i = 0; i < data.length / 2; i++) {
    const frame = second * rate + i;
    const j = offset(frame, left.length, start);
    const gain = (level(frame / rate, duration) * volume) / 100;
    data[2 * i] = left[j] * gain;
    data[2 * i + 1] = right[j] * gain;
  }
  return data;
}
