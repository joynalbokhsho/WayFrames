import React, { useEffect, useRef } from "react";
const format = new Intl.NumberFormat("en-US");
export function Count({ value }: { value: number }) {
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
