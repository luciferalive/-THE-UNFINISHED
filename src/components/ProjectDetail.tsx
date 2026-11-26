'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Bookmark, ExternalLink, Github, Globe, Heart, Pencil, Trash2 } from 'lucide-react';
import { deleteProject, getMembers, getProject } from '@/lib/api';
import { supabase } from '@/lib/supabase/client';
import { useAsync } from '@/lib/useAsync';
import { categoryLabel, MODES } from '@/lib/constants';
import { fmtDate, nameOf, timeAgo } from '@/lib/utils';
import { useAuth } from './AuthProvider';
import { useToast } from './Toast';
import { Comments } from './Comments';
import { RequestModal } from './RequestModal';
import { Avatar, Button, Chip, EmptyState, ErrorBox, LinkButton, ModeBadge, Progress, Spinner, StatusDot, Thumb } from './ui';

type Hist = { id: string; event: string; details: Record<string, unknown>; created_at: string; actor_id: string | null };

export function ProjectDetail() {
  const { id } = useParams<{ id: string }>(); const router = useRouter();
  const { user } = useAuth(); const { toast } = useToast();
  const proj = useAsync(() => getProject(id), [id]);
  const members = useAsync(() => getMembers(id), [id]);
  const hist = useAsync(async () => { const r = await supabase().from('project_history').select('*').eq('project_id', id).order('created_at', { ascending: false }).limit(30); if (r.error) throw new Error(r.error.message); return r.data as Hist[]; }, [id]);
  const mine = useAsync(async () => {
    if (!user) return { liked: false, saved: false, following: false, pending: false };
    const sb = supabase(); const p = proj.data;
    const [l, b, pend] = await Promise.all([
      sb.from('likes').select('project_id').eq('project_id', id).eq('user_id', user.id).maybeSingle(),
      sb.from('bookmarks').select('project_id').eq('project_id', id).eq('user_id', user.id).maybeSingle(),
      p ? sb.from(p.mode === 'collaboration' ? 'collaboration_applications' : p.mode === 'takeover' ? 'takeover_proposals' : 'adoption_requests').select('id').eq('project_id', id).eq('applicant_id', user.id).eq('status', 'pending').maybeSingle() : Promise.resolve({ data: null }),
    ]);
    return { liked: !!l.data, saved: !!b.data, following: false, pending: !!pend.data };
  }, [id, user?.id, proj.data?.mode]);
  const [modal, setModal] = useState(false), [busy, setBusy] = useState(false);

  if (proj.loading) return <Spinner />;
  if (proj.error) return <div className="container-x py-16"><ErrorBox message={proj.error} /></div>;
  const p = proj.data;
  if (!p) return <div className="container-x py-24"><EmptyState title="Project not found" text="It may be a private draft, or it was deleted." action={<LinkButton href="/discover">Discover projects</LinkButton>} /></div>;

  const isOwner = user?.id === p.owner_id;
  const isMember = isOwner || !!members.data?.some((m) => m.user_id === user?.id);
  const m = MODES[p.mode]; const me = mine.data;
  const toggle = async (table: 'likes' | 'bookmarks') => {
    if (!user) return router.push(`/login?next=/projects/${id}`);
    const key = table === 'likes' ? 'liked' : 'saved'; const on = me?.[key];
    const sb = supabase();
    const r = on ? await sb.from(table).delete().eq('project_id', id).eq('user_id', user.id) : await sb.from(table).insert({ project_id: id, user_id: user.id });
    if (r.error) return toast(r.error.message, 'err');
    await mine.reload(); if (table === 'likes') await proj.reload();
  };
  const remove = async () => {
    if (!confirm(`Delete "${p.title}" permanently? This removes applications, tasks and history.`)) return;
    setBusy(true); try { await deleteProject(p.id); toast('Project deleted.'); router.push('/dashboard'); } catch (e) { toast(e instanceof Error ? e.message : 'Delete failed', 'err'); setBusy(false); }
  };
  const Block = ({ title, text }: { title: string; text?: string | null }) => text ? <div className="border-t border-line py-8"><h3 className="label mb-3">{title}</h3><p className="whitespace-pre-wrap text-[15px] leading-relaxed text-paper/90">{text}</p></div> : null;

  return (
    <article>
      <header className="relative border-b border-line">
        <div className="absolute inset-0 -z-10 opacity-40 [mask-image:linear-gradient(to_bottom,black,transparent)]"><Thumb id={p.id} title={p.title} src={p.cover_url} /></div>
        <div className="container-x pb-14 pt-20 md:pt-28">
          <div className="flex flex-wrap items-center gap-5"><ModeBadge mode={p.mode} /><StatusDot status={p.status} /><span className="label">{categoryLabel(p.category)}</span>{p.status === 'draft' && <span className="label text-ember">Draft: only you can see this</span>}</div>
          <h1 className="h-display mt-6 max-w-5xl text-5xl md:text-8xl">{p.title}</h1>
          <p className="mt-6 max-w-2xl text-lg text-paper/80">{p.short_description}</p>
          <div className="mt-8 max-w-md"><Progress value={p.completion} /></div>
          <div className="mt-10 flex flex-wrap items-center gap-3">
            {p.status === 'open' && !isOwner && (user ? (me?.pending ? <span className="btn btn-ghost cursor-default">Request pending</span> : <Button onClick={() => setModal(true)}>{m.action}</Button>) : <LinkButton href={`/login?next=/projects/${p.id}`}>{m.action}</LinkButton>)}
            {isMember && <LinkButton href={`/projects/${p.id}/workspace`} variant="ghost">Open workspace</LinkButton>}
            {isOwner && <><LinkButton href={`/projects/${p.id}/edit`} variant="ghost"><Pencil className="h-3.5 w-3.5" />Edit</LinkButton><Button variant="danger" onClick={remove} loading={busy}><Trash2 className="h-3.5 w-3.5" />Delete</Button></>}
            <button onClick={() => toggle('likes')} className={`btn btn-ghost ${me?.liked ? 'border-ember text-ember' : ''}`} aria-pressed={!!me?.liked}><Heart className={`h-3.5 w-3.5 ${me?.liked ? 'fill-current' : ''}`} />{p.likes_count}</button>
            <button onClick={() => toggle('bookmarks')} className={`btn btn-ghost ${me?.saved ? 'border-violet text-violet' : ''}`} aria-pressed={!!me?.saved} aria-label="Bookmark"><Bookmark className={`h-3.5 w-3.5 ${me?.saved ? 'fill-current' : ''}`} />{me?.saved ? 'Saved' : 'Save'}</button>
          </div>
          {p.status === 'resurrected' && <p className="mt-6 border-l-2 border-violet pl-4 text-sm text-violet">Resurrected {fmtDate(p.resurrected_at)}. Original creator: <Link className="underline" href={`/u/${p.creator?.username}`}>{nameOf(p.creator)}</Link>.</p>}
        </div>
      </header>

      <div className="container-x grid gap-16 py-16 lg:grid-cols-[1fr_340px]">
        <div>
          <Block title="Description" text={p.description || p.short_description} />
          <Block title="Project objectives" text={p.objectives} />
          <Block title="Current problems" text={p.problems} />
          <Block title="Why it stopped" text={p.abandonment_reason} />
          <Block title="Available resources" text={p.resources_summary} />
          {p.screenshots.length > 0 && <div className="border-t border-line py-8"><h3 className="label mb-3">Screenshots</h3><div className="grid gap-3 sm:grid-cols-2">{p.screenshots.map((s) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={s} src={s} alt="Project screenshot" loading="lazy" className="w-full border border-line" />)}</div></div>}
          <div className="border-t border-line py-8" id="rights">
            <h3 className="label mb-3">Ownership and licensing</h3>
            <dl className="grid gap-5 text-sm md:grid-cols-2">
              <div><dt className="label">Ownership declaration</dt><dd className="mt-1">{p.ownership_declaration ? 'The publisher declared they own this project or have the right to share it.' : 'Not declared (draft).'}</dd></div>
              <div><dt className="label">Licence</dt><dd className="mt-1">{p.license || 'Not stated. No usage rights are implied.'}</dd></div>
              <div className="md:col-span-2"><dt className="label">Available usage rights</dt><dd className="mt-1 whitespace-pre-wrap">{p.usage_rights || 'None stated. Do not assume anything about this project is free to use.'}</dd></div>
              {p.transfer_conditions && <div className="md:col-span-2"><dt className="label">Transfer conditions</dt><dd className="mt-1 whitespace-pre-wrap">{p.transfer_conditions}</dd></div>}
            </dl>
            <p className="mt-5 text-xs text-mute">The Unfinished never treats an abandoned project as automatically free to use or own. Any transfer needs explicit permission from the current owner.</p>
          </div>
          <div className="border-t border-line py-8"><h3 className="label mb-4">Development history</h3>
            {hist.loading ? <Spinner /> : !hist.data?.length ? <p className="text-sm text-mute">No history yet.</p> : (
              <ol className="relative space-y-5 border-l border-line pl-6">{hist.data.map((h) => (
                <li key={h.id} className="relative"><span className="absolute -left-[29px] top-1.5 h-2 w-2 rounded-full bg-ember" />
                  <div className="text-sm"><span className="font-medium capitalize">{h.event.replace(/_/g, ' ')}</span><span className="label ml-3">{fmtDate(h.created_at)}</span></div>
                  {h.event === 'ownership_transferred' && <p className="mt-1 text-sm text-mute">Conditions: {String(h.details.agreed_conditions ?? '')}</p>}
                </li>))}</ol>)}
          </div>
          <div className="border-t border-line py-8"><h3 className="label mb-4">Discussion</h3><Comments projectId={p.id} scope="public" ownerId={p.owner_id} /></div>
        </div>

        <aside className="space-y-10 lg:sticky lg:top-24 lg:self-start">
          <div><h3 className="label mb-3">{p.status === 'resurrected' ? 'Current owner' : 'Creator'}</h3>
            <Link href={`/u/${p.owner?.username}`} className="flex items-center gap-3 border border-line p-4 transition-colors hover:border-paper"><Avatar src={p.owner?.avatar_url} name={nameOf(p.owner)} size={44} /><div><div className="font-medium">{nameOf(p.owner)}</div><div className="label">@{p.owner?.username}</div></div></Link>
            {p.original_creator_id !== p.owner_id && <p className="mt-2 text-xs text-mute">Original creator: <Link className="text-paper underline" href={`/u/${p.creator?.username}`}>{nameOf(p.creator)}</Link></p>}
          </div>
          <div><h3 className="label mb-3">Required skills</h3><div className="flex flex-wrap gap-1.5">{p.project_skills?.length ? p.project_skills.map((s) => <Chip key={s.skill}>{s.skill}</Chip>) : <span className="text-sm text-mute">None listed</span>}</div></div>
          <div><h3 className="label mb-3">Technologies</h3><div className="flex flex-wrap gap-1.5">{p.technologies.length ? p.technologies.map((t) => <Chip key={t}>{t}</Chip>) : <span className="text-sm text-mute">None listed</span>}</div></div>
          <div><h3 className="label mb-3">Links</h3><ul className="space-y-2 text-sm">
            {p.github_url && <li><a className="flex items-center gap-2 hover:text-ember" href={p.github_url} target="_blank" rel="noopener noreferrer nofollow"><Github className="h-4 w-4" />Repository</a></li>}
            {p.website_url && <li><a className="flex items-center gap-2 hover:text-ember" href={p.website_url} target="_blank" rel="noopener noreferrer nofollow"><Globe className="h-4 w-4" />Website</a></li>}
            {p.demo_url && <li><a className="flex items-center gap-2 hover:text-ember" href={p.demo_url} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink className="h-4 w-4" />Demo</a></li>}
            {!p.github_url && !p.website_url && !p.demo_url && <li className="text-mute">No links</li>}</ul></div>
          <div><h3 className="label mb-3">Team ({members.data?.length ?? 0})</h3>
            <ul className="space-y-2">{members.data?.map((mm) => <li key={mm.user_id}><Link href={`/u/${mm.profile?.username}`} className="flex items-center gap-3 text-sm hover:text-ember"><Avatar src={mm.profile?.avatar_url} name={nameOf(mm.profile)} size={24} />{nameOf(mm.profile)}<span className="label ml-auto">{mm.title ?? mm.role}</span></Link></li>)}</ul></div>
          <div className="label">Published {fmtDate(p.published_at)} · updated {timeAgo(p.updated_at)}</div>
        </aside>
      </div>
      {modal && user && <RequestModal project={p} userId={user.id} onClose={() => setModal(false)} onDone={() => mine.reload()} />}
    </article>
  );
}
