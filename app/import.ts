type Point = {
  mode?: string;
  modeStart?: number;
  lat: number;
  lon: number;
  t: number;
  date: string;
};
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
      const intervals = rows
        .flatMap((segment) => {
          const a = segment.activitySegment || segment.activity;
          if (!a) return [];
          const start = Date.parse(
              a.duration?.startTimestamp || segment.startTime,
            ),
            end = Date.parse(a.duration?.endTimestamp || segment.endTime);
          const mode = a.activityType || a.topCandidate?.type;
          return mode && Number.isFinite(start) && end > start
            ? [{ start, end, mode }]
            : [];
        })
        .sort((a, b) => a.start - b.start);
      const first = points.length;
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
      // Match recorded activities only to points in their own file and time range.
      if (intervals.length) {
        let k = 0;
        for (const p of points.slice(first).sort((a, b) => a.t - b.t)) {
          while (k < intervals.length && intervals[k].end < p.t) k++;
          const a = intervals[k];
          if (a && p.t >= a.start) {
            p.mode = a.mode;
            p.modeStart = a.start;
          }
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
