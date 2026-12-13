import * as THREE from 'three';
import { createSkyTexture } from './textures.js?v=3.5';
import {
  createTrackData,
  buildTrackScenery,
  TRACK_HALF_WIDTH,
  TRACK_SAMPLES,
  MARINA_SHOWROOM_POSE
} from './track.js?v=3.5';
import { buildPlayerCockpit } from './cockpit.js?v=3.5';
import {
  createDetailedCarMesh,
  createPlayerNameplateSprite,
  createAICars,
  createTrafficCars,
  SkidMarkSystem,
  ParticleSystem
} from './cars.js?v=3.5';
import { CAR_CATALOG, getCarById } from './carCatalog.js?v=3.5';
import { SimcadeVehiclePhysics } from './vehiclePhysics.js?v=3.5';
import { CameraSpringArmController } from './cameraController.js?v=3.5';
import { CheckpointManager } from './checkpointManager.js?v=3.5';
import { CoastalPostPipeline, COASTAL_LIGHTING_PRESETS } from './postProcess.js?v=3.5';

export function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '00:00.0';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const d = Math.floor((sec * 10) % 10);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + d;
}

// Marina Pier Background Parking Spots so friends joining your Lobby appear live on the Marina Deck!
const MARINA_FRIEND_SPOTS = [
  { x: -29.2, y: 0.50, z: 16.5, heading: 0.35 },
  { x: -29.0, y: 0.50, z: 35.5, heading: 0.92 },
  { x: -18.5, y: 0.50, z: 14.8, heading: 0.18 },
  { x: -18.5, y: 0.50, z: 37.2, heading: 1.05 },
  { x: -24.0, y: 0.50, z: 12.2, heading: 0.25 },
  { x: -24.0, y: 0.50, z: 39.6, heading: 0.98 },
  { x: -31.0, y: 0.50, z: 26.0, heading: 0.62 }
];

function lerpAngle(a, b, t) {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export class RacingGame {
  constructor({ sound, onTelemetry, onLocalRaceState, onToast }) {
    this.sound = sound;
    this.onTelemetry = onTelemetry;
    this.onLocalRaceState = onLocalRaceState;
    this.onToast = onToast;

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.postPipeline = null;
    this.pmremGenerator = null;
    this.envRT = null;
    this.skyMesh = null;
    this.hemiLight = null;
    this.sunLight = null;
    this.sunTarget = null;

    this.track = null;
    this.trackAssets = null;
    this.cockpit = null;
    this.aiCars = [];
    this.aiEnabled = true;
    this.trafficCars = [];
    this.trafficEnabled = true;
    this.skidMarks = null;
    this.particles = null;

    // Multiplayer State (up to 8 real players!)
    this.isMultiplayer = false;
    this.localPlayerId = 'local';
    this.localPlayerName = 'YOU';
    this.localGridSlot = 0;
    this.remotePlayers = new Map(); // playerId -> RemotePlayerEntry

    this.vehiclePhysics = new SimcadeVehiclePhysics();
    this.cameraCtrl = null;
    this.checkpointMgr = null;

    this.selectedCar = CAR_CATALOG[0];
    this.customPaints = new Map(CAR_CATALOG.map(c => [c.id, c.paintColor]));

    this.themeKeys = ['golden', 'miami', 'night'];
    this.themeIndex = 0;
    this.qualityMode = 'high';
    this.cornerAssist = true;
    this.showroomMode = true;
    this._raceGridPos = new THREE.Vector3();
    this._raceGridHeading = 0;

    this.remoteInput = {
      connected: false,
      steer: 0,
      accel: 0,
      brake: 0,
      nitro: false,
      lastPacketAt: 0
    };

    this.keyInput = {
      left: false,
      right: false,
      accel: false,
      brake: false,
      nitro: false
    };

    this.state = {
      started: false,
      finished: false,
      finishTimeSec: 0,
      countdown: 0,
      lap: 1,
      maxLaps: 3,
      lapStartTime: 0,
      raceStartTime: 0,
      bestLap: Infinity,
      cameraMode: 0,
      pos: new THREE.Vector3(),
      heading: 0,
      pitch: 0,
      speed: 0,
      throttleAxis: 0,
      brakeAxis: 0,
      keySteerAxis: 0,
      steerAngle: 0,
      yawVel: 0,
      lateralSlip: 0,
      driftDeg: 0,
      aeroState: 'AERO AUTO',
      suspHeave: 0,
      suspRoll: 0,
      accelPitch: 0,
      onWetPatch: false,
      trackT: 0,
      lastTrackT: 0,
      passedHalfway: false,
      totalProgress: 0,
      offTrack: false,
      onCurb: false,
      wrongWay: false,
      rpm: 1450,
      gear: 1,
      lastGear: 1,
      shiftAnim: 0,
      nitroCharge: 1.0,
      nitroActive: false,
      cameraShake: 0,
      collisionEvent: false,
      slipstream: false
    };

    this._clockStart = performance.now();
    this._lastLightsCount = -1;
    this._lastTelemetryAt = 0;
    this._lastMpStateSentAt = 0;
    this._damageFlashTimer = 0;
    this._smokeAccum = 0;
    this._wrongWayCooldown = 0;
    this._paused = false;
  }

  init() {
    const wrap = document.getElementById('game-canvas-wrap');
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      64,
      wrap.clientWidth / Math.max(1, wrap.clientHeight),
      0.08,
      2200
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setSize(wrap.clientWidth, wrap.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    wrap.appendChild(this.renderer.domElement);

    this.cameraCtrl = new CameraSpringArmController(this.camera);
    this.cameraCtrl.bindShowroomOrbitEvents(this.renderer.domElement);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileEquirectangularShader();

    this.hemiLight = new THREE.HemisphereLight(0xa7c5e8, 0x2e2722, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffcfa0, 2.85);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 380;
    const d = 72;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunTarget = new THREE.Object3D();
    this.scene.add(this.sunLight, this.sunTarget);
    this.sunLight.target = this.sunTarget;

    this.skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1750, 32, 24),
      new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false })
    );
    this.scene.add(this.skyMesh);

    this.track = createTrackData();
    this.trackAssets = buildTrackScenery(this.scene, this.track);
    this.skidMarks = new SkidMarkSystem(this.scene, 420);
    this.particles = new ParticleSystem(this.scene, 150);

    this.aiCars = createAICars(this.scene);
    this.trafficCars = createTrafficCars(this.scene);

    this.checkpointMgr = new CheckpointManager(this.scene, this.track, {
      onCheckpointCleared: info => {
        this.sound.checkpointChime();
        if (this.onToast) {
          const bonusTxt = this.checkpointMgr.mode === 'time-attack' ? ` (+${info.addedSec}s)` : '';
          this.onToast(`CHECKPOINT ${info.gateIndex}/${info.totalGates} · ${info.gateName}${bonusTxt}`);
        }
      },
      onTimeExpired: () => {
        this.state.finished = true;
        this.state.finishTimeSec = (performance.now() - this.state.raceStartTime) / 1000;
        this.sound.beep(260, 0.55);
        this._showFinishModal(this.state.finishTimeSec, true);
      }
    });

    this.postPipeline = new CoastalPostPipeline(this.renderer, this.scene, this.camera);

    this.selectCar(this.selectedCar.id, false);
    this.applyTheme(this.themeKeys[this.themeIndex]);
    this.resetRace(false);
    this.setShowroomMode(true);

    window.addEventListener('resize', () => this.onResize());
  }

  // =========================================================================
  // 8-PLAYER MULTIPLAYER SYNCHRONIZATION & 3D REMOTE PLAYER CARS
  // =========================================================================
  computeGridPose(slotIndex = 0) {
    // 2x4 F1 Staggered Grid behind Start/Finish Line
    const row = Math.floor(slotIndex / 2);
    const side = (slotIndex % 2 === 0) ? -3.3 : 3.3;
    const sampleIdx = (TRACK_SAMPLES - 3 - row * 3 - (slotIndex % 2) + TRACK_SAMPLES) % TRACK_SAMPLES;
    const baseP = this.track.points[sampleIdx];
    const right = this.track.rights[sampleIdx];
    const tan = this.track.tangents[sampleIdx];
    const pos = baseP.clone().addScaledVector(right, side);
    const heading = Math.atan2(-tan.x, -tan.z);
    return { pos, heading, trackT: sampleIdx / TRACK_SAMPLES };
  }

  syncMultiplayerLobby({ role, players, settings, localPlayerId }) {
    this.isMultiplayer = role !== 'solo';
    this.localPlayerId = localPlayerId || 'local';

    if (!this.isMultiplayer) {
      this._clearAllRemotePlayers();
      this._setAICarsEnabled(true);
      return;
    }

    if (settings) {
      if (settings.mode && this.checkpointMgr) this.checkpointMgr.setMode(settings.mode);
      if (settings.theme && COASTAL_LIGHTING_PRESETS[settings.theme]) {
        const tIdx = this.themeKeys.indexOf(settings.theme);
        if (tIdx >= 0 && tIdx !== this.themeIndex) {
          this.themeIndex = tIdx;
          this.applyTheme(settings.theme);
        }
      }
      if (typeof settings.traffic === 'boolean' && settings.traffic !== this.trafficEnabled) {
        this.trafficEnabled = settings.traffic;
        this.trafficCars.forEach(tc => { tc.mesh.visible = this.trafficEnabled; });
      }
      if (typeof settings.aiFill === 'boolean') {
        this._setAICarsEnabled(settings.aiFill);
      }
    }

    const activeIds = new Set();
    let friendSpotIdx = 0;

    (players || []).forEach(pl => {
      if (pl.id === this.localPlayerId) {
        this.localPlayerName = pl.name || 'YOU';
        this.localGridSlot = pl.slot || 0;
        return;
      }
      activeIds.add(pl.id);
      const entry = this._ensureRemotePlayerMesh(pl);

      // While in Marina Showroom Lobby, park friends' custom cars on the Marina Pier background spots!
      if (this.showroomMode) {
        const spot = MARINA_FRIEND_SPOTS[friendSpotIdx % MARINA_FRIEND_SPOTS.length];
        friendSpotIdx++;
        entry.targetPos.set(spot.x, spot.y, spot.z);
        entry.mesh.position.set(spot.x, spot.y, spot.z);
        entry.targetHeading = spot.heading;
        entry.heading = spot.heading;
        entry.mesh.rotation.set(0, spot.heading, 0);
      }
    });

    // Remove disconnected players
    Array.from(this.remotePlayers.keys()).forEach(id => {
      if (!activeIds.has(id)) {
        this._removeRemotePlayerMesh(id);
      }
    });
  }

  _ensureRemotePlayerMesh(pl) {
    let entry = this.remotePlayers.get(pl.id);
    const needRebuildCar = !entry || entry.carId !== pl.carId;
    const needUpdateName = !entry || entry.name !== pl.name || entry.paintColor !== pl.paintColor || entry.slot !== pl.slot;

    if (needRebuildCar) {
      if (entry) {
        this._removeRemotePlayerMesh(pl.id);
      }
      const baseSpec = getCarById(pl.carId);
      const spec = { ...baseSpec, paintColor: pl.paintColor ?? baseSpec.paintColor };
      const mesh = createDetailedCarMesh(spec);
      const nameplate = createPlayerNameplateSprite(pl.name, spec.paintColor, pl.slot || 1);
      mesh.add(nameplate);
      this.scene.add(mesh);

      const gridPose = this.computeGridPose(pl.slot || 1);
      mesh.position.copy(gridPose.pos);

      entry = {
        id: pl.id,
        slot: pl.slot || 1,
        name: pl.name || 'RACER',
        carId: pl.carId,
        paintColor: spec.paintColor,
        colorHex: '#' + (spec.paintColor >>> 0).toString(16).padStart(6, '0'),
        mesh,
        nameplate,
        targetPos: gridPose.pos.clone(),
        heading: gridPose.heading,
        targetHeading: gridPose.heading,
        pitch: 0,
        speed: 0,
        steer: 0,
        slip: 0,
        braking: false,
        nitro: false,
        lap: 1,
        totalProgress: 0,
        finished: false,
        finishTimeSec: 0,
        bestLapSec: 0,
        smokeAccum: 0
      };
      this.remotePlayers.set(pl.id, entry);
    } else {
      // Instant live repaint or nameplate update!
      if (entry.paintColor !== pl.paintColor && typeof pl.paintColor === 'number') {
        entry.paintColor = pl.paintColor;
        entry.colorHex = '#' + (pl.paintColor >>> 0).toString(16).padStart(6, '0');
        if (entry.mesh.userData.paintMat) {
          entry.mesh.userData.paintMat.color.setHex(pl.paintColor);
        }
      }
      if (needUpdateName) {
        entry.name = pl.name;
        entry.slot = pl.slot;
        if (entry.nameplate) {
          entry.mesh.remove(entry.nameplate);
          if (entry.nameplate.userData.texture) entry.nameplate.userData.texture.dispose();
          entry.nameplate.material.dispose();
        }
        entry.nameplate = createPlayerNameplateSprite(pl.name, entry.paintColor, pl.slot || 1);
        entry.mesh.add(entry.nameplate);
      }
    }

    return entry;
  }

  _removeRemotePlayerMesh(id) {
    const entry = this.remotePlayers.get(id);
    if (!entry) return;
    if (entry.nameplate && entry.nameplate.userData.texture) {
      entry.nameplate.userData.texture.dispose();
    }
    this.scene.remove(entry.mesh);
    this.remotePlayers.delete(id);
  }

  _clearAllRemotePlayers() {
    Array.from(this.remotePlayers.keys()).forEach(id => this._removeRemotePlayerMesh(id));
  }

  _setAICarsEnabled(enabled) {
    this.aiEnabled = Boolean(enabled);
    this.aiCars.forEach(ai => {
      ai.mesh.visible = this.aiEnabled;
    });
  }

  startMultiplayerRace({ settings, players, localPlayerId }) {
    this.showroomMode = false;
    this.syncMultiplayerLobby({
      role: 'multiplayer',
      players,
      settings,
      localPlayerId
    });

    if (settings && typeof settings.maxLaps === 'number') {
      this.state.maxLaps = settings.maxLaps;
    } else {
      this.state.maxLaps = 3;
    }

    // Place every remote player on their assigned 8-slot staggered grid box
    this.remotePlayers.forEach(rp => {
      const gp = this.computeGridPose(rp.slot);
      rp.targetPos.copy(gp.pos);
      rp.mesh.position.copy(gp.pos);
      rp.heading = gp.heading;
      rp.targetHeading = gp.heading;
      rp.speed = 0;
      rp.lap = 1;
      rp.totalProgress = 0;
      rp.finished = false;
      rp.finishTimeSec = 0;
    });

    this.resetRace(true);
  }

  applyMultiplayerSnapshot(remoteStates) {
    if (!Array.isArray(remoteStates)) return;
    remoteStates.forEach(st => {
      if (!st || st.id === this.localPlayerId) return;
      const entry = this._ensureRemotePlayerMesh({
        id: st.id,
        slot: st.slot ?? 1,
        name: st.name || 'RACER',
        carId: st.carId || 'mclaren-aero',
        paintColor: typeof st.paintColor === 'number' ? st.paintColor : 0x06b6d4
      });

      if (typeof st.x === 'number' && !this.showroomMode) {
        entry.targetPos.set(st.x, st.y || 0.45, st.z);
        entry.targetHeading = st.h || 0;
        entry.pitch = st.p || 0;
        entry.speed = st.spd || 0;
        entry.steer = st.str || 0;
        entry.slip = st.slp || 0;
        entry.braking = Boolean(st.brk);
        entry.nitro = Boolean(st.ntr);
        entry.lap = st.lap || 1;
        entry.totalProgress = st.prog || 0;
        entry.finished = Boolean(st.fin);
        entry.finishTimeSec = st.finSec || 0;
        entry.bestLapSec = st.bestSec || 0;
      }
    });
  }

  _updateRemotePlayers(dt) {
    const s = this.state;

    this.remotePlayers.forEach(rp => {
      if (!this.showroomMode) {
        // Dead-reckoning velocity projection between 20Hz packets for silky 60/120Hz motion
        const moveH = rp.targetHeading + rp.slip;
        rp.targetPos.x += -Math.sin(moveH) * rp.speed * dt * 0.85;
        rp.targetPos.z += -Math.cos(moveH) * rp.speed * dt * 0.85;

        if (rp.mesh.position.distanceToSquared(rp.targetPos) > 120) {
          rp.mesh.position.copy(rp.targetPos);
        } else {
          rp.mesh.position.lerp(rp.targetPos, Math.min(1, dt * 14));
        }

        rp.heading = lerpAngle(rp.heading, rp.targetHeading, Math.min(1, dt * 14));
      }

      rp.mesh.rotation.order = 'YXZ';
      rp.mesh.rotation.y = rp.heading;
      rp.mesh.rotation.x = this.showroomMode ? 0 : rp.pitch;
      rp.mesh.rotation.z = this.showroomMode ? 0 : -rp.steer * 0.025;

      // Wheel rotation & front steering pivots
      if (rp.mesh.userData.wheels) {
        const wRot = (rp.speed / 0.37) * dt;
        rp.mesh.userData.wheels.forEach(w => { w.rotation.x -= wRot; });
      }
      if (rp.mesh.userData.wheelPivots) {
        rp.mesh.userData.wheelPivots.forEach(pv => {
          if (pv.userData.isFront) pv.rotation.y = -rp.steer * 0.40;
        });
      }
      if (rp.mesh.userData.tailMat) {
        rp.mesh.userData.tailMat.color.setHex(rp.braking ? 0xff3232 : 0x8f1515);
      }

      // Remote McLaren Active Rear Airbrake Wing Sync!
      const wing = rp.mesh.userData.activeWingGroup;
      if (wing) {
        if (!wing.userData.isPorscheDRS) {
          const tY = wing.userData.baseY + (rp.braking && rp.speed > 10 ? 0.13 : (rp.nitro ? 0.02 : 0.07));
          const tR = rp.braking && rp.speed > 10 ? 0.54 : (rp.nitro ? -0.07 : 0.16);
          wing.position.y += (tY - wing.position.y) * Math.min(1, dt * 8);
          wing.rotation.x += (tR - wing.rotation.x) * Math.min(1, dt * 8);
        } else {
          wing.rotation.x += ((rp.nitro ? -0.06 : 0.15) - wing.rotation.x) * Math.min(1, dt * 8);
        }
      }

      // Remote Player Drift Tire Smoke
      if (!this.showroomMode && Math.abs(rp.slip) > 0.065 && rp.speed > 18) {
        rp.smokeAccum += dt;
        if (rp.smokeAccum > 0.07) {
          rp.smokeAccum = 0;
          this.particles.emit({
            pos: rp.mesh.position.clone().add(new THREE.Vector3(0, 0.25, 0)),
            vel: new THREE.Vector3((Math.random() - 0.5) * 1.6, 0.9, (Math.random() - 0.5) * 1.6),
            color: 0xe2e8f0,
            size: 0.28,
            life: 0.44,
            growRate: 2.3,
            opacity: 0.42
          });
        }
      }

      // Player-vs-Friend Slipstream & Soft Bumper Contact
      if (!this.showroomMode && s.started && !s.finished) {
        const diff = new THREE.Vector3().subVectors(rp.mesh.position, s.pos);
        const dist = diff.length();

        if (dist > 4.5 && dist < 25 && s.speed > 42) {
          const forward = new THREE.Vector3(-Math.sin(s.heading), 0, -Math.cos(s.heading));
          if (diff.clone().normalize().dot(forward) > 0.94) {
            s.slipstream = true;
          }
        }

        if (dist < 2.65 && dist > 0.01) {
          const push = diff.normalize().multiplyScalar(-(2.65 - dist) * 0.55);
          s.pos.x += push.x;
          s.pos.z += push.z;
          s.speed *= 0.92;
          s.cameraShake = Math.max(s.cameraShake, 0.22);
          s.collisionEvent = true;
          this.sound.collisionThud(0.55);
        }
      }
    });
  }

  getSortedStandings() {
    const entries = [
      {
        id: this.localPlayerId,
        name: this.isMultiplayer ? `${this.localPlayerName} (나)` : `${this.selectedCar.name} (나)`,
        isLocal: true,
        isHuman: true,
        colorHex: '#' + (this.getCurrentPaintHex() >>> 0).toString(16).padStart(6, '0'),
        totalProgress: this.state.totalProgress,
        finished: this.state.finished,
        finishTimeSec: this.state.finishTimeSec || 0,
        bestLapSec: isFinite(this.state.bestLap) ? this.state.bestLap : 0,
        lap: this.state.lap
      }
    ];

    this.remotePlayers.forEach(rp => {
      entries.push({
        id: rp.id,
        name: rp.name,
        isLocal: false,
        isHuman: true,
        colorHex: rp.colorHex,
        totalProgress: rp.totalProgress,
        finished: rp.finished,
        finishTimeSec: rp.finishTimeSec || 0,
        bestLapSec: rp.bestLapSec || 0,
        lap: rp.lap
      });
    });

    if (!this.isMultiplayer || this.aiEnabled) {
      this.aiCars.forEach((ai, idx) => {
        entries.push({
          id: 'ai_' + idx,
          name: ai.name,
          isLocal: false,
          isHuman: false,
          colorHex: ai.colorHex,
          totalProgress: ai.totalProgress,
          finished: false,
          finishTimeSec: 0,
          bestLapSec: 0,
          lap: ai.lap
        });
      });
    }

    entries.sort((a, b) => {
      if (a.finished && b.finished) {
        return (a.finishTimeSec || 9999) - (b.finishTimeSec || 9999);
      }
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.totalProgress - a.totalProgress;
    });

    return entries;
  }

  // =========================================================================
  // CORE VEHICLE, THEME & RACE CONTROLS
  // =========================================================================
  selectCar(carId, notify = true) {
    const baseSpec = getCarById(carId);
    const savedPaint = this.customPaints.get(baseSpec.id) ?? baseSpec.paintColor;
    const spec = { ...baseSpec, paintColor: savedPaint };
    this.selectedCar = spec;
    this.sound.setCarProfile(spec.audio);

    if (this.cockpit) {
      this.cockpit.dispose();
    }
    this.cockpit = buildPlayerCockpit(this.scene, spec);

    const cfg = COASTAL_LIGHTING_PRESETS[this.themeKeys[this.themeIndex]];
    this.cockpit.setNightMode(cfg.isNight);

    const hudCarEl = document.getElementById('hud-car-name');
    if (hudCarEl) hudCarEl.textContent = spec.name;

    this._updatePlayerMeshAndCamera(0.016);

    if (notify && this.onToast) {
      this.onToast(`${spec.heroBadge}: ${spec.name}`);
    }
  }

  setCarPaintColor(hexColor, swatchName = '') {
    this.customPaints.set(this.selectedCar.id, hexColor);
    this.selectedCar.paintColor = hexColor;
    if (this.cockpit) {
      this.cockpit.setPaintColor(hexColor);
    }
    if (swatchName && this.onToast) {
      this.onToast(`도장 컬러 적용: ${swatchName}`);
    }
  }

  getCurrentPaintHex() {
    return this.customPaints.get(this.selectedCar.id) ?? this.selectedCar.paintColor;
  }

  setRaceMode(mode) {
    if (!this.checkpointMgr) return;
    this.checkpointMgr.setMode(mode);
    if (this.onToast) {
      this.onToast(
        mode === 'time-attack'
          ? '모드: 타임어택 체크포인트 레이스'
          : '모드: 리비에라 코스트 3랩 서킷 GP'
      );
    }
  }

  setTrafficEnabled(enabled) {
    this.trafficEnabled = Boolean(enabled);
    this.trafficCars.forEach(tc => {
      tc.mesh.visible = this.trafficEnabled;
    });
    if (this.onToast) {
      this.onToast(this.trafficEnabled ? '해안 도로 다이나믹 트래픽 ON' : '해안 도로 다이나믹 트래픽 OFF');
    }
  }

  setShowroomMode(active) {
    this.showroomMode = active;
    if (active) {
      this.state.pos.copy(MARINA_SHOWROOM_POSE.pos);
      this.state.heading = MARINA_SHOWROOM_POSE.heading;
      this.state.pitch = 0;
      this.state.accelPitch = 0;
      this.state.suspRoll = 0;
      this.state.suspHeave = 0;

      // Park connected lobby friends on adjacent Marina Pier spots!
      let spotIdx = 0;
      this.remotePlayers.forEach(rp => {
        const spot = MARINA_FRIEND_SPOTS[spotIdx % MARINA_FRIEND_SPOTS.length];
        spotIdx++;
        rp.targetPos.set(spot.x, spot.y, spot.z);
        rp.mesh.position.set(spot.x, spot.y, spot.z);
        rp.heading = spot.heading;
        rp.targetHeading = spot.heading;
      });
    } else if (!this.state.started) {
      this.state.pos.copy(this._raceGridPos);
      this.state.heading = this._raceGridHeading;
      this.cameraCtrl.snapToVehicle(this.state);
    }
    if (this.cockpit) {
      this.cockpit.setCameraVisibility(this.state.cameraMode !== 0, active);
    }
  }

  toggleQuality() {
    this.qualityMode = this.qualityMode === 'high' ? 'balanced' : 'high';
    const isHigh = this.qualityMode === 'high';
    this.renderer.setPixelRatio(isHigh ? Math.min(window.devicePixelRatio || 1, 1.75) : 1.0);
    this.renderer.shadowMap.enabled = isHigh;
    this.sunLight.castShadow = isHigh;
    if (this.postPipeline) this.postPipeline.enabled = isHigh;
    if (this.particles) this.particles.setCap(isHigh ? 150 : 54);
    this.onResize();

    const lbl = document.getElementById('quality-label');
    if (lbl) lbl.textContent = isHigh ? '울트라 Post-FX' : '60FPS 최적화';
    if (this.onToast) {
      this.onToast(
        isHigh
          ? '그래픽: 울트라 Post-FX (블룸 · 모션블러 · 그림자 ON)'
          : '그래픽: 60FPS 퍼포먼스 최적화 모드'
      );
    }
  }

  applyTheme(themeKey) {
    const cfg = COASTAL_LIGHTING_PRESETS[themeKey] || COASTAL_LIGHTING_PRESETS.golden;
    this.scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGround);
    this.hemiLight.intensity = cfg.hemiInt;
    this.sunLight.color.setHex(cfg.sunColor);
    this.sunLight.intensity = cfg.sunInt;
    this.renderer.toneMappingExposure = cfg.exposure;

    const skyTex = createSkyTexture(themeKey);
    if (this.skyMesh.material.map) this.skyMesh.material.map.dispose();
    this.skyMesh.material.map = skyTex;
    this.skyMesh.material.needsUpdate = true;

    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmremGenerator.fromEquirectangular(skyTex);
    this.scene.environment = this.envRT.texture;

    if (this.cockpit) this.cockpit.setNightMode(cfg.isNight);
    if (this.postPipeline) this.postPipeline.applyThemePreset(cfg);

    if (this.trackAssets) {
      if (this.trackAssets.oceanUniforms) {
        const u = this.trackAssets.oceanUniforms;
        u.uSunColor.value.setHex(cfg.sunColor);
        u.uDeepColor.value.setHex(cfg.oceanDeep);
        u.uShallowColor.value.setHex(cfg.oceanShallow);
        u.uSkyHorizon.value.setHex(cfg.oceanHorizon);
        u.uNightFactor.value = cfg.isNight ? 1.0 : 0.0;
      }
      this.trackAssets.floodlightBulbs.forEach(mat => {
        mat.color.setHex(cfg.isNight ? 0xffffff : 0xffdfa8);
      });
      this.trackAssets.neonStrips.forEach(mat => {
        mat.opacity = cfg.isNight ? 0.78 : 0.18;
      });
    }

    const lbl = document.getElementById('theme-label');
    if (lbl) lbl.textContent = cfg.label;
  }

  cycleTheme() {
    this.themeIndex = (this.themeIndex + 1) % this.themeKeys.length;
    const key = this.themeKeys[this.themeIndex];
    this.applyTheme(key);
    if (this.onToast) this.onToast(`해안 시간대: ${COASTAL_LIGHTING_PRESETS[key].label}`);
    return key;
  }

  toggleCamera() {
    this.state.cameraMode = (this.state.cameraMode + 1) % 3;
    const labels = ['스프링암 3인칭', '1인칭 운전석', '보닛 시점'];
    const el = document.getElementById('camera-label');
    if (el) el.textContent = labels[this.state.cameraMode];
    if (this.onToast) this.onToast(`카메라: ${labels[this.state.cameraMode]}`);
  }

  setPaused(paused) {
    this._paused = paused;
  }

  onResize() {
    const wrap = document.getElementById('game-canvas-wrap');
    if (!wrap || !this.renderer || !this.camera) return;
    const w = wrap.clientWidth || window.innerWidth;
    const h = wrap.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    if (this.postPipeline) this.postPipeline.setSize(w, h);
  }

  toggleCornerAssist() {
    this.cornerAssist = !this.cornerAssist;
    const lbl = document.getElementById('assist-label');
    if (lbl) lbl.textContent = this.cornerAssist ? '코너 어시스트 ON' : '코너 어시스트 OFF';
    if (this.onToast) {
      this.onToast(this.cornerAssist ? '코너 어시스트 ON' : '코너 어시스트 OFF (퓨어 심케이드 수동 조향)');
    }
  }

  applyRemoteInput(data) {
    this.remoteInput.connected = true;
    this.remoteInput.steer = Math.max(-1, Math.min(1, Number(data.steer) || 0));
    this.remoteInput.accel = typeof data.accel === 'number'
      ? Math.max(0, Math.min(1, data.accel))
      : (data.accel ? 1 : 0);
    this.remoteInput.brake = typeof data.brake === 'number'
      ? Math.max(0, Math.min(1, data.brake))
      : (data.brake ? 1 : 0);
    this.remoteInput.nitro = Boolean(data.nitro);
    this.remoteInput.lastPacketAt = Date.now();

    if (data.action === 'camera') {
      this.toggleCamera();
    } else if (data.action === 'restart' && !this.isMultiplayer) {
      this.sound.init();
      this.setShowroomMode(false);
      this.resetRace(true);
    }
  }

  clearRemoteConnection() {
    this.remoteInput.connected = false;
    this.remoteInput.steer = 0;
    this.remoteInput.accel = 0;
    this.remoteInput.brake = 0;
    this.remoteInput.nitro = false;
  }

  resetRace(startCountdown = true) {
    const gridSlot = this.isMultiplayer ? this.localGridSlot : 0;
    const gridPose = this.isMultiplayer
      ? this.computeGridPose(gridSlot)
      : (() => {
          const startIdx = TRACK_SAMPLES - 4;
          const sp = this.track.points[startIdx];
          const st = this.track.tangents[startIdx];
          return {
            pos: sp.clone(),
            heading: Math.atan2(-st.x, -st.z),
            trackT: startIdx / TRACK_SAMPLES
          };
        })();

    this._raceGridPos.copy(gridPose.pos);
    this._raceGridHeading = gridPose.heading;

    const s = this.state;
    s.pos.copy(this.showroomMode && !startCountdown ? MARINA_SHOWROOM_POSE.pos : gridPose.pos);
    s.heading = this.showroomMode && !startCountdown ? MARINA_SHOWROOM_POSE.heading : gridPose.heading;
    s.pitch = 0;
    s.speed = 0;
    s.throttleAxis = 0;
    s.brakeAxis = 0;
    s.keySteerAxis = 0;
    s.steerAngle = 0;
    s.yawVel = 0;
    s.lateralSlip = 0;
    s.driftDeg = 0;
    s.suspHeave = 0;
    s.suspRoll = 0;
    s.accelPitch = 0;
    s.trackT = gridPose.trackT;
    s.lastTrackT = s.trackT;
    s.passedHalfway = false;
    s.lap = 1;
    s.totalProgress = 0;
    s.finished = false;
    s.finishTimeSec = 0;
    s.rpm = 1450;
    s.gear = 1;
    s.lastGear = 1;
    s.nitroCharge = 1.0;
    s.nitroActive = false;
    s.cameraShake = 0;
    s.wrongWay = false;

    this.vehiclePhysics.reset();
    if (this.checkpointMgr) this.checkpointMgr.reset();
    if (this.skidMarks) this.skidMarks.clearAll();

    this.aiCars.forEach(ai => {
      ai.t = ai.startT;
      ai.currentSpeed = 0;
      ai.laneOffset = ai.baseLane;
      ai.targetLane = ai.baseLane;
      ai.lap = 1;
      ai.totalProgress = ai.t;
      ai.braking = false;
    });

    this.trafficCars.forEach(tc => {
      tc.t = tc.startT;
      tc.currentSpeed = tc.baseSpeed;
      tc.laneOffset = tc.baseLane;
    });

    const finishModal = document.getElementById('finish-modal');
    if (finishModal) {
      finishModal.classList.add('hidden');
      finishModal.classList.remove('flex');
    }

    this._setStartLights(0, false);
    this._lastLightsCount = -1;

    if (startCountdown) {
      this.showroomMode = false;
      s.pos.copy(gridPose.pos);
      s.heading = gridPose.heading;
      this.cameraCtrl.snapToVehicle(s);
      s.started = false;
      s.countdown = 3.5;
    } else {
      s.started = false;
      s.countdown = 0;
      const overlay = document.getElementById('start-lights-overlay');
      if (overlay) overlay.classList.add('hidden');
    }

    this._updateAIAndTraffic(0.016);
    this._updateRemotePlayers(0.016);
    this._updatePlayerMeshAndCamera(0.016);
  }

  _setStartLights(redCount, isGo) {
    const overlay = document.getElementById('start-lights-overlay');
    const pods = document.querySelectorAll('#start-lights-bar .start-light-pod');

    if (overlay) {
      if (redCount > 0 || isGo) overlay.classList.remove('hidden');
      else overlay.classList.add('hidden');
    }

    pods.forEach((pod, i) => {
      pod.className = 'start-light-pod';
      if (isGo) pod.classList.add('green');
      else if (i < redCount) pod.classList.add('red');
    });

    if (this.trackAssets && this.trackAssets.gantryLights) {
      this.trackAssets.gantryLights.forEach((mat, i) => {
        if (isGo) mat.color.setHex(0x22c55e);
        else if (i < redCount) mat.color.setHex(0xef4444);
        else mat.color.setHex(0x1f2430);
      });
    }
  }

  _findNearestTrackInfo(pos, hintT) {
    const centerIdx = Math.floor((((hintT % 1) + 1) % 1) * TRACK_SAMPLES);
    let bestIdx = centerIdx;
    let bestDistSq = Infinity;
    for (let d = -36; d <= 36; d++) {
      const idx = (centerIdx + d + TRACK_SAMPLES) % TRACK_SAMPLES;
      const p = this.track.points[idx];
      const dx = pos.x - p.x;
      const dz = pos.z - p.z;
      const dsq = dx * dx + dz * dz;
      if (dsq < bestDistSq) {
        bestDistSq = dsq;
        bestIdx = idx;
      }
    }
    const point = this.track.points[bestIdx];
    const right = this.track.rights[bestIdx];
    const tangent = this.track.tangents[bestIdx];
    const rel = new THREE.Vector3().subVectors(pos, point);
    const lateral = rel.dot(right);
    return { t: bestIdx / TRACK_SAMPLES, idx: bestIdx, point, right, tangent, lateral };
  }

  step(dt) {
    if (this._paused || !this.renderer || !this.scene || !this.camera) return;

    const timeSec = (performance.now() - this._clockStart) * 0.001;
    if (this.trackAssets) {
      this.trackAssets.updateWaterfront(timeSec);
    }

    if (this.showroomMode) {
      this._updateAIAndTraffic(dt);
      this._updateRemotePlayers(dt);
      this._updatePlayerMeshAndCamera(dt);
    } else {
      this._updateRaceLoop(dt, timeSec);
    }

    this.particles.update(dt);

    if (this.postPipeline) {
      this.postPipeline.updateDynamics({
        kmh: Math.abs(this.state.speed) * 3.6,
        nitroActive: this.state.nitroActive,
        showroomMode: this.showroomMode
      });
      this.postPipeline.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  _updateRaceLoop(dt, timeSec) {
    const s = this.state;
    const p = this.selectedCar.physics;
    s.collisionEvent = false;

    const cdText = document.getElementById('countdown-text');
    if (s.countdown > 0) {
      s.countdown -= dt;
      const elapsed = 3.5 - s.countdown;
      const lightsLit = Math.min(5, Math.max(1, Math.floor(elapsed / 0.65) + 1));
      if (lightsLit !== this._lastLightsCount) {
        this._lastLightsCount = lightsLit;
        this._setStartLights(lightsLit, false);
        this.sound.beep(480, 0.13);
      }
      if (s.countdown <= 0) {
        s.started = true;
        s.raceStartTime = performance.now();
        s.lapStartTime = performance.now();
        this._setStartLights(5, true);
        if (cdText) {
          cdText.textContent = 'GO!';
          cdText.style.opacity = '1';
        }
        this.sound.beep(920, 0.36);
        setTimeout(() => {
          if (cdText) cdText.style.opacity = '0';
          this._setStartLights(0, false);
        }, 800);
      }
    }

    this.vehiclePhysics.step({
      dt,
      state: s,
      carSpec: this.selectedCar,
      track: this.track,
      keyInput: this.keyInput,
      remoteInput: this.remoteInput,
      cornerAssist: this.cornerAssist,
      findNearestTrackInfo: (pos, hintT) => this._findNearestTrackInfo(pos, hintT)
    });

    const info = this._findNearestTrackInfo(s.pos, s.trackT);
    s.pos.y += (info.point.y - s.pos.y) * Math.min(1, dt * 15);

    const carForward = new THREE.Vector3(-Math.sin(s.heading), 0, -Math.cos(s.heading));
    const slopeSign = carForward.dot(info.tangent);
    const targetSlopePitch = Math.asin(Math.max(-0.35, Math.min(0.35, info.tangent.y))) * Math.sign(slopeSign || 1);
    s.pitch += (targetSlopePitch - s.pitch) * Math.min(1, dt * 7.5);

    s.wrongWay = s.started && s.speed > 5 && slopeSign < -0.35;
    if (s.wrongWay) {
      this._wrongWayCooldown -= dt;
      if (this._wrongWayCooldown <= 0) {
        if (this.onToast) this.onToast('역주행 중입니다! 방향을 되돌리세요');
        this._wrongWayCooldown = 2.0;
      }
    }

    const absLat = Math.abs(info.lateral);
    s.onCurb = absLat > TRACK_HALF_WIDTH - 0.35 && absLat <= TRACK_HALF_WIDTH + 1.5;
    s.offTrack = absLat > TRACK_HALF_WIDTH + 1.25;

    const maxLat = TRACK_HALF_WIDTH + 3.7;
    if (absLat > maxLat) {
      const sign = Math.sign(info.lateral);
      s.pos.copy(info.point).addScaledVector(info.right, sign * maxLat);
      if (Math.abs(s.speed) > 12) {
        s.cameraShake = Math.max(s.cameraShake, 0.25);
        s.collisionEvent = true;
        this._triggerDamageFlash();
        this.sound.collisionThud(Math.min(1, Math.abs(s.speed) / 70));
        for (let k = 0; k < 5; k++) {
          this.particles.emit({
            pos: s.pos.clone().addScaledVector(info.right, sign * 0.9).add(new THREE.Vector3(0, 0.55, 0)),
            vel: new THREE.Vector3((Math.random() - 0.5) * 7, 2 + Math.random() * 4, (Math.random() - 0.5) * 7),
            color: 0xfacc15,
            size: 0.13,
            life: 0.3,
            growRate: -0.2,
            gravity: -14,
            opacity: 0.85
          });
        }
      }
      s.speed *= 0.85;
    }

    if (info.t > 0.42 && info.t < 0.62) s.passedHalfway = true;
    if (s.lastTrackT > 0.86 && info.t < 0.14 && s.passedHalfway) {
      const now = performance.now();
      const lapSec = (now - s.lapStartTime) / 1000;
      if (lapSec < s.bestLap) s.bestLap = lapSec;
      s.lapStartTime = now;
      s.passedHalfway = false;

      if (s.lap >= s.maxLaps) {
        s.finished = true;
        s.finishTimeSec = (now - s.raceStartTime) / 1000;
        this.sound.beep(1040, 0.52);
        this._showFinishModal(s.finishTimeSec, false);
      } else {
        s.lap += 1;
        this.sound.beep(780, 0.22);
        if (this.onToast) this.onToast(`LAP ${s.lap} / ${s.maxLaps} · ${formatTime(lapSec)}`);
      }
    }
    s.lastTrackT = s.trackT;
    s.trackT = info.t;
    s.totalProgress = (s.lap - 1) + (s.trackT > 0.92 && !s.passedHalfway ? s.trackT - 1 : s.trackT);

    const kmh = Math.abs(s.speed) * 3.6;
    const cpHud = this.checkpointMgr.update({
      dt,
      timeSec,
      started: s.started,
      finished: s.finished,
      playerPos: s.pos,
      playerTrackT: s.trackT,
      lap: s.lap,
      kmh
    });

    const gThresh = p.gearThresholds;
    let g = 1;
    for (let i = 1; i <= 6; i++) {
      if (kmh >= gThresh[i - 1]) g = i;
    }
    s.gear = s.speed < -0.5 ? 'R' : g;
    if (s.gear !== s.lastGear) {
      s.shiftAnim = 0.22;
      s.lastGear = s.gear;
    }
    s.shiftAnim = Math.max(0, s.shiftAnim - dt);

    const gLow = gThresh[g - 1];
    const gHigh = gThresh[g];
    const gFrac = Math.min(1, Math.max(0, (kmh - gLow) / Math.max(1, gHigh - gLow)));
    const targetRpm = 1400 + gFrac * 7250 + s.throttleAxis * 420 + (s.nitroActive ? 480 : 0);
    s.rpm += (targetRpm - s.rpm) * Math.min(1, dt * 11);

    this._updateAIAndTraffic(dt);
    this._updateRemotePlayers(dt);

    // Broadcast local race telemetry to 8-player multiplayer room at 20Hz
    const nowMs = performance.now();
    if (this.isMultiplayer && this.onLocalRaceState && nowMs - this._lastMpStateSentAt >= 48) {
      this._lastMpStateSentAt = nowMs;
      this.onLocalRaceState({
        x: Number(s.pos.x.toFixed(2)),
        y: Number(s.pos.y.toFixed(2)),
        z: Number(s.pos.z.toFixed(2)),
        h: Number(s.heading.toFixed(3)),
        p: Number((s.pitch + (s.accelPitch || 0)).toFixed(3)),
        spd: Number(s.speed.toFixed(2)),
        str: Number(s.steerAngle.toFixed(2)),
        slp: Number(s.lateralSlip.toFixed(3)),
        brk: s.brakeAxis > 0.15,
        ntr: Boolean(s.nitroActive),
        lap: s.lap,
        prog: Number(s.totalProgress.toFixed(4)),
        fin: Boolean(s.finished),
        finSec: s.finishTimeSec ? Number(s.finishTimeSec.toFixed(2)) : 0,
        bestSec: isFinite(s.bestLap) ? Number(s.bestLap.toFixed(2)) : 0
      });
    }

    // Skid marks & smoke/water spray
    const slipIntensity =
      Math.abs(s.lateralSlip) * 5.2 +
      Math.abs(s.steerAngle) * Math.max(0, (kmh - 88) / 140) * (1.25 - p.grip * 0.35) +
      (s.brakeAxis > 0.62 && kmh > 95 ? 0.45 : 0);

    const carRight = new THREE.Vector3(Math.cos(s.heading), 0, -Math.sin(s.heading));
    const rearCenter = new THREE.Vector3(0, 0, 1.38).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.heading).add(s.pos);
    const rearTrackHalf = this.selectedCar.bodyStyle === 'porsche' ? 1.02 : 0.96;
    const rearL = rearCenter.clone().addScaledVector(carRight, -rearTrackHalf);
    const rearR = rearCenter.clone().addScaledVector(carRight, rearTrackHalf);

    if (!s.offTrack && slipIntensity > 0.36 && kmh > 32) {
      this.skidMarks.addRearPair(rearL, rearR, carRight, slipIntensity);
    } else {
      this.skidMarks.resetChain();
    }

    this._smokeAccum += dt;
    if (this._smokeAccum > 0.042) {
      this._smokeAccum = 0;
      if (s.offTrack && kmh > 25) {
        [rearL, rearR].forEach(rp => {
          this.particles.emit({
            pos: rp.clone().add(new THREE.Vector3(0, 0.2, 0)),
            vel: new THREE.Vector3((Math.random() - 0.5) * 2.4, 1.3 + Math.random(), (Math.random() - 0.5) * 2.4),
            color: 0xc2b293,
            size: 0.30,
            life: 0.50,
            growRate: 2.1,
            gravity: -1.4,
            opacity: 0.45
          });
        });
      } else if (s.onWetPatch && kmh > 65) {
        [rearL, rearR].forEach(rp => {
          this.particles.emit({
            pos: rp.clone().add(new THREE.Vector3(0, 0.22, 0)),
            vel: new THREE.Vector3((Math.random() - 0.5) * 2.0, 1.1 + Math.random() * 0.9, (Math.random() - 0.5) * 2.0),
            color: 0xcfe9f7,
            size: 0.25,
            life: 0.38,
            growRate: 2.6,
            gravity: -0.5,
            opacity: 0.34
          });
        });
      } else if (slipIntensity > 0.40) {
        [rearL, rearR].forEach(rp => {
          this.particles.emit({
            pos: rp.clone().add(new THREE.Vector3(0, 0.22, 0)),
            vel: new THREE.Vector3((Math.random() - 0.5) * 2.0, 0.95 + Math.random() * 0.6, (Math.random() - 0.5) * 2.0),
            color: 0xe8eef5,
            size: 0.28 + Math.min(0.22, slipIntensity * 0.16),
            life: 0.52,
            growRate: 2.8,
            gravity: 0.3,
            opacity: Math.min(0.58, 0.28 + slipIntensity * 0.25)
          });
        });
      }
    }

    this.sound.update({
      rpmRatio: Math.min(1, (s.rpm - 1200) / 7800),
      throttleAxis: s.throttleAxis,
      slip: slipIntensity,
      kmh,
      onCurb: s.onCurb || s.offTrack,
      nitro: s.nitroActive,
      gear: s.gear,
      dt
    });

    s.cameraShake = Math.max(0, s.cameraShake - dt * 1.6);
    if (this._damageFlashTimer > 0) {
      this._damageFlashTimer = Math.max(0, this._damageFlashTimer - dt);
      const df = document.getElementById('damage-flash');
      if (df) df.style.opacity = String(this._damageFlashTimer * 2.2);
    }

    this._updatePlayerMeshAndCamera(dt);
    this._updateHUD(cpHud);
  }

  _updateAIAndTraffic(dt) {
    const s = this.state;
    const up = new THREE.Vector3(0, 1, 0);

    const activeAI = (!this.isMultiplayer || this.aiEnabled) ? this.aiCars : [];
    const allNPCs = this.trafficEnabled
      ? [...activeAI, ...this.trafficCars]
      : activeAI;

    // Deterministic sync clock for coastal traffic during multiplayer races!
    const syncTrafficSec = (this.isMultiplayer && s.started)
      ? (performance.now() - s.raceStartTime) * 0.001
      : null;

    allNPCs.forEach((npc, idxNpc) => {
      if (npc.isTraffic) {
        if (syncTrafficSec !== null) {
          npc.t = (npc.startT + (npc.baseSpeed * syncTrafficSec) / this.track.length) % 1;
        } else {
          npc.t = (npc.t + (npc.baseSpeed * dt) / this.track.length) % 1;
        }
        npc.currentSpeed = npc.baseSpeed;
      } else if (s.started) {
        const idx = Math.floor(npc.t * TRACK_SAMPLES) % TRACK_SAMPLES;
        const lookAhead = (idx + 12) % TRACK_SAMPLES;
        const dot = this.track.tangents[idx].dot(this.track.tangents[lookAhead]);
        const cornerFactor = Math.max(0.56, dot);

        const gap = s.totalProgress - npc.totalProgress;
        const rubberBand = this.isMultiplayer ? 0 : Math.max(-5, Math.min(7, gap * 20));
        const targetSpd = (npc.baseSpeed + rubberBand) * cornerFactor;

        npc.braking = targetSpd < npc.currentSpeed - 3.0;
        npc.currentSpeed += (targetSpd - npc.currentSpeed) * Math.min(1, dt * 2.2);

        npc.t += (npc.currentSpeed * dt) / this.track.length;
        if (npc.t >= 1) {
          npc.t -= 1;
          npc.lap += 1;
        }
        npc.totalProgress = (npc.lap - 1) + npc.t;

        npc.laneOffset += (npc.targetLane - npc.laneOffset) * Math.min(1, dt * 1.4);
        if (!this.isMultiplayer && Math.random() < dt * 0.16) {
          npc.targetLane = Math.max(-5.2, Math.min(5.2, npc.baseLane + (Math.random() - 0.5) * 3.4));
        }
      }

      const p = this.track.curve.getPointAt(npc.t % 1);
      const tan = this.track.curve.getTangentAt(npc.t % 1).normalize();
      const right = new THREE.Vector3().crossVectors(tan, up).normalize();
      npc.mesh.position.copy(p).addScaledVector(right, npc.laneOffset);
      npc.mesh.lookAt(npc.mesh.position.clone().sub(tan));

      if (npc.mesh.userData.wheels) {
        const wRot = (npc.currentSpeed / 0.37) * dt;
        npc.mesh.userData.wheels.forEach(w => { w.rotation.x -= wRot; });
      }
      if (npc.mesh.userData.tailMat) {
        npc.mesh.userData.tailMat.color.setHex(npc.braking ? 0xff3b3b : 0x991b1b);
      }
      const aiWing = npc.mesh.userData.activeWingGroup;
      if (aiWing && !aiWing.userData.isPorscheDRS) {
        const tY = aiWing.userData.baseY + (npc.braking ? 0.12 : 0.05);
        const tR = npc.braking ? 0.52 : 0.14;
        aiWing.position.y += (tY - aiWing.position.y) * Math.min(1, dt * 8);
        aiWing.rotation.x += (tR - aiWing.rotation.x) * Math.min(1, dt * 8);
      }

      if (!this.showroomMode && s.started && !s.finished) {
        const diff = new THREE.Vector3().subVectors(npc.mesh.position, s.pos);
        const dist = diff.length();

        if (dist > 4.5 && dist < 24 && s.speed > 44) {
          const forward = new THREE.Vector3(-Math.sin(s.heading), 0, -Math.cos(s.heading));
          if (diff.clone().normalize().dot(forward) > 0.94) {
            s.slipstream = true;
          }
        }

        if (dist < 2.8 && dist > 0.01) {
          const push = diff.normalize().multiplyScalar(-(2.8 - dist) * 0.64);
          s.pos.x += push.x;
          s.pos.z += push.z;
          s.speed *= 0.88;
          s.cameraShake = Math.max(s.cameraShake, 0.30);
          s.collisionEvent = true;
          this._triggerDamageFlash();
          this.sound.collisionThud(0.75);

          const mid = s.pos.clone().lerp(npc.mesh.position, 0.5);
          mid.y += 0.6;
          for (let k = 0; k < 5; k++) {
            this.particles.emit({
              pos: mid,
              vel: new THREE.Vector3((Math.random() - 0.5) * 8, 2 + Math.random() * 4, (Math.random() - 0.5) * 8),
              color: 0xfde047,
              size: 0.14,
              life: 0.32,
              growRate: -0.2,
              gravity: -15,
              opacity: 0.9
            });
          }
          if (!npc.isTraffic && !this.isMultiplayer) {
            npc.targetLane = Math.max(-6, Math.min(6, npc.laneOffset + (idxNpc % 2 === 0 ? 2 : -2)));
          }
        }
      }
    });
  }

  _triggerDamageFlash() {
    this._damageFlashTimer = 0.22;
  }

  _updatePlayerMeshAndCamera(dt) {
    const s = this.state;
    const c = this.cockpit;
    if (!c) return;

    c.group.position.copy(s.pos);
    c.group.rotation.order = 'YXZ';
    c.group.rotation.y = s.heading;
    c.group.rotation.x = s.pitch;
    c.group.rotation.z = 0;

    c.updateAeroAndSuspension({
      dt,
      speed: s.speed,
      steerAngle: s.steerAngle,
      brakeAxis: s.brakeAxis,
      nitroActive: s.nitroActive,
      suspHeave: s.suspHeave || 0,
      suspPitch: s.accelPitch || 0,
      suspRoll: s.suspRoll || 0,
      showroomDemo: this.showroomMode
    });

    c.group.updateMatrixWorld(true);

    const themeCfg = COASTAL_LIGHTING_PRESETS[this.themeKeys[this.themeIndex]];
    this.sunLight.position.copy(s.pos).add(themeCfg.sunOffset);
    this.sunTarget.position.copy(s.pos);
    this.sunTarget.updateMatrixWorld();

    c.steeringWheel.rotation.z = -s.steerAngle * 2.05;
    c.paddleR.rotation.y = s.shiftAnim > 0 ? -0.18 : 0;

    const wSpin = (s.speed / 0.37) * dt;
    c.playerWheels.forEach(w => { w.rotation.x -= wSpin; });
    if (c.brakeLightMat) {
      c.brakeLightMat.color.setHex(s.brakeAxis > 0.14 ? 0xff2e2e : 0x8f1515);
    }

    const flameInt = s.nitroActive ? 0.92 : (s.shiftAnim > 0.1 ? 0.68 : 0);
    c.exhaustMat.opacity = flameInt;
    c.exhaustMat.color.setHex(s.nitroActive ? 0x38bdf8 : 0xf97316);
    c.exhaustFlames.forEach(f => {
      f.scale.set(1, 0.7 + Math.random() * 0.6, 1);
    });

    const rpmRatio = Math.min(1, Math.max(0, (s.rpm - 3000) / 5600));
    c.shiftLeds.forEach((led, i) => {
      const th = (i + 1) / c.shiftLeds.length;
      if (rpmRatio >= th) {
        led.material.color.setHex(i < 3 ? 0x22d3ee : (i < 6 ? 0xf59e0b : 0xef4444));
      } else {
        led.material.color.setHex(0x1e293b);
      }
    });

    this.cameraCtrl.update({
      dt,
      state: s,
      cockpit: c,
      showroomMode: this.showroomMode
    });

    if (this.showroomMode) return;

    const kmh = Math.abs(s.speed) * 3.6;
    c.updateDash({
      kmh: Math.round(kmh),
      gear: s.gear,
      rpm: s.rpm,
      throttleAxis: s.throttleAxis,
      brakeAxis: s.brakeAxis,
      nitroCharge: s.nitroCharge,
      nitroActive: s.nitroActive,
      steerAngle: s.steerAngle,
      aeroStateLabel: s.aeroState
    });

    const vig = document.getElementById('speed-vignette');
    if (vig) vig.style.opacity = String(0.18 + Math.min(0.48, kmh / 340));
    const nf = document.getElementById('nitro-flash');
    if (nf) nf.style.opacity = s.nitroActive ? '1' : '0';
  }

  _updateHUD(cpHud) {
    const s = this.state;
    const kmh = Math.round(Math.abs(s.speed) * 3.6);

    const setEl = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };

    setEl('hud-speed', String(kmh));
    setEl('hud-gear', String(s.gear));
    setEl('hud-lap', String(s.lap));
    setEl('hud-max-laps', '/' + String(s.maxLaps));

    const standings = this.getSortedStandings();
    const myIdx = standings.findIndex(e => e.isLocal);
    const rank = myIdx >= 0 ? myIdx + 1 : 1;
    setEl('hud-pos', String(rank));
    setEl('hud-total-racers', '/' + String(standings.length));

    // Render Live Multiplayer / Race Standings Leaderboard on Left HUD
    const lbWrap = document.getElementById('mp-leaderboard');
    const lbList = document.getElementById('mp-leaderboard-list');
    if (lbWrap && lbList) {
      if (this.isMultiplayer && !this.showroomMode) {
        lbWrap.classList.remove('hidden');
        lbList.innerHTML = standings
          .slice(0, 8)
          .map((r, i) => {
            const badge = r.finished ? formatTime(r.finishTimeSec) : `L${r.lap}`;
            return `
              <div class="flex items-center justify-between gap-2 px-2 py-1 rounded-lg ${r.isLocal ? 'bg-amber-500/25 border border-amber-400/40' : 'bg-white/[0.03]'} text-[11px]">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="font-mono-race font-black w-4 ${i === 0 ? 'text-amber-300' : 'text-slate-400'}">${i + 1}</span>
                  <span class="w-2 h-2 rounded-full shrink-0" style="background:${r.colorHex}"></span>
                  <span class="font-bold truncate ${r.isLocal ? 'text-amber-200' : 'text-slate-100'}">${r.name}</span>
                </div>
                <span class="font-mono-race text-[10px] text-cyan-300 shrink-0">${badge}</span>
              </div>
            `;
          })
          .join('');
      } else {
        lbWrap.classList.add('hidden');
      }
    }

    if (s.started && !s.finished) {
      const elapsed = (performance.now() - s.lapStartTime) / 1000;
      setEl('hud-time', formatTime(elapsed));
    }
    if (isFinite(s.bestLap)) {
      setEl('hud-best', 'BEST ' + formatTime(s.bestLap));
    }

    if (cpHud) {
      const timerEl = document.getElementById('hud-cp-timer');
      if (timerEl) {
        if (cpHud.mode === 'time-attack') {
          timerEl.textContent = cpHud.timeRemaining.toFixed(1) + 's';
          timerEl.className = cpHud.timeRemaining < 7.0
            ? 'font-mono-race text-2xl sm:text-3xl font-black text-rose-400 leading-none animate-pulse'
            : cpHud.timeRemaining < 14.0
              ? 'font-mono-race text-2xl sm:text-3xl font-black text-amber-300 leading-none'
              : 'font-mono-race text-2xl sm:text-3xl font-black text-white leading-none';
        } else {
          const totalSec = s.started ? (performance.now() - s.raceStartTime) / 1000 : 0;
          timerEl.textContent = formatTime(totalSec);
          timerEl.className = 'font-mono-race text-2xl sm:text-3xl font-black text-amber-300 leading-none';
        }
      }
      setEl('hud-cp-progress', `CP ${cpHud.activeGateIndex}/${cpHud.totalGates}`);
      setEl('hud-cp-name', `${cpHud.activeGateName} · ${cpHud.distMeters}m`);

      const bonusEl = document.getElementById('hud-cp-bonus');
      if (bonusEl) {
        if (cpHud.bonusFlashTimer > 0 && cpHud.mode === 'time-attack') {
          bonusEl.textContent = `+${cpHud.lastBonusSec}s`;
          bonusEl.style.opacity = String(Math.min(1, cpHud.bonusFlashTimer * 1.2));
        } else {
          bonusEl.style.opacity = '0';
        }
      }
    }

    const aeroEl = document.getElementById('hud-aero-badge');
    if (aeroEl) {
      aeroEl.textContent = s.aeroState || 'AERO AUTO';
      aeroEl.className =
        s.aeroState === 'AIRBRAKE'
          ? 'font-mono-race text-[10px] font-black px-2 py-0.5 rounded bg-rose-500/25 text-rose-300 border border-rose-400/50'
          : s.aeroState === 'DRS OPEN' || s.aeroState === 'DRS FLAP'
            ? 'font-mono-race text-[10px] font-black px-2 py-0.5 rounded bg-cyan-500/25 text-cyan-200 border border-cyan-400/50'
            : s.aeroState === 'POWER-SLIDE'
              ? 'font-mono-race text-[10px] font-black px-2 py-0.5 rounded bg-amber-500/25 text-amber-200 border border-amber-400/50'
              : 'font-mono-race text-[10px] font-bold px-2 py-0.5 rounded bg-white/10 text-slate-200 border border-white/15';
    }

    const driftEl = document.getElementById('hud-drift-badge');
    if (driftEl) {
      if (s.driftDeg >= 4) {
        driftEl.textContent = `DRIFT ${s.driftDeg}°`;
        driftEl.classList.remove('opacity-0');
      } else {
        driftEl.classList.add('opacity-0');
      }
    }

    const rpmPct = Math.min(100, Math.max(8, ((s.rpm - 1200) / 7800) * 100));
    const rpmBar = document.getElementById('hud-rpm-bar');
    if (rpmBar) rpmBar.style.width = rpmPct + '%';

    const nitroBar = document.getElementById('hud-nitro-bar');
    if (nitroBar) nitroBar.style.width = Math.round(s.nitroCharge * 100) + '%';

    const leds = document.querySelectorAll('#shift-leds .shift-led');
    leds.forEach((el, i) => {
      const th = 30 + i * 8.6;
      el.className = 'shift-led';
      if (s.nitroActive) el.classList.add('on-b');
      else if (rpmPct >= th) el.classList.add(i < 3 ? 'on-g' : (i < 6 ? 'on-y' : 'on-r'));
    });

    const gasEl = document.getElementById('hud-gas-bar');
    if (gasEl) gasEl.style.width = Math.round(s.throttleAxis * 100) + '%';
    const brkEl = document.getElementById('hud-brake-bar');
    if (brkEl) brkEl.style.width = Math.round(s.brakeAxis * 100) + '%';

    const steerDot = document.getElementById('hud-steer-dot');
    if (steerDot) steerDot.style.left = `calc(${50 + s.steerAngle * 44}% - 6px)`;
    const deg = Math.round(s.steerAngle * 45);
    setEl('hud-steer-deg', `${deg > 0 ? '+' : ''}${deg}°`);

    this._drawMinimap();

    const now = performance.now();
    if (now - this._lastTelemetryAt > 66 || s.collisionEvent) {
      this._lastTelemetryAt = now;
      if (this.onTelemetry) {
        this.onTelemetry({
          speed: kmh,
          gear: s.gear,
          pos: rank,
          totalRacers: standings.length,
          lap: s.lap,
          rpmPct: Math.round(rpmPct),
          nitroCharge: Number(s.nitroCharge.toFixed(2)),
          throttlePct: Math.round(s.throttleAxis * 100),
          brakePct: Math.round(s.brakeAxis * 100),
          rumble: (s.onCurb || s.offTrack) && kmh > 25,
          collision: s.collisionEvent
        });
      }
    }
  }

  _drawMinimap() {
    const canvas = document.getElementById('minimap-canvas');
    if (!canvas || !this.track) return;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const b = this.track.bounds;
    const pad = 16;
    const spanX = Math.max(1, b.maxX - b.minX);
    const spanZ = Math.max(1, b.maxZ - b.minZ);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const offX = (w - spanX * scale) * 0.5 + 4;
    const offY = (h - spanZ * scale) * 0.5;

    const mapX = x => (x - b.minX) * scale + offX;
    const mapY = z => (z - b.minZ) * scale + offY;

    const shoreX = mapX(-15);
    const oceanGrad = ctx.createLinearGradient(0, 0, shoreX, 0);
    oceanGrad.addColorStop(0, 'rgba(8, 145, 178, 0.32)');
    oceanGrad.addColorStop(1, 'rgba(34, 211, 238, 0.14)');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, Math.max(8, shoreX), h);

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.48)';
    ctx.lineWidth = 4.4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < TRACK_SAMPLES; i += 4) {
      const p = this.track.points[i];
      if (i === 0) ctx.moveTo(mapX(p.x), mapY(p.z));
      else ctx.lineTo(mapX(p.x), mapY(p.z));
    }
    ctx.closePath();
    ctx.stroke();

    if (this.checkpointMgr && this.checkpointMgr.gates[this.checkpointMgr.activeIdx]) {
      const cg = this.checkpointMgr.gates[this.checkpointMgr.activeIdx].pos;
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(mapX(cg.x), mapY(cg.z), 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (this.trafficEnabled) {
      ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
      this.trafficCars.forEach(tc => {
        ctx.beginPath();
        ctx.arc(mapX(tc.mesh.position.x), mapY(tc.mesh.position.z), 2.0, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    if (!this.isMultiplayer || this.aiEnabled) {
      this.aiCars.forEach(ai => {
        ctx.fillStyle = ai.colorHex;
        ctx.beginPath();
        ctx.arc(mapX(ai.mesh.position.x), mapY(ai.mesh.position.z), 3.0, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Remote Multiplayer Friends on Minimap (ringed dots!)
    this.remotePlayers.forEach(rp => {
      const rx = mapX(rp.mesh.position.x);
      const ry = mapY(rp.mesh.position.z);
      ctx.fillStyle = rp.colorHex;
      ctx.beginPath();
      ctx.arc(rx, ry, 4.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    });

    const px = mapX(this.state.pos.x);
    const py = mapY(this.state.pos.z);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(px, py, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  _showFinishModal(totalSec, isExpired = false) {
    const standings = this.getSortedStandings();
    const myIdx = standings.findIndex(e => e.isLocal);
    const rank = myIdx >= 0 ? myIdx + 1 : 1;

    const titleEl = document.getElementById('finish-title');
    const rankEl = document.getElementById('finish-rank-text');
    const totalEl = document.getElementById('finish-total-time');
    const bestEl = document.getElementById('finish-best-lap');
    const cpEl = document.getElementById('finish-cp-cleared');
    const tableEl = document.getElementById('finish-standings-list');

    if (titleEl) {
      titleEl.textContent = isExpired ? 'TIME EXPIRED' : 'RIVIERA CHECKERED FLAG';
    }
    if (rankEl) {
      rankEl.textContent = isExpired
        ? `체크포인트 ${this.checkpointMgr ? this.checkpointMgr.clearedCount : 0}개 돌파!`
        : `${standings.length}명 중 ${rank}위로 완주!`;
    }
    if (totalEl) totalEl.textContent = formatTime(totalSec);
    if (bestEl) bestEl.textContent = isFinite(this.state.bestLap) ? formatTime(this.state.bestLap) : formatTime(totalSec);
    if (cpEl && this.checkpointMgr) {
      cpEl.textContent = `${this.checkpointMgr.clearedCount} GATES`;
    }

    if (tableEl) {
      tableEl.innerHTML = standings
        .slice(0, 8)
        .map((r, idx) => {
          const statusTxt = r.finished ? formatTime(r.finishTimeSec) : `LAP ${r.lap}`;
          return `
            <div class="flex items-center justify-between px-3 py-1.5 rounded-xl ${r.isLocal ? 'bg-amber-500/20 border border-amber-400/40' : 'bg-slate-900/65 border border-white/5'} text-xs">
              <div class="flex items-center gap-2 min-w-0">
                <span class="font-mono-race font-black w-5 ${idx === 0 ? 'text-amber-300' : 'text-slate-400'}">#${idx + 1}</span>
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${r.colorHex}"></span>
                <span class="font-bold truncate ${r.isLocal ? 'text-amber-200' : 'text-white'}">${r.name}</span>
              </div>
              <span class="font-mono-race text-[11px] text-cyan-300 shrink-0">${statusTxt}</span>
            </div>
          `;
        })
        .join('');
    }

    const modal = document.getElementById('finish-modal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  }
}
