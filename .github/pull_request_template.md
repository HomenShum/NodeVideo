## Objective

<!-- One sentence. Link the issue/brief this fulfills. -->

## Risk classification

<!-- See docs/engineering/AGENT_EXECUTION_POLICY.md -->
- [ ] A — cheap to reverse
- [ ] B — moderate (short plan included below)
- [ ] C — expensive / security / privacy / schema (human pre-approval obtained)

## What changed

## What intentionally did not change

## Schema impact

- [ ] None
- [ ] Additive only
- [ ] Migration required (rollback path described below)
- [ ] Breaking contract change (human approval linked)

Rollback:
Affected existing artifacts:

## Visual evidence (required for any UI change)

### Before
### After
### Mobile
### Failure / empty / abstention state

## Validation

- [ ] lint · typecheck · unit
- [ ] capability validation (`npm run capability:validate`)
- [ ] bloat guard (`npm run check:bloat`)
- [ ] Playwright E2E (all viewports)
- [ ] accessibility (axe) · no console errors · no horizontal overflow
- [ ] CI verified via `gh pr checks` (not local green alone)

## Claim boundary

<!-- What this PR proves, and what it explicitly does NOT prove.
     Laptop-only evidence must be labeled laptop-only. -->

## Side quests filed

<!-- Links to issues created for out-of-scope discoveries. -->

<!-- BEGIN portfolio-visual-evidence -->
## Visual evidence

- **Task / reviewer decision:** <!-- Link the task-board card and name what the reviewer should decide. -->
- **Before → after:** <!-- For UI, embed the two actual running-app captures here and explain what changed. Use [UI] in the title. Same role, fixture, route, state and viewport; give the exact before/after builds. Label a mockup Illustrative and an absent capture Unverified. -->
- **Proof:** <!-- Link a correlated assertion, trace, or reproducible receipt, with environment and result. For backend/docs-only, say “No product UI impact” and supply the relevant check instead. -->
- **Remaining gap:** <!-- Write any unverified state and the next owner/action. Keep private evidence out of public PRs. -->

[Visual handoff standard](https://github.com/HomenShum/BetterPRHandoff/blob/c05e7919ec261bd92071a56840577eb282720c9e/references/visual-handoff.md)
<!-- END portfolio-visual-evidence -->
