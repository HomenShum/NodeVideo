# MoveShot behavior map / NodeVideo clean-room implementation
Observed December 22, 2026. This is a product and behavior study of public screenshots and developer descriptions. It is not a decompilation, a claim about Meitu's private models, or an attempt to copy proprietary code, assets, or paid features' implementation.

## The highest-leverage finding: selection before analysis
Apple's published Solo Shot screenshot shows a full-video preview, multiple rectangular targets directly over people, a frame-thumbnail scrubber, a selection instruction and a bottom Track action. The selected target is highlighted. The screenshot's exact detector, identity model, tap-to-track algorithm, bidirectional processing, and multi-selection support are not disclosed. The visible flow matters more than duplicating styling:
- Import a camera/gallery clip into a full-height preview.
- Detect candidate people on a clear frame. Scrub if first frame is not useful.
- Tap one or two candidates directly on the image (our duet extension). Distinguish selected targets, allow deselection, and display a count. Provide accessible fallback cards and make ambiguous overlap correctable.
- Start full-video analysis with an explicit action and progress/cancel. Carry the selection forward; missing coverage is a warning, not permission to switch to a different person.
- Review and export. A separate source-versus-result playback comparison should retain the playhead.

## Visible product surfaces and independently implementable mechanisms
| Surface in official references | Observable result | NodeVideo implementation / caveat |
| --- | --- | --- |
| Home camera + Solo Shot | Separate large capture/import actions, a few small editing tile shortcuts, draft thumbnails | Dancer-first landing, camera and gallery, recent local projects; no agent/chat gate |
| Solo Shot | A selected person remains the framing subject through position changes | Pose/person detection plus seeded temporal association. Prefer two-body bound union. Confidence-aware tracking, re-select if crossing uncertain. When requested aspect cannot contain both people, present wide or contained framing |
| Smart camera movement | Preview with timeline and purple effect segments; lower strip of visual movement presets | Use deterministic bounded scale/translation/roll envelopes; rank pose/action peaks with audio accents and put editable effect segments on timeline. Do not change the actual dance |
| Shake/Viral Cam | Imported guide appears as picture-in-picture alongside live filming; resolution/frame-rate choices | Browser camera capabilities only when supported/consented, independent local guide panel with mirror/loop/rate; device and codec limits shown. Not a claim to predict viral engagement |
| Mosaic tracking | Selected faces receive stickers/blur following motion | Face-region detection, per-track temporal mask/crop; local compositing. Do not identify people or infer consent |
| Beautification | Bottom tool categories for skin/face/body controls, preview dominates | Prefer reversible natural light and color first. Any optional geometry effect requires explicit choice and video-mask protected background; no default face/body alterations |
| Video enhancer | Movable vertical before/after divider; visible original versus corrected noisy/dim footage | Local whole-frame exposure and mild denoise already have tests. Person-selective lift needs temporal masks, edge feathering and flicker measurement. Upscale/interpolation require extra separate tests; cannot recover unrecorded detail |
| Save | Top action accessible from editor | Local export preserving source audio and exact plan; actual iPhone file save/share proof required before public release |

The advertised product's exact tracking and enhancement architecture is unknown. Public developer descriptions confirm virtual camera motion, action/beat alignment, denoise/light/upscaling/interpolation, and mask-like protection from background distortion. They do not confirm all processing is local, whether source FPS is preserved, or how much work is proprietary model inference.

## Proposed clean-room camera recipe
1. Decode video in source time (PTS), generate pose/track observations with confidence. Store only local artifacts. When using a 30 fps output timeline, disclose native frame-rate limitations.
2. Seed selected identities at a clear frame. Associate tracks forward/backward using center/IoU plus velocity and appearance cues where justified and privacy-preserving; reject low-margin candidates rather than confidence laundering.
3. Compute per-frame padded bounds from both performers' confident landmarks. Solve the crop for each output aspect under constraints on limb clearance, edge margin, max zoom, velocity and acceleration. If tight portrait cannot contain both, hold wider or letterbox, explicitly flagging the constraint.
4. Rank dance accents from torso-relative joints' acceleration and local audio onset/beat estimates. Require separation and confidence; default gentle push 4–8% around 160–300 ms, optional small roll (<1.5 degrees) only if clearance holds. These are proposed NodeVideo defaults, not measured MoveShot parameters.
5. Use editable motion envelopes and bookend continuity. No fake pose changes, no arbitrary camera shake on every beat. Render actual output and compare to original at same playhead; preserve audio sync.
6. Apply color/lighting separately from geometry. For foreground-only exposure/background controls, use temporally stable masks with feathered edges. Compare temporal flicker and motion clarity against Original. Avoid default retouching and body reshaping.
7. Retention-oriented choices are editable hypotheses from visible motion and beat timing; evaluate matched-age watch time, saves and shares on actual posts. No commercial promise of virality.

## Black-box validation matrix
For real comparison, use the same rights-cleared or consented clips in each app, note app version/options, and compare exported files without extracting proprietary internals. No records here are a claim that those MoveShot tests were already run.
| Test | Measurement and failure |
| --- | --- |
| No motion + silence | Camera path should not invent movement; report drift |
| Identical pixels, click track shifted 500 ms | Determine whether accent timestamps follow audio independently of video motion |
| Motion shifted, same audio; silent dance; music over a still | Distinguish pose-driven and beat-driven effects |
| Two dancers cross, occlude, leave, or enter | Record identity switches, missed coverage, wrong-person follows |
| Wide separation and near-edge hands/shoes | Mark all clips, guard impossible portrait crop, use contain/wide fallback |
| 30/60fps, variable rate, front/back camera, short/long iPhone clips | Measure decoded/output timestamps, frame coverage, duration and audio transient alignment; no dropped important action |
| Low light, motion blur, busy background and masks | Compare before/after luminance, edge integrity, noise and temporal flicker; no warped wall/floor |
| First/last frame and repeated input | No crop jumps; reproducibility of receipts and output |
Use background feature correspondence and affine motion estimation to measure x/y/scale/roll if evaluating virtual camera effects; compare peaks with labeled pose and beat events, with median/p95 timing error and misses. Inspect actual decoded export, not just screen or plan.

## Sources
- Official App Store iPhone screenshots and release notes: https://apps.apple.com/us/app/moveshot-made-for-dancers/id6804954657
- Developer product descriptions (Chinese): https://pro.meitu.com/apps/moveshot.html and https://app.mi.com/details?id=com.meitu.dancer
- Official Android update notes: https://play.google.com/store/apps/details?id=com.meitu.dancer
- Open-source independent references: https://github.com/google-ai-edge/mediapipe, https://github.com/FoundationVision/ByteTrack, https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter/web_js, https://ffmpeg.org/ffmpeg-filters.html, https://librosa.org/doc/main/generated/librosa.beat.beat_track.html, https://docs.opencv.org/4.x/d9/d0c/group__calib3d.html
