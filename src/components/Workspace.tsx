'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { getMembers, getProject, listTasks, setMemberRole, uploadFile } from '@/lib/api';
import { supabase } from '@/lib/supabase/client';
import { useAsync } from '@/lib/useAsync';
import { FILE_TYPES, LIMITS } from '@/lib/constants';
import { cn, fmtDate, nameOf, timeAgo } from '@/lib/utils';
import { useToast } from './Toast';
import { RequireAuth } from './RequireAuth';
import { Comments } from './Comments';
import { Avatar, Button, EmptyState, ErrorBox, Field, Input, LinkButton, Progress, Select, Spinner, Textarea } from './ui';
import type { Member, Project, Task } from '@/lib/types';

const COLS: [Task['status'], string][] = [['todo', 'To do'], ['in_progress', 'In progress'], ['review', 'Review'], ['done', 'Completed']];
const TABS = ['overview', 'tasks', 'milestones', 'updates', 'files', 'discussion', 'team', 'activity'] as const;
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function Board({ p, uid, members }: { p: Project; uid: string; members: Member[] }) {
  const { toast } = useToast(); const { data, loading, error, reload } = useAsync(() => listTasks(p.id), [p.id]);
  const [title, setTitle] = useState(''), [assignee, setAssignee] = useState(''), [drag, setDrag] = useState<string | null>(null), [over, setOver] = useState<string | null>(null);
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); const t = title.trim(); if (!t) return;
    const r = await supabase().from('project_tasks').insert({ project_id: p.id, title: t, created_by: uid, assignee_id: assignee || null }).select('id').single();
    if (r.error) return toast(r.error.message, 'err'); setTitle(''); reload();
  };
  const move = async (id: string, status: Task['status']) => {
    const r = await supabase().from('project_tasks').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
    if (r.error) toast(r.error.message, 'err'); else reload();
  };
  const del = async (id: string) => { const r = await supabase().from('project_tasks').delete().eq('id', id); if (r.error) toast(r.error.message, 'err'); else reload(); };
  if (loading) return <Spinner />; if (error) return <ErrorBox message={error} />;
  return (<div>
    <form onSubmit={add} className="mb-8 flex flex-wrap gap-2"><div className="min-w-[220px] flex-1"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="New task…" aria-label="New task" maxLength={160} /></div>
      <Select aria-label="Assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)} className="!w-auto"><option value="">Unassigned</option>{members.map((m) => <option key={m.user_id} value={m.user_id}>{nameOf(m.profile)}</option>)}</Select><Button type="submit">Add task</Button></form>
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">{COLS.map(([st, label]) => {
      const items = (data ?? []).filter((t) => t.status === st);
      return (
        <section key={st} onDragOver={(e) => { e.preventDefault(); setOver(st); }} onDragLeave={() => setOver(null)} onDrop={() => { if (drag) move(drag, st); setDrag(null); setOver(null); }} aria-label={label}
          className={cn('min-h-[200px] border bg-ink2 p-3 transition-colors', over === st ? 'border-ember' : 'border-line')}>
          <h3 className="label mb-3 flex justify-between"><span>{label}</span><span>{items.length}</span></h3>
          <ul className="space-y-2">{items.map((t) => {
            const who = members.find((m) => m.user_id === t.assignee_id);
            return (<li key={t.id} draggable onDragStart={() => setDrag(t.id)} onDragEnd={() => setDrag(null)} className="cursor-grab border border-line bg-card p-3 active:cursor-grabbing">
              <div className="text-sm">{t.title}</div>
              <div className="mt-2 flex items-center justify-between gap-2"><span className="label flex items-center gap-1.5">{who ? <><Avatar src={who.profile?.avatar_url} name={nameOf(who.profile)} size={16} />{nameOf(who.profile)}</> : 'unassigned'}</span>
                <span className="flex items-center gap-1">
                  <select aria-label={`Move ${t.title}`} value={t.status} onChange={(e) => move(t.id, e.target.value as Task['status'])} className="border border-line bg-ink px-1 py-0.5 font-mono text-[10px] text-mute">{COLS.map(([s, l]) => <option key={s} value={s}>{l}</option>)}</select>
                  {(t.created_by === uid || p.owner_id === uid) && <button onClick={() => del(t.id)} className="px-1 text-mute hover:text-ember" aria-label={`Delete ${t.title}`}>×</button>}</span></div>
            </li>);
          })}</ul>
        </section>);
    })}</div>
    <p className="label mt-3">Drag cards between columns, or use the dropdown on each card.</p></div>);
}

function Milestones({ p, uid }: { p: Project; uid: string }) {
  const { toast } = useToast(); const { data, loading, reload } = useAsync(async () => { const r = await supabase().from('project_milestones').select('*').eq('project_id', p.id).order('due_date', { nullsFirst: false }); if (r.error) throw new Error(r.error.message); return r.data as Row[]; }, [p.id]);
  const [t, setT] = useState(''), [d, setD] = useState('');
  const add = async (e: React.FormEvent) => { e.preventDefault(); if (!t.trim()) return; const r = await supabase().from('project_milestones').insert({ project_id: p.id, title: t.trim(), due_date: d || null, created_by: uid }); if (r.error) return toast(r.error.message, 'err'); setT(''); setD(''); reload(); };
  const toggle = async (m: Row) => { const r = await supabase().from('project_milestones').update({ done: !m.done }).eq('id', m.id); if (r.error) toast(r.error.message, 'err'); else reload(); };
  return (<div className="max-w-2xl"><form onSubmit={add} className="mb-6 flex flex-wrap gap-2"><div className="min-w-[200px] flex-1"><Input value={t} onChange={(e) => setT(e.target.value)} placeholder="Milestone title" aria-label="Milestone title" /></div><Input type="date" value={d} onChange={(e) => setD(e.target.value)} className="!w-auto" aria-label="Due date" /><Button type="submit">Add</Button></form>
    {loading ? <Spinner /> : !data?.length ? <EmptyState title="No milestones" text="Break the finish line into checkpoints." /> : <ul className="divide-y divide-line border border-line">{data.map((m) => <li key={m.id} className="flex items-center gap-4 p-4"><input type="checkbox" checked={m.done} onChange={() => toggle(m)} className="h-4 w-4 accent-[#73D6A3]" aria-label={`Mark ${m.title} ${m.done ? 'not done' : 'done'}`} /><span className={cn('flex-1', m.done && 'text-mute line-through')}>{m.title}</span><span className="label">{m.due_date ? fmtDate(m.due_date) : 'no date'}</span></li>)}</ul>}</div>);
}

function Updates({ p, uid }: { p: Project; uid: string }) {
  const { toast } = useToast(); const { data, loading, reload } = useAsync(async () => { const r = await supabase().from('project_updates').select('*, author:profiles(username,display_name,avatar_url)').eq('project_id', p.id).order('created_at', { ascending: false }); if (r.error) throw new Error(r.error.message); return r.data as Row[]; }, [p.id]);
  const [t, setT] = useState(''), [b, setB] = useState('');
  const add = async (e: React.FormEvent) => { e.preventDefault(); if (!t.trim() || !b.trim()) return toast('Add a title and a body.', 'err'); const r = await supabase().from('project_updates').insert({ project_id: p.id, author_id: uid, title: t.trim(), body: b.trim() }); if (r.error) return toast(r.error.message, 'err'); setT(''); setB(''); reload(); };
  return (<div className="max-w-2xl"><form onSubmit={add} className="mb-8 space-y-3"><Input value={t} onChange={(e) => setT(e.target.value)} placeholder="Update title" aria-label="Update title" maxLength={160} /><Textarea value={b} onChange={(e) => setB(e.target.value)} placeholder="What changed? What is next?" aria-label="Update body" /><Button type="submit">Post update</Button></form>
    {loading ? <Spinner /> : !data?.length ? <EmptyState title="No updates yet" text="Share progress so the team stays in sync." /> : <ul className="space-y-6">{data.map((u) => <li key={u.id} className="border-l-2 border-ember pl-5"><h3 className="font-display text-xl font-bold">{u.title}</h3><div className="label mt-1">{nameOf(u.author)} · {timeAgo(u.created_at)}</div><p className="mt-3 whitespace-pre-wrap text-sm text-paper/90">{u.body}</p></li>)}</ul>}</div>);
}

function Files({ p, uid }: { p: Project; uid: string }) {
  const { toast } = useToast(); const { data, loading, reload } = useAsync(async () => { const r = await supabase().from('project_files').select('*').eq('project_id', p.id).order('created_at', { ascending: false }); if (r.error) throw new Error(r.error.message); return r.data as Row[]; }, [p.id]);
  const [busy, setBusy] = useState(false);
  const up = async (list: FileList | null) => {
    if (!list?.length) return; setBusy(true);
    try { for (const f of Array.from(list)) {
      if (!FILE_TYPES.includes(f.type)) throw new Error(`${f.name}: type not allowed.`); if (f.size > LIMITS.fileBytes) throw new Error(`${f.name}: larger than 25 MB.`);
      const path = await uploadFile('project-files', p.id, f);
      const r = await supabase().from('project_files').insert({ project_id: p.id, uploader_id: uid, name: f.name, storage_path: path, mime_type: f.type, size_bytes: f.size, visibility: 'team' }); if (r.error) throw new Error(r.error.message);
    } toast('Uploaded.'); reload(); } catch (e) { toast(e instanceof Error ? e.message : 'Upload failed', 'err'); } finally { setBusy(false); }
  };
  const open = async (f: Row) => { const r = await supabase().storage.from('project-files').createSignedUrl(f.storage_path, 60); if (r.error) return toast(r.error.message, 'err'); window.open(r.data.signedUrl, '_blank', 'noopener'); };
  const del = async (f: Row) => { if (!confirm(`Delete ${f.name}?`)) return; await supabase().storage.from('project-files').remove([f.storage_path]); const r = await supabase().from('project_files').delete().eq('id', f.id); if (r.error) toast(r.error.message, 'err'); else reload(); };
  return (<div className="max-w-2xl"><label className="btn btn-ghost mb-6 cursor-pointer">{busy ? 'Uploading…' : 'Upload files'}<input type="file" multiple className="sr-only" accept={FILE_TYPES.join(',')} onChange={(e) => up(e.target.files)} disabled={busy} /></label><p className="label mb-4">Private to the team · max 25 MB · pdf, zip, txt, md, json, images</p>
    {loading ? <Spinner /> : !data?.length ? <EmptyState title="No shared files" text="Upload specs, assets and documents your team needs." /> : <ul className="divide-y divide-line border border-line">{data.map((f) => <li key={f.id} className="flex items-center justify-between gap-3 p-4"><button onClick={() => open(f)} className="truncate text-left hover:text-ember">{f.name}</button><span className="label shrink-0">{(f.size_bytes / 1024).toFixed(0)} KB</span>{(f.uploader_id === uid || p.owner_id === uid) && <button className="label hover:text-ember" onClick={() => del(f)}>Delete</button>}</li>)}</ul>}</div>);
}

function Team({ p, uid, members, reload }: { p: Project; uid: string; members: Member[]; reload: () => void }) {
  const { toast } = useToast(); const [titles, setTitles] = useState<Record<string, string>>({}); const isOwner = p.owner_id === uid;
  const remove = async (m: Member) => { if (!confirm(`Remove ${nameOf(m.profile)} from the project?`)) return; const r = await supabase().from('project_members').delete().eq('project_id', p.id).eq('user_id', m.user_id); if (r.error) toast(r.error.message, 'err'); else reload(); };
  return <ul className="max-w-2xl divide-y divide-line border border-line">{members.map((m) => (
    <li key={m.user_id} className="flex flex-wrap items-center gap-4 p-4"><Avatar src={m.profile?.avatar_url} name={nameOf(m.profile)} size={36} /><div className="min-w-0 flex-1"><Link href={`/u/${m.profile?.username}`} className="hover:text-ember">{nameOf(m.profile)}</Link><div className="label">{m.role}{m.title ? ` · ${m.title}` : ''} · since {fmtDate(m.joined_at)}</div></div>
      {isOwner && m.role !== 'owner' && <div className="flex flex-wrap items-center gap-2"><Input className="!w-36 !py-1.5" placeholder="Role title" value={titles[m.user_id] ?? m.title ?? ''} onChange={(e) => setTitles({ ...titles, [m.user_id]: e.target.value })} aria-label={`Role title for ${nameOf(m.profile)}`} />
        <Button size="sm" variant="ghost" onClick={async () => { try { await setMemberRole(p.id, m.user_id, m.role === 'maintainer' ? 'contributor' : 'maintainer', titles[m.user_id] ?? m.title ?? ''); toast('Role updated.'); reload(); } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); } }}>{m.role === 'maintainer' ? 'Make contributor' : 'Make maintainer'}</Button><Button size="sm" variant="danger" onClick={() => remove(m)}>Remove</Button></div>}
      {!isOwner && m.user_id === uid && m.role !== 'owner' && <Button size="sm" variant="danger" onClick={() => remove(m)}>Leave</Button>}</li>))}</ul>;
}

function Inner({ id, uid }: { id: string; uid: string }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('overview');
  const proj = useAsync(() => getProject(id), [id]); const members = useAsync(() => getMembers(id), [id]);
  const tasks = useAsync(() => listTasks(id), [id]);
  const hist = useAsync(async () => { const r = await supabase().from('project_history').select('*').eq('project_id', id).order('created_at', { ascending: false }).limit(60); if (r.error) throw new Error(r.error.message); return r.data as Row[]; }, [id]);
  const ms = useAsync(async () => { const r = await supabase().from('project_milestones').select('*').eq('project_id', id); return (r.data ?? []) as Row[]; }, [id]);
  if (proj.loading || members.loading) return <Spinner />;
  const p = proj.data; const mem = members.data ?? [];
  if (!p) return <div className="container-x py-24"><EmptyState title="Workspace not found" text="The project does not exist." /></div>;
  if (!mem.some((m) => m.user_id === uid) && p.owner_id !== uid) return <div className="container-x py-24"><EmptyState title="Members only" text="This workspace is private to accepted team members. Apply from the project page." action={<LinkButton href={`/projects/${id}`}>View project</LinkButton>} /></div>;
  const done = (tasks.data ?? []).filter((t) => t.status === 'done').length, total = tasks.data?.length ?? 0;
  return (
    <div className="container-x py-12 md:py-16">
      <Link href={`/projects/${p.id}`} className="label hover:text-paper">← {p.title}</Link>
      <h1 className="h-display mt-3 text-4xl md:text-7xl">WORKSPACE</h1>
      <div role="tablist" aria-label="Workspace sections" className="mt-8 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cn('shrink-0 border-b-2 px-4 py-3 font-mono text-[11px] uppercase tracking-wider', tab === t ? 'border-ember text-paper' : 'border-transparent text-mute hover:text-paper')}>{t}</button>)}
      </div>
      <div className="mt-8" role="tabpanel">
        {tab === 'overview' && <div className="grid gap-8 md:grid-cols-3">
          {[['Tasks done', `${done} / ${total}`], ['Milestones', `${(ms.data ?? []).filter((m) => m.done).length} / ${ms.data?.length ?? 0}`], ['Team size', String(mem.length)]].map(([k, v]) => <div key={k} className="border border-line p-6"><div className="label">{k}</div><div className="h-display mt-3 text-5xl">{v}</div></div>)}
          <div className="md:col-span-3 border border-line p-6"><div className="label mb-3">Overall completion</div><Progress value={p.completion} /><p className="mt-4 text-sm text-mute">{p.short_description}</p></div></div>}
        {tab === 'tasks' && <Board p={p} uid={uid} members={mem} />}
        {tab === 'milestones' && <Milestones p={p} uid={uid} />}
        {tab === 'updates' && <Updates p={p} uid={uid} />}
        {tab === 'files' && <Files p={p} uid={uid} />}
        {tab === 'discussion' && <div className="max-w-2xl"><Comments projectId={p.id} scope="team" ownerId={p.owner_id} /></div>}
        {tab === 'team' && <Team p={p} uid={uid} members={mem} reload={members.reload} />}
        {tab === 'activity' && (hist.loading ? <Spinner /> : <ol className="max-w-2xl space-y-4 border-l border-line pl-6">{(hist.data ?? []).map((h) => <li key={h.id} className="relative"><span className="absolute -left-[29px] top-1.5 h-2 w-2 rounded-full bg-violet" /><span className="capitalize">{String(h.event).replace(/_/g, ' ')}</span><span className="label ml-3">{timeAgo(h.created_at)}</span></li>)}</ol>)}
      </div>
    </div>
  );
}
export function Workspace() { const { id } = useParams<{ id: string }>(); return <RequireAuth>{(u) => <Inner id={id} uid={u.id} />}</RequireAuth>; }
