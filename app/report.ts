import { dayLabel } from "./insights";
import { website } from "./render";
function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "WayFrames-" + name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export async function save(kind, s, info, dist, years, facts, miles, map) {
  const days = new Map<string, number>([[s.pts[0].date, 0], ...s.days]);
  const unit = miles ? "mi" : "km";
  const peak = [...days].sort((a, b) => b[1] - a[1])[0];
  if (kind === "CSV") {
    const csv = [
      ["Date", "Distance (" + unit + ")", "Active (>1 km)"],
      ...[...days].map(([day, d]) => [
        day,
        (d * (miles ? 0.621371 : 1)).toFixed(3),
        d > 1 ? "Yes" : "No",
      ]),
    ];
    return download(
      new Blob([csv.map((r) => r.join(",")).join("\r\n")], {
        type: "text/csv;charset=utf-8",
      }),
      "daily.csv",
    );
  }
  await document.fonts.ready;
  const landscape = kind === "Travel map 16:9";
  const c = document.createElement("canvas"),
    W = (c.width = landscape ? 1920 : 1080),
    H = (c.height =
      kind === "Story" || kind === "Travel map 9:16"
        ? 1920
        : kind === "Square" || landscape
          ? 1080
          : 1350);
  const g = c.getContext("2d");
  function png() {
    return new Promise<Blob>((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject())),
    );
  }
  function text(
    value,
    x,
    y,
    size,
    color = "#f2f7ee",
    weight = 650,
    width = 920,
  ) {
    g.font = weight + " " + size + "px Montserrat Variable, sans-serif";
    g.fillStyle = color;
    g.fillText(String(value), x, y, width);
  }
  const green = "#bdff91",
    muted = "#acc7bc";
  function base() {
    const fill = g.createLinearGradient(0, 0, W, H);
    fill.addColorStop(0, "#214839");
    fill.addColorStop(0.6, "#0c1b19");
    fill.addColorStop(1, "#132c27");
    g.fillStyle = fill;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = "#71d3ac28";
    g.lineWidth = 2;
    for (let i = 0; i < 18; i++) {
      g.beginPath();
      g.ellipse(W, 0, 240 + i * 18, 390 + i * 17, 0.45, 0, Math.PI * 2);
      g.stroke();
    }
    text("WayFrames", 74, 100, 46, green);
    text(
      dayLabel(s.pts[0].date) + "  –  " + dayLabel(s.pts.at(-1).date),
      74,
      160,
      29,
      muted,
    );
    if (website && kind !== "PDF") {
      g.textAlign = "center";
      text("© " + website, W / 2, H - 56, 32, "#fff");
      g.textAlign = "left";
    } else text("MY TRAVEL TIMELINE", 74, H - 66, 23, muted);
  }
  if (kind.startsWith("Travel map")) {
    const scale = Math.min(
      (landscape ? 1020 : 902) / Math.max(s.full.w, 0.00001),
      (landscape ? 870 : 930) / Math.max(s.full.h, 0.00001),
    );
    const x = (p) => (landscape ? 1310 : W / 2) + (p.x - s.full.x) * scale;
    const y = (p) => (landscape ? 520 : 980) + (p.y - s.full.y) * scale;
    g.fillStyle = "#102d29";
    g.fillRect(0, 0, W, H);
    for (const tile of map.tiles) {
      const side = scale / tile.n + 0.5;
      g.drawImage(tile.img, x(tile), y(tile), side, side);
    }
    const shade = landscape
      ? g.createLinearGradient(0, 0, W, 0)
      : g.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, "#061512");
    shade.addColorStop(0.2, "#061512d9");
    shade.addColorStop(landscape ? 0.65 : 0.5, "#06151255");
    shade.addColorStop(
      landscape ? 0.94 : 0.8,
      landscape ? "#06151277" : "#061512d9",
    );
    shade.addColorStop(1, "#061512");
    g.fillStyle = shade;
    g.fillRect(0, 0, W, H);
    const route = new Path2D();
    for (const p of s.pts) {
      if (p.cut) route.moveTo(x(p), y(p));
      else route.lineTo(x(p), y(p));
    }
    g.lineCap = g.lineJoin = "round";
    const ink = landscape
      ? g.createLinearGradient(800, 85, 1820, 955)
      : g.createLinearGradient(0, 510, W, 1450);
    ink.addColorStop(0, "#55eaff");
    ink.addColorStop(0.55, green);
    ink.addColorStop(1, "#ffda70");
    g.strokeStyle = "#041410ba";
    g.lineWidth = 9;
    g.stroke(route);
    g.shadowColor = "#59ffcb";
    g.shadowBlur = 14;
    g.strokeStyle = ink;
    g.lineWidth = 4;
    g.stroke(route);
    for (const p of [s.pts[0], s.pts.at(-1)]) {
      g.beginPath();
      g.arc(x(p), y(p), 11, 0, Math.PI * 2);
      g.fillStyle = "#10382c";
      g.fill();
      g.strokeStyle = "#fff";
      g.stroke();
    }
    g.shadowBlur = 0;
    const dates =
      dayLabel(s.pts[0].date) + "  –  " + dayLabel(s.pts.at(-1).date);
    const active = s.active + (s.active === 1 ? " active day" : " active days");
    if (landscape) {
      text("M Y   T R A V E L   M A P", 96, 335, 26, green);
      text(dist(s.km), 96, 458, 94, "#fff", 800, 625);
      text(dates, 96, 533, 34, "#fff", 600, 625);
      text(active, 96, 606, 36, green);
      text(
        website ? "© " + website : "WayFrames",
        96,
        910,
        34,
        "#fff",
        650,
        625,
      );
    } else {
      g.textAlign = "center";
      text("M Y   T R A V E L   M A P", 540, 259, 27, green);
      text(dist(s.km), 540, 372, 105, "#fff", 800);
      text(dates, 540, 437, 35);
      text(active, 540, 1550, 44);
      if (website) text("© " + website, W / 2, 1626, 38, "#fff");
      else text("WayFrames", 540, 1626, 38, green, 800);
    }
    g.textAlign = "center";
    if (map.tiles.length)
      text(
        "Sentinel-2 cloudless by EOX · Modified Copernicus Sentinel data 2016 · CC BY 4.0 · Colours changed",
        W / 2,
        landscape ? 1035 : 1710,
        19,
        muted,
        500,
      );
    return png();
  }
  base();
  text(dist(s.km), 74, 0.3 * H, 118, green, 750);
  text(info.badges[0][1], 74, 0.3 * H + 72, 52);
  const months = new Map<string, number>();
  for (const [date, d] of days) {
    const key = date.slice(0, 7);
    months.set(key, (months.get(key) || 0) + d);
  }
  const values = [...months.values()],
    highest = Math.max(...values);
  const w = 920 / values.length;
  values.forEach((v, i) => {
    const h = Math.max(2, (v / highest) * 0.15 * H);
    g.fillStyle = v === highest ? green : "#58b79a";
    g.fillRect(74 + i * w, H * 0.6 - h, Math.min(w * 0.82, 84), h);
  });
  text(
    "Monthly distance · " +
      months.size +
      " recorded " +
      (months.size === 1 ? "month" : "months"),
    74,
    H * 0.6 + 42,
    25,
    muted,
  );
  const fields = [
    ["Active days", s.active],
    ["Cities & towns nearby", info.cities.length],
    ["Longest day", dist(peak[1])],
    ["Countries", info.countries.length],
  ];
  fields.forEach(([label, val], i) => {
    const x = 74 + (i % 2) * 478,
      y = H * 0.714 + Math.floor(i / 2) * 0.114 * H;
    text(label, x, y, 26, muted);
    text(val, x, y + 53, 45, "#fff", 700, 430);
  });
  if (kind !== "PDF") {
    return download(await png(), kind + ".png");
  }
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "px", format: [W, H] });
  const page = () =>
    pdf.addImage(c.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, W, H);
  page();
  const sections = [
    ["Journey highlights", facts],
    ["Transportation", info.modes.map(([name, km]) => [name, dist(km)])],
    [
      "Nearby places · estimated",
      info.cities.map((city) => [city.key, city.days.size + " days"]),
    ],
    ["Distance by month", [...months].map(([m, d]) => [m, dist(d)])],
    [
      "Years in selected period",
      years.map((y) => [
        y.year + " · " + y.active + " active days",
        dist(y.km),
      ]),
    ],
  ];
  for (const [title, list] of sections) {
    for (let i = 0; i < list.length; i += 15) {
      pdf.addPage([W, H]);
      base();
      text(title, 74, 252, 44, green);
      list.slice(i, i + 15).forEach(([k, v], j) => {
        text(k, 74, 330 + j * 60, 25, muted, 550, 490);
        text(v, 595, 330 + j * 60, 26, "#fff", 650, 410);
      });
      text(
        "Place estimates · GeoNames via cities.json (CC BY 4.0) / Natural Earth",
        74,
        H - 125,
        21,
        muted,
      );
      page();
    }
  }
  download(pdf.output("blob"), "report.pdf");
}
