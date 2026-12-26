import * as THREE from 'three';
import { CHARACTER_PRESETS, WEAPONS } from '@shared/constants';
import type { CharacterPresetId, CombatantState, WeaponId } from '@shared/types';

export class CharacterRig {
  public readonly root = new THREE.Group();
  private bodyPivot = new THREE.Group();
  private headGroup = new THREE.Group();
  private torsoMesh: THREE.Mesh;
  private vestMesh: THREE.Mesh;
  private helmetMesh: THREE.Mesh;
  private backpackMesh: THREE.Mesh;
  private leftArmPivot = new THREE.Group();
  private rightArmPivot = new THREE.Group();
  private leftLegPivot = new THREE.Group();
  private rightLegPivot = new THREE.Group();
  private weaponMount = new THREE.Group();
  private chuteGroup = new THREE.Group();
  private allyMarker: THREE.Mesh;
  private muzzleNode = new THREE.Object3D();

  private currentPreset: CharacterPresetId;
  private currentWeaponId: WeaponId | null = null;
  private primaryMat: THREE.MeshStandardMaterial;
  private secondaryMat: THREE.MeshStandardMaterial;
  private accentMat: THREE.MeshStandardMaterial;
  private skinMat: THREE.MeshStandardMaterial;
  private visorMat: THREE.MeshStandardMaterial;
  private animTime = 0;
  private recoilKick = 0;

  constructor(preset: CharacterPresetId) {
    this.currentPreset = preset;
    const p = CHARACTER_PRESETS[preset];

    this.primaryMat = new THREE.MeshStandardMaterial({ color: p.primaryColor, roughness: 0.55 });
    this.secondaryMat = new THREE.MeshStandardMaterial({ color: p.secondaryColor, roughness: 0.72 });
    this.accentMat = new THREE.MeshStandardMaterial({ color: p.accentColor, roughness: 0.4 });
    this.skinMat = new THREE.MeshStandardMaterial({ color: p.skinTone, roughness: 0.7 });
    this.visorMat = new THREE.MeshStandardMaterial({
      color: p.visorColor,
      emissive: p.visorColor,
      emissiveIntensity: 0.45,
      roughness: 0.25,
      metalness: 0.5,
    });

    this.root.add(this.bodyPivot);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.22, 0.72, 0.24);
    legGeo.translate(0, -0.36, 0);
    const bootGeo = new THREE.BoxGeometry(0.23, 0.16, 0.32);

    this.leftLegPivot.position.set(-0.16, 0.78, 0);
    const leftLeg = new THREE.Mesh(legGeo, this.secondaryMat);
    const leftBoot = new THREE.Mesh(bootGeo, this.accentMat);
    leftBoot.position.set(0, -0.68, 0.04);
    leftLeg.castShadow = true;
    this.leftLegPivot.add(leftLeg, leftBoot);

    this.rightLegPivot.position.set(0.16, 0.78, 0);
    const rightLeg = new THREE.Mesh(legGeo, this.secondaryMat);
    const rightBoot = new THREE.Mesh(bootGeo, this.accentMat);
    rightBoot.position.set(0, -0.68, 0.04);
    rightLeg.castShadow = true;
    this.rightLegPivot.add(rightLeg, rightBoot);

    // Torso
    this.torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.64, 0.3), this.primaryMat);
    this.torsoMesh.position.set(0, 1.1, 0);
    this.torsoMesh.castShadow = true;

    // Tactical Armor Vest (scales visible when armored)
    this.vestMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.59, 0.48, 0.35),
      new THREE.MeshStandardMaterial({ color: '#2b3440', roughness: 0.5, metalness: 0.35 })
    );
    this.vestMesh.position.set(0, 1.12, 0);
    this.vestMesh.visible = false;

    // Backpack
    this.backpackMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.48, 0.22),
      new THREE.MeshStandardMaterial({ color: '#38404d', roughness: 0.7 })
    );
    this.backpackMesh.position.set(0, 1.12, -0.25);
    this.backpackMesh.castShadow = true;

    // Head + hair + tactical visor
    this.headGroup.position.set(0, 1.46, 0);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), this.skinMat);
    head.position.y = 0.17;
    head.castShadow = true;
    const hair = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, 0.14, 0.35),
      new THREE.MeshStandardMaterial({ color: p.hairColor, roughness: 0.9 })
    );
    hair.position.set(0, 0.32, -0.02);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.08, 0.12), this.visorMat);
    visor.position.set(0, 0.21, 0.14);
    this.helmetMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.37, 0.18, 0.37),
      new THREE.MeshStandardMaterial({ color: '#2e3a4a', roughness: 0.45, metalness: 0.45 })
    );
    this.helmetMesh.position.set(0, 0.29, -0.01);
    this.helmetMesh.visible = false;
    this.headGroup.add(head, hair, visor, this.helmetMesh);

    // Arms
    const armGeo = new THREE.BoxGeometry(0.16, 0.56, 0.16);
    armGeo.translate(0, -0.22, 0);
    this.leftArmPivot.position.set(-0.36, 1.35, 0);
    const leftArm = new THREE.Mesh(armGeo, this.primaryMat);
    leftArm.castShadow = true;
    this.leftArmPivot.add(leftArm);

    this.rightArmPivot.position.set(0.36, 1.35, 0);
    const rightArm = new THREE.Mesh(armGeo, this.primaryMat);
    rightArm.castShadow = true;
    this.weaponMount.position.set(0, -0.44, 0.14);
    this.rightArmPivot.add(rightArm, this.weaponMount);

    // Parachute canopy (hidden on ground)
    const canopy = new THREE.Mesh(
      new THREE.BoxGeometry(3.4, 0.32, 1.6),
      new THREE.MeshStandardMaterial({ color: p.accentColor, roughness: 0.65 })
    );
    canopy.position.set(0, 3.15, -0.1);
    const wingL = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.28, 1.5),
      new THREE.MeshStandardMaterial({ color: p.primaryColor, roughness: 0.65 })
    );
    wingL.position.set(-2.0, 2.95, -0.1);
    wingL.rotation.z = 0.32;
    const wingR = wingL.clone();
    wingR.position.x = 2.0;
    wingR.rotation.z = -0.32;
    const cordMat = new THREE.LineBasicMaterial({ color: '#e6edf2' });
    const cordGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.22, 1.35, -0.1),
      new THREE.Vector3(-1.4, 3.0, -0.1),
      new THREE.Vector3(0.22, 1.35, -0.1),
      new THREE.Vector3(1.4, 3.0, -0.1),
    ]);
    const cords = new THREE.LineSegments(cordGeo, cordMat);
    this.chuteGroup.add(canopy, wingL, wingR, cords);
    this.chuteGroup.visible = false;

    // Teammate marker diamond
    this.allyMarker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 0),
      new THREE.MeshBasicMaterial({ color: '#39e8ff' })
    );
    this.allyMarker.position.set(0, 2.25, 0);
    this.allyMarker.visible = false;

    this.bodyPivot.add(
      this.leftLegPivot,
      this.rightLegPivot,
      this.torsoMesh,
      this.vestMesh,
      this.backpackMesh,
      this.headGroup,
      this.leftArmPivot,
      this.rightArmPivot,
      this.chuteGroup
    );
    this.root.add(this.allyMarker);
    this.setWeapon('astra_p9');
  }

  public setPreset(preset: CharacterPresetId) {
    if (this.currentPreset === preset) return;
    this.currentPreset = preset;
    const p = CHARACTER_PRESETS[preset];
    this.primaryMat.color.set(p.primaryColor);
    this.secondaryMat.color.set(p.secondaryColor);
    this.accentMat.color.set(p.accentColor);
    this.skinMat.color.set(p.skinTone);
    this.visorMat.color.set(p.visorColor);
    this.visorMat.emissive.set(p.visorColor);
  }

  public setWeapon(weaponId: WeaponId) {
    if (this.currentWeaponId === weaponId) return;
    this.currentWeaponId = weaponId;
    while (this.weaponMount.children.length > 0) {
      this.weaponMount.remove(this.weaponMount.children[0]);
    }
    const def = WEAPONS[weaponId];
    const bodyMat = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.42, metalness: 0.55 });
    const accMat = new THREE.MeshStandardMaterial({
      color: def.accent,
      emissive: def.accent,
      emissiveIntensity: 0.15,
      roughness: 0.35,
      metalness: 0.3,
    });

    const g = new THREE.Group();
    if (def.weaponClass === 'melee') {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.08, 0.85), bodyMat);
      blade.position.set(0, 0.04, 0.42);
      const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.12, 0.22), accMat);
      g.add(blade, hilt);
      this.muzzleNode.position.set(0, 0.05, 0.8);
    } else if (def.weaponClass === 'sniper') {
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, 1.35), bodyMat);
      stock.position.set(0, 0.04, 0.45);
      const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.36, 8), accMat);
      scope.rotation.x = Math.PI / 2;
      scope.position.set(0, 0.14, 0.25);
      g.add(stock, scope);
      this.muzzleNode.position.set(0, 0.05, 1.15);
    } else if (def.weaponClass === 'shotgun') {
      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.15, 0.92), bodyMat);
      receiver.position.set(0, 0.04, 0.34);
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.1, 0.28), accMat);
      pump.position.set(0, -0.02, 0.46);
      g.add(receiver, pump);
      this.muzzleNode.position.set(0, 0.04, 0.82);
    } else if (def.weaponClass === 'pistol') {
      const slide = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.11, 0.38), bodyMat);
      slide.position.set(0, 0.05, 0.18);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.1), accMat);
      grip.position.set(0, -0.06, 0.04);
      g.add(slide, grip);
      this.muzzleNode.position.set(0, 0.06, 0.38);
    } else {
      // AR / SMG
      const len = def.weaponClass === 'ar' ? 0.92 : 0.62;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.15, len), bodyMat);
      body.position.set(0, 0.04, len * 0.38);
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.1), accMat);
      mag.position.set(0, -0.09, 0.26);
      mag.rotation.x = 0.2;
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, len * 0.55), accMat);
      rail.position.set(0, 0.12, len * 0.3);
      g.add(body, mag, rail);
      this.muzzleNode.position.set(0, 0.04, len * 0.88);
    }

    g.add(this.muzzleNode);
    this.weaponMount.add(g);
  }

  public triggerRecoil() {
    this.recoilKick = 1.0;
  }

  public getMuzzleWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.muzzleNode.getWorldPosition(out);
  }

  public updateFromState(
    state: CombatantState,
    dt: number,
    isAlly: boolean,
    isLocal: boolean
  ) {
    this.setPreset(state.preset);
    const activeWeapon = state.slots[state.activeSlot]?.weaponId ?? 'talwar';
    this.setWeapon(activeWeapon);

    this.root.visible = state.pose !== 'aircraft' && (state.alive || state.pose === 'dead');
    this.root.position.set(state.pos.x, state.pos.y, state.pos.z);
    // Convention: yaw=0 faces +Z when sin/cos are (sin(yaw), cos(yaw))
    this.root.rotation.y = state.yaw;

    this.vestMesh.visible = state.armorLevel > 0 && state.armor > 0;
    this.helmetMesh.visible = state.helmetLevel > 0 && state.helmet > 0;
    this.allyMarker.visible = isAlly && !isLocal && state.alive;
    this.chuteGroup.visible = state.pose === 'parachute' && state.chuteOpen;

    // Brief emissive flash on hit
    const flash = state.hitFlash > 0 ? 0.65 * Math.min(1, state.hitFlash * 6) : 0;
    this.primaryMat.emissive.setHex(flash > 0 ? 0xff4b33 : 0x000000);
    this.primaryMat.emissiveIntensity = flash;

    this.recoilKick = Math.max(0, this.recoilKick - dt * 9);
    const hSpeed = Math.hypot(state.vel.x, state.vel.z);
    this.animTime += dt * (state.sprinting ? 13 : hSpeed > 0.6 ? 9 : 2.1);

    // Smooth procedural pose
    if (state.pose === 'dead') {
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, -Math.PI * 0.48, dt * 8);
      this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, 0.25, dt * 8);
      return;
    }

    this.bodyPivot.rotation.x = 0;
    this.bodyPivot.position.y = state.crouching ? -0.34 : 0;
    this.bodyPivot.rotation.z = 0;

    if (state.pose === 'parachute') {
      this.bodyPivot.rotation.x = state.chuteOpen ? 0.14 : 0.95;
      this.leftLegPivot.rotation.x = 0.2 + Math.sin(this.animTime) * 0.1;
      this.rightLegPivot.rotation.x = -0.15 + Math.cos(this.animTime) * 0.1;
      this.leftArmPivot.rotation.set(-2.3, 0, -0.35);
      this.rightArmPivot.rotation.set(-2.3, 0, 0.35);
      return;
    }

    const stride = state.pose === 'sprint' ? 0.95 : hSpeed > 0.5 ? 0.62 : 0;
    if (stride > 0) {
      this.leftLegPivot.rotation.x = Math.sin(this.animTime) * stride;
      this.rightLegPivot.rotation.x = -Math.sin(this.animTime) * stride;
      this.bodyPivot.position.y += Math.abs(Math.cos(this.animTime)) * (state.sprinting ? 0.08 : 0.04);
      this.bodyPivot.rotation.x = state.sprinting ? 0.12 : 0.04;
    } else {
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0, dt * 10);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, 0, dt * 10);
      this.bodyPivot.position.y += Math.sin(this.animTime) * 0.015;
    }

    // Aiming & weapon holding posture
    const aimPitch = Math.max(-0.9, Math.min(0.9, state.pitch));
    this.rightArmPivot.rotation.set(-1.35 + aimPitch + this.recoilKick * 0.24, -0.05, 0.04);
    this.leftArmPivot.rotation.set(-1.25 + aimPitch * 0.6, 0.42, -0.18);
    this.headGroup.rotation.x = aimPitch * 0.55;

    if (state.healing) {
      this.rightArmPivot.rotation.set(-0.9 + Math.sin(this.animTime * 2) * 0.2, -0.45, 0);
      this.leftArmPivot.rotation.set(-0.9 + Math.cos(this.animTime * 2) * 0.2, 0.45, 0);
    }

    if (this.allyMarker.visible) {
      this.allyMarker.rotation.y += dt * 2.5;
    }
  }

  public updateLobbyIdle(dt: number, time: number) {
    this.root.visible = true;
    this.bodyPivot.rotation.x = 0;
    this.bodyPivot.position.y = Math.sin(time * 2.0) * 0.025;
    this.leftLegPivot.rotation.x = 0.04;
    this.rightLegPivot.rotation.x = -0.04;
    this.rightArmPivot.rotation.set(-1.12, -0.24, 0.08);
    this.leftArmPivot.rotation.set(-0.95, 0.42, -0.14);
    this.headGroup.rotation.y = Math.sin(time * 0.7) * 0.12;
  }
}
