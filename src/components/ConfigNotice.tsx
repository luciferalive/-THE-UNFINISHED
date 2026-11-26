'use client';
import { isConfigured } from '@/lib/supabase/client';
export function ConfigNotice() {
  if (isConfigured()) return null;
  return (
    <div role="alert" className="container-x py-6">
      <div className="border border-ember/50 bg-ember/10 p-5 text-sm">
        <b className="font-display text-lg text-ember">Supabase is not configured.</b>
        <p className="mt-1 text-paper/80">No live data is shown, and nothing is faked. Copy <code className="font-mono">.env.example</code> to <code className="font-mono">.env.local</code>, add your Supabase URL and anon key, apply the migrations in <code className="font-mono">supabase/migrations</code>, and restart. See README.md.</p>
      </div>
    </div>
  );
}
