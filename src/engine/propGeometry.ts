import * as THREE from 'three';

export interface PropHeightRange {
  min: number;
  max: number;
}

/** Final world-space height range for instanced trees. */
export const TREE_PROP_HEIGHT_RANGE: PropHeightRange = { min: 4.5, max: 6.5 };
/** Final world-space height range for instanced rocks. */
export const ROCK_PROP_HEIGHT_RANGE: PropHeightRange = { min: 1.4, max: 2.2 };
/** Final world-space height range for crates, barrels and hay bales. */
export const SMALL_PROP_HEIGHT_RANGE: PropHeightRange = { min: 0.9, max: 1.2 };

/**
 * Normalizes an extracted prop geometry before instancing:
 * centres X/Z on the pivot, rests the lowest vertex on y = 0, and applies a
 * uniform scale so the bounding box is exactly targetHeight tall.
 */
export function normalizePropGeometry(
  geometry: THREE.BufferGeometry,
  targetHeight: number,
): THREE.BufferGeometry {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box || box.isEmpty()) {
    geometry.computeBoundingSphere();
    return geometry;
  }
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  geometry.translate(-center.x, -box.min.y, -center.z);
  if (size.y > 1e-6 && Number.isFinite(targetHeight) && targetHeight > 0) {
    const scale = targetHeight / size.y;
    geometry.scale(scale, scale, scale);
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/** Bounding-box height of a baked geometry, or 0 when empty. */
export function propGeometryHeight(geometry: THREE.BufferGeometry | null | undefined): number {
  if (!geometry) return 0;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (!box || box.isEmpty()) return 0;
  return Math.max(0, box.max.y - box.min.y);
}

/**
 * Keeps the per-instance size variation while clamping the final world-space
 * height into the requested range.
 */
export function fitPropScale(
  bakedHeight: number,
  desiredScale: number,
  range: PropHeightRange,
): number {
  if (!(bakedHeight > 1e-6) || !(desiredScale > 0)) return desiredScale;
  const minScale = range.min / bakedHeight;
  const maxScale = range.max / bakedHeight;
  const upper = Math.max(minScale, maxScale);
  return Math.min(Math.max(desiredScale, minScale), upper);
}
