import { describe, expect, it } from 'vitest';
import { planDanceCameraAccents } from './dance-camera-accents';
import { SMART_REFRAME_SCHEMA, type SubjectTrack } from './smart-reframe';

const baseline = Array.from({ length: 91 }, (_, timelineFrame) => ({
  timelineFrame,
  box: { x: 0, y: 0, width: 1, height: 1 },
}));
const track = (id: string, x: number): SubjectTrack => ({
  id,
  schemaVersion: SMART_REFRAME_SCHEMA,
  assetId: 'test',
  subjectType: 'person',
  frameRange: { startFrame: 0, endFrameExclusive: 91 },
  observations: baseline.map(({ timelineFrame }) => ({
    timelineFrame,
    box: { x, y: 0.2, width: 0.2, height: 0.6 },
    criticalRegionBox: { x, y: 0.18, width: 0.2, height: 0.64 },
    confidence: 0.95,
  })),
  identityContinuity: 1,
  warnings: [],
});
const plan = (selectedTracks: SubjectTrack[], accentTimesSeconds: number[]) =>
  planDanceCameraAccents({ baseline, frameRate: 30, selectedTracks, accentTimesSeconds });

describe('safe beat camera accent candidates', () => {
  it('holds the wide shot when a distant duet would be clipped', () => {
    expect(plan([track('a', 0.018), track('b', 0.78)], [1])).toEqual({
      frames: baseline,
      acceptedFrames: [],
    });
  });
  it('shifts only the accent when audio timing moves; keeps bookends and rate limit', () => {
    const selected = [track('a', 0.18), track('b', 0.56)];
    const first = plan(selected, [0, 1, 1.2, 3]);
    const shifted = plan(selected, [1.5]);
    expect(first.acceptedFrames).toEqual([30]);
    expect(shifted.acceptedFrames).toEqual([45]);
    expect(first.frames[30].box).toEqual(shifted.frames[45].box);
    expect(first.frames[30].box.width).toBeCloseTo(0.95, 8);
    expect(first.frames[45]).toEqual(baseline[45]);
    expect(shifted.frames[30]).toEqual(baseline[30]);
    expect(first.frames[0]).toEqual(baseline[0]);
    expect(shifted.frames[90]).toEqual(baseline[90]);
  });
  it('does not accent across missing tracking evidence', () => {
    const a = track('a', 0.18);
    a.observations.splice(29, 1);
    expect(plan([a, track('b', 0.56)], [1]).acceptedFrames).toEqual([]);
  });
});
