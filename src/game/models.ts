import * as THREE from 'three';
import { CHARACTERS, WEAPONS, type CharacterDef, type CharacterId, type WeaponId } from './types';

export interface CharacterRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  headGroup: THREE.Group;
  weaponMount: THREE.Group;
  weaponAnimPivot: THREE.Group;
  muzzlePoint: THREE.Object3D;
  muzzleFlash: THREE.Mesh;
  vestMesh: THREE.Mesh;
  helmetMesh: THREE.Mesh;
  medkitMesh: THREE.Mesh;
  parachuteGroup: THREE.Group;
  headHitbox: THREE.Mesh;
  bodyHitbox: THREE.Mesh;
  currentWeaponId: WeaponId | null;
  currentWeaponMesh: THREE.Group | null;
  setWeapon: (weaponId: WeaponId | null) => void;
  setArmorVisual: (vestLevel: number, helmetLevel: number) => void;
}

export function createWeaponMesh(weaponId: WeaponId): THREE.Group {
  const def = WEAPONS[weaponId];
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: def.color,
    metalness: 0.72,
    roughness: 0.34,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.accentColor,
    metalness: 0.35,
    roughness: 0.55,
  });
  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x16181d,
    metalness: 0.85,
    roughness: 0.25,
  });

  if (weaponId === 'deagle') {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.34), bodyMat);
    slide.position.set(0, 0.04, -0.1);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.08), darkMetal);
    grip.position.set(0, -0.04, 0.02);
    grip.rotation.x = 0.22;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.12, 8), accentMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.045, -0.28);
    group.add(slide, grip, barrel);
    return group;
  }

  // Main receiver
  const receiverLen = weaponId === 'awm' ? 0.55 : weaponId === 'mp40' ? 0.34 : 0.42;
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.1, receiverLen), bodyMat);
  receiver.position.set(0, 0.02, -0.12);
  group.add(receiver);

  // Barrel
  const barrelLen = weaponId === 'awm' ? 0.62 : weaponId === 'm1887' ? 0.48 : weaponId === 'mp40' ? 0.24 : 0.38;
  if (weaponId === 'm1887') {
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, barrelLen, 8), darkMetal);
    b1.rotation.x = Math.PI / 2;
    b1.position.set(-0.02, 0.035, -0.44);
    const b2 = b1.clone();
    b2.position.x = 0.02;
    group.add(b1, b2);
  } else {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, barrelLen, 8), darkMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.035, -0.28 - barrelLen * 0.42);
    group.add(barrel);
  }

  // Handguard / Foregrip
  const guard = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.075, weaponId === 'mp40' ? 0.16 : 0.25),
    accentMat
  );
  guard.position.set(0, 0.015, -0.36);
  group.add(guard);

  // Stock
  const stock = new THREE.Mesh(
    new THREE.BoxGeometry(0.065, 0.11, 0.26),
    weaponId === 'ak47' || weaponId === 'm1887' ? accentMat : darkMetal
  );
  stock.position.set(0, -0.01, 0.19);
  group.add(stock);

  // Grip
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.13, 0.065), darkMetal);
  grip.position.set(0, -0.06, 0.02);
  grip.rotation.x = 0.25;
  group.add(grip);

  // Magazine
  if (weaponId !== 'm1887') {
    const magH = weaponId === 'mp40' ? 0.26 : weaponId === 'awm' ? 0.12 : 0.2;
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.045, magH, 0.075), darkMetal);
    mag.position.set(0, -0.09 - magH * 0.25, -0.17);
    if (weaponId === 'ak47') mag.rotation.x = -0.26;
    group.add(mag);
  }

  // Scope / Sight
  if (weaponId === 'awm') {
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.028, 0.32, 10), darkMetal);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.11, -0.14);
    const lens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.031, 0.031, 0.02, 10),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.45,
        metalness: 0.9,
        roughness: 0.1,
      })
    );
    lens.rotation.x = Math.PI / 2;
    lens.position.set(0, 0.11, -0.3);
    group.add(scope, lens);
  } else {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.14), accentMat);
    rail.position.set(0, 0.085, -0.1);
    group.add(rail);
  }

  return group;
}

export function createParachuteRig(): THREE.Group {
  const group = new THREE.Group();
  const canopyGroup = new THREE.Group();
  canopyGroup.position.y = 3.2;

  const panelCount = 7;
  const radius = 2.55;
  const panelMatA = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    roughness: 0.65,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const panelMatB = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.72,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });

  for (let i = 0; i < panelCount; i++) {
    const t = (i / (panelCount - 1) - 0.5) * 1.45;
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.16, 1.85),
      i % 2 === 0 ? panelMatA : panelMatB
    );
    panel.position.set(Math.sin(t) * radius * 0.86, Math.cos(t) * 0.9 - 0.6, 0);
    panel.rotation.z = -t * 0.72;
    canopyGroup.add(panel);
  }

  // Suspension cords
  const cordMat = new THREE.MeshBasicMaterial({ color: 0xe5e7eb });
  const anchors = [-2.1, -1.1, 1.1, 2.1];
  for (const ax of anchors) {
    for (const az of [-0.65, 0.65]) {
      const start = new THREE.Vector3(ax > 0 ? 0.25 : -0.25, 1.4, 0);
      const end = new THREE.Vector3(ax, 3.1, az);
      const dist = start.distanceTo(end);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, dist, 4), cordMat);
      cord.position.copy(start).lerp(end, 0.5);
      cord.lookAt(end);
      cord.rotateX(Math.PI / 2);
      group.add(cord);
    }
  }

  group.add(canopyGroup);
  group.visible = false;
  return group;
}

export function createCharacterModel(
  charInput: CharacterId | CharacterDef,
  contactShadowTex: THREE.Texture,
  entityId: string,
  isBot: boolean
): CharacterRig {
  const def = typeof charInput === 'string' ? CHARACTERS[charInput] : charInput;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const jacketMat = new THREE.MeshStandardMaterial({
    color: def.jacketColor,
    roughness: 0.62,
    metalness: 0.12,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.accentColor,
    roughness: 0.32,
    metalness: 0.55,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: def.pantsColor,
    roughness: 0.78,
    metalness: 0.05,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x171717,
    roughness: 0.5,
    metalness: 0.25,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: def.skinColor,
    roughness: 0.68,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: def.hairColor,
    roughness: 0.72,
    metalness: 0.1,
  });

  // Contact shadow grounded at y = 0.03
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.35, 1.35),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    })
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.03;
  root.add(shadowPlane);

  // Legs (pivoted at hip y = 0.88)
  const makeLeg = (xOff: number) => {
    const leg = new THREE.Group();
    leg.position.set(xOff, 0.88, 0);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.42, 0.23), pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;

    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.25), accentMat);
    kneePad.position.set(0, -0.44, -0.02);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.2), pantsMat);
    shin.position.y = -0.62;
    shin.castShadow = true;

    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.29), bootMat);
    boot.position.set(0, -0.79, -0.04);
    boot.castShadow = true;

    leg.add(thigh, kneePad, shin, boot);
    return leg;
  };

  const leftLeg = makeLeg(-0.15);
  const rightLeg = makeLeg(0.15);
  bodyGroup.add(leftLeg, rightLeg);

  // Pelvis & Tactical Belt
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.28), pantsMat);
  pelvis.position.y = 0.9;
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.53, 0.08, 0.31), accentMat);
  belt.position.y = 0.96;
  bodyGroup.add(pelvis, belt);

  // Torso jacket
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.56, 0.3), jacketMat);
  torso.position.y = 1.24;
  torso.castShadow = true;
  torso.receiveShadow = true;
  bodyGroup.add(torso);

  // Collar + Shoulder pads
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.09, 10), accentMat);
  collar.position.y = 1.54;
  const leftPauldron = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.28), accentMat);
  leftPauldron.position.set(-0.34, 1.46, 0);
  const rightPauldron = leftPauldron.clone();
  rightPauldron.position.x = 0.34;
  bodyGroup.add(collar, leftPauldron, rightPauldron);

  // Tactical Vest (visible when vestLevel > 0)
  const vestMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.44, 0.36),
    new THREE.MeshStandardMaterial({
      color: 0x334155,
      metalness: 0.45,
      roughness: 0.42,
    })
  );
  vestMesh.position.y = 1.24;
  vestMesh.visible = false;
  bodyGroup.add(vestMesh);

  // Tactical Backpack
  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.42, 0.18),
    new THREE.MeshStandardMaterial({
      color: 0x262930,
      roughness: 0.72,
      metalness: 0.18,
    })
  );
  pack.position.set(0, 1.25, 0.23);
  pack.castShadow = true;
  const packStripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.19), accentMat);
  packStripe.position.set(0, 1.33, 0.235);
  bodyGroup.add(pack, packStripe);

  // Head Group (y = 1.66)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.66, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.3, 0.28), skinMat);
  head.castShadow = true;
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.14, 0.31), hairMat);
  hair.position.set(0, 0.12, 0.01);
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.075, 0.06),
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      metalness: 0.88,
      roughness: 0.15,
    })
  );
  visor.position.set(0, 0.03, -0.14);

  // Tactical Helmet (visible when helmetLevel > 0)
  const helmetMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.215, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.5,
      roughness: 0.35,
    })
  );
  helmetMesh.position.set(0, 0.06, 0);
  helmetMesh.visible = false;

  headGroup.add(head, hair, visor, helmetMesh);
  bodyGroup.add(headGroup);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.34, 1.44, 0);
  const lUpper = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.42, 0.15), jacketMat);
  lUpper.position.set(0, -0.18, -0.06);
  lUpper.rotation.x = 0.65;
  const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), skinMat);
  lHand.position.set(0.06, -0.34, -0.28);
  leftArm.add(lUpper, lHand);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, 1.44, 0);
  const rUpper = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.42, 0.15), jacketMat);
  rUpper.position.set(0, -0.18, -0.08);
  rUpper.rotation.x = 0.85;
  const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), skinMat);
  rHand.position.set(-0.04, -0.3, -0.32);
  rightArm.add(rUpper, rHand);

  // Weapon Mount attached to right arm aiming forward (-Z)
  const weaponMount = new THREE.Group();
  weaponMount.position.set(-0.06, -0.26, -0.38);
  rightArm.add(weaponMount);

  const weaponAnimPivot = new THREE.Group();
  weaponMount.add(weaponAnimPivot);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.04, -0.74);
  weaponAnimPivot.add(muzzlePoint);

  const muzzleFlash = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.38, 6),
    new THREE.MeshBasicMaterial({
      color: 0xffd166,
      transparent: true,
      opacity: 0.94,
    })
  );
  muzzleFlash.rotation.x = -Math.PI / 2;
  muzzleFlash.position.copy(muzzlePoint.position);
  muzzleFlash.visible = false;
  weaponAnimPivot.add(muzzleFlash);

  // Medkit prop shown in hand when healing
  const medkitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.16, 0.2),
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x15803d,
      emissiveIntensity: 0.35,
      roughness: 0.4,
      metalness: 0.2,
    })
  );
  medkitMesh.position.set(-0.18, -0.22, -0.32);
  medkitMesh.visible = false;
  leftArm.add(medkitMesh);

  bodyGroup.add(leftArm, rightArm);

  // Parachute rig
  const parachuteGroup = createParachuteRig();
  root.add(parachuteGroup);

  // Dedicated invisible hitboxes for razor-accurate headshot vs body detection
  const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
  const headHitbox = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 8), hitboxMat);
  headHitbox.position.set(0, 1.68, 0);
  headHitbox.userData = { entityId, hitbox: 'head', isBot };

  const bodyHitbox = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.38, 0.62), hitboxMat);
  bodyHitbox.position.set(0, 0.78, 0);
  bodyHitbox.userData = { entityId, hitbox: 'body', isBot };

  bodyGroup.add(headHitbox, bodyHitbox);

  const rig: CharacterRig = {
    root,
    bodyGroup,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    headGroup,
    weaponMount,
    weaponAnimPivot,
    muzzlePoint,
    muzzleFlash,
    vestMesh,
    helmetMesh,
    medkitMesh,
    parachuteGroup,
    headHitbox,
    bodyHitbox,
    currentWeaponId: null,
    currentWeaponMesh: null,
    setWeapon(weaponId: WeaponId | null) {
      if (rig.currentWeaponMesh) {
        weaponAnimPivot.remove(rig.currentWeaponMesh);
        rig.currentWeaponMesh = null;
      }
      rig.currentWeaponId = weaponId;
      muzzleFlash.visible = false;
      if (weaponId) {
        const mesh = createWeaponMesh(weaponId);
        weaponAnimPivot.add(mesh);
        rig.currentWeaponMesh = mesh;
        const barrelOffset = weaponId === 'awm' ? -0.94 : weaponId === 'm1887' ? -0.72 : weaponId === 'mp40' ? -0.52 : weaponId === 'deagle' ? -0.36 : -0.74;
        muzzlePoint.position.set(0, 0.04, barrelOffset);
        muzzleFlash.position.copy(muzzlePoint.position);
      }
    },
    setArmorVisual(vestLevel: number, helmetLevel: number) {
      vestMesh.visible = vestLevel > 0;
      const vMat = vestMesh.material as THREE.MeshStandardMaterial;
      if (vestLevel === 1) vMat.color.setHex(0x475569);
      else if (vestLevel === 2) vMat.color.setHex(0x1d4ed8);
      else if (vestLevel >= 3) vMat.color.setHex(0xd97706);

      helmetMesh.visible = helmetLevel > 0;
      const hMat = helmetMesh.material as THREE.MeshStandardMaterial;
      if (helmetLevel === 1) hMat.color.setHex(0x3f6212);
      else if (helmetLevel === 2) hMat.color.setHex(0x1e3a8a);
      else if (helmetLevel >= 3) hMat.color.setHex(0xb45309);
    },
  };

  rig.setWeapon(null);
  return rig;
}

export function createGlooWallMesh(id: string): { group: THREE.Group; hitMesh: THREE.Mesh } {
  const group = new THREE.Group();

  // Arc centered at theta = Math.PI (-Z forward). Offset cylinder by +radius on Z so peak sits right at local (0, y, 0)
  // and curved wings hug back toward the player (+Z) while the convex shield faces OUTWARD toward enemies (-Z).
  const arcRadius = 2.65;
  const arcLen = 1.48;
  const thetaStart = Math.PI - arcLen / 2;

  const shieldGeo = new THREE.CylinderGeometry(
    arcRadius,
    arcRadius + 0.16,
    2.4,
    12,
    1,
    true,
    thetaStart,
    arcLen
  );
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0369a1,
    emissiveIntensity: 0.28,
    roughness: 0.2,
    metalness: 0.35,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const shield = new THREE.Mesh(shieldGeo, shieldMat);
  shield.position.set(0, 1.2, arcRadius);
  shield.castShadow = true;
  shield.receiveShadow = true;
  shield.userData = { glooId: id };

  // Matching curved metallic base anchor right along the ground edge of the shield
  const baseGeo = new THREE.CylinderGeometry(
    arcRadius + 0.2,
    arcRadius + 0.22,
    0.26,
    12,
    1,
    true,
    thetaStart,
    arcLen
  );
  const base = new THREE.Mesh(
    baseGeo,
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      metalness: 0.78,
      roughness: 0.3,
      side: THREE.DoubleSide,
    })
  );
  base.position.set(0, 0.13, arcRadius);

  // Subtle vertical structural ribs across the front shield
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    metalness: 0.5,
    roughness: 0.25,
  });
  for (const offset of [-0.45, 0, 0.45]) {
    const theta = Math.PI + offset;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.38, 0.11), ribMat);
    rib.position.set(
      Math.sin(theta) * (arcRadius + 0.04),
      1.2,
      arcRadius + Math.cos(theta) * (arcRadius + 0.04)
    );
    rib.rotation.y = offset;
    group.add(rib);
  }

  // Glowing top trim edge
  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(arcRadius + 0.02, arcRadius + 0.02, 0.13, 12, 1, true, thetaStart, arcLen),
    new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      side: THREE.DoubleSide,
    })
  );
  rim.position.set(0, 2.38, arcRadius);

  group.add(shield, base, rim);
  return { group, hitMesh: shield };
}

export function createCargoPlaneMesh(): THREE.Group {
  const group = new THREE.Group();
  const fuselageMat = new THREE.MeshStandardMaterial({
    color: 0x4b5563,
    metalness: 0.45,
    roughness: 0.45,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xf97316,
    metalness: 0.25,
    roughness: 0.5,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    metalness: 0.7,
    roughness: 0.3,
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 15, 10), fuselageMat);
  body.rotation.x = Math.PI / 2;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.2, 10), fuselageMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -9.1;
  const wings = new THREE.Mesh(new THREE.BoxGeometry(22, 0.45, 3.4), fuselageMat);
  wings.position.set(0, 0.6, -1.2);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(22.1, 0.48, 0.8), stripeMat);
  stripe.position.set(0, 0.62, -1.2);
  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.2, 3.0), stripeMat);
  tailFin.position.set(0, 2.5, 6.4);
  const tailWings = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.3, 1.8), fuselageMat);
  tailWings.position.set(0, 0.8, 6.8);

  // 4 turboprop engines
  for (const ex of [-6.8, -3.5, 3.5, 6.8]) {
    const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.48, 2.2, 8), darkMat);
    eng.rotation.x = Math.PI / 2;
    eng.position.set(ex, 0.3, -2.5);
    group.add(eng);
  }

  group.add(body, nose, wings, stripe, tailFin, tailWings);
  return group;
}
