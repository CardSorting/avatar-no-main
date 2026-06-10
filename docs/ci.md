# Continuous integration

GitHub Actions runs on every push and pull request to validate the Elixir backend.

## Workflow

File: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml)

| Step | Command | Purpose |
|------|---------|---------|
| Setup | OTP 27 + Elixir 1.18 | Match [development prerequisites](development.md#prerequisites) |
| Dependencies | `mix deps.get` | Lockfile-resolved Hex deps |
| Compile | `mix compile --warnings-as-errors` | Fail on compiler warnings |
| Test | `mix test` | Full ExUnit suite (189 tests) |

Working directory for Mix commands: `backend/`.

## Local parity

Run the same checks before opening a PR:

```sh
cd backend && mix deps.get
cd backend && mix compile --warnings-as-errors
cd backend && mix test
```

See [Contributing — Pull request checklist](contributing.md#pull-request-checklist).

## What CI does not run

| Item | Reason |
|------|--------|
| OpenRouter image generation | Requires secret API key; covered by mock collection script locally |
| Firebase signature verification | Disabled in `config/test.exs` |
| Firestore integration | Tests use in-memory and file stores |
| `npm run test:collection` | Optional integration script; needs live server + key |
| LiveView browser tests | Requires `lazy_html` test dep; smoke tests in `test/marketplace_live_test.exs` |

## Secrets

CI needs **no repository secrets** for the default workflow. Tests use:

- `verify_firebase_signature: false`
- In-memory marketplace and batch stores
- Temp-file gacha registry and ledger paths

Production deploy pipelines are out of scope for this workflow.

## Adding checks

When extending CI:

1. Prefer steps that run in `backend/` without external services.
2. Document new requirements here and in [Contributing](contributing.md).
3. Update [Roadmap — Platform](roadmap.md#platform--production--planned) when shipping.

Possible future jobs:

- `mix format --check-formatted` (after team agrees on enforced formatting)
- Dialyzer / Credo (not configured today)
- Cache `deps/` and `_build/` for faster runs

## Related

- [Development](development.md)
- [Contributing](contributing.md)
- [Roadmap](roadmap.md)
