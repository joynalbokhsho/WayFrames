import React, { useState, useRef, useEffect } from "react";

const labels = {
  today: "Visitors today",
  weekly: "Visitors this week",
  total: "All-time visitors",
  renders: "Videos rendered",
};
type Stats = Record<keyof typeof labels, number>;
const local =
  import.meta.env.DEV ||
  ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
let sequence = 0;
async function request(action: string, id?: string) {
  const ticket = ++sequence;
  const response = await fetch(
    "/api/" + action,
    id
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id }),
          keepalive: true,
        }
      : {},
  );
  if (!response.ok) throw Error("Analytics unavailable");
  if (response.status !== 200 || ticket !== sequence) return;
  const data = await response.json();
  if (
    !Object.keys(labels).every(
      (k) => Number.isSafeInteger(data[k]) && data[k] >= 0,
    )
  )
    return;
  window.dispatchEvent(new CustomEvent("wayframe:counts", { detail: data }));
  return true;
}

export async function recordRender() {
  if (!local) await request("render", crypto.randomUUID());
}

const format = new Intl.NumberFormat("en-US");
function Count({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const current = useRef(0);
  useEffect(() => {
    const start = current.current;
    const node = ref.current!;
    function paint(n: number) {
      current.current = n;
      node.textContent = format.format(n);
    }
    if (
      matchMedia("(prefers-reduced-motion: reduce)").matches ||
      start === value
    ) {
      paint(value);
      return;
    }
    let frame = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const begin = performance.now();
      function tick(now: number) {
        const t = Math.min(1, Math.max(0, (now - begin) / 1100));
        paint(Math.round(start + (value - start) * (1 - (1 - t) ** 3)));
        if (t < 1) frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);
  return <span ref={ref} aria-hidden="true" />;
}

export function PublicStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    if (local) return;
    const receive = (event: CustomEvent<Stats>) => setStats(event.detail);
    window.addEventListener("wayframe:counts", receive);
    let visited = false;
    const refresh = async () => {
      if (document.hidden) return;
      try {
        if (!visited) {
          const stored = localStorage.getItem("wayframe:visitor");
          const id = stored || crypto.randomUUID();
          const accepted = await request("visit", id);
          visited = true;
          if (accepted && !stored) localStorage.setItem("wayframe:visitor", id);
          return;
        }
      } catch {}
      await request("stats").catch(() => {});
    };
    void refresh();
    const timer = setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("wayframe:counts", receive);
    };
  }, []);
  if (!stats) return null;
  return (
    <section className="public-stats" aria-label="WayFrames activity">
      {(Object.keys(labels) as (keyof Stats)[]).map((k, i) => (
        <div key={k}>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path
              d={
                [
                  "M3 12h4l3-8 4 16 3-8h4",
                  "M4 6h16v14H4zM8 4v4m8-4v4M4 11h16m-12 4h2m4 0h2",
                  "M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M3 12h18M12 3q-8 9 0 18 8-9 0-18",
                  "M3 5h18v14H3zM10 9l5 3-5 3z",
                ][i]
              }
            />
          </svg>
          <Count value={stats[k]} />
          <small>
            {labels[k]}
            <span className="count-readable"> {format.format(stats[k])}</span>
          </small>
        </div>
      ))}
    </section>
  );
}
