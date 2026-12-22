# Smart Reframe capability

Smart Reframe is a first-class NodeVideo creator workflow for converting one authorized source
into vertical, square, and landscape cuts while keeping one or two chosen dancers in frame.

## Product path

1. In Creator, choose an authorized video from Photos or Files. MOV works if the browser decodes that codec; use H.264 MP4 if it cannot.
2. Choose **Smart Reframe · Dance Tracking** to open the dedicated Dance Tracking panel.
3. Scrub to a frame where the dancers are apart and visible. Use **Find dancers in this frame** for a local MediaPipe scan of only that frame.
4. Tap one or two numbered boxes on the video, then select **Track dancers**. The full pass starts only then and checks a unique match at the seed frame. If unclear, pick a better frame.
5. Choose a framing policy and crop-motion preset.
6. Generate 9:16, 1:1, and 16:9 paths. A duet uses the combined body bounds and flags when either detection is missing. Switch aspect ratios to review whether both fit.
7. Review critic coverage and the crop-path lane.
8. Drag a crop frame when manual correction is required.
9. Review the crop bounds on the source preview and explicitly select **Approve crop for local export**. The cloud Assistant is not required for this workflow.
10. Export an H.264 MP4 and download the local receipt binding your approval, plan, and output. A crop with detected clipping cannot be approved. This continuous crop-only mode retains original source audio when present; other Creator/Stitch exports retain their existing audio behavior. The file is not uploaded or posted.

## Typed artifacts

- `SubjectTrack` records sampled observations, critical regions, continuity, and warnings.
- `FramingIntent` declares the subject, aspect ratio, policy, margins, and motion behavior.
- `ReframePlan` contains bounded crop keyframes, confidence ranges, tracking-loss holds, and
  manual overrides.
- `ReframeCritic` reports subject and critical-region coverage, motion findings, clipped moments,
  low-confidence ranges, and a pass/review/fail verdict.

## Invariants

- Raw media and derived frames stay in the browser.
- Dancers are selected explicitly; pose continuity is provisional through overlaps, exits, or nearby people. Review crossings.
- Low-confidence observations hold the previous trustworthy crop.
- Manual keyframes take precedence over generated keyframes.
- All requested aspect ratios reuse one subject-analysis pass.
- Remotion preview and browser FFmpeg export consume the same EditPlan crop keyframes.
- A crop proposal is reviewable before it becomes canonical.

## Current scope

The detector requests each position on the 30 fps editor timeline, not each native source frame in 60 fps or variable-frame-rate footage. Missed pose detections are not guarantees of coverage. Watch the whole clip for clipped hands and shoes or identity drift. This is pose-based framing, not biometric identification, face lock, or arbitrary object tracking.

The mobile Chromium duet test builds a two-second MOV from two mirrored crops of the repository’s authorized demo, exercises the native browser file chooser and both selections, and checks the clipping warning, aspect switch, export gate, decoded AAC at the same duration as the picture, matching output receipt digest, and absence of upload requests. It does not establish real iPhone Safari compatibility or performance on long recordings.
