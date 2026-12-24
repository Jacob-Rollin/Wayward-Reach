import type * as THREE from 'three';
import type { WorldSharedMaterials } from '../materials';

/**
 * Structural view of the live World instance used by builder functions.
 * Builder modules are invoked with `fn.call(world)` so they mutate the same
 * live arrays, groups and scalar fields on World without copying state.
 */
export interface WorldBuilderThis {
  root: THREE.Group;
  globalProps: THREE.Group;
  terrainMat: THREE.MeshStandardMaterial;
  instancedPropMat: THREE.MeshStandardMaterial;
  shared: WorldSharedMaterials;
  // Builder-only internal fields and helper methods stay on the live World.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}
