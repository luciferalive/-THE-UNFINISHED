'use client';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { Background } from '@/components/Background';
import { ProjectRail } from '@/components/ProjectRail';
import { LinkButton, SectionHead } from '@/components/ui';
import { getStats } from '@/lib/api';
import { useAsync } from '@/lib/useAsync';

const WORDS = ['ABANDONED', 'STALLED', 'HALF-BUILT', 'FORGOTTEN', 'UNFINISHED', 'ABANDONED', 'STALLED', 'HALF-BUILT', 'FORGOTTEN', 'UNFINISHED'];

function Stats() {
  const { data, loading } = useAsync(getStats, []);
  const items: [string, number | undefined][] = [['Projects published', data?.projects], ['Resurrected', data?.resurrected], ['Members', data?.members], ['Collaborators placed', data?.collaborators], ['Open requests', data?.open_requests]];
  return (
    <div className="grid grid-cols-2 border-l border-t border-line md:grid-cols-5">
      {items.map(([l, v]) => (
        <div key={l} className="border-b border-r border-line p-6">
          <div className="h-display text-5xl md:text-6xl" aria-live="polite">{loading ? '…' : v ?? '–'}</div>
          <div className="label mt-3">{l}</div>
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <>
      <section className="relative overflow-hidden border-b border-line">
        <Background />
        <div className="container-x pb-24 pt-20 md:pb-36 md:pt-32">
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="label flex items-center gap-3"><span className="h-px w-10 bg-ember" />Someone started it. Someone else can finish it.</motion.p>
          <h1 className="h-display mt-8 text-[clamp(3rem,10.5vw,10rem)]">
            {['YOUR UNFINISHED IDEA', 'DESERVES ANOTHER'].map((line, i) => (
              <span key={line} className="block overflow-hidden"><motion.span className="block" initial={{ y: '105%' }} animate={{ y: 0 }} transition={{ duration: 0.9, delay: 0.1 + i * 0.12, ease: [0.2, 0.8, 0.2, 1] }}>{line}</motion.span></span>
            ))}
            <span className="block overflow-hidden"><motion.span className="block text-ember" initial={{ y: '105%' }} animate={{ y: 0 }} transition={{ duration: 0.9, delay: 0.34, ease: [0.2, 0.8, 0.2, 1] }}>LIFE<span className="stroke-text">.</span></motion.span></span>
          </h1>
          <motion.p initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 }} className="mt-10 max-w-xl text-lg text-mute">Discover abandoned projects, find collaborators, and give forgotten ideas a second chance.</motion.p>
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.85 }} className="mt-10 flex flex-wrap gap-3">
            <LinkButton href="/discover">Explore projects</LinkButton><LinkButton href="/submit" variant="ghost">Submit your project</LinkButton>
          </motion.div>
        </div>
        <div className="overflow-hidden border-t border-line py-4" aria-hidden>
          <div className="flex w-max animate-marquee gap-10 font-display text-2xl font-bold uppercase tracking-tight text-line">
            {WORDS.concat(WORDS).map((w, i) => <span key={i} className="flex items-center gap-10">{w}<span className="text-ember">✦</span></span>)}
          </div>
        </div>
      </section>

      <section className="container-x mt-28"><SectionHead index="01" title="Featured projects" sub="The most-loved unfinished work right now." href="/discover?sort=popular" /><ProjectRail filters={{ sort: 'popular', status: 'open' }} emptyTitle="No projects yet" emptyText="Be the first to publish something unfinished." /></section>
      <section className="container-x mt-28"><SectionHead index="02" title="Looking for collaborators" sub="Creators who are still in, and need more hands." href="/collaborate" /><ProjectRail filters={{ mode: 'collaboration', status: 'open' }} emptyTitle="No open collaborations" emptyText="Nobody is looking for collaborators yet." /></section>
      <section className="container-x mt-28"><SectionHead index="03" title="Open for takeover" sub="Creators who want someone else to continue." href="/takeover" /><ProjectRail filters={{ mode: 'takeover', status: 'open' }} emptyTitle="No takeovers open" emptyText="No creator is offering to hand over a project right now." /></section>
      <section className="container-x mt-28"><SectionHead index="04" title="Available for adoption" sub="Abandoned work, available under explicit, stated terms." href="/adoption" /><ProjectRail filters={{ mode: 'adoption', status: 'open' }} emptyTitle="Nothing to adopt yet" emptyText="No abandoned projects have been listed with adoption terms." /></section>
      <section className="container-x mt-28"><SectionHead index="05" title="Recently resurrected" sub="Projects that got their second life." href="/resurrected" /><ProjectRail filters={{ status: 'resurrected', sort: 'updated' }} emptyTitle="No resurrections yet" emptyText="The first completed takeover or adoption will appear here." /></section>

      <section className="container-x mt-28">
        <SectionHead index="06" title="How it works" />
        <div className="grid border-l border-t border-line md:grid-cols-3">
          {[['01', 'Publish something unfinished.', 'Describe where you stopped, what remains and why. Choose collaboration, takeover or adoption, and state what others may do with it.'], ['02', 'Find someone who can help.', 'People send applications or proposals with their skills and plans. You compare them, message them and decide.'], ['03', 'Bring the project back to life.', 'Accepted collaborators get a private workspace. Transfers are explicit, confirmed by both sides, and recorded in the project history.']].map(([n, t, d]) => (
            <div key={n} className="group border-b border-r border-line p-8 transition-colors hover:bg-card"><span className="font-mono text-sm text-ember">{n}</span><h3 className="h-display mt-16 text-3xl">{t}</h3><p className="mt-4 text-sm text-mute">{d}</p></div>
          ))}
        </div>
      </section>

      <section className="container-x mt-28"><SectionHead index="07" title="Community statistics" sub="Live numbers from the database." /><Stats /></section>

      <section className="container-x mt-28">
        <div className="relative overflow-hidden border border-line bg-card px-6 py-20 text-center md:py-32">
          <Background />
          <h2 className="h-display text-[clamp(2.5rem,8vw,7rem)]">THE NEXT CHAPTER<br /><span className="text-ember">COULD BE YOURS.</span></h2>
          <div className="mt-10 flex flex-wrap justify-center gap-3"><LinkButton href="/discover">Explore projects</LinkButton><LinkButton href="/submit" variant="ghost">Submit your project</LinkButton></div>
          <p className="label mt-8">New here? <Link href="/register" className="text-paper underline underline-offset-4">Create an account</Link></p>
        </div>
      </section>
    </>
  );
}
