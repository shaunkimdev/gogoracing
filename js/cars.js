import * as THREE from 'three';

export function createSportsCarMesh(bodyColor, accentColor = 0xf8fafc) {
  const g = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    metalness: 0.55,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08
  });
  const carbonMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.45, roughness: 0.35 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x090d16, metalness: 0.92, roughness: 0.08, clearcoat: 1.0 });
  const accentMat = new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.3, metalness: 0.3 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ef, metalness: 0.88, roughness: 0.22 });

  // Lower sculpted chassis
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.5, 4.6), bodyMat);
  base.position.set(0, 0.5, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  // Sloped front nose + carbon front splitter
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.32, 1.3), bodyMat);
  nose.position.set(0, 0.52, -1.78);
  nose.rotation.x = 0.14;
  nose.castShadow = true;
  g.add(nose);

  const splitter = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.06, 0.55), carbonMat);
  splitter.position.set(0, 0.24, -2.26);
  g.add(splitter);

  // Racing center stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 4.45), accentMat);
  stripe.position.set(0, 0.76, -0.02);
  g.add(stripe);

  // Tinted aerodynamic cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.48, 2.05), glassMat);
  cabin.position.set(0, 0.95, 0.12);
  cabin.castShadow = true;
  g.add(cabin);

  // Side air intakes
  [-1.05, 1.05].forEach(x => {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.26, 1.15), carbonMat);
    intake.position.set(x, 0.5, 0.45);
    g.add(intake);
  });

  // Rear diffuser
  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.96, 0.2, 0.26), carbonMat);
  diffuser.position.set(0, 0.32, 2.28);
  g.add(diffuser);

  // GT Carbon Rear Wing + Endplates
  const wing = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.08, 0.4), carbonMat);
  wing.position.set(0, 1.12, 2.06);
  wing.castShadow = true;
  g.add(wing);
  [-0.72, 0.72].forEach(x => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.2), carbonMat);
    strut.position.set(x, 0.92, 2.04);
    g.add(strut);
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.46), bodyMat);
    endplate.position.set(x > 0 ? 1.06 : -1.06, 1.1, 2.06);
    g.add(endplate);
  });

  // Dynamic Taillights (brighten under braking)
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xcc1111 });
  const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.12, 0.07), tailMat);
  tailL.position.set(-0.62, 0.62, 2.31);
  const tailR = tailL.clone();
  tailR.position.x = 0.62;
  g.add(tailL, tailR);

  // Crisp LED Headlights
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
  const headL = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.11, 0.07), headMat);
  headL.position.set(-0.64, 0.54, -2.31);
  const headR = headL.clone();
  headR.position.x = 0.64;
  g.add(headL, headR);

  // Wheels + metallic alloy rims
  const tireGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.34, 18);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.85 });
  const rimGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.36, 10);
  rimGeo.rotateZ(Math.PI / 2);

  const wheels = [];
  [[-1.04, 0.37, -1.42], [1.04, 0.37, -1.42], [-1.04, 0.37, 1.4], [1.04, 0.37, 1.4]].forEach(pos => {
    const wg = new THREE.Group();
    wg.add(new THREE.Mesh(tireGeo, tireMat));
    wg.add(new THREE.Mesh(rimGeo, rimMat));
    wg.position.set(pos[0], pos[1], pos[2]);
    g.add(wg);
    wheels.push(wg);
  });

  g.userData.wheels = wheels;
  g.userData.tailMat = tailMat;
  return g;
}

export function createAICars(scene) {
  const configs = [
    { name: 'APEX BLUE', color: 0x2563eb, accent: 0x38bdf8, lane: -3.6, speed: 60, startT: 0.012 },
    { name: 'SOLAR GT', color: 0xeab308, accent: 0x0f172a, lane: 3.6, speed: 64.5, startT: 0.022 },
    { name: 'VENOM GREEN', color: 0x10b981, accent: 0xf8fafc, lane: -2.8, speed: 56.5, startT: 0.032 },
    { name: 'PHANTOM VIOLET', color: 0x9333ea, accent: 0xe2e8f0, lane: 2.8, speed: 68, startT: 0.042 }
  ];

  return configs.map(cfg => {
    const mesh = createSportsCarMesh(cfg.color, cfg.accent);
    scene.add(mesh);
    return {
      name: cfg.name,
      colorHex: '#' + cfg.color.toString(16).padStart(6, '0'),
      mesh,
      t: cfg.startT,
      startT: cfg.startT,
      baseSpeed: cfg.speed,
      currentSpeed: 0,
      laneOffset: cfg.lane,
      targetLane: cfg.lane,
      baseLane: cfg.lane,
      lap: 1,
      totalProgress: cfg.startT,
      braking: false
    };
  });
}

// Lightweight Particle Pool for Tire Smoke, Gravel Dust, and Guardrail Sparks
export class ParticleSystem {
  constructor(scene, maxParticles = 140) {
    this.particles = [];
    const geo = new THREE.SphereGeometry(0.18, 6, 6);

    for (let i = 0; i < maxParticles; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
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

  emit({ pos, vel, color = 0xdbe4ef, size = 0.25, life = 0.55, growRate = 2.4, gravity = 0 }) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.particles.length;

    p.mesh.position.copy(pos);
    p.mesh.scale.setScalar(size);
    p.mesh.visible = true;
    p.mat.color.setHex(color);
    p.mat.opacity = 0.65;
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
      p.mat.opacity = frac * 0.58;
      p.mesh.scale.addScalar(p.growRate * dt);
    }
  }
}
