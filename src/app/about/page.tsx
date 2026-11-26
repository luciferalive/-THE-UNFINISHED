import { LinkButton } from '@/components/ui';
export const metadata = { title: 'How it works' };
const MODES = [['Collaboration', 'The creator stays the owner and wants more people. Applicants describe their skills and proposed contribution. The owner accepts or rejects, assigns a role, and accepted contributors get a private workspace.', 'text-violet'], ['Takeover', 'The creator wants someone else to take control. Applicants send proposals; the owner states explicit transfer conditions; the applicant confirms. Only then does ownership move, and the original creator stays credited.', 'text-ember'], ['Adoption', 'The project is abandoned. The creator lists the licence and exactly what may be reused. Adopters must accept those terms. History is preserved.', 'text-mint']];
export default function Page() {
  return (
    <div className="container-x py-16 md:py-24">
      <span className="label text-ember">How it works</span><h1 className="h-display mt-3 max-w-4xl text-5xl md:text-8xl">A SECOND CHANCE, WITH RULES.</h1>
      <div className="mt-16 grid border-l border-t border-line md:grid-cols-3">{MODES.map(([t, d, c]) => <div key={t} className="border-b border-r border-line p-8"><h2 className={`h-display text-3xl ${c}`}>{t}</h2><p className="mt-4 text-sm text-mute">{d}</p></div>)}</div>
      <section id="rights" className="mt-20 max-w-3xl"><h2 className="h-display text-4xl">Ownership and licensing</h2>
        <p className="mt-5 text-mute">Abandoned does not mean free to use. Every project carries an ownership declaration, a licence and a statement of usage rights written by the publisher. Adoption listings cannot be published without them. Nothing is transferred without an explicit, two-sided confirmation, and the transfer (previous owner, new owner, date, agreed conditions) is permanently recorded in the project history.</p>
        <p className="mt-4 text-mute">If you believe a project was published without the right to share it, contact the platform operator. The Unfinished is a coordination platform, not a legal authority, and does not verify ownership claims.</p></section>
      <div className="mt-12 flex gap-3"><LinkButton href="/discover">Explore projects</LinkButton><LinkButton href="/submit" variant="ghost">Submit a project</LinkButton></div>
    </div>
  );
}
