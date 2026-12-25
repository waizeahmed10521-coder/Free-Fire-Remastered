import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  isRoof?: boolean;
}

export interface ExplosiveBarrel {
  id: string;
  mesh: THREE.Group;
  hitMesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  hp: number;
  exploded: boolean;
}

export interface BermudaWorld {
  group: THREE.Group;
  colliders: BoxCollider[];
  bulletMeshes: THREE.Object3D[];
  barrels: ExplosiveBarrel[];
  oceanMesh: THREE.Mesh;
  safeZoneWall: THREE.Mesh;
  nextZoneRing: THREE.Mesh;
  islandRadius: number;
}

export const ISLAND_RADIUS = 132;

// Smooth procedural Bermuda Island elevation with hilltop Peak & gentle rolling ridges
export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  const edgeFalloff = THREE.MathUtils.smoothstep(dist, 108, 152);
  const baseCoast = (1 - edgeFalloff) * 3.8 - 2.6;

  // Flat plaza around Clock Tower center (0,0) for clean combat sightlines
  const clockTowerFlat = 1 - THREE.MathUtils.smoothstep(dist, 16, 36);

  // Elevated Peak hill near (64, -48)
  const peakDist = Math.hypot(x - 64, z + 48);
  const peakHill = (1 - THREE.MathUtils.smoothstep(peakDist, 16, 48)) * 6.8;

  // Gentle rolling hills
  const roll =
    (Math.sin(x * 0.032) * Math.cos(z * 0.028) * 1.9 +
      Math.sin((x + z) * 0.019) * 1.2) *
    (1 - edgeFalloff) *
    (1 - clockTowerFlat * 0.85);

  const height = baseCoast + peakHill + roll;
  return Math.max(-2.6, height);
}

export function buildBermudaWorld(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean
): BermudaWorld {
  const group = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const bulletMeshes: THREE.Object3D[] = [];
  const barrels: ExplosiveBarrel[] = [];

  // 1. Extended Island Terrain (360 x 360 so coasts dip naturally below ocean water)
  const terrainSize = 360;
  const segments = 96;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segments, segments);
  terrainGeo.rotateX(-Math.PI / 2);

  const posAttr = terrainGeo.attributes.position;
  const colors = new Float32Array(posAttr.count * 3);
  const colorObj = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    const vy = groundHeightAt(vx, vz);
    posAttr.setY(i, vy);

    // Vertex tint: sandy beach near ocean, lush green inland, warm dirt trails near roads/landmarks
    if (vy < 0.55) {
      colorObj.setHex(0xdcc392); // Beach sand
    } else if (vy > 6.0) {
      colorObj.setHex(0x889962); // Highland Peak grass
    } else {
      const roadFactor = Math.min(
        Math.abs(vx),
        Math.abs(vz),
        Math.abs(vx - vz) * 0.707
      );
      if (roadFactor < 4.2 && Math.hypot(vx, vz) < 95) {
        colorObj.setHex(0xb49e7b); // Dirt road network
      } else {
        colorObj.setHex(0x8ba86c);
      }
    }
    colors[i * 3] = colorObj.r;
    colors[i * 3 + 1] = colorObj.g;
    colors[i * 3 + 2] = colorObj.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: textures.terrain,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = !isSoftwareGl;
  group.add(terrainMesh);
  bulletMeshes.push(terrainMesh);

  // 2. Expansive Turquoise Ocean surrounding Bermuda Island to the fogged horizon
  const oceanGeo = new THREE.PlaneGeometry(1400, 1400);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.MeshStandardMaterial({
    color: 0x0e7490,
    roughness: 0.24,
    metalness: 0.35,
  });
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.y = -0.35;
  group.add(oceanMesh);

  // Shared PBR building materials
  const stuccoMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    color: 0xe7e0d0,
    roughness: 0.84,
    metalness: 0.04,
  });
  const warmWallMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    color: 0xd6bfa2,
    roughness: 0.82,
    metalness: 0.05,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.roofTile,
    roughness: 0.72,
    metalness: 0.08,
  });
  const metalBlueMat = new THREE.MeshStandardMaterial({
    map: textures.metalCorrugated,
    color: 0x2563eb,
    roughness: 0.45,
    metalness: 0.55,
  });
  const metalOrangeMat = new THREE.MeshStandardMaterial({
    map: textures.metalCorrugated,
    color: 0xd97706,
    roughness: 0.46,
    metalness: 0.52,
  });
  const metalSlateMat = new THREE.MeshStandardMaterial({
    map: textures.metalCorrugated,
    color: 0x475569,
    roughness: 0.4,
    metalness: 0.62,
  });
  const crateMat = new THREE.MeshStandardMaterial({
    map: textures.crateWood,
    roughness: 0.82,
    metalness: 0.06,
  });
  const trimDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.58,
  });
  const sandbagMat = new THREE.MeshStandardMaterial({
    color: 0xa89674,
    roughness: 0.94,
    metalness: 0.02,
  });

  // Helper to add a solid box with collider & bullet blocking
  const addSolidBox = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    registerCollider = true,
    castShadow = true
  ) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = castShadow && !isSoftwareGl;
    mesh.receiveShadow = !isSoftwareGl;
    parent.add(mesh);
    bulletMeshes.push(mesh);

    if (registerCollider) {
      colliders.push({
        minX: x - w / 2,
        maxX: x + w / 2,
        minY: y,
        maxY: y + h,
        minZ: z - d / 2,
        maxZ: z + d / 2,
      });
    }
    return mesh;
  };

  // Helper: Composite Tactical Building (walls with doorway cutouts, pitched roof, trim, window shutters)
  const buildCompoundHouse = (
    cx: number,
    cz: number,
    w: number,
    d: number,
    h: number,
    wallMat: THREE.Material,
    doorSide: 'north' | 'south' | 'east' | 'west' = 'south'
  ) => {
    const baseY = groundHeightAt(cx, cz) - 0.35;
    const t = 0.45;
    const doorW = 2.6;

    // Foundation slab
    addSolidBox(group, cx, baseY, cz, w + 0.6, 0.45, d + 0.6, trimDarkMat, false, false);
    const floorY = baseY + 0.45;

    // North & South walls
    const addWallWithOptionalDoor = (side: 'north' | 'south' | 'east' | 'west') => {
      const hasDoor = side === doorSide;
      if (side === 'north' || side === 'south') {
        const wz = side === 'north' ? cz - d / 2 + t / 2 : cz + d / 2 - t / 2;
        if (hasDoor && w > doorW + 1.5) {
          const segW = (w - doorW) / 2;
          addSolidBox(group, cx - w / 2 + segW / 2, floorY, wz, segW, h, t, wallMat);
          addSolidBox(group, cx + w / 2 - segW / 2, floorY, wz, segW, h, t, wallMat);
          // Lintel above door
          addSolidBox(group, cx, floorY + 2.7, wz, doorW, h - 2.7, t, wallMat, false);
        } else {
          addSolidBox(group, cx, floorY, wz, w, h, t, wallMat);
        }
      } else {
        const wx = side === 'west' ? cx - w / 2 + t / 2 : cx + w / 2 - t / 2;
        if (hasDoor && d > doorW + 1.5) {
          const segD = (d - doorW) / 2;
          addSolidBox(group, wx, floorY, cz - d / 2 + segD / 2, t, h, segD, wallMat);
          addSolidBox(group, wx, floorY, cz + d / 2 - segD / 2, t, h, segD, wallMat);
          addSolidBox(group, wx, floorY + 2.7, cz, t, h - 2.7, doorW, wallMat, false);
        } else {
          addSolidBox(group, wx, floorY, cz, t, h, d, wallMat);
        }
      }
    };

    addWallWithOptionalDoor('north');
    addWallWithOptionalDoor('south');
    addWallWithOptionalDoor('east');
    addWallWithOptionalDoor('west');

    // Roof eaves + terracotta hipped roof
    addSolidBox(group, cx, floorY + h, cz, w + 1.1, 0.35, d + 1.1, trimDarkMat, false, true);
    const roofPeak = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.76, 2.7, 4),
      roofMat
    );
    roofPeak.position.set(cx, floorY + h + 1.65, cz);
    roofPeak.rotation.y = Math.PI / 4;
    roofPeak.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    roofPeak.castShadow = !isSoftwareGl;
    group.add(roofPeak);
    bulletMeshes.push(roofPeak);
  };

  // === LANDMARK 1: CLOCK TOWER (Iconic Centerpiece at 0, 0) ===
  {
    const baseY = groundHeightAt(0, -10) - 0.3;
    // Main Clock Tower Spire (composite 8-part monument)
    addSolidBox(group, 0, baseY, -10, 6.2, 13.5, 6.2, stuccoMat);
    addSolidBox(group, 0, baseY + 13.5, -10, 7.0, 0.65, 7.0, trimDarkMat, false);
    addSolidBox(group, 0, baseY + 14.15, -10, 5.2, 4.4, 5.2, warmWallMat, false);

    // 4 Luminous Clock Faces
    const clockMat = new THREE.MeshStandardMaterial({
      map: textures.clockFace,
      roughness: 0.35,
      metalness: 0.1,
    });
    const faceOffsets: [number, number, number][] = [
      [0, 2.66, 0],
      [0, -2.66, Math.PI],
      [2.66, 0, Math.PI / 2],
      [-2.66, 0, -Math.PI / 2],
    ];
    for (const [ox, oz, ry] of faceOffsets) {
      const face = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), clockMat);
      face.position.set(ox, baseY + 16.35, -10 + oz);
      face.rotation.y = ry;
      group.add(face);
    }

    // Spire Pyramid Roof
    const spireRoof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 5.6, 4), roofMat);
    spireRoof.position.set(0, baseY + 21.3, -10);
    spireRoof.rotation.y = Math.PI / 4;
    spireRoof.castShadow = !isSoftwareGl;
    group.add(spireRoof);

    // Flanking Clock Tower Manor buildings
    buildCompoundHouse(-16, -2, 11, 9, 4.4, stuccoMat, 'east');
    buildCompoundHouse(16, -2, 11, 9, 4.4, warmWallMat, 'west');
    // Central courtyard low tactical sandbag walls
    addSolidBox(group, -6, groundHeightAt(-6, 9) - 0.1, 9, 5.5, 1.25, 0.9, sandbagMat);
    addSolidBox(group, 6, groundHeightAt(6, 9) - 0.1, 9, 5.5, 1.25, 0.9, sandbagMat);
    addSolidBox(group, 0, groundHeightAt(0, 18) - 0.1, 18, 7.0, 1.3, 0.9, sandbagMat);
  }

  // === LANDMARK 2: PEAK (Hilltop Compound at 64, -48) ===
  {
    buildCompoundHouse(62, -52, 14, 10, 4.8, warmWallMat, 'south');
    buildCompoundHouse(74, -36, 9, 8, 4.2, stuccoMat, 'west');
    // Tactical Watchtower
    const wy = groundHeightAt(50, -40) - 0.2;
    for (const [px, pz] of [
      [-1.8, -1.8],
      [1.8, -1.8],
      [-1.8, 1.8],
      [1.8, 1.8],
    ]) {
      addSolidBox(group, 50 + px, wy, -40 + pz, 0.4, 5.6, 0.4, trimDarkMat);
    }
    addSolidBox(group, 50, wy + 5.4, -40, 4.4, 0.4, 4.4, crateMat, false);
    addSolidBox(group, 50, wy + 5.8, -42.0, 4.4, 1.1, 0.25, trimDarkMat, false);
    addSolidBox(group, 50, wy + 5.8, -38.0, 4.4, 1.1, 0.25, trimDarkMat, false);
  }

  // === LANDMARK 3: FACTORY (Industrial Yard at -68, -42) ===
  {
    buildCompoundHouse(-72, -46, 18, 12, 6.2, metalSlateMat, 'east');
    // Shipping Containers
    addSolidBox(group, -54, groundHeightAt(-54, -36) - 0.1, -36, 3.2, 3.0, 7.6, metalBlueMat);
    addSolidBox(group, -58, groundHeightAt(-58, -24) - 0.1, -24, 7.6, 3.0, 3.2, metalOrangeMat);
    // Twin Industrial Silos
    for (const sz of [-32, -24]) {
      const sx = -84;
      const sy = groundHeightAt(sx, sz) - 0.2;
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.1, 10.5, 14), metalSlateMat);
      silo.position.set(sx, sy + 5.25, sz);
      silo.castShadow = !isSoftwareGl;
      group.add(silo);
      bulletMeshes.push(silo);
      colliders.push({
        minX: sx - 3.1,
        maxX: sx + 3.1,
        minY: sy,
        maxY: sy + 10.5,
        minZ: sz - 3.1,
        maxZ: sz + 3.1,
      });
    }
  }

  // === LANDMARK 4: BIMASAKTI STRIP (Radio Tower + Bunkers at -56, 54) ===
  {
    buildCompoundHouse(-62, 58, 11, 8, 4.2, stuccoMat, 'north');
    buildCompoundHouse(-46, 52, 9, 8, 4.2, warmWallMat, 'west');
    // Tall Iconic Red/White Bimasakti Radio Tower
    const ry = groundHeightAt(-56, 40) - 0.2;
    addSolidBox(group, -56, ry, 40, 4.6, 1.4, 4.6, trimDarkMat);
    const towerMatRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45, metalness: 0.5 });
    const towerMatW = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45, metalness: 0.4 });
    for (let seg = 0; seg < 6; seg++) {
      const rTop = 1.9 - seg * 0.24;
      const rBot = 2.15 - seg * 0.24;
      const piece = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, 3.4, 4),
        seg % 2 === 0 ? towerMatRed : towerMatW
      );
      piece.position.set(-56, ry + 3.1 + seg * 3.4, 40);
      piece.rotation.y = Math.PI / 4;
      piece.castShadow = !isSoftwareGl;
      group.add(piece);
    }
  }

  // === LANDMARK 5: MILL & POCHINOK ===
  {
    buildCompoundHouse(66, 52, 14, 9, 4.8, metalOrangeMat, 'west');
    addSolidBox(group, 52, groundHeightAt(52, 46) - 0.1, 46, 3.2, 3.0, 7.2, metalBlueMat);
    buildCompoundHouse(4, 78, 11, 8.5, 4.2, stuccoMat, 'north');
    buildCompoundHouse(-12, 74, 8.5, 7.5, 4.0, warmWallMat, 'east');
  }

  // === SCATTERED TACTICAL COVER CRATES ===
  const cratePositions: [number, number][] = [
    [-26, 18], [26, 16], [28, -22], [-30, -18],
    [14, 42], [-18, 44], [42, 12], [-42, 8],
    [8, -36], [-16, -42], [44, -14], [-36, 32],
    [34, 42], [-28, -56], [36, -64], [82, 8],
  ];
  for (const [cx, cz] of cratePositions) {
    const cy = groundHeightAt(cx, cz) - 0.08;
    addSolidBox(group, cx, cy, cz, 2.2, 2.1, 2.2, crateMat);
    addSolidBox(group, cx + 2.35, cy, cz + 0.4, 1.5, 1.45, 1.5, crateMat);
  }

  // === EXPLOSIVE RED BARRELS (Shoot to Detonate!) ===
  const barrelSpots: [number, number][] = [
    [-8, 14], [10, 6], [-22, -4], [22, -10],
    [-58, -30], [56, -44], [-48, 46], [58, 50],
    [6, 66], [30, 26], [-32, 22], [18, -32],
  ];
  const barrelRedMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    metalness: 0.55,
    roughness: 0.35,
  });
  const barrelBandMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    metalness: 0.3,
    roughness: 0.45,
  });

  barrelSpots.forEach(([bx, bz], idx) => {
    const by = groundHeightAt(bx, bz);
    const bGroup = new THREE.Group();
    bGroup.position.set(bx, by, bz);

    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.32, 12), barrelRedMat);
    cyl.position.y = 0.66;
    cyl.castShadow = !isSoftwareGl;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.16, 12), barrelBandMat);
    band.position.y = 0.72;
    const rimTop = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 6, 12), trimDarkMat);
    rimTop.rotation.x = Math.PI / 2;
    rimTop.position.y = 1.31;

    const id = `barrel_${idx}`;
    cyl.userData = { barrelId: id };
    bGroup.add(cyl, band, rimTop);
    group.add(bGroup);
    bulletMeshes.push(cyl);

    barrels.push({
      id,
      mesh: bGroup,
      hitMesh: cyl,
      x: bx,
      y: by,
      z: bz,
      hp: 45,
      exploded: false,
    });
  });

  // === INSTANCED TROPICAL TREES & BOULDERS (High Performance, Grounded, Tinted) ===
  const treeCoords: [number, number, number][] = [];
  // Deterministic seeded pseudo-random placement avoiding buildings
  let seed = 421337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let i = 0; i < 165; i++) {
    const angle = rand() * Math.PI * 2;
    const rad = 22 + rand() * 88;
    const tx = Math.cos(angle) * rad;
    const tz = Math.sin(angle) * rad;
    const ty = groundHeightAt(tx, tz);
    if (ty < 0.7) continue;

    // Avoid overlapping buildings
    let blocked = false;
    for (const c of colliders) {
      if (tx > c.minX - 4 && tx < c.maxX + 4 && tz > c.minZ - 4 && tz < c.maxZ + 4) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    treeCoords.push([tx, ty, tz]);
  }

  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 4.6, 7);
  trunkGeo.translate(0, 2.3, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.92, metalness: 0.02 });
  const canopyGeo = new THREE.ConeGeometry(2.45, 4.2, 7);
  canopyGeo.translate(0, 5.8, 0);
  const canopyGeo2 = new THREE.ConeGeometry(1.9, 3.4, 7);
  canopyGeo2.translate(0, 7.6, 0);
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0.04 });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCoords.length);
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCoords.length);
  const canopy2Inst = new THREE.InstancedMesh(canopyGeo2, canopyMat, treeCoords.length);
  trunkInst.castShadow = !isSoftwareGl;
  canopyInst.castShadow = !isSoftwareGl;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  treeCoords.forEach(([tx, ty, tz], i) => {
    const s = 0.85 + rand() * 0.38;
    dummy.position.set(tx, ty - 0.1, tz);
    dummy.rotation.set((rand() - 0.5) * 0.08, rand() * Math.PI * 2, (rand() - 0.5) * 0.08);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    canopyInst.setMatrixAt(i, dummy.matrix);
    canopy2Inst.setMatrixAt(i, dummy.matrix);

    tint.setHSL(0.28 + (rand() - 0.5) * 0.06, 0.48, 0.25 + rand() * 0.12);
    canopyInst.setColorAt(i, tint);
    tint.offsetHSL(0.01, 0.04, 0.05);
    canopy2Inst.setColorAt(i, tint);

    colliders.push({
      minX: tx - 0.45,
      maxX: tx + 0.45,
      minY: ty,
      maxY: ty + 5,
      minZ: tz - 0.45,
      maxZ: tz + 0.45,
    });
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  canopy2Inst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  if (canopy2Inst.instanceColor) canopy2Inst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  canopy2Inst.computeBoundingSphere();
  group.add(trunkInst, canopyInst, canopy2Inst);

  // Instanced Coastal & Highland Boulders
  const rockCount = 55;
  const rockGeo = new THREE.DodecahedronGeometry(1.5, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0.05 });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.castShadow = !isSoftwareGl;
  rockInst.receiveShadow = !isSoftwareGl;

  for (let i = 0; i < rockCount; i++) {
    const angle = rand() * Math.PI * 2;
    const rad = i < 28 ? 92 + rand() * 24 : 24 + rand() * 68;
    const rx = Math.cos(angle) * rad;
    const rz = Math.sin(angle) * rad;
    const ry = groundHeightAt(rx, rz);
    const sx = 0.8 + rand() * 1.4;
    const sy = 0.65 + rand() * 0.95;
    const sz = 0.8 + rand() * 1.3;
    dummy.position.set(rx, ry + sy * 0.38, rz);
    dummy.rotation.set(rand() * 2, rand() * 3, rand() * 2);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
    tint.setHSL(0.08, 0.08, 0.36 + rand() * 0.14);
    rockInst.setColorAt(i, tint);

    if (rad < 105) {
      colliders.push({
        minX: rx - sx * 1.15,
        maxX: rx + sx * 1.15,
        minY: ry,
        maxY: ry + sy * 1.7,
        minZ: rz - sz * 1.15,
        maxZ: rz + sz * 1.15,
      });
    }
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  group.add(rockInst);

  // === SHRINKING ELECTRIC BLUE SAFE ZONE WALL ===
  const zoneGeo = new THREE.CylinderGeometry(1, 1, 95, 64, 1, true);
  const zoneMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const safeZoneWall = new THREE.Mesh(zoneGeo, zoneMat);
  safeZoneWall.position.y = 44;
  safeZoneWall.scale.set(130, 1, 130);
  safeZoneWall.renderOrder = 5;
  group.add(safeZoneWall);

  // Subtle white ground indicator ring for Next Safe Zone
  const nextRingGeo = new THREE.RingGeometry(0.992, 1.0, 64);
  nextRingGeo.rotateX(-Math.PI / 2);
  const nextZoneRing = new THREE.Mesh(
    nextRingGeo,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  nextZoneRing.position.y = 1.6;
  nextZoneRing.visible = false;
  group.add(nextZoneRing);

  return {
    group,
    colliders,
    bulletMeshes,
    barrels,
    oceanMesh,
    safeZoneWall,
    nextZoneRing,
    islandRadius: ISLAND_RADIUS,
  };
}
