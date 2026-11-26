import type { Mode } from './constants';
export type Profile = { id: string; username: string; display_name: string | null; bio: string | null; avatar_url: string | null; skills: string[]; interests: string[]; github_url: string | null; website_url: string | null; twitter_url: string | null; created_at: string };
export type Project = {
  id: string; owner_id: string; original_creator_id: string; title: string; short_description: string; description: string; category: string; mode: Mode;
  status: 'draft' | 'open' | 'in_transfer' | 'resurrected' | 'archived'; completion: number; technologies: string[]; objectives: string | null; problems: string | null;
  abandonment_reason: string | null; resources_summary: string | null; github_url: string | null; website_url: string | null; demo_url: string | null; cover_url: string | null;
  screenshots: string[]; ownership_declaration: boolean; license: string | null; usage_rights: string | null; transfer_conditions: string | null; likes_count: number;
  created_at: string; updated_at: string; published_at: string | null; resurrected_at: string | null;
  owner?: Pick<Profile, 'username' | 'display_name' | 'avatar_url'> | null;
  creator?: Pick<Profile, 'username' | 'display_name' | 'avatar_url'> | null;
  project_skills?: { skill: string }[];
};
export type Member = { project_id: string; user_id: string; role: 'owner' | 'maintainer' | 'contributor'; title: string | null; joined_at: string; profile?: Pick<Profile, 'username' | 'display_name' | 'avatar_url'> };
export type Task = { id: string; project_id: string; title: string; description: string | null; status: 'todo' | 'in_progress' | 'review' | 'done'; assignee_id: string | null; created_by: string; position: number; created_at: string };
export type Notification = { id: string; user_id: string; kind: string; title: string; body: string | null; link: string | null; read: boolean; created_at: string };
export type Comment = { id: string; project_id: string; author_id: string; parent_id: string | null; body: string; scope: 'public' | 'team'; created_at: string; author?: Pick<Profile, 'username' | 'display_name' | 'avatar_url'> };
export type Message = { id: string; project_id: string; sender_id: string; recipient_id: string; body: string; read: boolean; created_at: string };
export type RequestKind = 'collaboration' | 'takeover' | 'adoption';
