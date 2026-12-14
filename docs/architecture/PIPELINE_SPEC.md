# Evidence-backed pipeline spec

## Copyable template

```md
# <Parent pipeline name>
Problem / primary user / success:
Inputs (schema, example, ownership, egress):
Outputs (schema, example, acceptance):
Baseline commit / owner / non-goals:

| Child stage | Job | Input example → output example | Actual call and execution location | Implementation | Observed run | Evidence |
|---|---|---|---|---|---|---|
| <stable ID and name> | … | … → … | <method/command or none> | existing/planned | done/not done/not run/blocked | <code + test/receipt> |

| Frontend surface / trigger | Stage | Endpoint/method or local interface | Request → response | Approval and failure path |
|---|---|---|---|---|

| Planned change | Driver (issue/request/primary source) | Acceptance proof | Fallback |
|---|---|---|---|

Coverage: implemented paths; unit, mocked, browser, real-provider and held-out evidence separately.
Verification: exact commands, inputs, tool/model/version, artifact hashes, measured outcomes and skipped/failed cases.
```

Do not collapse **existing** (a code path) into **done** (a specific run with observable evidence). An optional tool not invoked is not a successful tool call. Record raw media and credentials only in the authorized environment; publish redacted receipt summaries and synthetic examples.

## NodeVideo pilot: generalized creator pipeline

**Problem:** Turn a source clip into reviewable creator variants without losing the meaning of the source or uploading its raw media by default. **Input:** authorized video plus an optional transcript and a brief such as “clean master and a golden quote.” **Output:** variant proposals sharing one MediaIndex; after approval, a fixed render plus receipt. Browser H.264 output is silent; the optional local worker can preserve source audio. Baseline: [main inspected at e0ee06a](https://github.com/HomenShum/NodeVideo/commit/e0ee06a0c1bca68177eddc0ae816a44d18743257). Scope is the general creator lane, not an exhaustive inventory of separate dance reconstruction, edit studio, or benchmark systems. [Architecture](GENERALIZED_CREATOR_PIPELINE.md) · [Handoff](../../HANDOFF.md).

| Child stage | Job | Example input → output (illustrative unless noted) | Actual code/tool call | State and evidence |
|---|---|---|---|---|
| C1 Source intake | Load authorized input and metadata | local MP4 → source metadata and optional transcript text | [creator.tsx](../../apps/edit/src/creator.tsx) local intake; bundled fixture via GET | Existing; browser test defined, not rerun here |
| C2 Shared media index | Generate evidence once across variants | MP4 + untimed text → MediaIndex with low-confidence inferred timing | `createLocalMediaIndex` in [creator.tsx](../../apps/edit/src/creator.tsx); alternate [local indexer](../../scripts/workers/local-media-indexer.mjs) via `npm run media:index` | Existing; local FFprobe/FFmpeg, optional Whisper, PySceneDetect/OpenCV; individual tools not run here |
| C3 Intent and planner | Route creative choices without authorizing media mutation | “retain strongest quote” + grounded context → planner proposal or deterministic path | [POST /api/creator-agent](../../api/creator-agent.ts) for optional online planning | Existing; route mocked in [browser spec](../../tests/e2e/creator-pipeline.spec.ts), no live external request run here |
| C4 Compile variants | Fan out source-grounded recipes and edit plans | shared MediaIndex + intent → clean-master and quote variants with lineage | `compileFounderVariants` in [compiler](../../src/lib/founder-variant-compiler.ts); [local worker](../../scripts/workers/creator-pipeline-local.mjs) writes variant-set JSON | Existing; test definitions and source inspected; not executed here |
| C5 Review | Let a creator inspect and approve before export | candidate variant → selected render plan after review | [creator UI](../../apps/edit/src/creator.tsx); local worker checks approval before audio-preserving render | Existing, browser source tests defined; not rerun |
| C6 Render and receipt | Execute fixed renderer and expose proof | approved plan → silent H.264 MP4 + browser receipt, or local audio-preserving export with asset/run receipts | `exportBrowserEditPlan` in [creator UI](../../apps/edit/src/creator.tsx); `npm run creator:local` invokes [worker](../../scripts/workers/creator-pipeline-local.mjs) | Existing; [browser spec](../../tests/e2e/creator-pipeline.spec.ts) asserts receipt schema and limitation; no render rerun here |

### Frontend and API boundary

| Surface / trigger | Stage | Endpoint/interface | Request → output / failure handling |
|---|---|---|---|
| [/creator.html](../../creator.html) open/upload | C1–C2 | local browser, bundled fixture GET only when selected | file and optional transcript → local indexed evidence; no upload required |
| Creator request, optional online executor | C3 | [POST /api/creator-agent](../../api/creator-agent.ts) | bounded request and planning context → planner result; external context requires explicit consent, and the test mocks the provider |
| Creator compile and review | C4–C5 | in-process compiler and UI | indexed evidence + intent → inspectable variants; compiling does not export |
| Creator download | C6 | local browser renderer, no upload or render API | selected plan → MP4/plan/receipt; browser audio omission disclosed |
| Audio-preserving workflow | C2/C4–C6 | CLI, no frontend endpoint | `npm run creator:local -- path/to/owned-source.mp4 --output <dir> --preset variants` → index/variants and, in approved export mode, output and receipts |

### Proposed only

| Change | Driver | Acceptance proof | Fallback |
|---|---|---|---|
| Evaluate Basalt as a candidate local executor for relevant C2 evidence | Requested Blackwell/Basalt trial; no NodeVideo integration claim | Establish actual runtime/model and media modalities; run the same rights-cleared fixture against the existing path, recording timestamps, quality, latency/memory, abstentions and failure receipts. Require a verified caller before listing a route. | Keep current worker and tool selection; no behavior change in this spec |
| Add the remaining NodeVideo pipeline inventories | Requested uniform documentation, after this pilot is reviewed | Fill separate scope-specific maps using actual caller/handler and receipts, not copied stage guesses | Keep this pilot scoped |

### Verification

- This documentation change inspects main implementation, frontend/handler, package scripts and browser test definitions. It does not add routes, run providers or certify production.
- Reproduce existing checks with `npm run test:creator` and `npm run proof:creator` ([script declarations](../../package.json)). The latter covers desktop and mobile Chromium. Use the [handoff](../../HANDOFF.md) for previously recorded checks and limitations; cite their run scope explicitly.
- For local audio/receipt checks, use authorized or synthetic media and the worker's approval path; verify the exported file opens and audio is present. Treat a mocked provider, silent browser export, and real local worker run as separate receipts.
