import * as THREE from 'three';

// Procedural PBR Asphalt with Wet Reflective Puddle Patches (for mirror-like golden-hour reflections)
export function createAsphaltTextures() {
  const size = 512;

  // Pre-generate organic wet asphalt puddle patches (tileable along Y)
  const puddles = [
    { x: 118, y: 96, rx: 68, ry: 88, rot: 0.18, strength: 0.95 },
    { x: 382, y: 235, rx: 76, ry: 105, rot: -0.14, strength: 0.92 },
    { x: 215, y: 390, rx: 60, ry: 78, rot: 0.25, strength: 0.85 },
    { x: 86, y: 340, rx: 42, ry: 62, rot: -0.2, strength: 0.78 },
    { x: 420, y: 445, rx: 52, ry: 68, rot: 0.1, strength: 0.82 }
  ];

  // 1) Albedo Map (dark coastal tarmac + darkened wet patches + street boulevard markings)
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#23262d';
  ctx.fillRect(0, 0, size, size);

  // Subtle paving lane variation
  ctx.fillStyle = 'rgba(255, 255, 255, 0.018)';
  ctx.fillRect(0, 0, size * 0.5, size);

  // Fine mineral aggregate grain
  for (let i = 0; i < 34000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const base = 24 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${base + 2},${base + 2},${base + 4})`;
    ctx.fillRect(x, y, 1.7, 1.7);
  }

  // Rubber racing groove sheen
  const drawGroove = (cx, width, alpha) => {
    const g = ctx.createLinearGradient(cx - width, 0, cx + width, 0);
    g.addColorStop(0, 'rgba(8, 10, 14, 0)');
    g.addColorStop(0.5, `rgba(8, 10, 14, ${alpha})`);
    g.addColorStop(1, 'rgba(8, 10, 14, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - width, 0, width * 2, size);
  };
  drawGroove(144, 58, 0.34);
  drawGroove(368, 58, 0.34);

  // Darken wet asphalt patches realistically (wet stone darkens albedo by ~35%)
  puddles.forEach(p => {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    const pg = ctx.createRadialGradient(0, 0, p.rx * 0.12, 0, 0, Math.max(p.rx, p.ry));
    pg.addColorStop(0, `rgba(7, 9, 14, ${0.52 * p.strength})`);
    pg.addColorStop(0.68, `rgba(10, 13, 19, ${0.34 * p.strength})`);
    pg.addColorStop(1, 'rgba(10, 13, 19, 0)');
    ctx.fillStyle = pg;
    ctx.scale(1, p.ry / p.rx);
    ctx.beginPath();
    ctx.arc(0, 0, p.rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  // Coastal Boulevard track limit lines & dashed center line
  ctx.fillStyle = 'rgba(244, 246, 250, 0.88)';
  ctx.fillRect(14, 0, 9, size);
  ctx.fillRect(size - 23, 0, 9, size);

  // Subtle Riviera golden-white center boulevard dashes
  ctx.fillStyle = 'rgba(253, 224, 171, 0.46)';
  for (let y = 18; y < size; y += 128) {
    ctx.fillRect(size * 0.5 - 3, y, 6, 58);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 125);
  map.anisotropy = 8;

  // 2) Bump Map (fine tarmac micro-relief, smooth flat water inside puddles!)
  const b = document.createElement('canvas');
  b.width = 256;
  b.height = 256;
  const bCtx = b.getContext('2d');
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 18000; i++) {
    const v = 90 + Math.floor(Math.random() * 90);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5);
  }
  // Flatten bump inside wet puddles so mirror reflections are glassy
  puddles.forEach(p => {
    bCtx.save();
    bCtx.translate(p.x * 0.5, p.y * 0.5);
    bCtx.rotate(p.rot);
    const bg = bCtx.createRadialGradient(0, 0, 2, 0, 0, p.rx * 0.5);
    bg.addColorStop(0, 'rgba(128,128,128,0.95)');
    bg.addColorStop(0.75, 'rgba(128,128,128,0.75)');
    bg.addColorStop(1, 'rgba(128,128,128,0)');
    bCtx.fillStyle = bg;
    bCtx.scale(1, p.ry / p.rx);
    bCtx.beginPath();
    bCtx.arc(0, 0, p.rx * 0.5, 0, Math.PI * 2);
    bCtx.fill();
    bCtx.restore();
  });

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(1, 125);

  // 3) Roughness Map (dry shoulders ~0.84, rubber lines ~0.48, WET PUDDLE PATCHES ~0.05 mirror!)
  const r = document.createElement('canvas');
  r.width = 512;
  r.height = 512;
  const rCtx = r.getContext('2d');
  rCtx.fillStyle = '#d6d6d6';
  rCtx.fillRect(0, 0, 512, 512);

  const sheen = rCtx.createLinearGradient(0, 0, 512, 0);
  sheen.addColorStop(0.0, 'rgba(222,222,222,1)');
  sheen.addColorStop(0.28, 'rgba(130,130,130,1)');
  sheen.addColorStop(0.50, 'rgba(165,165,165,1)');
  sheen.addColorStop(0.72, 'rgba(130,130,130,1)');
  sheen.addColorStop(1.0, 'rgba(222,222,222,1)');
  rCtx.fillStyle = sheen;
  rCtx.fillRect(0, 0, 512, 512);

  // Paint low-roughness wet puddles (near-black = mirror reflection!)
  puddles.forEach(p => {
    rCtx.save();
    rCtx.translate(p.x, p.y);
    rCtx.rotate(p.rot);
    const rg = rCtx.createRadialGradient(0, 0, p.rx * 0.1, 0, 0, p.rx);
    rg.addColorStop(0, 'rgba(10, 10, 12, 0.96)');
    rg.addColorStop(0.62, 'rgba(22, 22, 26, 0.86)');
    rg.addColorStop(0.86, 'rgba(75, 75, 80, 0.45)');
    rg.addColorStop(1, 'rgba(140, 140, 140, 0)');
    rCtx.fillStyle = rg;
    rCtx.scale(1, p.ry / p.rx);
    rCtx.beginPath();
    rCtx.arc(0, 0, p.rx, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  });

  const roughnessMap = new THREE.CanvasTexture(r);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(1, 125);

  return { map, bumpMap, roughnessMap };
}

export function createCurbTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Miami / French Riviera Coastal GP Curbs (Turquoise-Teal, Warm White, Coral-Red)
  const cols = ['#0d9488', '#f1f5f9', '#e11d48', '#f1f5f9'];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = cols[i];
    ctx.fillRect(0, i * 64, 128, 64);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.fillRect(0, i * 64, 128, 3);
  }

  for (let i = 0; i < 750; i++) {
    ctx.fillStyle = `rgba(15, 18, 24, ${Math.random() * 0.24})`;
    ctx.fillRect(Math.random() * 128, Math.random() * 256, 4 + Math.random() * 10, 2);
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

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#94a3b8');
  grad.addColorStop(0.2, '#f1f5f9');
  grad.addColorStop(0.45, '#64748b');
  grad.addColorStop(0.7, '#e2e8f0');
  grad.addColorStop(1.0, '#334155');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  // Riviera turquoise & sunset gold safety stripe along barrier
  ctx.fillStyle = '#06b6d4';
  ctx.fillRect(0, 52, 256, 10);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 62, 256, 6);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  ctx.fillRect(0, 0, 3, 128);
  ctx.fillRect(128, 0, 3, 128);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(220, 1);
  return tex;
}

export function createSeawallTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  // Warm Riviera travertine / coastal limestone ashlar blocks
  ctx.fillStyle = '#cfc6b8';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 32) {
    const offset = ((y / 32) % 2) * 32;
    ctx.fillStyle = 'rgba(70, 64, 56, 0.25)';
    ctx.fillRect(0, y, 256, 2);
    for (let x = offset; x < 256; x += 64) {
      ctx.fillRect(x, y, 2, 32);
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,250,240,0.08)' : 'rgba(90,82,70,0.08)';
      ctx.fillRect(x + 2, y + 2, 60, 28);
      ctx.fillStyle = 'rgba(70, 64, 56, 0.25)';
    }
  }

  // Damp tide line at bottom
  const tide = ctx.createLinearGradient(0, 165, 0, 256);
  tide.addColorStop(0, 'rgba(30, 42, 46, 0)');
  tide.addColorStop(1, 'rgba(24, 38, 44, 0.65)');
  ctx.fillStyle = tide;
  ctx.fillRect(0, 165, 256, 91);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(90, 1);
  return tex;
}

export function createMarinaDeckTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Luxury yacht-club dark teak & polished wet stone decking
  ctx.fillStyle = '#231c18';
  ctx.fillRect(0, 0, 512, 512);

  for (let y = 0; y < 512; y += 24) {
    const tone = 38 + ((y * 7) % 18);
    ctx.fillStyle = `rgb(${tone + 18}, ${tone + 6}, ${tone - 4})`;
    ctx.fillRect(0, y + 2, 512, 20);
    ctx.fillStyle = '#0f0c0a';
    ctx.fillRect(0, y, 512, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

export function createGravelTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  // Warm coastal sand / terracotta promenade pavers
  ctx.fillStyle = '#b8a995';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(65, 56, 46, 0.12)';
  for (let x = 0; x < 256; x += 16) ctx.fillRect(x, 0, 2, 256);
  for (let y = 0; y < 256; y += 16) ctx.fillRect(0, y, 256, 2);

  for (let i = 0; i < 10000; i++) {
    const v = 148 + Math.floor(Math.random() * 56);
    ctx.fillStyle = `rgba(${v + 12},${v + 4},${v - 10},0.35)`;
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
  ctx.fillStyle = '#9ca392';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 220; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const rad = 12 + Math.random() * 44;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(68, 78, 60, 0.14)' : 'rgba(198, 188, 164, 0.14)';
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 18000; i++) {
    const v = 125 + Math.floor(Math.random() * 65);
    ctx.fillStyle = `rgba(${v},${v + 5},${v - 8},0.26)`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(44, 44);
  return tex;
}

export function createPalmFrondTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 128);

  // Central palm rachis spine
  ctx.strokeStyle = '#3f5f2a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(8, 64);
  ctx.quadraticCurveTo(132, 54, 248, 68);
  ctx.stroke();

  // Feathery tropical palm leaflets
  for (let i = 0; i < 34; i++) {
    const t = i / 33;
    const bx = 16 + t * 226;
    const by = 64 - Math.sin(t * Math.PI) * 5;
    const len = Math.sin(Math.pow(t, 0.75) * Math.PI) * 54 + 8;
    const droop = t * 24;

    // Upper leaflet
    const g1 = ctx.createLinearGradient(bx, by, bx + 12, by - len);
    g1.addColorStop(0, '#2e4d23');
    g1.addColorStop(0.6, '#4d7c32');
    g1.addColorStop(1, '#76a348');
    ctx.strokeStyle = g1;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + 8 + droop * 0.4, by - len * 0.65, bx + 18 + droop, by - len);
    ctx.stroke();

    // Lower leaflet
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx + 8 + droop * 0.4, by + len * 0.65, bx + 18 + droop, by + len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFoliageTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  ctx.strokeStyle = '#3b2c20';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 254);
  ctx.lineTo(128, 86);
  ctx.stroke();

  const clusters = [
    { x: 128, y: 148, r: 58, shade: 0.76 },
    { x: 82, y: 132, r: 44, shade: 0.82 },
    { x: 174, y: 130, r: 44, shade: 0.80 },
    { x: 96, y: 90, r: 42, shade: 0.92 },
    { x: 160, y: 88, r: 42, shade: 0.90 },
    { x: 128, y: 62, r: 46, shade: 1.05 }
  ];

  clusters.forEach(cl => {
    for (let i = 0; i < 80; i++) {
      const ang = Math.random() * Math.PI * 2;
      const dist = Math.sqrt(Math.random()) * cl.r;
      const lx = cl.x + Math.cos(ang) * dist;
      const ly = cl.y + Math.sin(ang) * dist * 0.82;
      const lr = 5 + Math.random() * 9;
      const s = cl.shade * (0.88 + Math.random() * 0.25);
      const r = Math.min(255, Math.floor(54 * s));
      const g = Math.min(255, Math.floor(84 * s));
      const b = Math.min(255, Math.floor(48 * s));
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
  ctx.fillStyle = '#0a0d13';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      const alt = ((x + y) / 8) % 2 === 0;
      ctx.fillStyle = alt ? '#1e2533' : '#121721';
      ctx.fillRect(x + (alt ? 0 : 2), y + (alt ? 0 : 4), 6, 4);
      ctx.fillStyle = alt ? '#2c3648' : '#18202e';
      ctx.fillRect(x + (alt ? 1 : 3), y + (alt ? 1 : 5), 4, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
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
      ctx.fillStyle = ((x / sq + y / sq) % 2 === 0) ? '#f8fafc' : '#141820';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBannerTexture(title = 'RIVIERA COASTAL GP', accent = '#f59e0b', sub = 'GOGO RACING · WATERFRONT') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');

  const bg = ctx.createLinearGradient(0, 0, 1024, 256);
  bg.addColorStop(0, '#090d16');
  bg.addColorStop(0.5, '#111827');
  bg.addColorStop(1, '#090d16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 256);

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 1024, 14);
  ctx.fillStyle = '#06b6d4';
  ctx.fillRect(0, 242, 1024, 14);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 70px Orbitron, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 512, 112);

  ctx.fillStyle = accent;
  ctx.font = '700 26px Orbitron, sans-serif';
  ctx.fillText(sub, 512, 188);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSponsorBoardTexture(label, bg = '#0b101b', fg = '#f8fafc', accent = '#f59e0b') {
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
  ctx.font = '800 44px Orbitron, sans-serif';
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
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 10;
  ctx.strokeRect(6, 6, 244, 148);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '900 76px Orbitron, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${meters}`, 128, 86);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Optical Lens Flare Sprite Textures (Main Sun Starburst, Anamorphic Streak, Hex Aperture Ghost)
export function createFlareTextures() {
  // 1) Main Sun Core + Starburst
  const c1 = document.createElement('canvas');
  c1.width = 256;
  c1.height = 256;
  const ctx1 = c1.getContext('2d');
  const g1 = ctx1.createRadialGradient(128, 128, 4, 128, 128, 126);
  g1.addColorStop(0.0, 'rgba(255, 255, 250, 1.0)');
  g1.addColorStop(0.15, 'rgba(255, 232, 175, 0.85)');
  g1.addColorStop(0.45, 'rgba(255, 168, 76, 0.28)');
  g1.addColorStop(1.0, 'rgba(255, 120, 30, 0.0)');
  ctx1.fillStyle = g1;
  ctx1.fillRect(0, 0, 256, 256);

  // Subtle 8-ray optical diffraction spikes
  ctx1.save();
  ctx1.translate(128, 128);
  for (let i = 0; i < 8; i++) {
    ctx1.rotate(Math.PI / 4);
    const rg = ctx1.createLinearGradient(0, 0, 120, 0);
    rg.addColorStop(0, 'rgba(255,248,225,0.5)');
    rg.addColorStop(1, 'rgba(255,200,120,0)');
    ctx1.fillStyle = rg;
    ctx1.beginPath();
    ctx1.moveTo(0, -2.5);
    ctx1.lineTo(120, 0);
    ctx1.lineTo(0, 2.5);
    ctx1.closePath();
    ctx1.fill();
  }
  ctx1.restore();

  // 2) Anamorphic Horizontal Golden-Cyan Streak
  const c2 = document.createElement('canvas');
  c2.width = 512;
  c2.height = 64;
  const ctx2 = c2.getContext('2d');
  const g2 = ctx2.createRadialGradient(256, 32, 4, 256, 32, 250);
  g2.addColorStop(0.0, 'rgba(255, 240, 200, 0.85)');
  g2.addColorStop(0.35, 'rgba(255, 190, 105, 0.35)');
  g2.addColorStop(0.7, 'rgba(56, 189, 248, 0.14)');
  g2.addColorStop(1.0, 'rgba(56, 189, 248, 0)');
  ctx2.fillStyle = g2;
  ctx2.fillRect(0, 0, 512, 64);

  // 3) Hexagonal Camera Lens Ghost Ring
  const c3 = document.createElement('canvas');
  c3.width = 128;
  c3.height = 128;
  const ctx3 = c3.getContext('2d');
  ctx3.translate(64, 64);
  ctx3.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const x = Math.cos(a) * 48;
    const y = Math.sin(a) * 48;
    if (i === 0) ctx3.moveTo(x, y);
    else ctx3.lineTo(x, y);
  }
  ctx3.closePath();
  const g3 = ctx3.createRadialGradient(0, 0, 12, 0, 0, 52);
  g3.addColorStop(0, 'rgba(255, 200, 130, 0.08)');
  g3.addColorStop(0.75, 'rgba(255, 185, 110, 0.32)');
  g3.addColorStop(0.95, 'rgba(56, 189, 248, 0.38)');
  g3.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx3.fillStyle = g3;
  ctx3.fill();

  const mainTex = new THREE.CanvasTexture(c1);
  const streakTex = new THREE.CanvasTexture(c2);
  const ghostTex = new THREE.CanvasTexture(c3);
  mainTex.colorSpace = THREE.SRGBColorSpace;
  streakTex.colorSpace = THREE.SRGBColorSpace;
  ghostTex.colorSpace = THREE.SRGBColorSpace;

  return { mainTex, streakTex, ghostTex };
}

// High-Dynamic-Look Equirectangular Sky & Reflection Environment (Miami / French Riviera Waterfront)
export function createSkyTexture(theme = 'golden') {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);

  if (theme === 'miami') {
    // Miami Vice Dusk (warm coral-magenta horizon, deep tropical twilight)
    grad.addColorStop(0.0, '#0f1636');
    grad.addColorStop(0.22, '#272963');
    grad.addColorStop(0.40, '#6e437a');
    grad.addColorStop(0.49, '#d96b70');
    grad.addColorStop(0.55, '#ffb26b');
    grad.addColorStop(0.60, '#ff7b54');
    grad.addColorStop(0.66, '#1c3b4d');
    grad.addColorStop(1.0, '#091520');
  } else if (theme === 'night') {
    // Monaco / Riviera Marina Starry Night
    grad.addColorStop(0.0, '#02050d');
    grad.addColorStop(0.32, '#071226');
    grad.addColorStop(0.50, '#102342');
    grad.addColorStop(0.58, '#1b3556');
    grad.addColorStop(0.64, '#0c1b2e');
    grad.addColorStop(1.0, '#040912');
  } else {
    // Photorealistic Riviera Golden Hour (Late Afternoon Mediterranean Sun)
    grad.addColorStop(0.0, '#10274a');
    grad.addColorStop(0.20, '#244b7a');
    grad.addColorStop(0.38, '#5880a6');
    grad.addColorStop(0.48, '#d4a379');
    grad.addColorStop(0.54, '#ffd08a');
    grad.addColorStop(0.59, '#f58c4b');
    grad.addColorStop(0.65, '#1d4c5e'); // Turquoise ocean reflection bounce in lower hemisphere!
    grad.addColorStop(1.0, '#0b2230');
  }

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  if (theme === 'night') {
    for (let i = 0; i < 480; i++) {
      const x = Math.random() * 1024;
      const y = Math.random() * 255;
      const r = Math.random() * 1.3 + 0.3;
      ctx.fillStyle = `rgba(230, 242, 255, ${0.25 + Math.random() * 0.75})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const moon = ctx.createRadialGradient(760, 145, 6, 760, 145, 90);
    moon.addColorStop(0, 'rgba(245, 250, 255, 0.96)');
    moon.addColorStop(0.25, 'rgba(140, 210, 245, 0.28)');
    moon.addColorStop(1, 'rgba(20, 45, 80, 0)');
    ctx.fillStyle = moon;
    ctx.fillRect(665, 50, 190, 190);
  } else {
    // Sunlit coastal clouds catching warm golden-hour rim light
    for (let i = 0; i < 46; i++) {
      const cx = Math.random() * 1024;
      const cy = 115 + Math.random() * 145;
      const rx = 55 + Math.random() * 120;
      const ry = 7 + Math.random() * 16;
      const cGrad = ctx.createRadialGradient(cx, cy - ry * 0.25, rx * 0.08, cx, cy, rx);
      if (theme === 'miami') {
        cGrad.addColorStop(0, 'rgba(255, 200, 165, 0.42)');
        cGrad.addColorStop(0.55, 'rgba(215, 105, 130, 0.20)');
        cGrad.addColorStop(1, 'rgba(110, 60, 100, 0)');
      } else {
        cGrad.addColorStop(0, 'rgba(255, 232, 185, 0.44)');
        cGrad.addColorStop(0.55, 'rgba(225, 150, 105, 0.18)');
        cGrad.addColorStop(1, 'rgba(140, 95, 90, 0)');
      }
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Golden-hour western sun disk (aligned with -X/-Z ocean direction for coherent reflections)
    const sunX = 742;
    const sunY = 236;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 5, sunX, sunY, 195);
    sunGrad.addColorStop(0, 'rgba(255, 254, 245, 1)');
    sunGrad.addColorStop(0.09, 'rgba(255, 238, 190, 0.96)');
    sunGrad.addColorStop(0.28, theme === 'miami' ? 'rgba(255, 140, 110, 0.48)' : 'rgba(255, 185, 100, 0.48)');
    sunGrad.addColorStop(1, 'rgba(255, 140, 70, 0)');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}
