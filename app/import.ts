type Point = { lat: number; lon: number; t: number; date: string };
self.onmessage = async ({ data }) => {
  try {
    const points: Point[] = [];
    function add(value: any, time: any) {
      const raw = typeof value === "string" ? value : value?.latLng;
      const coords = raw?.match(/-?[0-9.]+/g)?.map(Number) ?? [
        value?.latitudeE7 / 1e7,
        value?.longitudeE7 / 1e7,
      ];
      const [lat, lon] = coords,
        t = Number(time) || Date.parse(time);
      if (Math.abs(lat) <= 85 && Math.abs(lon) <= 180 && Number.isFinite(t))
        points.push({
          lat,
          lon,
          t,
          date: /^\d{4}-/.test(time)
            ? time.slice(0, 10)
            : new Date(t).toISOString().slice(0, 10),
        });
    }
    for (const file of data) {
      const j = JSON.parse(await file.text());
      for (const p of j.locations || []) add(p, p.timestamp || p.timestampMs);
      const rows =
        j.semanticSegments || j.timelineObjects || (Array.isArray(j) ? j : []);
      const paths = rows.some((s) => s.timelinePath?.length);
      for (const s of rows) {
        for (const p of s.timelinePath || [])
          add(
            p.point,
            p.time ||
              Date.parse(s.startTime) +
                60000 * Number(p.durationMinutesOffsetFromStartTime),
          );
        if (paths) continue;
        const a = s.activitySegment || s.activity;
        if (a) {
          add(
            a.startLocation || a.start,
            a.duration?.startTimestamp || s.startTime,
          );
          for (const p of a.simplifiedRawPath?.points || [])
            add(p, p.timestamp);
          add(a.endLocation || a.end, a.duration?.endTimestamp || s.endTime);
        }
      }
    }
    if (points.length < 2)
      throw Error(
        "No usable routes found. Choose a Google Timeline JSON export.",
      );
    points.sort((a, b) => a.t - b.t);
    self.postMessage(points);
  } catch (e) {
    self.postMessage({
      error:
        e instanceof SyntaxError ? "This file is not valid JSON." : e.message,
    });
  }
};
export {};
