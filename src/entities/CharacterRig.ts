import * as THREE from 'three';
import { CHARACTER_PRESETS, WEAPONS } from '@shared/constants';
import type { CharacterPresetId, CombatantState, WeaponId } from '@shared/types';

// Shared geometries & blob shadow texture across all 24 survivors (minimal memory & draw overhead)
let sharedGeo: {
  shadowPlane: THREE.PlaneGeometry;
  pelvis: THREE.CylinderGeometry;
  belt: THREE.CylinderGeometry;
  buckle: THREE.BoxGeometry;
  pouch: THREE.BoxGeometry;
  torsoUpper: THREE.CylinderGeometry;
  torsoLower: THREE.CylinderGeometry;
  collar: THREE.TorusGeometry;
  vestPlate: THREE.BoxGeometry;
  vestStrap: THREE.BoxGeometry;
  packBody: THREE.CapsuleGeometry;
  packFlap: THREE.BoxGeometry;
  packAntenna: THREE.CylinderGeometry;
  neck: THREE.CylinderGeometry;
  head: THREE.SphereGeometry;
  jaw: THREE.SphereGeometry;
  nose: THREE.ConeGeometry;
  ear: THREE.SphereGeometry;
  hairCap: THREE.SphereGeometry;
  hairSweep: THREE.SphereGeometry;
  eye: THREE.SphereGeometry;
  brow: THREE.BoxGeometry;
  visorBand: THREE.CylinderGeometry;
  headsetBand: THREE.TorusGeometry;
  headsetCup: THREE.CylinderGeometry;
  helmetDome: THREE.SphereGeometry;
  helmetBrim: THREE.CylinderGeometry;
  nvgMount: THREE.BoxGeometry;
  shoulder: THREE.SphereGeometry;
  upperArm: THREE.CapsuleGeometry;
  foreArm: THREE.CapsuleGeometry;
  glove: THREE.SphereGeometry;
  thigh: THREE.CapsuleGeometry;
  kneePad: THREE.SphereGeometry;
  shin: THREE.CapsuleGeometry;
  bootSole: THREE.BoxGeometry;
  bootUpper: THREE.CapsuleGeometry;
  allyMarker: THREE.OctahedronGeometry;
} | null = null;

let blobShadowMat: THREE.MeshBasicMaterial | null = null;

function ensureSharedAssets() {
  if (sharedGeo && blobShadowMat) return;

  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  g.addColorStop(0, 'rgba(0,0,0,0.42)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.16)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  blobShadowMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.9,
  });

  sharedGeo = {
    shadowPlane: new THREE.PlaneGeometry(1.05, 1.05).rotateX(-Math.PI / 2),
    pelvis: new THREE.CylinderGeometry(0.165, 0.145, 0.17, 10),
    belt: new THREE.CylinderGeometry(0.174, 0.172, 0.055, 10),
    buckle: new THREE.BoxGeometry(0.085, 0.058, 0.03),
    pouch: new THREE.BoxGeometry(0.075, 0.095, 0.055),
    torsoUpper: new THREE.CylinderGeometry(0.225, 0.165, 0.36, 12),
    torsoLower: new THREE.CylinderGeometry(0.165, 0.15, 0.2, 10),
    collar: new THREE.TorusGeometry(0.105, 0.025, 6, 12),
    vestPlate: new THREE.BoxGeometry(0.32, 0.34, 0.065),
    vestStrap: new THREE.BoxGeometry(0.055, 0.18, 0.26),
    packBody: new THREE.CapsuleGeometry(0.14, 0.24, 5, 8),
    packFlap: new THREE.BoxGeometry(0.24, 0.09, 0.12),
    packAntenna: new THREE.CylinderGeometry(0.008, 0.012, 0.28, 5),
    neck: new THREE.CylinderGeometry(0.058, 0.068, 0.12, 8),
    head: new THREE.SphereGeometry(0.132, 14, 12),
    jaw: new THREE.SphereGeometry(0.095, 10, 8),
    nose: new THREE.ConeGeometry(0.018, 0.048, 6),
    ear: new THREE.SphereGeometry(0.026, 6, 6),
    hairCap: new THREE.SphereGeometry(0.14, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairSweep: new THREE.SphereGeometry(0.095, 10, 8),
    eye: new THREE.SphereGeometry(0.017, 6, 6),
    brow: new THREE.BoxGeometry(0.052, 0.013, 0.018),
    visorBand: new THREE.CylinderGeometry(0.138, 0.134, 0.058, 14, 1, true, -Math.PI * 0.38, Math.PI * 0.76),
    headsetBand: new THREE.TorusGeometry(0.144, 0.014, 5, 12, Math.PI),
    headsetCup: new THREE.CylinderGeometry(0.042, 0.042, 0.028, 8),
    helmetDome: new THREE.SphereGeometry(0.156, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    helmetBrim: new THREE.CylinderGeometry(0.16, 0.165, 0.032, 14),
    nvgMount: new THREE.BoxGeometry(0.05, 0.048, 0.035),
    shoulder: new THREE.SphereGeometry(0.088, 10, 8),
    upperArm: new THREE.CapsuleGeometry(0.064, 0.2, 5, 8),
    foreArm: new THREE.CapsuleGeometry(0.054, 0.19, 5, 8),
    glove: new THREE.SphereGeometry(0.052, 8, 6),
    thigh: new THREE.CapsuleGeometry(0.086, 0.27, 5, 8),
    kneePad: new THREE.SphereGeometry(0.062, 8, 6),
    shin: new THREE.CapsuleGeometry(0.068, 0.26, 5, 8),
    bootSole: new THREE.BoxGeometry(0.125, 0.048, 0.26),
    bootUpper: new THREE.CapsuleGeometry(0.062, 0.12, 5, 8),
    allyMarker: new THREE.OctahedronGeometry(0.15, 0),
  };
}

export class CharacterRig {
  public readonly root = new THREE.Group();
  private shadowMesh: THREE.Mesh;
  private bodyPivot = new THREE.Group();
  private headGroup = new THREE.Group();
  private vestGroup = new THREE.Group();
  private helmetGroup = new THREE.Group();
  private backpackGroup = new THREE.Group();

  private leftArmPivot = new THREE.Group();
  private leftElbowPivot = new THREE.Group();
  private rightArmPivot = new THREE.Group();
  private rightElbowPivot = new THREE.Group();

  private leftLegPivot = new THREE.Group();
  private leftKneePivot = new THREE.Group();
  private rightLegPivot = new THREE.Group();
  private rightKneePivot = new THREE.Group();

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
  private hairMat: THREE.MeshStandardMaterial;
  private visorMat: THREE.MeshStandardMaterial;
  private gearDarkMat: THREE.MeshStandardMaterial;
  private bootMat: THREE.MeshStandardMaterial;
  private animTime = 0;
  private recoilKick = 0;
  private prevHitFlash = false;

  constructor(preset: CharacterPresetId) {
    ensureSharedAssets();
    const g = sharedGeo!;
    this.currentPreset = preset;
    const p = CHARACTER_PRESETS[preset];

    this.primaryMat = new THREE.MeshStandardMaterial({ color: p.primaryColor, roughness: 0.56, metalness: 0.08 });
    this.secondaryMat = new THREE.MeshStandardMaterial({ color: p.secondaryColor, roughness: 0.72, metalness: 0.06 });
    this.accentMat = new THREE.MeshStandardMaterial({ color: p.accentColor, roughness: 0.36, metalness: 0.28 });
    this.skinMat = new THREE.MeshStandardMaterial({ color: p.skinTone, roughness: 0.66, metalness: 0.02 });
    this.hairMat = new THREE.MeshStandardMaterial({ color: p.hairColor, roughness: 0.88 });
    this.visorMat = new THREE.MeshStandardMaterial({
      color: p.visorColor,
      emissive: p.visorColor,
      emissiveIntensity: 0.42,
      roughness: 0.14,
      metalness: 0.75,
      side: THREE.DoubleSide,
    });
    this.gearDarkMat = new THREE.MeshStandardMaterial({ color: '#1f2630', roughness: 0.6, metalness: 0.32 });
    this.bootMat = new THREE.MeshStandardMaterial({ color: '#181c22', roughness: 0.75, metalness: 0.15 });

    // Grounded contact blob shadow (zero shadow-map GPU cost!)
    this.shadowMesh = new THREE.Mesh(g.shadowPlane, blobShadowMat!);
    this.shadowMesh.position.y = 0.03;
    this.root.add(this.shadowMesh);
    this.root.add(this.bodyPivot);

    // ---- PELVIS, BELT & HOLSTER ----
    const pelvis = new THREE.Mesh(g.pelvis, this.secondaryMat);
    pelvis.position.set(0, 0.86, 0);
    pelvis.scale.set(1.08, 1, 0.8);
    const belt = new THREE.Mesh(g.belt, this.gearDarkMat);
    belt.position.set(0, 0.93, 0);
    belt.scale.set(1.08, 1, 0.82);
    const buckle = new THREE.Mesh(g.buckle, this.accentMat);
    buckle.position.set(0, 0.93, 0.14);
    const pouchL = new THREE.Mesh(g.pouch, this.gearDarkMat);
    pouchL.position.set(-0.18, 0.89, 0.04);
    const pouchR = new THREE.Mesh(g.pouch, this.gearDarkMat);
    pouchR.position.set(0.18, 0.84, 0.02);

    // ---- ATHLETIC TAPERED TORSO ----
    const torsoLower = new THREE.Mesh(g.torsoLower, this.primaryMat);
    torsoLower.position.set(0, 1.03, 0);
    torsoLower.scale.set(1.05, 1, 0.76);
    const torsoUpper = new THREE.Mesh(g.torsoUpper, this.primaryMat);
    torsoUpper.position.set(0, 1.28, 0);
    torsoUpper.scale.set(1.08, 1, 0.72);
    const collar = new THREE.Mesh(g.collar, this.secondaryMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 1.44, 0);
    const chestZip = new THREE.Mesh(g.buckle, this.accentMat);
    chestZip.scale.set(0.32, 4.8, 0.5);
    chestZip.position.set(0, 1.23, 0.16);

    // ---- TACTICAL PLATE-CARRIER ARMOR VEST ----
    const frontPlate = new THREE.Mesh(g.vestPlate, this.gearDarkMat);
    frontPlate.position.set(0, 1.22, 0.145);
    const backPlate = new THREE.Mesh(g.vestPlate, this.gearDarkMat);
    backPlate.position.set(0, 1.22, -0.145);
    const strapL = new THREE.Mesh(g.vestStrap, this.gearDarkMat);
    strapL.position.set(-0.13, 1.41, 0);
    const strapR = new THREE.Mesh(g.vestStrap, this.gearDarkMat);
    strapR.position.set(0.13, 1.41, 0);
    const mag1 = new THREE.Mesh(g.pouch, this.accentMat);
    mag1.position.set(-0.08, 1.11, 0.185);
    const mag2 = new THREE.Mesh(g.pouch, this.accentMat);
    mag2.position.set(0.08, 1.11, 0.185);
    this.vestGroup.add(frontPlate, backPlate, strapL, strapR, mag1, mag2);
    this.vestGroup.visible = false;

    // ---- ROUNDED TACTICAL BACKPACK ----
    const packMain = new THREE.Mesh(g.packBody, this.secondaryMat);
    packMain.scale.set(1.0, 1.0, 0.62);
    packMain.position.set(0, 1.22, -0.22);
    const packFlap = new THREE.Mesh(g.packFlap, this.gearDarkMat);
    packFlap.position.set(0, 1.38, -0.23);
    const antenna = new THREE.Mesh(g.packAntenna, this.gearDarkMat);
    antenna.position.set(0.11, 1.5, -0.23);
    antenna.rotation.z = -0.12;
    this.backpackGroup.add(packMain, packFlap, antenna);

    // ---- SCULPTED HEAD, FACE, HAIR, VISOR & HELMET ----
    const neck = new THREE.Mesh(g.neck, this.skinMat);
    neck.position.set(0, 1.49, 0);

    this.headGroup.position.set(0, 1.55, 0);
    const cranium = new THREE.Mesh(g.head, this.skinMat);
    cranium.scale.set(0.92, 1.06, 0.98);
    cranium.position.set(0, 0.11, 0);
    const jaw = new THREE.Mesh(g.jaw, this.skinMat);
    jaw.scale.set(0.9, 0.85, 0.88);
    jaw.position.set(0, 0.03, 0.032);
    const nose = new THREE.Mesh(g.nose, this.skinMat);
    nose.rotation.x = Math.PI * 0.42;
    nose.position.set(0, 0.085, 0.132);
    const earL = new THREE.Mesh(g.ear, this.skinMat);
    earL.position.set(-0.118, 0.095, 0);
    const earR = new THREE.Mesh(g.ear, this.skinMat);
    earR.position.set(0.118, 0.095, 0);

    const eyeMat = new THREE.MeshBasicMaterial({ color: '#11161d' });
    const eyeL = new THREE.Mesh(g.eye, eyeMat);
    eyeL.position.set(-0.044, 0.118, 0.112);
    const eyeR = new THREE.Mesh(g.eye, eyeMat);
    eyeR.position.set(0.044, 0.118, 0.112);
    const browL = new THREE.Mesh(g.brow, this.hairMat);
    browL.position.set(-0.046, 0.145, 0.114);
    const browR = new THREE.Mesh(g.brow, this.hairMat);
    browR.position.set(0.046, 0.145, 0.114);

    // Sculpted hair cap + dynamic front sweep
    const hair = new THREE.Mesh(g.hairCap, this.hairMat);
    hair.position.set(0, 0.125, -0.012);
    const hairFront = new THREE.Mesh(g.hairSweep, this.hairMat);
    hairFront.scale.set(1.2, 0.55, 0.72);
    hairFront.position.set(0.01, 0.215, 0.055);
    hairFront.rotation.x = -0.3;

    // Sleek wrap-around tactical visor/shades
    const visor = new THREE.Mesh(g.visorBand, this.visorMat);
    visor.position.set(0, 0.115, 0.008);
    visor.scale.set(0.95, 1, 1.02);

    // Comm headset
    const hsBand = new THREE.Mesh(g.headsetBand, this.gearDarkMat);
    hsBand.position.set(0, 0.12, -0.01);
    const cupL = new THREE.Mesh(g.headsetCup, this.gearDarkMat);
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.132, 0.095, 0);
    const cupR = cupL.clone();
    cupR.position.x = 0.132;

    // Ballistic combat helmet (when equipped)
    const hDome = new THREE.Mesh(g.helmetDome, this.gearDarkMat);
    hDome.position.set(0, 0.128, -0.008);
    const hBrim = new THREE.Mesh(g.helmetBrim, this.accentMat);
    hBrim.position.set(0, 0.14, -0.006);
    const nvg = new THREE.Mesh(g.nvgMount, this.accentMat);
    nvg.position.set(0, 0.195, 0.145);
    this.helmetGroup.add(hDome, hBrim, nvg);
    this.helmetGroup.visible = false;

    this.headGroup.add(cranium, jaw, nose, earL, earR, eyeL, eyeR, browL, browR, hair, hairFront, visor, hsBand, cupL, cupR, this.helmetGroup);

    // ---- ARTICULATED 2-SEGMENT ARMS (Shoulder -> Upper -> Elbow -> Forearm -> Glove) ----
    const buildArm = (side: -1 | 1, armPivot: THREE.Group, elbowPivot: THREE.Group) => {
      armPivot.position.set(side * 0.255, 1.38, 0);
      const deltoid = new THREE.Mesh(g.shoulder, this.primaryMat);
      const upper = new THREE.Mesh(g.upperArm, this.primaryMat);
      upper.position.set(0, -0.15, 0);
      elbowPivot.position.set(0, -0.29, 0);
      const forearm = new THREE.Mesh(g.foreArm, this.skinMat);
      forearm.position.set(0, -0.135, 0);
      const wristGuard = new THREE.Mesh(g.belt, this.gearDarkMat);
      wristGuard.scale.set(0.35, 1.1, 0.35);
      wristGuard.position.set(0, -0.22, 0);
      const glove = new THREE.Mesh(g.glove, this.gearDarkMat);
      glove.position.set(0, -0.29, 0);
      elbowPivot.add(forearm, wristGuard, glove);
      armPivot.add(deltoid, upper, elbowPivot);
    };
    buildArm(-1, this.leftArmPivot, this.leftElbowPivot);
    buildArm(1, this.rightArmPivot, this.rightElbowPivot);

    this.weaponMount.position.set(0, -0.3, 0.08);
    this.rightElbowPivot.add(this.weaponMount);

    // ---- ARTICULATED 2-SEGMENT LEGS (Thigh -> Knee -> Shin -> Combat Boot) ----
    const buildLeg = (side: -1 | 1, legPivot: THREE.Group, kneePivot: THREE.Group) => {
      legPivot.position.set(side * 0.115, 0.84, 0);
      const thigh = new THREE.Mesh(g.thigh, this.secondaryMat);
      thigh.position.set(0, -0.21, 0);
      kneePivot.position.set(0, -0.41, 0);
      const pad = new THREE.Mesh(g.kneePad, this.gearDarkMat);
      pad.scale.set(0.95, 1.15, 0.65);
      pad.position.set(0, 0, 0.072);
      const shin = new THREE.Mesh(g.shin, this.secondaryMat);
      shin.position.set(0, -0.19, 0);
      const bootUpper = new THREE.Mesh(g.bootUpper, this.bootMat);
      bootUpper.rotation.x = Math.PI / 2;
      bootUpper.position.set(0, -0.37, 0.055);
      const bootSole = new THREE.Mesh(g.bootSole, this.accentMat);
      bootSole.position.set(0, -0.415, 0.055);
      kneePivot.add(pad, shin, bootUpper, bootSole);
      legPivot.add(thigh, kneePivot);
    };
    buildLeg(-1, this.leftLegPivot, this.leftKneePivot);
    buildLeg(1, this.rightLegPivot, this.rightKneePivot);

    // ---- CURVED AIRFOIL PARACHUTE CANOPY ----
    const ribGeo = new THREE.BoxGeometry(0.95, 0.22, 1.55);
    for (let i = -2; i <= 2; i++) {
      const mat = i % 2 === 0
        ? new THREE.MeshStandardMaterial({ color: p.accentColor, roughness: 0.6 })
        : new THREE.MeshStandardMaterial({ color: p.primaryColor, roughness: 0.6 });
      const seg = new THREE.Mesh(ribGeo, mat);
      const ang = i * 0.19;
      seg.position.set(Math.sin(ang) * 2.9, 3.25 - (1 - Math.cos(ang)) * 1.45, -0.1);
      seg.rotation.z = -ang;
      this.chuteGroup.add(seg);
    }
    const cordMat = new THREE.LineBasicMaterial({ color: '#e6edf2' });
    const cordGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.2, 1.38, -0.12), new THREE.Vector3(-1.8, 2.95, -0.45),
      new THREE.Vector3(-0.2, 1.38, -0.12), new THREE.Vector3(-0.7, 3.2, 0.35),
      new THREE.Vector3(0.2, 1.38, -0.12), new THREE.Vector3(1.8, 2.95, -0.45),
      new THREE.Vector3(0.2, 1.38, -0.12), new THREE.Vector3(0.7, 3.2, 0.35),
    ]);
    this.chuteGroup.add(new THREE.LineSegments(cordGeo, cordMat));
    this.chuteGroup.visible = false;

    // Ally diamond indicator
    this.allyMarker = new THREE.Mesh(g.allyMarker, new THREE.MeshBasicMaterial({ color: '#39e8ff' }));
    this.allyMarker.position.set(0, 2.18, 0);
    this.allyMarker.visible = false;

    this.bodyPivot.add(
      pelvis,
      belt,
      buckle,
      pouchL,
      pouchR,
      torsoLower,
      torsoUpper,
      collar,
      chestZip,
      this.vestGroup,
      this.backpackGroup,
      neck,
      this.headGroup,
      this.leftArmPivot,
      this.rightArmPivot,
      this.leftLegPivot,
      this.rightLegPivot,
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
    this.hairMat.color.set(p.hairColor);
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
    const bodyMat = new THREE.MeshStandardMaterial({ color: def.color, roughness: 0.4, metalness: 0.62 });
    const accMat = new THREE.MeshStandardMaterial({
      color: def.accent,
      emissive: def.accent,
      emissiveIntensity: 0.16,
      roughness: 0.32,
      metalness: 0.35,
    });

    const g = new THREE.Group();
    if (def.weaponClass === 'melee') {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.068, 0.88), bodyMat);
      blade.position.set(0, 0.03, 0.44);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.04), accMat);
      guard.position.set(0, 0.03, 0.08);
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.2, 6), accMat);
      hilt.rotation.x = Math.PI / 2;
      g.add(blade, guard, hilt);
      this.muzzleNode.position.set(0, 0.04, 0.84);
    } else if (def.weaponClass === 'sniper') {
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.125, 0.4), bodyMat);
      stock.position.set(0, 0.02, -0.04);
      const rec = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.11, 0.42), accMat);
      rec.position.set(0, 0.05, 0.28);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.026, 0.72, 8), bodyMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.055, 0.8);
      const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.34, 8), bodyMat);
      scope.rotation.x = Math.PI / 2;
      scope.position.set(0, 0.145, 0.26);
      g.add(stock, rec, barrel, scope);
      this.muzzleNode.position.set(0, 0.055, 1.18);
    } else if (def.weaponClass === 'shotgun') {
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.11, 0.3), accMat);
      stock.position.set(0, 0.02, 0.02);
      const rec = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.125, 0.34), bodyMat);
      rec.position.set(0, 0.05, 0.28);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.45, 8), bodyMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.07, 0.6);
      const pump = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.22, 8), accMat);
      pump.rotation.x = Math.PI / 2;
      pump.position.set(0, 0.018, 0.56);
      g.add(stock, rec, barrel, pump);
      this.muzzleNode.position.set(0, 0.07, 0.84);
    } else if (def.weaponClass === 'pistol') {
      const slide = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.082, 0.28), bodyMat);
      slide.position.set(0, 0.06, 0.14);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.075), accMat);
      grip.position.set(0, -0.02, 0.02);
      grip.rotation.x = 0.2;
      g.add(slide, grip);
      this.muzzleNode.position.set(0, 0.065, 0.3);
    } else {
      const isAr = def.weaponClass === 'ar';
      const stock = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.11, isAr ? 0.28 : 0.18), bodyMat);
      stock.position.set(0, 0.025, 0.0);
      const rec = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.125, isAr ? 0.38 : 0.3), bodyMat);
      rec.position.set(0, 0.05, isAr ? 0.28 : 0.22);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, isAr ? 0.36 : 0.22, 8), accMat);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.058, isAr ? 0.62 : 0.44);
      const mag = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.2, 0.082), accMat);
      mag.position.set(0, -0.075, isAr ? 0.31 : 0.24);
      mag.rotation.x = 0.26;
      const sight = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.05, 0.12), accMat);
      sight.position.set(0, 0.135, isAr ? 0.26 : 0.2);
      g.add(stock, rec, barrel, mag, sight);
      this.muzzleNode.position.set(0, 0.058, isAr ? 0.82 : 0.56);
    }

    g.add(this.muzzleNode);
    this.weaponMount.add(g);
  }

  public triggerRecoil() {
    this.recoilKick = 1.0;
  }

  public getMuzzleWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    // Use existing scene-graph world matrix instead of forcing a full subtree update every shot
    return this.muzzleNode.getWorldPosition(out);
  }

  public updateFromState(state: CombatantState, dt: number, isAlly: boolean, isLocal: boolean) {
    this.setPreset(state.preset);
    const activeWeapon = state.slots[state.activeSlot]?.weaponId ?? 'talwar';
    this.setWeapon(activeWeapon);

    this.root.visible = state.pose !== 'aircraft' && (state.alive || state.pose === 'dead');
    this.root.position.set(state.pos.x, state.pos.y, state.pos.z);
    this.root.rotation.y = state.yaw;

    this.vestGroup.visible = state.armorLevel > 0 && state.armor > 0;
    this.helmetGroup.visible = state.helmetLevel > 0 && state.helmet > 0;
    this.allyMarker.visible = isAlly && !isLocal && state.alive;
    this.chuteGroup.visible = state.pose === 'parachute' && state.chuteOpen;
    this.shadowMesh.visible = state.pose !== 'parachute' && state.alive;

    // Only update emissive when flash state changes (avoids WebGL uniform churn!)
    const flashing = state.hitFlash > 0;
    if (flashing !== this.prevHitFlash) {
      this.prevHitFlash = flashing;
      this.primaryMat.emissive.setHex(flashing ? 0xff4b33 : 0x000000);
      this.primaryMat.emissiveIntensity = flashing ? 0.58 : 0;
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
      // Realistic knee flexion on trailing/swinging leg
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

    // Natural two-handed aiming posture with bent elbows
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
    // Heroic tactical stance
    this.leftLegPivot.rotation.set(0.05, 0, -0.06);
    this.rightLegPivot.rotation.set(-0.08, 0, 0.06);
    this.leftKneePivot.rotation.x = 0.08;
    this.rightKneePivot.rotation.x = 0.1;
    this.rightArmPivot.rotation.set(-0.78, -0.18, -0.1);
    this.rightElbowPivot.rotation.set(-0.68, 0.14, 0);
    this.leftArmPivot.rotation.set(-0.82, 0.44, 0.14);
    this.leftElbowPivot.rotation.set(-0.56, 0.22, 0);
    this.headGroup.rotation.y = Math.sin(time * 0.7) * 0.12;
    this.headGroup.rotation.x = 0;
  }
}
