import * as THREE from 'three';
import { CHARACTER_PRESETS } from '@shared/constants';
import type { CharacterPresetId } from '@shared/types';

export interface CharacterTextures {
  jacket: THREE.CanvasTexture;
  pants: THREE.CanvasTexture;
  face: THREE.CanvasTexture;
  hair: THREE.CanvasTexture;
}

const presetTexCache = new Map<CharacterPresetId, CharacterTextures>();

function shadeColor(hex: string, factor: number): string {
  const c = new THREE.Color(hex);
  c.multiplyScalar(factor);
  return `#${c.getHexString()}`;
}

function makeTex(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 2;
  return tex;
}

function createJacketTexture(primary: string, secondary: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  // Base vertical gradient (lit shoulders, subtle AO near waist)
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, shadeColor(primary, 1.15));
  g.addColorStop(0.55, primary);
  g.addColorStop(1, shadeColor(primary, 0.72));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle woven ripstop grid grain
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < 128; y += 4) ctx.fillRect(0, y, 128, 1);
  for (let x = 0; x < 128; x += 4) ctx.fillRect(x, 0, 1, 128);

  // Dark tactical shoulder yoke
  ctx.fillStyle = shadeColor(secondary, 1.05);
  ctx.fillRect(0, 0, 128, 26);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 26, 128, 3);

  // Center zipper placket & stitched seams
  ctx.fillStyle = shadeColor(secondary, 0.85);
  ctx.fillRect(61, 0, 6, 128);
  ctx.fillStyle = accent;
  ctx.fillRect(63, 6, 2, 118);

  // Chest tactical pockets (left & right)
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(22, 46, 26, 20);
  ctx.fillRect(80, 46, 26, 20);
  ctx.fillStyle = shadeColor(primary, 1.12);
  ctx.fillRect(22, 46, 26, 6);
  ctx.fillRect(80, 46, 26, 6);
  ctx.fillStyle = accent;
  ctx.fillRect(22, 52, 26, 2);
  ctx.fillRect(80, 52, 26, 2);

  // Lower rib waist band
  ctx.fillStyle = shadeColor(secondary, 0.9);
  ctx.fillRect(0, 112, 128, 16);

  return makeTex(c);
}

function createPantsTexture(secondary: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, shadeColor(secondary, 1.12));
  g.addColorStop(0.5, secondary);
  g.addColorStop(1, shadeColor(secondary, 0.65));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  // Fine tactical twill weave
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = -128; i < 256; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.strokeStyle = 'rgba(0,0,0,0.06)';
    ctx.stroke();
  }

  // Cargo pocket patches & side stripe
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(14, 34, 32, 34);
  ctx.fillRect(82, 34, 32, 34);
  ctx.fillStyle = accent;
  ctx.fillRect(62, 0, 4, 128);
  ctx.fillRect(14, 34, 32, 3);
  ctx.fillRect(82, 34, 32, 3);

  // Subtle knee articulation folds
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(0, 74, 128, 3);
  ctx.fillRect(0, 82, 128, 2);

  return makeTex(c);
}

function createFaceTexture(skinHex: string, hairHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  // Smooth warm skin shading with subtle forehead/chin AO
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, shadeColor(skinHex, 0.88));
  g.addColorStop(0.32, skinHex);
  g.addColorStop(0.7, shadeColor(skinHex, 0.96));
  g.addColorStop(1, shadeColor(skinHex, 0.78));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle warm cheek blush
  for (const cx of [48, 80]) {
    const cg = ctx.createRadialGradient(cx, 72, 2, cx, 72, 14);
    cg.addColorStop(0, 'rgba(205, 95, 78, 0.24)');
    cg.addColorStop(1, 'rgba(205, 95, 78, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, 72, 14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Note: Three.js SphereGeometry UV puts +Z (front of head) around u=0.25 or u=0.5 depending on rotation.
  // Draw face centered cleanly around u=0.5 (x=64), rotated head sphere aligns seamlessly to +Z.
  // Expressive eyebrows
  ctx.fillStyle = hairHex;
  ctx.fillRect(42, 46, 17, 4);
  ctx.fillRect(69, 46, 17, 4);

  // Crisp realistic eyes (sclera + dark iris + bright catchlight)
  for (const ex of [50, 78]) {
    ctx.fillStyle = '#f3f5f8';
    ctx.beginPath();
    ctx.ellipse(ex, 57, 7, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2d1c12';
    ctx.beginPath();
    ctx.arc(ex, 57, 3.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0a0a0d';
    ctx.beginPath();
    ctx.arc(ex, 57, 2.0, 0, Math.PI * 2);
    ctx.fill();

    // Catchlight glint
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(ex - 1.3, 55.6, 1.1, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash line
    ctx.strokeStyle = shadeColor(hairHex, 0.85);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ex, 58, 7.2, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }

  // Nose bridge shadow & tip highlight
  ctx.fillStyle = 'rgba(110, 62, 38, 0.25)';
  ctx.fillRect(62, 58, 4, 15);
  ctx.fillStyle = 'rgba(255, 228, 200, 0.35)';
  ctx.beginPath();
  ctx.arc(64, 71, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Confident subtle lips
  ctx.strokeStyle = 'rgba(145, 68, 56, 0.72)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(54, 86);
  ctx.quadraticCurveTo(64, 90, 74, 86);
  ctx.stroke();

  return makeTex(c);
}

function createHairTexture(hairHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = hairHex;
  ctx.fillRect(0, 0, 64, 64);
  for (let x = 0; x < 64; x += 2) {
    ctx.fillStyle = x % 4 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.2)';
    ctx.fillRect(x, 0, 1, 64);
  }
  return makeTex(c);
}

export function getCharacterTextures(preset: CharacterPresetId): CharacterTextures {
  const existing = presetTexCache.get(preset);
  if (existing) return existing;
  const p = CHARACTER_PRESETS[preset];
  const texs: CharacterTextures = {
    jacket: createJacketTexture(p.primaryColor, p.secondaryColor, p.accentColor),
    pants: createPantsTexture(p.secondaryColor, p.accentColor),
    face: createFaceTexture(p.skinTone, p.hairColor),
    hair: createHairTexture(p.hairColor),
  };
  presetTexCache.set(preset, texs);
  return texs;
}
