import * as THREE from 'three';

export interface ProceduralTextureSet {
  terrain: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  metalCorrugated: THREE.CanvasTexture;
  crateWood: THREE.CanvasTexture;
  clockFace: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // 1. Tropical Bermuda grass & soil grain
  const terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = 512;
  terrainCanvas.height = 512;
  const tctx = terrainCanvas.getContext('2d')!;
  tctx.fillStyle = '#567442';
  tctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 1 + Math.random() * 4;
    const pick = Math.random();
    if (pick < 0.45) tctx.fillStyle = 'rgba(72, 102, 52, 0.35)';
    else if (pick < 0.8) tctx.fillStyle = 'rgba(105, 130, 68, 0.28)';
    else tctx.fillStyle = 'rgba(128, 108, 76, 0.22)';
    tctx.fillRect(x, y, r, r);
  }
  const terrain = finalizeTexture(terrainCanvas, maxAniso, 22, 22);

  // 2. Weathered concrete / stucco wall
  const concreteCanvas = document.createElement('canvas');
  concreteCanvas.width = 256;
  concreteCanvas.height = 256;
  const cctx = concreteCanvas.getContext('2d')!;
  cctx.fillStyle = '#c8c3b8';
  cctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const v = 175 + Math.floor(Math.random() * 42);
    cctx.fillStyle = `rgba(${v}, ${v - 4}, ${v - 10}, 0.28)`;
    cctx.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 2);
  }
  // Subtle panel seams
  cctx.strokeStyle = 'rgba(70, 66, 60, 0.22)';
  cctx.lineWidth = 2;
  cctx.strokeRect(1, 1, 254, 126);
  cctx.strokeRect(1, 128, 254, 127);
  const concrete = finalizeTexture(concreteCanvas, maxAniso, 2, 2);

  // 3. Terracotta roof tiles (iconic Bermuda roofs)
  const roofCanvas = document.createElement('canvas');
  roofCanvas.width = 256;
  roofCanvas.height = 256;
  const rctx = roofCanvas.getContext('2d')!;
  rctx.fillStyle = '#9e472d';
  rctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    rctx.fillStyle = row % 2 === 0 ? 'rgba(182, 88, 55, 0.45)' : 'rgba(130, 52, 32, 0.45)';
    rctx.fillRect(0, y, 256, 14);
    rctx.fillStyle = 'rgba(42, 18, 12, 0.35)';
    rctx.fillRect(0, y + 14, 256, 2);
    for (let col = 0; col < 16; col++) {
      rctx.fillStyle = 'rgba(55, 22, 14, 0.2)';
      rctx.fillRect(col * 16 + (row % 2) * 8, y, 2, 16);
    }
  }
  const roofTile = finalizeTexture(roofCanvas, maxAniso, 3, 3);

  // 4. Corrugated factory steel / shipping container
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = 256;
  metalCanvas.height = 256;
  const mctx = metalCanvas.getContext('2d')!;
  mctx.fillStyle = '#525f6d';
  mctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    mctx.fillStyle = 'rgba(255,255,255,0.12)';
    mctx.fillRect(x, 0, 6, 256);
    mctx.fillStyle = 'rgba(0,0,0,0.22)';
    mctx.fillRect(x + 8, 0, 6, 256);
  }
  const metalCorrugated = finalizeTexture(metalCanvas, maxAniso, 2, 1);

  // 5. Military wooden supply crate
  const crateCanvas = document.createElement('canvas');
  crateCanvas.width = 256;
  crateCanvas.height = 256;
  const kctx = crateCanvas.getContext('2d')!;
  kctx.fillStyle = '#8b653c';
  kctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    kctx.fillStyle = 'rgba(45, 28, 12, 0.28)';
    kctx.fillRect(0, y, 256, 3);
  }
  kctx.strokeStyle = '#593e22';
  kctx.lineWidth = 18;
  kctx.strokeRect(9, 9, 238, 238);
  kctx.beginPath();
  kctx.moveTo(16, 16);
  kctx.lineTo(240, 240);
  kctx.moveTo(240, 16);
  kctx.lineTo(16, 240);
  kctx.lineWidth = 14;
  kctx.stroke();
  const crateWood = finalizeTexture(crateCanvas, maxAniso, 1, 1);

  // 6. Clock Tower dial
  const clockCanvas = document.createElement('canvas');
  clockCanvas.width = 256;
  clockCanvas.height = 256;
  const fctx = clockCanvas.getContext('2d')!;
  fctx.fillStyle = '#1f2937';
  fctx.fillRect(0, 0, 256, 256);
  fctx.beginPath();
  fctx.arc(128, 128, 114, 0, Math.PI * 2);
  fctx.fillStyle = '#f8f2dc';
  fctx.fill();
  fctx.lineWidth = 10;
  fctx.strokeStyle = '#92400e';
  fctx.stroke();
  for (let h = 0; h < 12; h++) {
    const a = (h / 12) * Math.PI * 2;
    fctx.save();
    fctx.translate(128, 128);
    fctx.rotate(a);
    fctx.fillStyle = '#1e293b';
    fctx.fillRect(-3, -98, 6, h % 3 === 0 ? 22 : 12);
    fctx.restore();
  }
  fctx.strokeStyle = '#111827';
  fctx.lineCap = 'round';
  fctx.lineWidth = 8;
  fctx.beginPath();
  fctx.moveTo(128, 128);
  fctx.lineTo(128, 66);
  fctx.stroke();
  fctx.lineWidth = 6;
  fctx.beginPath();
  fctx.moveTo(128, 128);
  fctx.lineTo(176, 148);
  fctx.stroke();
  const clockFace = finalizeTexture(clockCanvas, maxAniso, 1, 1);

  // 7. Radial soft contact shadow
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
  grad.addColorStop(0.65, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  return {
    terrain,
    concrete,
    roofTile,
    metalCorrugated,
    crateWood,
    clockFace,
    contactShadow,
  };
}
