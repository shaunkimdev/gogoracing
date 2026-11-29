import * as THREE from 'three';
import { createCarbonTexture } from './textures.js';

export function buildPlayerCockpit(scene) {
  const group = new THREE.Group();

  const carbonTex = createCarbonTexture();
  const carbonMat = new THREE.MeshStandardMaterial({
    map: carbonTex,
    roughness: 0.48,
    metalness: 0.35
  });
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    metalness: 0.55,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08
  });
  const stripeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    metalness: 0.2,
    roughness: 0.22,
    clearcoat: 0.8
  });
  const alcantaraMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.92,
    metalness: 0.08
  });
  const brushedMetalMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.88,
    roughness: 0.22
  });
  const accentLedMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

  // ---------- EXTERIOR SCULPTED SUPERCAR HOOD & BODY ----------
  // Main aerodynamic hood (visible from 1st-person cockpit & hood view)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.22, 2.35), paintMat);
  hood.position.set(0, 0.67, -1.58);
  hood.rotation.x = 0.075;
  hood.castShadow = true;
  hood.receiveShadow = true;
  group.add(hood);

  // Hood center air extractor vent
  const hoodVent = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.68), carbonMat);
  hoodVent.position.set(0, 0.80, -1.65);
  hoodVent.rotation.x = 0.075;
  group.add(hoodVent);

  // Twin GT racing stripes on hood
  [-0.24, 0.24].forEach(x => {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.015, 2.28), stripeMat);
    stripe.position.set(x, 0.79, -1.58);
    stripe.rotation.x = 0.075;
    group.add(stripe);
  });

  // Sculpted muscular front fenders
  [-0.94, 0.94].forEach(x => {
    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 2.45), paintMat);
    fender.position.set(x, 0.74, -1.52);
    fender.rotation.x = 0.04;
    fender.castShadow = true;
    group.add(fender);

    // Front splitter corner flick
    const flick = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.6), carbonMat);
    flick.position.set(x, 0.34, -2.55);
    group.add(flick);
  });

  // Rear body, diffuser & GT carbon wing (visible in 3rd-person chase view)
  const rearBody = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.56, 2.35), paintMat);
  rearBody.position.set(0, 0.56, 0.96);
  rearBody.castShadow = true;
  group.add(rearBody);

  const roofPanel = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.08, 1.35), carbonMat);
  roofPanel.position.set(0, 1.69, 0.42);
  group.add(roofPanel);

  const rearGlass = new THREE.Mesh(
    new THREE.BoxGeometry(1.48, 0.45, 0.95),
    new THREE.MeshPhysicalMaterial({ color: 0x090d16, metalness: 0.9, roughness: 0.08 })
  );
  rearGlass.position.set(0, 1.24, 1.15);
  rearGlass.rotation.x = -0.32;
  group.add(rearGlass);

  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.07, 0.42), carbonMat);
  spoiler.position.set(0, 1.2, 2.02);
  spoiler.castShadow = true;
  group.add(spoiler);
  [-0.74, 0.74].forEach(x => {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.24), carbonMat);
    strut.position.set(x, 0.98, 2.0);
    group.add(strut);
    const endplate = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.48), paintMat);
    endplate.position.set(x > 0 ? 1.09 : -1.09, 1.18, 2.02);
    group.add(endplate);
  });

  // Player glowing taillights (brighten when braking!)
  const brakeLightMat = new THREE.MeshBasicMaterial({ color: 0xaa1111 });
  [-0.68, 0.68].forEach(x => {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.13, 0.07), brakeLightMat);
    tail.position.set(x, 0.68, 2.15);
    group.add(tail);
  });

  // Exhaust pipes (for backfire glow)
  const exhaustMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0 });
  const exhaustFlames = [];
  [-0.32, 0.32].forEach(x => {
    const pipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.2, 12),
      brushedMetalMat
    );
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(x, 0.34, 2.16);
    group.add(pipe);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.55, 8), exhaustMat);
    flame.rotation.x = Math.PI / 2;
    flame.position.set(x, 0.34, 2.48);
    group.add(flame);
    exhaustFlames.push(flame);
  });

  // Player Headlights (active in Night GP!)
  const headlightL = new THREE.SpotLight(0xfffbeb, 0, 120, Math.PI / 4.2, 0.45, 1.3);
  headlightL.position.set(-0.72, 0.64, -2.5);
  const hlTargetL = new THREE.Object3D();
  hlTargetL.position.set(-0.72, 0.0, -32);
  group.add(headlightL, hlTargetL);
  headlightL.target = hlTargetL;

  const headlightR = new THREE.SpotLight(0xfffbeb, 0, 120, Math.PI / 4.2, 0.45, 1.3);
  headlightR.position.set(0.72, 0.64, -2.5);
  const hlTargetR = new THREE.Object3D();
  hlTargetR.position.set(0.72, 0.0, -32);
  group.add(headlightR, hlTargetR);
  headlightR.target = hlTargetR;

  // Wheels (for chase view)
  const wheelGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.34, 18);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.85 });
  const playerWheels = [];
  [[-1.04, 0.37, -1.42], [1.04, 0.37, -1.42], [-1.04, 0.37, 1.38], [1.04, 0.37, 1.38]].forEach(pos => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(pos[0], pos[1], pos[2]);
    group.add(w);
    playerWheels.push(w);
  });

  // ---------- 1ST-PERSON SUPERCAR COCKPIT INTERIOR ----------
  // Sculpted carbon dashboard cowl
  const dashBase = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.34, 0.72), carbonMat);
  dashBase.position.set(0, 0.85, -0.58);
  group.add(dashBase);

  // Instrument binnacle hood over digital cluster
  const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.42), alcantaraMat);
  binnacle.position.set(0, 1.07, -0.48);
  group.add(binnacle);

  // Glowing cyan cockpit ambient strip along dashboard
  const ambientStrip = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.012, 0.015), accentLedMat);
  ambientStrip.position.set(0, 0.99, -0.23);
  group.add(ambientStrip);

  // Interior door bolsters
  [-0.92, 0.92].forEach(x => {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 1.3), alcantaraMat);
    door.position.set(x, 0.9, -0.05);
    group.add(door);
  });

  // Windshield A-pillars & carbon roll-cage header
  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x0b1120, roughness: 0.65 });
  [-0.86, 0.86].forEach(x => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.92, 0.08), pillarMat);
    pillar.position.set(x, 1.34, -0.42);
    pillar.rotation.x = 0.44;
    pillar.rotation.z = x < 0 ? -0.14 : 0.14;
    group.add(pillar);

    // Side wing mirrors (visible in 1st-person!)
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.05, 0.06), carbonMat);
    mirrorArm.position.set(x > 0 ? 1.02 : -1.02, 1.06, -0.52);
    group.add(mirrorArm);

    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.11, 0.12), paintMat);
    mirrorHousing.position.set(x > 0 ? 1.13 : -1.13, 1.08, -0.52);
    group.add(mirrorHousing);

    const mirrorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(0.17, 0.085),
      new THREE.MeshPhysicalMaterial({ color: 0x64748b, metalness: 0.98, roughness: 0.04 })
    );
    mirrorGlass.position.set(x > 0 ? 1.13 : -1.13, 1.08, -0.455);
    group.add(mirrorGlass);
  });

  const topHeader = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.065, 0.14), alcantaraMat);
  topHeader.position.set(0, 1.69, -0.2);
  group.add(topHeader);

  // Sun-strip banner at top of windshield
  const sunStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(1.62, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x020617, transparent: true, opacity: 0.82 })
  );
  sunStrip.position.set(0, 1.63, -0.26);
  sunStrip.rotation.x = 0.25;
  group.add(sunStrip);

  // Rearview Mirror
  const rvmHousing = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.095, 0.045), alcantaraMat);
  rvmHousing.position.set(0, 1.56, -0.34);
  group.add(rvmHousing);
  const rvmGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.31, 0.075),
    new THREE.MeshPhysicalMaterial({ color: 0x475569, metalness: 0.98, roughness: 0.05 })
  );
  rvmGlass.position.set(0, 1.56, -0.315);
  group.add(rvmGlass);

  // High-Res Live Digital Instrument Cluster (behind steering wheel)
  const dashCanvas = document.createElement('canvas');
  dashCanvas.width = 512;
  dashCanvas.height = 192;
  const dashCtx = dashCanvas.getContext('2d');
  const dashTex = new THREE.CanvasTexture(dashCanvas);
  dashTex.colorSpace = THREE.SRGBColorSpace;
  const dashScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.48, 0.175),
    new THREE.MeshBasicMaterial({ map: dashTex })
  );
  dashScreen.position.set(0, 1.015, -0.37);
  dashScreen.rotation.x = -0.22;
  group.add(dashScreen);

  // ---------- 3D GT3 / F1 RACE STEERING WHEEL (SYNCS WITH SMARTPHONE GYRO!) ----------
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, 0.915, -0.17);
  steeringWheel.rotation.x = -0.21;

  // Steering column shaft
  const colShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.044, 0.24, 14),
    carbonMat
  );
  colShaft.rotation.x = Math.PI / 2;
  colShaft.position.set(0, 0, -0.11);
  steeringWheel.add(colShaft);

  // Alcantara race rim
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.023, 14, 36), alcantaraMat);
  steeringWheel.add(rim);

  // Side ergonomic grip sleeves (slightly thicker perforated grips)
  [-1, 1].forEach(side => {
    const grip = new THREE.Mesh(
      new THREE.TorusGeometry(0.185, 0.0265, 12, 12, 0.95),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82, metalness: 0.1 })
    );
    grip.rotation.z = side > 0 ? -0.47 : Math.PI - 0.47;
    steeringWheel.add(grip);
  });

  // Red 12-o'clock top center racing marker
  const topBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.185, 0.0255, 10, 8, 0.22),
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  topBand.rotation.z = Math.PI / 2 - 0.11;
  steeringWheel.add(topBand);

  // Sculpted carbon spokes
  const spokeH = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.048, 0.022), carbonMat);
  steeringWheel.add(spokeH);
  const spokeV = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.165, 0.022), carbonMat);
  spokeV.position.set(0, -0.09, 0);
  steeringWheel.add(spokeV);

  // Metallic paddle shifters behind spokes
  const paddleL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.095, 0.008), brushedMetalMat);
  paddleL.position.set(-0.115, 0.015, -0.028);
  const paddleR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.095, 0.008), brushedMetalMat);
  paddleR.position.set(0.115, 0.015, -0.028);
  steeringWheel.add(paddleL, paddleR);

  // Steering wheel thumb rotary buttons (colorful F1-style accents)
  const btnColors = [0xef4444, 0x22c55e, 0x38bdf8, 0xfacc15];
  [[-0.11, 0.012], [-0.082, -0.01], [0.11, 0.012], [0.082, -0.01]].forEach((xy, i) => {
    const b = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.012, 10),
      new THREE.MeshBasicMaterial({ color: btnColors[i] })
    );
    b.rotation.x = Math.PI / 2;
    b.position.set(xy[0], xy[1], 0.015);
    steeringWheel.add(b);
  });

  // Center carbon hub + glowing rim ring
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.036, 20), carbonMat);
  hub.rotation.x = Math.PI / 2;
  steeringWheel.add(hub);

  const hubRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.06, 0.004, 8, 24),
    accentLedMat
  );
  hubRing.position.z = 0.019;
  steeringWheel.add(hubRing);

  // Integrated 8-LED RPM Shift Light Bar on Steering Wheel Top Hub!
  const shiftLeds = [];
  for (let i = 0; i < 8; i++) {
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.007, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x1e293b })
    );
    led.position.set(-0.056 + i * 0.016, 0.072, 0.016);
    steeringWheel.add(led);
    shiftLeds.push(led);
  }

  group.add(steeringWheel);
  scene.add(group);

  function updateDash({ kmh, gear, rpm, throttle, brake, nitroCharge, nitroActive, steerAngle, lap, maxLaps }) {
    dashCtx.fillStyle = '#040812';
    dashCtx.fillRect(0, 0, 512, 192);

    // Subtle bezel border
    dashCtx.strokeStyle = nitroActive ? '#38bdf8' : '#1e293b';
    dashCtx.lineWidth = 4;
    dashCtx.strokeRect(4, 4, 504, 184);

    // Top RPM Bar
    const rpmRatio = Math.min(1, Math.max(0, (rpm - 1200) / 7600));
    const grad = dashCtx.createLinearGradient(18, 0, 494, 0);
    grad.addColorStop(0, '#22c55e');
    grad.addColorStop(0.58, '#facc15');
    grad.addColorStop(0.84, '#f97316');
    grad.addColorStop(1, '#ef4444');
    dashCtx.fillStyle = '#111827';
    dashCtx.fillRect(18, 16, 476, 22);
    dashCtx.fillStyle = grad;
    dashCtx.fillRect(18, 16, Math.floor(476 * rpmRatio), 22);

    // RPM tick marks
    dashCtx.fillStyle = '#040812';
    for (let x = 58; x < 490; x += 40) {
      dashCtx.fillRect(x, 16, 3, 22);
    }

    // Center Gear Box
    dashCtx.fillStyle = '#0f172a';
    dashCtx.fillRect(216, 52, 80, 94);
    dashCtx.strokeStyle = '#38bdf8';
    dashCtx.lineWidth = 2;
    dashCtx.strokeRect(216, 52, 80, 94);
    dashCtx.fillStyle = '#38bdf8';
    dashCtx.font = '900 66px Orbitron, monospace';
    dashCtx.textAlign = 'center';
    dashCtx.textBaseline = 'middle';
    dashCtx.fillText(String(gear), 256, 102);

    // Left: Digital Speed
    dashCtx.fillStyle = '#ffffff';
    dashCtx.font = '900 64px Orbitron, monospace';
    dashCtx.textAlign = 'left';
    dashCtx.fillText(String(kmh).padStart(3, '0'), 22, 102);
    dashCtx.fillStyle = '#64748b';
    dashCtx.font = '700 18px Inter, sans-serif';
    dashCtx.fillText('KM/H', 24, 144);

    // Right: Nitro / DRS & Lap
    dashCtx.fillStyle = '#94a3b8';
    dashCtx.font = '700 18px Orbitron, monospace';
    dashCtx.textAlign = 'right';
    dashCtx.fillText(`LAP ${lap}/${maxLaps}`, 490, 74);

    // Nitro meter
    dashCtx.fillStyle = '#1e293b';
    dashCtx.fillRect(326, 98, 164, 18);
    dashCtx.fillStyle = nitroActive ? '#7dd3fc' : '#0284c7';
    dashCtx.fillRect(326, 98, Math.floor(164 * Math.max(0, Math.min(1, nitroCharge))), 18);
    dashCtx.fillStyle = nitroActive ? '#7dd3fc' : '#38bdf8';
    dashCtx.font = '700 15px Orbitron, monospace';
    dashCtx.fillText(nitroActive ? 'BOOST ON' : 'DRS / NITRO', 490, 138);

    // Bottom pedal & steering telemetry bars
    dashCtx.fillStyle = brake ? '#ef4444' : '#334155';
    dashCtx.fillRect(18, 164, 130, 12);
    dashCtx.fillStyle = throttle ? '#10b981' : '#334155';
    dashCtx.fillRect(364, 164, 130, 12);

    // Steering indicator dot
    dashCtx.fillStyle = '#1e293b';
    dashCtx.fillRect(168, 166, 176, 8);
    const sPos = 256 + steerAngle * 78;
    dashCtx.fillStyle = '#22d3ee';
    dashCtx.fillRect(sPos - 8, 162, 16, 16);

    dashTex.needsUpdate = true;
  }

  function setNightMode(isNight) {
    const intensity = isNight ? 18 : 0;
    headlightL.intensity = intensity;
    headlightR.intensity = intensity;
  }

  return {
    group,
    steeringWheel,
    shiftLeds,
    paddleL,
    paddleR,
    brakeLightMat,
    exhaustMat,
    exhaustFlames,
    playerWheels,
    updateDash,
    setNightMode
  };
}
