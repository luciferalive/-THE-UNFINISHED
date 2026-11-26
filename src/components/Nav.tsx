'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, Menu, Search, X } from 'lucide-react';
import { useAuth } from './AuthProvider';
import { Avatar } from './ui';
import { Logo } from './Logo';
import { supabase } from '@/lib/supabase/client';
import { cn, nameOf } from '@/lib/utils';

const LINKS = [['/', 'Home'], ['/discover', 'Discover'], ['/collaborate', 'Collaborate'], ['/takeover', 'Takeover'], ['/adoption', 'Adoption'], ['/resurrected', 'Resurrected']] as const;

export function Nav() {
  const path = usePathname(); const router = useRouter();
  const { user, profile, signOut, configured } = useAuth();
  const [open, setOpen] = useState(false), [search, setSearch] = useState(false), [menu, setMenu] = useState(false);
  const [unread, setUnread] = useState(0); const [q, setQ] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { setOpen(false); setMenu(false); setSearch(false); }, [path]);
  useEffect(() => { if (search) inputRef.current?.focus(); }, [search]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSearch(false); setMenu(false); } if (e.key === '/' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) { e.preventDefault(); setSearch(true); } };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Unread notification badge: initial count + realtime updates
  useEffect(() => {
    if (!configured || !user) { setUnread(0); return; }
    const sb = supabase();
    const load = () => sb.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', user.id).eq('read', false).then((r) => setUnread(r.count ?? 0));
    load();
    const ch = sb.channel(`notif-${user.id}`).on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` }, load).subscribe();
    return () => { sb.removeChannel(ch); };
  }, [configured, user]);

  const go = (e: React.FormEvent) => { e.preventDefault(); router.push(`/discover?q=${encodeURIComponent(q.trim())}`); setQ(''); };

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-ink/80 backdrop-blur-xl">
      <div className="container-x flex h-16 items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3" aria-label="The Unfinished home"><Logo /><span className="hidden font-display text-[15px] font-bold uppercase tracking-[0.2em] sm:block">The Unfinished</span></Link>
        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {LINKS.map(([href, label]) => {
            const active = href === '/' ? path === '/' : path.startsWith(href);
            return <Link key={href} href={href} className={cn('relative px-3 py-2 font-mono text-[11px] uppercase tracking-[0.16em] transition-colors', active ? 'text-paper' : 'text-mute hover:text-paper')}>{label}{active && <motion.span layoutId="nav-ul" className="absolute inset-x-3 -bottom-[17px] h-[2px] bg-ember" />}</Link>;
          })}
        </nav>
        <div className="flex items-center gap-1 sm:gap-2">
          <button onClick={() => setSearch(true)} className="p-2 text-mute transition-colors hover:text-paper" aria-label="Search projects (press /)"><Search className="h-[18px] w-[18px]" /></button>
          {user && <Link href="/notifications" className="relative p-2 text-mute transition-colors hover:text-paper" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}><Bell className="h-[18px] w-[18px]" />{unread > 0 && <span className="absolute right-0.5 top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-ember px-1 font-mono text-[9px] font-bold text-ink">{unread > 9 ? '9+' : unread}</span>}</Link>}
          <Link href="/submit" className="btn btn-primary btn-sm hidden sm:inline-flex">Submit project</Link>
          {user ? (
            <div className="relative">
              <button onClick={() => setMenu((m) => !m)} aria-haspopup="menu" aria-expanded={menu} className="ml-1 rounded-full ring-1 ring-line transition hover:ring-paper" aria-label="Account menu"><Avatar src={profile?.avatar_url} name={nameOf(profile) ?? 'U'} size={32} /></button>
              <AnimatePresence>{menu && (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} role="menu" className="absolute right-0 mt-3 w-56 border border-line bg-card py-2 shadow-2xl">
                  <div className="border-b border-line px-4 pb-2 text-sm">{nameOf(profile)}<div className="label">@{profile?.username}</div></div>
                  {profile && <Link role="menuitem" href={`/u/${profile.username}`} className="block px-4 py-2 text-sm text-mute hover:bg-ink2 hover:text-paper">My profile</Link>}
                  <Link role="menuitem" href="/dashboard" className="block px-4 py-2 text-sm text-mute hover:bg-ink2 hover:text-paper">Dashboard</Link>
                  <Link role="menuitem" href="/dashboard?tab=settings" className="block px-4 py-2 text-sm text-mute hover:bg-ink2 hover:text-paper">Settings</Link>
                  <button role="menuitem" onClick={async () => { await signOut(); router.push('/'); }} className="block w-full px-4 py-2 text-left text-sm text-ember hover:bg-ink2">Log out</button>
                </motion.div>)}</AnimatePresence>
            </div>
          ) : (<><Link href="/login" className="btn btn-ghost btn-sm hidden sm:inline-flex">Log in</Link></>)}
          <button onClick={() => setOpen(true)} className="p-2 text-paper lg:hidden" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
        </div>
      </div>

      <AnimatePresence>{search && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] bg-ink/95 backdrop-blur-md" onClick={() => setSearch(false)}>
          <form onSubmit={go} onClick={(e) => e.stopPropagation()} className="container-x pt-[22vh]" role="search">
            <label className="label" htmlFor="gsearch">Search every unfinished project</label>
            <input id="gsearch" ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type, then press Enter…" className="mt-4 w-full border-b-2 border-line bg-transparent pb-4 font-display text-4xl font-bold tracking-tight text-paper placeholder:text-line focus:border-ember focus:outline-none md:text-7xl" />
            <p className="label mt-4">Esc to close</p>
          </form>
          <button className="absolute right-5 top-5 p-2" onClick={() => setSearch(false)} aria-label="Close search"><X /></button>
        </motion.div>)}</AnimatePresence>

      <AnimatePresence>{open && (
        <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'tween', duration: 0.3 }} className="fixed inset-0 z-[80] flex flex-col bg-ink p-6 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="flex items-center justify-between"><Logo /><button onClick={() => setOpen(false)} aria-label="Close menu"><X /></button></div>
          <nav className="mt-10 flex flex-col gap-1">
            {LINKS.map(([href, label], i) => <motion.div key={href} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.05 * i }}><Link href={href} className="block border-b border-line py-4 font-display text-4xl font-bold tracking-tight">{label}</Link></motion.div>)}
          </nav>
          <div className="mt-auto flex flex-col gap-3">
            <Link href="/submit" className="btn btn-primary">Submit project</Link>
            {user ? <><Link href="/dashboard" className="btn btn-ghost">Dashboard</Link><button className="btn btn-ghost" onClick={async () => { await signOut(); setOpen(false); router.push('/'); }}>Log out</button></> : <Link href="/login" className="btn btn-ghost">Log in / Register</Link>}
          </div>
        </motion.div>)}</AnimatePresence>
    </header>
  );
}
