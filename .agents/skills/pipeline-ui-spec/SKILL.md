---
name: pipeline-ui-spec
description: Use when specifying or changing a NodeVideo pipeline, visible workflow, or frontend-to-API integration. Produce an evidence-backed pipeline map and a concrete UI design brief before implementing.
---

# Pipeline and UI specifications

Use the [reusable pipeline spec and Creator example](../../../docs/architecture/PIPELINE_SPEC.md). Keep the spec beside the relevant architecture document; link the design brief or put it in the same document under **DESIGN**.

1. **Read the real workflow first.** Identify the route, component tree, styles, client callers, handlers, worker entry points, tests and receipts at a pinned commit. Name the parent problem, input, output and success condition. Give each child stage an example input/output and an exact tool or endpoint, or write “none (local)” where appropriate. Separate code that exists from a completed run; record skipped and proposed tools and their driver.
2. **Write DESIGN for the surface, not a mood board.** Identify the route, component and placement. Attach or cite a dated screenshot/design/current surface and label what is observed, source-derived or proposed. Specify what dominates, what is secondary, what stays hidden, and which app-native colors, typography, spacing, icons and component variants to reuse. Define desktop and narrow mobile composition rather than merely asking for responsiveness.
3. **Connect action to outcome.** Document trigger → client action / endpoint → state or artifact → visible feedback. Cover idle, empty, loading, success, disabled, stale, and recoverable/nonrecoverable errors where they apply; explain retry behavior and the preservation of the last valid artifact. Define keyboard order, focus return and announcements for changing states. Name the approval and any data-egress boundary.
4. **Verify what the user can do.** Exercise the real entry point on desktop and mobile. Capture the important transitions, actual requests or explicit local-only execution, resulting artifact and accessible behavior. Link screenshots, test output, fixture and run ID; if not run, say so. A mocked route proves the mock contract, not live provider behavior. Don’t expose private media, inputs, or credentials in proof.

**Copyable brief:** “Before changing Creator, pin main and use the pipeline template. Keep Artifact stage dominant on desktop; on mobile disclose Timeline through its existing trigger. For compile → review → export, show how existing controls, approvals and the last valid artifact behave across success, disabled, stale and retry states. Document exact callers and verify the flow at desktop and 390 px mobile. Attach evidence or mark each missing check not run.”
