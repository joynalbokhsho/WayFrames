import { dayLabel } from "./insights";
import { website } from "./render";
import type { story } from "./story";
import type { analyze } from "./insights";

export const designs = [
  "Travel map",
  "Heatmap",
  "Route art",
  "Statistics",
  "Calendar",
  "City explorer",
  "Transport",
  "Achievements",
  "Monthly report",
  "Travel passport",
  "Travel Wrapped",
  "Video thumbnail",
] as const;
export type Design = (typeof designs)[number];
export const slides: Design[] = [
  "Statistics",
  "Monthly report",
  "City explorer",
  "Transport",
  "Achievements",
  "Travel map",
];
export const themes = ["Dark", "Light", "Neon", "Minimal", "Satellite"];
export const ratios = ["9:16", "16:9", "1:1", "4:5"];
export const qualities = { HD: 720, "Full HD": 1080, "4K": 2160 };
export type Settings = {
  title: string;
  theme: string;
  ratio: string;
  quality: string;
  locations: boolean;
  dates: boolean;
  distance: boolean;
};
export type Journey = {
  s: ReturnType<typeof story>;
  info: ReturnType<typeof analyze>;
  dist: (km: number) => string;
  map: any;
};
export function size(o: Settings) {
  const [a, b] = o.ratio.split(":").map(Number),
    unit = qualities[o.quality] / Math.min(a, b);
  return [Math.round(a * unit), Math.round(b * unit)];
}
export function period(s: Journey["s"]) {
  return dayLabel(s.pts[0].date) + " – " + dayLabel(s.pts.at(-1).date);
}
export function drawCard(
  canvas: HTMLCanvasElement,
  design: Design,
  { s, info, dist, map }: Journey,
  o: Settings,
  slide = 0,
  mini = false,
) {
  const wrapped = design === "Travel Wrapped",
    kind = wrapped ? slides[slide] : design;
  const [width, height] = size(o);
  const scale = (mini ? 260 : Math.min(width, height)) / 1080;
  const W = (width * 1080) / Math.min(width, height),
    H = (height * 1080) / Math.min(width, height);
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  const g = canvas.getContext("2d");
  g.scale(scale, scale);
  const light = o.theme === "Light",
    neon = o.theme === "Neon",
    minimal = o.theme === "Minimal";
  const text = light ? "#112f2c" : "#f6f8f1",
    muted = light ? "#395f58" : "#bfd4ce";
  const accent = light
    ? "#06795d"
    : neon
      ? "#3cfff0"
      : minimal
        ? "#faf4df"
        : "#bdff91";
  const secondary = light ? "#46ac98" : neon ? "#e27aff" : "#55c9af";
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(
    0,
    light ? "#f5f7eb" : neon ? "#231241" : minimal ? "#171819" : "#204438",
  );
  bg.addColorStop(1, light ? "#d1ece1" : neon ? "#060922" : "#071311");
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const wide = W > H,
    tall = H > 1500;
  const left = wide ? W * 0.44 : 80,
    top = wide ? 125 : H * 0.34;
  const w = W - left - 80,
    h = H - top - (tall ? 310 : 160);
  const isMap = [
    "Travel map",
    "Route art",
    "Heatmap",
    "Video thumbnail",
  ].includes(kind);
  const geo = o.locations && isMap;
  const zoom = Math.min(
    (w - 72) / Math.max(s.full.w, 1e-6),
    (h - 70) / Math.max(s.full.h, 1e-6),
  );
  const X = (p) => left + w / 2 + (p.x - s.full.x) * zoom,
    Y = (p) => top + h / 2 + (p.y - s.full.y) * zoom;
  const satellite =
    o.locations && o.theme === "Satellite" && map?.tiles?.length;
  if (satellite) {
    for (const tile of map.tiles) {
      const side = zoom / tile.n + 1;
      g.drawImage(tile.img, X(tile), Y(tile), side, side);
    }
    g.fillStyle = geo ? "#03141489" : "#031414da";
    g.fillRect(0, 0, W, H);
    const shade = g.createLinearGradient(0, 0, wide ? W : 0, wide ? 0 : H);
    shade.addColorStop(0, "#051312");
    shade.addColorStop(0.29, "#051312cc");
    shade.addColorStop(0.55, "#05131200");
    shade.addColorStop(1, "#051312e0");
    g.fillStyle = shade;
    g.fillRect(0, 0, W, H);
  } else if (!minimal) {
    g.strokeStyle = light ? "#14725c20" : "#ffffff12";
    g.lineWidth = 2;
    for (let i = 0; i < 17; i++) {
      g.beginPath();
      g.ellipse(
        W * 0.93,
        H * 0.07,
        180 + i * 26,
        280 + i * 28,
        0.65,
        0,
        Math.PI * 2,
      );
      g.stroke();
    }
  }
  function label(
    value: unknown,
    x: number,
    y: number,
    font: number,
    color = text,
    max = W - 160,
    weight = 650,
    align: CanvasTextAlign = "left",
  ) {
    g.font = weight + " " + font + "px Montserrat Variable, sans-serif";
    g.fillStyle = color;
    g.textAlign = align;
    g.fillText(String(value), x, y, max);
  }
  function rect(x, y, width, height, color, r = 10) {
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(x, y, width, height, r);
    g.fill();
  }
  const headline = wide ? W * 0.35 : W - 160,
    titleY = wide ? H * 0.34 : tall ? 235 : 96;
  const metric = o.distance ? dist(s.km) : s.active + " active days";
  label(
    wrapped
      ? "TRAVEL WRAPPED   /   " + (slide + 1) + " OF " + slides.length
      : "WAYFRAMES   /   " + kind.toUpperCase(),
    80,
    titleY,
    26,
    accent,
    headline,
    750,
  );
  label(
    o.title.trim() || kind,
    80,
    titleY + (tall ? 108 : 85),
    kind === "Video thumbnail" ? 94 : 74,
    text,
    headline,
    800,
  );
  label(
    metric,
    80,
    titleY + (tall ? 215 : 167),
    kind === "Video thumbnail" ? 88 : 64,
    accent,
    headline,
    800,
  );
  if (o.dates)
    label(period(s), 80, titleY + (tall ? 279 : 222), 32, muted, headline);
  if (wide && o.distance)
    label(s.active + " active days", 80, titleY + 280, 32, muted, headline);
  const days = new Map<string, number>([[s.pts[0].date, 0], ...s.days]);
  const months = new Map<string, number>();
  for (const [day, d] of days) {
    const key = day.slice(0, 7);
    months.set(key, (months.get(key) || 0) + (o.distance ? d : 1));
  }
  function chart() {
    const values = [...months.values()],
      peak = Math.max(...values, 1),
      step = w / values.length;
    const best = values.indexOf(Math.max(...values));
    label(
      o.distance ? "Monthly distance" : "Recorded days by month",
      left,
      top + 45,
      36,
      text,
      w,
    );
    values.forEach((v, i) => {
      const bar = Math.max(3, (v / peak) * (h - 215));
      rect(
        left + i * step,
        top + h - 100 - bar,
        step * 0.76,
        bar,
        i === best ? accent : secondary,
        Math.min(9, step / 4),
      );
      if (i % Math.ceil(values.length / 6) === 0)
        label(
          o.dates ? [...months.keys()][i] : "#" + (i + 1),
          left + i * step,
          top + h - 58,
          23,
          muted,
          Math.min(w - i * step, step * Math.ceil(values.length / 6) * 0.94),
        );
    });
    label(
      "Peak  ·  " + (o.distance ? dist(values[best]) : values[best] + " days"),
      left,
      top + h,
      33,
      accent,
      w,
    );
  }
  function list(items: (string | number)[][]) {
    if (!items.length) {
      label("No matching place data", left, top + h / 2, 40, muted, w);
      return;
    }
    const row = Math.min(132, h / items.length);
    items.forEach(([name, value, fraction], i) => {
      const y = top + (h - row * items.length) / 2 + i * row;
      const font = Math.min(38, row * 0.51);
      label(name, left, y + row * 0.56, font, text, w * 0.68);
      label(
        value,
        left + w,
        y + row * 0.56,
        font,
        accent,
        w * 0.29,
        700,
        "right",
      );
      rect(left, y + row * 0.8, w, 5, light ? "#163e3420" : "#ffffff20");
      if (fraction)
        rect(left, y + row * 0.8, w * Number(fraction), 5, secondary);
    });
  }
  if (geo) {
    if (kind === "Heatmap") {
      const cells = new Map<number, number>();
      for (const p of s.pts) {
        const id = Math.round(X(p) / 14) + 256 * Math.round(Y(p) / 14);
        cells.set(id, (cells.get(id) || 0) + 1);
      }
      const max = Math.max(...cells.values());
      g.globalCompositeOperation = light ? "multiply" : "screen";
      for (const [id, n] of cells) {
        const x = (id % 256) * 14,
          y = Math.floor(id / 256) * 14;
        const density = Math.log1p(n) / Math.log1p(max),
          r = 22 + 38 * density;
        const glow = g.createRadialGradient(x, y, 0, x, y, r);
        glow.addColorStop(
          0,
          density > 0.6 ? "#ff812c" : density > 0.3 ? "#f8cd39" : "#0fc6a5ac",
        );
        glow.addColorStop(1, "#13988e00");
        g.fillStyle = glow;
        g.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
      g.globalCompositeOperation = "source-over";
    } else {
      const path = new Path2D();
      for (const p of s.pts)
        if (p.cut) path.moveTo(X(p), Y(p));
        else path.lineTo(X(p), Y(p));
      const ink = g.createLinearGradient(left, top, left + w, top + h);
      ink.addColorStop(0, secondary);
      ink.addColorStop(0.56, accent);
      ink.addColorStop(1, light ? "#985513" : neon ? "#ff74dd" : "#ffc86b");
      g.lineJoin = g.lineCap = "round";
      g.strokeStyle = ink;
      g.lineWidth = kind === "Video thumbnail" ? 8 : 4;
      g.shadowBlur = minimal ? 0 : 14 * scale;
      g.shadowColor = secondary;
      g.stroke(path);
      g.shadowBlur = 0;
      if (kind !== "Route art")
        for (const p of [s.pts[0], s.pts.at(-1)]) {
          g.beginPath();
          g.arc(X(p), Y(p), 11, 0, Math.PI * 2);
          g.fillStyle = "#122722";
          g.fill();
          g.stroke();
        }
    }
  } else if (kind === "Monthly report" || isMap) chart();
  else if (kind === "Calendar") {
    const first = Date.parse(s.pts[0].date),
      last = Date.parse(s.pts.at(-1).date);
    const count = 1 + Math.round((last - first) / 86400000),
      start = (new Date(first).getUTCDay() + 6) % 7;
    const peak = Math.max(1, ...days.values());
    const weeks = Math.ceil((count + start) / 7),
      cols = Math.min(
        weeks,
        Math.max(1, Math.ceil(Math.sqrt((weeks * 9 * w) / (h - 130)))),
      );
    const cell = Math.min(
      w / cols,
      (h - 130) / (Math.ceil(weeks / cols) * 9),
      90,
    );
    label(days.size + " recorded days", left, top + 46, 40, text, w);
    for (let i = 0; i < count; i++) {
      const d = days.get(
        new Date(first + i * 86400000).toISOString().slice(0, 10),
      );
      const col = Math.floor((start + i) / 7);
      g.globalAlpha =
        d == null ? 0.12 : o.distance ? 0.3 + 0.7 * Math.sqrt(d / peak) : 1;
      rect(
        left + cell * (col % cols),
        top + 90 + cell * (Math.floor(col / cols) * 9 + ((start + i) % 7)),
        cell * 0.84,
        cell * 0.84,
        accent,
        cell * 0.17,
      );
    }
    g.globalAlpha = 1;
    label(
      o.distance
        ? "Brighter days · more distance"
        : "Highlighted days · activity recorded",
      left,
      top + h,
      26,
      muted,
      w,
    );
  } else if (kind === "City explorer") {
    list(
      info.cities
        .slice(0, 10)
        .map((c, i) => [
          o.locations ? c.key : "Place " + (i + 1),
          c.days.size + " d",
          c.days.size / info.cities[0].days.size,
        ]),
    );
  } else if (kind === "Transport") {
    list(
      info.modes.map(([name, km]) => [
        name,
        o.distance ? dist(km) : Math.round((km / s.km) * 100) + "%",
        km / s.km,
      ]),
    );
  } else if (kind === "Achievements") {
    list(
      info.badges
        .filter((b) => o.distance || !String(b[2]).includes(" km"))
        .map((b) => ["✦  " + b[1], "Earned"]),
    );
  } else if (kind === "Travel passport") {
    const names = [
      ...info.countries,
      ...info.cities.map((c) => c.p.place.city),
    ];
    label(
      info.countries.length +
        (info.countries.length === 1 ? " country  /  " : " countries  /  ") +
        info.cities.length +
        " towns & cities",
      left,
      top + 44,
      34,
      accent,
      w,
    );
    const step = (h - 90) / 3;
    names.slice(0, 6).forEach((name, i) => {
      const x = left + (((i % 2) + 0.5) * w) / 2,
        y = top + 80 + (Math.floor(i / 2) + 0.5) * step;
      g.save();
      g.translate(x, y);
      g.rotate(i % 2 ? 0.05 : -0.05);
      g.strokeStyle = i % 2 ? accent : secondary;
      g.lineWidth = 4;
      g.setLineDash([10, 5]);
      g.beginPath();
      g.ellipse(0, 0, w * 0.225, step * 0.42, 0, 0, 2 * Math.PI);
      g.stroke();
      label(
        i < info.countries.length ? "COUNTRY" : "CITY",
        0,
        -10,
        18,
        muted,
        w * 0.34,
        650,
        "center",
      );
      label(
        o.locations ? name : "Stamp " + (i + 1),
        0,
        30,
        32,
        text,
        w * 0.34,
        750,
        "center",
      );
      g.restore();
    });
  } else {
    list([
      ["Active days", s.active],
      ["Recorded days", days.size],
      ["Towns & cities", info.cities.length],
      ["Countries", info.countries.length],
      [
        o.distance ? "Longest day" : "Recorded points",
        o.distance ? dist(Math.max(...days.values())) : s.pts.length,
      ],
    ]);
  }
  const foot = tall ? H - 193 : H - 84;
  label(website ? "© " + website : "WayFrames", 80, foot, 29, text, W - 160);
  const credit = [
    satellite
      ? "Sentinel-2 cloudless by EOX · Modified Copernicus Sentinel data 2016 · CC BY 4.0 · Colours changed"
      : "",
    ["City explorer", "Travel passport"].includes(kind)
      ? "GeoNames via cities.json · CC BY 4.0 · Natural Earth"
      : "",
  ]
    .filter(Boolean)
    .join("  /  ");
  if (credit) label(credit, 80, foot + 40, 19, muted, W - 160);
}
