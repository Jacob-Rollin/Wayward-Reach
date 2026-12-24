// Character appearance presets and sanitising.

export interface CharacterAppearance {
  skin: number;
  hairStyle: number;
  hairColor: number;
  shirt: number;
  pants: number;
}

export const SKIN_TONES = [0xf6d3b3, 0xe9bd97, 0xd29a6e, 0xb0764b, 0x875838, 0x5b3a26];
export const HAIR_STYLES = ['Short Crop', 'Side Sweep', 'Long Locks', 'Top Knot', 'Bald'];
export const HAIR_COLORS = [0x1f1714, 0x4b2e1f, 0x7a4a25, 0xc08e4a, 0xa13b2c, 0xe2dccb];
export const SHIRT_COLORS = [0x2f7f6b, 0xa4432f, 0x3b609f, 0x8a5a9c, 0xc08a3e, 0x4e5b63];
export const PANTS_COLORS = [0x3b4058, 0x3a3442, 0x2d334b, 0x4a3628, 0x30453a, 0x5a4a3a];
export const DEFAULT_APPEARANCE: CharacterAppearance = { skin: 1, hairStyle: 0, hairColor: 1, shirt: 0, pants: 0 };

function presetIndex(value: unknown, fallback: number, length: number): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(length - 1, Math.max(0, n));
}

export function sanitizeAppearance(raw: unknown): CharacterAppearance {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    skin: presetIndex(value.skin, DEFAULT_APPEARANCE.skin, SKIN_TONES.length),
    hairStyle: presetIndex(value.hairStyle, DEFAULT_APPEARANCE.hairStyle, HAIR_STYLES.length),
    hairColor: presetIndex(value.hairColor, DEFAULT_APPEARANCE.hairColor, HAIR_COLORS.length),
    shirt: presetIndex(value.shirt, DEFAULT_APPEARANCE.shirt, SHIRT_COLORS.length),
    pants: presetIndex(value.pants, DEFAULT_APPEARANCE.pants, PANTS_COLORS.length),
  };
}
