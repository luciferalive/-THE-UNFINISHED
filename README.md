<div align="center">

# THE UNFINISHED

### *Someone started it. Someone else can finish it.*

A platform where people publish unfinished, abandoned or struggling projects, and others help complete them or take responsibility for them.

`Next.js 14` · `React 18` · `TypeScript` · `Tailwind CSS` · `Framer Motion` · `Supabase (Postgres, Auth, Storage, Realtime)` · `Vercel`

</div>

---

## Honest status (read this first)

| Area | Status |
| --- | --- |
| Database schema, RLS, workflow functions, storage policies | **Written and tested** on PostgreSQL (`npm run test:db`, 62 assertions: privacy, authorization, transfers, rate limits). Storage policies were only applied against a stub schema, not a real Supabase project. |
| Validation and utility logic | **Unit-tested** (`npm run test:unit`, 7 tests). |
| Next.js app (UI, pages, workflows) | **Written, NOT built or run.** It was developed in an environment without package-install access, so `npm install`, `next build`, the type-check and browser testing have **not** been performed. Static checks only: every file parses, every import resolves to a real export. Expect to fix some type errors and visual details on first build. |
| Supabase connection | Not exercised against a live project. |

Nothing in the UI is hard-coded demo data: every list, count and statistic is read from the database. With no Supabase configured the app shows an explicit setup notice and empty states.

## Features

- **Three project modes.** *Collaboration* (apply, owner accepts/rejects, role assignment, private workspace), *Takeover* (proposals, owner states explicit conditions, applicant confirms, ownership transfers) and *Adoption* (abandoned projects with a mandatory licence and usage rights; adopters must accept the terms). The original creator is always preserved, and every transfer is recorded in `project_history` (previous owner, new owner, date, agreed conditions).
- **Discovery.** Full-text-style search, category, status, mode, skills and technologies filters, three sorts, grid and list layouts, pagination.
- **Submission wizard.** Six steps, drafts, cover/screenshot/document uploads, preview, publish. Editing and deletion by the owner.
- **Workspace** for accepted members: overview, kanban task board (drag and drop), milestones, updates, private files, team discussion, team and role management, activity.
- **Dashboard.** My projects, applications, incoming requests (side-by-side comparison), collaborations, proposals, adopted projects, notifications, messages, saved projects, settings.
- **Social, project-focused.** Comments with replies, likes, bookmarks, follows, notifications (realtime badge), private messages between an owner and their applicants.
- **Security.** Row Level Security on every table; authorization lives in `SECURITY DEFINER` functions; per-user hourly rate limits; file type and size limits at bucket level; no service key in the frontend.

## Setup

### 1. Supabase
1. Create a project at <https://supabase.com>.
2. Run the migrations in order, via the SQL editor or the CLI (`supabase db push`):
   `supabase/migrations/0001_schema.sql`, `0002_logic_rls.sql`, `0003_storage.sql`.
3. Auth settings: enable Email provider. Add your site URL and `http://localhost:3000` to *Authentication → URL configuration*.
4. Realtime (optional, for live notification badge and messages): enable replication for `notifications` and `messages`.

### 2. Local development
```bash
cp .env.example .env.local     # fill in the URL and anon key
npm install
npm run dev                    # http://localhost:3000
```
Environment variables:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anon key (safe in the browser because RLS protects data) |
| `NEXT_PUBLIC_SITE_URL` | Used for email-confirmation redirects |

**Never** add the `service_role` key to this app or to any `NEXT_PUBLIC_*` variable.

### 3. Tests
```bash
npm run test:unit     # validation and utils (Node 22+)
PGHOST=localhost PGUSER=postgres npm run test:db   # needs a local PostgreSQL; creates a throwaway DB `unfinished_test`
npm run typecheck && npm run build
```

### 4. Deploy to Vercel
1. Push this repo to GitHub.
2. Import it at <https://vercel.com/new> (framework: Next.js, no extra config).
3. Add the three environment variables above.
4. Add the Vercel domain to Supabase *Authentication → URL configuration*.

## Architecture

```
src/app/                 routes (App Router): /, /discover, /collaborate, /takeover, /adoption, /resurrected,
                         /projects/[id], /projects/[id]/edit, /projects/[id]/workspace, /submit, /dashboard,
                         /notifications, /u/[username], /login, /register, /about
src/components/          UI: design system (ui.tsx), Nav, ProjectCard, DiscoverView, ProjectDetail,
                         ProjectWizard, RequestModal, Dashboard, Workspace, Messages, Comments
src/lib/                 supabase client, api.ts (data layer), validation, constants, utils
middleware.ts            session refresh + signed-in route guard (UX only; RLS is the real gate)
supabase/migrations/     schema, RLS + workflow functions, storage
supabase/tests/          Postgres test suite with an auth/storage stub
```

Ownership transfer is a two-step, database-enforced process: `owner_decide_transfer` (owner agrees and states conditions, min 10 chars) then `confirm_transfer` (applicant explicitly confirms). Direct edits to `owner_id`, `original_creator_id`, resurrection state and like counters are rejected by a trigger.

## Design system
Palette: `#09090B` background, `#111114` secondary, `#17171C` cards, `#F4F1EC` text, `#96949C` muted, accents ember `#FF6542`, violet `#9678FF`, mint `#73D6A3`. Space Grotesk headings, Inter body. Hairline borders, square corners, generative thumbnails (unique per project when no cover exists), grain and drifting-aurora background, `prefers-reduced-motion` respected.

## Known gaps
- App not built or browser-tested (see status above).
- Pages fetch client-side, so there is no server-side rendering of project data (weaker SEO).
- Rate limiting is per-user in the database; there is no IP-level limiting (use Vercel/Supabase edge protections).
- No email notifications (in-app only), no moderation or report tools, no ownership verification (the platform records declarations, it does not verify them).
- `project_files.visibility` supports `public`, but the UI uploads team-only files; public images use the `project-media` bucket.
- Following shows counts and a follow button; there is no "following feed".

## License
MIT. See `package.json`. Add a `LICENSE` file before publishing.
