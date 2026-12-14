# Evidence-backed pipeline spec

Agents: load the repo-local [pipeline-ui-spec skill](../../.agents/skills/pipeline-ui-spec/SKILL.md) for the workflow and proof checklist.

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

## Frontend behavior and visual direction
Named route/surface, component and placement:
Reference screenshot/design/source and status (observed/source-derived/proposed):
Hierarchy, existing design tokens/icons/primitives, exact spacing or ratio where known:
Desktop and mobile layout, mode switches and primary action placement:
State table: state | trigger | client action/API | next state | visible feedback | focus target.
Cover idle, empty, loading, success, retryable/non-retryable error, disabled, stale as applicable.
Keyboard order, shortcuts/names, focus return and accessible announcements:
Desktop/mobile proof: viewport, interactions, screenshots, accessible behavior, run ID or not run.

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
| Probe Basalt standalone before considering any NodeVideo integration | Requested Blackwell/Basalt trial on RTX 4070 | First confirm real timed-frame input and schema-valid structured-plan output, separately measuring visual evidence readiness (C2-like) and optional planning readiness (C3-like). Only then pair Basalt planning against the existing planner on the same public six-second song-conditioned fixture. Record cue accuracy, schema compliance, abstention, latency/VRAM and failures. | Keep existing workers and planner; no app route or integration is proposed by this test |
| Add the remaining NodeVideo pipeline inventories | Requested uniform documentation, after this pilot is reviewed | Fill separate scope-specific maps using actual caller/handler and receipts, not copied stage guesses | Keep this pilot scoped |

The follow-on uses the [documented choreography replay](../../README.md#deployment-replay) and its [six-second public fixture manifest](https://nodevideo-pi.vercel.app/media/song-conditioned-auto-edit-v1/manifest.json) for identification. **Do not generate from the target:** give both planners matching permitted source-only inputs, excluding held-out targets, reference-plan answers, rendered target outputs and any manifest fields that reveal them. Freeze candidate plans before evaluator-only comparison; do not infer generalization from one fixture.

### Verification

- This documentation change inspects main implementation, frontend/handler, package scripts and browser test definitions. It does not add routes, run providers or certify production.
- Reproduce existing checks with `npm run test:creator` and `npm run proof:creator` ([script declarations](../../package.json)). The latter covers desktop and mobile Chromium. Use the [handoff](../../HANDOFF.md) for previously recorded checks and limitations; cite their run scope explicitly.
- For local audio/receipt checks, use authorized or synthetic media and the worker's approval path; verify the exported file opens and audio is present. Treat a mocked provider, silent browser export, and real local worker run as separate receipts.

### Frontend behavior and visual direction

**Source-derived, not live-observed in this PR.** Reference: [Creator route entry](../../creator.html), [controller](../../apps/edit/src/creator.tsx), and [interaction/topology spec](../../tests/e2e/creator-pipeline.spec.ts). The desktop Artifact stage is the primary visual surface: existing regression target exceeds 55% viewport width, with the video canvas and artifact timeline. Reuse the existing Project Files area, NodeAgent composer, proposal card, timeline and controls. Do not introduce a second hero or new generic estimate/provider cards. On mobile, default to the focused mode rather than stacking all panels; the Timeline trigger reveals the timeline on demand. Executor routing stays hidden unless opened. No exact color, type or spacing constants were verified; inherit existing theme tokens and component variants instead of inventing a secondary palette.

| State | Trigger → client action → visible result | Evidence / target |
|---|---|---|
| Empty / idle | Open Creator with no attachment → Project Files says “No source attached”; restore a browser-local draft or choose the bundled fixture | Existing test definition |
| Loading → success | Attach fixture, then send the creator brief → C1–C4 run → current action and tool activity appear; Artifact stage shows variants and exact approval | Existing test definition; no new timing assertions |
| Approval / disabled | Select a generated variant → Export local MP4 stays disabled until applicable approval; exact approval enables it. Existing Auto mode covers a separate safe single-variant path | Existing test definitions; not every variant is auto-applied |
| Export | Request approved download → existing renderer uses the accepted plan; receipt discloses silent browser export | Existing source and receipt test |
| Error / retry / stale | Target: show retryable errors beside the same action, preserve the attached file and previous approved plan, and label stale proposals rather than silently exporting them | Proposed acceptance; not asserted here |
| Keyboard/focus | Target: tab to source/restore, composer, variant, exact approval, then Export; Timeline and Run Inspector restore focus to their triggers when dismissed; announce completion without stealing focus | Accessible query names and axe assertions exist; focus sequence and announcements require a dedicated test |

Proof to attach on future UI changes: desktop capture plus 390px mobile capture of source → compose → approve → download, mobile Timeline toggle, keyboard focus walk, and failure/retry/stale states with screenshots and run ID. Run `npm run proof:creator`; confirm no page errors/overflow/a11y violations. No fresh desktop or mobile interactions were run for this documentation PR.
