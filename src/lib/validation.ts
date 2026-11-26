// Dependency-free input validation. The database enforces the same limits (CHECK constraints), this gives friendly messages first.
export type Errors = Record<string, string>;
export const len = (v: string | undefined | null, min: number, max: number) => { const n = (v ?? '').trim().length; return n >= min && n <= max; };
export const isUrl = (v: string | undefined | null) => { if (!v) return true; try { const u = new URL(v); return u.protocol === 'https:' || u.protocol === 'http:'; } catch { return false; } };
export const clampInt = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number.isFinite(n) ? n : min)));
export const splitList = (v: string, max = 20) => Array.from(new Set(v.split(',').map((s) => s.trim()).filter((s) => s && s.length <= 40))).slice(0, max);
export const usernameOk = (v: string) => /^[a-z0-9_]{3,24}$/.test(v);
export const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

export type ProjectForm = {
  title: string; short_description: string; description: string; category: string; completion: number; technologies: string; skills: string;
  problems: string; abandonment_reason: string; objectives: string; mode: string; github_url: string; website_url: string; demo_url: string;
  resources_summary: string; ownership_declaration: boolean; license: string; usage_rights: string; transfer_conditions: string;
};
export function validateProjectStep(step: number, f: ProjectForm): Errors {
  const e: Errors = {};
  if (step === 1) {
    if (!len(f.title, 3, 120)) e.title = 'Title must be 3-120 characters.';
    if (!len(f.short_description, 10, 220)) e.short_description = 'Short description must be 10-220 characters.';
    if (f.description.length > 20000) e.description = 'Description is too long.';
    if (!f.category) e.category = 'Choose a category.';
  }
  if (step === 2) { if (f.completion < 0 || f.completion > 100) e.completion = 'Completion must be 0-100.'; }
  if (step === 3) { if (!['collaboration', 'takeover', 'adoption'].includes(f.mode)) e.mode = 'Choose a project mode.'; }
  if (step === 4) { for (const k of ['github_url', 'website_url', 'demo_url'] as const) if (!isUrl(f[k])) e[k] = 'Enter a valid http(s) link.'; }
  if (step === 5) {
    if (!f.ownership_declaration) e.ownership_declaration = 'You must declare that you own this project or have the right to share it.';
    if (f.mode === 'adoption') {
      if (!len(f.license, 1, 120)) e.license = 'Adoption requires a licence (e.g. MIT, CC-BY, "All rights reserved, permission granted below").';
      if (!len(f.usage_rights, 5, 4000)) e.usage_rights = 'State explicitly what adopters may do. Abandoned projects are never assumed free to use.';
    }
    if (f.mode === 'takeover' && f.transfer_conditions.length > 4000) e.transfer_conditions = 'Too long.';
  }
  return e;
}
