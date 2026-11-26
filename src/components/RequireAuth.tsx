'use client';
import Link from 'next/link';
import { useAuth } from './AuthProvider';
import { LinkButton, Spinner } from './ui';
import { usePathname } from 'next/navigation';
export function RequireAuth({ children }: { children: (u: { id: string }) => React.ReactNode }) {
  const { user, loading, configured } = useAuth(); const path = usePathname();
  if (!configured) return <div className="container-x py-24 text-mute">Configure Supabase to use this page.</div>;
  if (loading) return <Spinner />;
  if (!user) return <div className="container-x py-32 text-center"><h1 className="h-display text-5xl">Log in to continue.</h1><div className="mt-8 flex justify-center gap-3"><LinkButton href={`/login?next=${encodeURIComponent(path)}`}>Log in</LinkButton><LinkButton variant="ghost" href="/register">Register</LinkButton></div><p className="label mt-6"><Link href="/discover">or keep browsing</Link></p></div>;
  return <>{children(user)}</>;
}
