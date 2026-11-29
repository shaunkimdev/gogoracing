import * as THREE from 'three';

export function createAsphaltTextures() {
  const size = 512;

  // 1) Color Map (realistic weathered dark motorsport tarmac)
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#25272c';
  ctx.fillRect(0, 0, size, size);

  // Subtle longitudinal paving lanes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
  ctx.fillRect(0, 0, size * 0.5, size);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.04)';
  ctx.fillRect(size * 0.5 - 2, 0, 4, size);

  // Fine stone aggregate grain (desaturated mineral tones)
  for (let i = 0; i < 36000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const base = 24 + Math.floor(Math.random() * 34);
    const warm = Math.random() > 0.7 ? 2 : 0;
    ctx.fillStyle = `rgb(${base + warm},${base + 1},${base + 2})`;
    ctx.fillRect(x, y, 1.8, 1.8);
  }

  // Polished darker rubber racing lines (dual wheel tracks)
  const drawGroove = (cx, width, alpha) => {
    const g = ctx.createLinearGradient(cx - width, 0, cx + width, 0);
    g.addColorStop(0, 'rgba(10, 11, 13, 0)');
    g.addColorStop(0.5, `rgba(10, 11, 13, ${alpha})`);
    g.addColorStop(1, 'rgba(10, 11, 13, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - width, 0, width * 2, size);
  };
  drawGroove(145, 58, 0.36);
  drawGroove(367, 58, 0.36);
  drawGroove(256, 36, 0.14);

  // Subtle weathered white FIA track limit lines
  ctx.fillStyle = 'rgba(232, 236, 240, 0.88)';
  ctx.fillRect(14, 0, 10, size);
  ctx.fillRect(size - 24, 0, 10, size);
  // Micro wear on paint lines
  for (let i = 0; i < 450; i++) {
    ctx.fillStyle = 'rgba(34, 36, 40, 0.45)';
    ctx.fillRect(14 + Math.random() * 10, Math.random() * size, 2, 3);
    ctx.fillRect(size - 24 + Math.random() * 10, Math.random() * size, 2, 3);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 140);
  map.anisotropy = 8;

  // 2) Bump Map (fine tarmac relief)
  const b = document.createElement('canvas');
  b.width = 256;
  b.height = 256;
  const bCtx = b.getContext('2d');
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 20000; i++) {
    const v = 88 + Math.floor(Math.random() * 96);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(Math.random() * 256, Math.random() * 256, 1.6, 1.6);
  }
  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 200);

  // 3) Roughness Map (slightly smoother specular sheen on rubber racing grooves, matte shoulders)
  const r = document.createElement('canvas');
  r.width = 256;
  r.height = 256;
  const rCtx = r.getContext('2d');
  rCtx.fillStyle = '#d4d4d4'; // ~0.83 rough edges
  rCtx.fillRect(0, 0, 256, 256);
  const sheen = rCtx.createLinearGradient(0, 0, 256, 0);
  sheen.addColorStop(0.0, 'rgba(220,220,220,1)');
  sheen.addColorStop(0.28, 'rgba(135,135,135,1)');
  sheen.addColorStop(0.50, 'rgba(165,165,165,1)');
  sheen.addColorStop(0.72, 'rgba(135,135,135,1)');
  sheen.addColorStop(1.0, 'rgba(220,220,220,1)');
  rCtx.fillStyle = sheen;
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 6000; i++) {
    const v = 130 + Math.floor(Math.random() * 80);
    rCtx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    rCtx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const roughnessMap = new THREE.CanvasTexture(r);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 140);

  return { map, bumpMap, roughnessMap };
}

export function createCurbTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');

  for (let i = 0; i < 4; i++) {
    // Realistic motorsport desaturated red & warm concrete white
    ctx.fillStyle = i % 2 === 0 ? '#a82328' : '#d6d8dc';
    ctx.fillRect(0, i * 64, 128, 64);

    // Concrete block joints
    ctx.fillStyle = 'rgba(15, 18, 22, 0.35)';
    ctx.fillRect(0, i * 64, 128, 3);
  }

  // Rubber tire scuff marks along inner edge
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 128;
    const y = Math.random() * 256;
    ctx.fillStyle = `rgba(18, 20, 24, ${Math.random() * 0.28})`;
    ctx.fillRect(x, y, 4 + Math.random() * 10, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 220);
  tex.anisotropy = 4;
  return tex;
}

export function createArmcoTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');

  // Corrugated steel W-beam shading
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#64748b');
  grad.addColorStop(0.18, '#cbd5e1');
  grad.addColorStop(0.35, '#7c8aa0');
  grad.addColorStop(0.50, '#475569');
  grad.addColorStop(0.65, '#cbd5e1');
  grad.addColorStop(0.84, '#94a3b8');
  grad.addColorStop(1.0, '#334155');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Subtle vertical steel panel seams & rivets
  ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
  ctx.fillRect(0, 0, 3, 128);
  ctx.fillRect(128, 0, 3, 128);

  // Metallic grain noise
  for (let i = 0; i < 2400; i++) {
    const v = 130 + Math.floor(Math.random() * 70);
    ctx.fillStyle = `rgba(${v},${v + 4},${v + 10},0.08)`;
    ctx.fillRect(Math.random() * 256, Math.random() * 128, 3, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(220, 1);
  return tex;
}

export function createGravelTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#736c63';
  ctx.fillRect(0, 0, 256, 256);

  // Raked FIA gravel trap striations
  ctx.fillStyle = 'rgba(30, 26, 22, 0.14)';
  for (let x = 0; x < 256; x += 12) {
    ctx.fillRect(x, 0, 4, 256);
  }
  for (let i = 0; i < 14000; i++) {
    const v = 86 + Math.floor(Math.random() * 68);
    ctx.fillStyle = `rgb(${v + 4},${v},${v - 7})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 180);
  return tex;
}

export function createGroundDetailTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  // Neutral natural base so terrain vertex colors tint it realistically
  ctx.fillStyle = '#9aa192';
  ctx.fillRect(0, 0, 512, 512);

  // Natural soil/meadow organic patches
  for (let i = 0; i < 240; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const rad = 12 + Math.random() * 44;
    const dark = Math.random() > 0.5;
    ctx.fillStyle = dark ? 'rgba(65, 72, 58, 0.14)' : 'rgba(175, 178, 154, 0.12)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 22000; i++) {
    const v = 120 + Math.floor(Math.random() * 65);
    ctx.fillStyle = `rgba(${v},${v + 4},${v - 8},0.28)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(48, 48);
  return tex;
}

// Realistic alpha-tested Mediterranean / Alpine Tree Canopy Texture (NO cartoon cones!)
export function createFoliageTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Dark inner trunk & main boughs
  ctx.strokeStyle = '#33261d';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 254);
  ctx.lineTo(128, 86);
  ctx.stroke();

  ctx.lineWidth = 5;
  const branches = [
    [128, 178, 66, 134],
    [128, 170, 190, 128],
    [128, 135, 78, 86],
    [128, 132, 178, 84],
    [128, 102, 98, 56],
    [128, 102, 160, 56]
  ];
  branches.forEach(([x1, y1, x2, y2]) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  });

  // Layered realistic desaturated pine/olive foliage clusters with sunlit tops & dark undersides
  const clusters = [
    { x: 128, y: 150, r: 58, shade: 0.72 },
    { x: 82, y: 132, r: 44, shade: 0.78 },
    { x: 174, y: 130, r: 44, shade: 0.76 },
    { x: 94, y: 90, r: 42, shade: 0.88 },
    { x: 162, y: 88, r: 42, shade: 0.86 },
    { x: 128, y: 62, r: 46, shade: 1.0 },
    { x: 128, y: 112, r: 50, shade: 0.9 }
  ];

  clusters.forEach(cl => {
    for (let i = 0; i < 85; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * cl.r;
      const lx = cl.x + Math.cos(ang) * dist;
      const ly = cl.y + Math.sin(ang) * dist * 0.82;
      const lr = 5 + Math.random() * 9;

      // Top of cluster slightly warmer sunlit olive, bottom darker shadow green
      const verticalLight = 1.08 - ((ly - (cl.y - cl.r)) / (cl.r * 2)) * 0.42;
      const s = cl.shade * verticalLight * (0.85 + Math.random() * 0.25);
      const r = Math.min(255, Math.floor(46 * s));
      const g = Math.min(255, Math.floor(72 * s));
      const b = Math.min(255, Math.floor(44 * s));

      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      ctx.ellipse(lx, ly, lr, lr * 0.75, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCarbonTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0c0f16';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const alt = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = alt ? '#1d2432' : '#131822';
      ctx.fillRect(x + (alt ? 0 : 2), y + (alt ? 0 : 4), 6, 4);
      ctx.fillStyle = alt ? '#283142' : '#19202d';
      ctx.fillRect(x + (alt ? 1 : 3), y + (alt ? 1 : 5), 4, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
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
      ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#e5e7eb' : '#181a1f';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  // Subtle rubber wear across start line
  for (let i = 0; i < 1200; i++) {
    ctx.fillStyle = 'rgba(20, 22, 26, 0.25)';
    ctx.fillRect(Math.random() * 512, Math.random() * 128, 3, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBannerTexture(title = 'GOGO RACING GP', accent = '#e11d48') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0d1117';
  ctx.fillRect(0, 0, 1024, 256);

  // Subtle brushed aluminum sheen
  const g = ctx.createLinearGradient(0, 0, 1024, 0);
  g.addColorStop(0, 'rgba(255,255,255,0.03)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.09)');
  g.addColorStop(1, 'rgba(255,255,255,0.03)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1024, 256);

  // Precision FIA top/bottom trim
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 1024, 14);
  ctx.fillRect(0, 242, 1024, 14);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 78px Orbitron, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 512, 130);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSponsorBoardTexture(label, bg = '#11151d', fg = '#e2e8f0', accent = '#ef4444') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 18, 128);
  ctx.fillRect(494, 0, 18, 128);
  ctx.fillStyle = fg;
  ctx.font = '800 48px Orbitron, sans-serif';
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
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 12;
  ctx.strokeRect(6, 6, 244, 148);
  ctx.fillStyle = '#0f172a';
  ctx.font = '900 76px Orbitron, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${meters}`, 128, 86);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Photorealistic Atmospheric Sky Dome + Equirectangular Reflection Environment
export function createSkyTexture(theme = 'sunset') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);

  if (theme === 'day') {
    grad.addColorStop(0.0, '#1e3a5f');
    grad.addColorStop(0.24, '#3b6d9c');
    grad.addColorStop(0.44, '#7aa4c9');
    grad.addColorStop(0.55, '#c7d9e8');
    grad.addColorStop(0.60, '#e4dfd7'); // Natural atmospheric horizon haze
    grad.addColorStop(0.66, '#7a807a');
    grad.addColorStop(1.0, '#2c312e');
  } else if (theme === 'night') {
    grad.addColorStop(0.0, '#02040a');
    grad.addColorStop(0.32, '#080e1f');
    grad.addColorStop(0.50, '#141d38');
    grad.addColorStop(0.59, '#232946');
    grad.addColorStop(0.65, '#111524');
    grad.addColorStop(1.0, '#05070d');
  } else {
    // Cinematic Gran Turismo Golden Hour / Alpine Dusk
    grad.addColorStop(0.0, '#0d1b36');
    grad.addColorStop(0.22, '#24406e');
    grad.addColorStop(0.40, '#5a6e8c');
    grad.addColorStop(0.50, '#c89b7b');
    grad.addColorStop(0.57, '#f2b880');
    grad.addColorStop(0.62, '#d97a4a');
    grad.addColorStop(0.69, '#3e3838');
    grad.addColorStop(1.0, '#17191d');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  if (theme === 'night') {
    for (let i = 0; i < 450; i++) {
      const x = Math.random() * 1024;
      const y = Math.random() * 255;
      const r = Math.random() * 1.3 + 0.3;
      ctx.fillStyle = `rgba(230, 240, 255, ${0.25 + Math.random() * 0.7})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const moon = ctx.createRadialGradient(730, 130, 6, 730, 130, 85);
    moon.addColorStop(0, 'rgba(245, 248, 255, 0.95)');
    moon.addColorStop(0.25, 'rgba(180, 205, 240, 0.25)');
    moon.addColorStop(1, 'rgba(30, 45, 80, 0)');
    ctx.fillStyle = moon;
    ctx.fillRect(640, 40, 180, 180);
  } else {
    // Soft realistic sunlit clouds (multiple overlapping blurred puffs)
    for (let i = 0; i < 42; i++) {
      const cx = Math.random() * 1024;
      const cy = 120 + Math.random() * 135;
      const rx = 50 + Math.random() * 110;
      const ry = 8 + Math.random() * 16;
      const cGrad = ctx.createRadialGradient(cx, cy - ry * 0.2, rx * 0.1, cx, cy, rx);
      if (theme === 'day') {
        cGrad.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
        cGrad.addColorStop(0.6, 'rgba(230, 236, 242, 0.16)');
        cGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      } else {
        cGrad.addColorStop(0, 'rgba(255, 214, 170, 0.36)');
        cGrad.addColorStop(0.55, 'rgba(180, 120, 100, 0.16)');
        cGrad.addColorStop(1, 'rgba(120, 80, 90, 0)');
      }
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Realistic atmospheric sun disk + soft Mie scatter halo
    const sunX = theme === 'day' ? 310 : 512;
    const sunY = theme === 'day' ? 140 : 284;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 5, sunX, sunY, 170);
    sunGrad.addColorStop(0, 'rgba(255, 252, 242, 1)');
    sunGrad.addColorStop(0.08, 'rgba(255, 244, 214, 0.92)');
    sunGrad.addColorStop(0.28, theme === 'day' ? 'rgba(255, 245, 220, 0.26)' : 'rgba(255, 188, 120, 0.42)');
    sunGrad.addColorStop(1, 'rgba(255, 160, 90, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(sunX - 180, sunY - 180, 360, 360);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}
