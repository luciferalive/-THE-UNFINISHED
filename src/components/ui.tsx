'use client';
import Link from 'next/link';
import { cn, hash } from '@/lib/utils';
import { MODES, STATUS_LABEL, type Mode } from '@/lib/constants';
import { Loader2 } from 'lucide-react';

export function Button({ variant = 'primary', size, className, loading, children, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger'; size?: 'sm'; loading?: boolean }) {
  return (
    <button {...p} disabled={p.disabled || loading} className={cn('btn', variant === 'primary' && 'btn-primary', variant === 'ghost' && 'btn-ghost', variant === 'danger' && 'btn-danger', size === 'sm' && 'btn-sm', className)}>
      {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}{children}
    </button>
  );
}
export function LinkButton({ href, variant = 'primary', size, className, children }: { href: string; variant?: 'primary' | 'ghost'; size?: 'sm'; className?: string; children: React.ReactNode }) {
  return <Link href={href} className={cn('btn', variant === 'primary' ? 'btn-primary' : 'btn-ghost', size === 'sm' && 'btn-sm', className)}>{children}</Link>;
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label mb-2 block">{label}</span>{children}
      {hint && !error && <span className="mt-1.5 block text-xs text-mute">{hint}</span>}
      {error && <span role="alert" className="mt-1.5 block text-xs text-ember">{error}</span>}
    </label>
  );
}
export const Input = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cn('input', p.className)} />;
export const Textarea = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea rows={4} {...p} className={cn('input resize-y', p.className)} />;
export const Select = (p: React.SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cn('input appearance-none', p.className)} />;

export function ModeBadge({ mode }: { mode: Mode }) {
  const m = MODES[mode];
  return <span className={cn('inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.16em]', m.color)}><span className="h-1.5 w-1.5 rounded-full bg-current" />{m.label}</span>;
}
export function StatusDot({ status }: { status: string }) {
  const c = status === 'open' ? 'bg-mint' : status === 'resurrected' ? 'bg-violet' : status === 'in_transfer' ? 'bg-ember' : 'bg-mute';
  return <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-mute"><span className={cn('h-2 w-2 rounded-full', c, status === 'open' && 'animate-pulseDot')} />{STATUS_LABEL[status] ?? status}</span>;
}
export function Chip({ children }: { children: React.ReactNode }) { return <span className="border border-line px-2 py-1 font-mono text-[11px] text-mute">{children}</span>; }
export function Progress({ value }: { value: number }) {
  return (
    <div className="flex items-center gap-3" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label="Completion">
      <div className="h-[3px] flex-1 bg-line"><div className="h-full bg-gradient-to-r from-ember to-violet transition-all duration-700" style={{ width: `${value}%` }} /></div>
      <span className="font-mono text-[11px] text-paper">{value}%</span>
    </div>
  );
}
export function Avatar({ src, name, size = 32 }: { src?: string | null; name: string; size?: number }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt="" width={size} height={size} className="rounded-full object-cover" style={{ width: size, height: size }} />;
  const h = hash(name) % 360;
  return <span aria-hidden className="grid place-items-center rounded-full font-display text-xs font-bold text-ink" style={{ width: size, height: size, background: `hsl(${h} 70% 70%)` }}>{name.slice(0, 1).toUpperCase()}</span>;
}
export function Spinner({ label = 'Loading' }: { label?: string }) {
  return <div role="status" className="flex items-center gap-3 py-16 text-mute"><Loader2 className="h-4 w-4 animate-spin" /><span className="label">{label}</span></div>;
}
export function EmptyState({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="relative border border-dashed border-line px-6 py-16 text-center">
      <svg aria-hidden viewBox="0 0 120 40" className="mx-auto mb-6 h-10 text-line"><path d="M2 30 L38 30 L52 8 L66 34 L80 18 L118 18" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="5 5" /><circle cx="118" cy="18" r="3" fill="#FF6542" /></svg>
      <h3 className="font-display text-2xl font-bold">{title}</h3><p className="mx-auto mt-2 max-w-md text-sm text-mute">{text}</p>{action && <div className="mt-6">{action}</div>}
    </div>
  );
}
export function ErrorBox({ message }: { message: string }) { return <div role="alert" className="border border-ember/40 bg-ember/10 px-4 py-3 text-sm text-ember">{message}</div>; }
export function SectionHead({ index, title, sub, href, cta }: { index: string; title: string; sub?: string; href?: string; cta?: string }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
      <div><span className="label text-ember">{index}</span><h2 className="h-display mt-2 text-4xl md:text-6xl">{title}</h2>{sub && <p className="mt-3 max-w-xl text-sm text-mute">{sub}</p>}</div>
      {href && <Link href={href} className="label flex items-center gap-2 text-paper transition-colors hover:text-ember">{cta ?? 'View all'} →</Link>}
    </div>
  );
}

/** Generative thumbnail: unique, deterministic art from the project id when there is no cover image. */
export function Thumb({ id, title, src, className }: { id: string; title: string; src?: string | null; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt={`Cover for ${title}`} className={cn('h-full w-full object-cover', className)} loading="lazy" />;
  const h = hash(id); const a = h % 360, b = (a + 70 + (h >> 8) % 90) % 360;
  const bars = Array.from({ length: 9 }, (_, i) => ({ x: 20 + i * 34, hgt: 40 + ((h >> (i * 2)) % 150), op: 0.25 + ((h >> i) % 5) / 10 }));
  const done = 30 + (h % 55);
  return (
    <svg viewBox="0 0 340 220" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`Generated artwork for ${title}`} className={cn('h-full w-full', className)}>
      <defs><linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={`hsl(${a} 70% 22%)`} /><stop offset="1" stopColor={`hsl(${b} 60% 10%)`} /></linearGradient></defs>
      <rect width="340" height="220" fill={`url(#g${id})`} />
      {bars.map((r, i) => <rect key={i} x={r.x} y={220 - r.hgt} width="22" height={r.hgt} fill={`hsl(${a} 90% 70%)`} opacity={r.op * (i / 9 < done / 100 ? 1 : 0.25)} />)}
      <path d={`M0 ${70 + (h % 50)} C 90 ${20 + (h % 80)}, 200 ${150 - (h % 60)}, 340 ${60 + (h % 40)}`} stroke="#F4F1EC" strokeOpacity=".35" fill="none" strokeDasharray="4 6" />
      <circle cx={30 + (h % 280)} cy={40 + ((h >> 4) % 60)} r="5" fill="#FF6542" />
    </svg>
  );
}
