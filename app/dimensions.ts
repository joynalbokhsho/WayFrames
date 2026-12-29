export function dimensions(o, base) {
  const [a, b] = o.ratio.split(":").map(Number);
  return [a, b].map((v) => Math.round((base * v) / Math.min(a, b) / 2) * 2);
}
