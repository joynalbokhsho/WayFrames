import { dayLabel } from "./insights";
import { website } from "./render";
export async function report(
  kind: "PDF" | "CSV",
  s,
  info,
  dist,
  years,
  facts,
  miles,
) {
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
    return new Blob([csv.map((r) => r.join(",")).join("\r\n")], {
      type: "text/csv;charset=utf-8",
    });
  }
  await document.fonts.ready;
  const c = document.createElement("canvas"),
    W = (c.width = 1080),
    H = (c.height = 1350),
    g = c.getContext("2d");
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
    text(
      website ? "© " + website : "MY TRAVEL TIMELINE",
      74,
      H - 66,
      23,
      muted,
    );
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
  return pdf.output("blob");
}
