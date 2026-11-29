import * as THREE from 'three';

export function createAsphaltTextures() {
  const size = 512;

  // Color map
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#20242c';
  ctx.fillRect(0, 0, size, size);

  // Fine asphalt mineral aggregate
  for (let i = 0; i < 26000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 22 + Math.floor(Math.random() * 38);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Darker tire-rubber racing grooves
  const grooveGradL = ctx.createLinearGradient(96, 0, 192, 0);
  grooveGradL.addColorStop(0, 'rgba(8, 10, 14, 0)');
  grooveGradL.addColorStop(0.5, 'rgba(8, 10, 14, 0.34)');
  grooveGradL.addColorStop(1, 'rgba(8, 10, 14, 0)');
  ctx.fillStyle = grooveGradL;
  ctx.fillRect(96, 0, 96, size);

  const grooveGradR = ctx.createLinearGradient(320, 0, 416, 0);
  grooveGradR.addColorStop(0, 'rgba(8, 10, 14, 0)');
  grooveGradR.addColorStop(0.5, 'rgba(8, 10, 14, 0.34)');
  grooveGradR.addColorStop(1, 'rgba(8, 10, 14, 0)');
  ctx.fillStyle = grooveGradR;
  ctx.fillRect(320, 0, 96, size);

  // Crisp FIA track boundary white lines
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(14, 0, 11, size);
  ctx.fillRect(size - 25, 0, 11, size);

  // Subtle dashed center guidance ticks
  ctx.fillStyle = 'rgba(226, 232, 240, 0.32)';
  for (let y = 0; y < size; y += 64) {
    ctx.fillRect(253, y + 10, 6, 28);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 130);
  map.anisotropy = 8;

  // Bump / Roughness texture
  const b = document.createElement('canvas');
  b.width = 256;
  b.height = 256;
  const bCtx = b.getContext('2d');
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 90 + Math.floor(Math.random() * 110);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(x, y, 2, 2);
  }
  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 180);

  return { map, bumpMap };
}

export function createCurbTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#dc2626' : '#f8fafc';
    ctx.fillRect(0, i * 64, 64, 64);
    // Subtle weathering
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, i * 64, 8, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 210);
  tex.anisotropy = 4;
  return tex;
}

export function createGravelTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#78716c';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 11000; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const v = 95 + Math.floor(Math.random() * 65);
    ctx.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 160);
  return tex;
}

export function createGrassTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1d4428';
  ctx.fillRect(0, 0, 512, 512);
  // Subtle mowed stripes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
  for (let x = 0; x < 512; x += 64) {
    ctx.fillRect(x, 0, 32, 512);
  }
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const g = 50 + Math.floor(Math.random() * 48);
    ctx.fillStyle = `rgb(${Math.floor(g * 0.4)},${g},${Math.floor(g * 0.44)})`;
    ctx.fillRect(x, y, 3, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(70, 70);
  return tex;
}

export function createCarbonTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0c111d';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const alt = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = alt ? '#1e293b' : '#131c2e';
      ctx.fillRect(x + (alt ? 0 : 2), y + (alt ? 0 : 4), 6, 4);
      ctx.fillStyle = alt ? '#273449' : '#1a2438';
      ctx.fillRect(x + (alt ? 1 : 3), y + (alt ? 1 : 5), 4, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  return tex;
}

export function createCheckeredLineTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#f8fafc' : '#0f172a';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBannerTexture(title = 'GOGO RACING GP', accent = '#38bdf8') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#090f1d';
  ctx.fillRect(0, 0, 1024, 256);

  // Checkered borders top & bottom
  for (let x = 0; x < 1024; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? '#f8fafc' : '#0f172a';
    ctx.fillRect(x, 0, 32, 26);
    ctx.fillRect(x, 230, 32, 26);
  }

  // Glowing side accent stripes
  ctx.fillStyle = accent;
  ctx.fillRect(0, 26, 1024, 6);
  ctx.fillRect(0, 224, 1024, 6);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 84px Orbitron, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = accent;
  ctx.shadowBlur = 18;
  ctx.fillText(title, 512, 132);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSponsorBoardTexture(label, bg = '#0f172a', fg = '#38bdf8') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 116);
  ctx.fillStyle = fg;
  ctx.font = '900 54px Orbitron, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDistanceBoardTexture(meters) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 242, 146);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 78px Orbitron, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${meters}`, 128, 86);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyTexture(theme = 'sunset') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);

  if (theme === 'day') {
    grad.addColorStop(0.0, '#0c4a6e');
    grad.addColorStop(0.28, '#0284c7');
    grad.addColorStop(0.50, '#7dd3fc');
    grad.addColorStop(0.60, '#e0f2fe');
    grad.addColorStop(0.66, '#cbd5e1');
    grad.addColorStop(1.0, '#334155');
  } else if (theme === 'night') {
    grad.addColorStop(0.0, '#020617');
    grad.addColorStop(0.38, '#0b132b');
    grad.addColorStop(0.56, '#1e1b4b');
    grad.addColorStop(0.64, '#312e81');
    grad.addColorStop(0.74, '#0f172a');
    grad.addColorStop(1.0, '#020617');
  } else {
    // Golden-hour sunset
    grad.addColorStop(0.0, '#091533');
    grad.addColorStop(0.28, '#1d4ed8');
    grad.addColorStop(0.46, '#60a5fa');
    grad.addColorStop(0.56, '#fde68a');
    grad.addColorStop(0.62, '#fb923c');
    grad.addColorStop(0.68, '#ea580c');
    grad.addColorStop(0.76, '#1e293b');
    grad.addColorStop(1.0, '#0f172a');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  if (theme === 'night') {
    // Stars
    for (let i = 0; i < 420; i++) {
      const x = Math.random() * 1024;
      const y = Math.random() * 260;
      const r = Math.random() * 1.6 + 0.4;
      ctx.fillStyle = `rgba(248, 250, 252, ${0.35 + Math.random() * 0.65})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Moon glow
    const moon = ctx.createRadialGradient(740, 130, 8, 740, 130, 70);
    moon.addColorStop(0, 'rgba(241, 245, 249, 0.95)');
    moon.addColorStop(0.3, 'rgba(186, 230, 253, 0.35)');
    moon.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = moon;
    ctx.fillRect(650, 40, 180, 180);
  } else {
    // Soft clouds
    ctx.fillStyle = theme === 'day' ? 'rgba(255,255,255,0.34)' : 'rgba(254,215,170,0.22)';
    for (let i = 0; i < 28; i++) {
      const cx = Math.random() * 1024;
      const cy = 110 + Math.random() * 140;
      const rx = 45 + Math.random() * 85;
      const ry = 10 + Math.random() * 18;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing sun
    const sunX = theme === 'day' ? 320 : 512;
    const sunY = theme === 'day' ? 145 : 292;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 130);
    sunGrad.addColorStop(0, 'rgba(255, 255, 240, 1)');
    sunGrad.addColorStop(0.22, theme === 'day' ? 'rgba(254, 249, 195, 0.72)' : 'rgba(253, 224, 71, 0.78)');
    sunGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}
