# Dancer Polish — production recipe and evidence gates

Purpose: make studio dance footage look intentionally filmed without changing the choreography, identity, original timing, or the physical shape of the dancers.

Status: independent feature roadmap; this document is not proof of implementation. The existing Creator tracking implementation uses MediaPipe Pose. Test the individual feature in the current build before calling any additional capability available.

## Workflow

1. Import a local, authorized clip via the phone's video/photo picker. Decode locally; report unsupported formats instead of silently failing or uploading to an external service.
2. Choose one or two visible dancers from real frames. Identify the selected tracks and review any crossing, occlusion or exit. Do not use face recognition or infer identity. Detect poses at every output timeline frame; disclose when the source has a different or variable frame rate. Keep the two selected body bounds as a union. Prefer a wider output or contained framing to cropping limbs. Mark missing observations; never present extrapolation as a detection.
3. Make a smooth camera path around the dancers. Use constant wide framing as the baseline and full-body-safe margins as hard constraints. Add tasteful beat accents only when they preserve all hands and shoes. Show a source-matched before/after with the same playhead.
4. Apply optional lighting and background cleanup, after framing. Use temporally consistent person masks; gently lift the selected foreground's exposure and reduce background distraction. Feather mask boundaries and do not warp the studio, reshape bodies, or fabricate clothing/face detail. Compare an unmodified frame. Keep all effects adjustable and reversible.
5. Optionally denoise and stabilize. Compare movement detail, avoid sharpening halos and optical-flow artifacts on arms/feet. Frame interpolation is optional, never a substitute for recording the actual performed move.
6. Extract beat/onset candidates from the user's audio. Offer editable markers and optional restrained zoom/pan cues. Keep original audio/timing; use only audio the user is entitled to publish. A silent export must be explicitly labeled and is not a finished dance reel.
7. Offer three alternative opening moments/cover frames from actual footage. Score observable qualities (clear subject, motion onset, full-body clearance, beat alignment); do not claim to predict reach. After publication compare actual watch time, retention where available, saves, shares and profile actions at matched post ages. Never promise virality.
8. Review before export. Do not post, use a paid model provider, or transfer raw footage as an incidental step.

## Reference implementations (not claims of MoveShot's internals)

- MoveShot publicly documents solo tracking, beat-oriented camera motion, filming/practice mode, lighting and background protection: https://pro.meitu.com/apps/moveshot.html and https://apps.apple.com/us/app/moveshot-made-for-dancers/id6804954657
- Body landmarks, on-device: https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Web
- Multi-object association reference: https://github.com/FoundationVision/ByteTrack (MIT). Benchmark against nearest-center tracking before adoption.
- Foreground masks: https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter/web_js ; a generic person mask does not identify individual dancers.
- Temporal matting reference: https://github.com/PeterL1n/RobustVideoMatting (GPL-3.0; review licensing before distribution).
- Local enhancement filters: https://ffmpeg.org/ffmpeg-filters.html (verify browser build availability and licensing).
- Beat detection reference: https://librosa.org/doc/main/generated/librosa.beat.beat_track.html ; browser implementation can use local Web Audio signal analysis.

## Verification

Use authorized test footage only: one solo, two dancers crossing, two dancers far apart, an occlusion, dark studio, busy background, and fast arms/feet. Test real phone picker and Safari export on a device; desktop mobile emulation is not equivalent. Verify output duration, frame count and source audio synchronization. Measure paired track coverage, identity switches, limb clipping, exposure flicker, crop acceleration and render time. Compare decoded output to the preview, record failing intervals, allow wider crop or manual correction, and verify no source egress. Never substitute generated examples for real video evidence or claim an untested capability is supported.
