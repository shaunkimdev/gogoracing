import * as THREE from 'three';
import {
  createAsphaltTextures,
  createCurbTexture,
  createArmcoTexture,
  createGravelTexture,
  createGroundDetailTexture,
  createFoliageTexture,
  createCheckeredLineTexture,
  createBannerTexture,
  createSponsorBoardTexture,
  createDistanceBoardTexture
} from './textures.js?v=2.1';

export const TRACK_HALF_WIDTH = 9.8;
export const TRACK_SAMPLES = 540;

export function createTrackData() {
  // Flowing 2.0km GP circuit with natural elevation changes, fast sweepers, hairpin & chicane
  const ctrlPts = [
    new THREE.Vector3(0, 0.0, 0),
    new THREE.Vector3(0, 0.0, -175),
    new THREE.Vector3(28, 2.2, -315),
    new THREE.Vector3(135, 6.2, -370),
    new THREE.Vector3(265, 5.4, -310),
    new THREE.Vector3(330, 1.5, -185),
    new THREE.Vector3(245, 0.2, -90),
    new THREE.Vector3(295, 3.4, 48),
    new THREE.Vector3(245, 2.0, 195),
    new THREE.Vector3(120, 0.5, 235),
    new THREE.Vector3(25, 0.0, 155)
  ];

  const trackCurve = new THREE.CatmullRomCurve3(ctrlPts, true, 'catmullrom', 0.45);
  const trackLength = trackCurve.getLength();

  const up = new THREE.Vector3(0, 1, 0);
  const points = [];
  const tangents = [];
  const rights = [];
  const normals = [];

  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;

  for (let i = 0; i < TRACK_SAMPLES; i++) {
    const t = i / TRACK_SAMPLES;
    const p = trackCurve.getPointAt(t);
    const tan = trackCurve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tan, up).normalize();
    const normal = new THREE.Vector3().crossVectors(right, tan).normalize();

    points.push(p);
    tangents.push(tan);
    rights.push(right);
    normals.push(normal);

    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }

  return {
    curve: trackCurve,
    length: trackLength,
    points,
    tangents,
    rights,
    normals,
    bounds: { minX, maxX, minZ, maxZ }
  };
}

function buildRibbonGeometry(track, innerOffset, outerOffset, yOffset, uTile = 1) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const N = TRACK_SAMPLES;

  for (let i = 0; i <= N; i++) {
    const idx = i % N;
    const p = track.points[idx];
    const r = track.rights[idx];
    const vCoord = i / N;

    const pL = p.clone().addScaledVector(r, innerOffset);
    const pR = p.clone().addScaledVector(r, outerOffset);
    positions.push(pL.x, pL.y + yOffset, pL.z);
    positions.push(pR.x, pR.y + yOffset, pR.z);
    uvs.push(0, vCoord * uTile);
    uvs.push(1, vCoord * uTile);

    if (i < N) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildWallGeometry(track, offset, yBottom, height) {
  const positions = [];
  const uvs = [];
  const indices = [];
  const N = TRACK_SAMPLES;
  for (let i = 0; i <= N; i++) {
    const idx = i % N;
    const p = track.points[idx].clone().addScaledVector(track.rights[idx], offset);
    const u = i / N;
    positions.push(p.x, p.y + yBottom, p.z);
    positions.push(p.x, p.y + yBottom + height, p.z);
    uvs.push(u, 0);
    uvs.push(u, 1);
    if (i < N) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted continuous Alpine / Mediterranean Rolling Valley Terrain (replaces toy flat plane & cone mountains!)
function buildRollingValleyTerrain(track) {
  const size = 2400;
  const segs = 96;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  // Subsample track for fast distance check per terrain vertex
  const trackSub = [];
  for (let i = 0; i < TRACK_SAMPLES; i += 6) {
    trackSub.push(track.points[i]);
  }

  const valleyCenterX = 160;
  const valleyCenterZ = -65;

  const colValley = new THREE.Color(0x3a4a34); // Natural olive meadow
  const colSlope = new THREE.Color(0x525744);  // Dry hillside grass
  const colRock = new THREE.Color(0x595b60);   // Alpine limestone rock
  const colPeak = new THREE.Color(0x7c828a);   // High misty ridge
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + valleyCenterX;
    const z = pos.getZ(i) + valleyCenterZ;
    pos.setX(i, x);
    pos.setZ(i, z);

    // Distance to nearest track point
    let minDistSq = Infinity;
    let nearestY = 0;
    for (let j = 0; j < trackSub.length; j++) {
      const tp = trackSub[j];
      const dx = x - tp.x;
      const dz = z - tp.z;
      const dsq = dx * dx + dz * dz;
      if (dsq < minDistSq) {
        minDistSq = dsq;
        nearestY = tp.y;
      }
    }
    const dist = Math.sqrt(minDistSq);

    // Smoothly depress & match trackbed within 36m so road never clips terrain
    const trackMask = Math.max(0, Math.min(1, (dist - 30) / 85));
    const smoothMask = trackMask * trackMask * (3 - 2 * trackMask);

    // Natural multi-octave rolling ridges surrounding the valley
    const radialDist = Math.hypot(x - valleyCenterX, z - valleyCenterZ);
    const bowlRise = Math.pow(Math.max(0, (radialDist - 300) / 720), 1.65) * 145;
    const hills =
      Math.sin(x * 0.0055 + 0.4) * Math.cos(z * 0.0052) * 28 +
      Math.sin(x * 0.012 - z * 0.009) * 13 +
      Math.cos(x * 0.021 + z * 0.018) * 5.5;

    const rawY = Math.max(-2.5, bowlRise + hills);
    const y = (nearestY - 0.55) * (1 - smoothMask) + rawY * smoothMask;
    pos.setY(i, y);

    // Realistic elevation-based vertex tinting
    if (y < 14) {
      tmpCol.copy(colValley).lerp(colSlope, Math.max(0, y / 14));
    } else if (y < 52) {
      tmpCol.copy(colSlope).lerp(colRock, (y - 14) / 38);
    } else {
      tmpCol.copy(colRock).lerp(colPeak, Math.min(1, (y - 52) / 65));
    }
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const detailTex = createGroundDetailTexture();
  const mat = new THREE.MeshStandardMaterial({
    map: detailTex,
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

export function buildTrackScenery(scene, track) {
  const trackAssets = {
    gantryLights: [],
    floodlightBulbs: [],
    neonStrips: []
  };

  // 1) Continuous Sculpted Rolling Valley Terrain
  const terrain = buildRollingValleyTerrain(track);
  scene.add(terrain);

  // 2) Raked FIA Gravel Run-off Strips (with sloped shoulders to ground)
  const gravelTex = createGravelTexture();
  const gravelMat = new THREE.MeshStandardMaterial({ map: gravelTex, roughness: 0.95 });
  const gravelL = new THREE.Mesh(
    buildRibbonGeometry(track, -TRACK_HALF_WIDTH - 5.6, -TRACK_HALF_WIDTH - 1.15, -0.02),
    gravelMat
  );
  const gravelR = new THREE.Mesh(
    buildRibbonGeometry(track, TRACK_HALF_WIDTH + 1.15, TRACK_HALF_WIDTH + 5.6, -0.02),
    gravelMat
  );
  gravelL.receiveShadow = true;
  gravelR.receiveShadow = true;
  scene.add(gravelL, gravelR);

  // Road embankment skirts so elevated hills look solid from every angle
  const bankMat = new THREE.MeshStandardMaterial({ color: 0x3f433b, roughness: 0.96, side: THREE.DoubleSide });
  scene.add(new THREE.Mesh(buildWallGeometry(track, -TRACK_HALF_WIDTH - 5.6, -6.0, 6.02), bankMat));
  scene.add(new THREE.Mesh(buildWallGeometry(track, TRACK_HALF_WIDTH + 5.6, -6.0, 6.02), bankMat));

  // 3) Photorealistic PBR Motorsport Asphalt (Color + Bump + Roughness Sheen!)
  const { map: asphaltMap, bumpMap: asphaltBump, roughnessMap: asphaltRough } = createAsphaltTextures();
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltMap,
    bumpMap: asphaltBump,
    bumpScale: 0.025,
    roughnessMap: asphaltRough,
    roughness: 0.95,
    metalness: 0.06
  });
  const roadMesh = new THREE.Mesh(
    buildRibbonGeometry(track, -TRACK_HALF_WIDTH, TRACK_HALF_WIDTH, 0.04),
    roadMat
  );
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  // 4) Weathered FIA Red/White Curbs
  const curbMat = new THREE.MeshStandardMaterial({
    map: createCurbTexture(),
    roughness: 0.72,
    metalness: 0.04
  });
  const curbL = new THREE.Mesh(
    buildRibbonGeometry(track, -TRACK_HALF_WIDTH - 1.45, -TRACK_HALF_WIDTH + 0.04, 0.08),
    curbMat
  );
  const curbR = new THREE.Mesh(
    buildRibbonGeometry(track, TRACK_HALF_WIDTH - 0.04, TRACK_HALF_WIDTH + 1.45, 0.08),
    curbMat
  );
  curbL.receiveShadow = true;
  curbR.receiveShadow = true;
  scene.add(curbL, curbR);

  // 5) Corrugated Galvanized Steel Armco Guardrails + Instanced Posts
  const armcoMat = new THREE.MeshStandardMaterial({
    map: createArmcoTexture(),
    metalness: 0.68,
    roughness: 0.36,
    side: THREE.DoubleSide
  });
  const wallL = new THREE.Mesh(buildWallGeometry(track, -TRACK_HALF_WIDTH - 5.1, 0.22, 0.88), armcoMat);
  const wallR = new THREE.Mesh(buildWallGeometry(track, TRACK_HALF_WIDTH + 5.1, 0.22, 0.88), armcoMat);
  wallL.castShadow = true;
  wallR.castShadow = true;
  scene.add(wallL, wallR);

  // Instanced Armco Steel Support Posts
  const postGeo = new THREE.BoxGeometry(0.14, 1.15, 0.14);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.4 });
  const postCount = Math.floor(TRACK_SAMPLES / 3) * 2;
  const postInst = new THREE.InstancedMesh(postGeo, postMat, postCount);
  const dummy = new THREE.Object3D();
  let pIdx = 0;
  for (let i = 0; i < TRACK_SAMPLES; i += 3) {
    [-1, 1].forEach(side => {
      if (pIdx >= postCount) return;
      const p = track.points[i].clone().addScaledVector(track.rights[i], side * (TRACK_HALF_WIDTH + 5.28));
      dummy.position.set(p.x, p.y + 0.55, p.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      postInst.setMatrixAt(pIdx++, dummy.matrix);
    });
  }
  scene.add(postInst);

  // Subtle Night GP LED Safety Rail Strip
  const neonMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.08, side: THREE.DoubleSide });
  scene.add(new THREE.Mesh(buildWallGeometry(track, -TRACK_HALF_WIDTH - 5.04, 1.09, 0.07), neonMat));
  scene.add(new THREE.Mesh(buildWallGeometry(track, TRACK_HALF_WIDTH + 5.04, 1.09, 0.07), neonMat));
  trackAssets.neonStrips.push(neonMat);

  // 6) Checkered Start/Finish Line & Starting Grid Slots
  const startP = track.points[0];
  const startT = track.tangents[0];
  const checkerMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 1.94, 4.0),
    new THREE.MeshStandardMaterial({ map: createCheckeredLineTexture(), roughness: 0.78 })
  );
  checkerMesh.rotation.x = -Math.PI / 2;
  checkerMesh.position.set(startP.x, startP.y + 0.06, startP.z);
  checkerMesh.receiveShadow = true;
  scene.add(checkerMesh);

  const gridLineMat = new THREE.MeshBasicMaterial({ color: 0xdbe4ef, transparent: true, opacity: 0.7 });
  for (let i = 0; i < 5; i++) {
    const idx = (i * 2 + 2) % TRACK_SAMPLES;
    const side = i % 2 === 0 ? -3.4 : 3.4;
    const gp = track.points[idx].clone().addScaledVector(track.rights[idx], side);
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.24), gridLineMat);
    bar.rotation.x = -Math.PI / 2;
    bar.position.set(gp.x, gp.y + 0.06, gp.z);
    scene.add(bar);
  }

  // 7) Modern Steel Truss F1 Start / Finish Gantry with 5 Live Starting Lights
  const gantry = new THREE.Group();
  gantry.position.copy(startP);
  gantry.lookAt(startP.clone().add(startT));

  const trussMat = new THREE.MeshStandardMaterial({ color: 0x1c212b, metalness: 0.8, roughness: 0.28 });
  [-TRACK_HALF_WIDTH - 2.8, TRACK_HALF_WIDTH + 2.8].forEach(x => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.15, 9.4, 1.15), trussMat);
    col.position.set(x, 4.7, 0);
    col.castShadow = true;
    gantry.add(col);
  });

  const mainBanner = new THREE.Mesh(
    new THREE.BoxGeometry((TRACK_HALF_WIDTH + 3.2) * 2, 2.35, 0.85),
    new THREE.MeshStandardMaterial({ map: createBannerTexture('GOGO RACING GP', '#dc2626'), roughness: 0.4, metalness: 0.2 })
  );
  mainBanner.position.set(0, 8.3, 0);
  gantry.add(mainBanner);

  // 5 F1 Start Light Pods
  const podMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, metalness: 0.6, roughness: 0.35 });
  for (let i = 0; i < 5; i++) {
    const x = -4.2 + i * 2.1;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.45, 0.45), podMat);
    housing.position.set(x, 6.25, 0.22);
    gantry.add(housing);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0x1f2430 });
    const bFront = new THREE.Mesh(new THREE.CircleGeometry(0.34, 16), bulbMat);
    bFront.position.set(x, 6.25, -0.02);
    bFront.rotation.y = Math.PI;
    const bBack = new THREE.Mesh(new THREE.CircleGeometry(0.34, 16), bulbMat);
    bBack.position.set(x, 6.25, 0.46);
    gantry.add(bFront, bBack);
    trackAssets.gantryLights.push(bulbMat);
  }
  scene.add(gantry);

  // Mid-circuit modern glass & steel footbridge
  const midIdx = Math.floor(TRACK_SAMPLES * 0.48);
  const midP = track.points[midIdx];
  const midBridge = new THREE.Group();
  midBridge.position.copy(midP);
  midBridge.lookAt(midP.clone().add(track.tangents[midIdx]));
  [-TRACK_HALF_WIDTH - 2.8, TRACK_HALF_WIDTH + 2.8].forEach(x => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.0, 8.4, 1.0), trussMat);
    p.position.set(x, 4.2, 0);
    p.castShadow = true;
    midBridge.add(p);
  });
  const midBanner = new THREE.Mesh(
    new THREE.BoxGeometry((TRACK_HALF_WIDTH + 3.1) * 2, 2.1, 0.85),
    new THREE.MeshStandardMaterial({ map: createBannerTexture('APEX MOTORSPORT', '#f59e0b'), roughness: 0.4 })
  );
  midBanner.position.set(0, 7.6, 0);
  midBridge.add(midBanner);
  scene.add(midBridge);

  // 8) Architectural Pit Complex & Race Control Tower
  const pitBuilding = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x262b34, roughness: 0.65, metalness: 0.2 });
  const pitBase = new THREE.Mesh(new THREE.BoxGeometry(12, 6.0, 58), concreteMat);
  pitBase.position.set(0, 3.0, 0);
  pitBase.castShadow = true;
  pitBuilding.add(pitBase);

  // Pit garage shutter bays
  const bayMat = new THREE.MeshStandardMaterial({ color: 0x0f1218, roughness: 0.5, metalness: 0.5 });
  for (let z = -22; z <= 22; z += 7.4) {
    const bay = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.2, 5.2), bayMat);
    bay.position.set(6.05, 1.6, z);
    pitBuilding.add(bay);
  }

  // Tinted panoramic hospitality glass
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x111827,
    metalness: 0.85,
    roughness: 0.08,
    clearcoat: 1.0
  });
  const pitGlass = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.9, 54), glassMat);
  pitGlass.position.set(6.08, 4.65, 0);
  pitBuilding.add(pitGlass);

  // Red motorsport fascia trim
  const trimBar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 58.2), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4 }));
  trimBar.position.set(6.06, 5.85, 0);
  pitBuilding.add(trimBar);

  // Race Control Tower
  const tower = new THREE.Mesh(new THREE.BoxGeometry(8.5, 13.5, 11), concreteMat);
  tower.position.set(-1.2, 6.75, -20);
  tower.castShadow = true;
  pitBuilding.add(tower);
  const towerGlass = new THREE.Mesh(new THREE.BoxGeometry(8.8, 2.4, 11.3), glassMat);
  towerGlass.position.set(-1.2, 11.6, -20);
  pitBuilding.add(towerGlass);

  const pitIdx = 15;
  const pitPos = track.points[pitIdx].clone().addScaledVector(track.rights[pitIdx], -TRACK_HALF_WIDTH - 15.5);
  pitBuilding.position.copy(pitPos);
  pitBuilding.lookAt(pitPos.clone().add(track.tangents[pitIdx]));
  scene.add(pitBuilding);

  // 9) Architectural Cantilevered Grandstands
  const standConcrete = new THREE.MeshStandardMaterial({ color: 0x343a44, roughness: 0.78 });
  const standRoof = new THREE.MeshStandardMaterial({ color: 0x151922, metalness: 0.55, roughness: 0.35 });
  const standIndices = [6, 22, 38, 512];
  standIndices.forEach(idx => {
    const stand = new THREE.Group();
    for (let tier = 0; tier < 5; tier++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.05, 26), standConcrete);
      step.position.set(tier * 1.85, 0.65 + tier * 1.05, 0);
      step.castShadow = true;
      stand.add(step);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.35, 27), standRoof);
    roof.position.set(3.8, 7.6, 0);
    roof.rotation.z = 0.08;
    stand.add(roof);

    [-11, 0, 11].forEach(z => {
      const support = new THREE.Mesh(new THREE.BoxGeometry(0.45, 7.6, 0.45), trussMat);
      support.position.set(8.6, 3.8, z);
      stand.add(support);
    });

    const pos = track.points[idx].clone().addScaledVector(track.rights[idx], TRACK_HALF_WIDTH + 14.5);
    stand.position.copy(pos);
    stand.lookAt(pos.clone().add(track.tangents[idx]));
    scene.add(stand);
  });

  // 10) Refined Motorsport Sponsor Boards & Braking Distance Markers (150 / 100 / 50m)
  const sponsors = [
    createSponsorBoardTexture('GOGO RACING', '#10141c', '#f8fafc', '#dc2626'),
    createSponsorBoardTexture('APEX TELEMETRY', '#111827', '#e2e8f0', '#0ea5e9'),
    createSponsorBoardTexture('VALKYRIE GT', '#18181b', '#f4f4f5', '#f59e0b'),
    createSponsorBoardTexture('GYRO DRIVE', '#0f172a', '#e2e8f0', '#10b981')
  ];
  const boardGeo = new THREE.BoxGeometry(0.28, 1.55, 8.2);
  for (let i = 12; i < TRACK_SAMPLES; i += 28) {
    const side = (i / 28) % 2 === 0 ? 1 : -1;
    const mat = new THREE.MeshStandardMaterial({ map: sponsors[(i / 28) % sponsors.length], roughness: 0.5 });
    const board = new THREE.Mesh(boardGeo, mat);
    const p = track.points[i].clone().addScaledVector(track.rights[i], side * (TRACK_HALF_WIDTH + 6.4));
    board.position.set(p.x, p.y + 0.95, p.z);
    board.lookAt(p.clone().add(track.tangents[i]));
    scene.add(board);
  }

  // Braking markers
  const distMats = {
    150: new THREE.MeshStandardMaterial({ map: createDistanceBoardTexture('150'), roughness: 0.55 }),
    100: new THREE.MeshStandardMaterial({ map: createDistanceBoardTexture('100'), roughness: 0.55 }),
    50: new THREE.MeshStandardMaterial({ map: createDistanceBoardTexture('50'), roughness: 0.55 })
  };
  const distGeo = new THREE.BoxGeometry(1.65, 1.05, 0.12);
  [
    { cornerIdx: 74, side: -1 },
    { cornerIdx: 226, side: 1 },
    { cornerIdx: 410, side: 1 }
  ].forEach(z => {
    [
      { meters: 150, offset: -24 },
      { meters: 100, offset: -16 },
      { meters: 50, offset: -8 }
    ].forEach(m => {
      const idx = (z.cornerIdx + m.offset + TRACK_SAMPLES) % TRACK_SAMPLES;
      const p = track.points[idx].clone().addScaledVector(track.rights[idx], z.side * (TRACK_HALF_WIDTH + 5.8));
      const sign = new THREE.Mesh(distGeo, distMats[m.meters]);
      sign.position.set(p.x, p.y + 1.25, p.z);
      sign.lookAt(p.clone().sub(track.tangents[idx]));
      scene.add(sign);
    });
  });

  // 11) Stadium Floodlight Towers
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, metalness: 0.72, roughness: 0.35 });
  for (let i = 0; i < TRACK_SAMPLES; i += 34) {
    const side = (i / 34) % 2 === 0 ? 1 : -1;
    const p = track.points[i].clone().addScaledVector(track.rights[i], side * (TRACK_HALF_WIDTH + 11.5));
    const tower = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 16, 8), poleMat);
    pole.position.y = 8;
    tower.add(pole);

    const head = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.85, 0.45), poleMat);
    head.position.set(0, 16.2, 0);
    tower.add(head);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const bulb = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.62), bulbMat);
    bulb.position.set(0, 15.9, 0.25);
    bulb.rotation.x = 0.45;
    tower.add(bulb);
    trackAssets.floodlightBulbs.push(bulbMat);

    tower.position.set(p.x, p.y - 0.3, p.z);
    tower.lookAt(track.points[i].x, p.y, track.points[i].z);
    scene.add(tower);
  }

  // 12) Photorealistic Crossed-Canopy Alpha-Tested Instanced Forest (ZERO toy cones!)
  const treePositions = [];
  for (let i = 0; i < TRACK_SAMPLES; i += 3) {
    const p = track.points[i];
    const r = track.rights[i];
    [-1, 1].forEach(side => {
      if (i < 44 && Math.abs(side) === 1) return; // keep pit & main grandstand clear
      for (let row = 0; row < 2; row++) {
        const dist = TRACK_HALF_WIDTH + 15 + row * 15 + ((i * 19 + row * 7 + (side > 0 ? 5 : 0)) % 14) * 1.45;
        const pos = p.clone().addScaledVector(r, side * dist);
        let tooClose = false;
        for (let j = 0; j < TRACK_SAMPLES; j += 12) {
          if (pos.distanceToSquared(track.points[j]) < 240) {
            tooClose = true;
            break;
          }
        }
        if (!tooClose) {
          const scale = 0.85 + ((i * 13 + row * 5) % 10) * 0.08;
          treePositions.push({ pos, scale, rot: (i * 1.3 + row * 2.1) % (Math.PI * 2) });
        }
      }
    });
  }

  const foliageTex = createFoliageTexture();
  const foliageMat = new THREE.MeshStandardMaterial({
    map: foliageTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.9,
    metalness: 0.0
  });
  const cardGeo = new THREE.PlaneGeometry(10.5, 13.5);
  const treeCount = treePositions.length;
  const treeInstA = new THREE.InstancedMesh(cardGeo, foliageMat, treeCount);
  const treeInstB = new THREE.InstancedMesh(cardGeo, foliageMat, treeCount);

  treePositions.forEach((tp, idx) => {
    const yBase = tp.pos.y + 6.1 * tp.scale - 0.8;
    dummy.position.set(tp.pos.x, yBase, tp.pos.z);
    dummy.scale.setScalar(tp.scale);
    dummy.rotation.set(0, tp.rot, 0);
    dummy.updateMatrix();
    treeInstA.setMatrixAt(idx, dummy.matrix);

    dummy.rotation.set(0, tp.rot + Math.PI * 0.5, 0);
    dummy.updateMatrix();
    treeInstB.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(treeInstA, treeInstB);

  return trackAssets;
}
