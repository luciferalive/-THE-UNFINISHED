export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '-';
  const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  const t: [number, string][] = [[31536000, 'y'], [2592000, 'mo'], [604800, 'w'], [86400, 'd'], [3600, 'h'], [60, 'm']];
  for (const [n, u] of t) if (s >= n) return `${Math.floor(s / n)}${u} ago`;
  return 'just now';
}
export const fmtDate = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
export const nameOf = (p?: { username: string; display_name: string | null } | null) => p?.display_name || p?.username || 'Unknown';
// Deterministic hash for generative thumbnails
export function hash(str: string): number { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function safeIlike(q: string) { return q.replace(/[%_,()\\]/g, ' ').trim().slice(0, 80); }
