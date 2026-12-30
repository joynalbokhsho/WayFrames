import React, { useEffect, useState, useRef } from "react";
import {
  designs,
  slides,
  drawCard,
  period,
  qualities,
  ratios,
  size,
  themes,
  type Settings,
  type Design,
  type Journey,
} from "./cards";
import "./gallery.css";

function defaults(kind: Design): Settings {
  const satellite = ["Heatmap", "Travel map", "Video thumbnail"].includes(kind);
  return {
    title: "",
    ratio: kind === "Video thumbnail" ? "16:9" : "9:16",
    quality: "Full HD",
    theme: satellite ? "Satellite" : kind === "Route art" ? "Neon" : "Dark",
    dates: true,
    distance: true,
    locations: true,
  };
}
function save(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "WayFrames-" + name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
function fileName(kind: Design, o: Settings, i: number) {
  return (
    kind.replaceAll(" ", "-") +
    (kind === "Travel Wrapped" ? "-" + (i + 1) : "") +
    "-" +
    o.ratio.replace(":", "x") +
    ".png"
  );
}
async function imageFile(kind: Design, data: Journey, o: Settings, i: number) {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  try {
    drawCard(canvas, kind, data, o, i);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject())),
    );
    return new File([blob], fileName(kind, o, i), { type: "image/png" });
  } finally {
    canvas.width = canvas.height = 1;
  }
}
function Thumb({ kind, data }: { kind: Design; data: Journey }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        drawCard(el, kind, data, { ...defaults(kind), ratio: "1:1" }, 0, true);
        observer.disconnect();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [kind, data.s, data.map, data.info, data.dist]);
  return <canvas ref={ref} aria-hidden="true" />;
}
type Props = { data: Journey; report: (kind: "CSV" | "PDF") => Promise<Blob> };
function FormatPreview({
  data,
  settings,
  ratio,
}: {
  data: Journey;
  settings: Settings;
  ratio: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    drawCard(ref.current, "Travel map", data, { ...settings, ratio }, 0, true);
  }, [data, settings, ratio]);
  return <canvas ref={ref} aria-hidden="true" />;
}
function Studio({
  kind,
  data,
  report,
  close,
}: Props & { kind: Design | "All"; close: () => void }) {
  const all = kind === "All";
  const [design, choose] = useState<Design>(all ? "Travel map" : kind);
  const [settings, set] = useState(defaults(design));
  const [slide, go] = useState(0);
  const [result, show] = useState<{
    url: string;
    file: File;
    settings: Settings;
    design: Design;
    slide: number;
  }>(null);
  const preview =
    result?.settings === settings &&
    result.design === design &&
    result.slide === slide
      ? result
      : null;
  const [message, status] = useState("");
  const [archiveUrl, setArchiveUrl] = useState("");
  const archiveName = all ? "Journey.zip" : "Wrapped.zip";
  useEffect(
    () => () => {
      if (archiveUrl) URL.revokeObjectURL(archiveUrl);
    },
    [archiveUrl],
  );
  const [busy, lock] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef(false);
  useEffect(() => {
    cancel.current = false;
    dialog.current.showModal();
    return () => {
      cancel.current = true;
    };
  }, []);
  useEffect(() => {
    let stale = false,
      url = "";
    setArchiveUrl("");
    show(null);
    status("");
    const timer = setTimeout(() => {
      imageFile(design, data, settings, slide)
        .then((file) => {
          if (stale) return;
          url = URL.createObjectURL(file);
          show({ url, file, settings, design, slide });
        })
        .catch(() => {
          if (!stale) status("Preview failed. Try a lower resolution.");
        });
    }, 130);
    return () => {
      stale = true;
      clearTimeout(timer);
      if (url) URL.revokeObjectURL(url);
    };
  }, [settings, slide, design, data.s, data.map, data.info, data.dist]);
  const privateMode =
    !settings.locations || !settings.distance || !settings.dates;
  async function archive() {
    lock(true);
    try {
      const { zipSync } = await import("fflate");
      const entries: Record<string, Uint8Array> = {};
      for (const k of all ? designs : [design]) {
        const count = k === "Travel Wrapped" ? slides.length : 1;
        for (let i = 0; i < count; i++) {
          if (cancel.current) return;
          status("Preparing " + k + " · " + (i + 1) + " / " + count);
          const file = await imageFile(k, data, settings, i);
          entries[file.name] = new Uint8Array(await file.arrayBuffer());
        }
      }
      if (all && !privateMode)
        for (const k of ["PDF", "CSV"] as const) {
          if (cancel.current) return;
          status("Preparing " + k);
          entries["Report." + k.toLowerCase()] = new Uint8Array(
            await (await report(k)).arrayBuffer(),
          );
        }
      if (cancel.current) return;
      const archiveBlob = new Blob(
        [zipSync(entries, { level: 0 }) as BlobPart],
        { type: "application/zip" },
      );
      setArchiveUrl(URL.createObjectURL(archiveBlob));
      save(archiveBlob, archiveName);
      status("ZIP ready");
    } catch {
      status("Could not create ZIP. Try HD or download individual images.");
    } finally {
      lock(false);
    }
  }
  async function share() {
    try {
      await navigator.share({ files: [preview.file] });
    } catch (e) {
      if (e.name !== "AbortError")
        status("Sharing unavailable. Download the PNG instead.");
    }
  }
  const wrapped = design === "Travel Wrapped";
  return (
    <dialog
      className="map-dialog share-studio"
      ref={dialog}
      aria-labelledby="studio-title"
      onClose={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) dialog.current.close();
      }}
    >
      <div>
        <button
          className="map-close"
          aria-label="Close preview"
          onClick={() => dialog.current.close()}
        >
          ×
        </button>
        <h3 id="studio-title">{all ? "Download all" : design}</h3>
        <div className="studio-body">
          <div className="proof">
            {preview ? (
              <img alt={design + " preview"} src={preview.url} />
            ) : (
              <span>{message || "Preparing preview…"}</span>
            )}
            {wrapped && (
              <div className="slide-control">
                <button
                  disabled={busy}
                  aria-label="Previous slide"
                  onClick={() =>
                    go((slide + slides.length - 1) % slides.length)
                  }
                >
                  ←
                </button>
                {slide + 1} / {slides.length}
                <button
                  disabled={busy}
                  aria-label="Next slide"
                  onClick={() => go((slide + 1) % slides.length)}
                >
                  →
                </button>
              </div>
            )}
          </div>
          <fieldset disabled={busy}>
            {all && (
              <label>
                Preview design
                <select
                  value={design}
                  onChange={(e) => {
                    go(0);
                    choose(e.target.value as Design);
                  }}
                >
                  {designs.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Custom title
              <input
                type="text"
                maxLength={54}
                placeholder={wrapped ? slides[slide] : design}
                value={settings.title}
                onChange={(e) => set({ ...settings, title: e.target.value })}
              />
            </label>
            <div className="studio-selects">
              {[
                ["theme", "Theme", themes],
                ["quality", "Quality", Object.keys(qualities)],
              ].map(([key, label, values]: [string, string, string[]]) => (
                <label key={key}>
                  {label}
                  <select
                    value={settings[key]}
                    onChange={(e) =>
                      set({ ...settings, [key]: e.target.value })
                    }
                  >
                    {values.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div>Aspect ratio · {size(settings).join(" × ")}</div>
            <div className="ratio-group">
              {ratios.map((r) => (
                <button
                  key={r}
                  aria-pressed={settings.ratio === r}
                  onClick={() => set({ ...settings, ratio: r })}
                >
                  {design === "Travel map" && (
                    <FormatPreview data={data} settings={settings} ratio={r} />
                  )}
                  {r}
                </button>
              ))}
            </div>
            <div>Show on images</div>
            <div className="privacy">
              {["locations", "dates", "distance"].map((k) => (
                <label key={k}>
                  <input
                    type="checkbox"
                    checked={settings[k]}
                    onChange={(e) =>
                      set({ ...settings, [k]: e.target.checked })
                    }
                  />
                  {k}
                </label>
              ))}
            </div>
            <small>
              {!settings.locations
                ? "Maps become charts and place names are hidden. "
                : "Review routes and titles before sharing. "}
              {all &&
                (privateMode
                  ? "ZIP includes images only."
                  : "ZIP includes all designs, Wrapped slides, PDF and CSV.")}
            </small>
            <div className="studio-actions">
              {all ? (
                <button className="cta" disabled={!preview} onClick={archive}>
                  Download ZIP ↓
                </button>
              ) : (
                <>
                  <button
                    className="cta"
                    disabled={!preview}
                    onClick={() => save(preview.file, preview.file.name)}
                  >
                    Download PNG ↓
                  </button>
                  {preview &&
                    navigator.canShare?.({ files: [preview.file] }) && (
                      <button onClick={share}>Share ↗</button>
                    )}
                  {wrapped && (
                    <button disabled={!preview} onClick={archive}>
                      All slides ZIP ↓
                    </button>
                  )}
                </>
              )}
            </div>
          </fieldset>
        </div>
        <div role="status">
          {message}{" "}
          {archiveUrl && (
            <a href={archiveUrl} download={"WayFrames-" + archiveName}>
              Save ZIP again ↓
            </a>
          )}
        </div>
      </div>
    </dialog>
  );
}
export function ShareGallery({ data, report }: Props) {
  const [active, open] = useState<Design | "All">(null);
  const [message, status] = useState("");
  async function download(kind: "PDF" | "CSV") {
    status("Preparing " + kind + "…");
    try {
      save(await report(kind), kind === "PDF" ? "report.pdf" : "daily.csv");
      status("");
    } catch {
      status("Download failed. Please try again.");
    }
  }
  return (
    <section className="report-downloads" aria-label="Travel report downloads">
      <div className="ins-panel">
        <div className="gallery-head">
          <div>
            <h3>Save &amp; share your journey</h3>
            <small>{period(data.s)}</small>
          </div>
          <button
            className="cta"
            disabled={!data.map}
            onClick={() => open("All")}
          >
            Download all ↓
          </button>
        </div>
        <div className="gallery-grid">
          {designs.map((k) => (
            <button
              key={k}
              aria-haspopup="dialog"
              disabled={
                !data.map &&
                ["Travel map", "Heatmap", "Video thumbnail"].includes(k)
              }
              onClick={() => open(k)}
            >
              <Thumb kind={k} data={data} />
              <span>{k}</span>
            </button>
          ))}
        </div>
        <div className="ins-tools">
          <b>Detailed reports</b>
          <button onClick={() => download("PDF")}>PDF ↓</button>
          <button onClick={() => download("CSV")}>CSV ↓</button>
          <small role="status">{message}</small>
        </div>
        {active && (
          <Studio
            kind={active}
            data={data}
            report={report}
            close={() => open(null)}
          />
        )}
      </div>
    </section>
  );
}
