import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHARACTER_PRESETS, WEAPONS } from '@shared/constants';
import type { CharacterPresetId, CombatantState, WeaponId } from '@shared/types';
import { getCharacterTextures } from './CharacterTextures';

function mergeNoUv(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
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

function createLathe(points: Array<[number, number]>, segs = 12): THREE.LatheGeometry {
  return new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segs);
}

function damp(current: number, target: number, rate: number, dt: number): number {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-rate * dt));
}

interface SharedRigGeos {
  shadowPlane: THREE.BufferGeometry;
  torsoSculpted: THREE.BufferGeometry;
  pelvisSculpted: THREE.BufferGeometry;
  neckSculpted: THREE.BufferGeometry;
  headSphere: THREE.BufferGeometry;
  hairSculpted: THREE.BufferGeometry;
  beltGear: THREE.BufferGeometry;
  vestMerged: THREE.BufferGeometry;
  backpackMerged: THREE.BufferGeometry;
  visorBand: THREE.BufferGeometry;
  headsetMerged: THREE.BufferGeometry;
  helmetMerged: THREE.BufferGeometry;
  upperArm: THREE.BufferGeometry;
  foreArmSkin: THREE.BufferGeometry;
  gloveGear: THREE.BufferGeometry;
  thighSculpted: THREE.BufferGeometry;
  shinSculpted: THREE.BufferGeometry;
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
let gearDarkMatShared: THREE.MeshPhongMaterial | null = null;
let bootMatShared: THREE.MeshPhongMaterial | null = null;

function ensureSharedAssets() {
  if (sharedGeo) return;

  // Soft contact blob shadow
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(0,0,0,0.48)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.2)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);

  blobShadowMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false });
  allyMarkerMat = new THREE.MeshBasicMaterial({ color: '#39e8ff' });
  chuteCordMat = new THREE.LineBasicMaterial({ color: '#e6edf2' });
  // Fast Blinn-Phong specular glint for leather/tactical gear/boots
  gearDarkMatShared = new THREE.MeshPhongMaterial({ color: '#202732', specular: '#4f5d70', shininess: 22 });
  bootMatShared = new THREE.MeshPhongMaterial({ color: '#171b22', specular: '#586270', shininess: 30 });

  // Organic V-taper athletic torso with UVs preserved for painted jacket fabric!
  const torsoSculpted = createLathe(
    [
      [0.145, 0.0],   // waist hem
      [0.155, 0.08],  // abs
      [0.178, 0.22],  // ribcage
      [0.215, 0.36],  // upper chest/lats
      [0.222, 0.44],  // broad shoulders
      [0.145, 0.51],  // trapezius slope
      [0.078, 0.54],  // collar neck hole
    ],
    14
  );
  torsoSculpted.scale(1.04, 1.0, 0.68);
  torsoSculpted.translate(0, 0.94, 0);

  // Sculpted hips / pelvis
  const pelvisSculpted = createLathe(
    [
      [0.142, 0.0],
      [0.168, 0.08],
      [0.162, 0.16],
      [0.145, 0.19],
    ],
    12
  );
  pelvisSculpted.scale(1.08, 1.0, 0.78);
  pelvisSculpted.translate(0, 0.77, 0);

  // Tapered athletic neck
  const neckSculpted = moved(new THREE.CylinderGeometry(0.056, 0.068, 0.12, 9), 0, -0.055, 0);

  // Rounded human head sphere with u=0.5 (+X) rotated -90° around Y cleanly to +Z (front face!)
  const headSphere = new THREE.SphereGeometry(0.132, 16, 14);
  headSphere.scale(0.92, 1.07, 0.98);
  headSphere.rotateY(-Math.PI / 2);
  headSphere.translate(0, 0.105, 0);

  // Hair cap with volume & front quiff (UV preserved for strand texture)
  const hairSculpted = new THREE.SphereGeometry(0.141, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
  hairSculpted.scale(0.94, 1.08, 1.02);
  hairSculpted.rotateX(-0.18);
  hairSculpted.translate(0, 0.125, -0.012);

  // Tactical belt, buckle, thigh holster & scarf collar merged
  const beltGear = mergeNoUv([
    moved(new THREE.CylinderGeometry(0.172, 0.17, 0.052, 12), 0, 0.93, 0, 1.08, 1, 0.8),
    moved(new THREE.BoxGeometry(0.072, 0.054, 0.03), 0, 0.93, 0.142),
    moved(new THREE.BoxGeometry(0.075, 0.095, 0.055), -0.18, 0.89, 0.04),
    moved(new THREE.BoxGeometry(0.078, 0.12, 0.06), 0.185, 0.82, 0.02),
    moved(new THREE.TorusGeometry(0.098, 0.028, 6, 12), 0, 1.46, 0, 1.05, 0.85, 1.0, Math.PI / 2),
  ]);

  // Tactical plate-carrier vest with shoulder straps & magazine pouches
  const vestMerged = mergeNoUv([
    moved(new THREE.BoxGeometry(0.3, 0.31, 0.055), 0, 1.24, 0.14),
    moved(new THREE.BoxGeometry(0.3, 0.31, 0.055), 0, 1.24, -0.14),
    moved(new THREE.BoxGeometry(0.055, 0.16, 0.25), -0.125, 1.41, 0),
    moved(new THREE.BoxGeometry(0.055, 0.16, 0.25), 0.125, 1.41, 0),
    moved(new THREE.BoxGeometry(0.068, 0.088, 0.048), -0.075, 1.13, 0.176),
    moved(new THREE.BoxGeometry(0.068, 0.088, 0.048), 0, 1.13, 0.178),
    moved(new THREE.BoxGeometry(0.068, 0.088, 0.048), 0.075, 1.13, 0.176),
  ]);

  const backpackMerged = mergeNoUv([
    moved(new THREE.CapsuleGeometry(0.135, 0.23, 5, 8), 0, 1.22, -0.21, 1.0, 1.0, 0.62),
    moved(new THREE.BoxGeometry(0.23, 0.085, 0.12), 0, 1.37, -0.22),
    moved(new THREE.CylinderGeometry(0.008, 0.012, 0.28, 5), 0.11, 1.5, -0.22, 1, 1, 1, 0, 0, -0.12),
  ]);

  // Sleek translucent tactical sunglasses (lets painted eyes shine right through!)
  const visorBand = moved(
    new THREE.CylinderGeometry(0.138, 0.134, 0.046, 14, 1, true, -Math.PI * 0.34, Math.PI * 0.68),
    0, 0.118, 0.012, 0.94, 1, 1.02
  );

  const headsetMerged = mergeNoUv([
    moved(new THREE.TorusGeometry(0.145, 0.013, 5, 12, Math.PI), 0, 0.12, -0.01),
    moved(new THREE.CylinderGeometry(0.04, 0.04, 0.028, 8), -0.132, 0.095, 0, 1, 1, 1, 0, 0, Math.PI / 2),
    moved(new THREE.CylinderGeometry(0.04, 0.04, 0.028, 8), 0.132, 0.095, 0, 1, 1, 1, 0, 0, Math.PI / 2),
    // Subtle mic boom
    moved(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 5), -0.09, 0.055, 0.07, 1, 1, 1, 0.6, 0, -1.1),
  ]);

  const helmetMerged = mergeNoUv([
    moved(new THREE.SphereGeometry(0.156, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), 0, 0.128, -0.008),
    moved(new THREE.CylinderGeometry(0.16, 0.166, 0.03, 12), 0, 0.14, -0.006),
    moved(new THREE.BoxGeometry(0.048, 0.046, 0.034), 0, 0.195, 0.145),
  ]);

  // Organic Lathe-sculpted upper arm & forearm with natural muscle taper
  const upperArm = createLathe(
    [
      [0.048, -0.29], // elbow
      [0.06, -0.16],  // bicep/tricep
      [0.072, -0.04], // upper arm
      [0.082, 0.03],  // rounded deltoid
      [0.042, 0.08],  // shoulder cap
    ],
    9
  );
  const foreArmSkin = createLathe(
    [
      [0.036, -0.25], // wrist
      [0.046, -0.12], // mid forearm
      [0.054, -0.02], // elbow muscle
      [0.044, 0.02],
    ],
    9
  );
  const gloveGear = mergeNoUv([
    moved(new THREE.CylinderGeometry(0.048, 0.044, 0.055, 8), 0, -0.23, 0),
    moved(new THREE.SphereGeometry(0.048, 8, 6), 0, -0.29, 0, 0.92, 1.1, 1.05),
  ]);

  // Organic Lathe-sculpted thigh & calf with real leg curvature!
  const thighSculpted = createLathe(
    [
      [0.062, -0.41], // knee
      [0.076, -0.28], // lower quad
      [0.094, -0.12], // upper quad
      [0.098, 0.02],  // hip joint
      [0.065, 0.07],
    ],
    10
  );
  const shinSculpted = createLathe(
    [
      [0.048, -0.35], // ankle
      [0.056, -0.22], // lower shin
      [0.072, -0.1],  // calf muscle!
      [0.064, 0.02],  // knee joint
    ],
    10
  );
  const bootDark = mergeNoUv([
    moved(new THREE.SphereGeometry(0.06, 7, 6), 0, 0, 0.068, 0.92, 1.12, 0.62),
    moved(new THREE.CapsuleGeometry(0.058, 0.12, 5, 7), 0, -0.37, 0.055, 1, 1, 1, Math.PI / 2),
  ]);
  const bootSoleAccent = moved(new THREE.BoxGeometry(0.118, 0.044, 0.25), 0, -0.415, 0.055);

  // Merged arched airfoil parachute canopy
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
  const chuteCanopy = mergeNoUv(chutePanels);
  const chuteCords = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-0.2, 1.38, -0.12), new THREE.Vector3(-1.8, 2.95, -0.45),
    new THREE.Vector3(-0.2, 1.38, -0.12), new THREE.Vector3(-0.7, 3.2, 0.35),
    new THREE.Vector3(0.2, 1.38, -0.12), new THREE.Vector3(1.8, 2.95, -0.45),
    new THREE.Vector3(0.2, 1.38, -0.12), new THREE.Vector3(0.7, 3.2, 0.35),
  ]);

  // Merged contoured weapon silhouettes per class
  const weaponsBody = new Map<string, THREE.BufferGeometry>();
  const weaponsAccent = new Map<string, THREE.BufferGeometry>();
  weaponsBody.set('melee', moved(new THREE.BoxGeometry(0.03, 0.064, 0.88), 0, 0.03, 0.44));
  weaponsAccent.set('melee', mergeNoUv([
    moved(new THREE.BoxGeometry(0.14, 0.05, 0.04), 0, 0.03, 0.08),
    moved(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 6), 0, 0, 0, 1, 1, 1, Math.PI / 2),
  ]));
  weaponsBody.set('sniper', mergeNoUv([
    moved(new THREE.BoxGeometry(0.066, 0.125, 0.4), 0, 0.02, -0.04),
    moved(new THREE.CylinderGeometry(0.018, 0.024, 0.72, 7), 0, 0.055, 0.8, 1, 1, 1, Math.PI / 2),
    moved(new THREE.CylinderGeometry(0.035, 0.031, 0.34, 7), 0, 0.145, 0.26, 1, 1, 1, Math.PI / 2),
  ]));
  weaponsAccent.set('sniper', moved(new THREE.BoxGeometry(0.07, 0.11, 0.42), 0, 0.05, 0.28));
  weaponsBody.set('shotgun', mergeNoUv([
    moved(new THREE.BoxGeometry(0.084, 0.12, 0.34), 0, 0.05, 0.28),
    moved(new THREE.CylinderGeometry(0.026, 0.028, 0.45, 7), 0, 0.07, 0.6, 1, 1, 1, Math.PI / 2),
  ]));
  weaponsAccent.set('shotgun', mergeNoUv([
    moved(new THREE.BoxGeometry(0.07, 0.11, 0.3), 0, 0.02, 0.02),
    moved(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 7), 0, 0.018, 0.56, 1, 1, 1, Math.PI / 2),
  ]));
  weaponsBody.set('pistol', moved(new THREE.BoxGeometry(0.052, 0.08, 0.28), 0, 0.06, 0.14));
  weaponsAccent.set('pistol', moved(new THREE.BoxGeometry(0.048, 0.14, 0.072), 0, -0.02, 0.02, 1, 1, 1, 0.2));
  for (const cls of ['ar', 'smg']) {
    const isAr = cls === 'ar';
    weaponsBody.set(cls, mergeNoUv([
      moved(new THREE.BoxGeometry(0.06, 0.11, isAr ? 0.28 : 0.18), 0, 0.025, 0),
      moved(new THREE.BoxGeometry(0.074, 0.12, isAr ? 0.38 : 0.3), 0, 0.05, isAr ? 0.28 : 0.22),
    ]));
    weaponsAccent.set(cls, mergeNoUv([
      moved(new THREE.CylinderGeometry(0.017, 0.021, isAr ? 0.36 : 0.22, 7), 0, 0.058, isAr ? 0.62 : 0.44, 1, 1, 1, Math.PI / 2),
      moved(new THREE.BoxGeometry(0.046, 0.2, 0.08), 0, -0.075, isAr ? 0.31 : 0.24, 1, 1, 1, 0.26),
      moved(new THREE.BoxGeometry(0.05, 0.048, 0.12), 0, 0.135, isAr ? 0.26 : 0.2),
    ]));
  }

  sharedGeo = {
    shadowPlane: new THREE.PlaneGeometry(1.08, 1.08).rotateX(-Math.PI / 2),
    torsoSculpted,
    pelvisSculpted,
    neckSculpted,
    headSphere,
    hairSculpted,
    beltGear,
    vestMerged,
    backpackMerged,
    visorBand,
    headsetMerged,
    helmetMerged,
    upperArm,
    foreArmSkin,
    gloveGear,
    thighSculpted,
    shinSculpted,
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
  private upperPivot = new THREE.Group();
  private headGroup = new THREE.Group();
  private vestMesh: THREE.Mesh;
  private helmetMesh: THREE.Mesh;
  private backpackMesh: THREE.Mesh;
  private beltMesh: THREE.Mesh;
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
  private weaponBodyMat: THREE.MeshPhongMaterial;
  private weaponAccentMat: THREE.MeshPhongMaterial;

  private chuteGroup = new THREE.Group();
  private allyMarker: THREE.Mesh;
  private muzzleNode = new THREE.Object3D();

  private currentPreset: CharacterPresetId;
  private currentWeaponId: WeaponId | null = null;
  private jacketMat: THREE.MeshLambertMaterial;
  private pantsMat: THREE.MeshLambertMaterial;
  private primarySolidMat: THREE.MeshLambertMaterial;
  private accentMat: THREE.MeshPhongMaterial;
  private skinMat: THREE.MeshLambertMaterial;
  private faceMat: THREE.MeshLambertMaterial;
  private hairMat: THREE.MeshLambertMaterial;
  private visorMat: THREE.MeshPhongMaterial;

  private animTime = 0;
  private strideBlend = 0;
  private recoilKick = 0;
  private prevHitFlash = false;

  constructor(preset: CharacterPresetId) {
    ensureSharedAssets();
    const g = sharedGeo!;
    this.currentPreset = preset;
    const p = CHARACTER_PRESETS[preset];
    const texs = getCharacterTextures(preset);

    this.jacketMat = new THREE.MeshLambertMaterial({ map: texs.jacket });
    this.pantsMat = new THREE.MeshLambertMaterial({ map: texs.pants });
    this.primarySolidMat = new THREE.MeshLambertMaterial({ color: p.primaryColor });
    this.accentMat = new THREE.MeshPhongMaterial({ color: p.accentColor, specular: '#ffffff', shininess: 35 });
    this.skinMat = new THREE.MeshLambertMaterial({ color: p.skinTone });
    this.faceMat = new THREE.MeshLambertMaterial({ map: texs.face });
    this.hairMat = new THREE.MeshLambertMaterial({ map: texs.hair });
    this.visorMat = new THREE.MeshPhongMaterial({
      color: p.visorColor,
      emissive: p.visorColor,
      emissiveIntensity: 0.3,
      specular: '#ffffff',
      shininess: 110,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    });
    this.weaponBodyMat = new THREE.MeshPhongMaterial({ color: '#2b3440', specular: '#7f8c9c', shininess: 55 });
    this.weaponAccentMat = new THREE.MeshPhongMaterial({ color: '#ff8c24', specular: '#ffd699', shininess: 40 });

    this.shadowMesh = new THREE.Mesh(g.shadowPlane, blobShadowMat!);
    this.shadowMesh.position.y = 0.03;
    this.root.add(this.shadowMesh, this.bodyPivot);

    // Lower pelvis stays rooted while upper torso counter-twists naturally when running!
    const pelvis = new THREE.Mesh(g.pelvisSculpted, this.pantsMat);
    const belt = new THREE.Mesh(g.beltGear, gearDarkMatShared!);
    this.beltMesh = belt;
    this.upperPivot.position.set(0, 0.0, 0);

    const torso = new THREE.Mesh(g.torsoSculpted, this.jacketMat);
    this.vestMesh = new THREE.Mesh(g.vestMerged, gearDarkMatShared!);
    this.vestMesh.visible = false;
    this.backpackMesh = new THREE.Mesh(g.backpackMerged, gearDarkMatShared!);

    // Sculpted head with painted expressive eyes/brows/nose/lips + translucent tinted shades!
    this.headGroup.position.set(0, 1.54, 0);
    const neck = new THREE.Mesh(g.neckSculpted, this.skinMat);
    const headMesh = new THREE.Mesh(g.headSphere, this.faceMat);
    const hairMesh = new THREE.Mesh(g.hairSculpted, this.hairMat);
    this.visorMesh = new THREE.Mesh(g.visorBand, this.visorMat);
    this.headsetMesh = new THREE.Mesh(g.headsetMerged, gearDarkMatShared!);
    this.helmetMesh = new THREE.Mesh(g.helmetMerged, gearDarkMatShared!);
    this.helmetMesh.visible = false;
    this.headGroup.add(neck, headMesh, hairMesh, this.visorMesh, this.headsetMesh, this.helmetMesh);

    // 2-segment organic articulated arms
    for (const [side, armP, elbP] of [
      [-1, this.leftArmPivot, this.leftElbowPivot],
      [1, this.rightArmPivot, this.rightElbowPivot],
    ] as const) {
      armP.position.set(side * 0.245, 1.38, 0);
      elbP.position.set(0, -0.28, 0);
      elbP.add(
        new THREE.Mesh(g.foreArmSkin, this.skinMat),
        new THREE.Mesh(g.gloveGear, gearDarkMatShared!)
      );
      armP.add(new THREE.Mesh(g.upperArm, this.primarySolidMat), elbP);
    }

    this.weaponMount.position.set(0, -0.29, 0.08);
    this.weaponBodyMesh = new THREE.Mesh(g.weaponsBody.get('pistol')!, this.weaponBodyMat);
    this.weaponAccentMesh = new THREE.Mesh(g.weaponsAccent.get('pistol')!, this.weaponAccentMat);
    this.weaponMount.add(this.weaponBodyMesh, this.weaponAccentMesh, this.muzzleNode);
    this.rightElbowPivot.add(this.weaponMount);

    // 2-segment organic articulated legs
    for (const [side, legP, kneeP] of [
      [-1, this.leftLegPivot, this.leftKneePivot],
      [1, this.rightLegPivot, this.rightKneePivot],
    ] as const) {
      legP.position.set(side * 0.112, 0.84, 0);
      kneeP.position.set(0, -0.41, 0);
      kneeP.add(
        new THREE.Mesh(g.shinSculpted, this.pantsMat),
        new THREE.Mesh(g.bootDark, bootMatShared!),
        new THREE.Mesh(g.bootSoleAccent, this.accentMat)
      );
      legP.add(new THREE.Mesh(g.thighSculpted, this.pantsMat), kneeP);
    }

    this.chuteGroup.add(
      new THREE.Mesh(g.chuteCanopy, this.primarySolidMat),
      new THREE.LineSegments(g.chuteCords, chuteCordMat!)
    );
    this.chuteGroup.visible = false;

    this.allyMarker = new THREE.Mesh(g.allyMarker, allyMarkerMat!);
    this.allyMarker.position.set(0, 2.18, 0);
    this.allyMarker.visible = false;

    this.upperPivot.add(torso, this.vestMesh, this.backpackMesh, this.headGroup, this.leftArmPivot, this.rightArmPivot, this.chuteGroup);
    this.bodyPivot.add(pelvis, belt, this.upperPivot, this.leftLegPivot, this.rightLegPivot);
    this.root.add(this.allyMarker);
    this.setWeapon('astra_p9');
  }

  public setPreset(preset: CharacterPresetId) {
    if (this.currentPreset === preset) return;
    this.currentPreset = preset;
    const p = CHARACTER_PRESETS[preset];
    const texs = getCharacterTextures(preset);
    this.jacketMat.map = texs.jacket;
    this.jacketMat.needsUpdate = true;
    this.pantsMat.map = texs.pants;
    this.pantsMat.needsUpdate = true;
    this.faceMat.map = texs.face;
    this.faceMat.needsUpdate = true;
    this.hairMat.map = texs.hair;
    this.hairMat.needsUpdate = true;
    this.primarySolidMat.color.set(p.primaryColor);
    this.accentMat.color.set(p.accentColor);
    this.skinMat.color.set(p.skinTone);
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

    // Distance LOD: hide tiny sub-pixel details beyond 36m
    const showDetail = isLocal || distToCamSq < 36 * 36;
    this.beltMesh.visible = showDetail;
    this.headsetMesh.visible = showDetail;
    this.visorMesh.visible = showDetail;
    this.backpackMesh.visible = isLocal || distToCamSq < 60 * 60;
    this.vestMesh.visible = showDetail && state.armorLevel > 0 && state.armor > 0;
    this.helmetMesh.visible = showDetail && state.helmetLevel > 0 && state.helmet > 0;
    this.allyMarker.visible = isAlly && !isLocal && state.alive;
    this.chuteGroup.visible = state.pose === 'parachute' && state.chuteOpen;
    this.shadowMesh.visible = state.pose !== 'parachute' && state.alive && (isLocal || distToCamSq < 50 * 50);

    const flashing = state.hitFlash > 0;
    if (flashing !== this.prevHitFlash) {
      this.prevHitFlash = flashing;
      const hex = flashing ? 0xff4b33 : 0x000000;
      const intensity = flashing ? 0.52 : 0;
      this.jacketMat.emissive.setHex(hex);
      this.jacketMat.emissiveIntensity = intensity;
      this.primarySolidMat.emissive.setHex(hex);
      this.primarySolidMat.emissiveIntensity = intensity;
    }

    this.recoilKick = damp(this.recoilKick, 0, 14, dt);
    const hSpeed = Math.hypot(state.vel.x, state.vel.z);
    this.animTime += dt * (state.sprinting ? 13.5 : hSpeed > 0.6 ? 9.5 : 2.1);

    if (state.pose === 'dead') {
      this.bodyPivot.rotation.x = damp(this.bodyPivot.rotation.x, -Math.PI * 0.48, 8, dt);
      this.bodyPivot.position.y = damp(this.bodyPivot.position.y, 0.22, 8, dt);
      return;
    }

    const targetStride = state.pose === 'sprint' ? 0.85 : hSpeed > 0.5 ? 0.56 : 0;
    this.strideBlend = damp(this.strideBlend, targetStride, 12, dt);

    const baseBobY = state.crouching ? -0.34 : 0;
    if (state.pose === 'parachute') {
      this.bodyPivot.rotation.x = damp(this.bodyPivot.rotation.x, state.chuteOpen ? 0.14 : 0.88, 7, dt);
      this.upperPivot.rotation.y = damp(this.upperPivot.rotation.y, 0, 8, dt);
      this.leftLegPivot.rotation.x = damp(this.leftLegPivot.rotation.x, 0.22 + Math.sin(this.animTime) * 0.08, 8, dt);
      this.rightLegPivot.rotation.x = damp(this.rightLegPivot.rotation.x, -0.14 + Math.cos(this.animTime) * 0.08, 8, dt);
      this.leftKneePivot.rotation.x = damp(this.leftKneePivot.rotation.x, 0.42, 8, dt);
      this.rightKneePivot.rotation.x = damp(this.rightKneePivot.rotation.x, 0.36, 8, dt);
      this.leftArmPivot.rotation.set(-2.25, 0, -0.32);
      this.leftElbowPivot.rotation.set(-0.28, 0, 0);
      this.rightArmPivot.rotation.set(-2.25, 0, 0.32);
      this.rightElbowPivot.rotation.set(-0.28, 0, 0);
      return;
    }

    const sL = Math.sin(this.animTime);
    const sR = -sL;
    if (state.crouching && this.strideBlend < 0.15) {
      this.leftLegPivot.rotation.x = damp(this.leftLegPivot.rotation.x, -0.65, 14, dt);
      this.rightLegPivot.rotation.x = damp(this.rightLegPivot.rotation.x, -0.55, 14, dt);
      this.leftKneePivot.rotation.x = damp(this.leftKneePivot.rotation.x, 1.05, 14, dt);
      this.rightKneePivot.rotation.x = damp(this.rightKneePivot.rotation.x, 0.98, 14, dt);
      this.bodyPivot.rotation.x = damp(this.bodyPivot.rotation.x, 0.08, 12, dt);
      this.upperPivot.rotation.y = damp(this.upperPivot.rotation.y, 0, 12, dt);
    } else {
      const targetLL = sL * this.strideBlend + (1 - Math.min(1, this.strideBlend)) * 0.03;
      const targetRL = sR * this.strideBlend - (1 - Math.min(1, this.strideBlend)) * 0.03;
      this.leftLegPivot.rotation.x = damp(this.leftLegPivot.rotation.x, targetLL, 16, dt);
      this.rightLegPivot.rotation.x = damp(this.rightLegPivot.rotation.x, targetRL, 16, dt);
      this.leftKneePivot.rotation.x = damp(this.leftKneePivot.rotation.x, Math.max(0.06, -sL * this.strideBlend * 0.98), 16, dt);
      this.rightKneePivot.rotation.x = damp(this.rightKneePivot.rotation.x, Math.max(0.06, -sR * this.strideBlend * 0.98), 16, dt);
      const bob = Math.abs(Math.cos(this.animTime)) * (this.strideBlend * 0.055) + Math.sin(this.animTime) * (1 - Math.min(1, this.strideBlend)) * 0.01;
      this.bodyPivot.position.y = damp(this.bodyPivot.position.y, baseBobY + bob, 18, dt);
      this.bodyPivot.rotation.x = damp(this.bodyPivot.rotation.x, state.sprinting ? 0.13 : this.strideBlend * 0.05, 12, dt);
      // Natural athletic upper-torso counter-twist while running!
      this.upperPivot.rotation.y = damp(this.upperPivot.rotation.y, -sL * this.strideBlend * 0.14, 14, dt);
    }

    const aimPitch = Math.max(-0.9, Math.min(0.9, state.pitch));
    this.rightArmPivot.rotation.set(-0.95 - aimPitch * 0.8 - this.recoilKick * 0.14, -0.14, -0.08);
    this.rightElbowPivot.rotation.set(-0.52 - this.recoilKick * 0.1, 0.08, 0);
    this.leftArmPivot.rotation.set(-1.02 - aimPitch * 0.65, 0.42, 0.12);
    this.leftElbowPivot.rotation.set(-0.48, 0.28, 0);
    this.headGroup.rotation.x = damp(this.headGroup.rotation.x, -aimPitch * 0.48, 16, dt);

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
    this.bodyPivot.position.y = Math.sin(time * 2.1) * 0.016;
    this.upperPivot.rotation.y = Math.sin(time * 0.9) * 0.06;
    this.leftLegPivot.rotation.set(0.04, 0, -0.055);
    this.rightLegPivot.rotation.set(-0.07, 0, 0.055);
    this.leftKneePivot.rotation.x = 0.07;
    this.rightKneePivot.rotation.x = 0.09;
    // Sleek low-ready tactical carry pose
    this.rightArmPivot.rotation.set(-0.42, -0.22, -0.08);
    this.rightElbowPivot.rotation.set(-0.58, 0.24, 0);
    this.leftArmPivot.rotation.set(-0.54, 0.42, 0.14);
    this.leftElbowPivot.rotation.set(-0.52, 0.28, 0);
    this.headGroup.rotation.y = Math.sin(time * 0.72) * 0.14;
    this.headGroup.rotation.x = Math.sin(time * 1.1) * 0.025;
  }
}
