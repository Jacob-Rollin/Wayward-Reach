import * as THREE from 'three';
import { MAP_HALF, WORLD_SIZE } from '../../game/config';
import { clamp } from '../../game/math';

/** Edge length of one modular map square. */
export const CHUNK_SIZE = 90;
/** 4 x 4 map squares cover the 280 x 280 world. */
export const CHUNK_GRID = WORLD_SIZE / CHUNK_SIZE;
export const CHUNK_COUNT = CHUNK_GRID * CHUNK_GRID;
export const MAP_MIN = -MAP_HALF;

export interface WorldChunk {
  index: number;
  col: number;
  row: number;
  key: string;
  name: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  cx: number;
  cz: number;
  group: THREE.Group;
  active: boolean;
}

/** Square key used for map-square data registries and scene graph names. */
export function chunkKey(col: number, row: number): string {
  return `chunk_${col}_${row}`;
}

export function chunkCoordsAt(x: number, z: number): { col: number; row: number } {
  const col = clamp(Math.floor((x - MAP_MIN) / CHUNK_SIZE), 0, CHUNK_GRID - 1);
  const row = clamp(Math.floor((z - MAP_MIN) / CHUNK_SIZE), 0, CHUNK_GRID - 1);
  return { col, row };
}

export function chunkIndexAt(x: number, z: number): number {
  const { col, row } = chunkCoordsAt(x, z);
  return row * CHUNK_GRID + col;
}

/** True when a square is inside the active 3x3 visibility window (~105-unit radius, aligned with fog). */
export function isChunkInWindow(col: number, row: number, playerCol: number, playerRow: number): boolean {
  return Math.abs(col - playerCol) <= 1 && Math.abs(row - playerRow) <= 1;
}

/** Builds the detached map-square records. Groups are mounted by ChunkStreamer. */
export function createChunkCells(): WorldChunk[] {
  const chunks: WorldChunk[] = [];
  for (let row = 0; row < CHUNK_GRID; row++) {
    for (let col = 0; col < CHUNK_GRID; col++) {
      const index = row * CHUNK_GRID + col;
      const x0 = MAP_MIN + col * CHUNK_SIZE;
      const z0 = MAP_MIN + row * CHUNK_SIZE;
      const key = chunkKey(col, row);
      const group = new THREE.Group();
      group.name = key;
      chunks.push({
        index,
        col,
        row,
        key,
        name: key,
        x0,
        x1: x0 + CHUNK_SIZE,
        z0,
        z1: z0 + CHUNK_SIZE,
        cx: x0 + CHUNK_SIZE / 2,
        cz: z0 + CHUNK_SIZE / 2,
        group,
        active: false,
      });
    }
  }
  return chunks;
}
