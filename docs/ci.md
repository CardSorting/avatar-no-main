# Continuous Integration

GitHub Actions validates the Next.js app on every push and pull request.

## Workflow

File: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)

| Step | Command | Purpose |
|------|---------|---------|
| Setup | Node 22 | Match local development |
| Dependencies | `npm ci` | Lockfile-resolved install |
| Typecheck | `npm run typecheck` | TypeScript validation |
| Build | `npm run build` | Production Next.js build |

## Local Parity

Run the same checks before opening a PR:

```sh
npm ci
npm run typecheck
npm run build
```

Optional targeted verification scripts live in `scripts/verify-*.mts` and can be run with `npx tsx`.

## Secrets

CI needs no repository secrets for the default workflow. Tests and builds should not require live OpenRouter, Stripe, Firebase Admin, or Firestore credentials.

## Related

- [Development](development.md)
- [Contributing](contributing.md)
- [Roadmap](roadmap.md)
