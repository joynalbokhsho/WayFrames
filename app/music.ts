export const soundtrack = new URL("./horizon.mp3", import.meta.url).href;
export function level(seconds: number, duration: number, volume: number) {
  const phase = seconds % 60;
  return (
    (volume / 100) *
    Math.max(
      0,
      Math.min(
        1,
        seconds / 0.5,
        (duration - seconds) / 1.6,
        phase / 0.06,
        (60 - phase) / 0.06,
      ),
    )
  );
}

export async function loadMusic(signal: AbortSignal) {
  const response = await fetch(soundtrack, { signal });
  if (!response.ok) throw Error("Could not load background music.");
  return new OfflineAudioContext(2, 1, 48000).decodeAudioData(
    await response.arrayBuffer(),
  );
}

// Supply one second at a time, keeping memory bounded even for long exports.
export function musicChunk(
  source: AudioBuffer,
  second: number,
  duration: number,
  volume: number,
) {
  const rate = source.sampleRate;
  const chunk = new AudioBuffer({
    numberOfChannels: 2,
    length: Math.round(rate * Math.min(1, duration - second)),
    sampleRate: rate,
  });
  for (let channel = 0; channel < 2; channel++) {
    const dest = chunk.getChannelData(channel),
      src = source.getChannelData(channel);
    const offset = (second % 60) * rate;
    for (let i = 0; i < dest.length; i++)
      dest[i] =
        (src[offset + i] || 0) * level(second + i / rate, duration, volume);
  }
  return chunk;
}
