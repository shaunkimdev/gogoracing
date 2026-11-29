import * as THREE from 'three';
import {
  createAsphaltTextures,
  createCurbTexture,
  createGravelTexture,
  createGrassTexture,
  createCheckeredLineTexture,
  createBannerTexture,
  createSponsorBoardTexture,
  createDistanceBoardTexture
} from './textures.js';

export const TRACK_HALF_WIDTH = 9.5;
export const TRACK_SAMPLES = 520;

export function createTrackData() {
  // Flowing 2.0km GP circuit with elevation changes, fast sweepers, technical hairpin, and chicane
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

function buildRibbonGeometry(track, innerOffset, outerOffset, yOffset) {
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
    uvs.push(0, vCoord);
    uvs.push(1, vCoord);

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
  const indices = [];
  const N = TRACK_SAMPLES;
  for (let i = 0; i <= N; i++) {
    const idx = i % N;
    const p = track.points[idx].clone().addScaledVector(track.rights[idx], offset);
    positions.push(p.x, p.y + yBottom, p.z);
    positions.push(p.x, p.y + yBottom + height, p.z);
    if (i < N) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildTrackScenery(scene, track) {
  const trackAssets = {
    gantryLights: [],
    floodlightBulbs: [],
    floodPointLights: [],
    neonStrips: []
  };

  // Terrain ground
  const grassTex = createGrassTexture();
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(2800, 2800),
    new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.96, metalness: 0.0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.5;
  ground.receiveShadow = true;
  scene.add(ground);

  // Road embankment / gravel run-off strips (keeps elevated track solid to ground)
  const gravelTex = createGravelTexture();
  const gravelMat = new THREE.MeshStandardMaterial({ map: gravelTex, roughness: 0.94 });
  const gravelL = new THREE.Mesh(
    buildRibbonGeometry(track, -TRACK_HALF_WIDTH - 5.2, -TRACK_HALF_WIDTH - 1.1, -0.02),
    gravelMat
  );
  const gravelR = new THREE.Mesh(
    buildRibbonGeometry(track, TRACK_HALF_WIDTH + 1.1, TRACK_HALF_WIDTH + 5.2, -0.02),
    gravelMat
  );
  gravelL.receiveShadow = true;
  gravelR.receiveShadow = true;
  scene.add(gravelL, gravelR);

  // Asphalt road surface with PBR bump & grain
  const { map: asphaltMap, bumpMap: asphaltBump } = createAsphaltTextures();
  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltMap,
    bumpMap: asphaltBump,
    bumpScale: 0.03,
    roughness: 0.74,
    metalness: 0.08
  });
  const roadMesh = new THREE.Mesh(
    buildRibbonGeometry(track, -TRACK_HALF_WIDTH, TRACK_HALF_WIDTH, 0.04),
    roadMat
  );
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  // FIA Red/White Curbs (slightly raised)
  const curbMat = new THREE.MeshStandardMaterial({
    map: createCurbTexture(),
    roughness: 0.65,
    metalness: 0.05
  });
  const curbL = new THREE.Mesh(
    buildRibbonGeometry(track, -TRACK_HALF_WIDTH - 1.4, -TRACK_HALF_WIDTH + 0.05, 0.08),
    curbMat
  );
  const curbR = new THREE.Mesh(
    buildRibbonGeometry(track, TRACK_HALF_WIDTH - 0.05, TRACK_HALF_WIDTH + 1.4, 0.08),
    curbMat
  );
  curbL.receiveShadow = true;
  curbR.receiveShadow = true;
  scene.add(curbL, curbR);

  // Armco metallic guardrails + glowing edge trim for night GP
  const railMat = new THREE.MeshStandardMaterial({
    color: 0xdbe4ef,
    metalness: 0.72,
    roughness: 0.3,
    side: THREE.DoubleSide
  });
  const wallL = new THREE.Mesh(buildWallGeometry(track, -TRACK_HALF_WIDTH - 4.8, 0.15, 0.95), railMat);
  const wallR = new THREE.Mesh(buildWallGeometry(track, TRACK_HALF_WIDTH + 4.8, 0.15, 0.95), railMat);
  wallL.castShadow = true;
  wallR.castShadow = true;
  scene.add(wallL, wallR);

  // Night GP subtle guide strip along guardrail top
  const neonMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.18, side: THREE.DoubleSide });
  const neonL = new THREE.Mesh(buildWallGeometry(track, -TRACK_HALF_WIDTH - 4.72, 1.08, 0.1), neonMat);
  const neonR = new THREE.Mesh(buildWallGeometry(track, TRACK_HALF_WIDTH + 4.72, 1.08, 0.1), neonMat);
  scene.add(neonL, neonR);
  trackAssets.neonStrips.push(neonMat);

  // Checkered Start / Finish Line on Asphalt
  const startP = track.points[0];
  const startT = track.tangents[0];
  const checkerMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 1.94, 4.2),
    new THREE.MeshStandardMaterial({ map: createCheckeredLineTexture(), roughness: 0.7 })
  );
  checkerMesh.rotation.x = -Math.PI / 2;
  checkerMesh.position.set(startP.x, startP.y + 0.06, startP.z);
  checkerMesh.receiveShadow = true;
  scene.add(checkerMesh);

  // Starting Grid Boxes
  const gridMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.75 });
  for (let i = 0; i < 4; i++) {
    const idx = (i * 2 + 2) % TRACK_SAMPLES;
    const side = i % 2 === 0 ? -3.4 : 3.4;
    const gp = track.points[idx].clone().addScaledVector(track.rights[idx], side);
    const box = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.3), gridMat);
    box.rotation.x = -Math.PI / 2;
    box.position.set(gp.x, gp.y + 0.06, gp.z);
    scene.add(box);
  }

  // F1-style Start / Finish Gantry with 5 Live Starting Lights!
  const gantry = new THREE.Group();
  gantry.position.copy(startP);
  gantry.lookAt(startP.clone().add(startT));

  const pillarMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.78, roughness: 0.28 });
  [-TRACK_HALF_WIDTH - 2.6, TRACK_HALF_WIDTH + 2.6].forEach(x => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.25, 9.2, 1.25), pillarMat);
    p.position.set(x, 4.6, 0);
    p.castShadow = true;
    gantry.add(p);
  });

  const mainBanner = new THREE.Mesh(
    new THREE.BoxGeometry((TRACK_HALF_WIDTH + 3.0) * 2, 2.5, 0.9),
    new THREE.MeshBasicMaterial({ map: createBannerTexture('GOGO RACING GP', '#38bdf8') })
  );
  mainBanner.position.set(0, 8.2, 0);
  gantry.add(mainBanner);

  // 5 F1 Start Light Pods hanging beneath gantry
  const podHousingMat = new THREE.MeshStandardMaterial({ color: 0x090d16, metalness: 0.5, roughness: 0.4 });
  for (let i = 0; i < 5; i++) {
    const x = -4.2 + i * 2.1;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.4, 0.5), podHousingMat);
    housing.position.set(x, 6.2, 0.25);
    gantry.add(housing);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0x1f2937 });
    const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.36, 16), bulbMat);
    bulb.position.set(x, 6.2, -0.02);
    bulb.rotation.y = Math.PI; // Face toward approaching / starting player (-Z forward -> facing +Z)
    gantry.add(bulb);

    const bulbBack = new THREE.Mesh(new THREE.CircleGeometry(0.36, 16), bulbMat);
    bulbBack.position.set(x, 6.2, 0.52);
    gantry.add(bulbBack);

    trackAssets.gantryLights.push(bulbMat);
  }
  scene.add(gantry);

  // Second Mid-Circuit Overhead Sponsor Bridge
  const midIdx = Math.floor(TRACK_SAMPLES * 0.48);
  const midP = track.points[midIdx];
  const midBridge = new THREE.Group();
  midBridge.position.copy(midP);
  midBridge.lookAt(midP.clone().add(track.tangents[midIdx]));
  [-TRACK_HALF_WIDTH - 2.6, TRACK_HALF_WIDTH + 2.6].forEach(x => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.0, 8.2, 1.0), pillarMat);
    p.position.set(x, 4.1, 0);
    p.castShadow = true;
    midBridge.add(p);
  });
  const midBanner = new THREE.Mesh(
    new THREE.BoxGeometry((TRACK_HALF_WIDTH + 2.9) * 2, 2.2, 0.85),
    new THREE.MeshBasicMaterial({ map: createBannerTexture('APEX GYRO TURBO', '#f59e0b') })
  );
  midBanner.position.set(0, 7.5, 0);
  midBridge.add(midBanner);
  scene.add(midBridge);

  // Pit Lane Building & Race Control Tower on Left of Main Straight
  const pitBuilding = new THREE.Group();
  const pitBase = new THREE.Mesh(
    new THREE.BoxGeometry(11, 5.5, 54),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.35 })
  );
  pitBase.position.set(0, 2.75, 0);
  pitBase.castShadow = true;
  pitBuilding.add(pitBase);

  const pitGlass = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 2.2, 48),
    new THREE.MeshPhysicalMaterial({ color: 0x0ea5e9, metalness: 0.85, roughness: 0.12, transparent: true, opacity: 0.8 })
  );
  pitGlass.position.set(5.55, 3.9, 0);
  pitBuilding.add(pitGlass);

  const controlTower = new THREE.Mesh(
    new THREE.BoxGeometry(8, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.5, roughness: 0.35 })
  );
  controlTower.position.set(-1, 6, -18);
  controlTower.castShadow = true;
  pitBuilding.add(controlTower);

  const pitIdx = 14;
  const pitPos = track.points[pitIdx].clone().addScaledVector(track.rights[pitIdx], -TRACK_HALF_WIDTH - 14);
  pitBuilding.position.copy(pitPos);
  pitBuilding.lookAt(pitPos.clone().add(track.tangents[pitIdx]));
  scene.add(pitBuilding);

  // Multi-Tier Grandstands along Main Straight & Final Sector
  const standMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.72 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.55, roughness: 0.35 });
  const seatColors = [0xef4444, 0x38bdf8, 0xfacc15, 0x22c55e, 0xf8fafc];
  const standIndices = [6, 20, 34, 492];

  standIndices.forEach(idx => {
    const stand = new THREE.Group();
    for (let tier = 0; tier < 4; tier++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.15, 24), standMat);
      step.position.set(tier * 2.0, 0.7 + tier * 1.15, 0);
      step.castShadow = true;
      stand.add(step);

      // Colorful spectator blocks
      for (let s = -10; s <= 10; s += 2.2) {
        const fan = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 0.7, 0.55),
          new THREE.MeshStandardMaterial({ color: seatColors[(Math.abs(Math.round(s * 3 + tier + idx))) % seatColors.length], roughness: 0.8 })
        );
        fan.position.set(tier * 2.0 - 0.3, 1.55 + tier * 1.15, s);
        stand.add(fan);
      }
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.4, 25), roofMat);
    roof.position.set(3.2, 6.8, 0);
    roof.rotation.z = 0.08;
    stand.add(roof);

    const pos = track.points[idx].clone().addScaledVector(track.rights[idx], TRACK_HALF_WIDTH + 13);
    stand.position.copy(pos);
    stand.lookAt(pos.clone().add(track.tangents[idx]));
    scene.add(stand);
  });

  // Trackside Sponsor Boards & Braking Distance Markers before corners
  const sponsors = [
    createSponsorBoardTexture('GOGO RACING', '#090f1d', '#38bdf8'),
    createSponsorBoardTexture('GYRO WHEEL', '#1e1b4b', '#facc15'),
    createSponsorBoardTexture('THREE.JS 3D', '#052e16', '#4ade80'),
    createSponsorBoardTexture('APEX TURBO', '#450a0a', '#f87171')
  ];
  const boardGeo = new THREE.BoxGeometry(0.35, 1.85, 8.5);
  for (let i = 10; i < TRACK_SAMPLES; i += 24) {
    const side = (i / 24) % 2 === 0 ? 1 : -1;
    const mat = new THREE.MeshStandardMaterial({ map: sponsors[(i / 24) % sponsors.length], roughness: 0.45 });
    const board = new THREE.Mesh(boardGeo, mat);
    const p = track.points[i].clone().addScaledVector(track.rights[i], side * (TRACK_HALF_WIDTH + 6.3));
    board.position.set(p.x, p.y + 1.15, p.z);
    board.lookAt(p.clone().add(track.tangents[i]));
    scene.add(board);
  }

  // Braking distance boards (150m, 100m, 50m) approaching Turn 1 and Hairpin
  const distMats = {
    150: new THREE.MeshBasicMaterial({ map: createDistanceBoardTexture('150') }),
    100: new THREE.MeshBasicMaterial({ map: createDistanceBoardTexture('100') }),
    50: new THREE.MeshBasicMaterial({ map: createDistanceBoardTexture('50') })
  };
  const distGeo = new THREE.BoxGeometry(1.7, 1.1, 0.14);
  const brakingZones = [
    { cornerIdx: 72, side: -1 },
    { cornerIdx: 220, side: 1 },
    { cornerIdx: 395, side: 1 }
  ];
  brakingZones.forEach(z => {
    [
      { meters: 150, offset: -22 },
      { meters: 100, offset: -14 },
      { meters: 50, offset: -7 }
    ].forEach(m => {
      const idx = (z.cornerIdx + m.offset + TRACK_SAMPLES) % TRACK_SAMPLES;
      const p = track.points[idx].clone().addScaledVector(track.rights[idx], z.side * (TRACK_HALF_WIDTH + 5.6));
      const sign = new THREE.Mesh(distGeo, distMats[m.meters]);
      sign.position.set(p.x, p.y + 1.35, p.z);
      sign.lookAt(p.clone().sub(track.tangents[idx]));
      scene.add(sign);
    });
  });

  // Stadium Floodlight Towers around the circuit
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.75, roughness: 0.3 });
  for (let i = 0; i < TRACK_SAMPLES; i += 32) {
    const side = (i / 32) % 2 === 0 ? 1 : -1;
    const p = track.points[i].clone().addScaledVector(track.rights[i], side * (TRACK_HALF_WIDTH + 10.5));
    const tower = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 15, 8), poleMat);
    pole.position.y = 7.5;
    tower.add(pole);

    const head = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.9, 0.5), poleMat);
    head.position.set(0, 15.2, 0);
    tower.add(head);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
    const bulb = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.65), bulbMat);
    bulb.position.set(0, 14.9, 0.28);
    bulb.rotation.x = 0.45;
    tower.add(bulb);
    trackAssets.floodlightBulbs.push(bulbMat);

    tower.position.set(p.x, p.y - 0.2, p.z);
    tower.lookAt(track.points[i].x, p.y, track.points[i].z);
    scene.add(tower);
  }

  // Instanced Forest (fast 60fps high-density pine trees!)
  const treePositions = [];
  for (let i = 0; i < TRACK_SAMPLES; i += 3) {
    const p = track.points[i];
    const r = track.rights[i];
    [-1, 1].forEach(side => {
      // Skip pit building & main grandstands area
      if (i < 42 && Math.abs(side) === 1) return;
      const dist = TRACK_HALF_WIDTH + 14 + ((i * 17 + (side > 0 ? 5 : 0)) % 18) * 1.4;
      const pos = p.clone().addScaledVector(r, side * dist);
      // Make sure tree doesn't accidentally land on another section of track
      let tooClose = false;
      for (let j = 0; j < TRACK_SAMPLES; j += 12) {
        if (pos.distanceToSquared(track.points[j]) < 196) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        const scale = 0.8 + ((i * 13) % 10) * 0.07;
        treePositions.push({ pos, scale });
      }
    });
  }

  const count = treePositions.length;
  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.52, 3.6, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.92 });
  const leafGeo1 = new THREE.ConeGeometry(2.8, 7.6, 7);
  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.85 });
  const leafGeo2 = new THREE.ConeGeometry(2.1, 5.8, 7);
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const leafInst1 = new THREE.InstancedMesh(leafGeo1, leafMat1, count);
  const leafInst2 = new THREE.InstancedMesh(leafGeo2, leafMat2, count);
  const dummy = new THREE.Object3D();

  treePositions.forEach((tp, idx) => {
    dummy.position.set(tp.pos.x, tp.pos.y + 1.4 * tp.scale - 0.4, tp.pos.z);
    dummy.scale.setScalar(tp.scale);
    dummy.rotation.y = (idx * 1.7) % (Math.PI * 2);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tp.pos.x, tp.pos.y + 5.6 * tp.scale - 0.4, tp.pos.z);
    dummy.updateMatrix();
    leafInst1.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tp.pos.x, tp.pos.y + 8.8 * tp.scale - 0.4, tp.pos.z);
    dummy.updateMatrix();
    leafInst2.setMatrixAt(idx, dummy.matrix);
  });
  scene.add(trunkInst, leafInst1, leafInst2);

  // Distant Mountain Ring (layered silhouettes)
  const mtMatFar = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.96 });
  const mtMatSnow = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.92 });
  for (let i = 0; i < 30; i++) {
    const ang = (i / 30) * Math.PI * 2;
    const radius = 660 + (i % 4) * 95;
    const h = 95 + (i % 5) * 38;
    const mt = new THREE.Mesh(
      new THREE.ConeGeometry(135 + (i % 4) * 34, h, 7),
      i % 3 === 0 ? mtMatSnow : mtMatFar
    );
    mt.position.set(150 + Math.cos(ang) * radius, h * 0.44 - 8, -70 + Math.sin(ang) * radius);
    mt.rotation.y = i * 0.7;
    scene.add(mt);
  }

  return trackAssets;
}
