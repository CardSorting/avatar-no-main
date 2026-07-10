# Contributing

Thank you for helping improve Galx (Avatar Forge). This guide covers local workflow, conventions, and pull request expectations for the Next.js app.

For setup see [Development](development.md). For planned work see [Roadmap](roadmap.md).

## Ways To Contribute

| Area | Good tasks | Primary docs |
|------|------------|--------------|
| Gacha content | Add portraits, tune recipes, sync catalog | [Gacha content](gacha-content.md) |
| Marketplace UX | Empty states, accessibility, mobile polish | [Marketplace](marketplace.md) |
| Domain logic | Auction rules, ledger, settlement, batches | `src/lib/`, [Marketplace](marketplace.md), [Batches](batches.md) |
| HTTP API | Route handlers, error shapes, integration docs | `src/app/api/`, [docs hub](README.md) |
| Tests and checks | Verification scripts, type/build coverage | [Development](development.md), [CI](ci.md) |
| Documentation | Keep guides aligned with code | This file, [Roadmap](roadmap.md) |

Catalog-only changes live under `collection/gacha/` and do not require application code changes unless the data shape changes.

## Workflow

```sh
git checkout -b your-name/short-description
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:3000`. Create a local account at `/login`; no external identity provider is required.

Keep pull requests small and reviewable:

- One feature or fix per PR when possible
- Avoid unrelated refactors
- Update docs when routes, env vars, behavior, or workflows change

## Verify Before PR

```sh
npm run typecheck
npm run build
```

Run targeted scripts when touching the relevant area:

```sh
npx tsx scripts/verify-marketplace.mts
npx tsx scripts/verify-welfare.mts
OPENROUTER_MOCK=1 npx tsx scripts/verify-generation.mts
OPENROUTER_MOCK=1 npx tsx scripts/verify-orchestration.mts
OPENROUTER_MOCK=1 npx tsx scripts/verify-batch-recovery.mts
npx tsx scripts/verify-programmatic.mts
```

Manual browser checks are expected for UI changes. Use the checklist in [Development](development.md#manual-qa).

## Project Structure

```text
src/app/              # Pages and route handlers
src/components/       # React components
src/lib/              # Domain logic, stores, integrations
collection/gacha/     # Catalog content and portraits
scripts/              # Content, deploy, and verification helpers
docs/
```

## Code Conventions

- Prefer existing local helpers and store patterns before adding abstractions.
- Keep domain logic in `src/lib`; keep route handlers thin.
- Public API responses use camelCase keys.
- Do not commit secrets, `.env`, account data, database credentials, or API keys.
- For catalog changes, keep character ids stable and ensure portraits exist at `collection/gacha/media/<character_id>.png`.

## Pull Request Checklist

- [ ] `npm run typecheck` passes
- [ ] `npm run build` passes
- [ ] Relevant `scripts/verify-*.mts` scripts run or skipped with a reason
- [ ] Manual browser checks completed for UI changes
- [ ] Docs updated for route, API, env, or UX changes
- [ ] No secrets committed

## Related

- [Development guide](development.md)
- [CI](ci.md)
- [Production](production.md)
- [Gacha content](gacha-content.md)
- [Marketplace API](marketplace-api.md)
- [Architecture decisions](decisions/README.md)
