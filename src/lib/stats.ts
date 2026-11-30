/** Wilson score interval for a binomial proportion (95 % by default). */
export function wilson(k: number, n: number, z = 1.96): [number, number] {
  if (n === 0) return [0, 1];
  const p = k / n, d = 1 + (z * z) / n;
  const c = p + (z * z) / (2 * n), m = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - m) / d), Math.min(1, (c + m) / d)];
}
export const pct = (x: number) => `${Math.round(x * 100)}%`;
export function inc<K>(m: Map<K, number>, k: K, by = 1) { m.set(k, (m.get(k) ?? 0) + by); }
export function top<K>(m: Map<K, number>, n = 10): [K, number][] {
  return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).slice(0, n);
}
