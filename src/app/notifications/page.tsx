'use client';
import { NotificationsList } from '@/components/Dashboard';
import { RequireAuth } from '@/components/RequireAuth';
export default function Page() {
  return <RequireAuth>{(u) => <div className="container-x py-16 md:py-24"><span className="label text-ember">Inbox</span><h1 className="h-display mt-3 mb-10 text-5xl md:text-8xl">NOTIFICATIONS</h1><NotificationsList uid={u.id} /></div>}</RequireAuth>;
}
