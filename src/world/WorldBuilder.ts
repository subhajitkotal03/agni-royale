import * as THREE from 'three';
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
  shieldMat: THREE.MeshStandardMaterial;
  frameMat: THREE.MeshStandardMaterial;
}

export class WorldBuilder {
  public readonly root = new THREE.Group();
  public readonly dynamicRoot = new THREE.Group();

  private oceanMesh: THREE.Mesh | null = null;
  private zoneWallMesh: THREE.Mesh | null = null;
  private zoneWallMat: THREE.MeshBasicMaterial | null = null;
  private aircraftGroup: THREE.Group | null = null;
  private propellers: THREE.Object3D[] = [];
  private lootVisuals = new Map<string, LootVisual>();
  private kavachVisuals = new Map<string, KavachVisual>();
  private kavachPreviewMesh: THREE.Group | null = null;
  private sunLight: THREE.DirectionalLight | null = null;
  private matCache = new Map<string, THREE.MeshStandardMaterial>();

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
    this.buildKavachPreview();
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
    this.lootVisuals.clear();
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
      const mat = new THREE.MeshStandardMaterial({
        color: '#d9c29e',
        map: getProceduralTexture('sandstone'),
        roughness: 0.92,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.receiveShadow = true;
      this.root.add(mesh);

      // Decorative courtyard tile border
      const outer = new THREE.Mesh(
        new THREE.PlaneGeometry(460, 460).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: '#c9a675', roughness: 1 })
      );
      outer.position.y = -0.25;
      this.root.add(outer);
      return;
    }

    const size = 500;
    const segs = 76;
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

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: getProceduralTexture('ground_detail'),
      roughness: 0.94,
      metalness: 0.02,
    });
    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.root.add(terrain);
  }

  private buildOcean() {
    const geo = new THREE.PlaneGeometry(1100, 1100, 16, 16);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshStandardMaterial({
      color: '#199bb5',
      roughness: 0.24,
      metalness: 0.12,
      transparent: true,
      opacity: 0.88,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = BR_WATER_LEVEL + 0.08;
    mesh.receiveShadow = true;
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
    const hullMat = new THREE.MeshStandardMaterial({ color: '#2b3545', roughness: 0.45, metalness: 0.45 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#ff6b1a', roughness: 0.4 });
    const wingMat = new THREE.MeshStandardMaterial({ color: '#d4dce3', roughness: 0.5, metalness: 0.25 });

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

  private getBoxMaterial(c: BoxCollider): THREE.MeshStandardMaterial {
    const texKey = c.texture ?? 'concrete';
    const key = `${texKey}|${c.color}|${c.kind}`;
    let mat = this.matCache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color: c.color,
        map: getProceduralTexture(texKey),
        roughness: c.kind === 'container' ? 0.52 : texKey === 'metal' ? 0.4 : 0.86,
        metalness: texKey === 'metal' ? 0.55 : c.kind === 'container' ? 0.25 : 0.04,
      });
      this.matCache.set(key, mat);
    }
    return mat;
  }

  private buildColliders(colliders: BoxCollider[]) {
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const sx = c.maxX - c.minX;
      const sy = c.maxY - c.minY;
      const sz = c.maxZ - c.minZ;
      const cx = (c.minX + c.maxX) * 0.5;
      const cy = (c.minY + c.maxY) * 0.5;
      const cz = (c.minZ + c.maxZ) * 0.5;
      const mat = this.getBoxMaterial(c);

      if (c.rampAxis && c.rampLowY !== undefined && c.rampHighY !== undefined) {
        // Build clean sloped wedge matching physics ramp exactly
        const geo = new THREE.BoxGeometry(sx, sy, sz);
        const pos = geo.attributes.position;
        for (let v = 0; v < pos.count; v++) {
          const vy = pos.getY(v);
          if (vy > 0) {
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
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(cx, cy, cz);
        mesh.receiveShadow = true;
        mesh.castShadow = true;
        this.root.add(mesh);
        continue;
      }

      const geo = new THREE.BoxGeometry(sx, sy, sz);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, cy, cz);
      mesh.castShadow = c.kind === 'building' || c.kind === 'fort' || c.kind === 'container' || c.kind === 'roof';
      mesh.receiveShadow = true;
      this.root.add(mesh);

      // Decorative trim strip for roofs/forts
      if (c.accent && (c.kind === 'roof' || c.kind === 'fort')) {
        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(sx + 0.16, 0.22, sz + 0.16),
          new THREE.MeshStandardMaterial({ color: c.accent, roughness: 0.6 })
        );
        trim.position.set(cx, c.maxY - 0.12, cz);
        this.root.add(trim);
      }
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
      const trunkMat = new THREE.MeshStandardMaterial({ color: '#7a5738', roughness: 0.95 });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, palms.length);
      trunkInst.castShadow = true;

      const crownGeo = new THREE.ConeGeometry(2.6, 1.5, 6);
      crownGeo.translate(0, 6.3, 0);
      const crownMat = new THREE.MeshStandardMaterial({ color: '#2f8a3e', roughness: 0.85 });
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, palms.length);
      crownInst.castShadow = true;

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
      const trunkMat = new THREE.MeshStandardMaterial({ color: '#614631', roughness: 0.96 });
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, banyans.length);
      trunkInst.castShadow = true;

      const canopyGeo = new THREE.DodecahedronGeometry(3.1, 0);
      canopyGeo.scale(1.25, 0.78, 1.25);
      canopyGeo.translate(0, 5.1, 0);
      const canopyMat = new THREE.MeshStandardMaterial({ color: '#397a33', roughness: 0.9 });
      const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, banyans.length);
      canopyInst.castShadow = true;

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
      const mat = new THREE.MeshStandardMaterial({ color: '#458f3b', roughness: 0.95 });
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
      const mat = new THREE.MeshStandardMaterial({ color: '#7f8387', roughness: 0.95 });
      const inst = new THREE.InstancedMesh(geo, mat, rocks.length);
      inst.castShadow = true;
      inst.receiveShadow = true;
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

    const shieldMat = new THREE.MeshStandardMaterial({
      color: isPreview ? '#4ef5ff' : '#26c9ff',
      map: getProceduralTexture('kavach'),
      emissive: isPreview ? '#00e1ff' : '#0c88b8',
      emissiveIntensity: isPreview ? 0.9 : 0.65,
      transparent: true,
      opacity: isPreview ? 0.42 : 0.86,
      roughness: 0.18,
      metalness: 0.35,
    });

    const frameMat = new THREE.MeshStandardMaterial({
      color: isPreview ? '#8ef9ff' : '#102536',
      emissive: isPreview ? '#28d4ff' : '#ff7b24',
      emissiveIntensity: isPreview ? 0.7 : 0.28,
      transparent: isPreview,
      opacity: isPreview ? 0.55 : 1,
      roughness: 0.35,
      metalness: 0.7,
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

  public syncLoot(items: LootItemState[], time: number) {
    const activeIds = new Set<string>();
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.picked) continue;
      activeIds.add(item.id);

      let vis = this.lootVisuals.get(item.id);
      if (!vis) {
        vis = this.createLootVisual(item);
        this.lootVisuals.set(item.id, vis);
        this.dynamicRoot.add(vis.group);
      }
      vis.group.position.set(item.pos.x, item.pos.y, item.pos.z);
      vis.mesh.position.y = 0.42 + Math.sin(time * 2.8 + i) * 0.12;
      vis.mesh.rotation.y = time * 1.45 + i;
    }

    for (const [id, vis] of this.lootVisuals) {
      if (!activeIds.has(id)) {
        this.dynamicRoot.remove(vis.group);
        this.lootVisuals.delete(id);
      }
    }
  }

  private createLootVisual(item: LootItemState): LootVisual {
    const group = new THREE.Group();
    const color = RARITY_COLORS[item.rarity];

    let mesh: THREE.Object3D;
    if (item.kind === 'weapon' && item.weaponId) {
      const w = WEAPONS[item.weaponId];
      const wg = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.22, 1.05),
        new THREE.MeshStandardMaterial({ color: w.color, roughness: 0.4, metalness: 0.5 })
      );
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.08, 0.45),
        new THREE.MeshStandardMaterial({ color: w.accent, emissive: w.accent, emissiveIntensity: 0.35 })
      );
      stripe.position.y = 0.06;
      wg.add(body, stripe);
      mesh = wg;
    } else if (item.kind === 'medkit') {
      const mg = new THREE.Group();
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.36, 0.48),
        new THREE.MeshStandardMaterial({ color: '#f4f7fa', roughness: 0.4 })
      );
      const cross1 = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.09, 0.5),
        new THREE.MeshBasicMaterial({ color: '#ff3b30' })
      );
      const cross2 = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.26, 0.5),
        new THREE.MeshBasicMaterial({ color: '#ff3b30' })
      );
      mg.add(box, cross1, cross2);
      mesh = mg;
    } else if (item.kind === 'kavach') {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.26, 0.42, 6),
        new THREE.MeshStandardMaterial({
          color: '#2dd8ff',
          emissive: '#00a8e8',
          emissiveIntensity: 0.75,
          roughness: 0.2,
        })
      );
    } else if (item.kind === 'armor' || item.kind === 'helmet') {
      mesh = new THREE.Mesh(
        item.kind === 'helmet'
          ? new THREE.SphereGeometry(0.28, 10, 8)
          : new THREE.BoxGeometry(0.52, 0.52, 0.28),
        new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.25, roughness: 0.4 })
      );
    } else {
      mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.28, 0.32),
        new THREE.MeshStandardMaterial({ color: '#d8a645', roughness: 0.55 })
      );
    }

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.38, 2.8, 8, 1, true),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    beam.position.y = 1.4;
    group.add(mesh, beam);
    return { group, mesh, beam };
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
