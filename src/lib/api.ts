import { supabase } from './supabase/client';
import { safeIlike } from './utils';
import type { Project, Profile, Member, Task, Comment, Notification, RequestKind } from './types';
import type { Mode } from './constants';

export const PROJECT_SELECT = '*, owner:profiles!projects_owner_id_fkey(username,display_name,avatar_url), creator:profiles!projects_original_creator_id_fkey(username,display_name,avatar_url), project_skills(skill)';

export type Filters = {
  q?: string; category?: string; status?: string; mode?: Mode | ''; skills?: string[]; techs?: string[];
  sort?: 'newest' | 'popular' | 'updated'; limit?: number; page?: number;
};

function unwrap<T>(r: { data: T | null; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
}

export async function listProjects(f: Filters = {}): Promise<{ items: Project[]; total: number }> {
  const sb = supabase();
  let ids: string[] | null = null;
  const skills = (f.skills ?? []).map(safeIlike).filter(Boolean);
  if (skills.length) {
    const r = await sb.from('project_skills').select('project_id, skill').or(skills.map((s) => `skill.ilike.${s}`).join(','));
    ids = Array.from(new Set(unwrap(r).map((x: { project_id: string }) => x.project_id)));
    if (!ids.length) return { items: [], total: 0 };
  }
  let q = sb.from('projects').select(PROJECT_SELECT, { count: 'exact' }).neq('status', 'draft');
  if (ids) q = q.in('id', ids);
  if (f.mode) q = q.eq('mode', f.mode);
  if (f.category) q = q.eq('category', f.category);
  if (f.status) q = q.eq('status', f.status);
  if (f.techs?.length) q = q.overlaps('technologies', f.techs.map((t) => t.trim()).filter(Boolean));
  const term = safeIlike(f.q ?? '');
  if (term) q = q.or(`title.ilike.%${term}%,short_description.ilike.%${term}%,description.ilike.%${term}%`);
  const sort = f.sort ?? 'newest';
  q = sort === 'popular' ? q.order('likes_count', { ascending: false }).order('published_at', { ascending: false })
    : sort === 'updated' ? q.order('updated_at', { ascending: false }) : q.order('published_at', { ascending: false, nullsFirst: false });
  const limit = f.limit ?? 12, page = f.page ?? 0;
  q = q.range(page * limit, page * limit + limit - 1);
  const r = await q;
  if (r.error) throw new Error(r.error.message);
  return { items: (r.data ?? []) as unknown as Project[], total: r.count ?? 0 };
}

export async function getProject(id: string): Promise<Project | null> {
  const r = await supabase().from('projects').select(PROJECT_SELECT).eq('id', id).maybeSingle();
  if (r.error) throw new Error(r.error.message);
  return (r.data as unknown as Project) ?? null;
}

export async function getMembers(pid: string): Promise<Member[]> {
  const r = await supabase().from('project_members').select('*, profile:profiles(username,display_name,avatar_url)').eq('project_id', pid).order('joined_at');
  return unwrap(r) as unknown as Member[];
}

export async function getStats(): Promise<{ projects: number; resurrected: number; members: number; collaborators: number; open_requests: number }> {
  return unwrap(await supabase().rpc('community_stats'));
}

export async function getFilterOptions(): Promise<{ skills: string[]; techs: string[] }> {
  const sb = supabase();
  const [s, t] = await Promise.all([sb.from('project_skills').select('skill').limit(500), sb.from('projects').select('technologies').neq('status', 'draft').limit(300)]);
  const skills = Array.from(new Set((s.data ?? []).map((x: { skill: string }) => x.skill))).sort();
  const techs = Array.from(new Set((t.data ?? []).flatMap((x: { technologies: string[] }) => x.technologies))).sort();
  return { skills, techs };
}

export type ProjectInput = Partial<Omit<Project, 'id' | 'owner' | 'creator' | 'project_skills'>>;
export async function saveProject(id: string | null, userId: string, input: ProjectInput, skills: string[]): Promise<string> {
  const sb = supabase();
  let pid = id;
  if (pid) { unwrap(await sb.from('projects').update(input).eq('id', pid).select('id').single()); }
  else {
    const r = await sb.from('projects').insert({ ...input, owner_id: userId }).select('id').single();
    pid = unwrap(r).id as string;
  }
  const cur = unwrap(await sb.from('project_skills').select('skill').eq('project_id', pid!)) as { skill: string }[];
  const remove = cur.map((c) => c.skill).filter((s) => !skills.includes(s));
  const add = skills.filter((s) => !cur.some((c) => c.skill === s));
  if (remove.length) unwrap(await sb.from('project_skills').delete().eq('project_id', pid!).in('skill', remove));
  if (add.length) unwrap(await sb.from('project_skills').insert(add.map((skill) => ({ project_id: pid!, skill }))));
  return pid!;
}

export async function deleteProject(id: string) { unwrap(await supabase().from('projects').delete().eq('id', id).select('id').single()); }

export async function submitRequest(kind: RequestKind, row: Record<string, unknown>) {
  const table = kind === 'collaboration' ? 'collaboration_applications' : kind === 'takeover' ? 'takeover_proposals' : 'adoption_requests';
  unwrap(await supabase().from(table).insert(row).select('id').single());
}
export const tableOf = (k: RequestKind) => (k === 'collaboration' ? 'collaboration_applications' : k === 'takeover' ? 'takeover_proposals' : 'adoption_requests');

export async function decideCollaboration(id: string, accept: boolean, title?: string) {
  unwrap(await supabase().rpc('decide_collaboration', { app_id: id, accept, member_role_title: title ?? null }));
}
export async function ownerDecideTransfer(kind: 'takeover' | 'adoption', id: string, accept: boolean, conditions?: string) {
  unwrap(await supabase().rpc('owner_decide_transfer', { kind, rid: id, accept, conditions: conditions ?? null }));
}
export async function confirmTransfer(kind: 'takeover' | 'adoption', id: string) { unwrap(await supabase().rpc('confirm_transfer', { kind, rid: id })); }
export async function withdrawRequest(kind: RequestKind, id: string) { unwrap(await supabase().rpc('withdraw_request', { kind, rid: id })); }
export async function setMemberRole(pid: string, uid: string, role: 'maintainer' | 'contributor', title: string) {
  unwrap(await supabase().rpc('set_member_role', { pid, uid, new_role: role, new_title: title || null }));
}

export async function getProfileByUsername(username: string): Promise<Profile | null> {
  const r = await supabase().from('profiles').select('*').eq('username', username).maybeSingle();
  if (r.error) throw new Error(r.error.message);
  return r.data as Profile | null;
}

export async function listComments(pid: string, scope: 'public' | 'team'): Promise<Comment[]> {
  const r = await supabase().from('project_comments').select('*, author:profiles(username,display_name,avatar_url)').eq('project_id', pid).eq('scope', scope).order('created_at');
  return unwrap(r) as unknown as Comment[];
}
export async function addComment(pid: string, uid: string, body: string, scope: 'public' | 'team', parent?: string | null) {
  unwrap(await supabase().from('project_comments').insert({ project_id: pid, author_id: uid, body, scope, parent_id: parent ?? null }).select('id').single());
}

export async function listTasks(pid: string): Promise<Task[]> {
  return unwrap(await supabase().from('project_tasks').select('*').eq('project_id', pid).order('position').order('created_at')) as Task[];
}

export async function listNotifications(limit = 50): Promise<Notification[]> {
  return unwrap(await supabase().from('notifications').select('*').order('created_at', { ascending: false }).limit(limit)) as Notification[];
}
export async function markAllRead(uid: string) { unwrap(await supabase().from('notifications').update({ read: true }).eq('user_id', uid).eq('read', false).select('id')); }

export async function uploadFile(bucket: 'avatars' | 'project-media' | 'project-files', folder: string, file: File): Promise<string> {
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-80);
  const path = `${folder}/${Date.now()}-${safe}`;
  const r = await supabase().storage.from(bucket).upload(path, file, { contentType: file.type, upsert: false });
  if (r.error) throw new Error(r.error.message);
  return path;
}
export const publicUrl = (bucket: 'avatars' | 'project-media', path: string) => supabase().storage.from(bucket).getPublicUrl(path).data.publicUrl;
