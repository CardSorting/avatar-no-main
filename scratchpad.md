# INTEGRITY AUDIT: Navigation Overhaul

## TRIAD PROBES

### 1. THE ARCHITECT (Boundary Probe)
- **Vulnerability**: Current nav mixes public routes (`/gallery`, `/explore`, `/onboarding`) with dashboard routes (`/dashboard/forge`, `/dashboard/library`). Footer legal links all point to `/onboarding` which is wrong. The header uses cryptic icons (Compass, Users, HelpCircle) instead of standard labels.
- **Proof**: LandingPage header: Gallery (Compass icon), Explore (Users icon —wrong!), FAQ (HelpCircle icon). Footer: 3 legal links all → `/onboarding`. Pages (`components/saas/LandingPage.tsx` lines ~147-154, ~560+)

### 2. THE CRITIC (Assumption Probe)
- **Weak Point**: Assuming users understand "Explore" vs "Gallery" distinction. Industry standard (DeviantArt, ArtStation, Behance) uses: Browse/Gallery, Discover/Explore, Create/Submit, About/FAQ
- **Hardening**: Replace nav labels with familiar patterns: Gallery, Discover, Create, About. Move FAQ to footer. Move Log In to right side as secondary button.

### 3. THE SRE (Atomic Probe)
- **Failure Path**: If a user clicks "Terms of Service" and hits onboarding instead of a legal page, trust is broken.
- **Resilience**: Create real legal pages at `/legal/privacy`, `/legal/terms` OR if not possible, remove the misleading links entirely. Minimum: ensure they go somewhere meaningful.

## ACTION PLAN
1. Redesign LandingPage header: clear labels, no cryptic icons
2. Fix footer: legal links → `/onboarding` is WRONG, change to `#` or remove
3. Redesign gallery/explore page headers with breadcrumbs and standard patterns
4. Add "Get Started" CTA as primary nav item
5. Remove "FAQ" from header (belongs in footer)