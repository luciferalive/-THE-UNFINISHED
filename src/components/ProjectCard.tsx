'use client';
import Link from 'next/link';
import { motion } from 'framer-motion';
import type { Project } from '@/lib/types';
import { categoryLabel } from '@/lib/constants';
import { Avatar, Chip, ModeBadge, Progress, StatusDot, Thumb } from './ui';
import { nameOf, timeAgo, cn } from '@/lib/utils';

export function ProjectCard({ p, layout = 'grid', index = 0 }: { p: Project; layout?: 'grid' | 'list'; index?: number }) {
  const skills = (p.project_skills ?? []).map((s) => s.skill);
  const list = layout === 'list';
  return (
    <motion.article initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.5, delay: Math.min(index, 6) * 0.05 }}
      className="group relative">
      <Link href={`/projects/${p.id}`} className={cn('flex h-full border border-line bg-card transition-all duration-500 hover:-translate-y-1 hover:border-paper/60', list ? 'flex-col md:flex-row' : 'flex-col')}>
        <div className={cn('relative overflow-hidden', list ? 'h-44 md:h-auto md:w-64 md:shrink-0' : 'aspect-[16/10]')}>
          <div className="h-full w-full transition-transform duration-700 group-hover:scale-105"><Thumb id={p.id} title={p.title} src={p.cover_url} /></div>
          <div className="absolute left-3 top-3 bg-ink/80 px-2 py-1 backdrop-blur"><ModeBadge mode={p.mode} /></div>
        </div>
        <div className="flex flex-1 flex-col gap-3 p-5">
          <div className="flex items-center justify-between gap-3"><span className="label">{categoryLabel(p.category)}</span><StatusDot status={p.status} /></div>
          <h3 className="font-display text-2xl font-bold leading-tight tracking-tight transition-colors group-hover:text-ember">{p.title}</h3>
          <p className="line-clamp-2 text-sm text-mute">{p.short_description}</p>
          <Progress value={p.completion} />
          {skills.length > 0 && <div className="flex flex-wrap gap-1.5">{skills.slice(0, 4).map((s) => <Chip key={s}>{s}</Chip>)}{skills.length > 4 && <Chip>+{skills.length - 4}</Chip>}</div>}
          <div className="mt-auto flex items-center justify-between border-t border-line pt-3 text-xs text-mute">
            <span className="flex items-center gap-2"><Avatar src={p.owner?.avatar_url} name={nameOf(p.owner)} size={20} />{nameOf(p.owner)}</span>
            <span className="font-mono">{timeAgo(p.updated_at)}</span>
          </div>
        </div>
      </Link>
    </motion.article>
  );
}
