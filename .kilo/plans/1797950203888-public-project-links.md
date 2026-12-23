# Public project links (tokenless) — implementation plan

## Goal

When a project is public, its Sharing panel shows a tokenless URL such as `/p/<public-slug>`. Anyone can open it on any device and get a read-only project view: project details, jobs/revisions, deliverables/downloads, and non-internal comments. Anonymous visitors see no prices, invoices, editing, uploads, or internal comments. Signed-in visitors get their existing Supabase role/invitation access from the same URL; public visibility alone never grants edits. Private projects keep `/s?token=...` links, but access still requires an invitation/sign-in — the token is not a bearer grant. Old public `/s?token=...` links stop working.

## Resolved decisions

- Public links must work cross-device. Supabase is the data source. The manager app is also being refactored to Supabase; localStorage only keeps session and accessed-public-project IDs.
- Use a separate public slug, not the share token. Generate a new slug on every new publication/re-public and on an explicit “new public link”; keep the old slug disabled. Private projects keep their slug value but it is inactive; re-publication issues a new slug.
- Anonymous public scope is full read-only project access. Signed-in users get manage/contribute/view only from their actual workspace/project role or invitation.
- Assets live in Supabase Storage paths; public reads must cover files, not just metadata.
- Public pages load on open and refetch on focus/revalidate; full realtime is not required.
- Discard local project/job/asset data during the Supabase refactor. Keep only session and the list of accessed public project IDs/slugs.
- A signed-in manager without ownership/project role/invitation sees the public read-only view; they do not get edits from public visibility.
- Old public token links are dead. Private token links remain and continue to require invitation/sign-in.

## Current state and constraints

- `/s?token=` is handled by `components/sharing/share-redirect.tsx`, which resolves the token from browser-local data. `next.config.mjs` uses `output: 'export'`, so there is no server route handler to resolve public data. The current store (`lib/store.tsx`, `lib/projects.ts`, `lib/persist.ts`) persists projects/jobs/assets locally. This plan replaces that data path for the feature.
- `lib/access.ts` grants anonymous `view` only when `visibility === 'public' && !revoked`. `/project` does not re-check a token; direct `/project` URLs can currently bypass the share link when local data is present. After the refactor, anonymous public access must be slug-based; `/project` should require sign-in/invitation or another authorized context.
- Supabase schema (`supabase/migrations/0006_live_data.sql`) has `projects.visibility`, `share_token`, `revoked`, RLS through `project_access`/`can_view`/`asset_access`/`file_access`, and the `x-share-tokens` header convention. `resolve_share` requires a token of at least 32 chars and returns `public` for public projects. The app does not call it for `/s`.
- `components/workspace/sharing-panel.tsx` always displays `/s?token=<token>`; it has no public-slug concept.
- Assets in the local app are blob:/IndexedDB; Supabase Storage paths are the target for public delivery.

## Recommended architecture

1. **Public slug identity**: add a unique, URL-safe `public_slug` to `projects`. A slug exists as an identifier but is active only while the project is public and not revoked. It is high-entropy (e.g. 20+ chars from a URL-safe alphabet) and rotated on every publication/re-public. It is not a share token; do not reuse `share_token` for public links.
2. **Authorization**: make Supabase RLS/functions accept an `x-public-slug` request header for anonymous (and signed-in) reads of a public project. Add a header helper analogous to `share_tokens()`. Modify `project_access`/`can_view`/`asset_access`/`file_access` so:
   - owner → manage, invitation → contribute (existing behavior);
   - revoked → denied/revoked;
   - public project with matching active public slug → view;
   - public project without a matching slug, or any private/revoked project → none/revoked;
   - share tokens must **not** authorize public projects. This is essential: otherwise old public token headers would still work through Supabase/RLS even if `/s` denies them.
   - Private projects remain invitation/sign-in gated; the token still only resolves/navigation, not a bearer grant.
3. **Slug lifecycle**: add a manager-only RPC/transaction to set visibility and slug:
   - private → public: generate a new slug;
   - public → public “new link”: generate a new slug;
   - public → private: keep the slug value but mark/inactivate by visibility (or leave it; route denies because project is private);
   - private → public again: generate a new slug.
   Handle unique collisions by regenerating. Backfill every currently public, non-revoked project with a new slug before launch.
4. **Public resolution**: add an `anon`/`authenticated` RPC `resolve_public_slug(slug)` that returns workspace/project IDs only when the project is public, active, and the slug matches; otherwise no row. Use it to render not-found/private/revoked states without leaking existence. The public data client sends `x-public-slug` on Supabase requests (and the storage client, or uses signed URLs if storage headers cannot be forwarded).
5. **Data access**: use Supabase as the source of truth for the public route and the manager app. Add a repository/data-access layer that maps Supabase rows to the app types and enforces read-only for anonymous/public-only viewers. RLS remains the security boundary; do not rely only on UI hiding. Public reads cover workspace, project, jobs, revisions, assets, and non-internal comments/activity where exposed. Writes are allowed only through the existing authorization/RPC rules for owners/managers/contributors; public visibility never grants writes.
6. **Routes/UI**: add `/p/[slug]` (project), `/p/[slug]/jobs/[jobId]` (job), and `/p/[slug]/deliverables` (deliverables). Reuse existing views where possible through a public-scoped store/provider, but:
   - anonymous/public-only: read-only, hide invoice/pricing/edit/upload/delete/duplicate/status controls and manager menus;
   - signed-in authorized: show the normal controls for their access level;
   - non-owner signed-in manager without grants: read-only public view;
   - all links inside the public UI must use `/p/...` routes, not `/project`, `/job`, or `/deliverables` with local context;
   - asset downloads/previews must work through Supabase Storage or signed URLs;
   - add a read-only/public banner and avoid the manager RoleSwitcher/manager navigation.
7. **`/s` behavior**: resolve the token via Supabase, not localStorage. If the project is public → deny/invalid (old public token links dead, even for signed-in users; they should use the new public URL or normal app). If private and not revoked → redirect to `/project?ws=&id=&shared=1` with Supabase-backed access: anonymous gets sign-in, invited signed-in gets contribute, manager gets manage. Revoked/unknown → deny. Ensure `/project` and `/job` direct anonymous access cannot bypass public slug rules; anonymous public access is only via `/p/[slug]`.
8. **Sharing panel**:
   - Public + active: show `/p/<slug>`, Copy, “New public link” (rotates slug), “Make private”. Hide token/regenerate/revoke-token controls.
   - Private: show `/s?token=<token>`, Copy, Regenerate/Revoke/Restore, “Make public” (creates a new slug).
   - Public but disabled/revoked: show that no active public link exists; offer make-private/make-public as appropriate. Keep the model consistent: private/revoked should not present a public URL.
   - Saving visibility must persist the slug decision atomically. Confirm text should say old public links stop working when rotating/making private.
   - Use `webUrl()`/`NEXT_PUBLIC_WEB_URL`; handle missing config and copy errors.
9. **Sidebar/session**: anonymous public visitors see the current project/workspace and previously accessed public projects from localStorage (IDs/slugs), fetched from Supabase; do not enumerate all public projects. Signed-in users see their own workspaces plus “Shared with you” for accessed public projects they do not own; validate stale entries and remove/redirect them. Data still comes from Supabase. Keep localStorage limited to session and accessed-public IDs; clear/ignore legacy project/job/asset keys.

## Tasks

1. **Preconditions/spike**: confirm Supabase project, migrations, auth, Storage bucket/paths, and that project/job/asset data is current in Supabase. Confirm legacy local data is disposable. Document any tokens not 32 chars (legacy local tokens) and migrate/regenerate private tokens if needed; `resolve_share` currently enforces 32+ chars.
2. **Migration**: add `public_slug` (unique, URL-safe, nullable) and any timestamps/helpers; add slug header helper; update `project_access`/`can_view`/`asset_access`/`file_access` (and any comment/activity policies that depend on them) to honor the active public slug and ignore share tokens for public authorization; add `resolve_public_slug`; add manager-only visibility/slug RPC; backfill public projects; add public Storage read policy or signed-URL mechanism. Ensure anon cannot write and cannot use a slug for a private/revoked project or another project.
3. **Data/store refactor**: introduce Supabase repository/client and row mappers; replace local project/job/asset persistence in `StoreProvider` (or add a Supabase-backed provider preserving the existing `StoreValue` surface) while keeping mock/demo mode separate. Implement the read/write paths used by the app (workspaces, projects, jobs, revisions, assets/upload/delete, comments/activity if used, invites, settings, billing) and preserve or explicitly redefine undo/optimistic behavior. Keep localStorage only for session and accessed-public IDs.
4. **Public route/data**: implement `/p/[slug]`, job, and deliverables routes with a public provider. Resolve slug via Supabase; load data with the slug header; determine anonymous vs signed-in role/access; enforce read-only for public-only; support authorized edits for owners/managers/contributors; fetch on load and refetch on focus/revalidate. Add not-found/private/revoked/loading/error states. Reuse components but hide manager-only UI and rewrite internal links to `/p/...`.
5. **`/s` and legacy links**: change `/s` to Supabase resolution; deny public tokens; keep private token resolution/redirect with invite/sign-in gating. Ensure direct `/project`/`/job` anonymous access does not bypass public rules. Add tests for old public token denial and private token behavior.
6. **Sharing UI/sidebar**: implement public/private link display and slug rotation in `SharingPanel`; update sidebar/shared-projects logic to use Supabase data and localStorage only for accessed IDs. Add copy/loading/error states and visibility-confirmation text.
7. **Cutover**: apply migration/backfill, deploy, enable public route behind a flag if useful, monitor. Old public token links are intentionally dead; communicate new public links. Rollback plan: revert app route/flag and RLS/function changes if needed; private token behavior remains; reissue public links if schema rollback makes slugs unusable.
8. **Validation**:
   - Anonymous `/p/<slug>`: loads project, jobs, revisions, deliverables, comments (non-internal); downloads/previews work; no prices/invoices/edit/upload/internal comments; refresh/focus refetch; wrong/private/revoked slug denied; old public `/s?token=` denied; slug cannot access another project; direct `/project` anonymous public denied.
   - Signed-in: owner/manager/contributor gets correct access and can edit from `/p/<slug>`; changes persist to Supabase and appear for anonymous viewers after refetch; non-owner manager without grants sees read-only; “Shared with you”/sidebar behavior; private token link anonymous sign-in and invited contribute; manager app CRUD/duplicates/moves/uploads/invites/visibility works from Supabase; local project/job/asset data ignored.
   - Security: RLS/anonymous vs authenticated tests with and without slug header, wrong slug, private/revoked, cross-project, write attempts via public client, Storage download policy, token no longer authorizing public.
   - Build/typecheck/lint; add focused integration tests for public/private resolution and slug rotation if the repo has a test harness.

## Risks and notes

- The current checkout’s localStorage store and `/s` implementation are not Supabase-backed; this plan therefore includes a data-layer refactor, not just a route/UI change. Sequence carefully and keep mock/demo mode working.
- The `x-public-slug` header approach must be implemented consistently for table reads and Storage; if Storage cannot forward the header, use short-lived signed URLs generated for public assets. Do not make all Storage objects public.
- `resolve_share` remains for private tokens and its 32-char length requirement must match stored tokens; do not use it as the public slug resolver.
- Activity/notification links may still point at `/project?ws=&id=`; update them if public users click through, or ensure those routes require authorized context.
- Decide whether public links should be `noindex`/no-referrer if they are unlisted rather than discoverable. The current request implies link-public, not necessarily search-public.
- Public slug rotation intentionally invalidates old public links; old public token links are dead by decision. Private token links and invitations remain.
