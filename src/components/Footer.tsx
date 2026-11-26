import Link from 'next/link';
import { Logo } from './Logo';
export function Footer() {
  return (
    <footer className="mt-32 border-t border-line">
      <div className="container-x grid gap-12 py-16 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div><Logo size={36} /><p className="h-display mt-6 text-3xl">Someone started it.<br /><span className="text-ember">Someone else can finish it.</span></p></div>
        {[['Explore', [['/discover', 'Discover'], ['/collaborate', 'Collaborate'], ['/takeover', 'Takeover'], ['/adoption', 'Adoption'], ['/resurrected', 'Resurrected']]], ['Create', [['/submit', 'Submit a project'], ['/dashboard', 'Dashboard'], ['/login', 'Log in'], ['/register', 'Register']]], ['Principles', [['/about', 'How it works'], ['/about#rights', 'Ownership & licensing']]]].map(([h, ls]) => (
          <div key={h as string}><h4 className="label mb-4">{h as string}</h4><ul className="space-y-2.5">{(ls as string[][]).map(([href, t]) => <li key={href}><Link href={href} className="text-sm text-mute transition-colors hover:text-paper">{t}</Link></li>)}</ul></div>
        ))}
      </div>
      <div className="border-t border-line"><div className="container-x flex flex-wrap justify-between gap-2 py-5 label"><span>© {new Date().getFullYear()} The Unfinished</span><span>Abandoned does not mean free to use. Permission is always explicit.</span></div></div>
    </footer>
  );
}
