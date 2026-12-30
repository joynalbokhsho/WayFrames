// Run locally with Node 22.13+ using npm test. No network requests.
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { visitorCountry } from "./server/counters.js";

const headers = { "x-vercel-ip-country": "BD", "cf-ipcountry": "AE" };
assert.equal(visitorCountry(headers, ""), "BD");
assert.equal(visitorCountry(headers, "vercel"), "BD");
assert.equal(visitorCountry(headers, " Cloudflare "), "AE");
assert.equal(visitorCountry(headers, "invalid"), "ZZ");
assert.equal(visitorCountry({ "cf-ipcountry": "AE" }, "vercel"), "ZZ");
for (const code of [undefined, "XX", "T1", "BD,US", ["AE"]]) {
  assert.equal(visitorCountry({ ...headers, "cf-ipcountry": code }, "cloudflare"), "ZZ");
}
import {
  story,
  counterDistance,
  trailStart,
  inTrail,
} from "./app/story.ts";
const today = Date.parse("2026-01-03") / 86400000;
for (const [mode, length] of [
  ["Current day", 1],
  ["Last 7 days", 7],
  ["Last 30 days", 30],
]) {
  const first = trailStart(today, mode);
  assert.ok(inTrail(today, first, today));
  assert.ok(inTrail(today - length + 1, first, today));
  assert.ok(!inTrail(today - length, first, today));
  assert.ok(!inTrail(today + 1, first, today));
}
assert.ok(inTrail(today - 365, trailStart(today, "All routes"), today));
import { demo } from "./app/bangladesh.ts";
const journey = story(demo());
assert.ok(journey.pts.slice(1).every((p) => !p.cut));
assert.equal(journey.pts[0].date, "2026-12-01");
assert.equal(journey.pts.at(-1).date, "2026-12-14");
assert.equal(journey.pts[0].lat, journey.pts.at(-1).lat);
assert.equal(journey.pts[0].lon, journey.pts.at(-1).lon);
const dates = [
  "2025-12-30",
  "2025-12-31",
  "2026-01-01",
  "2026-01-02",
  "2026-02-01",
  "2026-02-02",
];
const months = story(
  dates.flatMap((date, i) =>
    [0, 1].map((j) => ({
      date,
      t: Date.parse(date) + j * 600000,
      lat: 0,
      lon: (2 * i + j) * 0.01,
    })),
  ),
);
const unit = months.pts[1].km;
for (const [i, expected] of [1, 2, 1, 2, 1, 2].entries()) {
  const p = months.pts[2 * i + 1];
  assert.ok(Math.abs(counterDistance(p, p.km) - expected * unit) < 1e-8);
  assert.ok(
    Math.abs(counterDistance(p, p.km - unit) - (expected - 1) * unit) < 1e-8,
  );
}
assert.equal(months.active, 6);
for (const [i, weekly] of [1, 2, 3, 4, 1, 1].entries()) {
  const p = months.pts[2 * i + 1];
  assert.ok(Math.abs(counterDistance(p, p.km, "Daily") - unit) < 1e-8);
  assert.ok(
    Math.abs(
      counterDistance(p, p.km - unit / 2, "Weekly") - (weekly - 0.5) * unit,
    ) < 1e-8,
  );
  assert.equal(counterDistance(p, p.km), counterDistance(p, p.km, "Monthly"));
}
for (const [index, point] of journey.pts.entries()) {
  const previous = journey.pts[index - 1] ?? point;
  const start =
    previous.date.slice(0, 7) === point.date.slice(0, 7) ? previous.monthKm : 0;
  assert.ok(Math.abs(counterDistance(point, previous.km) - start) < 1e-8);
  const halfway = counterDistance(point, (previous.km + point.km) / 2);
  assert.ok(Math.abs(halfway - (start + point.monthKm) / 2) < 1e-8);
  assert.equal(counterDistance(point, point.km), point.monthKm);
}
assert.ok(story(demo()).km > 0);
assert.throws(() => story([]));
let result;
globalThis.self = { postMessage: (data) => (result = data) };
await import("./app/import.ts");
const run = async (data) => {
  await self.onmessage({ data: [new Blob([data])] });
};
await run("invalid");
assert.ok(result.error);
await run(
  JSON.stringify({
    locations: [
      { latitudeE7: 10000000, longitudeE7: 0, timestampMs: "1609459200000" },
      { latitudeE7: 10100000, longitudeE7: 0, timestampMs: "1609459260000" },
    ],
  }),
);
assert.equal(result.length, 2);
try {
  const input = await readFile("Timeline.json");
  await run(input);
  const expected = JSON.parse(await readFile(".private/expected.json", "utf8"));
  assert.equal(result.length, expected.points);
  const year = story(result.filter((p) => p.date.startsWith(expected.year)));
  assert.equal(Math.round(year.km), expected.distance);
  assert.equal(year.active, expected.active);
  assert.equal(Math.round(story(result).km), expected.total);
  console.log("Local Timeline regression passed.");
} catch (e) {
  if (e.code !== "ENOENT") throw e;
  console.log("Private regression skipped. local test data not present.");
}
console.log("Import and route checks passed.");
import { audioChunk, offset, rate, level } from "./app/music.ts";
const mono = { channels: [new Float32Array(13007).fill(0.5)], start: 2000 };
assert.equal(offset(13007, 13007, 2000), 2000);
assert.equal(offset(24014, 13007, 2000), 2000);
assert.equal(level(0, 1000), 0);
assert.equal(level(1000, 1000), 0);
for (const t of [59, 60, 120, 997]) {
  const chunk = audioChunk(mono, t, 1000, 50);
  assert.equal(chunk.length, rate * 2);
  assert.ok(chunk.every((v) => v === 0.25));
}
const end = audioChunk(mono, 999, 1000, 100);
assert.ok(end[0] > 0.3 && end.at(-1) < 0.00001);
assert.equal(audioChunk(mono, 5, 5.25, 100).length, rate / 2);
console.log("Audio looping and fade checks passed.");
