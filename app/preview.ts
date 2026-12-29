import { inTrail } from "./story";
// Oversized transparent layer in a fixed map projection. Reuse while panning,
// append completed segments, and rebuild on rewind or a significant zoom.
function build(frame, key, pts, canvas) {
  const { W, H, X, Y, scale, U } = frame;
  const layer = document.createElement("canvas");
  layer.width = Math.ceil(W * 1.6);
  layer.height = Math.ceil(H * 1.6);
  const ctx = layer.getContext("2d")!;
  const left = -X(0) / scale - (0.3 * W) / scale,
    top = -Y(0) / scale - (0.3 * H) / scale;
  const cell = 48 * U,
    cols = Math.ceil(layer.width / cell);
  const grid = new Map<number, number[]>();
  const occupied = new Set<number>();
  const cache = {
    layer,
    ctx,
    key,
    pts,
    scale,
    left,
    top,
    cell,
    cols,
    grid,
    occupied,
    last: 0,
  };
  layers.set(canvas, cache);
  return cache;
}
const layers = new WeakMap<HTMLCanvasElement, ReturnType<typeof build>>();
export function historyLayer(canvas, g, frame, o, palette, glow) {
  const { W, H, U, scale, X, Y, lo, p, pts } = frame;
  const key = [
    W,
    H,
    o.color,
    o.weight,
    o.glow,
    o.history,
    frame.trailStart,
    o.labels,
  ].join("/");
  let c = layers.get(canvas);
  if (
    !c ||
    c.key !== key ||
    c.pts !== pts ||
    lo <= c.last ||
    scale / c.scale < 0.84 ||
    scale / c.scale > 1.22 ||
    X(c.left) > 0 ||
    Y(c.top) > 0 ||
    X(c.left + c.layer.width / c.scale) < W ||
    Y(c.top + c.layer.height / c.scale) < H
  )
    c = build(frame, key, pts, canvas);
  const { layer, ctx, grid, cell, cols, occupied } = c;
  const paths = new Map<number, Path2D>();
  for (let i = c.last + 1; i < lo; i++) {
    const r = pts[i],
      q = pts[i - 1];
    if (r.cut || !inTrail(r.calendarDay, frame.trailStart, p.calendarDay))
      continue;
    const a = (q.x - c.left) * c.scale,
      b = (q.y - c.top) * c.scale,
      u = (r.x - c.left) * c.scale,
      v = (r.y - c.top) * c.scale;
    const x0 = Math.max(0, Math.min(a, u)),
      x1 = Math.min(layer.width, Math.max(a, u));
    const y0 = Math.max(0, Math.min(b, v)),
      y1 = Math.min(layer.height, Math.max(b, v));
    if (x0 > x1 || y0 > y1) continue;
    const ci = r.day % palette.length,
      k = ci * 2 + Number(r.dash);
    if (!paths.has(k)) paths.set(k, new Path2D());
    const path = paths.get(k)!;
    path.moveTo(a, b);
    path.lineTo(u, v);
    if (o.labels) {
      for (let j = Math.floor(y0 / cell); j <= Math.floor(y1 / cell); j++)
        for (let h = Math.floor(x0 / cell); h <= Math.floor(x1 / cell); h++) {
          const id = j * cols + h;
          if (!grid.has(id)) grid.set(id, []);
          grid.get(id)!.push(a, b, u - a, v - b);
        }
    }
    if (i % 8 === 0 && o.glow) {
      const id = Math.floor(u / (3 * U)) + 10000 * Math.floor(v / (3 * U));
      if (!occupied.has(id)) {
        occupied.add(id);
        ctx.globalAlpha = 0.12 * o.glow;
        ctx.drawImage(glow(palette[ci]), u - 6 * U, v - 6 * U, 12 * U, 12 * U);
      }
    }
  }
  c.last = Math.max(0, lo - 1);
  ctx.lineCap = "round";
  for (const [k, path] of paths) {
    ctx.strokeStyle = palette[k >> 1];
    ctx.setLineDash(k % 2 ? [3 * U, 4 * U] : []);
    for (const [w, opacity] of [
      [7, 0.065 * o.glow],
      [3, 0.19 * o.glow],
      [0.92, 0.79],
    ]) {
      if (!opacity) continue;
      ctx.globalAlpha = opacity;
      ctx.lineWidth = w * U * o.weight;
      ctx.stroke(path);
    }
  }
  const dx = X(c.left),
    dy = Y(c.top),
    ratio = scale / c.scale;
  g.drawImage(layer, dx, dy, layer.width * ratio, layer.height * ratio);
  return (u, v) => {
    const x = (u - dx) / ratio,
      y = (v - dy) / ratio;
    let nearest = Infinity;
    for (
      let row = Math.floor(y / cell) - 1;
      row <= Math.floor(y / cell) + 1;
      row++
    )
      for (
        let col = Math.floor(x / cell) - 1;
        col <= Math.floor(x / cell) + 1;
        col++
      ) {
        const values = grid.get(row * cols + col);
        if (!values) continue;
        for (let i = 0; i < values.length; i += 4) {
          const a = x - values[i],
            b = y - values[i + 1],
            vx = values[i + 2],
            vy = values[i + 3];
          const f = Math.min(
            1,
            Math.max(0, (a * vx + b * vy) / (vx * vx + vy * vy || 1)),
          );
          nearest = Math.min(nearest, (a - f * vx) ** 2 + (b - f * vy) ** 2);
        }
      }
    return nearest * ratio * ratio;
  };
}
