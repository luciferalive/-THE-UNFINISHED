'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { LayoutGrid, List, X } from 'lucide-react';
import { getFilterOptions, listProjects, type Filters } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { CATEGORIES, MODES, type Mode } from '@/lib/constants';
import { ProjectCard } from './ProjectCard';
import { Button, EmptyState, ErrorBox, Input, LinkButton, Select, Spinner } from './ui';
import { isConfigured } from '@/lib/supabase/client';
import { cn } from '@/lib/utils';

const PAGE = 12;
type Props = { title: string; sub: string; mode?: Mode; status?: string; fixedStatus?: boolean };

function Inner({ title, sub, mode, status: fixedStatus }: Props) {
  const sp = useSearchParams(); const router = useRouter(); const path = usePathname();
  const [layout, setLayout] = useState<'grid' | 'list'>('grid');
  const [q, setQ] = useState(sp.get('q') ?? '');
  const [page, setPage] = useState(0);
  const category = sp.get('category') ?? '', status = fixedStatus ?? (sp.get('status') ?? ''), sort = (sp.get('sort') as Filters['sort']) ?? 'newest';
  const skills = (sp.get('skills') ?? '').split(',').filter(Boolean), techs = (sp.get('techs') ?? '').split(',').filter(Boolean);
  const modeFilter = mode ?? ((sp.get('mode') as Mode) || '');
  const urlQ = sp.get('q') ?? '';

  useEffect(() => { setQ(urlQ); }, [urlQ]);
  useEffect(() => { setPage(0); }, [category, status, sort, sp.get('skills'), sp.get('techs'), modeFilter, urlQ]);

  const set = (k: string, v: string) => {
    const n = new URLSearchParams(sp.toString()); if (v) n.set(k, v); else n.delete(k);
    router.replace(`${path}${n.toString() ? '?' + n : ''}`, { scroll: false });
  };
  const opts = useAsync(getFilterOptions, []);
  const { data, loading, error } = useAsync(() => listProjects({ q: urlQ, category, status, mode: modeFilter, skills, techs, sort, page, limit: PAGE }), [urlQ, category, status, sort, sp.get('skills'), sp.get('techs'), modeFilter, page]);
  const total = data?.total ?? 0; const pages = Math.max(1, Math.ceil(total / PAGE));
  const active = [category && ['Category', category], ...skills.map((s) => ['Skill', s]), ...techs.map((s) => ['Tech', s])].filter(Boolean) as string[][];

  const toggle = (k: 'skills' | 'techs', v: string) => { const cur = k === 'skills' ? skills : techs; set(k, (cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]).join(',')); };

  return (
    <div className="container-x py-16 md:py-24">
      <span className="label text-ember">{mode ? MODES[mode].label : 'Discover'}</span>
      <h1 className="h-display mt-3 text-5xl md:text-8xl">{title}</h1>
      <p className="mt-5 max-w-xl text-mute">{sub}</p>

      <form onSubmit={(e) => { e.preventDefault(); set('q', q.trim()); }} className="mt-12 flex gap-2" role="search">
        <Input aria-label="Search projects" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search names and descriptions…" />
        <Button type="submit">Search</Button>
      </form>

      <div className="mt-4 grid gap-3 md:grid-cols-[repeat(4,1fr)_auto]">
        <Select aria-label="Category" value={category} onChange={(e) => set('category', e.target.value)}><option value="">All categories</option>{CATEGORIES.map(([s, l]) => <option key={s} value={s}>{l}</option>)}</Select>
        {!mode ? <Select aria-label="Mode" value={modeFilter} onChange={(e) => set('mode', e.target.value)}><option value="">All modes</option>{(Object.keys(MODES) as Mode[]).map((m) => <option key={m} value={m}>{MODES[m].label}</option>)}</Select> : <div />}
        {!fixedStatus ? <Select aria-label="Status" value={status} onChange={(e) => set('status', e.target.value)}><option value="">Any status</option><option value="open">Open</option><option value="resurrected">Resurrected</option><option value="in_transfer">In transfer</option></Select> : <div />}
        <Select aria-label="Sort" value={sort} onChange={(e) => set('sort', e.target.value)}><option value="newest">Newest</option><option value="popular">Most popular</option><option value="updated">Recently updated</option></Select>
        <div className="flex border border-line" role="group" aria-label="Layout">
          {([['grid', LayoutGrid], ['list', List]] as const).map(([l, Icon]) => <button key={l} onClick={() => setLayout(l)} aria-pressed={layout === l} aria-label={`${l} layout`} className={cn('px-4 transition-colors', layout === l ? 'bg-paper text-ink' : 'text-mute hover:text-paper')}><Icon className="h-4 w-4" /></button>)}
        </div>
      </div>

      {opts.data && (opts.data.skills.length > 0 || opts.data.techs.length > 0) && (
        <details className="mt-4 border border-line p-4" open={skills.length + techs.length > 0}>
          <summary className="label cursor-pointer">Filter by required skills and technologies</summary>
          <div className="mt-4 grid gap-5 md:grid-cols-2">
            {([['skills', 'Skills', opts.data.skills, skills], ['techs', 'Technologies', opts.data.techs, techs]] as const).map(([k, l, all, sel]) => (
              <div key={k}><div className="label mb-2">{l}</div><div className="flex flex-wrap gap-1.5">{all.slice(0, 40).map((v) => <button key={v} onClick={() => toggle(k, v)} aria-pressed={sel.includes(v)} className={cn('border px-2 py-1 font-mono text-[11px] transition-colors', sel.includes(v) ? 'border-ember bg-ember text-ink' : 'border-line text-mute hover:border-paper hover:text-paper')}>{v}</button>)}{all.length === 0 && <span className="text-xs text-mute">None yet</span>}</div></div>
            ))}
          </div>
        </details>
      )}
      {(active.length > 0 || urlQ) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {urlQ && <button onClick={() => set('q', '')} className="flex items-center gap-1.5 border border-line px-2 py-1 font-mono text-[11px]">“{urlQ}” <X className="h-3 w-3" /></button>}
          {active.map(([k, v]) => <button key={k + v} onClick={() => (k === 'Category' ? set('category', '') : toggle(k === 'Skill' ? 'skills' : 'techs', v))} className="flex items-center gap-1.5 border border-line px-2 py-1 font-mono text-[11px]">{k}: {v} <X className="h-3 w-3" /></button>)}
          <button onClick={() => router.replace(path)} className="label underline underline-offset-4">Clear all</button>
        </div>
      )}

      <div className="label mt-10 flex justify-between border-b border-line pb-3"><span>{loading ? 'Searching…' : `${total} project${total === 1 ? '' : 's'}`}</span><span>Page {page + 1} / {pages}</span></div>
      <div className="mt-8">
        {!isConfigured() ? <EmptyState title="Waiting for a database" text="Connect Supabase to browse live projects." />
          : loading ? <Spinner /> : error ? <ErrorBox message={error} />
          : !data?.items.length ? <EmptyState title="Nothing matches" text="Try fewer filters, or publish the project you wish existed." action={<LinkButton href="/submit">Submit a project</LinkButton>} />
          : <div className={cn('grid gap-5', layout === 'grid' ? 'md:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1')}>{data.items.map((p, i) => <ProjectCard key={p.id} p={p} layout={layout} index={i} />)}</div>}
      </div>
      {pages > 1 && <div className="mt-10 flex justify-center gap-3"><Button variant="ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>← Previous</Button><Button variant="ghost" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next →</Button></div>}
    </div>
  );
}
export function DiscoverView(p: Props) { return <Suspense fallback={<Spinner />}><Inner {...p} /></Suspense>; }
