# NodeVideo | Agent Requirement Document (ARD)

**Status:** Code-backed requirements and architecture review, 2026-12-09. Baseline source: [`e0ee06a0`](https://github.com/HomenShum/NodeVideo/tree/e0ee06a0c1bca68177eddc0ae816a44d18743257). Existing evidence is not a fresh test, release approval, or production health assertion. Proposed controls are explicitly marked.

## 1. Problem, value and current user workflow
Creators manually review takes and transcripts, map timing, select cuts, reframe, review captions/audio, and reopen the rendered file. The product aims to shorten that path without sacrificing timing, rights or editorial control. Manual baseline metrics to establish: time to acceptable clip, reviewer corrections, cut/quote mismatch, and pass rate of decoded exports. Initial instrumented work covers dance; the creator pipeline adds cleanup, founder launch and quote variants.

## 2. Scope, architecture and run boundaries
User supplies rights-cleared source or chooses a bundled fixture, selects a creative goal and optional transcript/reference. Shared MediaIndex avoids repeating analysis for every variant. Typed intent and plans select among local capabilities; deterministic workers own timestamp and rendering math. The generalized EditPlan v2 describes changes and lineage; documented fixed renderers also consume the proven v1 contract. The default proof does not show a model run, unlimited clip sizes or approved specialist generation.

```mermaid
flowchart LR
 U[Creator and authorized media] --> I[Reusable MediaIndex]
 I --> R[Intent and recipe compiler]
 R --> W[Local evidence and executor selection]
 W --> P[Typed EditPlan proposal]
 P --> U
 P -->|Accepted bounded plan| V[Fixed renderer]
 V --> E[Reopened export and receipt]
```

### What can run and who decides
A constrained local single-variant proposal has documented Auto coverage in the creator browser tests; do not confuse it with blanket approval. Ambiguous/risky edits need review. Provider execution, media egress, asset rights, cost and licenses are separate gates. On missing evidence, hash failure, unsupported output or failed render, preserve the accepted plan and identify the failed step rather than certifying an artifact. Local browser proof is silent H.264; the optional local route can preserve authorized source audio; neither warrants an assumption about music reuse rights. Deterministic no-agent option: use local manual cuts or accepted worker-generated fixture when all edits are fully specified.

```mermaid
flowchart TD
 A[Proposed operation] --> B{Verified local low-risk case?}
 B -->|Yes, permitted mode| C[Apply bounded edit]
 B -->|No| D[Human review plus rights and egress check]
 D -->|Approved within scope| C
 D -->|Denied or unknown| E[Do not run; preserve plan]
 C --> F[Render accepted plan]
 F --> G{Decode and validate export}
 G -->|Pass| H[Receipt]
 G -->|Fail| E
```

## 3. Evaluation and go-live gate
- Code anchors: [generalized architecture](architecture/GENERALIZED_CREATOR_PIPELINE.md), [creator E2E fixtures](../tests/e2e/creator-pipeline.spec.ts), [handoff](../HANDOFF.md), [test and proof commands](../package.json). The handoff describes 60-frame caption/cancel/retry/silent download and separate landing verification; it explicitly does not certify the longer calibration export or all production editor/provider paths.
- Proposed promotion: same clips and rights conditions in manual/local/bounded agent paths; require source-matched quote/cut and no disallowed egress or spend; run negative control with wrong source hash, unapproved audio, provider failure and timeout. Reopen and decode final outputs independently, check frame range, caption visibility, audio policy and mobile/desktop path. Record model identity, elapsed, cost, source IDs, plan fingerprint and decoder result. Keyless fixture before any private-media shadow; allow provider trials only with explicit authority.
- Proposed operations: creator approves visual/content rights, runtime steward owns plan and worker compatibility, QA reviewer owns rendered-output check. If missing provenance, cost/rights violation or broken export, disable affected provider/render path, retain accepted plan and last verified deployment; do not discard source or silently substitute. Named production owners, budgets and SLA not verified.

Method: [Anthropic FDE workflow](https://claude.com/resources/articles/how-anthropics-engineers-turn-ideas-into-ai-agents). Revisit this ARD when input or write authority, artifact format, evaluation gates, or rollout policy change.
