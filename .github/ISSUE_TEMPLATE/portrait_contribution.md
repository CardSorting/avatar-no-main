---
name: Portrait contribution
about: Add or update a character reference portrait (M2 roadmap)
title: "[portrait] "
labels: gacha, good first issue
---

## Character

<!-- e.g. relay_wisp -->

- **Character id:**
- **Display name:**
- **Category:** netrunners / ronin / voidseekers

## Checklist

- [ ] PNG added at `backend/priv/gacha/media/<character_id>.png`
- [ ] Manifest exists at `backend/priv/gacha/characters/<category>/<character_id>.json`
- [ ] `/gacha/characters/<character_id>/portrait` returns 200 after restart
- [ ] Test pull in `/forge` succeeds (or document blocker)
- [ ] [Roadmap portrait table](docs/roadmap.md#portrait-backlog) updated to **Done**

## Reference

See [Gacha content — Portrait guide](docs/gacha-content.md#portrait-contribution-guide).

## Preview

<!-- Optional: attach PNG thumbnail -->
