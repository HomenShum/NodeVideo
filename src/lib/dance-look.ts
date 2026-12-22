export const DANCE_LOOKS = {
  original: { label: 'Original', brightness: 0, contrast: 1, saturation: 1, denoise: false },
  studioLift: {
    label: 'Studio Lift',
    brightness: 0.045,
    contrast: 1.03,
    saturation: 1.04,
    denoise: false,
  },
  cleanLowLight: {
    label: 'Clean Low Light',
    brightness: 0.032,
    contrast: 1.05,
    saturation: 1.02,
    denoise: true,
  },
} as const;

export type DanceLook = keyof typeof DANCE_LOOKS;

/** Whole-frame look; no person relighting, retouching, mask, or background replacement. */
export function danceLookRenderFilters(look: DanceLook): string[] {
  if (look === 'original') return [];
  const p = DANCE_LOOKS[look];
  return [
    ...(p.denoise ? ['hqdn3d=1.5:1.2:2.25:1.8'] : []),
    `eq=brightness=${p.brightness}:contrast=${p.contrast}:saturation=${p.saturation}`,
  ];
}

/** Quick CSS preview, not a pixel match for limited-range YUV eq or temporal denoise. */
export function danceLookPreviewFilter(look: DanceLook): string | undefined {
  if (look === 'original') return undefined;
  const p = DANCE_LOOKS[look];
  return `brightness(${1 + p.brightness * 2}) contrast(${p.contrast}) saturate(${p.saturation})`;
}

/** Marks strong energy increases. No tempo inference, musical downbeat claims, or audio edits. */
export function findDanceAccentTimes(channel: Float32Array, sampleRate: number): number[] {
  if (!(sampleRate > 0) || !Number.isFinite(sampleRate)) return [];
  const hop = Math.max(1, Math.round(sampleRate * 0.01));
  const window = Math.max(1, Math.round(sampleRate * 0.02));
  const cooldown = Math.round(sampleRate * 0.2);
  let prior = 0;
  let floor = 0;
  let last = Number.NEGATIVE_INFINITY;
  const accents: number[] = [];
  for (let offset = 0; offset + window <= channel.length; offset += hop) {
    let sum = 0;
    for (let i = offset; i < offset + window; i += 1) sum += channel[i] ** 2;
    const energy = Math.sqrt(sum / window);
    const onset = energy - prior;
    if (offset > window && offset - last >= cooldown && onset > Math.max(0.012, floor * 4)) {
      accents.push((offset + window / 2) / sampleRate);
      last = offset;
    }
    floor = floor * 0.965 + Math.max(0, onset) * 0.035;
    prior = energy;
  }
  return accents;
}
