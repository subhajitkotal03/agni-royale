import * as THREE from 'three';
import type { Vec3 } from '@shared/types';

interface PooledTracer {
  line: THREE.Line;
  posAttr: THREE.BufferAttribute;
  mat: THREE.LineBasicMaterial;
  life: number;
  maxLife: number;
  active: boolean;
}

interface PooledParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
  baseScale: number;
  active: boolean;
}

const MAX_TRACERS = 28;
const MAX_PARTICLES = 96;

export class EffectsManager {
  private group = new THREE.Group();
  private tracers: PooledTracer[] = [];
  private particles: PooledParticle[] = [];
  private tracerCursor = 0;
  private particleCursor = 0;

  private sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
  private flashMat = new THREE.MeshBasicMaterial({ color: '#ffd369' });
  private sparkMat = new THREE.MeshBasicMaterial({ color: '#ffae42' });
  private dustMat = new THREE.MeshBasicMaterial({ color: '#d8c7a4' });
  private hitMat = new THREE.MeshBasicMaterial({ color: '#ff3b30' });
  private kavachMat = new THREE.MeshBasicMaterial({ color: '#39e4ff' });

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    // Pre-allocate pools once at startup (zero GC churn during combat!)
    for (let i = 0; i < MAX_TRACERS; i++) {
      const geo = new THREE.BufferGeometry();
      const arr = new Float32Array(6);
      const posAttr = new THREE.BufferAttribute(arr, 3);
      geo.setAttribute('position', posAttr);
      const mat = new THREE.LineBasicMaterial({ color: '#ffe082', transparent: true, opacity: 0.85 });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      this.group.add(line);
      this.tracers.push({ line, posAttr, mat, life: 0, maxLife: 0.085, active: false });
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const mesh = new THREE.Mesh(this.sparkGeo, this.sparkMat);
      mesh.visible = false;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.35,
        gravity: 16,
        baseScale: 1,
        active: false,
      });
    }
  }

  public clear() {
    for (let i = 0; i < this.tracers.length; i++) {
      this.tracers[i].active = false;
      this.tracers[i].line.visible = false;
    }
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
      this.particles[i].mesh.visible = false;
    }
  }

  public spawnTracer(from: Vec3, to: Vec3, color = '#ffe082') {
    const t = this.tracers[this.tracerCursor];
    this.tracerCursor = (this.tracerCursor + 1) % MAX_TRACERS;
    const arr = t.posAttr.array as Float32Array;
    arr[0] = from.x;
    arr[1] = from.y;
    arr[2] = from.z;
    arr[3] = to.x;
    arr[4] = to.y;
    arr[5] = to.z;
    t.posAttr.needsUpdate = true;
    t.mat.color.set(color);
    t.mat.opacity = 0.85;
    t.life = 0.085;
    t.maxLife = 0.085;
    t.active = true;
    t.line.visible = true;
  }

  public spawnMuzzleFlash(pos: Vec3) {
    const p = this.particles[this.particleCursor];
    this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
    p.mesh.material = this.flashMat;
    p.mesh.position.set(pos.x, pos.y, pos.z);
    p.baseScale = 2.1;
    p.mesh.scale.setScalar(p.baseScale);
    p.vel.set(0, 0.2, 0);
    p.life = 0.045;
    p.maxLife = 0.045;
    p.gravity = 0;
    p.active = true;
    p.mesh.visible = true;
  }

  public spawnImpact(pos: Vec3, kind: 'world' | 'kavach' | 'terrain' | 'flesh', count = 4) {
    const mat =
      kind === 'flesh'
        ? this.hitMat
        : kind === 'kavach'
        ? this.kavachMat
        : kind === 'terrain'
        ? this.dustMat
        : this.sparkMat;
    const scale = kind === 'terrain' ? 1.35 : 0.9;

    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      p.mesh.material = mat;
      p.mesh.position.set(pos.x, pos.y, pos.z);
      p.baseScale = scale + Math.random() * 0.4;
      p.mesh.scale.setScalar(p.baseScale);
      p.vel.set((Math.random() - 0.5) * 7, 2 + Math.random() * 4.5, (Math.random() - 0.5) * 7);
      p.life = 0.22 + Math.random() * 0.16;
      p.maxLife = 0.38;
      p.gravity = 16;
      p.active = true;
      p.mesh.visible = true;
    }
  }

  public spawnKavachShatter(pos: Vec3) {
    for (let i = 0; i < 12; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      p.mesh.material = this.kavachMat;
      p.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 3.4,
        pos.y + 0.4 + Math.random() * 1.9,
        pos.z + (Math.random() - 0.5) * 0.8
      );
      p.baseScale = 1.9;
      p.mesh.scale.setScalar(p.baseScale);
      p.vel.set((Math.random() - 0.5) * 9, 2 + Math.random() * 6, (Math.random() - 0.5) * 9);
      p.life = 0.48 + Math.random() * 0.25;
      p.maxLife = 0.72;
      p.gravity = 18;
      p.active = true;
      p.mesh.visible = true;
    }
  }

  public update(dt: number) {
    for (let i = 0; i < this.tracers.length; i++) {
      const t = this.tracers[i];
      if (!t.active) continue;
      t.life -= dt;
      if (t.life <= 0) {
        t.active = false;
        t.line.visible = false;
      } else {
        t.mat.opacity = (t.life / t.maxLife) * 0.85;
      }
    }

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.x += p.vel.x * dt;
      p.mesh.position.y += p.vel.y * dt;
      p.mesh.position.z += p.vel.z * dt;
      p.mesh.scale.setScalar(p.baseScale * Math.max(0.08, p.life / p.maxLife));
    }
  }
}
