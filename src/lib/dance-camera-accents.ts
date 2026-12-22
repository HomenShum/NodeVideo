import type { NormalizedBox } from './edit-contracts';
import type { SubjectTrack } from './smart-reframe';

export type DanceCameraFrame = { timelineFrame: number; box: NormalizedBox };

const EDGE_PAD = 0.012;
const MIN_CONFIDENCE = 0.65;

const within = (outer: NormalizedBox, subject: NormalizedBox) =>
  subject.x >= outer.x + EDGE_PAD &&
  subject.y >= outer.y + EDGE_PAD &&
  subject.x + subject.width <= outer.x + outer.width - EDGE_PAD &&
  subject.y + subject.height <= outer.y + outer.height - EDGE_PAD;

/** Plans optional motion only. Does not mutate the accepted baseline or perform/render a video edit. */
export function planDanceCameraAccents(input: {
  frameRate: number;
  baseline: readonly DanceCameraFrame[];
  selectedTracks: readonly SubjectTrack[];
  accentTimesSeconds: readonly number[];
}): { frames: DanceCameraFrame[]; acceptedFrames: number[] } {
  const { frameRate, baseline, selectedTracks } = input;
  const frames = baseline.map((frame) => ({ ...frame, box: { ...frame.box } }));
  const acceptedFrames: number[] = [];
  if (
    !Number.isFinite(frameRate) ||
    frameRate < 10 ||
    frameRate > 120 ||
    !selectedTracks.length ||
    selectedTracks.length > 2 ||
    baseline.some((f, i) => i > 0 && f.timelineFrame !== baseline[i - 1].timelineFrame + 1)
  ) {
    return { frames, acceptedFrames };
  }

  const half = Math.max(2, Math.round(frameRate * 0.13));
  const cooldown = Math.ceil(frameRate * 0.45);
  const tracks = selectedTracks.map(
    (track) => new Map(track.observations.map((o) => [o.timelineFrame, o])),
  );
  const first = frames[0]?.timelineFrame ?? 0;
  for (const second of [...input.accentTimesSeconds]
    .filter(Number.isFinite)
    .sort((a, b) => a - b)) {
    const peak = Math.round(second * frameRate);
    const index = peak - first;
    if (
      index - half < 1 ||
      index + half >= frames.length - 1 ||
      peak - (acceptedFrames.at(-1) ?? Number.NEGATIVE_INFINITY) < cooldown
    )
      continue;
    const window: DanceCameraFrame[] = [];
    for (let step = -half; step <= half; step += 1) {
      const frame = baseline[index + step];
      const observations = tracks.map((track) => track.get(frame.timelineFrame));
      if (observations.some((o) => !o || o.confidence < MIN_CONFIDENCE)) break;
      const bodies = observations.flatMap((o) => (o ? [o.criticalRegionBox] : []));
      const centerX =
        (Math.min(...bodies.map((b) => b.x)) + Math.max(...bodies.map((b) => b.x + b.width))) / 2;
      const centerY =
        (Math.min(...bodies.map((b) => b.y)) + Math.max(...bodies.map((b) => b.y + b.height))) / 2;
      const envelope = (1 + Math.cos((Math.PI * step) / half)) / 2;
      const base = frame.box;
      const width = base.width * (1 - 0.05 * envelope);
      const height = base.height * (1 - 0.05 * envelope);
      const panX = Math.min(0.012, Math.max(-0.012, centerX - base.x - base.width / 2));
      const panY = Math.min(0.012, Math.max(-0.012, centerY - base.y - base.height / 2));
      const box = {
        x: Math.max(0, Math.min(1 - width, base.x + (base.width - width) / 2 + panX * envelope)),
        y: Math.max(0, Math.min(1 - height, base.y + (base.height - height) / 2 + panY * envelope)),
        width,
        height,
      };
      if (!bodies.every((body) => within(box, body))) break;
      window.push({ timelineFrame: frame.timelineFrame, box });
    }
    if (window.length !== half * 2 + 1) continue;
    frames.splice(index - half, window.length, ...window);
    acceptedFrames.push(peak);
  }
  return { frames, acceptedFrames };
}
