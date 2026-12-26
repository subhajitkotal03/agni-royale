import * as THREE from 'three';
import type { Vec3 } from '@shared/types';

interface Tracer {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravity: number;
}

export class EffectsManager {
  private group = new THREE.Group();
  private tracers: Tracer[] = [];
  private particles: Particle[] = [];
  private sparkGeo = new THREE.BoxGeometry(0.11, 0.11, 0.11);
  private shardGeo = new THREE.OctahedronGeometry(0.22, 0);
  private flashMat = new THREE.MeshBasicMaterial({ color: '#ffd369' });
  private sparkMat = new THREE.MeshBasicMaterial({ color: '#ffae42' });
  private dustMat = new THREE.MeshBasicMaterial({ color: '#d8c7a4' });
  private hitMat = new THREE.MeshBasicMaterial({ color: '#ff3b30' });
  private kavachMat = new THREE.MeshBasicMaterial({ color: '#39e4ff' });

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  public clear() {
    for (const t of this.tracers) {
      this.group.remove(t.line);
      t.line.geometry.dispose();
    }
    this.tracers = [];
    for (const p of this.particles) {
      this.group.remove(p.mesh);
    }
    this.particles = [];
  }

  public spawnTracer(from: Vec3, to: Vec3, color = '#ffe082') {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(from.x, from.y, from.z),
      new THREE.Vector3(to.x, to.y, to.z),
    ]);
    const mat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.85,
    });
    const line = new THREE.Line(geo, mat);
    this.group.add(line);
    this.tracers.push({ line, life: 0.09, maxLife: 0.09 });
  }

  public spawnMuzzleFlash(pos: Vec3) {
    const mesh = new THREE.Mesh(this.sparkGeo, this.flashMat);
    mesh.position.set(pos.x, pos.y, pos.z);
    mesh.scale.setScalar(2.2);
    this.group.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3(0, 0.2, 0),
      life: 0.045,
      maxLife: 0.045,
      gravity: 0,
    });
  }

  public spawnImpact(pos: Vec3, kind: 'world' | 'kavach' | 'terrain' | 'flesh', count = 5) {
    const mat =
      kind === 'flesh'
        ? this.hitMat
        : kind === 'kavach'
        ? this.kavachMat
        : kind === 'terrain'
        ? this.dustMat
        : this.sparkMat;
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 140) break;
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.set(pos.x, pos.y, pos.z);
      const scale = kind === 'terrain' ? 1.4 : 0.85 + Math.random() * 0.55;
      mesh.scale.setScalar(scale);
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 7,
          2 + Math.random() * 5,
          (Math.random() - 0.5) * 7
        ),
        life: 0.25 + Math.random() * 0.2,
        maxLife: 0.45,
        gravity: 16,
      });
    }
  }

  public spawnKavachShatter(pos: Vec3) {
    for (let i = 0; i < 16; i++) {
      if (this.particles.length > 160) break;
      const mesh = new THREE.Mesh(this.shardGeo, this.kavachMat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 3.6,
        pos.y + 0.4 + Math.random() * 2.0,
        pos.z + (Math.random() - 0.5) * 0.8
      );
      this.group.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          2 + Math.random() * 6,
          (Math.random() - 0.5) * 9
        ),
        life: 0.55 + Math.random() * 0.3,
        maxLife: 0.85,
        gravity: 18,
      });
    }
  }

  public update(dt: number) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.group.remove(t.line);
        t.line.geometry.dispose();
        (t.line.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.line.material as THREE.LineBasicMaterial).opacity = (t.life / t.maxLife) * 0.85;
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.group.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const s = Math.max(0.05, p.life / p.maxLife);
      p.mesh.scale.setScalar(s);
    }
  }
}
