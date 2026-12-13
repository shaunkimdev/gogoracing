import * as THREE from 'three';
import { createCarbonTexture } from './textures.js?v=3.6';
import { createDetailedCarMesh } from './cars.js?v=3.6';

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

  const accentHex = carSpec.interiorAccent || 0xf59e0b;
  const accentMat = new THREE.MeshBasicMaterial({ color: accentHex });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x161a22, roughness: 0.88, metalness: 0.06 });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.24, 14), carbonMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.set(0, 0, -0.11);
  wheel.add(shaft);

  const wStyle = carSpec.wheelStyle || 'gt3';

  if (wStyle === 'gt3' || wStyle === 'yoke') {
    // McLaren Carbon Butterfly GT Steering Wheel
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.14, 0.022), carbonMat);
    wheel.add(plate);

    [-0.155, 0.155].forEach(x => {
      const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.11, 6, 12), gripMat);
      grip.position.set(x, 0, 0.004);
      grip.rotation.z = x > 0 ? -0.1 : 0.1;
      wheel.add(grip);

      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.04, 0.028), accentMat);
      guard.position.set(x > 0 ? 0.13 : -0.13, 0.045, 0.006);
      wheel.add(guard);
    });

    const bottomBar = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.024, 0.022), carbonMat);
    bottomBar.position.set(0, -0.095, 0);
    wheel.add(bottomBar);

    const dialCols = [0xf97316, 0x22c55e, 0x38bdf8, 0xfacc15];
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
    // Porsche GT3 RS Alcantara Round Sport Steering Wheel + Yellow 12-o'clock Marker & Drive Mode Dial
    const rimRadius = 0.186;
    const rimTube = 0.022;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(rimRadius, rimTube, 14, 42), alcantaraMat);
    wheel.add(rim);

    [-1, 1].forEach(side => {
      const gArc = new THREE.Mesh(new THREE.TorusGeometry(rimRadius, rimTube + 0.003, 12, 14, 0.92), gripMat);
      gArc.rotation.z = side > 0 ? -0.46 : Math.PI - 0.46;
      wheel.add(gArc);
    });

    const topBand = new THREE.Mesh(
      new THREE.TorusGeometry(rimRadius, rimTube + 0.004, 10, 8, 0.22),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    topBand.rotation.z = Math.PI / 2 - 0.11;
    wheel.add(topBand);

    const spokeH = new THREE.Mesh(new THREE.BoxGeometry(rimRadius * 1.85, 0.042, 0.02), metalMat);
    wheel.add(spokeH);
    const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.046, rimRadius * 0.9, 0.02), carbonMat);
    spokeV.position.set(0, -rimRadius * 0.48, 0);
    wheel.add(spokeV);

    // Iconic 4-position Sport Response Rotary Pod at 4-o'clock
    const modePod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 14), accentMat);
    modePod.rotation.x = Math.PI / 2;
    modePod.position.set(0.085, -0.068, 0.014);
    wheel.add(modePod);
  }

  const paddleL = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.095, 0.008), metalMat);
  paddleL.position.set(-0.112, 0.014, -0.028);
  const paddleR = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.095, 0.008), metalMat);
  paddleR.position.set(0.112, 0.014, -0.028);
  wheel.add(paddleL, paddleR);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.06, 0.034, 22), carbonMat);
  hub.rotation.x = Math.PI / 2;
  wheel.add(hub);

  const hubRing = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.0035, 8, 24), accentMat);
  hubRing.position.z = 0.018;
  wheel.add(hubRing);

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
  // Root group positioned at road contact; chassisGroup tilts/compresses with 4-corner suspension!
  const rootGroup = new THREE.Group();
  const chassisGroup = new THREE.Group();
  rootGroup.add(chassisGroup);

  const carbonTex = createCarbonTexture();
  const carbonMat = new THREE.MeshPhysicalMaterial({
    map: carbonTex,
    roughness: 0.36,
    metalness: 0.40,
    clearcoat: 0.6
  });
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: carSpec.paintColor,
    metalness: 0.68,
    roughness: 0.13,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.85
  });
  const alcantaraMat = new THREE.MeshStandardMaterial({
    color: 0x0e1117,
    roughness: 0.94,
    metalness: 0.06
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.90,
    roughness: 0.18
  });
  const interiorGlowMat = new THREE.MeshBasicMaterial({ color: carSpec.interiorAccent || 0xf59e0b });

  // 1) Full Sculpted Exterior Mesh (shown in 3D Marina Showroom & 3rd-Person Spring-Arm Chase View)
  const exteriorMesh = createDetailedCarMesh(carSpec, { includeCabinInteriorCutout: true });
  chassisGroup.add(exteriorMesh);

  // 2) Dedicated 1st-Person Interior & Sculpted Hood Group
  const cockpitGroup = new THREE.Group();

  const hoodShape = new THREE.Shape();
  hoodShape.moveTo(-2.35, 0.44);
  hoodShape.quadraticCurveTo(-1.65, 0.66, -0.78, 0.73);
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

  if (carSpec.bodyStyle === 'mclaren') {
    // Exposed Carbon-Fiber Aero Hood Channel visible from cockpit
    const carbonInsert = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.032, 1.05), carbonMat);
    carbonInsert.position.set(0, 0.70, -1.56);
    carbonInsert.rotation.x = 0.13;
    cockpitGroup.add(carbonInsert);

    [-0.90, 0.90].forEach(x => {
      const bladeFender = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.19, 1.52), paintMat);
      bladeFender.position.set(x, 0.70, -1.44);
      bladeFender.rotation.x = 0.10;
      cockpitGroup.add(bladeFender);
    });
  } else {
    // Iconic Porsche Raised Pontoon Front Fenders + Carbon Frunk Vents visible through windshield!
    [-0.25, 0.25].forEach(x => {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.03, 0.44), carbonMat);
      vent.position.set(x, 0.71, -1.52);
      vent.rotation.x = 0.12;
      cockpitGroup.add(vent);
    });

    [-0.86, 0.86].forEach(x => {
      const pontoon = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.26, 1.58), paintMat);
      pontoon.position.set(x, 0.76, -1.44);
      pontoon.rotation.x = 0.07;
      cockpitGroup.add(pontoon);
    });
  }

  const curvedDash = createCurvedDashMesh(alcantaraMat);
  curvedDash.position.set(0, 0.69, -0.56);
  cockpitGroup.add(curvedDash);

  const dashCarbonTrim = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.06, 0.04), carbonMat);
  dashCarbonTrim.position.set(0, 0.95, -0.25);
  cockpitGroup.add(dashCarbonTrim);

  const ambientLine = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.008, 0.012), interiorGlowMat);
  ambientLine.position.set(0, 0.985, -0.24);
  cockpitGroup.add(ambientLine);

  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.36), carbonMat);
  binnacle.position.set(0, 1.07, -0.45);
  cockpitGroup.add(binnacle);

  [-0.90, 0.90].forEach(x => {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.44, 1.25), alcantaraMat);
    door.position.set(x, 0.88, -0.05);
    cockpitGroup.add(door);
  });

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x0a0d14, roughness: 0.72 });
  [-0.85, 0.85].forEach(x => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.075), pillarMat);
    pillar.position.set(x, 1.33, -0.42);
    pillar.rotation.x = 0.44;
    pillar.rotation.z = x < 0 ? -0.14 : 0.14;
    cockpitGroup.add(pillar);

    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.86, 8), carbonMat);
    cage.position.set(x * 0.93, 1.31, -0.37);
    cage.rotation.x = 0.44;
    cage.rotation.z = x < 0 ? -0.14 : 0.14;
    cockpitGroup.add(cage);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.05), carbonMat);
    arm.position.set(x > 0 ? 1.0 : -1.0, 1.02, -0.52);
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.10, 0.12),
      carSpec.bodyStyle === 'mclaren' ? carbonMat : paintMat
    );
    housing.position.set(x > 0 ? 1.11 : -1.11, 1.04, -0.52);
    const mGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.08),
      new THREE.MeshPhysicalMaterial({ color: 0x64748b, metalness: 0.98, roughness: 0.04 })
    );
    mGlass.position.set(x > 0 ? 1.11 : -1.11, 1.04, -0.455);
    cockpitGroup.add(arm, housing, mGlass);
  });

  const topHeader = new THREE.Mesh(new THREE.BoxGeometry(1.64, 0.06, 0.14), alcantaraMat);
  topHeader.position.set(0, 1.68, -0.2);
  cockpitGroup.add(topHeader);

  const rvm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.085, 0.04), alcantaraMat);
  rvm.position.set(0, 1.55, -0.34);
  const rvmGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.29, 0.068),
    new THREE.MeshPhysicalMaterial({ color: 0x475569, metalness: 0.98, roughness: 0.04 })
  );
  rvmGlass.position.set(0, 1.55, -0.317);
  cockpitGroup.add(rvm, rvmGlass);

  // Digital TFT Instrument Cluster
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

  const { wheel: steeringWheel, shiftLeds, paddleL, paddleR } = buildSteeringWheel(
    carSpec,
    carbonMat,
    alcantaraMat,
    metalMat
  );
  cockpitGroup.add(steeringWheel);
  chassisGroup.add(cockpitGroup);

  // Exhaust Backfire Flames (High-mount on McLaren vs Center-exit on Porsche!)
  const exhaustMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 });
  const exhaustFlames = [];
  const exhaustPositions = carSpec.bodyStyle === 'mclaren'
    ? [[-0.24, 0.64, 2.52], [0.24, 0.64, 2.52]]
    : [[-0.12, 0.27, 2.55], [0.12, 0.27, 2.55]];

  exhaustPositions.forEach(([ex, ey, ez]) => {
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.56, 8), exhaustMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(ex, ey, ez);
    chassisGroup.add(flame);
    exhaustFlames.push(flame);
  });

  // Night Mode Real Headlight SpotLights
  const headlightL = new THREE.SpotLight(0xfffbeb, 0, 140, Math.PI / 3.8, 0.45, 1.2);
  headlightL.position.set(-0.70, 0.58, -2.38);
  const hlTargetL = new THREE.Object3D();
  hlTargetL.position.set(-0.70, -0.1, -36);
  chassisGroup.add(headlightL, hlTargetL);
  headlightL.target = hlTargetL;

  const headlightR = new THREE.SpotLight(0xfffbeb, 0, 140, Math.PI / 3.8, 0.45, 1.2);
  headlightR.position.set(0.70, 0.58, -2.38);
  const hlTargetR = new THREE.Object3D();
  hlTargetR.position.set(0.70, -0.1, -36);
  chassisGroup.add(headlightR, hlTargetR);
  headlightR.target = hlTargetR;

  scene.add(rootGroup);

  const accentCss = '#' + (carSpec.interiorAccent || 0xf59e0b).toString(16).padStart(6, '0');
  let wingDeployHeight = 0;
  let wingPitchAngle = 0;

  function setPaintColor(hexColor) {
    paintMat.color.setHex(hexColor);
    if (exteriorMesh.userData.paintMat) {
      exteriorMesh.userData.paintMat.color.setHex(hexColor);
    }
  }

  function setCameraVisibility(isFirstPerson, isShowroom = false) {
    if (isShowroom || !isFirstPerson) {
      exteriorMesh.visible = true;
      cockpitGroup.visible = false;
    } else {
      exteriorMesh.visible = false;
      cockpitGroup.visible = true;
    }
  }

  function updateAeroAndSuspension({
    dt,
    speed,
    steerAngle,
    brakeAxis,
    nitroActive,
    suspHeave = 0,
    suspPitch = 0,
    suspRoll = 0,
    showroomDemo = false
  }) {
    // 1) 4-Corner Chassis Suspension Travel (Heave, Dive/Squat Pitch, Cornering Body Roll)
    chassisGroup.position.y = suspHeave;
    chassisGroup.rotation.x = suspPitch;
    chassisGroup.rotation.z = suspRoll;

    // 2) Front Wheel Steering Angle & Counter-Compression on Wheel Pivots
    const pivots = exteriorMesh.userData.wheelPivots || [];
    pivots.forEach((pv, idx) => {
      if (pv.userData.isFront) {
        pv.rotation.y = -steerAngle * 0.42;
      }
      // Keep tires planted on tarmac while body rolls/heaves
      const sideSign = idx % 2 === 0 ? -1 : 1;
      const foreSign = idx < 2 ? -1 : 1;
      const wheelComp = -suspHeave * 0.65 + sideSign * suspRoll * 0.55 + foreSign * suspPitch * 0.6;
      pv.position.y = pv.userData.baseY + Math.max(-0.05, Math.min(0.06, wheelComp));
    });

    // 3) Active Rear Aero Wing Deployment (Car A McLaren Airbrake vs Car B Porsche DRS)
    const wing = exteriorMesh.userData.activeWingGroup;
    if (wing) {
      let targetH = 0;
      let targetPitch = 0.06;

      if (carSpec.physics.hasActiveAero) {
        if (showroomDemo) {
          // Subtle showroom active-aero breathing showcase
          const cycle = Math.sin(performance.now() * 0.0016);
          targetH = cycle > 0.2 ? 0.10 : 0.03;
          targetPitch = cycle > 0.5 ? 0.36 : 0.12;
        } else if (brakeAxis > 0.16 && Math.abs(speed) > 10) {
          // AIRBRAKE DEPLOYED! Wing rises high and tilts steeply into wind
          targetH = 0.14;
          targetPitch = 0.58 * Math.min(1, 0.5 + brakeAxis * 0.6);
        } else if (nitroActive) {
          // DRS LOW-DRAG STREAMLINE
          targetH = 0.03;
          targetPitch = -0.08;
        } else if (Math.abs(speed) > 26) {
          // HIGH-SPEED DOWNFORCE TRIM
          targetH = 0.085;
          targetPitch = 0.18 + Math.abs(steerAngle) * 0.08;
        } else {
          targetH = 0.0;
          targetPitch = 0.02;
        }
      } else if (wing.userData.isPorscheDRS) {
        targetH = 0;
        targetPitch = nitroActive ? -0.06 : 0.15;
      }

      wingDeployHeight += (targetH - wingDeployHeight) * Math.min(1, dt * 8.5);
      wingPitchAngle += (targetPitch - wingPitchAngle) * Math.min(1, dt * 9.5);
      wing.position.y = wing.userData.baseY + wingDeployHeight;
      wing.rotation.x = wingPitchAngle;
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
    aeroStateLabel = 'AERO AUTO'
  }) {
    dashCtx.fillStyle = '#05080f';
    dashCtx.fillRect(0, 0, 512, 192);

    dashCtx.strokeStyle = nitroActive ? '#22d3ee' : 'rgba(245,158,11,0.28)';
    dashCtx.lineWidth = 3;
    dashCtx.strokeRect(4, 4, 504, 184);

    const rpmRatio = Math.min(1, Math.max(0, (rpm - 1200) / 7800));
    const segments = 24;
    const activeSegs = Math.round(rpmRatio * segments);
    for (let i = 0; i < segments; i++) {
      const sx = 18 + i * 20;
      let col = '#151b26';
      if (i < activeSegs) {
        col = i < 13 ? '#22d3ee' : (i < 19 ? '#f59e0b' : '#ef4444');
      }
      dashCtx.fillStyle = col;
      dashCtx.fillRect(sx, 16, 15, 22);
    }

    dashCtx.fillStyle = '#0c121e';
    dashCtx.fillRect(216, 52, 80, 92);
    dashCtx.strokeStyle = accentCss;
    dashCtx.lineWidth = 2;
    dashCtx.strokeRect(216, 52, 80, 92);
    dashCtx.fillStyle = '#ffffff';
    dashCtx.font = '900 64px Orbitron, monospace';
    dashCtx.textAlign = 'center';
    dashCtx.textBaseline = 'middle';
    dashCtx.fillText(String(gear), 256, 100);

    dashCtx.fillStyle = '#f8fafc';
    dashCtx.font = '900 62px Orbitron, monospace';
    dashCtx.textAlign = 'left';
    dashCtx.fillText(String(kmh).padStart(3, '0'), 22, 100);
    dashCtx.fillStyle = '#94a3b8';
    dashCtx.font = '700 14px Inter, sans-serif';
    dashCtx.fillText(`KM/H · ${carSpec.name}`, 24, 140);

    dashCtx.fillStyle = '#f59e0b';
    dashCtx.font = '700 15px Orbitron, monospace';
    dashCtx.textAlign = 'right';
    dashCtx.fillText(aeroStateLabel, 490, 72);

    dashCtx.fillStyle = '#181e29';
    dashCtx.fillRect(326, 94, 164, 16);
    dashCtx.fillStyle = nitroActive ? '#67e8f9' : '#06b6d4';
    dashCtx.fillRect(326, 94, Math.floor(164 * Math.max(0, Math.min(1, nitroCharge))), 16);
    dashCtx.fillStyle = nitroActive ? '#67e8f9' : '#94a3b8';
    dashCtx.font = '700 13px Orbitron, monospace';
    dashCtx.fillText(nitroActive ? 'DRS ACTIVE' : 'DRS BOOST', 490, 134);

    dashCtx.fillStyle = '#161b24';
    dashCtx.fillRect(18, 162, 136, 12);
    dashCtx.fillStyle = '#ef4444';
    dashCtx.fillRect(18, 162, Math.round(136 * brakeAxis), 12);

    dashCtx.fillStyle = '#161b24';
    dashCtx.fillRect(358, 162, 136, 12);
    dashCtx.fillStyle = '#10b981';
    dashCtx.fillRect(358, 162, Math.round(136 * throttleAxis), 12);

    dashCtx.fillStyle = '#161b24';
    dashCtx.fillRect(170, 165, 172, 6);
    const sPos = 256 + steerAngle * 76;
    dashCtx.fillStyle = accentCss;
    dashCtx.fillRect(sPos - 7, 161, 14, 14);

    dashTex.needsUpdate = true;
  }

  function setNightMode(isNight) {
    const intensity = isNight ? 24 : 0;
    headlightL.intensity = intensity;
    headlightR.intensity = intensity;
  }

  function dispose() {
    scene.remove(rootGroup);
    dashTex.dispose();
  }

  return {
    group: rootGroup,
    chassisGroup,
    steeringWheel,
    shiftLeds,
    paddleL,
    paddleR,
    brakeLightMat: exteriorMesh.userData.tailMat,
    exhaustMat,
    exhaustFlames,
    playerWheels: exteriorMesh.userData.wheels || [],
    setPaintColor,
    setCameraVisibility,
    updateAeroAndSuspension,
    updateDash,
    setNightMode,
    dispose
  };
}
