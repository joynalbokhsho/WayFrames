// Run locally with Node 22.13+ using npm test. No network requests.
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { story, demo } from "./app/story.ts";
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
