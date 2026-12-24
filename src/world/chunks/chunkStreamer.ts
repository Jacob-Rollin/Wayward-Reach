import type * as THREE from 'three';
import {
  CHUNK_GRID,
  chunkCoordsAt,
  createChunkCells,
  isChunkInWindow,
  type WorldChunk,
} from './chunkGrid';

/**
 * Slides a 3x3 window of active 64x64 map squares around the player.
 * Active squares are mounted on the world root; distant squares are removed.
 */
export class ChunkStreamer {
  readonly chunks: WorldChunk[];
  readonly groups: THREE.Group[];
  private lastKey = -1;

  constructor(private readonly root: THREE.Object3D) {
    this.chunks = createChunkCells();
    this.groups = this.chunks.map((chunk) => chunk.group);
    // Strict 4x4 grid: every chunk stays mounted, only the active 3x3 window
    // around the player is visible.
    for (const group of this.groups) {
      group.visible = false;
      this.root.add(group);
    }
  }

  /** Updates the active window; returns the player's square index. */
  update(x: number, z: number): number {
    const { col, row } = chunkCoordsAt(x, z);
    const key = row * CHUNK_GRID + col;
    for (const chunk of this.chunks) {
      const active = isChunkInWindow(chunk.col, chunk.row, col, row);
      if (chunk.active === active) continue;
      chunk.active = active;
      chunk.group.visible = active;
    }
    this.lastKey = key;
    return key;
  }

  get activeIndex(): number {
    return this.lastKey;
  }

  get mountedCount(): number {
    let count = 0;
    for (const chunk of this.chunks) if (chunk.active) count += 1;
    return count;
  }

  get mountedNames(): string[] {
    const names: string[] = [];
    for (const chunk of this.chunks) if (chunk.active) names.push(chunk.group.name);
    return names.sort();
  }
}
