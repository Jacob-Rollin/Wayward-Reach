import * as THREE from 'three';

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  return ctx ? { canvas, ctx } : null;
}

function finish(canvas: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 2;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

let quarryMap: THREE.CanvasTexture | null = null;
let quarryBump: THREE.CanvasTexture | null = null;
let barkMap: THREE.CanvasTexture | null = null;
let barkBump: THREE.CanvasTexture | null = null;
let leafMap: THREE.CanvasTexture | null = null;
let leafBump: THREE.CanvasTexture | null = null;

/** 512x512 tileable cracked quarry slate and crushed gravel diffuse map. */
export function getQuarrySlateTexture(): THREE.CanvasTexture {
  if (quarryMap) return quarryMap;
  const size = 512;
  const made = makeCanvas(size, size);
  if (!made) return (quarryMap = finish(document.createElement('canvas'), true));
  const { ctx } = made;
  const r = rng(0x51a7e);
  ctx.fillStyle = '#656b74';
  ctx.fillRect(0, 0, size, size);
  // Fractured slate slabs with dark crevices.
  for (let i = 0; i < 130; i++) {
    const cx = r() * size;
    const cy = r() * size;
    const rad = 18 + r() * 62;
    const sides = 5 + Math.floor(r() * 3);
    const pts: Array<[number, number]> = [];
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * Math.PI * 2 + r() * 0.32;
      const rr = rad * (0.62 + r() * 0.48);
      pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
    }
    const shade = 96 + Math.floor(r() * 62);
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const px = cx + ox;
        const py = cy + oy;
        if (px < -80 || px > size + 80 || py < -80 || py > size + 80) continue;
        ctx.beginPath();
        pts.forEach(([x, y], idx) => (idx ? ctx.lineTo(px + x, py + y) : ctx.moveTo(px + x, py + y)));
        ctx.closePath();
        ctx.fillStyle = `rgba(${shade},${shade + 3},${shade + 8},0.48)`;
        ctx.fill();
        ctx.strokeStyle = `rgba(22,25,31,${0.35 + r() * 0.35})`;
        ctx.lineWidth = 1.4 + r() * 2.4;
        ctx.stroke();
      }
    }
  }
  // Crushed stone gravel, dust and mineral flecks.
  for (let i = 0; i < 2200; i++) {
    const x = r() * size;
    const y = r() * size;
    const rr = 0.6 + r() * 2.8;
    ctx.fillStyle = r() < 0.52
      ? `rgba(${146 + Math.floor(r() * 58)},${146 + Math.floor(r() * 54)},${144 + Math.floor(r() * 48)},${0.25 + r() * 0.38})`
      : `rgba(${34 + Math.floor(r() * 34)},${36 + Math.floor(r() * 34)},${43 + Math.floor(r() * 34)},${0.25 + r() * 0.35})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rr, rr * (0.55 + r() * 0.5), r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  quarryMap = finish(made.canvas, true);
  return quarryMap;
}

/** 512x512 matching bump map for quarry fissures and gravel grain. */
export function getQuarrySlateBumpTexture(): THREE.CanvasTexture {
  if (quarryBump) return quarryBump;
  const size = 512;
  const made = makeCanvas(size, size);
  if (!made) return (quarryBump = finish(document.createElement('canvas'), false));
  const { ctx } = made;
  const r = rng(0x77c1a);
  ctx.fillStyle = '#9a9a9a';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 5000; i++) {
    const v = 65 + Math.floor(r() * 170);
    ctx.fillStyle = `rgba(${v},${v},${v},0.32)`;
    ctx.fillRect(r() * size, r() * size, 2 + r() * 5, 2 + r() * 5);
  }
  for (let i = 0; i < 110; i++) {
    const x = r() * size;
    const y = r() * size;
    const len = 24 + r() * 120;
    const a = r() * Math.PI;
    ctx.strokeStyle = `rgba(16,16,16,${0.55 + r() * 0.4})`;
    ctx.lineWidth = 1.8 + r() * 3.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  for (let i = 0; i < 1400; i++) {
    const v = 170 + Math.floor(r() * 85);
    ctx.fillStyle = `rgba(${v},${v},${v},0.72)`;
    ctx.beginPath();
    ctx.arc(r() * size, r() * size, 0.8 + r() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  quarryBump = finish(made.canvas, false);
  return quarryBump;
}

/** 128x128 tileable vertical wood-bark grooves. */
export function getBarkTexture(): THREE.CanvasTexture {
  if (barkMap) return barkMap;
  const size = 128;
  const made = makeCanvas(size, size);
  if (!made) return (barkMap = finish(document.createElement('canvas'), true));
  const { ctx } = made;
  const r = rng(0xb4a7);
  ctx.fillStyle = '#6a4c35';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1500; i++) {
    const v = r();
    ctx.fillStyle = v < 0.5 ? 'rgba(42,28,17,0.3)' : 'rgba(150,114,76,0.24)';
    ctx.fillRect(r() * size, r() * size, 1 + r() * 3, 2 + r() * 10);
  }
  for (let i = 0; i < 44; i++) {
    const x = (i / 44) * size + r() * 2;
    ctx.strokeStyle = `rgba(${r() < 0.5 ? '28,18,10' : '122,90,58'},${0.32 + r() * 0.38})`;
    ctx.lineWidth = 1 + r() * 2.2;
    ctx.beginPath();
    for (let y = -4; y <= size + 4; y += 8) {
      const xx = x + Math.sin(y * 0.16 + i) * 2.4;
      if (y === -4) ctx.moveTo(xx, y);
      else ctx.lineTo(xx, y);
    }
    ctx.stroke();
  }
  barkMap = finish(made.canvas, true);
  return barkMap;
}

export function getBarkBumpTexture(): THREE.CanvasTexture {
  if (barkBump) return barkBump;
  const size = 128;
  const made = makeCanvas(size, size);
  if (!made) return (barkBump = finish(document.createElement('canvas'), false));
  const { ctx } = made;
  ctx.fillStyle = '#b0b0b0';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 42; i++) {
    const x = (i / 42) * size;
    ctx.strokeStyle = 'rgba(14,14,14,0.78)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let y = -4; y <= size + 4; y += 8) {
      const xx = x + Math.sin(y * 0.16 + i) * 2.4;
      if (y === -4) ctx.moveTo(xx, y);
      else ctx.lineTo(xx, y);
    }
    ctx.stroke();
  }
  barkBump = finish(made.canvas, false);
  return barkBump;
}

/** 128x128 tileable multi-tone leaf clusters for canopy shading. */
export function getLeafTexture(): THREE.CanvasTexture {
  if (leafMap) return leafMap;
  const size = 128;
  const made = makeCanvas(size, size);
  if (!made) return (leafMap = finish(document.createElement('canvas'), true));
  const { ctx } = made;
  const r = rng(0x1eaf);
  ctx.fillStyle = '#3f7a3c';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 380; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = 2 + r() * 5;
    ctx.fillStyle = r() < 0.45
      ? `rgba(${92 + Math.floor(r() * 72)},${154 + Math.floor(r() * 64)},${62 + Math.floor(r() * 42)},${0.3 + r() * 0.45})`
      : `rgba(${16 + Math.floor(r() * 38)},${56 + Math.floor(r() * 48)},${24 + Math.floor(r() * 38)},${0.32 + r() * 0.4})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rad, rad * 0.6, r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  leafMap = finish(made.canvas, true);
  return leafMap;
}

export function getLeafBumpTexture(): THREE.CanvasTexture {
  if (leafBump) return leafBump;
  const size = 128;
  const made = makeCanvas(size, size);
  if (!made) return (leafBump = finish(document.createElement('canvas'), false));
  const { ctx } = made;
  const r = rng(0x1eaf2);
  ctx.fillStyle = '#888888';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 300; i++) {
    const v = 60 + Math.floor(r() * 180);
    ctx.fillStyle = `rgba(${v},${v},${v},0.62)`;
    ctx.beginPath();
    ctx.ellipse(r() * size, r() * size, 2 + r() * 5, 1.5 + r() * 3, r() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  leafBump = finish(made.canvas, false);
  return leafBump;
}
