'use client';
import { listProjects, type Filters } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';
import { ProjectCard } from './ProjectCard';
import { EmptyState, ErrorBox, LinkButton, Spinner } from './ui';
import { isConfigured } from '@/lib/supabase/client';

export function ProjectRail({ filters, emptyTitle, emptyText }: { filters: Filters; emptyTitle: string; emptyText: string }) {
  const { data, loading, error } = useAsync(() => listProjects({ limit: 3, ...filters }), [JSON.stringify(filters)]);
  if (!isConfigured()) return <EmptyState title="Waiting for a database" text="Connect Supabase to see live projects here." />;
  if (loading) return <Spinner />;
  if (error) return <ErrorBox message={error} />;
  if (!data?.items.length) return <EmptyState title={emptyTitle} text={emptyText} action={<LinkButton href="/submit">Submit a project</LinkButton>} />;
  return <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{data.items.map((p, i) => <ProjectCard key={p.id} p={p} index={i} />)}</div>;
}
