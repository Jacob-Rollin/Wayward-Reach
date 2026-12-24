import * as THREE from 'three';

export interface InstancedBatchItem {
  matrix: THREE.Matrix4;
  color?: THREE.Color;
}

export interface InstancedBatchOptions {
  /** Parent container (usually a map-square group). */
  parent: THREE.Object3D;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  items: InstancedBatchItem[];
  name: string;
  castShadow?: boolean;
  receiveShadow?: boolean;
  frustumCulled?: boolean;
}

/**
 * Small reusable manager for three.js InstancedMesh batches.
 * Batches are built once from per-instance matrices and optional colors.
 */
export class InstancedBatchManager {
  private readonly batches = new Map<string, THREE.InstancedMesh>();

  /** Creates and registers a new InstancedMesh batch under `parent`. */
  create(key: string, options: InstancedBatchOptions): THREE.InstancedMesh {
    const {
      parent,
      geometry,
      material,
      items,
      name,
      castShadow = false,
      receiveShadow = false,
      frustumCulled = false,
    } = options;
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    mesh.name = name;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.frustumCulled = frustumCulled;
    for (let i = 0; i < items.length; i++) {
      mesh.setMatrixAt(i, items[i].matrix);
      if (items[i].color) mesh.setColorAt(i, items[i].color!);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    parent.add(mesh);
    this.batches.set(key, mesh);
    return mesh;
  }

  get(key: string): THREE.InstancedMesh | undefined {
    return this.batches.get(key);
  }

  setMatrix(key: string, index: number, matrix: THREE.Matrix4): void {
    const mesh = this.batches.get(key);
    if (!mesh) return;
    mesh.setMatrixAt(index, matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  setVisible(key: string, visible: boolean): void {
    const mesh = this.batches.get(key);
    if (mesh) mesh.visible = visible;
  }

  get size(): number {
    return this.batches.size;
  }
}
