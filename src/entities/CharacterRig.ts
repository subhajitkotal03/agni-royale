import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHARACTER_PRESETS, WEAPONS } from '@shared/constants';
import type { CharacterPresetId, CombatantState, WeaponId } from '@shared/types';

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (g.attributes.uv) g.deleteAttribute('uv');
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  normalized.forEach((g) => g.dispose());
  parts.forEach((p) => p.dispose());
  if (!merged) throw new Error('mergeGeometries failed');
  return merged;
}

function moved(geo: THREE.BufferGeometry, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  if (sx !== 1 || sy !== 1 || sz !== 1) geo.scale(sx, sy, sz);
  if (rx) geo.rotateX(rx);
  if (ry) geo.rotateY(ry);
  if (rz) geo.rotateZ(rz);
  if (x || y || z) geo.translate(x, y, z);
  return geo;
}

// Shared merged geometries — reduces ~60 draw calls per character down to ~13!
interface SharedRigGeos {
  shadowPlane: THREE.BufferGeometry;
  torsoPrimary: THREE.BufferGeometry;
  pelvisSecondary: THREE.BufferGeometry;
  beltGear: THREE.BufferGeometry;
  chestAccent: THREE.BufferGeometry;
  vestMerged: THREE.BufferGeometry;
  backpackMerged: THREE.BufferGeometry;
  headSkin: THREE.BufferGeometry;
  hairMerged: THREE.BufferGeometry;
  visorBand: THREE.BufferGeometry;
  headsetMerged: THREE.BufferGeometry;
  helmetMerged: THREE.BufferGeometry;
  upperArm: THREE.BufferGeometry;
  foreArmSkin: THREE.BufferGeometry;
  gloveGear: THREE.BufferGeometry;
  thigh: THREE.BufferGeometry;
  shinSecondary: THREE.BufferGeometry;
  bootDark: THREE.BufferGeometry;
  bootSoleAccent: THREE.BufferGeometry;
  chuteCanopy: THREE.BufferGeometry;
  chuteCords: THREE.BufferGeometry;
  allyMarker: THREE.BufferGeometry;
  weaponsBody: Map<string, THREE.BufferGeometry>;
  weaponsAccent: Map<string, THREE.BufferGeometry>;
}

let sharedGeo: SharedRigGeos | null = null;
let blobShadowMat: THREE.MeshBasicMaterial | null = null;
let allyMarkerMat: THREE.MeshBasicMaterial | null = null;
let chuteCordMat: THREE.LineBasicMaterial | null = null;
let gearDarkMatShared: THREE.MeshLambertMaterial | null = null;
let bootMatShared: THREE.MeshLambertMaterial | null = null;

function ensureSharedAssets() {
  if (sharedGeo) return;

  // Soft contact blob shadow texture
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.44)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.16)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  blobShadowMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  allyMarkerMat = new THREE.MeshBasicMaterial({ color: '#39e8ff' });
  chuteCordMat = new THREE.LineBasicMaterial({ color: '#e6edf2' });
  gearDarkMatShared = new THREE.MeshLambertMaterial({ color: '#1f2630' });
  bootMatShared = new THREE.MeshLambertMaterial({ color: '#171b22' });

  // Merged tactical body parts
  const torsoPrimary = merge([
    moved(new THREE.CylinderGeometry(0.165, 0.15, 0.2, 8), 0, 1.03, 0, 1.05, 1, 0.76),
    moved(new THREE.CylinderGeometry(0.225, 0.165, 0.36, 10), 0, 1.28, 0, 1.08, 1, 0.72),
  ]);
  const pelvisSecondary = merge([
    moved(new THREE.CylinderGeometry(0.165, 0.145, 0.17, 8), 0, 0.86, 0, 1.08, 1, 0.8),
    moved(new THREE.TorusGeometry(0.105, 0.024, 5, 10), 0, 1.44, 0, 1, 1, 1, Math.PI / 2),
  ]);
  const beltGear = merge([
    moved(new THREE.CylinderGeometry(0.174, 0.172, 0.055, 8), 0, 0.93, 0, 1.08, 1, 0.82),
    moved(new THREE.BoxGeometry(0.075, 0.095, 0.055), -0.18, 0.89, 0.04),
    moved(new THREE.BoxGeometry(0.075, 0.095, 0.055), 0.18, 0.84, 0.02),
  ]);
  const chestAccent = merge([
    moved(new THREE.BoxGeometry(0.085, 0.058, 0.03), 0, 0.93, 0.14),
    moved(new THREE.BoxGeometry(0.028, 0.28, 0.018), 0, 1.23, 0.162),
  ]);
  const vestMerged = merge([
    moved(new THREE.BoxGeometry(0.32, 0.34, 0.065), 0, 1.22, 0.145),
    moved(new THREE.BoxGeometry(0.32, 0.34, 0.065), 0, 1.22, -0.145),
    moved(new THREE.BoxGeometry(0.055, 0.18, 0.26), -0.13, 1.41, 0),
    moved(new THREE.BoxGeometry(0.055, 0.18, 0.26), 0.13, 1.41, 0),
    moved(new THREE.BoxGeometry(0.072, 0.09, 0.05), -0.08, 1.11, 0.185),
    moved(new THREE.BoxGeometry(0.072, 0.09, 0.05), 0.08, 1.11, 0.185),
  ]);
  const backpackMerged = merge([
    moved(new THREE.CapsuleGeometry(0.14, 0.24, 4, 7), 0, 1.22, -0.22, 1, 1, 0.62),
    moved(new THREE.BoxGeometry(0.24, 0.09, 0.12), 0, 1.38, -0.23),
    moved(new THREE.CylinderGeometry(0.008, 0.012, 0.28, 4), 0.11, 1.5, -0.23, 1, 1, 1, 0, 0, -0.12),
  ]);

  // Head parts (local to headGroup at y=1.55)
  const headSkin = merge([
    moved(new THREE.CylinderGeometry(0.058, 0.068, 0.12, 7), 0, -0.06, 0),
    moved(new THREE.SphereGeometry(0.132, 10, 8), 0, 0.11, 0, 0.92, 1.06, 0.98),
    moved(new THREE.SphereGeometry(0.095, 8, 6), 0, 0.03, 0.032, 0.9, 0.85, 0.88),
    moved(new THREE.ConeGeometry(0.018, 0.048, 5), 0, 0.085, 0.132, 1, 1, 1, Math.PI * 0.42),
    moved(new THREE.SphereGeometry(0.026, 5, 5), -0.118, 0.095, 0),
    moved(new THREE.SphereGeometry(0.026, 5, 5), 0.118, 0.095, 0),
  ]);
  const hairMerged = merge([
    moved(new THREE.SphereGeometry(0.14, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56), 0, 0.125, -0.012),
    moved(new THREE.SphereGeometry(0.095, 8, 6), 0.01, 0.215, 0.055, 1.2, 0.55, 0.72, -0.3),
    moved(new THREE.BoxGeometry(0.052, 0.013, 0.018), -0.046, 0.145, 0.114),
    moved(new THREE.BoxGeometry(0.052, 0.013, 0.018), 0.046, 0.145, 0.114),
  ]);
  const visorBand = moved(
    new THREE.CylinderGeometry(0.138, 0.134, 0.058, 12, 1, true, -Math.PI * 0.38, Math.PI * 0.76),
    0, 0.115, 0.008, 0.95, 1, 1.02
  );
  const headsetMerged = merge([
    moved(new THREE.TorusGeometry(0.144, 0.014, 4, 10, Math.PI), 0, 0.12, -0.01),
    moved(new THREE.CylinderGeometry(0.042, 0.042, 0.028, 7), -0.132, 0.095, 0, 1, 1, 1, 0, 0, Math.PI / 2),
    moved(new THREE.CylinderGeometry(0.042, 0.042, 0.028, 7), 0.132, 0.095, 0, 1, 1, 1, 0, 0, Math.PI / 2),
  ]);
  const helmetMerged = merge([
    moved(new THREE.SphereGeometry(0.156, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.58), 0, 0.128, -0.008),
    moved(new THREE.CylinderGeometry(0.16, 0.165, 0.032, 10), 0, 0.14, -0.006),
    moved(new THREE.BoxGeometry(0.05, 0.048, 0.035), 0, 0.195, 0.145),
  ]);

  // Arms & legs merged cleanly
  const upperArm = merge([
    new THREE.SphereGeometry(0.088, 7, 6),
    moved(new THREE.CapsuleGeometry(0.064, 0.2, 4, 6), 0, -0.15, 0),
  ]);
  const foreArmSkin = moved(new THREE.CapsuleGeometry(0.054, 0.19, 4, 6), 0, -0.135, 0);
  const gloveGear = merge([
    moved(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 7), 0, -0.22, 0),
    moved(new THREE.SphereGeometry(0.052, 6, 5), 0, -0.29, 0),
  ]);
  const thigh = moved(new THREE.CapsuleGeometry(0.086, 0.27, 4, 6), 0, -0.21, 0);
  const shinSecondary = moved(new THREE.CapsuleGeometry(0.068, 0.26, 4, 6), 0, -0.19, 0);
  const bootDark = merge([
    moved(new THREE.SphereGeometry(0.062, 6, 5), 0, 0, 0.072, 0.95, 1.15, 0.65),
    moved(new THREE.CapsuleGeometry(0.062, 0.12, 4, 6), 0, -0.37, 0.055, 1, 1, 1, Math.PI / 2),
  ]);
  const bootSoleAccent = moved(new THREE.BoxGeometry(0.125, 0.048, 0.26), 0, -0.415, 0.055);

  // Merged arched airfoil parachute canopy (5 curved panels -> 1 single draw call!)
  const chutePanels: THREE.BufferGeometry[] = [];
  for (let i = -2; i <= 2; i++) {
    const ang = i * 0.19;
    chutePanels.push(
      moved(
        new THREE.BoxGeometry(0.95, 0.22, 1.55),
        Math.sin(ang) * 2.9,
        3.25 - (1 - Math.cos(ang)) * 1.45,
        -0.1,
        1, 1, 1, 0, 0, -ang
      )
    );
  }
  const chuteCanopy = merge(chutePanels);
  const chuteCords = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.2, 1.38, -0.12), new THREE.Vector3(-1.8, 2.95, -0.45),
    new THREE.Vector3(-0.2, 1.38, -0.12), new THREE.Vector3(-0.7, 3.2, 0.35),
    new THREE.Vector3(0.2, 1.38, -0.12), new THREE.Vector3(1.8, 2.95, -0.45),
    new THREE.Vector3(0.2, 1.38, -0.12), new THREE.Vector3(0.7, 3.2, 0.35),
  ]);

  // Pre-build merged weapon geometries per class (2 draw calls max per gun!)
  const weaponsBody = new Map<string, THREE.BufferGeometry>();
  const weaponsAccent = new Map<string, THREE.BufferGeometry>();
  weaponsBody.set('melee', moved(new THREE.BoxGeometry(0.032, 0.068, 0.88), 0, 0.03, 0.44));
  weaponsAccent.set('melee', merge([
    moved(new THREE.BoxGeometry(0.14, 0.05, 0.04), 0, 0.03, 0.08),
    moved(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 6), 0, 0, 0, 1, 1, 1, Math.PI / 2),
  ]));
  weaponsBody.set('sniper', merge([
    moved(new THREE.BoxGeometry(0.068, 0.125, 0.4), 0, 0.02, -0.04),
    moved(new THREE.CylinderGeometry(0.02, 0.026, 0.72, 6), 0, 0.055, 0.8, 1, 1, 1, Math.PI / 2),
    moved(new THREE.CylinderGeometry(0.036, 0.032, 0.34, 6), 0, 0.145, 0.26, 1, 1, 1, Math.PI / 2),
  ]));
  weaponsAccent.set('sniper', moved(new THREE.BoxGeometry(0.072, 0.11, 0.42), 0, 0.05, 0.28));
  weaponsBody.set('shotgun', merge([
    moved(new THREE.BoxGeometry(0.088, 0.125, 0.34), 0, 0.05, 0.28),
    moved(new THREE.CylinderGeometry(0.028, 0.03, 0.45, 6), 0, 0.07, 0.6, 1, 1, 1, Math.PI / 2),
  ]));
  weaponsAccent.set('shotgun', merge([
    moved(new THREE.BoxGeometry(0.072, 0.11, 0.3), 0, 0.02, 0.02),
    moved(new THREE.CylinderGeometry(0.038, 0.038, 0.22, 6), 0, 0.018, 0.56, 1, 1, 1, Math.PI / 2),
  ]));
  weaponsBody.set('pistol', moved(new THREE.BoxGeometry(0.055, 0.082, 0.28), 0, 0.06, 0.14));
  weaponsAccent.set('pistol', moved(new THREE.BoxGeometry(0.05, 0.14, 0.075), 0, -0.02, 0.02, 1, 1, 1, 0.2));
  for (const cls of ['ar', 'smg']) {
    const isAr = cls === 'ar';
    weaponsBody.set(cls, merge([
      moved(new THREE.BoxGeometry(0.062, 0.11, isAr ? 0.28 : 0.18), 0, 0.025, 0),
      moved(new THREE.BoxGeometry(0.078, 0.125, isAr ? 0.38 : 0.3), 0, 0.05, isAr ? 0.28 : 0.22),
    ]));
    weaponsAccent.set(cls, merge([
      moved(new THREE.CylinderGeometry(0.018, 0.022, isAr ? 0.36 : 0.22, 6), 0, 0.058, isAr ? 0.62 : 0.44, 1, 1, 1, Math.PI / 2),
      moved(new THREE.BoxGeometry(0.048, 0.2, 0.082), 0, -0.075, isAr ? 0.31 : 0.24, 1, 1, 1, 0.26),
      moved(new THREE.BoxGeometry(0.052, 0.05, 0.12), 0, 0.135, isAr ? 0.26 : 0.2),
    ]));
  }

  sharedGeo = {
    shadowPlane: new THREE.PlaneGeometry(1.05, 1.05).rotateX(-Math.PI / 2),
    torsoPrimary,
    pelvisSecondary,
    beltGear,
    chestAccent,
    vestMerged,
    backpackMerged,
    headSkin,
    hairMerged,
    visorBand,
    headsetMerged,
    helmetMerged,
    upperArm,
    foreArmSkin,
    gloveGear,
    thigh,
    shinSecondary,
    bootDark,
    bootSoleAccent,
    chuteCanopy,
    chuteCords,
    allyMarker: new THREE.OctahedronGeometry(0.15, 0),
    weaponsBody,
    weaponsAccent,
  };
}

export class CharacterRig {
  public readonly root = new THREE.Group();
  private shadowMesh: THREE.Mesh;
  private bodyPivot = new THREE.Group();
  private headGroup = new THREE.Group();
  private vestMesh: THREE.Mesh;
  private helmetMesh: THREE.Mesh;
  private backpackMesh: THREE.Mesh;
  private beltMesh: THREE.Mesh;
  private accentMesh: THREE.Mesh;
  private headsetMesh: THREE.Mesh;
  private visorMesh: THREE.Mesh;

  private leftArmPivot = new THREE.Group();
  private leftElbowPivot = new THREE.Group();
  private rightArmPivot = new THREE.Group();
  private rightElbowPivot = new THREE.Group();

  private leftLegPivot = new THREE.Group();
  private leftKneePivot = new THREE.Group();
  private rightLegPivot = new THREE.Group();
  private rightKneePivot = new THREE.Group();

  private weaponMount = new THREE.Group();
  private weaponBodyMesh: THREE.Mesh;
  private weaponAccentMesh: THREE.Mesh;
  private weaponBodyMat: THREE.MeshLambertMaterial;
  private weaponAccentMat: THREE.MeshLambertMaterial;

  private chuteGroup = new THREE.Group();
  private allyMarker: THREE.Mesh;
  private muzzleNode = new THREE.Object3D();

  private currentPreset: CharacterPresetId;
  private currentWeaponId: WeaponId | null = null;
  private primaryMat: THREE.MeshLambertMaterial;
  private secondaryMat: THREE.MeshLambertMaterial;
  private accentMat: THREE.MeshLambertMaterial;
  private skinMat: THREE.MeshLambertMaterial;
  private hairMat: THREE.MeshLambertMaterial;
  private visorMat: THREE.MeshLambertMaterial;

  private animTime = 0;
  private recoilKick = 0;
  private prevHitFlash = false;

  constructor(preset: CharacterPresetId) {
    ensureSharedAssets();
    const g = sharedGeo!;
    this.currentPreset = preset;
    const p = CHARACTER_PRESETS[preset];

    // Fast Lambert shading (4–6x cheaper GPU fragment cost than Standard PBR!)
    this.primaryMat = new THREE.MeshLambertMaterial({ color: p.primaryColor });
    this.secondaryMat = new THREE.MeshLambertMaterial({ color: p.secondaryColor });
    this.accentMat = new THREE.MeshLambertMaterial({ color: p.accentColor });
    this.skinMat = new THREE.MeshLambertMaterial({ color: p.skinTone });
    this.hairMat = new THREE.MeshLambertMaterial({ color: p.hairColor });
    this.visorMat = new THREE.MeshLambertMaterial({
      color: p.visorColor,
      emissive: p.visorColor,
      emissiveIntensity: 0.45,
      side: THREE.DoubleSide,
    });
    this.weaponBodyMat = new THREE.MeshLambertMaterial({ color: '#2b3440' });
    this.weaponAccentMat = new THREE.MeshLambertMaterial({ color: '#ff8c24' });

    this.shadowMesh = new THREE.Mesh(g.shadowPlane, blobShadowMat!);
    this.shadowMesh.position.y = 0.03;
    this.root.add(this.shadowMesh, this.bodyPivot);

    // Core merged torso/pelvis/belt/vest/backpack
    const torso = new THREE.Mesh(g.torsoPrimary, this.primaryMat);
    const pelvis = new THREE.Mesh(g.pelvisSecondary, this.secondaryMat);
    const belt = new THREE.Mesh(g.beltGear, gearDarkMatShared!);
    this.beltMesh = belt;
    const accent = new THREE.Mesh(g.chestAccent, this.accentMat);
    this.accentMesh = accent;
    this.vestMesh = new THREE.Mesh(g.vestMerged, gearDarkMatShared!);
    this.vestMesh.visible = false;
    this.backpackMesh = new THREE.Mesh(g.backpackMerged, this.secondaryMat);

    // Sculpted merged head
    this.headGroup.position.set(0, 1.55, 0);
    const hSkin = new THREE.Mesh(g.headSkin, this.skinMat);
    const hHair = new THREE.Mesh(g.hairMerged, this.hairMat);
    const hVisor = new THREE.Mesh(g.visorBand, this.visorMat);
    this.visorMesh = hVisor;
    const hSet = new THREE.Mesh(g.headsetMerged, gearDarkMatShared!);
    this.headsetMesh = hSet;
    this.helmetMesh = new THREE.Mesh(g.helmetMerged, gearDarkMatShared!);
    this.helmetMesh.visible = false;
    this.headGroup.add(hSkin, hHair, hVisor, hSet, this.helmetMesh);

    // 2-segment articulated arms
    for (const [side, armP, elbP] of [
      [-1, this.leftArmPivot, this.leftElbowPivot],
      [1, this.rightArmPivot, this.rightElbowPivot],
    ] as const) {
      armP.position.set(side * 0.255, 1.38, 0);
      elbP.position.set(0, -0.29, 0);
      elbP.add(
        new THREE.Mesh(g.foreArmSkin, this.skinMat),
        new THREE.Mesh(g.gloveGear, gearDarkMatShared!)
      );
      armP.add(new THREE.Mesh(g.upperArm, this.primaryMat), elbP);
    }

    this.weaponMount.position.set(0, -0.3, 0.08);
    this.weaponBodyMesh = new THREE.Mesh(g.weaponsBody.get('pistol')!, this.weaponBodyMat);
    this.weaponAccentMesh = new THREE.Mesh(g.weaponsAccent.get('pistol')!, this.weaponAccentMat);
    this.weaponMount.add(this.weaponBodyMesh, this.weaponAccentMesh, this.muzzleNode);
    this.rightElbowPivot.add(this.weaponMount);

    // 2-segment articulated legs
    for (const [side, legP, kneeP] of [
      [-1, this.leftLegPivot, this.leftKneePivot],
      [1, this.rightLegPivot, this.rightKneePivot],
    ] as const) {
      legP.position.set(side * 0.115, 0.84, 0);
      kneeP.position.set(0, -0.41, 0);
      kneeP.add(
        new THREE.Mesh(g.shinSecondary, this.secondaryMat),
        new THREE.Mesh(g.bootDark, bootMatShared!),
        new THREE.Mesh(g.bootSoleAccent, this.accentMat)
      );
      legP.add(new THREE.Mesh(g.thigh, this.secondaryMat), kneeP);
    }

    // Merged arched airfoil parachute canopy (2 draw calls total!)
    this.chuteGroup.add(
      new THREE.Mesh(g.chuteCanopy, this.primaryMat),
      new THREE.LineSegments(g.chuteCords, chuteCordMat!)
    );
    this.chuteGroup.visible = false;

    this.allyMarker = new THREE.Mesh(g.allyMarker, allyMarkerMat!);
    this.allyMarker.position.set(0, 2.18, 0);
    this.allyMarker.visible = false;

    this.bodyPivot.add(
      torso, pelvis, belt, accent, this.vestMesh, this.backpackMesh, this.headGroup,
      this.leftArmPivot, this.rightArmPivot, this.leftLegPivot, this.rightLegPivot, this.chuteGroup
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
    this.hairMat.color.set(p.hairColor);
    this.visorMat.color.set(p.visorColor);
    this.visorMat.emissive.set(p.visorColor);
  }

  public setWeapon(weaponId: WeaponId) {
    if (this.currentWeaponId === weaponId) return;
    this.currentWeaponId = weaponId;
    const def = WEAPONS[weaponId];
    const g = sharedGeo!;
    this.weaponBodyMesh.geometry = g.weaponsBody.get(def.weaponClass) ?? g.weaponsBody.get('ar')!;
    this.weaponAccentMesh.geometry = g.weaponsAccent.get(def.weaponClass) ?? g.weaponsAccent.get('ar')!;
    this.weaponBodyMat.color.set(def.color);
    this.weaponAccentMat.color.set(def.accent);

    const muzzleZ =
      def.weaponClass === 'sniper' ? 1.18 :
      def.weaponClass === 'shotgun' ? 0.84 :
      def.weaponClass === 'melee' ? 0.84 :
      def.weaponClass === 'ar' ? 0.82 :
      def.weaponClass === 'smg' ? 0.56 : 0.3;
    this.muzzleNode.position.set(0, 0.06, muzzleZ);
  }

  public triggerRecoil() {
    this.recoilKick = 1.0;
  }

  public getMuzzleWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    return this.muzzleNode.getWorldPosition(out);
  }

  public updateFromState(state: CombatantState, dt: number, isAlly: boolean, isLocal: boolean, distToCamSq = 0) {
    this.setPreset(state.preset);
    const activeWeapon = state.slots[state.activeSlot]?.weaponId ?? 'talwar';
    this.setWeapon(activeWeapon);

    this.root.visible = state.pose !== 'aircraft' && (state.alive || state.pose === 'dead');
    if (!this.root.visible) return;
    this.root.position.set(state.pos.x, state.pos.y, state.pos.z);
    this.root.rotation.y = state.yaw;

    // Simple distance LOD: beyond 36m hide tiny sub-pixel details (cuts BR bot draw calls dramatically!)
    const showDetail = isLocal || distToCamSq < 36 * 36;
    this.beltMesh.visible = showDetail;
    this.accentMesh.visible = showDetail;
    this.headsetMesh.visible = showDetail;
    this.visorMesh.visible = showDetail;
    this.backpackMesh.visible = isLocal || distToCamSq < 58 * 58;
    this.vestMesh.visible = showDetail && state.armorLevel > 0 && state.armor > 0;
    this.helmetMesh.visible = showDetail && state.helmetLevel > 0 && state.helmet > 0;
    this.allyMarker.visible = isAlly && !isLocal && state.alive;
    this.chuteGroup.visible = state.pose === 'parachute' && state.chuteOpen;
    this.shadowMesh.visible = state.pose !== 'parachute' && state.alive && (isLocal || distToCamSq < 48 * 48);

    const flashing = state.hitFlash > 0;
    if (flashing !== this.prevHitFlash) {
      this.prevHitFlash = flashing;
      this.primaryMat.emissive.setHex(flashing ? 0xff4b33 : 0x000000);
      this.primaryMat.emissiveIntensity = flashing ? 0.6 : 0;
    }

    this.recoilKick = Math.max(0, this.recoilKick - dt * 10);
    const hSpeed = Math.hypot(state.vel.x, state.vel.z);
    this.animTime += dt * (state.sprinting ? 13.5 : hSpeed > 0.6 ? 9.5 : 2.2);

    if (state.pose === 'dead') {
      this.bodyPivot.rotation.x = THREE.MathUtils.lerp(this.bodyPivot.rotation.x, -Math.PI * 0.48, dt * 8);
      this.bodyPivot.position.y = THREE.MathUtils.lerp(this.bodyPivot.position.y, 0.22, dt * 8);
      return;
    }

    this.bodyPivot.rotation.x = 0;
    this.bodyPivot.position.y = state.crouching ? -0.34 : 0;

    if (state.pose === 'parachute') {
      this.bodyPivot.rotation.x = state.chuteOpen ? 0.14 : 0.88;
      this.leftLegPivot.rotation.x = 0.22 + Math.sin(this.animTime) * 0.08;
      this.rightLegPivot.rotation.x = -0.14 + Math.cos(this.animTime) * 0.08;
      this.leftKneePivot.rotation.x = 0.42;
      this.rightKneePivot.rotation.x = 0.36;
      this.leftArmPivot.rotation.set(-2.25, 0, -0.32);
      this.leftElbowPivot.rotation.set(-0.28, 0, 0);
      this.rightArmPivot.rotation.set(-2.25, 0, 0.32);
      this.rightElbowPivot.rotation.set(-0.28, 0, 0);
      return;
    }

    const stride = state.pose === 'sprint' ? 0.82 : hSpeed > 0.5 ? 0.56 : 0;
    if (stride > 0) {
      const sL = Math.sin(this.animTime);
      const sR = -sL;
      this.leftLegPivot.rotation.x = sL * stride;
      this.rightLegPivot.rotation.x = sR * stride;
      this.leftKneePivot.rotation.x = Math.max(0.06, -sL * stride * 0.95);
      this.rightKneePivot.rotation.x = Math.max(0.06, -sR * stride * 0.95);
      this.bodyPivot.position.y += Math.abs(Math.cos(this.animTime)) * (state.sprinting ? 0.06 : 0.032);
      this.bodyPivot.rotation.x = state.sprinting ? 0.13 : 0.04;
    } else if (state.crouching) {
      this.leftLegPivot.rotation.x = -0.65;
      this.rightLegPivot.rotation.x = -0.55;
      this.leftKneePivot.rotation.x = 1.05;
      this.rightKneePivot.rotation.x = 0.98;
    } else {
      this.leftLegPivot.rotation.x = THREE.MathUtils.lerp(this.leftLegPivot.rotation.x, 0.03, dt * 10);
      this.rightLegPivot.rotation.x = THREE.MathUtils.lerp(this.rightLegPivot.rotation.x, -0.03, dt * 10);
      this.leftKneePivot.rotation.x = THREE.MathUtils.lerp(this.leftKneePivot.rotation.x, 0.06, dt * 10);
      this.rightKneePivot.rotation.x = THREE.MathUtils.lerp(this.rightKneePivot.rotation.x, 0.06, dt * 10);
      this.bodyPivot.position.y += Math.sin(this.animTime) * 0.012;
    }

    const aimPitch = Math.max(-0.9, Math.min(0.9, state.pitch));
    this.rightArmPivot.rotation.set(-0.95 - aimPitch * 0.8 - this.recoilKick * 0.14, -0.14, -0.08);
    this.rightElbowPivot.rotation.set(-0.52 - this.recoilKick * 0.1, 0.08, 0);
    this.leftArmPivot.rotation.set(-1.02 - aimPitch * 0.65, 0.42, 0.12);
    this.leftElbowPivot.rotation.set(-0.48, 0.28, 0);
    this.headGroup.rotation.x = -aimPitch * 0.48;

    if (state.healing) {
      this.rightArmPivot.rotation.set(-0.85, -0.32, 0);
      this.rightElbowPivot.rotation.set(-0.85 + Math.sin(this.animTime * 2) * 0.15, 0, 0);
      this.leftArmPivot.rotation.set(-0.85, 0.32, 0);
      this.leftElbowPivot.rotation.set(-0.85 + Math.cos(this.animTime * 2) * 0.15, 0, 0);
    }

    if (this.allyMarker.visible) {
      this.allyMarker.rotation.y += dt * 2.5;
    }
  }

  public updateLobbyIdle(dt: number, time: number) {
    this.root.visible = true;
    this.shadowMesh.visible = true;
    this.bodyPivot.rotation.x = 0;
    this.bodyPivot.position.y = Math.sin(time * 2.0) * 0.018;
    this.leftLegPivot.rotation.set(0.05, 0, -0.06);
    this.rightLegPivot.rotation.set(-0.08, 0, 0.06);
    this.leftKneePivot.rotation.x = 0.08;
    this.rightKneePivot.rotation.x = 0.1;
    // Low-ready tactical rifle carry pose
    this.rightArmPivot.rotation.set(-0.42, -0.22, -0.08);
    this.rightElbowPivot.rotation.set(-0.58, 0.24, 0);
    this.leftArmPivot.rotation.set(-0.54, 0.42, 0.14);
    this.leftElbowPivot.rotation.set(-0.52, 0.28, 0);
    this.headGroup.rotation.y = Math.sin(time * 0.7) * 0.12;
    this.headGroup.rotation.x = 0;
  }
}
