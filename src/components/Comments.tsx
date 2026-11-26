'use client';
import { useState } from 'react';
import Link from 'next/link';
import { addComment, listComments } from '@/lib/api';
import { supabase } from '@/lib/supabase/client';
import { useAsync } from '@/lib/useAsync';
import { useAuth } from './AuthProvider';
import { useToast } from './Toast';
import { Avatar, Button, EmptyState, ErrorBox, Spinner, Textarea } from './ui';
import { nameOf, timeAgo } from '@/lib/utils';
import type { Comment } from '@/lib/types';

export function Comments({ projectId, scope, ownerId }: { projectId: string; scope: 'public' | 'team'; ownerId: string }) {
  const { user } = useAuth(); const { toast } = useToast();
  const { data, loading, error, reload } = useAsync(() => listComments(projectId, scope), [projectId, scope]);
  const [body, setBody] = useState(''), [busy, setBusy] = useState(false), [reply, setReply] = useState<string | null>(null);

  const post = async (parent?: string | null) => {
    if (!user) return; const text = body.trim();
    if (!text) return toast('Write something first.', 'err');
    if (text.length > 4000) return toast('Comments are limited to 4000 characters.', 'err');
    setBusy(true);
    try { await addComment(projectId, user.id, text, scope, parent); setBody(''); setReply(null); await reload(); } catch (e) { toast(e instanceof Error ? e.message : 'Could not post', 'err'); } finally { setBusy(false); }
  };
  const remove = async (id: string) => {
    const r = await supabase().from('project_comments').delete().eq('id', id);
    if (r.error) toast(r.error.message, 'err'); else reload();
  };
  const roots = (data ?? []).filter((c) => !c.parent_id);
  const Item = ({ c, depth = 0 }: { c: Comment; depth?: number }) => (
    <li className={depth ? 'ml-8 border-l border-line pl-5' : ''}>
      <div className="flex gap-3 py-4">
        <Avatar src={c.author?.avatar_url} name={nameOf(c.author)} size={32} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 text-sm"><Link href={`/u/${c.author?.username}`} className="font-medium hover:text-ember">{nameOf(c.author)}</Link>{c.author_id === ownerId && <span className="label text-ember">owner</span>}<span className="label">{timeAgo(c.created_at)}</span></div>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-paper/90">{c.body}</p>
          <div className="mt-2 flex gap-4 label">{user && depth === 0 && <button onClick={() => setReply(reply === c.id ? null : c.id)} className="hover:text-paper">Reply</button>}{user && (user.id === c.author_id || user.id === ownerId) && <button onClick={() => remove(c.id)} className="hover:text-ember">Delete</button>}</div>
          {reply === c.id && <div className="mt-3 space-y-2"><Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={2} placeholder="Write a reply…" aria-label="Reply" /><Button size="sm" loading={busy} onClick={() => post(c.id)}>Reply</Button></div>}
        </div>
      </div>
      {(data ?? []).filter((x) => x.parent_id === c.id).map((x) => <ul key={x.id}><Item c={x} depth={1} /></ul>)}
    </li>
  );
  return (
    <div>
      {user ? <div className="space-y-3"><Textarea value={reply ? '' : body} onChange={(e) => { setReply(null); setBody(e.target.value); }} placeholder={scope === 'team' ? 'Message your team…' : 'Ask a question or share feedback…'} aria-label="New comment" /><Button loading={busy && !reply} onClick={() => post(null)} size="sm">Post comment</Button></div>
        : <p className="text-sm text-mute"><Link className="text-paper underline underline-offset-4" href="/login">Log in</Link> to join the discussion.</p>}
      <div className="mt-6 divide-y divide-line border-t border-line">
        {loading ? <Spinner /> : error ? <ErrorBox message={error} /> : !roots.length ? <div className="pt-6"><EmptyState title="Silence so far" text="Be the first to say something useful." /></div> : <ul>{roots.map((c) => <Item key={c.id} c={c} />)}</ul>}
      </div>
    </div>
  );
}
