import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BR_WATER_LEVEL,
  CLASH_HALF_SIZE,
  KAVACH_HEIGHT,
  KAVACH_THICKNESS,
  KAVACH_WIDTH,
  RARITY_COLORS,
  WEAPONS,
} from '@shared/constants';
import { getTerrainBiome, getTerrainHeight } from '@shared/terrain';
import type {
  BoxCollider,
  GameMode,
  KavachWallState,
  LootItemState,
  MapDefinition,
  Vec3,
  ZoneState,
} from '@shared/types';
import { createSkyDomeTexture, getProceduralTexture } from './ProceduralTextures';

export interface LootVisual {
  group: THREE.Group;
  mesh: THREE.Object3D;
  beam: THREE.Mesh;
}

export interface KavachVisual {
  group: THREE.Group;
  shieldMat: THREE.MeshLambertMaterial;
  frameMat: THREE.MeshLambertMaterial;
}

const MAX_LOOT_INSTANCES = 260;

export class WorldBuilder {
  public readonly root = new THREE.Group();
  public readonly dynamicRoot = new THREE.Group();

  private oceanMesh: THREE.Mesh | null = null;
  private zoneWallMesh: THREE.Mesh | null = null;
  private zoneWallMat: THREE.MeshBasicMaterial | null = null;
  private aircraftGroup: THREE.Group | null = null;
  private propellers: THREE.Object3D[] = [];
  private lootCrateInst: THREE.InstancedMesh | null = null;
  private lootBeamInst: THREE.InstancedMesh | null = null;
  private lootDummy = new THREE.Object3D();
  private lootColor = new THREE.Color();
  private kavachVisuals = new Map<string, KavachVisual>();
  private kavachPreviewMesh: THREE.Group | null = null;
  private sunLight: THREE.DirectionalLight | null = null;
  private matCache = new Map<string, THREE.MeshLambertMaterial>();

  constructor(private scene: THREE.Scene) {
    this.scene.add(this.root);
    this.scene.add(this.dynamicRoot);
    this.setupLightingAndSky();
  }

  private setupLightingAndSky() {
    const skyGeo = new THREE.SphereGeometry(520, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({
      map: createSkyDomeTexture(),
      side: THREE.BackSide,
      fog: false,
    });
    this.scene.add(new THREE.Mesh(skyGeo, skyMat));

    const hemi = new THREE.HemisphereLight('#d6eeff', '#8a7a56', 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff2d6', 2.0);
    sun.position.set(95, 145, 78);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 420;
    const d = 140;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0007;
    this.scene.add(sun);
    this.sunLight = sun;

    const rim = new THREE.DirectionalLight('#7ec8ff', 0.45);
    rim.position.set(-80, 60, -90);
    this.scene.add(rim);
  }

  public setShadowsEnabled(enabled: boolean, size: number) {
    if (!this.sunLight) return;
    this.sunLight.castShadow = enabled;
    if (enabled && this.sunLight.shadow.mapSize.x !== size) {
      this.sunLight.shadow.mapSize.set(size, size);
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }
  }

  public buildMap(map: MapDefinition, mode: GameMode) {
    this.clear();

    // Crisp atmospheric fog matching coastal horizon
    this.scene.fog = new THREE.FogExp2(mode === 'br' ? '#b9dff0' : '#f2dbc2', mode === 'br' ? 0.0022 : 0.0042);

    this.buildTerrain(mode);
    if (mode === 'br') {
      this.buildOcean();
      this.buildZoneWall();
      this.buildAircraft();
    } else {
      this.buildZoneWall();
    }

    this.buildColliders(map.colliders);
    this.buildProps(map);
    this.buildLootInstanced();
    this.buildKavachPreview();
  }

  private buildLootInstanced() {
    // ALL 120+ loot items + rarity beams rendered in ONLY 2 draw calls total!
    const crateGeo = new THREE.OctahedronGeometry(0.42, 0);
    const crateMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
    this.lootCrateInst = new THREE.InstancedMesh(crateGeo, crateMat, MAX_LOOT_INSTANCES);
    this.lootCrateInst.count = 0;
    this.lootCrateInst.frustumCulled = false;

    const beamGeo = new THREE.CylinderGeometry(0.05, 0.34, 2.8, 6, 1, true);
    beamGeo.translate(0, 1.4, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.lootBeamInst = new THREE.InstancedMesh(beamGeo, beamMat, MAX_LOOT_INSTANCES);
    this.lootBeamInst.count = 0;
    this.lootBeamInst.frustumCulled = false;

    this.dynamicRoot.add(this.lootCrateInst, this.lootBeamInst);
  }

  public clear() {
    while (this.root.children.length > 0) {
      const child = this.root.children.pop()!;
      this.root.remove(child);
    }
    while (this.dynamicRoot.children.length > 0) {
      const child = this.dynamicRoot.children.pop()!;
      this.dynamicRoot.remove(child);
    }
    this.lootCrateInst = null;
    this.lootBeamInst = null;
    this.kavachVisuals.clear();
    this.oceanMesh = null;
    this.zoneWallMesh = null;
    this.zoneWallMat = null;
    this.aircraftGroup = null;
    this.propellers = [];
    this.kavachPreviewMesh = null;
  }

  private buildTerrain(mode: GameMode) {
    if (mode === 'clash') {
      const size = CLASH_HALF_SIZE * 2 + 12;
      const geo = new THREE.PlaneGeometry(size, size, 1, 1);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshLambertMaterial({
        color: '#d9c29e',
        map: getProceduralTexture('sandstone'),
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      this.root.add(mesh);

      // Decorative courtyard tile border
      const outer = new THREE.Mesh(
        new THREE.PlaneGeometry(460, 460).rotateX(-Math.PI / 2),
        new THREE.MeshLambertMaterial({ color: '#c9a675' })
      );
      outer.position.y = -0.25;
      this.root.add(outer);
      return;
    }

    const size = 500;
    const segs = 56;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z, 'br');
      pos.setY(i, y);

      const biome = getTerrainBiome(x, z, y, 'br');
      if (biome === 'water') {
        col.set('#1f7d99');
      } else if (biome === 'sand') {
        col.set('#e8d29c');
      } else if (biome === 'road') {
        col.set('#b89b72');
      } else if (biome === 'rock') {
        col.set('#8f8b84');
      } else {
        // Lush Indian coastal meadow variation
        const v = Math.sin(x * 0.06) * Math.cos(z * 0.06) * 0.5 + 0.5;
        col.set('#4c9442').lerp(new THREE.Color('#73ab4b'), v * 0.65);
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      map: getProceduralTexture('ground_detail'),
    });
    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.root.add(terrain);
  }

  private buildOcean() {
    const geo = new THREE.PlaneGeometry(1100, 1100, 1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshLambertMaterial({
      color: '#199bb5',
      transparent: true,
      opacity: 0.88,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = BR_WATER_LEVEL + 0.08;
    this.root.add(mesh);
    this.oceanMesh = mesh;
  }

  private buildZoneWall() {
    const geo = new THREE.CylinderGeometry(1, 1, 95, 48, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color: '#22b8ff',
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 42;
    this.root.add(mesh);
    this.zoneWallMesh = mesh;
    this.zoneWallMat = mat;
  }

  private buildAircraft() {
    const g = new THREE.Group();
    const hullMat = new THREE.MeshLambertMaterial({ color: '#2b3545' });
    const stripeMat = new THREE.MeshLambertMaterial({ color: '#ff6b1a' });
    const wingMat = new THREE.MeshLambertMaterial({ color: '#d4dce3' });

    // Fuselage
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.8, 16), hullMat);
    g.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(2.0, 4.2, 8), hullMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 9.9;
    g.add(nose);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.55, 14.5), stripeMat);
    stripe.position.y = 0.2;
    g.add(stripe);

    // Wings
    const wings = new THREE.Mesh(new THREE.BoxGeometry(22, 0.35, 3.6), wingMat);
    wings.position.set(0, 0.5, 0.8);
    g.add(wings);

    // Tail
    const tailH = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.3, 2.2), wingMat);
    tailH.position.set(0, 0.4, -7.2);
    g.add(tailH);
    const tailV = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.8, 2.6), stripeMat);
    tailV.position.set(0, 2.2, -7.2);
    g.add(tailV);

    // Twin spinning propellers
    for (const side of [-5.2, 5.2]) {
      const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 2.2, 8), hullMat);
      pod.rotation.x = Math.PI / 2;
      pod.position.set(side, 0.15, 2.6);
      g.add(pod);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.25, 0.12), stripeMat);
      blade.position.set(side, 0.15, 3.85);
      g.add(blade);
      this.propellers.push(blade);
    }

    g.visible = false;
    this.root.add(g);
    this.aircraftGroup = g;
  }

  private getBoxMaterial(texKey: string, color: string): THREE.MeshLambertMaterial {
    const key = `${texKey}|${color}`;
    let mat = this.matCache.get(key);
    if (!mat) {
      mat = new THREE.MeshLambertMaterial({
        color,
        map: getProceduralTexture(texKey as Parameters<typeof getProceduralTexture>[0]),
      });
      this.matCache.set(key, mat);
    }
    return mat;
  }

  private buildColliders(colliders: BoxCollider[]) {
    // Batch ALL static boxes sharing (texKey, color) into single merged meshes (10x fewer draw calls!)
    const buckets = new Map<string, { texKey: string; color: string; geos: THREE.BufferGeometry[] }>();
    const pushBucket = (texKey: string, color: string, geo: THREE.BufferGeometry) => {
      const k = `${texKey}|${color}`;
      let b = buckets.get(k);
      if (!b) {
        b = { texKey, color, geos: [] };
        buckets.set(k, b);
      }
      b.geos.push(geo);
    };

    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const sx = c.maxX - c.minX;
      const sy = c.maxY - c.minY;
      const sz = c.maxZ - c.minZ;
      const cx = (c.minX + c.maxX) * 0.5;
      const cy = (c.minY + c.maxY) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      const texKey = c.texture ?? 'concrete';

      const geo = new THREE.BoxGeometry(sx, sy, sz);
      if (c.rampAxis && c.rampLowY !== undefined && c.rampHighY !== undefined) {
        const pos = geo.attributes.position;
        for (let v = 0; v < pos.count; v++) {
          if (pos.getY(v) > 0) {
            const vx = pos.getX(v);
            const vz = pos.getZ(v);
            let t = 0;
            if (c.rampAxis === 'x+') t = (vx + sx / 2) / sx;
            else if (c.rampAxis === 'x-') t = (sx / 2 - vx) / sx;
            else if (c.rampAxis === 'z+') t = (vz + sz / 2) / sz;
            else t = (sz / 2 - vz) / sz;
            pos.setY(v, -sy / 2 + t * (c.rampHighY - c.rampLowY));
          }
        }
        geo.computeVertexNormals();
      }
      geo.translate(cx, cy, cz);
      pushBucket(texKey, c.color, geo);

      if (c.accent && (c.kind === 'roof' || c.kind === 'fort')) {
        const trim = new THREE.BoxGeometry(sx + 0.16, 0.22, sz + 0.16);
        trim.translate(cx, c.maxY - 0.12, cz);
        pushBucket('concrete', c.accent, trim);
      }
    }

    for (const b of buckets.values()) {
      const merged = mergeGeometries(b.geos, false);
      b.geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, this.getBoxMaterial(b.texKey, b.color));
      mesh.receiveShadow = true;
      mesh.castShadow = true;
      this.root.add(mesh);
    }
  }

  private buildProps(map: MapDefinition) {
    const palms = map.props.filter((p) => p.kind === 'palm');
    const banyans = map.props.filter((p) => p.kind === 'banyan');
    const bushes = map.props.filter((p) => p.kind === 'bush');
    const rocks = map.props.filter((p) => p.kind === 'rock');

    const dummy = new THREE.Object3D();

    if (palms.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 6.2, 6);
      trunkGeo.translate(0, 3.1, 0);
      const trunkMat = new THREE.MeshLambertMaterial({ color: '#7a5738' });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palms.length);
      const crownGeo = new THREE.ConeGeometry(2.6, 1.5, 6);
      crownGeo.translate(0, 6.3, 0);
      const crownMat = new THREE.MeshLambertMaterial({ color: '#2f8a3e' });
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, palms.length);

      palms.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0.05, p.rotY, 0.04);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        crownInst.setMatrixAt(i, dummy.matrix);
      });
      this.root.add(trunkInst, crownInst);
    }

    if (banyans.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.42, 0.72, 4.2, 7);
      trunkGeo.translate(0, 2.1, 0);
      const trunkMat = new THREE.MeshLambertMaterial({ color: '#614631' });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, banyans.length);
      const canopyGeo = new THREE.DodecahedronGeometry(3.1, 0);
      canopyGeo.scale(1.25, 0.78, 1.25);
      canopyGeo.translate(0, 5.1, 0);
      const canopyMat = new THREE.MeshLambertMaterial({ color: '#397a33' });
      const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, banyans.length);

      banyans.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);
        canopyInst.setMatrixAt(i, dummy.matrix);
      });
      this.root.add(trunkInst, canopyInst);
    }

    if (bushes.length > 0) {
      const geo = new THREE.DodecahedronGeometry(0.95, 0);
      geo.scale(1.3, 0.75, 1.2);
      geo.translate(0, 0.55, 0);
      const mat = new THREE.MeshLambertMaterial({ color: '#458f3b' });
      const inst = new THREE.InstancedMesh(geo, mat, bushes.length);
      bushes.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      this.root.add(inst);
    }

    if (rocks.length > 0) {
      const geo = new THREE.DodecahedronGeometry(1.1, 0);
      geo.scale(1.15, 0.82, 1.0);
      geo.translate(0, 0.65, 0);
      const mat = new THREE.MeshLambertMaterial({ color: '#7f8387' });
      const inst = new THREE.InstancedMesh(geo, mat, rocks.length);
      rocks.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0.2, p.rotY, 0.1);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      this.root.add(inst);
    }
  }

  private buildKavachPreview() {
    const g = this.createKavachGeometryMesh(true);
    g.group.visible = false;
    this.dynamicRoot.add(g.group);
    this.kavachPreviewMesh = g.group;
  }

  private createKavachGeometryMesh(isPreview = false): KavachVisual {
    const group = new THREE.Group();

    const shieldMat = new THREE.MeshLambertMaterial({
      color: isPreview ? '#4ef5ff' : '#26c9ff',
      map: getProceduralTexture('kavach'),
      emissive: isPreview ? '#00e1ff' : '#0c88b8',
      emissiveIntensity: isPreview ? 0.9 : 0.65,
      transparent: true,
      opacity: isPreview ? 0.42 : 0.86,
    });

    const frameMat = new THREE.MeshLambertMaterial({
      color: isPreview ? '#8ef9ff' : '#102536',
      emissive: isPreview ? '#28d4ff' : '#ff7b24',
      emissiveIntensity: isPreview ? 0.7 : 0.28,
      transparent: isPreview,
      opacity: isPreview ? 0.55 : 1,
    });

    // 3-panel gently curved energy barrier matching collision OBB width
    const panelGeo = new THREE.BoxGeometry(KAVACH_WIDTH / 3 + 0.08, KAVACH_HEIGHT - 0.18, KAVACH_THICKNESS * 0.78);
    const center = new THREE.Mesh(panelGeo, shieldMat);
    center.position.set(0, KAVACH_HEIGHT * 0.5, 0);
    if (!isPreview) {
      center.castShadow = true;
      center.receiveShadow = true;
    }
    group.add(center);

    const left = new THREE.Mesh(panelGeo, shieldMat);
    left.position.set(-KAVACH_WIDTH / 3, KAVACH_HEIGHT * 0.5, 0.16);
    left.rotation.y = 0.22;
    group.add(left);

    const right = new THREE.Mesh(panelGeo, shieldMat);
    right.position.set(KAVACH_WIDTH / 3, KAVACH_HEIGHT * 0.5, 0.16);
    right.rotation.y = -0.22;
    group.add(right);

    // Top & bottom glowing energy rails
    const railGeo = new THREE.BoxGeometry(KAVACH_WIDTH + 0.15, 0.18, KAVACH_THICKNESS + 0.08);
    const topRail = new THREE.Mesh(railGeo, frameMat);
    topRail.position.y = KAVACH_HEIGHT - 0.09;
    const botRail = new THREE.Mesh(railGeo, frameMat);
    botRail.position.y = 0.09;
    group.add(topRail, botRail);

    return { group, shieldMat, frameMat };
  }

  public syncLoot(items: LootItemState[], time: number, focusPos?: Vec3) {
    if (!this.lootCrateInst || !this.lootBeamInst) return;
    let count = 0;
    const cullSq = 120 * 120;
    for (let i = 0; i < items.length && count < MAX_LOOT_INSTANCES; i++) {
      const item = items[i];
      if (item.picked) continue;
      if (focusPos) {
        const dx = item.pos.x - focusPos.x;
        const dz = item.pos.z - focusPos.z;
        if (dx * dx + dz * dz > cullSq) continue;
      }

      const colorHex =
        item.kind === 'medkit'
          ? '#46e878'
          : item.kind === 'kavach'
          ? '#32dcff'
          : RARITY_COLORS[item.rarity];
      this.lootColor.set(colorHex);

      this.lootDummy.position.set(item.pos.x, item.pos.y + 0.45 + Math.sin(time * 2.8 + i) * 0.12, item.pos.z);
      this.lootDummy.rotation.set(0.35, time * 1.6 + i, 0.2);
      const sx = item.kind === 'weapon' ? 1.35 : 0.95;
      this.lootDummy.scale.set(sx, 0.78, 0.85);
      this.lootDummy.updateMatrix();
      this.lootCrateInst.setMatrixAt(count, this.lootDummy.matrix);
      this.lootCrateInst.setColorAt(count, this.lootColor);

      this.lootDummy.position.set(item.pos.x, item.pos.y, item.pos.z);
      this.lootDummy.rotation.set(0, 0, 0);
      this.lootDummy.scale.set(1, 1, 1);
      this.lootDummy.updateMatrix();
      this.lootBeamInst.setMatrixAt(count, this.lootDummy.matrix);
      this.lootBeamInst.setColorAt(count, this.lootColor);
      count++;
    }

    this.lootCrateInst.count = count;
    this.lootBeamInst.count = count;
    if (count > 0) {
      this.lootCrateInst.instanceMatrix.needsUpdate = true;
      this.lootBeamInst.instanceMatrix.needsUpdate = true;
      if (this.lootCrateInst.instanceColor) this.lootCrateInst.instanceColor.needsUpdate = true;
      if (this.lootBeamInst.instanceColor) this.lootBeamInst.instanceColor.needsUpdate = true;
    }
  }

  public syncKavachWalls(walls: KavachWallState[]) {
    const aliveIds = new Set<string>();
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      if (w.hp <= 0) continue;
      aliveIds.add(w.id);

      let vis = this.kavachVisuals.get(w.id);
      if (!vis) {
        vis = this.createKavachGeometryMesh(false);
        this.kavachVisuals.set(w.id, vis);
        this.dynamicRoot.add(vis.group);
      }

      const scaleY = Math.min(1, 0.25 + w.deployProgress * 0.75);
      vis.group.position.set(w.pos.x, w.pos.y, w.pos.z);
      vis.group.rotation.y = w.yaw;
      vis.group.scale.set(Math.min(1, 0.5 + w.deployProgress * 0.5), scaleY, 1);

      // Progressive damage visual feedback (shifts cyan -> amber -> crimson)
      const ratio = w.hp / w.maxHp;
      if (ratio > 0.6) {
        vis.shieldMat.color.set('#26c9ff');
        vis.shieldMat.emissive.set('#0c88b8');
      } else if (ratio > 0.3) {
        vis.shieldMat.color.set('#ffaa2b');
        vis.shieldMat.emissive.set('#c95800');
      } else {
        vis.shieldMat.color.set('#ff4238');
        vis.shieldMat.emissive.set('#b81414');
      }
      vis.shieldMat.opacity = 0.52 + ratio * 0.36;
    }

    for (const [id, vis] of this.kavachVisuals) {
      if (!aliveIds.has(id)) {
        this.dynamicRoot.remove(vis.group);
        this.kavachVisuals.delete(id);
      }
    }
  }

  public setKavachPreview(visible: boolean, pos?: Vec3, yaw = 0) {
    if (!this.kavachPreviewMesh) return;
    this.kavachPreviewMesh.visible = visible;
    if (visible && pos) {
      this.kavachPreviewMesh.position.set(pos.x, pos.y, pos.z);
      this.kavachPreviewMesh.rotation.y = yaw;
    }
  }

  public updateZoneAndEnv(zone: ZoneState, aircraftPos: Vec3 | null, aircraftYaw: number, time: number) {
    if (this.oceanMesh) {
      this.oceanMesh.position.y = BR_WATER_LEVEL + 0.08 + Math.sin(time * 1.1) * 0.09;
    }
    if (this.zoneWallMesh && this.zoneWallMat) {
      const r = Math.max(0.5, zone.currentRadius);
      this.zoneWallMesh.position.set(zone.currentCenter.x, 42, zone.currentCenter.z);
      this.zoneWallMesh.scale.set(r, 1, r);
      this.zoneWallMat.opacity = zone.shrinking
        ? 0.24 + Math.sin(time * 6) * 0.06
        : 0.18 + Math.sin(time * 2.2) * 0.03;
    }
    if (this.aircraftGroup) {
      this.aircraftGroup.visible = aircraftPos !== null;
      if (aircraftPos) {
        this.aircraftGroup.position.set(aircraftPos.x, aircraftPos.y, aircraftPos.z);
        this.aircraftGroup.rotation.y = aircraftYaw;
        for (const p of this.propellers) {
          p.rotation.z += 0.55;
        }
      }
    }
  }
}
