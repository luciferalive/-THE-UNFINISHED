'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { confirmTransfer, decideCollaboration, listNotifications, markAllRead, ownerDecideTransfer, withdrawRequest, uploadFile, publicUrl, PROJECT_SELECT } from '@/lib/api';
import { supabase } from '@/lib/supabase/client';
import { useAsync } from '@/lib/useAsync';
import { MODES } from '@/lib/constants';
import { cn, fmtDate, nameOf, timeAgo } from '@/lib/utils';
import { splitList, isUrl, usernameOk } from '@/lib/validation';
import { useAuth } from './AuthProvider';
import { useToast } from './Toast';
import { RequireAuth } from './RequireAuth';
import { MessageThread } from './Messages';
import { ProjectCard } from './ProjectCard';
import { Avatar, Button, Chip, EmptyState, ErrorBox, Field, Input, LinkButton, ModeBadge, Spinner, StatusDot, Textarea } from './ui';
import type { Project, Profile, RequestKind } from '@/lib/types';

const TABS = [['projects', 'My projects'], ['applications', 'My applications'], ['incoming', 'Incoming requests'], ['collaborations', 'Active collaborations'], ['proposals', 'Takeover & adoption proposals'], ['adopted', 'Adopted projects'], ['notifications', 'Notifications'], ['messages', 'Messages'], ['saved', 'Saved projects'], ['settings', 'Account settings']] as const;
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const run = async (fn: () => Promise<unknown>, ok: string, toast: (m: string, k?: 'ok' | 'err') => void, after: () => void) => { try { await fn(); toast(ok); after(); } catch (e) { toast(e instanceof Error ? e.message : 'Failed', 'err'); } };

function MyProjects({ uid }: { uid: string }) {
  const { data, loading, error } = useAsync(async () => { const r = await supabase().from('projects').select(PROJECT_SELECT).eq('owner_id', uid).order('updated_at', { ascending: false }); if (r.error) throw new Error(r.error.message); return r.data as unknown as Project[]; }, [uid]);
  if (loading) return <Spinner />; if (error) return <ErrorBox message={error} />;
  const own = data ?? [];
  return !own.length ? <EmptyState title="Nothing published yet" text="Start with the project you keep thinking about." action={<LinkButton href="/submit">Submit a project</LinkButton>} />
    : <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{own.map((p, i) => <div key={p.id}>{p.status === 'draft' && <Link href={`/projects/${p.id}/edit`} className="label mb-1 block text-ember">Draft · continue editing →</Link>}<ProjectCard p={p} index={i} /></div>)}</div>;
}

function Applications({ uid }: { uid: string }) {
  const { toast } = useToast();
  const { data, loading, error, reload } = useAsync(async () => {
    const sb = supabase(); const out: (Row & { kind: RequestKind })[] = [];
    for (const [kind, table] of [['collaboration', 'collaboration_applications'], ['takeover', 'takeover_proposals'], ['adoption', 'adoption_requests']] as const) {
      const r = await sb.from(table).select('*, project:projects(id,title,owner_id)').eq('applicant_id', uid).order('created_at', { ascending: false });
      if (r.error) throw new Error(r.error.message); out.push(...(r.data as Row[]).map((x) => ({ ...x, kind })));
    }
    return out.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
  }, [uid]);
  if (loading) return <Spinner />; if (error) return <ErrorBox message={error} />;
  if (!data?.length) return <EmptyState title="No applications yet" text="Find a project that needs what you can do." action={<LinkButton href="/discover">Discover</LinkButton>} />;
  return <ul className="divide-y divide-line border border-line">{data.map((a) => (
    <li key={a.kind + a.id} className="space-y-3 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><Link href={`/projects/${a.project?.id}`} className="font-display text-xl font-bold hover:text-ember">{a.project?.title}</Link><div className="label mt-1">{MODES[a.kind as RequestKind].label} · sent {timeAgo(a.created_at)}</div></div><span className={cn('label', a.status === 'accepted' ? 'text-mint' : a.status === 'rejected' ? 'text-ember' : 'text-paper')}>{a.owner_accepted && a.status === 'pending' ? 'Owner agreed: confirm in Proposals' : a.status}</span></div>
      {a.status === 'pending' && !a.owner_accepted && <Button size="sm" variant="ghost" onClick={() => run(() => withdrawRequest(a.kind, a.id), 'Request withdrawn.', toast, reload)}>Withdraw</Button>}
    </li>))}</ul>;
}

function Incoming({ uid }: { uid: string }) {
  const { toast } = useToast(); const [msgFor, setMsgFor] = useState<string | null>(null); const [cond, setCond] = useState<Record<string, string>>({}); const [role, setRole] = useState<Record<string, string>>({});
  const { data, loading, error, reload } = useAsync(async () => {
    const sb = supabase(); const out: (Row & { kind: RequestKind })[] = [];
    for (const [kind, table] of [['collaboration', 'collaboration_applications'], ['takeover', 'takeover_proposals'], ['adoption', 'adoption_requests']] as const) {
      const r = await sb.from(table).select('*, project:projects(id,title,owner_id), applicant:profiles(id,username,display_name,avatar_url,skills,bio,github_url)').eq('status', 'pending').order('created_at');
      if (r.error) throw new Error(r.error.message); out.push(...(r.data as Row[]).filter((x) => x.project?.owner_id === uid).map((x) => ({ ...x, kind })));
    }
    return out;
  }, [uid]);
  if (loading) return <Spinner />; if (error) return <ErrorBox message={error} />;
  if (!data?.length) return <EmptyState title="No pending requests" text="When someone applies to your projects, you will compare them here." />;
  const byProject = data.reduce<Record<string, typeof data>>((m, r) => { (m[r.project.id] ??= []).push(r); return m; }, {});
  return <div className="space-y-12">{Object.entries(byProject).map(([pid, rows]) => (
    <section key={pid}><h3 className="mb-4 flex items-center gap-3 font-display text-2xl font-bold"><Link className="hover:text-ember" href={`/projects/${pid}`}>{rows[0].project.title}</Link><ModeBadge mode={rows[0].kind} /></h3>
      <div className={cn('grid gap-4', rows.length > 1 && 'lg:grid-cols-2')}>{rows.map((r) => {
        const rk = r.kind as RequestKind; const key = rk + r.id; const a = r.applicant;
        return (
          <article key={key} className="space-y-4 border border-line bg-card p-5">
            <div className="flex items-center gap-3"><Avatar src={a?.avatar_url} name={nameOf(a)} size={40} /><div><Link href={`/u/${a?.username}`} className="font-medium hover:text-ember">{nameOf(a)}</Link><div className="label">{timeAgo(r.created_at)}</div></div></div>
            {(a?.skills?.length > 0) && <div className="flex flex-wrap gap-1.5">{a.skills.map((s: string) => <Chip key={s}>{s}</Chip>)}</div>}
            <dl className="space-y-3 text-sm">{(rk === 'collaboration' ? [['Introduction', r.introduction], ['Skills offered', (r.skills ?? []).join(', ')], ['Experience', r.experience], ['Proposed contribution', r.proposed_contribution], ['Portfolio', r.portfolio_url], ['GitHub', r.github_url]] : [['Reason for interest', r.reason], ['Experience', r.experience], ['Future plans', r.plans], ['Proposed direction', r.direction], ['Proposed conditions', r.proposed_conditions]]).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="label">{k}</dt><dd className="mt-1 whitespace-pre-wrap break-words text-paper/90">{typeof v === 'string' && v.startsWith('http') && isUrl(v) ? <a className="text-violet underline" target="_blank" rel="noopener noreferrer nofollow" href={v}>{v}</a> : v}</dd></div>)}</dl>
            {rk === 'collaboration' ? (<div className="flex flex-wrap items-end gap-3 border-t border-line pt-4"><div className="min-w-[160px] flex-1"><Field label="Assign role"><Input placeholder="e.g. Frontend lead" value={role[key] ?? ''} onChange={(e) => setRole({ ...role, [key]: e.target.value })} /></Field></div>
              <Button size="sm" onClick={() => run(() => decideCollaboration(r.id, true, role[key]), 'Accepted. They now have workspace access.', toast, reload)}>Accept</Button><Button size="sm" variant="danger" onClick={() => run(() => decideCollaboration(r.id, false), 'Declined.', toast, reload)}>Reject</Button></div>)
              : r.owner_accepted ? <p className="border-t border-line pt-4 text-sm text-mint">You agreed to terms. Waiting for the applicant to confirm the transfer.<br /><span className="text-mute">Conditions: {r.agreed_conditions}</span></p>
              : (<div className="space-y-3 border-t border-line pt-4"><Field label="Transfer conditions you agree to" hint="Required to accept. Be explicit: credit, licence, what transfers, anything you require."><Textarea rows={3} value={cond[key] ?? ''} onChange={(e) => setCond({ ...cond, [key]: e.target.value })} /></Field>
                <div className="flex gap-3"><Button size="sm" onClick={() => run(() => ownerDecideTransfer(rk as 'takeover' | 'adoption', r.id, true, cond[key]), 'Agreed in principle. The applicant must now confirm.', toast, reload)}>Accept & propose terms</Button><Button size="sm" variant="danger" onClick={() => run(() => ownerDecideTransfer(rk as 'takeover' | 'adoption', r.id, false), 'Declined.', toast, reload)}>Reject</Button></div></div>)}
            <button className="label underline underline-offset-4" onClick={() => setMsgFor(msgFor === key ? null : key)}>{msgFor === key ? 'Hide messages' : 'Send a message'}</button>
            {msgFor === key && <MessageThread projectId={pid} otherId={a.id} otherName={nameOf(a)} />}
          </article>);
      })}</div></section>))}</div>;
}

function Collaborations({ uid }: { uid: string }) {
  const { data, loading, error } = useAsync(async () => { const r = await supabase().from('project_members').select('role,title,project:projects(id,title,status,mode)').eq('user_id', uid).neq('role', 'owner'); if (r.error) throw new Error(r.error.message); return r.data as unknown as Row[]; }, [uid]);
  if (loading) return <Spinner />; if (error) return <ErrorBox message={error} />;
  return !data?.length ? <EmptyState title="No collaborations yet" text="Accepted applications show up here, with a link to the workspace." action={<LinkButton href="/collaborate">Find a collaboration</LinkButton>} />
    : <ul className="divide-y divide-line border border-line">{data.map((m) => <li key={m.project.id} className="flex flex-wrap items-center justify-between gap-3 p-5"><div><Link href={`/projects/${m.project.id}`} className="font-display text-xl font-bold hover:text-ember">{m.project.title}</Link><div className="label mt-1">{m.title ?? m.role}</div></div><LinkButton size="sm" variant="ghost" href={`/projects/${m.project.id}/workspace`}>Workspace</LinkButton></li>)}</ul>;
}

function Proposals({ uid }: { uid: string }) {
  const { toast } = useToast(); const [msg, setMsg] = useState<string | null>(null);
  const { data, loading, error, reload } = useAsync(async () => {
    const sb = supabase(); const out: Row[] = [];
    for (const [kind, table] of [['takeover', 'takeover_proposals'], ['adoption', 'adoption_requests']] as const) {
      const r = await sb.from(table).select('*, project:projects(id,title,owner_id,original_creator_id)').eq('applicant_id', uid).order('created_at', { ascending: false });
      if (r.error) throw new Error(r.error.message); out.push(...(r.data as Row[]).map((x) => ({ ...x, kind })));
    }
    return out;
  }, [uid]);
  if (loading) return <Spinner />; if (error) return <ErrorBox message={error} />;
  if (!data?.length) return <EmptyState title="No proposals" text="Takeover proposals and adoption requests you send appear here, including transfer terms to confirm." action={<LinkButton href="/takeover">Browse takeovers</LinkButton>} />;
  return <ul className="space-y-4">{data.map((p) => (
    <li key={p.kind + p.id} className="space-y-3 border border-line bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><Link href={`/projects/${p.project.id}`} className="font-display text-xl font-bold hover:text-ember">{p.project.title}</Link><span className="label">{MODES[p.kind as RequestKind].label} · {p.status}</span></div>
      {p.status === 'pending' && p.owner_accepted && (<div className="space-y-3 border border-mint/40 bg-mint/5 p-4"><div className="label text-mint">The owner agreed to these conditions</div><p className="whitespace-pre-wrap text-sm">{p.agreed_conditions}</p><p className="text-xs text-mute">Confirming transfers ownership and admin control to you. The original creator stays credited and the project history is preserved.</p><Button onClick={() => { if (confirm('Confirm the transfer under these conditions? This cannot be undone.')) run(() => confirmTransfer(p.kind, p.id), 'Transfer complete. You now own this project.', toast, reload); }}>Confirm and accept ownership</Button></div>)}
      {p.status === 'pending' && !p.owner_accepted && <p className="text-sm text-mute">Waiting for the owner to review.</p>}
      {p.status === 'pending' && <div className="flex gap-3"><Button size="sm" variant="ghost" onClick={() => run(() => withdrawRequest(p.kind, p.id), 'Withdrawn.', toast, reload)}>Withdraw</Button><button className="label underline underline-offset-4" onClick={() => setMsg(msg === p.id ? null : p.id)}>Message owner</button></div>}
      {msg === p.id && <MessageThread projectId={p.project.id} otherId={p.project.owner_id} otherName="the owner" />}
    </li>))}</ul>;
}

function Adopted({ uid }: { uid: string }) {
  const { data, loading, error } = useAsync(async () => { const r = await supabase().from('projects').select(PROJECT_SELECT).eq('owner_id', uid).neq('original_creator_id', uid); if (r.error) throw new Error(r.error.message); return r.data as unknown as Project[]; }, [uid]);
  if (loading) return <Spinner />; if (error) return <ErrorBox message={error} />;
  return !data?.length ? <EmptyState title="Nothing adopted yet" text="Projects you take over or adopt are listed here, with the original creator credited." action={<LinkButton href="/adoption">Browse adoptions</LinkButton>} /> : <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{data.map((p, i) => <ProjectCard key={p.id} p={p} index={i} />)}</div>;
}

function Saved({ uid }: { uid: string }) {
  const { data, loading, error } = useAsync(async () => { const r = await supabase().from('bookmarks').select(`project:projects(${PROJECT_SELECT})`).eq('user_id', uid).order('created_at', { ascending: false }); if (r.error) throw new Error(r.error.message); return (r.data as unknown as { project: Project }[]).map((x) => x.project).filter(Boolean); }, [uid]);
  if (loading) return <Spinner />; if (error) return <ErrorBox message={error} />;
  return !data?.length ? <EmptyState title="No saved projects" text="Bookmark projects to keep an eye on them." action={<LinkButton href="/discover">Discover</LinkButton>} /> : <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{data.map((p, i) => <ProjectCard key={p.id} p={p} index={i} />)}</div>;
}

export function NotificationsList({ uid }: { uid: string }) {
  const { data, loading, error, reload } = useAsync(() => listNotifications(), [uid]);
  const { toast } = useToast(); const router = useRouter();
  if (loading) return <Spinner />; if (error) return <ErrorBox message={error} />;
  return (<div>
    <div className="mb-4 flex justify-end"><Button size="sm" variant="ghost" onClick={() => run(() => markAllRead(uid), 'All marked as read.', toast, reload)}>Mark all read</Button></div>
    {!data?.length ? <EmptyState title="All quiet" text="Requests, decisions, messages and comments will appear here." /> :
      <ul className="divide-y divide-line border border-line">{data.map((n) => (
        <li key={n.id}><button className={cn('flex w-full items-start gap-4 p-4 text-left transition-colors hover:bg-card', !n.read && 'bg-card/60')} onClick={async () => { if (!n.read) await supabase().from('notifications').update({ read: true }).eq('id', n.id); if (n.link) router.push(n.link); else reload(); }}>
          <span className={cn('mt-2 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-line' : 'bg-ember')} /><span className="min-w-0 flex-1"><span className="block font-medium">{n.title}</span>{n.body && <span className="block truncate text-sm text-mute">{n.body}</span>}</span><span className="label shrink-0">{timeAgo(n.created_at)}</span></button></li>))}</ul>}
  </div>);
}

function MessagesTab({ uid }: { uid: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const { data, loading, error } = useAsync(async () => {
    const r = await supabase().from('messages').select('project_id,sender_id,recipient_id,created_at,body,project:projects(title)').order('created_at', { ascending: false }).limit(200);
    if (r.error) throw new Error(r.error.message); const rows = r.data as unknown as Row[];
    const ids = Array.from(new Set(rows.map((m) => (m.sender_id === uid ? m.recipient_id : m.sender_id))));
    const pr = ids.length ? await supabase().from('profiles').select('id,username,display_name').in('id', ids) : { data: [] as Row[] };
    const names = Object.fromEntries(((pr.data ?? []) as Row[]).map((p) => [p.id, nameOf(p as Profile)]));
    const t = new Map<string, Row>(); for (const m of rows) { const o = m.sender_id === uid ? m.recipient_id : m.sender_id; const k = `${m.project_id}|${o}`; if (!t.has(k)) t.set(k, { ...m, other: o, name: names[o] ?? 'User' }); }
    return Array.from(t.entries());
  }, [uid]);
  if (loading) return <Spinner />; if (error) return <ErrorBox message={error} />;
  return !data?.length ? <EmptyState title="No conversations" text="Owners and applicants can message each other from Incoming requests and Proposals." /> :
    <ul className="space-y-3">{data.map(([k, m]) => <li key={k} className="border border-line"><button className="flex w-full justify-between gap-4 p-4 text-left hover:bg-card" onClick={() => setOpen(open === k ? null : k)}><span><b>{m.name}</b> <span className="text-mute">about {m.project?.title}</span><span className="block truncate text-sm text-mute">{m.body}</span></span><span className="label">{timeAgo(m.created_at)}</span></button>{open === k && <div className="p-4 pt-0"><MessageThread projectId={m.project_id} otherId={m.other} otherName={m.name} /></div>}</li>)}</ul>;
}

function Settings({ uid }: { uid: string }) {
  const { profile, refreshProfile, signOut } = useAuth(); const { toast } = useToast(); const router = useRouter();
  const [f, setF] = useState({ username: profile?.username ?? '', display_name: profile?.display_name ?? '', bio: profile?.bio ?? '', skills: (profile?.skills ?? []).join(', '), interests: (profile?.interests ?? []).join(', '), github_url: profile?.github_url ?? '', website_url: profile?.website_url ?? '', twitter_url: profile?.twitter_url ?? '' });
  const [busy, setBusy] = useState(false);
  if (!profile) return <Spinner />;
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usernameOk(f.username)) return toast('Username: 3-24 lowercase letters, numbers, underscore.', 'err');
    if (f.bio.length > 600 || f.display_name.length > 60) return toast('Bio max 600, name max 60 characters.', 'err');
    for (const k of ['github_url', 'website_url', 'twitter_url'] as const) if (!isUrl(f[k])) return toast('Check your links (must be http/https).', 'err');
    setBusy(true);
    const r = await supabase().from('profiles').update({ username: f.username, display_name: f.display_name || null, bio: f.bio || null, skills: splitList(f.skills, 30), interests: splitList(f.interests, 30), github_url: f.github_url || null, website_url: f.website_url || null, twitter_url: f.twitter_url || null, updated_at: new Date().toISOString() }).eq('id', uid);
    setBusy(false); if (r.error) return toast(r.error.code === '23505' ? 'That username is taken.' : r.error.message, 'err'); toast('Profile saved.'); refreshProfile();
  };
  const avatar = async (file?: File) => {
    if (!file) return; if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return toast('Avatar must be png, jpg or webp.', 'err'); if (file.size > 2 * 1048576) return toast('Avatar must be under 2 MB.', 'err');
    try { const url = publicUrl('avatars', await uploadFile('avatars', uid, file)); const r = await supabase().from('profiles').update({ avatar_url: url }).eq('id', uid); if (r.error) throw r.error; toast('Avatar updated.'); refreshProfile(); } catch (x) { toast(x instanceof Error ? x.message : 'Upload failed', 'err'); }
  };
  return (<form onSubmit={save} className="max-w-2xl space-y-5">
    <div className="flex items-center gap-5"><Avatar src={profile.avatar_url} name={nameOf(profile)} size={72} /><label className="btn btn-ghost btn-sm cursor-pointer">Change picture<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => avatar(e.target.files?.[0])} /></label></div>
    <div className="grid gap-4 md:grid-cols-2"><Field label="Username"><Input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase() })} /></Field><Field label="Display name"><Input value={f.display_name} onChange={(e) => setF({ ...f, display_name: e.target.value })} /></Field></div>
    <Field label="Biography" hint={`${f.bio.length}/600`}><Textarea value={f.bio} onChange={(e) => setF({ ...f, bio: e.target.value })} /></Field>
    <div className="grid gap-4 md:grid-cols-2"><Field label="Skills" hint="Comma separated"><Input value={f.skills} onChange={(e) => setF({ ...f, skills: e.target.value })} /></Field><Field label="Interests" hint="Comma separated"><Input value={f.interests} onChange={(e) => setF({ ...f, interests: e.target.value })} /></Field></div>
    <div className="grid gap-4 md:grid-cols-3"><Field label="GitHub"><Input value={f.github_url} onChange={(e) => setF({ ...f, github_url: e.target.value })} /></Field><Field label="Website"><Input value={f.website_url} onChange={(e) => setF({ ...f, website_url: e.target.value })} /></Field><Field label="Social"><Input value={f.twitter_url} onChange={(e) => setF({ ...f, twitter_url: e.target.value })} /></Field></div>
    <div className="flex gap-3"><Button type="submit" loading={busy}>Save profile</Button><Button type="button" variant="ghost" onClick={async () => { await signOut(); router.push('/'); }}>Log out</Button></div></form>);
}

function Inner({ uid }: { uid: string }) {
  const sp = useSearchParams(); const router = useRouter(); const path = usePathname();
  const tab = TABS.some((t) => t[0] === sp.get('tab')) ? (sp.get('tab') as (typeof TABS)[number][0]) : 'projects';
  return (
    <div className="container-x py-16 md:py-24">
      <span className="label text-ember">Dashboard</span><h1 className="h-display mt-3 text-5xl md:text-8xl">YOUR WORKBENCH</h1>
      <div className="mt-12 grid gap-10 lg:grid-cols-[240px_1fr]">
        <nav aria-label="Dashboard sections" className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
          {TABS.map(([k, l]) => <button key={k} onClick={() => router.replace(`${path}?tab=${k}`, { scroll: false })} aria-current={tab === k ? 'page' : undefined} className={cn('shrink-0 border-l-2 px-4 py-2.5 text-left font-mono text-[11px] uppercase tracking-wider transition-colors', tab === k ? 'border-ember text-paper' : 'border-line text-mute hover:text-paper')}>{l}</button>)}
        </nav>
        <section aria-live="polite" className="min-w-0">
          {tab === 'projects' && <MyProjects uid={uid} />}{tab === 'applications' && <Applications uid={uid} />}{tab === 'incoming' && <Incoming uid={uid} />}{tab === 'collaborations' && <Collaborations uid={uid} />}
          {tab === 'proposals' && <Proposals uid={uid} />}{tab === 'adopted' && <Adopted uid={uid} />}{tab === 'notifications' && <NotificationsList uid={uid} />}{tab === 'messages' && <MessagesTab uid={uid} />}{tab === 'saved' && <Saved uid={uid} />}{tab === 'settings' && <Settings uid={uid} />}
        </section>
      </div>
    </div>
  );
}
export function Dashboard() { return <RequireAuth>{(u) => <Suspense fallback={<Spinner />}><Inner uid={u.id} /></Suspense>}</RequireAuth>; }
