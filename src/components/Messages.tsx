'use client';
import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { useAsync } from '@/lib/useAsync';
import { useAuth } from './AuthProvider';
import { useToast } from './Toast';
import { Button, Input, Spinner } from './ui';
import { timeAgo, cn } from '@/lib/utils';
import type { Message } from '@/lib/types';

/** A private thread between the current user and one other person about one project. Live via Supabase Realtime. */
export function MessageThread({ projectId, otherId, otherName }: { projectId: string; otherId: string; otherName: string }) {
  const { user } = useAuth(); const { toast } = useToast();
  const { data, loading, reload } = useAsync(async () => {
    const r = await supabase().from('messages').select('*').eq('project_id', projectId).or(`and(sender_id.eq.${user!.id},recipient_id.eq.${otherId}),and(sender_id.eq.${otherId},recipient_id.eq.${user!.id})`).order('created_at');
    if (r.error) throw new Error(r.error.message); return r.data as Message[];
  }, [projectId, otherId, user?.id]);
  const [body, setBody] = useState(''), [busy, setBusy] = useState(false); const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }); }, [data?.length]);
  useEffect(() => {
    if (!user) return; const sb = supabase();
    const ch = sb.channel(`msg-${projectId}-${otherId}-${user.id}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `project_id=eq.${projectId}` }, () => reload()).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [projectId, otherId, user, reload]);
  useEffect(() => { // mark received messages as read
    if (!user || !data?.some((m) => m.recipient_id === user.id && !m.read)) return;
    supabase().from('messages').update({ read: true }).eq('project_id', projectId).eq('recipient_id', user.id).eq('sender_id', otherId).eq('read', false).then(() => {});
  }, [data, user, projectId, otherId]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); const t = body.trim(); if (!t || !user) return;
    setBusy(true);
    const r = await supabase().from('messages').insert({ project_id: projectId, sender_id: user.id, recipient_id: otherId, body: t });
    setBusy(false); if (r.error) return toast(r.error.message, 'err'); setBody(''); reload();
  };
  return (
    <div className="border border-line bg-ink2">
      <div className="label border-b border-line px-4 py-2">Private thread with {otherName}</div>
      <div className="max-h-64 space-y-3 overflow-y-auto p-4" aria-live="polite">
        {loading ? <Spinner /> : !data?.length ? <p className="text-sm text-mute">No messages yet.</p> : data.map((m) => (
          <div key={m.id} className={cn('max-w-[85%] px-3 py-2 text-sm', m.sender_id === user?.id ? 'ml-auto bg-violet/20' : 'bg-card')}>{m.body}<div className="label mt-1">{timeAgo(m.created_at)}</div></div>
        ))}<div ref={end} />
      </div>
      <form onSubmit={send} className="flex gap-2 border-t border-line p-3"><Input value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a message…" aria-label="Message" maxLength={4000} /><Button type="submit" size="sm" loading={busy}>Send</Button></form>
    </div>
  );
}
