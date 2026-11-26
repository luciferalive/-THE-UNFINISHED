'use client';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Github, Globe, Link2 } from 'lucide-react';
import { getProfileByUsername, PROJECT_SELECT } from '@/lib/api';
import { supabase } from '@/lib/supabase/client';
import { useAsync } from '@/lib/useAsync';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/Toast';
import { ProjectCard } from '@/components/ProjectCard';
import { Avatar, Button, Chip, EmptyState, ErrorBox, LinkButton, Spinner } from '@/components/ui';
import { fmtDate, nameOf } from '@/lib/utils';
import type { Project } from '@/lib/types';

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>(); const { user } = useAuth(); const { toast } = useToast();
  const prof = useAsync(() => getProfileByUsername(username), [username]);
  const p = prof.data;
  const data = useAsync(async () => {
    if (!p) return null; const sb = supabase();
    const [owned, collab, followers, following, mine, contrib] = await Promise.all([
      sb.from('projects').select(PROJECT_SELECT).eq('owner_id', p.id).neq('status', 'draft').order('updated_at', { ascending: false }),
      sb.from('project_members').select(`role,title,project:projects(${PROJECT_SELECT})`).eq('user_id', p.id).neq('role', 'owner'),
      sb.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', p.id),
      sb.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', p.id),
      user ? sb.from('follows').select('follower_id').eq('follower_id', user.id).eq('following_id', p.id).maybeSingle() : Promise.resolve({ data: null }),
      sb.from('project_tasks').select('id', { count: 'exact', head: true }).eq('assignee_id', p.id).eq('status', 'done'),
    ]);
    const owns = (owned.data ?? []) as unknown as Project[];
    const collabs = ((collab.data ?? []) as unknown as { project: Project }[]).map((x) => x.project).filter((x) => x && x.status !== 'draft');
    return { owns, published: owns.filter((x) => x.original_creator_id === p.id), adopted: owns.filter((x) => x.original_creator_id !== p.id), collabs, followers: followers.count ?? 0, following: following.count ?? 0, isFollowing: !!mine.data, tasksDone: contrib.count ?? 0 };
  }, [p?.id, user?.id]);
  if (prof.loading) return <Spinner />; if (prof.error) return <div className="container-x py-16"><ErrorBox message={prof.error} /></div>;
  if (!p) return <div className="container-x py-24"><EmptyState title="No such person" text={`Nobody is called @${username}.`} /></div>;
  const d = data.data; const me = user?.id === p.id;
  const follow = async () => {
    if (!user) return toast('Log in to follow people.', 'err'); const sb = supabase();
    const r = d?.isFollowing ? await sb.from('follows').delete().eq('follower_id', user.id).eq('following_id', p.id) : await sb.from('follows').insert({ follower_id: user.id, following_id: p.id });
    if (r.error) toast(r.error.message, 'err'); else data.reload();
  };
  const Grid = ({ title, items }: { title: string; items: Project[] }) => <section className="mt-16"><h2 className="label mb-5 border-b border-line pb-3">{title} ({items.length})</h2>{items.length ? <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">{items.map((x, i) => <ProjectCard key={x.id} p={x} index={i} />)}</div> : <p className="text-sm text-mute">Nothing here yet.</p>}</section>;
  return (
    <div className="container-x py-16 md:py-24">
      <div className="flex flex-wrap items-start gap-8"><Avatar src={p.avatar_url} name={nameOf(p)} size={112} />
        <div className="min-w-0 flex-1"><h1 className="h-display text-5xl md:text-7xl">{nameOf(p)}</h1><div className="label mt-3">@{p.username} · joined {fmtDate(p.created_at)}</div>{p.bio && <p className="mt-5 max-w-2xl whitespace-pre-wrap text-paper/85">{p.bio}</p>}
          <div className="mt-5 flex flex-wrap gap-4 text-sm">{p.github_url && <a className="flex items-center gap-1.5 hover:text-ember" href={p.github_url} target="_blank" rel="noopener noreferrer nofollow"><Github className="h-4 w-4" />GitHub</a>}{p.website_url && <a className="flex items-center gap-1.5 hover:text-ember" href={p.website_url} target="_blank" rel="noopener noreferrer nofollow"><Globe className="h-4 w-4" />Website</a>}{p.twitter_url && <a className="flex items-center gap-1.5 hover:text-ember" href={p.twitter_url} target="_blank" rel="noopener noreferrer nofollow"><Link2 className="h-4 w-4" />Social</a>}</div>
          <div className="mt-6 flex flex-wrap gap-3">{me ? <LinkButton href="/dashboard?tab=settings" variant="ghost">Edit profile</LinkButton> : <Button variant={d?.isFollowing ? 'ghost' : 'primary'} onClick={follow}>{d?.isFollowing ? 'Following' : 'Follow'}</Button>}</div></div>
        <dl className="grid grid-cols-3 gap-px bg-line text-center">{[['Followers', d?.followers], ['Following', d?.following], ['Tasks done', d?.tasksDone]].map(([k, v]) => <div key={k as string} className="bg-ink px-6 py-4"><dd className="h-display text-3xl">{v ?? '–'}</dd><dt className="label mt-1">{k}</dt></div>)}</dl></div>
      {(p.skills.length > 0 || p.interests.length > 0) && <div className="mt-10 grid gap-6 md:grid-cols-2">{[['Skills', p.skills], ['Interests', p.interests]].map(([k, v]) => (v as string[]).length > 0 && <div key={k as string}><div className="label mb-2">{k as string}</div><div className="flex flex-wrap gap-1.5">{(v as string[]).map((s) => <Chip key={s}>{s}</Chip>)}</div></div>)}</div>}
      {data.loading ? <Spinner /> : d && <><Grid title="Published projects" items={d.published} /><Grid title="Adopted and taken-over projects" items={d.adopted} /><Grid title="Active collaborations" items={d.collabs} /></>}
      <p className="mt-12 text-xs text-mute"><Link href="/discover" className="underline">Back to discover</Link></p>
    </div>
  );
}
