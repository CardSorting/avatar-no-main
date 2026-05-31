# Changelog

## [Unreleased] — 2026-05-31

### Added
- `components/saas/ExplorationFeedGrid.tsx` — Reusable grid array component for community feed posts. Renders `CommunityPost[]` as a responsive 1/2/3-column CSS grid. Handles empty state with reset callback. Pure UI layer, no business logic.

- `components/saas/ExplorationFeedCard.tsx` — Individual feed card extracted from the monolithic `CommunityFeedPage.tsx`. Includes creator header with avatar error fallback, image area with hover overlay actions (remix, copy prompt), stats bar (likes, comments, remix count), expandable comments section with form, save/bookmark toggle, watch creator toggle, tags rendering, and prompt display. All mutations delegated via props. Error-resilient image loading with `<img onError>` fallback.

### Architecture
- Follows existing `GalleryGrid`/`AvatarCard` decomposition pattern.
- No Domain or Core changes required — purely UI layer (`components/saas/`).
- Reuses `CommunityPost` interface from `CommunityFeedPage.tsx`.

### Fixed
- `components/saas/LandingPage.tsx` — Replaced all header and footer navigation from hash anchors and dead `<span>` text to real Next.js `<Link>` components pointing to actual app routes:
  - Header nav: Explore → `/dashboard/library`, Guilds → `/dashboard/sequencer`, FAQ → `/onboarding`
  - Logo: `<a>` → `<Link href="/">`
  - Footer Community column: links to `/dashboard/library`, `/dashboard/sequencer`, `/dashboard/forge`
  - Footer Studio Engine column: links to `/dashboard/forge`, `/dashboard/library`, `/dashboard/billing`
  - Footer legal links → `/onboarding`

### Fixed
- `LandingPage.tsx` navigation now points to unique public routes:
  - Added: `app/gallery/page.tsx` — public gallery page
  - Added: `app/explore/page.tsx` — public explore page
  - Header nav: Gallery → `/gallery`, Explore → `/explore`, FAQ → `/onboarding`
  - Footer Community: links to `/gallery`, `/explore`
  - Studio Engine remains on `/dashboard/forge` (authenticated tool routes)
  - Legal links → `/onboarding`

### Fixed (v2)
- Rebuilt `app/gallery/page.tsx` as a **standalone page** with its own:
  - Unique header with nav (Gallery, Explore, Get Started)
  - 6-item artwork grid with category filters, search, like/save toggles
  - Footer with unique links
- Rebuilt `app/explore/page.tsx` as a **standalone page** with its own:
  - Creator leaderboard (5 top creators with avatars/specialties/followers)
  - Trending tags filter bar
  - Community stats counter
  - Call-to-action banner
  - Footer with unique links
- Both pages have independent state, layout, and content — not wrappers around AvatarApp
- LandingPage.tsx nav now points to `/gallery` and `/explore` (these unique public routes)
