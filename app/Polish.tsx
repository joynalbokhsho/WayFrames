import React, { memo, useEffect, useState } from "react";
import { version } from "../package.json";

export function clock(seconds: number) {
  return (
    Math.floor(seconds / 60) +
    ":" +
    String(Math.floor(seconds % 60)).padStart(2, "0")
  );
}

export async function screen(element: HTMLElement) {
  if (document.fullscreenElement) return document.exitFullscreen();
  if (element.classList.contains("expanded-screen")) {
    element.classList.remove("expanded-screen");
    return;
  }
  try {
    await element.requestFullscreen();
  } catch {
    element.classList.add("expanded-screen");
  }
}

export const Trust = memo(function Trust() {
  return (
    <section className="trust" aria-label="Privacy highlights">
      {[
        [
          "M5 11h14v10H5zM8 11V7a4 4 0 1 1 8 0v4M12 15v2",
          "Local processing",
          "Your Timeline file stays on this device.",
        ],
        [
          "M3 4h18v13H3zM9 21h6M12 17v4M8 10l3 3 5-5",
          "No account",
          "Open a file and start editing right away.",
        ],
        [
          "M12 2l8 3v6q0 7-8 11-8-4-8-11V5zM8 11l3 3 5-6",
          "Privacy controls",
          "Manage analytics and cached map tiles.",
        ],
      ].map(([d, name, text]) => (
        <div key={name}>
          <svg
            width="25"
            height="25"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d={d} />
          </svg>
          <div>
            <b>{name}</b>
            <small>{text}</small>
          </div>
        </div>
      ))}
    </section>
  );
});

export const FAQs = memo(function FAQs() {
  return (
    <>
      {[
        [
          "Is WayFrames free?",
          "Yes. You can create and download films for free. WayFrames is open source.",
        ],
        [
          "Can I use my phone?",
          "Yes. Keep the tab open. If your phone runs low on memory, try 720p or switch to a desktop.",
        ],
        [
          "Why does the map look blurry?",
          "Zooming past the available satellite detail can soften the map. Let the tiles load, retry missing tiles or choose a wider view.",
        ],
        [
          "How long will rendering take?",
          "Duration, frame rate, resolution, map downloads and your device all affect export time. Watch the progress panel for completed frames.",
        ],
        [
          "Which browser should I use?",
          "Try an up-to-date Chrome or Edge for desktop exports. Available video formats depend on your browser and device.",
        ],
        [
          "Why did my export fail?",
          "Check your connection and free storage. Retry with fewer tabs open, a lower resolution or WebM if MP4 is unavailable.",
        ],
        [
          "Is my location history uploaded?",
          "The file is processed locally. Map providers receive requests for visible areas, which can reveal approximate locations.",
        ],
      ].map(([q, a]) => (
        <details key={q}>
          <summary>{q}</summary>
          <p>{a}</p>
        </details>
      ))}
    </>
  );
});

const repo = "https://github.com/joynalbokhsho/WayFrames";
export const BadgeLinks = memo(function BadgeLinks() {
  const [info, setInfo] = useState<{ stars?: number }>({});
  useEffect(() => {
    const node = document.querySelector(".badges");
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      fetch("/api/project")
        .then((r) => r.json())
        .then((data) => {
          if (data && typeof data === "object") setInfo(data);
        })
        .catch(() => {});
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="badges">
      <a href={repo + "/stargazers"}>
        ☆ {info.stars?.toLocaleString() ?? "Stars"}
      </a>
      <a href={repo + "/releases/tag/v" + version}>Release v{version}</a>
      <a href="/terms/#source">Open source · AGPLv3</a>
    </div>
  );
});

export const Extras = memo(function Extras() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([e]) =>
      setShow(!e.isIntersecting),
    );
    observer.observe(document.querySelector("header"));
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape")
        document
          .querySelector(".expanded-screen")
          ?.classList.remove("expanded-screen");
    };
    document.addEventListener("keydown", escape);
    return () => {
      observer.disconnect();
      document.removeEventListener("keydown", escape);
    };
  }, []);
  return show ? (
    <a className="to-top" aria-label="Back to top" href="#top">
      ↑
    </a>
  ) : null;
});
