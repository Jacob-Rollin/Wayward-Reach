/**
 * Shared player + humanoid NPC rig normalization.
 *
 * Authored humanoid rigs are fitted to 2.37 world units, then rendered with a
 * 0.78x scale so every humanoid lands at ~1.85 units tall and clears 2.3-unit
 * doorway lintels comfortably. Non-humanoid rigs (Unit K-9) stay at 1x.
 */
export const HUMANOID_WORLD_SCALE = 0.78;
export const HUMANOID_SOURCE_HEIGHT = 2.37;
/** Final visible height of a standard humanoid rig (~1.85 units). */
export const HUMANOID_WORLD_HEIGHT = HUMANOID_SOURCE_HEIGHT * HUMANOID_WORLD_SCALE;
