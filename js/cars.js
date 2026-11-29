import * as THREE from 'three';
import { CAR_CATALOG } from './carCatalog.js?v=2.4';
import { createCarbonTexture } from './textures.js?v=2.4';

let sharedCarbonTex = null;
function getCarbonTex() {
  if (!sharedCarbonTex) sharedCarbonTex = createCarbonTexture();
  return sharedCarbonTex;
}

// 2D Side-Profile Silhouettes (x = z-axis length [-2.35 front .. +2.35 rear], y = height)
function createBodyProfileShape(style) {
  const s = new THREE.Shape();

  if (style === 'hypercar') {
    s.moveTo(-2.38, 0.24);
    s.lineTo(-2.22, 0.44);
    s.quadraticCurveTo(-1.75, 0.62, -1.15, 0.68);
    s.quadraticCurveTo(-0.55, 0.96, 0.05, 1.02);
    s.quadraticCurveTo(0.85, 0.98, 1.55, 0.78);
    s.lineTo(2.26, 0.68);
    s.lineTo(2.34, 0.34);
    s.lineTo(2.12, 0.20);
    s.lineTo(-2.25, 0.18);
    s.closePath();
  } else if (style === 'prototype') {
    s.moveTo(-2.45, 0.20);
    s.lineTo(-2.20, 0.42);
    s.quadraticCurveTo(-1.55, 0.56, -0.95, 0.58);
    s.quadraticCurveTo(-0.45, 1.02, 0.15, 1.04);
    s.quadraticCurveTo(0.75, 0.96, 1.25, 0.64);
    s.lineTo(2.28, 0.58);
    s.lineTo(2.38, 0.28);
    s.lineTo(-2.30, 0.18);
    s.closePath();
  } else if (style === 'jdm') {
    s.moveTo(-2.22, 0.24);
    s.lineTo(-2.14, 0.54);
    s.quadraticCurveTo(-1.60, 0.68, -0.95, 0.72);
    s.lineTo(-0.42, 1.14);
    s.lineTo(0.45, 1.14);
    s.quadraticCurveTo(1.05, 0.96, 1.48, 0.80);
    s.lineTo(2.14, 0.76);
    s.lineTo(2.20, 0.34);
    s.lineTo(-2.12, 0.22);
    s.closePath();
  } else if (style === 'muscle') {
    s.moveTo(-2.36, 0.24);
    s.lineTo(-2.32, 0.66);
    s.quadraticCurveTo(-1.65, 0.76, -0.82, 0.78);
    s.lineTo(-0.28, 1.16);
    s.lineTo(0.52, 1.14);
    s.quadraticCurveTo(1.28, 0.95, 1.98, 0.80);
    s.lineTo(2.32, 0.74);
    s.lineTo(2.34, 0.34);
    s.lineTo(-2.26, 0.22);
    s.closePath();
  } else {
    // GT3 race coupe (default)
    s.moveTo(-2.32, 0.22);
    s.lineTo(-2.18, 0.50);
    s.quadraticCurveTo(-1.65, 0.66, -1.02, 0.70);
    s.quadraticCurveTo(-0.48, 1.08, 0.10, 1.10);
    s.quadraticCurveTo(0.85, 1.06, 1.56, 0.78);
    s.lineTo(2.24, 0.72);
    s.lineTo(2.30, 0.32);
    s.lineTo(-2.20, 0.20);
    s.closePath();
  }
  return s;
}

function createWheelAssembly(rimColor, caliperColor, radius = 0.37) {
  const wg = new THREE.Group();

  // Tire rubber with slight chamfered look
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0b0d11, roughness: 0.86, metalness: 0.05 });
  const tireGeo = new THREE.CylinderGeometry(radius, radius, 0.33, 24);
  tireGeo.rotateZ(Math.PI / 2);
  wg.add(new THREE.Mesh(tireGeo, tireMat));

  // Recessed outer alloy rim barrel
  const rimMat = new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.86, roughness: 0.2 });
  const rimRingGeo = new THREE.CylinderGeometry(radius * 0.72, radius * 0.72, 0.34, 20);
  rimRingGeo.rotateZ(Math.PI / 2);
  wg.add(new THREE.Mesh(rimRingGeo, rimMat));

  // Inner dark barrel cavity
  const cavityMat = new THREE.MeshStandardMaterial({ color: 0x090b0f, roughness: 0.7 });
  const cavityGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, 0.35, 16);
  cavityGeo.rotateZ(Math.PI / 2);
  wg.add(new THREE.Mesh(cavityGeo, cavityMat));

  // Metallic brake rotor disc inside wheel
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.9, roughness: 0.3 });
  const rotorGeo = new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, 0.355, 16);
  rotorGeo.rotateZ(Math.PI / 2);
  wg.add(new THREE.Mesh(rotorGeo, rotorMat));

  // 5-Spoke forged alloy design on both sides
  const spokeMat = new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.9, roughness: 0.18 });
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.365, 0.042, radius * 1.32), spokeMat);
    spoke.rotation.x = ang;
    wg.add(spoke);
  }

  // Center lock nut
  const nut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.05, 0.38, 10),
    new THREE.MeshStandardMaterial({ color: caliperColor, metalness: 0.7, roughness: 0.25 })
  );
  nut.rotation.z = Math.PI / 2;
  wg.add(nut);

  return wg;
}

export function createDetailedCarMesh(carSpec, { includeCabinInteriorCutout = false } = {}) {
  const g = new THREE.Group();
  const style = carSpec.bodyStyle || 'gt3';

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: carSpec.paintColor,
    metalness: style === 'prototype' ? 0.35 : 0.62,
    roughness: style === 'prototype' ? 0.36 : 0.16,
    clearcoat: style === 'prototype' ? 0.45 : 1.0,
    clearcoatRoughness: 0.07
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    map: getCarbonTex(),
    roughness: 0.42,
    metalness: 0.38
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: carSpec.accentColor,
    metalness: 0.35,
    roughness: 0.22,
    clearcoat: 0.85
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x060a12,
    metalness: 0.92,
    roughness: 0.06,
    clearcoat: 1.0,
    transparent: includeCabinInteriorCutout,
    opacity: includeCabinInteriorCutout ? 0.12 : 1.0
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.72, metalness: 0.2 });

  // 1) Sculpted Main Aerodynamic Extruded Body (rotated so 2D X maps to Z length!)
  const profile = createBodyProfileShape(style);
  const bodyWidth = style === 'prototype' ? 1.78 : (style === 'muscle' ? 1.88 : 1.84);
  const extrudeGeo = new THREE.ExtrudeGeometry(profile, {
    depth: bodyWidth,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.09,
    bevelSegments: 3
  });
  // ExtrudeGeometry builds in XY plane along +Z depth; center depth and rotate Y -90° so profile X -> +Z
  extrudeGeo.translate(0, 0, -bodyWidth / 2);
  extrudeGeo.rotateY(-Math.PI / 2);

  const mainBody = new THREE.Mesh(extrudeGeo, paintMat);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  if (!includeCabinInteriorCutout) {
    g.add(mainBody);
  } else {
    // Store reference so we can show full sculpted exterior in Chase / Showroom, and hide roof in 1st-person!
    g.add(mainBody);
    g.userData.fullExteriorBody = mainBody;
  }

  // 2) Sculpted Widebody Fender Flares & Side Skirts
  const skirtMat = carbonMat;
  [-1, 1].forEach(side => {
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 2.55), skirtMat);
    skirt.position.set(side * (bodyWidth * 0.5 + 0.05), 0.22, 0.02);
    g.add(skirt);

    // Muscular rear haunch / intake blister
    const haunch = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.34, 1.32), paintMat);
    haunch.position.set(side * (bodyWidth * 0.5 + 0.02), 0.56, 1.15);
    g.add(haunch);

    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, 0.78), darkTrimMat);
    intake.position.set(side * (bodyWidth * 0.5 + 0.08), 0.52, 0.52);
    g.add(intake);

    // Side wing mirrors (aerodynamic stalk + shell)
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.09, 0.14), style === 'gt3' ? carbonMat : paintMat);
    mirror.position.set(side * 1.05, 0.92, -0.58);
    g.add(mirror);
  });

  // 3) Tinted Sculpted Windshield & Cabin Greenhouse Overlay (for Exterior / AI / Showroom)
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(bodyWidth * 0.78, 0.34, style === 'prototype' ? 1.55 : 1.78),
    glassMat
  );
  canopy.position.set(0, style === 'hypercar' || style === 'prototype' ? 0.90 : 0.98, 0.10);
  if (!includeCabinInteriorCutout) g.add(canopy);
  else {
    g.add(canopy);
    g.userData.exteriorCanopy = canopy;
  }

  // 4) Front Carbon Aero Splitter & Accent Lip
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth + 0.22, 0.055, 0.56), carbonMat);
  splitter.position.set(0, 0.18, -2.26);
  g.add(splitter);

  const frontAccent = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth + 0.12, 0.025, 0.08), accentMat);
  frontAccent.position.set(0, 0.21, -2.51);
  g.add(frontAccent);

  // Racing Stripes / Hood Details by Style
  if (style === 'muscle' || style === 'gt3') {
    [-0.22, 0.22].forEach(x => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 1.55), accentMat);
      stripe.position.set(x, style === 'muscle' ? 0.77 : 0.67, -1.48);
      stripe.rotation.x = style === 'muscle' ? 0.07 : 0.15;
      g.add(stripe);
    });
  } else if (style === 'prototype') {
    // Central Le Mans Dorsal Shark Fin!
    const sharkFin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.38, 1.45), carbonMat);
    sharkFin.position.set(0, 0.98, 1.25);
    g.add(sharkFin);
    const finTrim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.45), accentMat);
    finTrim.position.set(0, 1.16, 1.25);
    g.add(finTrim);
  } else if (style === 'hypercar') {
    // Center aero spine accent
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 1.5), accentMat);
    spine.position.set(0, 0.91, 1.15);
    spine.rotation.x = -0.14;
    g.add(spine);
  }

  // 5) Rear Diffuser with Vertical Fins + Exhaust Pipes
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * 0.92, 0.22, 0.24), carbonMat);
  diffuser.position.set(0, 0.25, 2.28);
  g.add(diffuser);
  [-0.55, -0.25, 0.25, 0.55].forEach(x => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.32), carbonMat);
    fin.position.set(x, 0.22, 2.34);
    g.add(fin);
  });

  // 6) Rear Aero Wing (distinct per car style!)
  if (style === 'muscle') {
    // Sleek wide carbon ducktail lip spoiler
    const lip = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * 0.98, 0.12, 0.26), carbonMat);
    lip.position.set(0, 0.84, 2.22);
    lip.rotation.x = -0.35;
    g.add(lip);
  } else if (style === 'hypercar') {
    // Active low-drag split-level hypercar wing
    const wing = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth + 0.08, 0.055, 0.34), carbonMat);
    wing.position.set(0, 0.96, 2.15);
    wing.castShadow = true;
    g.add(wing);
    [-0.52, 0.52].forEach(x => {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.24), accentMat);
      pylon.position.set(x, 0.82, 2.12);
      g.add(pylon);
    });
  } else {
    // High-downforce Swan-Neck GT / LMP Wing + Endplates
    const wingY = style === 'prototype' ? 1.16 : 1.14;
    const wing = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth + 0.24, 0.065, 0.42), carbonMat);
    wing.position.set(0, wingY, 2.08);
    wing.castShadow = true;
    g.add(wing);

    [-0.64, 0.64].forEach(x => {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.22), carbonMat);
      strut.position.set(x, wingY - 0.22, 2.04);
      g.add(strut);
    });
    [-1, 1].forEach(side => {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.32, 0.48), accentMat);
      plate.position.set(side * (bodyWidth * 0.5 + 0.12), wingY - 0.02, 2.08);
      g.add(plate);
    });
  }

  // 7) Razor-Sharp LED DRL Headlight Blades + Full-Width Smoked LED Tail Light Bar
  const headMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  [-0.68, 0.68].forEach(x => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.065, 0.08), headMat);
    hl.position.set(x, 0.50, -2.26);
    hl.rotation.z = x > 0 ? 0.12 : -0.12;
    g.add(hl);
  });

  const tailMat = new THREE.MeshBasicMaterial({ color: 0xaa1111 });
  if (style === 'hypercar' || style === 'prototype') {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * 0.86, 0.065, 0.06), tailMat);
    bar.position.set(0, 0.62, 2.34);
    g.add(bar);
  } else {
    [-0.64, 0.64].forEach(x => {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.095, 0.06), tailMat);
      tl.position.set(x, 0.64, 2.32);
      g.add(tl);
    });
  }

  // 8) 4 Detailed Alloy Wheels + Colored Brake Calipers
  const wheels = [];
  const trackX = bodyWidth * 0.5 + 0.08;
  [
    [-trackX, 0.37, -1.42],
    [trackX, 0.37, -1.42],
    [-trackX, 0.37, 1.38],
    [trackX, 0.37, 1.38]
  ].forEach(pos => {
    const w = createWheelAssembly(carSpec.rimColor, carSpec.caliperColor, 0.37);
    w.position.set(pos[0], pos[1], pos[2]);
    g.add(w);
    wheels.push(w);
  });

  g.userData.wheels = wheels;
  g.userData.tailMat = tailMat;
  return g;
}

// Create 4 AI Rivals using the OTHER 4 distinct cars from our commercial-safe catalog!
export function createAICars(scene, excludeCarId) {
  const rivalSpecs = CAR_CATALOG.filter(c => c.id !== excludeCarId).slice(0, 4);
  const lanes = [-3.6, 3.6, -2.8, 2.8];
  const speeds = [58, 63, 55, 66.5];
  const startTs = [0.012, 0.022, 0.032, 0.042];

  return rivalSpecs.map((spec, i) => {
    const mesh = createDetailedCarMesh(spec);
    scene.add(mesh);
    return {
      name: spec.name,
      carId: spec.id,
      colorHex: '#' + spec.paintColor.toString(16).padStart(6, '0'),
      mesh,
      t: startTs[i],
      startT: startTs[i],
      baseSpeed: speeds[i],
      currentSpeed: 0,
      laneOffset: lanes[i],
      targetLane: lanes[i],
      baseLane: lanes[i],
      lap: 1,
      totalProgress: startTs[i],
      braking: false
    };
  });
}

// Lightweight Particle Pool for Tire Smoke, Gravel Dust, and Guardrail Sparks
export class ParticleSystem {
  constructor(scene, maxParticles = 120) {
    this.particles = [];
    this.maxActive = maxParticles;
    const geo = new THREE.SphereGeometry(0.16, 6, 6);

    for (let i = 0; i < maxParticles; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xdbe4ef,
        transparent: true,
        opacity: 0,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      scene.add(mesh);
      this.particles.push({
        mesh,
        mat,
        vel: new THREE.Vector3(),
        life: 0,
        maxLife: 1,
        growRate: 1.5,
        gravity: 0
      });
    }
    this.cursor = 0;
  }

  setCap(cap) {
    this.maxActive = Math.max(20, Math.min(this.particles.length, cap));
  }

  emit({ pos, vel, color = 0xdbe4ef, size = 0.24, life = 0.5, growRate = 2.2, gravity = 0 }) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxActive;

    p.mesh.position.copy(pos);
    p.mesh.scale.setScalar(size);
    p.mesh.visible = true;
    p.mat.color.setHex(color);
    p.mat.opacity = 0.52;
    p.vel.copy(vel);
    p.life = life;
    p.maxLife = life;
    p.growRate = growRate;
    p.gravity = gravity;
  }

  update(dt) {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        p.mat.opacity = 0;
        continue;
      }
      p.vel.y += p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const frac = p.life / p.maxLife;
      p.mat.opacity = frac * 0.48;
      p.mesh.scale.addScalar(p.growRate * dt);
    }
  }
}
