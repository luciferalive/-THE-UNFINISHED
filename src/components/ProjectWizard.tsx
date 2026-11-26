'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Upload } from 'lucide-react';
import { getProject, publicUrl, saveProject, uploadFile, type ProjectInput } from '@/lib/api';
import { supabase } from '@/lib/supabase/client';
import { CATEGORIES, FILE_TYPES, IMAGE_TYPES, LIMITS, MODES, type Mode } from '@/lib/constants';
import { clampInt, splitList, validateProjectStep, type Errors, type ProjectForm } from '@/lib/validation';
import { Button, ErrorBox, Field, Input, Select, Spinner, Textarea, Progress } from './ui';
import { useToast } from './Toast';
import { cn } from '@/lib/utils';
import { RequireAuth } from './RequireAuth';

const STEPS = ['Basics', 'Progress', 'Mode', 'Resources', 'Ownership', 'Preview'];
const empty: ProjectForm = { title: '', short_description: '', description: '', category: '', completion: 50, technologies: '', skills: '', problems: '', abandonment_reason: '', objectives: '', mode: '', github_url: '', website_url: '', demo_url: '', resources_summary: '', ownership_declaration: false, license: '', usage_rights: '', transfer_conditions: '' };

function Wizard({ userId, projectId }: { userId: string; projectId?: string }) {
  const router = useRouter(); const { toast } = useToast();
  const [step, setStep] = useState(1), [f, setF] = useState<ProjectForm>(empty), [errs, setErrs] = useState<Errors>({});
  const [id, setId] = useState<string | null>(projectId ?? null), [status, setStatus] = useState<string>('draft');
  const [cover, setCover] = useState<string | null>(null), [shots, setShots] = useState<string[]>([]);
  const [loading, setLoading] = useState(!!projectId), [busy, setBusy] = useState(false), [loadErr, setLoadErr] = useState<string | null>(null);
  const [files, setFiles] = useState<{ id: string; name: string }[]>([]);
  const set = <K extends keyof ProjectForm>(k: K, v: ProjectForm[K]) => setF((s) => ({ ...s, [k]: v }));

  useEffect(() => {
    if (!projectId) { try { const d = localStorage.getItem('unfinished-new-draft'); if (d) setF({ ...empty, ...JSON.parse(d) }); } catch {} return; }
    (async () => {
      try {
        const p = await getProject(projectId);
        if (!p) throw new Error('Project not found.'); if (p.owner_id !== userId) throw new Error('Only the owner can edit this project.');
        setStatus(p.status); setCover(p.cover_url); setShots(p.screenshots);
        setF({ title: p.title, short_description: p.short_description, description: p.description, category: p.category, completion: p.completion, technologies: p.technologies.join(', '), skills: (p.project_skills ?? []).map((s) => s.skill).join(', '),
          problems: p.problems ?? '', abandonment_reason: p.abandonment_reason ?? '', objectives: p.objectives ?? '', mode: p.mode, github_url: p.github_url ?? '', website_url: p.website_url ?? '', demo_url: p.demo_url ?? '', resources_summary: p.resources_summary ?? '',
          ownership_declaration: p.ownership_declaration, license: p.license ?? '', usage_rights: p.usage_rights ?? '', transfer_conditions: p.transfer_conditions ?? '' });
        const fl = await supabase().from('project_files').select('id,name').eq('project_id', projectId); setFiles((fl.data as { id: string; name: string }[]) ?? []);
      } catch (e) { setLoadErr(e instanceof Error ? e.message : 'Failed to load'); } finally { setLoading(false); }
    })();
  }, [projectId, userId]);
  useEffect(() => { if (!projectId) try { localStorage.setItem('unfinished-new-draft', JSON.stringify(f)); } catch {} }, [f, projectId]);

  const toInput = (st: 'draft' | 'open'): ProjectInput => ({
    title: f.title.trim(), short_description: f.short_description.trim(), description: f.description, category: f.category || 'other', mode: (f.mode || 'collaboration') as Mode, status: st,
    completion: clampInt(f.completion, 0, 100), technologies: splitList(f.technologies), objectives: f.objectives || null, problems: f.problems || null, abandonment_reason: f.abandonment_reason || null,
    resources_summary: f.resources_summary || null, github_url: f.github_url || null, website_url: f.website_url || null, demo_url: f.demo_url || null, cover_url: cover, screenshots: shots,
    ownership_declaration: f.ownership_declaration, license: f.license || null, usage_rights: f.usage_rights || null, transfer_conditions: f.transfer_conditions || null,
  });

  const persist = async (target: 'draft' | 'open') => {
    const st = status === 'draft' ? target : status; // published projects keep their status (open / resurrected / ...)
    const saved = await saveProject(id, userId, toInput(st as 'draft' | 'open'), splitList(f.skills, 12));
    setId(saved); if (target === 'open' && status === 'draft') setStatus('open'); return saved;
  };
  const saveDraft = async () => {
    const e = { ...validateProjectStep(1, f) }; setErrs(e);
    if (Object.keys(e).length) { setStep(1); return toast('A draft needs a valid title, short description and category.', 'err'); }
    setBusy(true); try { await persist('draft'); toast(status === 'draft' ? 'Draft saved.' : 'Changes saved.'); } catch (x) { toast(x instanceof Error ? x.message : 'Save failed', 'err'); } finally { setBusy(false); }
  };
  const next = async () => {
    const e = validateProjectStep(step, f); setErrs(e); if (Object.keys(e).length) return;
    if (step === 3 && !id) { // uploads in step 4 need a project id: create the draft now
      setBusy(true); try { await persist('draft'); } catch (x) { toast(x instanceof Error ? x.message : 'Could not save draft', 'err'); setBusy(false); return; } setBusy(false);
    }
    setStep(step + 1); window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const publish = async () => {
    for (let s = 1; s <= 5; s++) { const e = validateProjectStep(s, f); if (Object.keys(e).length) { setErrs(e); setStep(s); return toast('Fix the highlighted fields before publishing.', 'err'); } }
    setBusy(true);
    try { const pid = await persist('open'); try { localStorage.removeItem('unfinished-new-draft'); } catch {} toast('Published.'); router.push(`/projects/${pid}`); }
    catch (x) { toast(x instanceof Error ? x.message : 'Publish failed', 'err'); setBusy(false); }
  };

  const upload = async (kind: 'cover' | 'shots' | 'docs', list: FileList | null) => {
    if (!list?.length || !id) return;
    setBusy(true);
    try {
      for (const file of Array.from(list)) {
        const isImg = kind !== 'docs';
        if (!(isImg ? IMAGE_TYPES : FILE_TYPES).includes(file.type)) throw new Error(`${file.name}: file type ${file.type || 'unknown'} is not allowed.`);
        const max = isImg ? LIMITS.imageBytes : LIMITS.fileBytes; if (file.size > max) throw new Error(`${file.name} is larger than ${max / 1048576} MB.`);
        if (isImg) {
          const url = publicUrl('project-media', await uploadFile('project-media', id, file));
          if (kind === 'cover') setCover(url); else setShots((s) => [...s, url].slice(0, 8));
        } else {
          const path = await uploadFile('project-files', id, file);
          const r = await supabase().from('project_files').insert({ project_id: id, uploader_id: userId, name: file.name, storage_path: path, mime_type: file.type, size_bytes: file.size, visibility: 'team' }).select('id,name').single();
          if (r.error) throw new Error(r.error.message); setFiles((x) => [...x, r.data as { id: string; name: string }]);
        }
      }
      toast('Uploaded. Remember to save or publish to keep image changes.');
    } catch (x) { toast(x instanceof Error ? x.message : 'Upload failed', 'err'); } finally { setBusy(false); }
  };

  if (loading) return <Spinner />;
  if (loadErr) return <div className="container-x py-16"><ErrorBox message={loadErr} /></div>;
  const E = (k: string) => errs[k];
  const mode = f.mode as Mode | '';

  return (
    <div className="container-x py-16 md:py-24">
      <span className="label text-ember">{projectId ? 'Edit project' : 'Submit a project'}</span>
      <h1 className="h-display mt-3 text-5xl md:text-8xl">{projectId ? 'REFINE IT.' : 'WHERE DID YOU STOP?'}</h1>
      <ol className="mt-12 grid grid-cols-3 gap-px bg-line md:grid-cols-6" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s}><button type="button" onClick={() => (i + 1 < step || id) && setStep(i + 1)} aria-current={step === i + 1 ? 'step' : undefined} className={cn('flex w-full items-center gap-2 bg-ink px-3 py-3 text-left font-mono text-[11px] uppercase tracking-wider', step === i + 1 ? 'text-ember' : i + 1 < step ? 'text-paper' : 'text-mute')}>{i + 1 < step ? <Check className="h-3 w-3" /> : <span>{i + 1}</span>}{s}</button></li>
        ))}
      </ol>

      <div className="mt-10 max-w-3xl space-y-6">
        {step === 1 && <>
          <Field label="Project title" error={E('title')}><Input value={f.title} onChange={(e) => set('title', e.target.value)} maxLength={120} /></Field>
          <Field label="Short description" error={E('short_description')} hint={`${f.short_description.length}/220. Shown on cards.`}><Textarea value={f.short_description} onChange={(e) => set('short_description', e.target.value)} rows={2} maxLength={220} /></Field>
          <Field label="Full description" error={E('description')}><Textarea value={f.description} onChange={(e) => set('description', e.target.value)} rows={8} /></Field>
          <Field label="Category" error={E('category')}><Select value={f.category} onChange={(e) => set('category', e.target.value)}><option value="">Choose…</option>{CATEGORIES.map(([s, l]) => <option key={s} value={s}>{l}</option>)}</Select></Field>
        </>}
        {step === 2 && <>
          <Field label={`Completion: ${f.completion}%`} error={E('completion')}><input type="range" min={0} max={100} value={f.completion} onChange={(e) => set('completion', Number(e.target.value))} className="w-full accent-[#FF6542]" /><div className="mt-3"><Progress value={f.completion} /></div></Field>
          <Field label="Technologies" hint="Comma separated, e.g. TypeScript, Postgres, Arduino"><Input value={f.technologies} onChange={(e) => set('technologies', e.target.value)} /></Field>
          <Field label="Required skills" hint="Comma separated. People can filter by these."><Input value={f.skills} onChange={(e) => set('skills', e.target.value)} /></Field>
          <Field label="Project objectives"><Textarea value={f.objectives} onChange={(e) => set('objectives', e.target.value)} /></Field>
          <Field label="Current problems"><Textarea value={f.problems} onChange={(e) => set('problems', e.target.value)} /></Field>
          <Field label="Reason for stopping"><Textarea value={f.abandonment_reason} onChange={(e) => set('abandonment_reason', e.target.value)} /></Field>
        </>}
        {step === 3 && <fieldset><legend className="label mb-3">Choose the project mode</legend>
          <div className="grid gap-3 md:grid-cols-3">{(Object.keys(MODES) as Mode[]).map((m) => (
            <button type="button" key={m} onClick={() => set('mode', m)} aria-pressed={f.mode === m} className={cn('border p-5 text-left transition-colors', f.mode === m ? 'border-ember bg-ember/10' : 'border-line hover:border-paper')}>
              <span className={`label ${MODES[m].color}`}>{MODES[m].label}</span><p className="mt-3 text-sm text-paper/80">{MODES[m].blurb}</p>
              <p className="mt-3 text-xs text-mute">{m === 'collaboration' ? 'You stay the owner. You accept applicants into a workspace and assign roles.' : m === 'takeover' ? 'People send proposals. You and the applicant agree explicit conditions, then ownership transfers.' : 'The project is listed as abandoned. You must state the licence and usage rights.'}</p>
            </button>))}</div>{E('mode') && <p role="alert" className="mt-2 text-xs text-ember">{E('mode')}</p>}</fieldset>}
        {step === 4 && <>
          <div className="grid gap-4 md:grid-cols-3"><Field label="GitHub repository" error={E('github_url')}><Input value={f.github_url} onChange={(e) => set('github_url', e.target.value)} placeholder="https://" /></Field><Field label="Website" error={E('website_url')}><Input value={f.website_url} onChange={(e) => set('website_url', e.target.value)} placeholder="https://" /></Field><Field label="Demo link" error={E('demo_url')}><Input value={f.demo_url} onChange={(e) => set('demo_url', e.target.value)} placeholder="https://" /></Field></div>
          <Field label="Available resources" hint="What can a new maintainer inherit? Code, designs, data, domain, hardware…"><Textarea value={f.resources_summary} onChange={(e) => set('resources_summary', e.target.value)} /></Field>
          <div className="space-y-5 border border-line p-5">
            <div><div className="label mb-2">Cover image (public, max 5 MB: png, jpg, webp, gif)</div>{cover && /* eslint-disable-next-line @next/next/no-img-element */ <img src={cover} alt="Cover preview" className="mb-3 h-32 border border-line object-cover" />}<label className="btn btn-ghost btn-sm cursor-pointer"><Upload className="h-3.5 w-3.5" />Choose image<input type="file" accept={IMAGE_TYPES.join(',')} className="sr-only" disabled={!id || busy} onChange={(e) => upload('cover', e.target.files)} /></label></div>
            <div><div className="label mb-2">Screenshots (public, up to 8)</div><div className="mb-3 flex flex-wrap gap-2">{shots.map((s) => <div key={s} className="relative">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={s} alt="Screenshot" className="h-20 border border-line" /><button type="button" onClick={() => setShots((x) => x.filter((y) => y !== s))} className="absolute -right-2 -top-2 grid h-5 w-5 place-items-center rounded-full bg-ember text-xs text-ink" aria-label="Remove screenshot">×</button></div>)}</div><label className="btn btn-ghost btn-sm cursor-pointer"><Upload className="h-3.5 w-3.5" />Add screenshots<input type="file" multiple accept={IMAGE_TYPES.join(',')} className="sr-only" disabled={!id || busy} onChange={(e) => upload('shots', e.target.files)} /></label></div>
            <div><div className="label mb-2">Documents and project files (team-only, max 25 MB: pdf, zip, txt, md, json, images)</div><ul className="mb-3 text-sm text-mute">{files.map((x) => <li key={x.id}>· {x.name}</li>)}</ul><label className="btn btn-ghost btn-sm cursor-pointer"><Upload className="h-3.5 w-3.5" />Upload file<input type="file" multiple accept={FILE_TYPES.join(',')} className="sr-only" disabled={!id || busy} onChange={(e) => upload('docs', e.target.files)} /></label><p className="mt-2 text-xs text-mute">Project files are private: only accepted team members can open them.</p></div>
          </div>
        </>}
        {step === 5 && <>
          <label className="flex items-start gap-3 border border-line p-4 text-sm"><input type="checkbox" checked={f.ownership_declaration} onChange={(e) => set('ownership_declaration', e.target.checked)} className="mt-1 accent-ember" /><span><b>Ownership declaration.</b> I created this project, or I have the right to share it and to offer the permissions I describe below.{E('ownership_declaration') && <span role="alert" className="mt-1 block text-ember">{E('ownership_declaration')}</span>}</span></label>
          <Field label={`Licence${mode === 'adoption' ? ' (required)' : ''}`} error={E('license')} hint="e.g. MIT, Apache-2.0, CC-BY-4.0, or All rights reserved"><Input value={f.license} onChange={(e) => set('license', e.target.value)} /></Field>
          <Field label={`Available usage rights${mode === 'adoption' ? ' (required)' : ''}`} error={E('usage_rights')} hint="What may a new maintainer do: fork, rebrand, sell, reuse assets, keep your credit? Nothing is assumed."><Textarea value={f.usage_rights} onChange={(e) => set('usage_rights', e.target.value)} rows={4} /></Field>
          {mode !== 'collaboration' && <Field label="Transfer conditions" error={E('transfer_conditions')} hint="Attribution, revenue share, naming, anything you will require. Final terms are agreed per proposal."><Textarea value={f.transfer_conditions} onChange={(e) => set('transfer_conditions', e.target.value)} rows={4} /></Field>}
        </>}
        {step === 6 && <div className="space-y-5 border border-line p-6">
          <div className="label">Preview</div><h2 className="h-display text-4xl">{f.title || 'Untitled'}</h2><p className="text-mute">{f.short_description}</p><Progress value={f.completion} />
          <dl className="grid gap-4 text-sm md:grid-cols-2">{[['Category', CATEGORIES.find((c) => c[0] === f.category)?.[1]], ['Mode', mode ? MODES[mode].label : ''], ['Skills', f.skills], ['Technologies', f.technologies], ['Licence', f.license || 'not stated'], ['Ownership declared', f.ownership_declaration ? 'Yes' : 'No']].map(([k, v]) => <div key={k as string}><dt className="label">{k}</dt><dd className="mt-1">{(v as string) || '-'}</dd></div>)}</dl>
          <p className="text-xs text-mute">Publishing makes this visible to everyone. Applications and files stay private to you and your accepted team.</p>
        </div>}
      </div>

      <div className="mt-12 flex max-w-3xl flex-wrap justify-between gap-3 border-t border-line pt-6">
        <div className="flex gap-3">{step > 1 && <Button variant="ghost" onClick={() => setStep(step - 1)}>← Back</Button>}<Button variant="ghost" onClick={saveDraft} loading={busy}>{status === 'draft' ? 'Save draft' : 'Save changes'}</Button></div>
        {step < 6 ? <Button onClick={next} loading={busy}>Continue →</Button> : <Button onClick={publish} loading={busy}>{status === 'draft' ? 'Publish project' : 'Save & publish changes'}</Button>}
      </div>
    </div>
  );
}
export function ProjectWizard({ projectId }: { projectId?: string }) { return <RequireAuth>{(u) => <Wizard userId={u.id} projectId={projectId} />}</RequireAuth>; }
