'use client';
import { useState } from 'react';
import { X } from 'lucide-react';
import { submitRequest } from '@/lib/api';
import { MODES, type Mode } from '@/lib/constants';
import { isUrl, len, splitList, type Errors } from '@/lib/validation';
import { Button, Field, Input, Textarea } from './ui';
import { useToast } from './Toast';
import type { Project } from '@/lib/types';

export function RequestModal({ project, userId, onClose, onDone }: { project: Project; userId: string; onClose: () => void; onDone: () => void }) {
  const mode = project.mode as Mode; const { toast } = useToast();
  const [f, setF] = useState({ introduction: '', skills: '', experience: '', proposed_contribution: '', portfolio_url: '', github_url: '', reason: '', plans: '', direction: '', proposed_conditions: '', accepts_terms: false });
  const [errs, setErrs] = useState<Errors>({}); const [busy, setBusy] = useState(false);
  const set = (k: string, v: string | boolean) => setF((s) => ({ ...s, [k]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); const er: Errors = {};
    if (mode === 'collaboration') {
      if (!len(f.introduction, 10, 2000)) er.introduction = '10-2000 characters.';
      if (!len(f.experience, 10, 3000)) er.experience = '10-3000 characters.';
      if (!len(f.proposed_contribution, 10, 3000)) er.proposed_contribution = '10-3000 characters.';
      if (!isUrl(f.portfolio_url)) er.portfolio_url = 'Enter a valid link.';
      if (!isUrl(f.github_url)) er.github_url = 'Enter a valid link.';
    } else {
      if (!len(f.reason, 10, 2000)) er.reason = '10-2000 characters.';
      if (!len(f.experience, 10, 3000)) er.experience = '10-3000 characters.';
      if (!len(f.plans, 10, 3000)) er.plans = '10-3000 characters.';
      if (!len(f.direction, 10, 3000)) er.direction = '10-3000 characters.';
      if (mode === 'adoption' && !f.accepts_terms) er.accepts_terms = 'You must accept the stated licence and usage terms.';
    }
    setErrs(er); if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const base = { project_id: project.id, applicant_id: userId };
      const row = mode === 'collaboration'
        ? { ...base, introduction: f.introduction.trim(), skills: splitList(f.skills), experience: f.experience.trim(), proposed_contribution: f.proposed_contribution.trim(), portfolio_url: f.portfolio_url || null, github_url: f.github_url || null }
        : mode === 'takeover'
          ? { ...base, reason: f.reason.trim(), experience: f.experience.trim(), plans: f.plans.trim(), direction: f.direction.trim(), proposed_conditions: f.proposed_conditions.trim() || null }
          : { ...base, reason: f.reason.trim(), experience: f.experience.trim(), plans: f.plans.trim(), direction: f.direction.trim(), accepts_terms: f.accepts_terms };
      await submitRequest(mode, row);
      toast('Request sent. The owner has been notified.'); onDone(); onClose();
    } catch (x) {
      const m = x instanceof Error ? x.message : 'Failed'; toast(m.includes('duplicate') ? 'You already have a pending request on this project.' : m, 'err');
    } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-[90] overflow-y-auto bg-ink/90 p-4 backdrop-blur" role="dialog" aria-modal="true" aria-label={MODES[mode].action} onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} noValidate className="mx-auto my-10 w-full max-w-2xl space-y-5 border border-line bg-card p-6 md:p-10">
        <div className="flex items-start justify-between"><div><span className={`label ${MODES[mode].color}`}>{MODES[mode].label}</span><h2 className="h-display mt-2 text-4xl">{MODES[mode].action}</h2><p className="mt-2 text-sm text-mute">for {project.title}. Only you and the owner can read this.</p></div><button type="button" onClick={onClose} aria-label="Close"><X /></button></div>
        {mode === 'collaboration' ? (<>
          <Field label="Introduction" error={errs.introduction}><Textarea value={f.introduction} onChange={(e) => set('introduction', e.target.value)} rows={3} /></Field>
          <Field label="Your skills" hint="Comma separated"><Input value={f.skills} onChange={(e) => set('skills', e.target.value)} placeholder="react, postgres, ui design" /></Field>
          <Field label="Experience" error={errs.experience}><Textarea value={f.experience} onChange={(e) => set('experience', e.target.value)} /></Field>
          <Field label="Proposed contribution" error={errs.proposed_contribution}><Textarea value={f.proposed_contribution} onChange={(e) => set('proposed_contribution', e.target.value)} /></Field>
          <div className="grid gap-4 md:grid-cols-2"><Field label="Portfolio" error={errs.portfolio_url}><Input value={f.portfolio_url} onChange={(e) => set('portfolio_url', e.target.value)} placeholder="https://" /></Field><Field label="GitHub profile" error={errs.github_url}><Input value={f.github_url} onChange={(e) => set('github_url', e.target.value)} placeholder="https://github.com/you" /></Field></div>
        </>) : (<>
          {mode === 'adoption' && <div className="border border-mint/40 bg-mint/5 p-4 text-sm"><div className="label text-mint">Stated terms</div><p className="mt-2"><b>Licence:</b> {project.license ?? 'not stated'}</p><p className="mt-1 whitespace-pre-wrap text-paper/80"><b>Usage rights:</b> {project.usage_rights ?? 'not stated'}</p></div>}
          <Field label="Why are you interested?" error={errs.reason}><Textarea value={f.reason} onChange={(e) => set('reason', e.target.value)} rows={3} /></Field>
          <Field label="Relevant experience" error={errs.experience}><Textarea value={f.experience} onChange={(e) => set('experience', e.target.value)} /></Field>
          <Field label="Future development plans" error={errs.plans}><Textarea value={f.plans} onChange={(e) => set('plans', e.target.value)} /></Field>
          <Field label="Proposed project direction" error={errs.direction}><Textarea value={f.direction} onChange={(e) => set('direction', e.target.value)} /></Field>
          {mode === 'takeover' && <Field label="Conditions you propose (optional)" hint="Credit, licensing, revenue, anything you want agreed up front."><Textarea value={f.proposed_conditions} onChange={(e) => set('proposed_conditions', e.target.value)} rows={3} /></Field>}
          {mode === 'adoption' && <label className="flex items-start gap-3 text-sm"><input type="checkbox" checked={f.accepts_terms} onChange={(e) => set('accepts_terms', e.target.checked)} className="mt-1 accent-ember" /><span>I have read and accept the licence and usage terms above. {errs.accepts_terms && <span role="alert" className="block text-ember">{errs.accepts_terms}</span>}</span></label>}
        </>)}
        <div className="flex justify-end gap-3"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" loading={busy}>Send request</Button></div>
      </form>
    </div>
  );
}
