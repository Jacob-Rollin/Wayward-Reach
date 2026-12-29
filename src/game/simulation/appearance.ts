// Character appearance presets and sanitising.

export interface CharacterAppearance {
  body: number;
  skin: number;
  hairStyle: number;
  hairColor: number;
  shirtStyle: number;
  shirt: number;
  pants: number;
}

export const BODY_TYPES = ['Male', 'Female'];
export const SKIN_TONES = [0xf6d3b3, 0xeac2a0, 0xdfa97f, 0xd29a6e, 0xb0764b, 0x875838, 0x5b3a26, 0x3f281b];
export const SKIN_COLOR_NAMES = ['Porcelain', 'Fair', 'Light', 'Tan', 'Warm', 'Bronze', 'Umber', 'Deep'];
export const HAIR_STYLES = ['Short Crop', 'Long Locks', 'Ponytail', 'Spikes', 'Braids', 'Bald'];
export const HAIR_COLORS = [
  0x5a3620, // Chestnut
  0x1b1715, // Black
  0xd8b65a, // Blonde
  0x8a3b22, // Auburn
  0xd9dde2, // Silver
  0x2f8a5b, // Emerald
  0x2c5cc4, // Cobalt
  0x7a3fb0, // Violet
];
export const HAIR_COLOR_NAMES = ['Chestnut', 'Black', 'Blonde', 'Auburn', 'Silver', 'Emerald', 'Cobalt', 'Violet'];
export const SHIRT_STYLES = ['Knight Tunic', 'Ranger Garb', 'Mage Robe', 'Barbarian Vest', 'Rogue Cloak'];
export const SHIRT_COLORS = [
  0x2f7f6b, 0xa4432f, 0x3b609f, 0x8a5a9c, 0xc08a3e,
  0x4e5b63, 0x7a5230, 0x3f7a52, 0xb8977a, 0x6b4f86,
];
export const SHIRT_COLOR_NAMES = ['Forest', 'Crimson', 'Cobalt', 'Violet', 'Amber', 'Slate', 'Leather', 'Moss', 'Sand', 'Plum'];
export const PANTS_COLORS = [
  0x3b4058, 0x3a3442, 0x2d334b, 0x4a3628, 0x30453a, 0x5a4a3a, 0x25262b, 0x6b5a45,
];
export const PANTS_COLOR_NAMES = ['Charcoal', 'Plum', 'Indigo', 'Mocha', 'Olive', 'Taupe', 'Iron', 'Tan'];

export const DEFAULT_APPEARANCE: CharacterAppearance = {
  body: 0,
  skin: 1,
  hairStyle: 0,
  hairColor: 0,
  shirtStyle: 0,
  shirt: 0,
  pants: 0,
};

function presetIndex(value: unknown, fallback: number, length: number): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(length - 1, Math.max(0, n));
}

/** Maps old class-based saves onto the new shirt style and hair choices. */
function legacyHairStyle(value: unknown): number {
  const old = presetIndex(value, 0, 5);
  return [0, 1, 1, 2, 5][old] ?? 0;
}

function legacyHairColor(value: unknown): number {
  const old = presetIndex(value, 1, 6);
  return [1, 0, 0, 2, 3, 4][old] ?? 0;
}

export function sanitizeAppearance(raw: unknown): CharacterAppearance {
  const value = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const legacy = value.body === undefined && value.shirtStyle === undefined;
  const shirtStyle = presetIndex(
    legacy ? value.heroClass : value.shirtStyle,
    DEFAULT_APPEARANCE.shirtStyle,
    SHIRT_STYLES.length,
  );
  return {
    body: presetIndex(value.body, DEFAULT_APPEARANCE.body, BODY_TYPES.length),
    skin: presetIndex(value.skin, DEFAULT_APPEARANCE.skin, SKIN_TONES.length),
    hairStyle: legacy
      ? legacyHairStyle(value.hairStyle)
      : presetIndex(value.hairStyle, DEFAULT_APPEARANCE.hairStyle, HAIR_STYLES.length),
    hairColor: legacy
      ? legacyHairColor(value.hairColor)
      : presetIndex(value.hairColor, DEFAULT_APPEARANCE.hairColor, HAIR_COLORS.length),
    shirtStyle,
    shirt: presetIndex(value.shirt, DEFAULT_APPEARANCE.shirt, SHIRT_COLORS.length),
    pants: presetIndex(value.pants, DEFAULT_APPEARANCE.pants, PANTS_COLORS.length),
  };
}
