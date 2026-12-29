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
  private initialized = false;
  /** Newly entering chunks waiting for their own animation-frame activation. */
  private readonly enterQueue: WorldChunk[] = [];

  constructor(private readonly root: THREE.Object3D) {
    this.chunks = createChunkCells();
    this.groups = this.chunks.map((chunk) => chunk.group);
    // Strict grid: every chunk stays pooled in the world and pre-built once;
    // only the active 5x5 window around the player is visible.
    for (const group of this.groups) {
      group.visible = false;
      this.root.add(group);
    }
  }

  /**
   * Updates the active window. Leaving chunks hide immediately; newly entering
   * chunks queue and activate at most 1 per update (one rAF tick).
   */
  update(x: number, z: number): number {
    const { col, row } = chunkCoordsAt(x, z);
    const key = row * CHUNK_GRID + col;
    if (!this.initialized) {
      for (const chunk of this.chunks) {
        const active = isChunkInWindow(chunk.col, chunk.row, col, row);
        chunk.active = active;
        chunk.group.visible = active;
      }
      this.initialized = true;
      this.enterQueue.length = 0;
      this.lastKey = key;
      return key;
    }
    for (const chunk of this.chunks) {
      const wanted = isChunkInWindow(chunk.col, chunk.row, col, row);
      if (!wanted) {
        if (chunk.active) {
          chunk.active = false;
          chunk.group.visible = false;
        }
        continue;
      }
      if (!chunk.active && !this.enterQueue.includes(chunk)) this.enterQueue.push(chunk);
    }
    // Time-sliced stream-in: max one newly entering chunk visible per rAF.
    const next = this.enterQueue.shift();
    if (next) {
      next.active = true;
      next.group.visible = true;
    }
    this.lastKey = key;
    return key;
  }

  get queuedCount(): number {
    return this.enterQueue.length;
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
