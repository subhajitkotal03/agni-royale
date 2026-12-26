import * as THREE from 'three';

type TextureKey =
  | 'sandstone'
  | 'terracotta'
  | 'concrete'
  | 'wood'
  | 'container'
  | 'metal'
  | 'bazaar'
  | 'road'
  | 'kavach'
  | 'ground_detail';

const cache = new Map<TextureKey, THREE.CanvasTexture>();

function makeCanvas(size = 256): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalize(canvas: HTMLCanvasElement, repeat = 2): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function getProceduralTexture(key: TextureKey): THREE.CanvasTexture {
  const existing = cache.get(key);
  if (existing) return existing;

  let tex: THREE.CanvasTexture;

  if (key === 'sandstone') {
    const [c, ctx] = makeCanvas(256);
    ctx.fillStyle = '#e8dfd1';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) {
      const y = row * 32;
      const offset = (row % 2) * 32;
      for (let col = -1; col < 5; col++) {
        const x = col * 64 + offset;
        const shade = 216 + Math.floor(Math.sin(row * 7 + col * 13) * 14);
        ctx.fillStyle = `rgb(${shade}, ${shade - 10}, ${shade - 26})`;
        ctx.fillRect(x + 2, y + 2, 60, 28);
      }
    }
    // Subtle speckle grain
    for (let i = 0; i < 900; i++) {
      const gx = (i * 73) % 256;
      const gy = (i * 137) % 256;
      ctx.fillStyle = i % 2 ? 'rgba(90,65,40,0.08)' : 'rgba(255,248,235,0.09)';
      ctx.fillRect(gx, gy, 2, 2);
    }
    tex = finalize(c, 2);
  } else if (key === 'terracotta') {
    const [c, ctx] = makeCanvas(256);
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 12; row++) {
      const y = row * 22;
      const grad = ctx.createLinearGradient(0, y, 0, y + 22);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(0.55, '#d6d6d6');
      grad.addColorStop(1, '#8c8c8c');
      ctx.fillStyle = grad;
      ctx.fillRect(0, y, 256, 22);
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 2;
      for (let col = 0; col < 8; col++) {
        ctx.beginPath();
        ctx.moveTo(col * 32 + (row % 2) * 16, y);
        ctx.lineTo(col * 32 + (row % 2) * 16, y + 22);
        ctx.stroke();
      }
    }
    tex = finalize(c, 3);
  } else if (key === 'container') {
    const [c, ctx] = makeCanvas(256);
    ctx.fillStyle = '#e0e0e0';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 16) {
      const g = ctx.createLinearGradient(x, 0, x + 16, 0);
      g.addColorStop(0, '#a6a6a6');
      g.addColorStop(0.25, '#f2f2f2');
      g.addColorStop(0.6, '#d9d9d9');
      g.addColorStop(1, '#8c8c8c');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, 16, 256);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, 0, 256, 12);
    ctx.fillRect(0, 244, 256, 12);
    tex = finalize(c, 2);
  } else if (key === 'wood') {
    const [c, ctx] = makeCanvas(256);
    ctx.fillStyle = '#d4c3aa';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 32) {
      const tone = 200 + ((y * 3) % 30);
      ctx.fillStyle = `rgb(${tone}, ${tone - 22}, ${tone - 48})`;
      ctx.fillRect(0, y + 1, 256, 30);
      ctx.fillStyle = 'rgba(70,40,15,0.22)';
      ctx.fillRect(0, y, 256, 2);
    }
    // Cross brace framing
    ctx.strokeStyle = 'rgba(85,55,25,0.35)';
    ctx.lineWidth = 10;
    ctx.strokeRect(10, 10, 236, 236);
    ctx.beginPath();
    ctx.moveTo(12, 12);
    ctx.lineTo(244, 244);
    ctx.stroke();
    tex = finalize(c, 1);
  } else if (key === 'bazaar') {
    const [c, ctx] = makeCanvas(256);
    ctx.fillStyle = '#f2e8dc';
    ctx.fillRect(0, 0, 256, 256);
    // Decorative Indian motif border strip
    ctx.fillStyle = 'rgba(215, 110, 42, 0.35)';
    ctx.fillRect(0, 26, 256, 16);
    ctx.fillRect(0, 212, 256, 16);
    ctx.fillStyle = 'rgba(255, 200, 75, 0.45)';
    for (let x = 8; x < 256; x += 24) {
      ctx.beginPath();
      ctx.moveTo(x, 34);
      ctx.lineTo(x + 8, 26);
      ctx.lineTo(x + 16, 34);
      ctx.lineTo(x + 8, 42);
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 650; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(130,90,60,0.06)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect((i * 59) % 256, (i * 97) % 256, 3, 2);
    }
    tex = finalize(c, 1.5);
  } else if (key === 'metal') {
    const [c, ctx] = makeCanvas(256);
    ctx.fillStyle = '#d7dde3';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 64) {
      ctx.fillStyle = 'rgba(40,55,70,0.12)';
      ctx.fillRect(0, y, 256, 3);
      for (let x = 16; x < 256; x += 32) {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.arc(x, y + 10, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    tex = finalize(c, 2);
  } else if (key === 'kavach') {
    const [c, ctx] = makeCanvas(256);
    ctx.fillStyle = '#0d2e47';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#47e1ff';
    ctx.lineWidth = 3;
    const r = 24;
    const h = r * Math.sqrt(3);
    for (let row = -1; row < 8; row++) {
      for (let col = -1; col < 8; col++) {
        const cx = col * r * 1.5;
        const cy = row * h + (col % 2 ? h / 2 : 0);
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (Math.PI / 3) * k;
          const px = cx + Math.cos(ang) * (r - 2);
          const py = cy + Math.sin(ang) * (r - 2);
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = (row + col) % 3 === 0 ? 'rgba(65,220,255,0.24)' : 'rgba(20,130,195,0.14)';
        ctx.fill();
        ctx.stroke();
      }
    }
    // Diagonal energy sheen
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, 'rgba(255,255,255,0.0)');
    grad.addColorStop(0.5, 'rgba(130,248,255,0.22)');
    grad.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    tex = finalize(c, 2);
  } else if (key === 'ground_detail') {
    const [c, ctx] = makeCanvas(256);
    ctx.fillStyle = '#e5e5e5';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2200; i++) {
      const x = (i * 47 + Math.floor(i / 5) * 19) % 256;
      const y = (i * 91 + Math.floor(i / 7) * 31) % 256;
      const v = 205 + (i % 45);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2 + (i % 3), 2 + (i % 2));
    }
    tex = finalize(c, 18);
  } else {
    // concrete / road default
    const [c, ctx] = makeCanvas(256);
    ctx.fillStyle = '#d6d4cf';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1600; i++) {
      const v = 195 + (i % 40);
      ctx.fillStyle = `rgba(${v},${v},${v - 3},0.35)`;
      ctx.fillRect((i * 61) % 256, (i * 113) % 256, 3, 3);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.09)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 126, 126);
    ctx.strokeRect(129, 1, 126, 126);
    ctx.strokeRect(1, 129, 126, 126);
    ctx.strokeRect(129, 129, 126, 126);
    tex = finalize(c, 2);
  }

  cache.set(key, tex);
  return tex;
}

export function createSkyDomeTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512);
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0.0, '#1e66b8');
  g.addColorStop(0.36, '#5bb4e8');
  g.addColorStop(0.60, '#a8dff2');
  g.addColorStop(0.75, '#ffe0b3');
  g.addColorStop(1.0, '#ffd49e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Seamless horizontally wrapped soft cumulus puffs (zero seam, zero hard edges)
  const drawPuff = (cx: number, cy: number, r: number, alpha: number) => {
    for (const shift of [-512, 0, 512]) {
      const x = cx + shift;
      const rg = ctx.createRadialGradient(x, cy, r * 0.1, x, cy, r);
      rg.addColorStop(0, `rgba(255,253,248,${alpha})`);
      rg.addColorStop(0.55, `rgba(255,250,242,${alpha * 0.55})`);
      rg.addColorStop(1, 'rgba(255,250,242,0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(x, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  for (let i = 0; i < 14; i++) {
    const baseX = ((i * 73 + 40) % 512);
    const baseY = 195 + Math.sin(i * 1.9) * 28;
    const baseR = 26 + (i % 3) * 10;
    drawPuff(baseX, baseY, baseR, 0.34);
    drawPuff(baseX + baseR * 0.72, baseY + 5, baseR * 0.76, 0.28);
    drawPuff(baseX - baseR * 0.68, baseY + 6, baseR * 0.72, 0.26);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
