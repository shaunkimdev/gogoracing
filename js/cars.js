import * as THREE from 'three';
import { getCarById, RIVAL_AI_PRESETS, TRAFFIC_PRESETS } from './carCatalog.js?v=3.5';
import { createCarbonTexture } from './textures.js?v=3.5';

let sharedCarbonTex = null;
function getCarbonTex() {
  if (!sharedCarbonTex) sharedCarbonTex = createCarbonTexture();
  return sharedCarbonTex;
}

// 2D Side-Profile Silhouettes (x = z-axis length [-2.38 front .. +2.36 rear], y = height)
function createBodyProfileShape(style) {
  const s = new THREE.Shape();

  if (style === 'mclaren') {
    // Low razor-sharp carbon supercar wedge + cab-forward teardrop + low rear engine deck
    s.moveTo(-2.40, 0.20);
    s.lineTo(-2.24, 0.39);
    s.quadraticCurveTo(-1.72, 0.56, -1.16, 0.63);
    s.quadraticCurveTo(-0.58, 0.98, -0.02, 1.01);
    s.quadraticCurveTo(0.68, 0.96, 1.38, 0.72);
    s.lineTo(2.28, 0.66);
    s.lineTo(2.36, 0.34);
    s.lineTo(2.10, 0.19);
    s.lineTo(-2.28, 0.17);
    s.closePath();
  } else if (style === 'porsche') {
    // Iconic 911 Widebody fastback silhouette: sloping nose, arched roofline, muscular rear slope
    s.moveTo(-2.30, 0.22);
    s.lineTo(-2.18, 0.48);
    s.quadraticCurveTo(-1.62, 0.65, -1.02, 0.70);
    s.quadraticCurveTo(-0.46, 1.15, 0.12, 1.16);
    s.quadraticCurveTo(0.95, 1.10, 1.82, 0.80);
    s.lineTo(2.26, 0.76);
    s.lineTo(2.32, 0.32);
    s.lineTo(2.08, 0.20);
    s.lineTo(-2.18, 0.19);
    s.closePath();
  } else {
    // Luxury Coastal Traffic Grand Tourer / Cabriolet
    s.moveTo(-2.18, 0.24);
    s.lineTo(-2.10, 0.56);
    s.lineTo(-0.88, 0.70);
    s.lineTo(-0.38, 1.08);
    s.lineTo(0.46, 1.08);
    s.lineTo(0.92, 0.76);
    s.lineTo(2.12, 0.74);
    s.lineTo(2.16, 0.32);
    s.lineTo(-2.08, 0.22);
    s.closePath();
  }
  return s;
}

function createWheelAssembly(rimColor, caliperColor, radius = 0.37, isWideRear = false) {
  const wg = new THREE.Group();
  const width = isWideRear ? 0.38 : 0.32;

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x0b0d11, roughness: 0.84, metalness: 0.06 });
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 24);
  tireGeo.rotateZ(Math.PI / 2);
  wg.add(new THREE.Mesh(tireGeo, tireMat));

  const rimMat = new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.88, roughness: 0.18 });
  const rimRingGeo = new THREE.CylinderGeometry(radius * 0.73, radius * 0.73, width + 0.01, 20);
  rimRingGeo.rotateZ(Math.PI / 2);
  wg.add(new THREE.Mesh(rimRingGeo, rimMat));

  const cavityMat = new THREE.MeshStandardMaterial({ color: 0x080a0e, roughness: 0.7 });
  const cavityGeo = new THREE.CylinderGeometry(radius * 0.63, radius * 0.63, width + 0.018, 16);
  cavityGeo.rotateZ(Math.PI / 2);
  wg.add(new THREE.Mesh(cavityGeo, cavityMat));

  // Cross-drilled carbon-ceramic brake rotor
  const rotorMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.88, roughness: 0.28 });
  const rotorGeo = new THREE.CylinderGeometry(radius * 0.50, radius * 0.50, width + 0.022, 18);
  rotorGeo.rotateZ(Math.PI / 2);
  wg.add(new THREE.Mesh(rotorGeo, rotorMat));

  // Twin-5-spoke forged motorsport spokes
  const spokeMat = new THREE.MeshStandardMaterial({ color: rimColor, metalness: 0.92, roughness: 0.16 });
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 0.036, radius * 1.34), spokeMat);
    spoke.rotation.x = ang;
    wg.add(spoke);
  }

  // Anodized Center-Lock Nut
  const nut = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, width + 0.045, 12),
    new THREE.MeshStandardMaterial({ color: caliperColor, metalness: 0.75, roughness: 0.22 })
  );
  nut.rotation.z = Math.PI / 2;
  wg.add(nut);

  return wg;
}

export function createDetailedCarMesh(carSpec, { includeCabinInteriorCutout = false } = {}) {
  const g = new THREE.Group();
  const style = carSpec.bodyStyle || 'mclaren';

  // High-gloss ray-traced-look Clearcoat Automotive Paint
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: carSpec.paintColor,
    metalness: 0.68,
    roughness: 0.13,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.85
  });

  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: getCarbonTex(),
    roughness: 0.34,
    metalness: 0.42,
    clearcoat: 0.65,
    clearcoatRoughness: 0.12
  });

  const accentMat = new THREE.MeshPhysicalMaterial({
    color: carSpec.accentColor || 0x38bdf8,
    metalness: 0.4,
    roughness: 0.2,
    clearcoat: 0.9
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x050911,
    metalness: 0.94,
    roughness: 0.04,
    clearcoat: 1.0,
    envMapIntensity: 2.0,
    transparent: includeCabinInteriorCutout,
    opacity: includeCabinInteriorCutout ? 0.12 : 1.0
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x0a0d14, roughness: 0.7, metalness: 0.25 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.12 });

  // 1) Main Extruded Sculpted Body
  const profile = createBodyProfileShape(style);
  const bodyWidth = style === 'porsche' ? 1.88 : (style === 'mclaren' ? 1.84 : 1.78);
  const extrudeGeo = new THREE.ExtrudeGeometry(profile, {
    depth: bodyWidth,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.09,
    bevelSegments: 4
  });
  extrudeGeo.translate(0, 0, -bodyWidth / 2);
  extrudeGeo.rotateY(-Math.PI / 2);

  const mainBody = new THREE.Mesh(extrudeGeo, paintMat);
  mainBody.castShadow = true;
  mainBody.receiveShadow = true;
  g.add(mainBody);
  if (includeCabinInteriorCutout) {
    g.userData.fullExteriorBody = mainBody;
  }

  // 2) Hero-Specific Bodywork & Aerodynamics
  let activeWingGroup = null;

  if (style === 'mclaren') {
    // --- CAR A: McLAREN-STYLE CARBON SUPERCAR ---
    // Exposed Carbon-Fiber Front Aero Hood Insert & NACA Ducts
    const carbonHood = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.03, 1.08), carbonMat);
    carbonHood.position.set(0, 0.56, -1.62);
    carbonHood.rotation.x = 0.19;
    g.add(carbonHood);

    // Teardrop Dark Carbon Canopy & Roof Snorkel Scoop
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * 0.74, 0.35, 1.66), glassMat);
    canopy.position.set(0, 0.90, 0.02);
    g.add(canopy);
    if (includeCabinInteriorCutout) g.userData.exteriorCanopy = canopy;

    const roofScoop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.58), carbonMat);
    roofScoop.position.set(0, 1.08, 0.25);
    g.add(roofScoop);

    // Signature Dihedral Carbon Side Aero Blades & Flying Buttresses
    [-1, 1].forEach(side => {
      const sideBlade = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.38, 1.38), carbonMat);
      sideBlade.position.set(side * (bodyWidth * 0.5 + 0.03), 0.50, 0.42);
      g.add(sideBlade);

      const haunch = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.33, 1.24), paintMat);
      haunch.position.set(side * (bodyWidth * 0.5 + 0.03), 0.54, 1.24);
      g.add(haunch);

      const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 1.05), carbonMat);
      buttress.position.set(side * 0.56, 0.90, 1.12);
      buttress.rotation.x = -0.22;
      g.add(buttress);

      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 2.62), carbonMat);
      skirt.position.set(side * (bodyWidth * 0.5 + 0.07), 0.20, 0.02);
      g.add(skirt);

      // Carbon stalk wing mirrors
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.08, 0.14), carbonMat);
      mirror.position.set(side * 1.06, 0.88, -0.58);
      g.add(mirror);
    });

    // High-mount Twin Titanium Exhaust Pipes on Rear Deck
    [-0.24, 0.24].forEach(x => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.22, 14), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(x, 0.64, 2.31);
      g.add(pipe);
    });

    // ACTIVE REAR AERO WING (Deploys upward & tilts into Airbrake under braking!)
    activeWingGroup = new THREE.Group();
    activeWingGroup.position.set(0, 0.84, 2.14); // Pivot point at trailing edge

    const wingBlade = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth + 0.16, 0.055, 0.40), carbonMat);
    wingBlade.castShadow = true;
    activeWingGroup.add(wingBlade);

    const wingFlapTrim = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth + 0.14, 0.025, 0.08), accentMat);
    wingFlapTrim.position.set(0, 0.025, 0.17);
    activeWingGroup.add(wingFlapTrim);

    [-1, 1].forEach(side => {
      const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.46), carbonMat);
      endplate.position.set(side * (bodyWidth * 0.5 + 0.08), -0.02, 0.0);
      activeWingGroup.add(endplate);
    });

    // Hydraulic actuator struts underneath active wing
    const struts = [];
    [-0.46, 0.46].forEach(x => {
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.26, 10), chromeMat);
      strut.position.set(x, -0.13, -0.04);
      activeWingGroup.add(strut);
      struts.push(strut);
    });
    activeWingGroup.userData.struts = struts;
    activeWingGroup.userData.baseY = 0.84;
    g.add(activeWingGroup);

    // McLaren Boomerang Eye-Socket LED Headlights
    const headMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    [-0.68, 0.68].forEach(x => {
      const socket = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.14, 0.16), darkTrimMat);
      socket.position.set(x, 0.44, -2.26);
      g.add(socket);

      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.045, 0.10), headMat);
      blade.position.set(x, 0.46, -2.31);
      blade.rotation.z = x > 0 ? 0.15 : -0.15;
      g.add(blade);
    });
  } else if (style === 'porsche') {
    // --- CAR B: PORSCHE-STYLE CLASSIC WIDEBODY GT3 RS ---
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * 0.78, 0.36, 1.78), glassMat);
    canopy.position.set(0, 1.00, 0.08);
    g.add(canopy);
    if (includeCabinInteriorCutout) g.userData.exteriorCanopy = canopy;

    // Carbon GT3 RS Frunk Vents
    [-0.26, 0.26].forEach(x => {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.46), carbonMat);
      vent.position.set(x, 0.64, -1.58);
      vent.rotation.x = 0.15;
      g.add(vent);
    });

    // Classic Raised Front Fender Pontoon Curves + Extra-Wide Flared Rear Widebody Haunches!
    [-1, 1].forEach(side => {
      // Sculpted front fender hump
      const frontFender = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 1.18), paintMat);
      frontFender.position.set(side * (bodyWidth * 0.42), 0.63, -1.56);
      frontFender.rotation.x = 0.12;
      g.add(frontFender);

      // Fender top carbon louver vents
      const louver = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.34), carbonMat);
      louver.position.set(side * (bodyWidth * 0.43), 0.75, -1.42);
      g.add(louver);

      // Extra-wide Porsche rear fender flares (+12cm per side!)
      const wideHaunch = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 1.44), paintMat);
      wideHaunch.position.set(side * (bodyWidth * 0.5 + 0.07), 0.56, 1.16);
      wideHaunch.castShadow = true;
      g.add(wideHaunch);

      // Side turbo intake scoop ahead of rear wheel
      const intake = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.26, 0.62), darkTrimMat);
      intake.position.set(side * (bodyWidth * 0.5 + 0.16), 0.54, 0.56);
      g.add(intake);

      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 2.58), carbonMat);
      skirt.position.set(side * (bodyWidth * 0.5 + 0.08), 0.21, 0.02);
      g.add(skirt);

      // Classic rounded mirror shells
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.14), paintMat);
      mirror.position.set(side * 1.07, 0.94, -0.56);
      g.add(mirror);
    });

    // Iconic Oval/Round Sloped Headlights with 4-Point LED DRL signature
    const headRingMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    [-0.69, 0.69].forEach(x => {
      const lampPod = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 20), headRingMat);
      lampPod.rotation.x = 0.58;
      lampPod.position.set(x, 0.61, -2.08);
      g.add(lampPod);
    });

    // Ducktail Engine Cover Lip + Towering Swan-Neck Carbon GT Wing
    const ducktail = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * 0.98, 0.14, 0.28), paintMat);
    ducktail.position.set(0, 0.84, 2.18);
    ducktail.rotation.x = -0.32;
    g.add(ducktail);

    activeWingGroup = new THREE.Group();
    activeWingGroup.position.set(0, 1.24, 2.08);
    activeWingGroup.userData.baseY = 1.24;
    activeWingGroup.userData.isPorscheDRS = true;

    const gtWing = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth + 0.30, 0.06, 0.44), carbonMat);
    gtWing.castShadow = true;
    activeWingGroup.add(gtWing);

    [-1, 1].forEach(side => {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.36, 0.52), carbonMat);
      plate.position.set(side * (bodyWidth * 0.5 + 0.15), -0.04, 0.02);
      activeWingGroup.add(plate);

      const plateTrim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.52), accentMat);
      plateTrim.position.set(side * (bodyWidth * 0.5 + 0.15), 0.13, 0.02);
      activeWingGroup.add(plateTrim);
    });
    g.add(activeWingGroup);

    // Swan-neck top-mount pylons
    [-0.56, 0.56].forEach(x => {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.46, 0.24), carbonMat);
      pylon.position.set(x, 1.04, 1.98);
      pylon.rotation.x = 0.18;
      g.add(pylon);
    });

    // Twin Center-Exit GT3 Titanium Exhaust Tips
    [-0.12, 0.12].forEach(x => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.24, 14), chromeMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(x, 0.27, 2.38);
      g.add(pipe);
    });
  } else {
    // --- COASTAL TRAFFIC CRUISER ---
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * 0.80, 0.34, 1.48), glassMat);
    canopy.position.set(0, 0.94, -0.08);
    g.add(canopy);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    [-0.64, 0.64].forEach(x => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.08), headMat);
      hl.position.set(x, 0.52, -2.14);
      g.add(hl);
    });
  }

  // 3) Front Carbon Aero Splitter & Rear Multi-Fin Carbon Diffuser
  const splitter = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth + 0.24, 0.055, 0.56), carbonMat);
  splitter.position.set(0, 0.17, -2.26);
  g.add(splitter);

  const frontLip = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth + 0.16, 0.024, 0.08), accentMat);
  frontLip.position.set(0, 0.20, -2.52);
  g.add(frontLip);

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * 0.94, 0.22, 0.26), carbonMat);
  diffuser.position.set(0, 0.24, 2.28);
  g.add(diffuser);
  [-0.56, -0.26, 0.26, 0.56].forEach(x => {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.34), carbonMat);
    fin.position.set(x, 0.22, 2.34);
    g.add(fin);
  });

  // 4) Glowing Full-Width / Sculpted LED Taillight Bar (blooms nicely in post-processing!)
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xd91c1c });
  if (style === 'porsche') {
    // Continuous Porsche-style horizon LED lightbar
    const bar = new THREE.Mesh(new THREE.BoxGeometry(bodyWidth * 0.96, 0.055, 0.07), tailMat);
    bar.position.set(0, 0.66, 2.33);
    g.add(bar);
  } else {
    // Sleek dual curved LED blades
    [-0.62, 0.62].forEach(x => {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.07), tailMat);
      tl.position.set(x, 0.62, 2.34);
      g.add(tl);
    });
  }

  // 5) 4 Wheels with Front Steering Pivots & Individual Suspension Travel Support
  const wheels = [];
  const wheelPivots = [];
  const frontTrackX = bodyWidth * 0.5 + 0.07;
  const rearTrackX = style === 'porsche' ? bodyWidth * 0.5 + 0.15 : bodyWidth * 0.5 + 0.08;

  const wheelConfigs = [
    { x: -frontTrackX, y: 0.37, z: -1.42, isFront: true, isRear: false },
    { x: frontTrackX, y: 0.37, z: -1.42, isFront: true, isRear: false },
    { x: -rearTrackX, y: 0.38, z: 1.38, isFront: false, isRear: true },
    { x: rearTrackX, y: 0.38, z: 1.38, isFront: false, isRear: true }
  ];

  wheelConfigs.forEach(wc => {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, wc.y, wc.z);
    pivot.userData.baseY = wc.y;
    pivot.userData.isFront = wc.isFront;

    const w = createWheelAssembly(
      carSpec.rimColor || 0x1e293b,
      carSpec.caliperColor || 0xf97316,
      wc.isRear ? 0.38 : 0.37,
      wc.isRear && style === 'porsche'
    );
    pivot.add(w);
    g.add(pivot);

    wheels.push(w);
    wheelPivots.push(pivot);
  });

  g.userData.wheels = wheels;
  g.userData.wheelPivots = wheelPivots;
  g.userData.tailMat = tailMat;
  g.userData.paintMat = paintMat;
  g.userData.activeWingGroup = activeWingGroup;

  return g;
}

// Build 4 Rival AI Racers (driving McLaren & Porsche hero liveries)
export function createAICars(scene) {
  return RIVAL_AI_PRESETS.map(preset => {
    const base = getCarById(preset.baseCarId);
    const spec = {
      ...base,
      name: preset.name,
      paintColor: preset.paintColor,
      accentColor: preset.accentColor
    };
    const mesh = createDetailedCarMesh(spec);
    scene.add(mesh);
    return {
      name: preset.name,
      carId: spec.id,
      isTraffic: false,
      colorHex: '#' + preset.paintColor.toString(16).padStart(6, '0'),
      mesh,
      t: preset.startT,
      startT: preset.startT,
      baseSpeed: preset.speed,
      currentSpeed: 0,
      laneOffset: preset.lane,
      targetLane: preset.lane,
      baseLane: preset.lane,
      lap: 1,
      totalProgress: preset.startT,
      braking: false
    };
  });
}

// Build Dynamic Coastal Boulevard Traffic Cruisers
export function createTrafficCars(scene) {
  return TRAFFIC_PRESETS.map(preset => {
    const spec = {
      name: preset.name,
      bodyStyle: 'traffic',
      paintColor: preset.paintColor,
      accentColor: 0xe2e8f0,
      rimColor: 0xcbd5e1,
      caliperColor: 0x64748b
    };
    const mesh = createDetailedCarMesh(spec);
    scene.add(mesh);
    return {
      name: preset.name,
      isTraffic: true,
      colorHex: '#94a3b8',
      mesh,
      t: preset.startT,
      startT: preset.startT,
      baseSpeed: preset.speed,
      currentSpeed: preset.speed,
      laneOffset: preset.lane,
      targetLane: preset.lane,
      baseLane: preset.lane,
      lap: 1,
      totalProgress: preset.startT,
      braking: false
    };
  });
}

// 3D Floating Player Nameplate Sprite above Remote Multiplayer Cars
export function createPlayerNameplateSprite(name, paintHex = 0x22d3ee, slot = 1) {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 72;
  const ctx = c.getContext('2d');

  const cssColor = '#' + (paintHex >>> 0).toString(16).padStart(6, '0');

  // Rounded dark frosted pill
  ctx.fillStyle = 'rgba(8, 13, 24, 0.84)';
  ctx.beginPath();
  ctx.roundRect(8, 8, 304, 56, 28);
  ctx.fill();

  ctx.strokeStyle = cssColor;
  ctx.lineWidth = 3.5;
  ctx.stroke();

  // Player slot circle badge
  ctx.fillStyle = cssColor;
  ctx.beginPath();
  ctx.arc(40, 36, 16, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#070b13';
  ctx.font = '900 17px Orbitron, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`P${slot + 1}`, 40, 37);

  // Player Nickname
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 23px "Plus Jakarta Sans", Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(String(name || 'RACER').slice(0, 13), 68, 37);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.85, 0.64, 1);
  sprite.position.set(0, 1.88, 0);
  sprite.userData.texture = tex;
  return sprite;
}

// Single-Draw-Call Persistent 3D Tire Skid Mark Ribbon Decal Pool
export class SkidMarkSystem {
  constructor(scene, maxQuads = 420) {
    this.maxQuads = maxQuads;
    this.cursor = 0;

    const vertCount = maxQuads * 4;
    this.positions = new Float32Array(vertCount * 3);
    this.alphas = new Float32Array(vertCount);
    const indices = new Uint16Array(maxQuads * 6);

    for (let i = 0; i < maxQuads; i++) {
      const v = i * 4;
      const idx = i * 6;
      indices[idx] = v;
      indices[idx + 1] = v + 1;
      indices[idx + 2] = v + 2;
      indices[idx + 3] = v + 1;
      indices[idx + 4] = v + 3;
      indices[idx + 5] = v + 2;
    }

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    this.geo.setIndex(new THREE.BufferAttribute(indices, 1));
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(150, 0, -50), 1200);

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      vertexShader: /* glsl */ `
        attribute float aAlpha;
        varying float vAlpha;
        void main() {
          vAlpha = aAlpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.005) discard;
          gl_FragColor = vec4(0.05, 0.06, 0.08, vAlpha);
        }
      `
    });

    this.mesh = new THREE.Mesh(this.geo, mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    this.lastLeft = null;
    this.lastRight = null;
  }

  resetChain() {
    this.lastLeft = null;
    this.lastRight = null;
  }

  clearAll() {
    this.alphas.fill(0);
    this.geo.attributes.aAlpha.needsUpdate = true;
    this.resetChain();
  }

  addRearPair(leftPos, rightPos, rightVec, intensity = 0.5) {
    const alpha = Math.min(0.68, Math.max(0.14, intensity * 0.55));
    const halfW = 0.17;

    if (this.lastLeft && leftPos.distanceToSquared(this.lastLeft) < 9.0) {
      this._writeQuad(this.lastLeft, leftPos, rightVec, halfW, alpha);
      this._writeQuad(this.lastRight, rightPos, rightVec, halfW, alpha);
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.aAlpha.needsUpdate = true;
    }

    this.lastLeft = leftPos.clone();
    this.lastRight = rightPos.clone();
  }

  _writeQuad(p0, p1, rightVec, halfW, alpha) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.maxQuads;
    const v = i * 4;
    const rx = rightVec.x * halfW;
    const rz = rightVec.z * halfW;
    const yOff = 0.065;

    const setV = (vi, x, y, z, a) => {
      this.positions[vi * 3] = x;
      this.positions[vi * 3 + 1] = y + yOff;
      this.positions[vi * 3 + 2] = z;
      this.alphas[vi] = a;
    };

    setV(v, p0.x - rx, p0.y, p0.z - rz, alpha);
    setV(v + 1, p0.x + rx, p0.y, p0.z + rz, alpha);
    setV(v + 2, p1.x - rx, p1.y, p1.z - rz, alpha);
    setV(v + 3, p1.x + rx, p1.y, p1.z + rz, alpha);
  }
}

// Particle Pool for Billowing Drift Tire Smoke, Wet Asphalt Spray & Collision Sparks
export class ParticleSystem {
  constructor(scene, maxParticles = 150) {
    this.particles = [];
    this.maxActive = maxParticles;
    const geo = new THREE.SphereGeometry(0.18, 7, 7);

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
        baseAlpha: 0.48,
        growRate: 1.8,
        gravity: 0
      });
    }
    this.cursor = 0;
  }

  setCap(cap) {
    this.maxActive = Math.max(24, Math.min(this.particles.length, cap));
  }

  emit({ pos, vel, color = 0xe2e8f0, size = 0.26, life = 0.55, growRate = 2.4, gravity = 0, opacity = 0.50 }) {
    const p = this.particles[this.cursor];
    this.cursor = (this.cursor + 1) % this.maxActive;

    p.mesh.position.copy(pos);
    p.mesh.scale.setScalar(size);
    p.mesh.visible = true;
    p.mat.color.setHex(color);
    p.mat.opacity = opacity;
    p.baseAlpha = opacity;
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
      p.mat.opacity = frac * p.baseAlpha;
      p.mesh.scale.addScalar(p.growRate * dt);
    }
  }
}
