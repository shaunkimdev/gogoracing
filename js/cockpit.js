import * as THREE from 'three';
import { createCarbonTexture } from './textures.js?v=2.2';
import { createDetailedCarMesh } from './cars.js?v=2.2';

function createCurvedDashMesh(alcantaraMat) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.35, 0.0);
  shape.lineTo(0.32, 0.0);
  shape.quadraticCurveTo(0.36, 0.22, 0.16, 0.30);
  shape.quadraticCurveTo(-0.08, 0.36, -0.34, 0.24);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 1.78,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 3
  });
  geo.translate(0, 0, -0.89);
  geo.rotateY(-Math.PI / 2);
  return new THREE.Mesh(geo, alcantaraMat);
}

function buildSteeringWheel(carSpec, carbonMat, alcantaraMat, metalMat) {
  const wheel = new THREE.Group();
  wheel.position.set(0, 0.91, -0.17);
  wheel.rotation.x = -0.20;

  const accentHex = carSpec.interiorAccent || 0x38bdf8;
  const accentMat = new THREE.MeshBasicMaterial({ color: accentHex });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.88, metalness: 0.06 });

  // Column shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.24, 14), carbonMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(0, 0, -0.11);
  wheel.add(shaft);

  const wStyle = carSpec.wheelStyle || 'gt3';

  if (wStyle === 'yoke' || wStyle === 'gt3') {
    // Butterfly GT3 / F1 Yoke Carbon Steering Wheel
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.14, 0.022), carbonMat);
    wheel.add(plate);

    // Side ergonomic vertical grips
    [-0.155, 0.155].forEach(x => {
      const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.11, 6, 12), gripMat);
      grip.position.set(x, 0, 0.004);
      grip.rotation.z = x > 0 ? -0.1 : 0.1;
      wheel.add(grip);

      // Accent thumb guards
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.04, 0.028), accentMat);
      guard.position.set(x > 0 ? 0.13 : -0.13, 0.045, 0.006);
      wheel.add(guard);
    });

    if (wStyle === 'gt3') {
      // Closed lower carbon bridge
      const bottomBar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.026, 0.022), carbonMat);
      bottomBar.position.set(0, -0.095, 0);
      wheel.add(bottomBar);
    }

    // Rotary encoder dials & race buttons
    const dialCols = [0xef4444, 0x22c55e, 0x38bdf8, 0xfacc15];
    [[-0.09, 0.02], [-0.065, -0.025], [0.09, 0.02], [0.065, -0.025]].forEach((xy, i) => {
      const btn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.009, 0.009, 0.014, 10),
        new THREE.MeshBasicMaterial({ color: dialCols[i] })
      );
      btn.rotation.x = Math.PI / 2;
      btn.position.set(xy[0], xy[1], 0.015);
      wheel.add(btn);
    });
  } else {
    // Round / Hypercar D-cut / Classic Muscle 3-Spoke Wheel
    const rimRadius = wStyle === 'muscle' ? 0.195 : 0.185;
    const rimTube = wStyle === 'muscle' ? 0.020 : 0.023;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rimRadius, rimTube, 14, 40), alcantaraMat);
    wheel.add(rim);

    // Side thicker perforated leather grips
    [-1, 1].forEach(side => {
      const gArc = new THREE.Mesh(new THREE.TorusGeometry(rimRadius, rimTube + 0.003, 12, 14, 0.92), gripMat);
      gArc.rotation.z = side > 0 ? -0.46 : Math.PI - 0.46;
      wheel.add(gArc);
    });

    // 12-o'clock motorsport center marker
    const topBand = new THREE.Mesh(
      new THREE.TorusGeometry(rimRadius, rimTube + 0.004, 10, 8, 0.20),
      accentMat
    );
    topBand.rotation.z = Math.PI / 2 - 0.10;
    wheel.add(topBand);

    const spokeMat = wStyle === 'muscle' ? metalMat : carbonMat;
    const spokeH = new THREE.Mesh(new THREE.BoxGeometry(rimRadius * 1.85, 0.044, 0.02), spokeMat);
    wheel.add(spokeH);
    const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.048, rimRadius * 0.9, 0.02), spokeMat);
    spokeV.position.set(0, -rimRadius * 0.48, 0);
    wheel.add(spokeV);
  }

  // Brushed Aluminum Paddle Shifters
  const paddleL = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.095, 0.008), metalMat);
  paddleL.position.set(-0.112, 0.014, -0.028);
  const paddleR = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.095, 0.008), metalMat);
  paddleR.position.set(0.112, 0.014, -0.028);
  wheel.add(paddleL, paddleR);

  // Center Hub + Accent Trim Ring
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.034, 22), carbonMat);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);

  const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.0035, 8, 24), accentMat);
  hubRing.position.z = 0.018;
  wheel.add(hubRing);

  // Integrated 8-LED RPM Shift Bar on top of wheel hub
  const shiftLeds = [];
  for (let i = 0; i < 8; i++) {
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.0065, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x1e293b })
    );
    led.position.set(-0.052 + i * 0.0148, 0.068, 0.017);
    wheel.add(led);
    shiftLeds.push(led);
  }

  return { wheel, shiftLeds, paddleL, paddleR };
}

export function buildPlayerCockpit(scene, carSpec) {
  const group = new THREE.Group();

  const carbonTex = createCarbonTexture();
  const carbonMat = new THREE.MeshStandardMaterial({
    map: carbonTex,
    roughness: 0.44,
    metalness: 0.36
  });
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: carSpec.paintColor,
    metalness: carSpec.bodyStyle === 'prototype' ? 0.35 : 0.62,
    roughness: carSpec.bodyStyle === 'prototype' ? 0.35 : 0.16,
    clearcoat: carSpec.bodyStyle === 'prototype' ? 0.45 : 1.0,
    clearcoatRoughness: 0.07
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: carSpec.accentColor,
    metalness: 0.35,
    roughness: 0.22,
    clearcoat: 0.85
  });
  const alcantaraMat = new THREE.MeshStandardMaterial({
    color: 0x101319,
    roughness: 0.94,
    metalness: 0.06
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.88,
    roughness: 0.22
  });
  const interiorGlowMat = new THREE.MeshBasicMaterial({ color: carSpec.interiorAccent || 0x38bdf8 });

  // 1) Full Sculpted Exterior Mesh (shown in 3D Showroom & 3rd-Person Chase View!)
  const exteriorMesh = createDetailedCarMesh(carSpec, { includeCabinInteriorCutout: true });
  group.add(exteriorMesh);

  // 2) Dedicated 1st-Person Interior & Sculpted Hood Group (shown in 1st-Person Cockpit & Hood Cam)
  const cockpitGroup = new THREE.Group();

  // Sculpted Hood visible through windshield (matched to selected car style & paint)
  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(-2.35, 0.46);
  hoodShape.quadraticCurveTo(-1.65, 0.68, -0.78, 0.74);
  hoodShape.lineTo(-0.78, 0.56);
  hoodShape.lineTo(-2.35, 0.34);
  hoodShape.closePath();

  const hoodGeo = new THREE.ExtrudeGeometry(hoodShape, {
    depth: 1.76,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 3
  });
  hoodGeo.translate(0, 0, -0.88);
  hoodGeo.rotateY(-Math.PI / 2);
  const fpHood = new THREE.Mesh(hoodGeo, paintMat);
  fpHood.receiveShadow = true;
  cockpitGroup.add(fpHood);

  // Hood vents / power bulge / stripes
  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.035, 0.62), carbonMat);
  hoodVent.position.set(0, 0.73, -1.55);
  hoodVent.rotation.x = 0.1;
  cockpitGroup.add(hoodVent);

  if (carSpec.bodyStyle === 'gt3' || carSpec.bodyStyle === 'muscle') {
    [-0.22, 0.22].forEach(x => {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.015, 1.45), accentMat);
      stripe.position.set(x, 0.735, -1.52);
      stripe.rotation.x = 0.11;
      cockpitGroup.add(stripe);
    });
  }

  // Sculpted front fenders visible at left/right corners of windshield
  [-0.92, 0.92].forEach(x => {
    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 1.55), paintMat);
    fender.position.set(x, 0.72, -1.42);
    fender.rotation.x = 0.08;
    cockpitGroup.add(fender);
  });

  // Curved Alcantara Dashboard Cowl (smooth extruded profile!)
  const curvedDash = createCurvedDashMesh(alcantaraMat);
  curvedDash.position.set(0, 0.69, -0.56);
  cockpitGroup.add(curvedDash);

  // Carbon Center Trim & Thin Motorsport Ambient Light Line
  const dashCarbonTrim = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 0.04), carbonMat);
  dashCarbonTrim.position.set(0, 0.95, -0.25);
  cockpitGroup.add(dashCarbonTrim);

  const ambientLine = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.008, 0.012), interiorGlowMat);
  ambientLine.position.set(0, 0.985, -0.24);
  cockpitGroup.add(ambientLine);

  // Hooded Carbon Binnacle over Digital TFT Instrument Cluster
  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.36), carbonMat);
  binnacle.position.set(0, 1.07, -0.45);
  cockpitGroup.add(binnacle);

  // Interior Alcantara Side Bolsters
  [-0.90, 0.90].forEach(x => {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 1.25), alcantaraMat);
    door.position.set(x, 0.88, -0.05);
    cockpitGroup.add(door);
  });

  // Slim Matte-Carbon A-Pillars + Roll-Cage Tube + Side Mirrors
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.72 });
  [-0.85, 0.85].forEach(x => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.92, 0.075), pillarMat);
    pillar.position.set(x, 1.33, -0.42);
    pillar.rotation.x = 0.44;
    pillar.rotation.z = x < 0 ? -0.14 : 0.14;
    cockpitGroup.add(pillar);

    // Roll-cage structural tube inside A-pillar
    if (carSpec.bodyStyle === 'gt3' || carSpec.bodyStyle === 'prototype') {
      const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.86, 8), carbonMat);
      cage.position.set(x * 0.93, 1.31, -0.37);
      cage.rotation.x = 0.44;
      cage.rotation.z = x < 0 ? -0.14 : 0.14;
      cockpitGroup.add(cage);
    }

    // Side Mirror visible from driver seat
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.05), carbonMat);
    arm.position.set(x > 0 ? 1.0 : -1.0, 1.02, -0.52);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.10, 0.12), paintMat);
    housing.position.set(x > 0 ? 1.11 : -1.11, 1.04, -0.52);
    const mGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.08),
      new THREE.MeshPhysicalMaterial({ color: 0x64748b, metalness: 0.98, roughness: 0.04 })
    );
    mGlass.position.set(x > 0 ? 1.11 : -1.11, 1.04, -0.455);
    cockpitGroup.add(arm, housing, mGlass);
  });

  // Roof Header & Subtle Tinted Sun Strip
  const topHeader = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.06, 0.14), alcantaraMat);
  topHeader.position.set(0, 1.68, -0.2);
  cockpitGroup.add(topHeader);

  const sunStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(1.62, 0.075),
    new THREE.MeshBasicMaterial({ color: 0x05070c, transparent: true, opacity: 0.85 })
  );
  sunStrip.position.set(0, 1.62, -0.26);
  sunStrip.rotation.x = 0.25;
  cockpitGroup.add(sunStrip);

  // Rearview Mirror
  const rvm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.085, 0.04), alcantaraMat);
  rvm.position.set(0, 1.55, -0.34);
  const rvmGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.29, 0.068),
    new THREE.MeshPhysicalMaterial({ color: 0x475569, metalness: 0.98, roughness: 0.04 })
  );
  rvmGlass.position.set(0, 1.55, -0.317);
  cockpitGroup.add(rvm, rvmGlass);

  // High-Res Modern Motorsport TFT Instrument Cluster
  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 512;
  dashCanvas.height = 192;
  const dashCtx = dashCanvas.getContext('2d');
  const dashTex = new THREE.CanvasTexture(dashCanvas);
  dashTex.colorSpace = THREE.SRGBColorSpace;
  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.49, 0.18),
    new THREE.MeshBasicMaterial({ map: dashTex })
  );
  dashScreen.position.set(0, 1.01, -0.36);
  dashScreen.rotation.x = -0.21;
  cockpitGroup.add(dashScreen);

  // Car-specific 3D Steering Wheel
  const { wheel: steeringWheel, shiftLeds, paddleL, paddleR } = buildSteeringWheel(
    carSpec,
    carbonMat,
    alcantaraMat,
    metalMat
  );
  cockpitGroup.add(steeringWheel);
  group.add(cockpitGroup);

  // Exhaust Backfire Flames (visible in Chase view)
  const exhaustMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 });
  const exhaustFlames = [];
  [-0.32, 0.32].forEach(x => {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.55, 8), exhaustMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(x, 0.28, 2.52);
    group.add(flame);
    exhaustFlames.push(flame);
  });

  // Night Mode Real Headlight SpotLights
  const headlightL = new THREE.SpotLight(0xfffbeb, 0, 130, Math.PI / 4.0, 0.45, 1.25);
  headlightL.position.set(-0.72, 0.58, -2.42);
  const hlTargetL = new THREE.Object3D();
  hlTargetL.position.set(-0.72, -0.1, -34);
  group.add(headlightL, hlTargetL);
  headlightL.target = hlTargetL;

  const headlightR = new THREE.SpotLight(0xfffbeb, 0, 130, Math.PI / 4.0, 0.45, 1.25);
  headlightR.position.set(0.72, 0.58, -2.42);
  const hlTargetR = new THREE.Object3D();
  hlTargetR.position.set(0.72, -0.1, -34);
  group.add(headlightR, hlTargetR);
  headlightR.target = hlTargetR;

  scene.add(group);

  const accentCss = '#' + (carSpec.interiorAccent || 0x38bdf8).toString(16).padStart(6, '0');

  function setCameraVisibility(isFirstPerson, isShowroom = false) {
    if (isShowroom || !isFirstPerson) {
      // Show sleek sculpted full exterior car; hide interior duplicate hood
      exteriorMesh.visible = true;
      cockpitGroup.visible = false;
    } else {
      // 1st-person driver seat: hide solid exterior roof/body so interior cockpit & sculpted hood render cleanly
      exteriorMesh.visible = false;
      cockpitGroup.visible = true;
    }
  }

  function updateDash({
    kmh,
    gear,
    rpm,
    throttleAxis,
    brakeAxis,
    nitroCharge,
    nitroActive,
    steerAngle,
    lap,
    maxLaps
  }) {
    dashCtx.fillStyle = '#06080e';
    dashCtx.fillRect(0, 0, 512, 192);

    // Subtle carbon telemetry frame
    dashCtx.strokeStyle = nitroActive ? '#38bdf8' : 'rgba(255,255,255,0.14)';
    dashCtx.lineWidth = 3;
    dashCtx.strokeRect(4, 4, 504, 184);

    // Top Segmented RPM Bar (GT3 / F1 TFT style)
    const rpmRatio = Math.min(1, Math.max(0, (rpm - 1200) / 7600));
    const segments = 24;
    const activeSegs = Math.round(rpmRatio * segments);
    for (let i = 0; i < segments; i++) {
      const sx = 18 + i * 20;
      let col = '#171c26';
      if (i < activeSegs) {
        col = i < 14 ? '#e2e8f0' : (i < 19 ? '#f59e0b' : '#ef4444');
      }
      dashCtx.fillStyle = col;
      dashCtx.fillRect(sx, 16, 15, 22);
    }

    // Center Gear Box
    dashCtx.fillStyle = '#0e131d';
    dashCtx.fillRect(216, 52, 80, 92);
    dashCtx.strokeStyle = accentCss;
    dashCtx.lineWidth = 2;
    dashCtx.strokeRect(216, 52, 80, 92);
    dashCtx.fillStyle = '#ffffff';
    dashCtx.font = '900 64px Orbitron, monospace';
    dashCtx.textAlign = 'center';
    dashCtx.textBaseline = 'middle';
    dashCtx.fillText(String(gear), 256, 100);

    // Left: Digital Speed + Car Code
    dashCtx.fillStyle = '#f8fafc';
    dashCtx.font = '900 62px Orbitron, monospace';
    dashCtx.textAlign = 'left';
    dashCtx.fillText(String(kmh).padStart(3, '0'), 22, 100);
    dashCtx.fillStyle = '#94a3b8';
    dashCtx.font = '700 15px Inter, sans-serif';
    dashCtx.fillText(`KM/H · ${carSpec.name}`, 24, 140);

    // Right: Lap & DRS/Nitro Bar
    dashCtx.fillStyle = '#cbd5e1';
    dashCtx.font = '700 17px Orbitron, monospace';
    dashCtx.textAlign = 'right';
    dashCtx.fillText(`LAP ${lap}/${maxLaps}`, 490, 72);

    dashCtx.fillStyle = '#181e29';
    dashCtx.fillRect(326, 94, 164, 16);
    dashCtx.fillStyle = nitroActive ? '#7dd3fc' : '#0284c7';
    dashCtx.fillRect(326, 94, Math.floor(164 * Math.max(0, Math.min(1, nitroCharge))), 16);
    dashCtx.fillStyle = nitroActive ? '#7dd3fc' : '#94a3b8';
    dashCtx.font = '700 14px Orbitron, monospace';
    dashCtx.fillText(nitroActive ? 'DRS ACTIVE' : 'DRS BOOST', 490, 134);

    // Bottom Smooth Analog Brake & Throttle Bars
    dashCtx.fillStyle = '#161b24';
    dashCtx.fillRect(18, 162, 136, 12);
    dashCtx.fillStyle = '#ef4444';
    dashCtx.fillRect(18, 162, Math.round(136 * brakeAxis), 12);

    dashCtx.fillStyle = '#161b24';
    dashCtx.fillRect(358, 162, 136, 12);
    dashCtx.fillStyle = '#10b981';
    dashCtx.fillRect(358, 162, Math.round(136 * throttleAxis), 12);

    // Center Steering Precision Indicator
    dashCtx.fillStyle = '#161b24';
    dashCtx.fillRect(170, 165, 172, 6);
    const sPos = 256 + steerAngle * 76;
    dashCtx.fillStyle = accentCss;
    dashCtx.fillRect(sPos - 7, 161, 14, 14);

    dashTex.needsUpdate = true;
  }

  function setNightMode(isNight) {
    const intensity = isNight ? 20 : 0;
    headlightL.intensity = intensity;
    headlightR.intensity = intensity;
  }

  function dispose() {
    scene.remove(group);
    dashTex.dispose();
  }

  return {
    group,
    steeringWheel,
    shiftLeds,
    paddleL,
    paddleR,
    brakeLightMat: exteriorMesh.userData.tailMat,
    exhaustMat,
    exhaustFlames,
    playerWheels: exteriorMesh.userData.wheels || [],
    setCameraVisibility,
    updateDash,
    setNightMode,
    dispose
  };
}
