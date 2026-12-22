import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { danceLookPreviewFilter, danceLookRenderFilters, findDanceAccentTimes } from './dance-look';

const ffmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

describe('dance look', () => {
  it('leaves Original unmodified', () => {
    expect(danceLookRenderFilters('original')).toEqual([]);
    expect(danceLookPreviewFilter('original')).toBeUndefined();
  });

  it.runIf(ffmpeg)('applies a real pixel lift without changing output geometry', () => {
    const frame = (filters: string[]) =>
      execFileSync('ffmpeg', [
        '-loglevel',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=c=0x202020:s=64x32:r=30',
        '-filter_threads',
        '1',
        ...(filters.length ? ['-vf', filters.join(',')] : []),
        '-frames:v',
        '1',
        '-pix_fmt',
        'yuv420p',
        '-f',
        'rawvideo',
        '-',
      ]);
    const original = frame([]);
    const brighter = frame(danceLookRenderFilters('studioLift'));
    const clean = frame(danceLookRenderFilters('cleanLowLight'));
    expect(original.length).toBe(64 * 32 * 1.5);
    expect(brighter.length).toBe(original.length);
    expect(clean.length).toBe(original.length);
    expect(brighter[0]).toBeGreaterThan(original[0]);
    expect(clean[0]).toBeGreaterThan(original[0]);
  });

  it('reports accents near audible test pulses, not silence or steady tones', () => {
    const pcm = new Float32Array(3000);
    pcm.fill(0.65, 500, 535);
    pcm.fill(0.55, 1500, 1535);
    const times = findDanceAccentTimes(pcm, 1000);
    expect(times).toHaveLength(2);
    expect(times[0]).toBeCloseTo(0.5, 1);
    expect(times[1]).toBeCloseTo(1.5, 1);
    expect(findDanceAccentTimes(new Float32Array(2000).fill(0.2), 1000)).toEqual([]);
    expect(findDanceAccentTimes(new Float32Array(2000), 1000)).toEqual([]);
    expect(findDanceAccentTimes(pcm, 0)).toEqual([]);
  });
});
