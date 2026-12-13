import * as THREE from 'three';
import {
  createAsphaltTextures,
  createCurbTexture,
  createArmcoTexture,
  createSeawallTexture,
  createMarinaDeckTexture,
  createGravelTexture,
  createGroundDetailTexture,
  createPalmFrondTexture,
  createFoliageTexture,
  createCheckeredLineTexture,
  createBannerTexture,
  createSponsorBoardTexture,
  createDistanceBoardTexture
} from './textures.js?v=3.6';

export const TRACK_HALF_WIDTH = 10.2;
export const TRACK_SAMPLES = 560;

// Dedicated 3D Marina Showroom Pier Pose (overlooking moored superyachts & golden-hour ocean)
export const MARINA_SHOWROOM_POSE = {
  pos: new THREE.Vector3(-23.8, 0.50, 26.0),
  heading: 0.62
};

// Wet asphalt zones along track t [0..1] for hydro-sheen & water mist spray physics
export const WET_PATCH_ZONES = [
  { start: 0.03, end: 0.11 },
  { start: 0.24, end: 0.31 },
  { start: 0.54, end: 0.61 },
  { start: 0.82, end: 0.90 }
];

export function isTrackTWet(t) {
  const norm = ((t % 1) + 1) % 1;
  return WET_PATCH_ZONES.some(z => norm >= z.start && norm <= z.end);
}

export function createTrackData() {
  // 2.2km Waterfront Coastal Circuit:
  // Long Miami/Riviera Marina Seawall Boulevard (x=0, z=+140..-195) -> Cliffside Ascent -> Côte d'Azur Sweepers -> Resort Chicane
  const ctrlPts = [
    new THREE.Vector3(0, 0.45, 0),
    new THREE.Vector3(0, 0.45, -95),
    new THREE.Vector3(0, 0.45, -190),
    new THREE.Vector3(28, 2.2, -315),
    new THREE.Vector3(135, 7.4, -372),
    new THREE.Vector3(265, 5.8, -310),
    new THREE.Vector3(330, 1.9, -185),
    new THREE.Vector3(246, 0.65, -90),
    new THREE.Vector3(296, 3.6, 48),
    new THREE.Vector3(242, 2.1, 195),
    new THREE.Vector3(118, 0.8, 235),
    new THREE.Vector3(18, 0.45, 165),
    new THREE.Vector3(0, 0.45, 85)
  ];

  const trackCurve = new THREE.CatmullRomCurve3(ctrlPts, true, 'catmullrom', 0.42);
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

function buildWallGeometry(track, offset, yBottom, height, skipPredicate = null) {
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
    if (i < N && (!skipPredicate || !skipPredicate(idx, p))) {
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

// Sculpted Coastal Riviera Terrain: drops into ocean seabed on West (x < -15.8), rises into Mediterranean cliffs on East
function buildCoastalTerrain(track) {
  const size = 2500;
  const segs = 104;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const trackSub = [];
  for (let i = 0; i < TRACK_SAMPLES; i += 5) {
    trackSub.push(track.points[i]);
  }

  const colSand = new THREE.Color(0xc2b293);    // Coastal sandy seabed / beach edge
  const colLawn = new THREE.Color(0x3f5438);    // Lush palm boulevard turf
  const colSlope = new THREE.Color(0x5b6149);   // Mediterranean olive slope
  const colCliff = new THREE.Color(0x8c8478);   // Riviera warm limestone cliff
  const colPeak = new THREE.Color(0x707884);    // Distant coastal mountain ridge
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + 220;
    const z = pos.getZ(i) - 60;
    pos.setX(i, x);
    pos.setZ(i, z);

    // Western Bay / Ocean Basin: depress terrain cleanly below water level (-1.15m)
    if (x < -16.0) {
      const seaDepth = -2.2 - Math.min(9.0, (-16.0 - x) * 0.08);
      // Distant western island silhouette far on horizon (x < -820)
      let island = 0;
      if (x < -820) {
        const idist = Math.hypot(x + 1050, z + 260);
        island = Math.max(0, 58 - idist * 0.14);
      }
      const y = seaDepth + island;
      pos.setY(i, y);
      tmpCol.copy(y > 0 ? colCliff : colSand);
      colors[i * 3] = tmpCol.r;
      colors[i * 3 + 1] = tmpCol.g;
      colors[i * 3 + 2] = tmpCol.b;
      continue;
    }

    let minDistSq = Infinity;
    let nearestY = 0.45;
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
    const trackMask = Math.max(0, Math.min(1, (dist - 28) / 82));
    const smoothMask = trackMask * trackMask * (3 - 2 * trackMask);

    // Coastal hills & Riviera cliffs rising toward the East (+X) and North (-Z)
    const eastRise = Math.pow(Math.max(0, (x - 310) / 560), 1.55) * 145;
    const northCliff = z < -340 ? Math.pow((-340 - z) / 480, 1.5) * 115 : 0;
    const southRise = z > 250 ? Math.pow((z - 250) / 540, 1.5) * 95 : 0;
    const hills =
      Math.sin(x * 0.0058 + 0.3) * Math.cos(z * 0.0054) * 24 +
      Math.sin(x * 0.013 - z * 0.009) * 11 +
      Math.cos(x * 0.022 + z * 0.019) * 4.5;

    const rawY = Math.max(0.05, eastRise + northCliff + southRise + hills);
    // Keep shoreline strip near x = -16..0 level with promenade
    const shoreBlend = Math.max(0, Math.min(1, (x + 16) / 26));
    const blendedRaw = 0.25 * (1 - shoreBlend) + rawY * shoreBlend;
    const y = (nearestY - 0.48) * (1 - smoothMask) + blendedRaw * smoothMask;
    pos.setY(i, y);

    if (y < 2.0) {
      tmpCol.copy(colLawn);
    } else if (y < 18) {
      tmpCol.copy(colLawn).lerp(colSlope, (y - 2) / 16);
    } else if (y < 54) {
      tmpCol.copy(colSlope).lerp(colCliff, (y - 18) / 36);
    } else {
      tmpCol.copy(colCliff).lerp(colPeak, Math.min(1, (y - 54) / 65));
    }
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: createGroundDetailTexture(),
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

// Custom GLSL Ocean Water Simulation with Golden-Hour Sun Glint & Seawall Breaking Foam
function buildOceanWater() {
  const width = 1850;
  const length = 2600;
  const geo = new THREE.PlaneGeometry(width, length, 136, 156);
  geo.rotateX(-Math.PI / 2);
  // Position so right edge aligns right under the coastal seawall at x = -15.4
  geo.translate(-15.4 - width * 0.5, -1.12, -40);

  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.84, 0.16, -0.32).normalize() },
    uSunColor: { value: new THREE.Color(0xffcfa0) },
    uDeepColor: { value: new THREE.Color(0x08253e) },
    uShallowColor: { value: new THREE.Color(0x0d7a8c) },
    uSkyHorizon: { value: new THREE.Color(0xf2a668) },
    uSeawallX: { value: -15.6 },
    uNightFactor: { value: 0.0 }
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uSeawallX;
      varying vec3 vWorldPos;
      varying float vWaveHeight;

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float shoreDist = max(0.0, uSeawallX - wp.x);
        float shoreDamp = smoothstep(0.0, 14.0, shoreDist);

        float w1 = sin(wp.x * 0.09 + uTime * 1.65 + wp.z * 0.03) * 0.22;
        float w2 = cos(wp.z * 0.075 - uTime * 1.25 + wp.x * 0.04) * 0.16;
        float w3 = sin((wp.x + wp.z) * 0.19 + uTime * 2.4) * 0.07;
        float h = (w1 + w2 + w3) * (0.28 + 0.72 * shoreDamp);

        wp.y += h;
        vWorldPos = wp.xyz;
        vWaveHeight = h;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyHorizon;
      uniform float uSeawallX;
      uniform float uNightFactor;

      varying vec3 vWorldPos;
      varying float vWaveHeight;

      // Multi-octave procedural wave normal for crisp sun sparkles
      vec3 getWaveNormal(vec2 p, float t) {
        float dx =
          cos(p.x * 0.18 + t * 1.9 + p.y * 0.06) * 0.055 +
          cos(p.x * 0.52 - t * 2.6 + p.y * 0.31) * 0.035 +
          sin(p.x * 1.25 + p.y * 0.95 + t * 3.4) * 0.018;
        float dz =
          sin(p.y * 0.16 - t * 1.5 + p.x * 0.05) * 0.055 +
          sin(p.y * 0.48 + t * 2.3 - p.x * 0.27) * 0.035 +
          cos(p.y * 1.18 - p.x * 0.88 + t * 3.1) * 0.018;
        return normalize(vec3(-dx, 1.0, -dz));
      }

      void main() {
        vec3 N = getWaveNormal(vWorldPos.xz, uTime);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float NoV = max(dot(N, V), 0.02);

        // Distance from coastal seawall
        float shoreDist = max(0.0, uSeawallX - vWorldPos.x);

        // Turquoise Riviera shallows blending into deep cobalt Mediterranean sea
        float shallowMask = exp(-shoreDist * 0.028);
        vec3 baseWater = mix(uDeepColor, uShallowColor, shallowMask);

        // Schlick Fresnel reflection of sunset horizon
        float fresnel = pow(1.0 - NoV, 4.2);
        vec3 col = mix(baseWater, uSkyHorizon, clamp(fresnel * 0.78, 0.0, 0.82));

        // Golden-hour sun path reflection & crisp wave-crest specular sparkles
        vec3 R = reflect(-V, N);
        float sunSpecBroad = pow(max(dot(R, uSunDir), 0.0), 22.0);
        float sunSpecSparkle = pow(max(dot(R, uSunDir), 0.0), 240.0);
        col += uSunColor * (sunSpecBroad * 0.48 + sunSpecSparkle * 2.35) * (1.0 - uNightFactor * 0.65);

        // Animated Seawall Breaking Foam & Lace along the waterfront promenade!
        float surfWave = sin(shoreDist * 1.15 - uTime * 2.7 + sin(vWorldPos.z * 0.09 + uTime * 0.7) * 2.2);
        float laceNoise =
          sin(vWorldPos.z * 0.65 + uTime * 1.4) *
          cos(vWorldPos.x * 0.85 - uTime * 1.9) * 0.5 + 0.5;

        float wallFoamBand = smoothstep(7.5, 0.35, shoreDist) * smoothstep(0.05, 0.75, surfWave * 0.5 + 0.5 + laceNoise * 0.38);
        float edgeContactFoam = smoothstep(1.45, 0.0, shoreDist) * (0.68 + 0.32 * laceNoise);

        // Foam ring around Marina Showroom Pier (x: -33.5..-15.6, z: 10..42)
        vec2 pierDelta = max(abs(vWorldPos.xz - vec2(-24.5, 26.0)) - vec2(9.2, 16.2), 0.0);
        float pierDist = length(pierDelta);
        float pierFoam = smoothstep(2.4, 0.1, pierDist) * step(0.02, pierDist) * (0.55 + 0.45 * laceNoise);

        // Subtle open-water whitecaps on high wave crests
        float crestFoam = smoothstep(0.28, 0.42, vWaveHeight + laceNoise * 0.12) * 0.28;

        float totalFoam = clamp(wallFoamBand * 0.82 + edgeContactFoam + pierFoam * 0.75 + crestFoam, 0.0, 1.0);
        vec3 foamColor = mix(vec3(0.95, 0.98, 1.0), uSunColor * 0.35 + vec3(0.72), 0.28);
        col = mix(col, foamColor, totalFoam);

        // Distance atmospheric horizon fade
        float camDist = length(cameraPosition.xz - vWorldPos.xz);
        float fogMix = smoothstep(550.0, 1650.0, camDist);
        col = mix(col, uSkyHorizon * (1.0 - uNightFactor * 0.78), fogMix * 0.65);

        gl_FragColor = vec4(col, 0.96);
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  return { mesh, uniforms };
}

// Sculpted 3D Luxury Superyacht for the Waterfront Marina
function createSuperyachtMesh(lengthScale = 1.0, accentHex = 0x0ea5e9) {
  const yacht = new THREE.Group();

  const hullWhite = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.16,
    metalness: 0.1,
    clearcoat: 1.0
  });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.4 });
  const teakMat = new THREE.MeshStandardMaterial({ color: 0x8c6239, roughness: 0.75 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x091322,
    metalness: 0.9,
    roughness: 0.05,
    clearcoat: 1.0
  });
  const glowMat = new THREE.MeshBasicMaterial({ color: accentHex });

  // Sculpted bow-to-stern hull profile
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-12.5, 0.0);
  hullShape.lineTo(-15.5, 2.45); // Sleek raked yacht bow
  hullShape.lineTo(12.2, 2.35);
  hullShape.lineTo(13.8, 0.45);  // Transom swim platform
  hullShape.lineTo(12.6, 0.0);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 5.4,
    bevelEnabled: true,
    bevelThickness: 0.35,
    bevelSize: 0.28,
    bevelSegments: 3
  });
  hullGeo.translate(0, 0, -2.7);
  hullGeo.rotateY(-Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, hullWhite);
  hull.castShadow = true;
  yacht.add(hull);

  // Waterline dark navy boot stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.95, 0.42, 26.2), navyMat);
  stripe.position.set(0, 0.55, -0.4);
  yacht.add(stripe);

  // Teak aft deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.15, 25.5), teakMat);
  deck.position.set(0, 2.48, -0.5);
  yacht.add(deck);

  // Main saloon panoramic glass cabin
  const cabin1 = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.55, 14.5), hullWhite);
  cabin1.position.set(0, 3.25, 0.6);
  yacht.add(cabin1);
  const win1 = new THREE.Mesh(new THREE.BoxGeometry(4.42, 0.92, 13.2), glassMat);
  win1.position.set(0, 3.35, 0.5);
  yacht.add(win1);

  // Upper flybridge sundeck & radar arch
  const cabin2 = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.25, 8.8), hullWhite);
  cabin2.position.set(0, 4.55, 1.6);
  yacht.add(cabin2);
  const win2 = new THREE.Mesh(new THREE.BoxGeometry(3.62, 0.72, 7.6), glassMat);
  win2.position.set(0, 4.62, 1.4);
  yacht.add(win2);

  const radarArch = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.35, 1.4), hullWhite);
  radarArch.position.set(0, 5.65, 3.4);
  radarArch.rotation.x = -0.25;
  yacht.add(radarArch);

  // Underwater / cove warm luxury LED accent strip
  const ledStrip = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 12.0), glowMat);
  ledStrip.position.set(0, 2.42, 1.0);
  yacht.add(ledStrip);

  yacht.scale.setScalar(lengthScale);
  return yacht;
}

// Build Marina Showroom Pier & Moored Superyachts overlooking the Waterfront
function buildMarinaAndShowroomPier(scene) {
  const group = new THREE.Group();

  const deckMat = new THREE.MeshPhysicalMaterial({
    map: createMarinaDeckTexture(),
    roughness: 0.36,
    metalness: 0.12,
    clearcoat: 0.55,
    clearcoatRoughness: 0.22
  });
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc2, roughness: 0.65 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x161b24, metalness: 0.85, roughness: 0.22 });
  const goldGlowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
  const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

  // Main Marina Pier Platform jutting over the water (connects to seawall at x = -15.6)
  const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.95, 34.0), deckMat);
  pierDeck.position.set(-24.2, -0.02, 26.0);
  pierDeck.receiveShadow = true;
  group.add(pierDeck);

  // Concrete pier pilings dipping into the ocean
  [
    [-32.5, 11],
    [-32.5, 26],
    [-32.5, 41],
    [-18.5, 11],
    [-18.5, 41]
  ].forEach(([px, pz]) => {
    const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.52, 4.2, 12), concreteMat);
    piling.position.set(px, -1.8, pz);
    group.add(piling);
  });

  // Circular Polished Obsidian/Carbon Showroom Turntable Pad right at MARINA_SHOWROOM_POSE
  const padPos = MARINA_SHOWROOM_POSE.pos;
  const turntable = new THREE.Mesh(
    new THREE.CylinderGeometry(4.4, 4.65, 0.09, 48),
    new THREE.MeshPhysicalMaterial({
      color: 0x10141d,
      metalness: 0.72,
      roughness: 0.14,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06
    })
  );
  turntable.position.set(padPos.x, 0.46, padPos.z);
  turntable.receiveShadow = true;
  group.add(turntable);

  // Glowing Golden-Hour Halo Ring around Turntable
  const haloRing = new THREE.Mesh(new THREE.TorusGeometry(4.52, 0.045, 10, 64), goldGlowMat);
  haloRing.rotation.x = Math.PI / 2;
  haloRing.position.set(padPos.x, 0.50, padPos.z);
  group.add(haloRing);

  // Tempered Glass & Brushed Chrome Marina Safety Railing along pier edges
  const glassRailMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbd5e1,
    transparent: true,
    opacity: 0.24,
    roughness: 0.05,
    metalness: 0.2
  });
  const westRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 33.4), glassRailMat);
  westRail.position.set(-33.6, 0.92, 26.0);
  group.add(westRail);

  const topBar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 33.6), darkMetalMat);
  topBar.position.set(-33.6, 1.40, 26.0);
  group.add(topBar);

  // Warm Marina Light Bollards around the showroom pier
  for (let z = 12; z <= 40; z += 7) {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.85, 10), darkMetalMat);
    bollard.position.set(-33.1, 0.88, z);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.14, 10), z % 14 === 0 ? cyanGlowMat : goldGlowMat);
    cap.position.set(-33.1, 1.24, z);
    group.add(bollard, cap);
  }

  // Secondary Wooden Yacht Jetty Fingers extending west into the marina
  [-22, 62, -78].forEach(jz => {
    const finger = new THREE.Mesh(new THREE.BoxGeometry(22, 0.55, 3.2), deckMat);
    finger.position.set(-26.0, -0.35, jz);
    group.add(finger);
  });

  // 3 Moored Luxury Superyachts gently floating in the marina bay
  const yachts = [];
  const yachtConfigs = [
    { x: -46.0, z: 22.0, rot: 0.12, scale: 1.05, accent: 0x38bdf8, phase: 0.0 },
    { x: -52.0, z: -42.0, rot: -0.06, scale: 1.22, accent: 0xf59e0b, phase: 1.7 },
    { x: -44.0, z: 86.0, rot: 0.04, scale: 0.92, accent: 0x2dd4bf, phase: 3.3 }
  ];
  yachtConfigs.forEach(cfg => {
    const ym = createSuperyachtMesh(cfg.scale, cfg.accent);
    ym.position.set(cfg.x, -1.05, cfg.z);
    ym.rotation.y = cfg.rot;
    scene.add(ym);
    yachts.push({ mesh: ym, baseY: -1.05, baseRotY: cfg.rot, phase: cfg.phase });
  });

  scene.add(group);
  return yachts;
}

// Instanced 3D Tropical Miami / Riviera Palm Trees (curved trunks + multi-frond crowns!)
function buildCoastalPalmTrees(scene, track) {
  const palmLocations = [];

  // 1) Line the Waterfront Marina Promenade (both seawall side & resort boulevard side!)
  for (let z = -195; z <= 145; z += 18) {
    // Keep Marina Showroom pier entrance clear around z = 14..38 on seawall side
    if (z < 8 || z > 44) {
      palmLocations.push({ x: -14.2, y: 0.42, z, scale: 0.95 + ((Math.abs(z) * 7) % 10) * 0.03, lean: -0.08 });
    }
    palmLocations.push({ x: 15.2, y: 0.42, z: z + 8, scale: 1.0 + ((Math.abs(z) * 11) % 10) * 0.03, lean: 0.07 });
  }

  // 2) Additional palms along coastal sweeping corners
  for (let i = 60; i < TRACK_SAMPLES; i += 14) {
    const p = track.points[i];
    if (p.y > 5.2) continue; // Keep high cliff section mostly Mediterranean pines
    const r = track.rights[i];
    [-1, 1].forEach(side => {
      const pos = p.clone().addScaledVector(r, side * (TRACK_HALF_WIDTH + 9.5));
      if (pos.x < -15.2) return;
      let tooClose = false;
      for (let j = 0; j < TRACK_SAMPLES; j += 12) {
        if (pos.distanceToSquared(track.points[j]) < 210) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        palmLocations.push({
          x: pos.x,
          y: pos.y - 0.1,
          z: pos.z,
          scale: 0.9 + ((i * 5) % 9) * 0.04,
          lean: side * 0.06
        });
      }
    });
  }

  const count = palmLocations.length;
  if (count === 0) return;

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6e5846, roughness: 0.92 });
  const trunkGeo = new THREE.CylinderGeometry(0.17, 0.31, 8.6, 8);
  trunkGeo.translate(0, 4.3, 0);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  trunkInst.castShadow = true;

  const frondMat = new THREE.MeshStandardMaterial({
    map: createPalmFrondTexture(),
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.72
  });
  const frondsPerTree = 7;
  const frondGeo = new THREE.PlaneGeometry(4.8, 2.2, 4, 1);
  // Arch the palm frond geometry downward organically
  const fPos = frondGeo.attributes.position;
  for (let k = 0; k < fPos.count; k++) {
    const fx = fPos.getX(k) + 2.4; // 0 .. 4.8 from crown center
    fPos.setX(k, fx);
    const t = fx / 4.8;
    fPos.setY(k, fPos.getY(k) * 0.15 + Math.sin(t * Math.PI * 0.75) * 0.65 - t * t * 1.15);
  }
  frondGeo.computeVertexNormals();

  const frondInst = new THREE.InstancedMesh(frondGeo, frondMat, count * frondsPerTree);
  frondInst.castShadow = true;

  const dummy = new THREE.Object3D();
  let fIdx = 0;

  palmLocations.forEach((pl, idx) => {
    dummy.position.set(pl.x, pl.y, pl.z);
    dummy.rotation.set(0, (idx * 1.7) % (Math.PI * 2), pl.lean);
    dummy.scale.setScalar(pl.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    const topX = pl.x - Math.sin(pl.lean) * 8.4 * pl.scale;
    const topY = pl.y + Math.cos(pl.lean) * 8.4 * pl.scale;

    for (let f = 0; f < frondsPerTree; f++) {
      const az = (f / frondsPerTree) * Math.PI * 2 + (idx * 0.6);
      dummy.position.set(topX, topY, pl.z);
      dummy.rotation.set(0, az, 0.18 + (f % 2) * 0.14);
      dummy.scale.setScalar(pl.scale);
      dummy.updateMatrix();
      frondInst.setMatrixAt(fIdx++, dummy.matrix);
    }
  });

  scene.add(trunkInst, frondInst);
}

// Miami / French Riviera Waterfront Resort Hotels & Cliffside Mediterranean Villas
function buildRivieraArchitecture(scene) {
  const archGroup = new THREE.Group();

  const whiteStucco = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.55 });
  const warmTerracotta = new THREE.MeshStandardMaterial({ color: 0xc26d4a, roughness: 0.72 });
  const glassFacade = new THREE.MeshPhysicalMaterial({
    color: 0x0f2438,
    metalness: 0.88,
    roughness: 0.08,
    clearcoat: 1.0
  });
  const balconyTrim = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35, metalness: 0.3 });
  const warmWindowGlow = new THREE.MeshBasicMaterial({ color: 0xffcf87 });
  const cyanNeonTrim = new THREE.MeshBasicMaterial({ color: 0x22d3ee });

  // Luxury Miami / Monte-Carlo Waterfront Resort Towers along East side of Boulevard (x = 30..45)
  const resortConfigs = [
    { x: 34, z: -135, w: 18, h: 36, d: 26, accent: cyanNeonTrim },
    { x: 36, z: -72, w: 20, h: 46, d: 28, accent: warmWindowGlow },
    { x: 33, z: 58, w: 18, h: 32, d: 24, accent: cyanNeonTrim },
    { x: 38, z: 112, w: 22, h: 26, d: 24, accent: warmWindowGlow }
  ];

  resortConfigs.forEach(rc => {
    const bld = new THREE.Group();
    const core = new THREE.Mesh(new THREE.BoxGeometry(rc.w, rc.h, rc.d), glassFacade);
    core.position.y = rc.h * 0.5;
    core.castShadow = true;
    bld.add(core);

    // Sweeping horizontal Riviera wrap-around white balconies every 3.6m
    for (let y = 3.6; y < rc.h - 1; y += 3.6) {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(rc.w + 1.4, 0.42, rc.d + 1.4), balconyTrim);
      slab.position.y = y;
      bld.add(slab);
    }

    // Rooftop penthouse crown & sunset neon line
    const crown = new THREE.Mesh(new THREE.BoxGeometry(rc.w * 0.72, 2.8, rc.d * 0.72), whiteStucco);
    crown.position.y = rc.h + 1.4;
    bld.add(crown);

    const roofNeon = new THREE.Mesh(new THREE.BoxGeometry(rc.w + 1.5, 0.22, rc.d + 1.5), rc.accent);
    roofNeon.position.y = rc.h + 0.1;
    bld.add(roofNeon);

    bld.position.set(rc.x, 0.2, rc.z);
    archGroup.add(bld);
  });

  // Hillside French Riviera Mediterranean Villas overlooking the upper cliff corners
  [
    { x: 165, y: 7.2, z: -405 },
    { x: 295, y: 6.0, z: -338 },
    { x: 362, y: 2.2, z: -185 },
    { x: 332, y: 3.8, z: 52 }
  ].forEach(v => {
    const villa = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(14, 7.5, 11), whiteStucco);
    body.position.y = 3.75;
    body.castShadow = true;
    villa.add(body);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(10.2, 3.2, 4), warmTerracotta);
    roof.rotation.y = Math.PI * 0.25;
    roof.position.y = 9.1;
    villa.add(roof);

    const win = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.4, 11.3), warmWindowGlow);
    win.position.y = 4.6;
    villa.add(win);

    villa.position.set(v.x, v.y, v.z);
    archGroup.add(villa);
  });

  scene.add(archGroup);
}

export function buildTrackScenery(scene, track) {
  const trackAssets = {
    gantryLights: [],
    floodlightBulbs: [],
    neonStrips: [],
    oceanUniforms: null,
    yachts: [],
    updateWaterfront(timeSec) {
      if (this.oceanUniforms) {
        this.oceanUniforms.uTime.value = timeSec;
      }
      for (let i = 0; i < this.yachts.length; i++) {
        const y = this.yachts[i];
        y.mesh.position.y = y.baseY + Math.sin(timeSec * 1.35 + y.phase) * 0.11;
        y.mesh.rotation.z = Math.sin(timeSec * 0.95 + y.phase) * 0.018;
        y.mesh.rotation.x = Math.cos(timeSec * 1.1 + y.phase) * 0.012;
      }
    }
  };

  // 1) Coastal Terrain + Animated GLSL Ocean Water with Seawall Foam
  const terrain = buildCoastalTerrain(track);
  scene.add(terrain);

  const ocean = buildOceanWater();
  scene.add(ocean.mesh);
  trackAssets.oceanUniforms = ocean.uniforms;

  // 2) Coastal Travertine Seawall & Waterfront Promenade along x = -15.6 (z = -245 .. +195)
  const seawallMat = new THREE.MeshStandardMaterial({
    map: createSeawallTexture(),
    roughness: 0.72
  });
  const seawallWall = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.6, 440), seawallMat);
  seawallWall.position.set(-15.5, -1.1, -25);
  scene.add(seawallWall);

  // Promenade walkway between left track curb (-10.2) and seawall (-15.6)
  const promMat = new THREE.MeshStandardMaterial({ map: createGravelTexture(), roughness: 0.85 });
  const promWalk = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.25, 420), promMat);
  promWalk.position.set(-13.0, 0.34, -25);
  promWalk.receiveShadow = true;
  scene.add(promWalk);

  // Low Riviera White Stone Balustrade Cap along seawall (leaves ocean & yachts 100% visible!)
  const capMat = new THREE.MeshStandardMaterial({ color: 0xf1ede4, roughness: 0.5 });
  for (let z = -225; z <= 175; z += 4.5) {
    if (z >= 9 && z <= 43) continue; // Open entrance onto Marina Showroom Pier!
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.68, 0.42), capMat);
    post.position.set(-15.1, 0.80, z);
    scene.add(post);
  }
  const railNorth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 234), capMat);
  railNorth.position.set(-15.1, 1.12, -108);
  const railSouth = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 132), capMat);
  railSouth.position.set(-15.1, 1.12, 109);
  scene.add(railNorth, railSouth);

  // 3) Luxury Yacht Marina & Interactive 3D Marina Showroom Pier
  trackAssets.yachts = buildMarinaAndShowroomPier(scene);

  // 4) Promenade / Run-off Shoulders along entire circuit
  const gravelMat = new THREE.MeshStandardMaterial({ map: createGravelTexture(), roughness: 0.9 });
  const gravelL = new THREE.Mesh(
    buildRibbonGeometry(track, -TRACK_HALF_WIDTH - 5.2, -TRACK_HALF_WIDTH - 1.15, -0.02),
    gravelMat
  );
  const gravelR = new THREE.Mesh(
    buildRibbonGeometry(track, TRACK_HALF_WIDTH + 1.15, TRACK_HALF_WIDTH + 5.2, -0.02),
    gravelMat
  );
  gravelL.receiveShadow = true;
  gravelR.receiveShadow = true;
  scene.add(gravelL, gravelR);

  const bankMat = new THREE.MeshStandardMaterial({ color: 0x5c584f, roughness: 0.95, side: THREE.DoubleSide });
  scene.add(new THREE.Mesh(buildWallGeometry(track, -TRACK_HALF_WIDTH - 5.2, -5.5, 5.52), bankMat));
  scene.add(new THREE.Mesh(buildWallGeometry(track, TRACK_HALF_WIDTH + 5.2, -5.5, 5.52), bankMat));

  // 5) High-Reflection Wet-Patch PBR Coastal Asphalt!
  const { map: asphaltMap, bumpMap: asphaltBump, roughnessMap: asphaltRough } = createAsphaltTextures();
  const roadMat = new THREE.MeshPhysicalMaterial({
    map: asphaltMap,
    bumpMap: asphaltBump,
    bumpScale: 0.02,
    roughnessMap: asphaltRough,
    roughness: 1.0,
    metalness: 0.08,
    clearcoat: 0.72,
    clearcoatRoughnessMap: asphaltRough,
    clearcoatRoughness: 0.9,
    envMapIntensity: 1.75
  });
  const roadMesh = new THREE.Mesh(
    buildRibbonGeometry(track, -TRACK_HALF_WIDTH, TRACK_HALF_WIDTH, 0.04),
    roadMat
  );
  roadMesh.receiveShadow = true;
  scene.add(roadMesh);

  // 6) Riviera Turquoise/White/Coral Curbs
  const curbMat = new THREE.MeshStandardMaterial({
    map: createCurbTexture(),
    roughness: 0.65,
    metalness: 0.05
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

  // 7) Coastal Guardrails — skip solid left wall along Marina Waterfront Straight so ocean view is panoramic!
  const isWaterfrontOpen = (_idx, p) => p.x < -4.0 && p.z > -198 && p.z < 142;
  const armcoMat = new THREE.MeshStandardMaterial({
    map: createArmcoTexture(),
    metalness: 0.72,
    roughness: 0.30,
    side: THREE.DoubleSide
  });
  const wallL = new THREE.Mesh(buildWallGeometry(track, -TRACK_HALF_WIDTH - 4.8, 0.18, 0.86, isWaterfrontOpen), armcoMat);
  const wallR = new THREE.Mesh(buildWallGeometry(track, TRACK_HALF_WIDTH + 4.8, 0.18, 0.86), armcoMat);
  wallL.castShadow = true;
  wallR.castShadow = true;
  scene.add(wallL, wallR);

  const neonMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.16, side: THREE.DoubleSide });
  scene.add(new THREE.Mesh(buildWallGeometry(track, -TRACK_HALF_WIDTH - 4.74, 1.04, 0.07, isWaterfrontOpen), neonMat));
  scene.add(new THREE.Mesh(buildWallGeometry(track, TRACK_HALF_WIDTH + 4.74, 1.04, 0.07), neonMat));
  trackAssets.neonStrips.push(neonMat);

  // 8) Checkered Start/Finish Line & Grid
  const startP = track.points[0];
  const startT = track.tangents[0];
  const checkerMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(TRACK_HALF_WIDTH * 1.94, 4.0),
    new THREE.MeshStandardMaterial({ map: createCheckeredLineTexture(), roughness: 0.72 })
  );
  checkerMesh.rotation.x = -Math.PI / 2;
  checkerMesh.position.set(startP.x, startP.y + 0.06, startP.z);
  checkerMesh.receiveShadow = true;
  scene.add(checkerMesh);

  // 9) Start/Finish Riviera Gantry with 5 F1 Starting Lights
  const gantry = new THREE.Group();
  gantry.position.copy(startP);
  gantry.lookAt(startP.clone().add(startT));

  const trussMat = new THREE.MeshStandardMaterial({ color: 0x151a24, metalness: 0.85, roughness: 0.24 });
  [-TRACK_HALF_WIDTH - 2.6, TRACK_HALF_WIDTH + 2.6].forEach(x => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.1, 9.6, 1.1), trussMat);
    col.position.set(x, 4.8, 0);
    col.castShadow = true;
    gantry.add(col);
  });

  const mainBanner = new THREE.Mesh(
    new THREE.BoxGeometry((TRACK_HALF_WIDTH + 3.0) * 2, 2.4, 0.85),
    new THREE.MeshStandardMaterial({
      map: createBannerTexture('RIVIERA WATERFRONT', '#f59e0b', 'MIAMI · CÔTE D’AZUR TIME ATTACK'),
      roughness: 0.35,
      metalness: 0.25
    })
  );
  mainBanner.position.set(0, 8.4, 0);
  gantry.add(mainBanner);

  const podMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, metalness: 0.6, roughness: 0.35 });
  for (let i = 0; i < 5; i++) {
    const x = -4.2 + i * 2.1;
    const housing = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.45, 0.45), podMat);
    housing.position.set(x, 6.3, 0.22);
    gantry.add(housing);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0x1f2430 });
    const bFront = new THREE.Mesh(new THREE.CircleGeometry(0.34, 16), bulbMat);
    bFront.position.set(x, 6.3, -0.02);
    bFront.rotation.y = Math.PI;
    const bBack = new THREE.Mesh(new THREE.CircleGeometry(0.34, 16), bulbMat);
    bBack.position.set(x, 6.3, 0.46);
    gantry.add(bFront, bBack);
    trackAssets.gantryLights.push(bulbMat);
  }
  scene.add(gantry);

  // 10) Miami & French Riviera Palm Trees, Resort Hotels, Cliffside Villas & Hillside Pines
  buildCoastalPalmTrees(scene, track);
  buildRivieraArchitecture(scene);

  // Sponsor Boards & Braking Markers
  const sponsors = [
    createSponsorBoardTexture('RIVIERA MARINA CLUB', '#0a101d', '#f8fafc', '#f59e0b'),
    createSponsorBoardTexture('SOLARIS CARBON AERO', '#111827', '#fde68a', '#f97316'),
    createSponsorBoardTexture('STUTTGART WIDEBODY', '#0f172a', '#e2e8f0', '#06b6d4'),
    createSponsorBoardTexture('COASTAL TIME ATTACK', '#09131f', '#a5f3fc', '#14b8a6')
  ];
  const boardGeo = new THREE.BoxGeometry(0.28, 1.5, 8.0);
  for (let i = 20; i < TRACK_SAMPLES; i += 32) {
    const side = 1; // Place sponsor boards on landward right side so waterfront ocean stays open!
    const mat = new THREE.MeshStandardMaterial({ map: sponsors[Math.floor(i / 32) % sponsors.length], roughness: 0.45 });
    const board = new THREE.Mesh(boardGeo, mat);
    const p = track.points[i].clone().addScaledVector(track.rights[i], side * (TRACK_HALF_WIDTH + 5.8));
    board.position.set(p.x, p.y + 0.95, p.z);
    board.lookAt(p.clone().add(track.tangents[i]));
    scene.add(board);
  }

  const distMats = {
    150: new THREE.MeshStandardMaterial({ map: createDistanceBoardTexture('150'), roughness: 0.5 }),
    100: new THREE.MeshStandardMaterial({ map: createDistanceBoardTexture('100'), roughness: 0.5 }),
    50: new THREE.MeshStandardMaterial({ map: createDistanceBoardTexture('50'), roughness: 0.5 })
  };
  const distGeo = new THREE.BoxGeometry(1.6, 1.0, 0.12);
  [
    { cornerIdx: 98, side: 1 },
    { cornerIdx: 245, side: 1 },
    { cornerIdx: 425, side: 1 }
  ].forEach(z => {
    [
      { meters: 150, offset: -24 },
      { meters: 100, offset: -16 },
      { meters: 50, offset: -8 }
    ].forEach(m => {
      const idx = (z.cornerIdx + m.offset + TRACK_SAMPLES) % TRACK_SAMPLES;
      const p = track.points[idx].clone().addScaledVector(track.rights[idx], z.side * (TRACK_HALF_WIDTH + 5.5));
      const sign = new THREE.Mesh(distGeo, distMats[m.meters]);
      sign.position.set(p.x, p.y + 1.25, p.z);
      sign.lookAt(p.clone().sub(track.tangents[idx]));
      scene.add(sign);
    });
  });

  // Warm Coastal Boulevard Streetlights
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x262f3d, metalness: 0.78, roughness: 0.28 });
  for (let i = 0; i < TRACK_SAMPLES; i += 28) {
    const p = track.points[i].clone().addScaledVector(track.rights[i], TRACK_HALF_WIDTH + 9.2);
    const tower = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 13.5, 8), poleMat);
    pole.position.y = 6.75;
    tower.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.22, 0.28), poleMat);
    arm.position.set(-1.1, 13.5, 0);
    tower.add(arm);

    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe4b5 });
    const bulb = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.45), bulbMat);
    bulb.position.set(-1.3, 13.36, 0);
    bulb.rotation.x = Math.PI / 2;
    tower.add(bulb);
    trackAssets.floodlightBulbs.push(bulbMat);

    tower.position.set(p.x, p.y - 0.2, p.z);
    tower.lookAt(track.points[i].x, p.y, track.points[i].z);
    scene.add(tower);
  }

  // Mediterranean Cliffside Cypress/Pine Trees on inland hills
  const treePositions = [];
  for (let i = 75; i < TRACK_SAMPLES - 35; i += 4) {
    const p = track.points[i];
    const r = track.rights[i];
    for (let row = 0; row < 2; row++) {
      const dist = TRACK_HALF_WIDTH + 18 + row * 16 + ((i * 17 + row * 7) % 12) * 1.4;
      const pos = p.clone().addScaledVector(r, dist);
      if (pos.x < 10) continue;
      let tooClose = false;
      for (let j = 0; j < TRACK_SAMPLES; j += 12) {
        if (pos.distanceToSquared(track.points[j]) < 250) {
          tooClose = true;
          break;
        }
      }
      if (!tooClose) {
        const scale = 0.85 + ((i * 13 + row * 5) % 10) * 0.08;
        treePositions.push({ pos, scale, rot: (i * 1.3 + row * 2.1) % (Math.PI * 2) });
      }
    }
  }

  if (treePositions.length > 0) {
    const foliageMat = new THREE.MeshStandardMaterial({
      map: createFoliageTexture(),
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.88
    });
    const cardGeo = new THREE.PlaneGeometry(10.0, 13.0);
    const treeInstA = new THREE.InstancedMesh(cardGeo, foliageMat, treePositions.length);
    const treeInstB = new THREE.InstancedMesh(cardGeo, foliageMat, treePositions.length);
    const dummy = new THREE.Object3D();

    treePositions.forEach((tp, idx) => {
      const yBase = tp.pos.y + 5.8 * tp.scale - 0.8;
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
  }

  return trackAssets;
}
