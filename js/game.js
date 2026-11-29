import * as THREE from 'three';
import { createSkyTexture } from './textures.js';
import { createTrackData, buildTrackScenery, TRACK_HALF_WIDTH, TRACK_SAMPLES } from './track.js';
import { buildPlayerCockpit } from './cockpit.js';
import { createAICars, ParticleSystem } from './cars.js';

export function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '00:00.0';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const d = Math.floor((sec * 10) % 10);
  return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + d;
}

const LIGHTING_THEMES = {
  sunset: {
    label: '노을 GP',
    fogColor: 0x1e293b,
    fogDensity: 0.0012,
    hemiSky: 0x93c5fd,
    hemiGround: 0x1e293b,
    hemiInt: 0.9,
    sunColor: 0xffedd5,
    sunInt: 2.2,
    sunOffset: new THREE.Vector3(90, 85, -120),
    exposure: 1.12,
    isNight: false
  },
  day: {
    label: '주간 GP',
    fogColor: 0x93c5fd,
    fogDensity: 0.00085,
    hemiSky: 0xe0f2fe,
    hemiGround: 0x334155,
    hemiInt: 1.1,
    sunColor: 0xffffff,
    sunInt: 2.5,
    sunOffset: new THREE.Vector3(70, 150, -60),
    exposure: 1.08,
    isNight: false
  },
  night: {
    label: '야간 GP',
    fogColor: 0x050816,
    fogDensity: 0.0022,
    hemiSky: 0x312e81,
    hemiGround: 0x090d16,
    hemiInt: 0.55,
    sunColor: 0x93c5fd,
    sunInt: 0.5,
    sunOffset: new THREE.Vector3(-80, 110, 90),
    exposure: 1.25,
    isNight: true
  }
};

export class RacingGame {
  constructor({ sound, onTelemetry, onToast }) {
    this.sound = sound;
    this.onTelemetry = onTelemetry;
    this.onToast = onToast;

    this.scene = null;
    this.camera = null;
    this.renderer = null;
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
    this.particles = null;

    this.themeKeys = ['sunset', 'day', 'night'];
    this.themeIndex = 0;

    this.remoteInput = {
      connected: false,
      steer: 0,
      accel: false,
      brake: false,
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
      countdown: 0,
      lap: 1,
      maxLaps: 3,
      lapStartTime: 0,
      raceStartTime: 0,
      bestLap: Infinity,
      cameraMode: 0, // 0: 1st-Person Cockpit, 1: Hood, 2: Chase
      pos: new THREE.Vector3(),
      heading: 0,
      pitch: 0,
      speed: 0,       // m/s (max ~85 m/s = 306 km/h, ~95 m/s with nitro)
      steerAngle: 0,
      lateralSlip: 0,
      trackT: 0,
      lastTrackT: 0,
      passedHalfway: false,
      totalProgress: 0,
      offTrack: false,
      onCurb: false,
      wrongWay: false,
      rpm: 1500,
      gear: 1,
      lastGear: 1,
      shiftAnim: 0,
      nitroCharge: 1.0,
      nitroActive: false,
      cameraShake: 0,
      accelPitch: 0,
      collisionEvent: false,
      slipstream: false
    };

    this._lastLightsCount = -1;
    this._lastTelemetryAt = 0;
    this._damageFlashTimer = 0;
    this._smokeAccum = 0;
    this._wrongWayCooldown = 0;
    this._paused = false;
  }

  init() {
    const wrap = document.getElementById('game-canvas-wrap');
    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(
      70,
      wrap.clientWidth / Math.max(1, wrap.clientHeight),
      0.08,
      1800
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(wrap.clientWidth, wrap.clientHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    wrap.appendChild(this.renderer.domElement);

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileEquirectangularShader();

    // Lights
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.9);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffedd5, 2.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 380;
    const d = 75;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunTarget = new THREE.Object3D();
    this.scene.add(this.sunLight, this.sunTarget);
    this.sunLight.target = this.sunTarget;

    // Sky Dome
    this.skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1350, 32, 24),
      new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false })
    );
    this.scene.add(this.skyMesh);

    // Build World, Cockpit, AI, Particles
    this.track = createTrackData();
    this.trackAssets = buildTrackScenery(this.scene, this.track);
    this.cockpit = buildPlayerCockpit(this.scene);
    this.aiCars = createAICars(this.scene);
    this.particles = new ParticleSystem(this.scene, 140);

    this.applyTheme(this.themeKeys[this.themeIndex]);
    this.resetRace(false);

    window.addEventListener('resize', () => this.onResize());
  }

  applyTheme(themeKey) {
    const cfg = LIGHTING_THEMES[themeKey] || LIGHTING_THEMES.sunset;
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

    // Generate PBR reflection environment map from sky dome!
    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmremGenerator.fromEquirectangular(skyTex);
    this.scene.environment = this.envRT.texture;

    if (this.cockpit) this.cockpit.setNightMode(cfg.isNight);
    if (this.trackAssets) {
      this.trackAssets.floodlightBulbs.forEach(mat => {
        mat.color.setHex(cfg.isNight ? 0xffffff : 0xcbd5e1);
      });
      this.trackAssets.neonStrips.forEach(mat => {
        mat.opacity = cfg.isNight ? 0.85 : 0.14;
      });
    }

    const lbl = document.getElementById('theme-label');
    if (lbl) lbl.textContent = cfg.label;
  }

  cycleTheme() {
    this.themeIndex = (this.themeIndex + 1) % this.themeKeys.length;
    const key = this.themeKeys[this.themeIndex];
    this.applyTheme(key);
    if (this.onToast) this.onToast(`트랙 시간대: ${LIGHTING_THEMES[key].label}`);
  }

  toggleCamera() {
    this.state.cameraMode = (this.state.cameraMode + 1) % 3;
    const labels = ['1인칭 운전석', '보닛 시점', '3인칭 시점'];
    const el = document.getElementById('camera-label');
    if (el) el.textContent = labels[this.state.cameraMode];
    if (this.onToast) this.onToast(`시점 전환: ${labels[this.state.cameraMode]}`);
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
  }

  applyRemoteInput(data) {
    this.remoteInput.connected = true;
    this.remoteInput.steer = Math.max(-1, Math.min(1, Number(data.steer) || 0));
    this.remoteInput.accel = Boolean(data.accel);
    this.remoteInput.brake = Boolean(data.brake);
    this.remoteInput.nitro = Boolean(data.nitro);
    this.remoteInput.lastPacketAt = Date.now();

    if (data.action === 'camera') {
      this.toggleCamera();
    } else if (data.action === 'restart') {
      this.sound.init();
      this.resetRace(true);
    }
  }

  clearRemoteConnection() {
    this.remoteInput.connected = false;
    this.remoteInput.steer = 0;
    this.remoteInput.accel = false;
    this.remoteInput.brake = false;
    this.remoteInput.nitro = false;
  }

  resetRace(startCountdown = true) {
    // Position player right behind start line facing forward
    const startIdx = TRACK_SAMPLES - 3;
    const startP = this.track.points[startIdx];
    const startT = this.track.tangents[startIdx];

    const s = this.state;
    s.pos.copy(startP);
    s.heading = Math.atan2(-startT.x, -startT.z);
    s.pitch = 0;
    s.speed = 0;
    s.steerAngle = 0;
    s.lateralSlip = 0;
    s.trackT = startIdx / TRACK_SAMPLES;
    s.lastTrackT = s.trackT;
    s.passedHalfway = false;
    s.lap = 1;
    s.totalProgress = 0;
    s.finished = false;
    s.rpm = 1600;
    s.gear = 1;
    s.lastGear = 1;
    s.nitroCharge = 1.0;
    s.nitroActive = false;
    s.cameraShake = 0;
    s.accelPitch = 0;
    s.wrongWay = false;

    this.aiCars.forEach(ai => {
      ai.t = ai.startT;
      ai.currentSpeed = 0;
      ai.laneOffset = ai.baseLane;
      ai.targetLane = ai.baseLane;
      ai.lap = 1;
      ai.totalProgress = ai.t;
      ai.braking = false;
    });

    const finishModal = document.getElementById('finish-modal');
    if (finishModal) {
      finishModal.classList.add('hidden');
      finishModal.classList.remove('flex');
    }

    this._setStartLights(0, false);
    this._lastLightsCount = -1;

    if (startCountdown) {
      s.started = false;
      s.countdown = 3.5;
    } else {
      s.started = false;
      s.countdown = 0;
      const overlay = document.getElementById('start-lights-overlay');
      if (overlay) overlay.classList.add('hidden');
    }

    this._updateAICars(0.016);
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

    // Also illuminate 3D F1 gantry lights on track!
    if (this.trackAssets && this.trackAssets.gantryLights) {
      this.trackAssets.gantryLights.forEach((mat, i) => {
        if (isGo) mat.color.setHex(0x22c55e);
        else if (i < redCount) mat.color.setHex(0xef4444);
        else mat.color.setHex(0x1f2937);
      });
    }
  }

  _findNearestTrackInfo(pos, hintT) {
    const centerIdx = Math.floor((((hintT % 1) + 1) % 1) * TRACK_SAMPLES);
    let bestIdx = centerIdx;
    let bestDistSq = Infinity;
    for (let d = -32; d <= 32; d++) {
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
    this._updatePhysics(dt);
    this.particles.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  _updatePhysics(dt) {
    const s = this.state;
    s.collisionEvent = false;

    // F1 5-Red-Light Countdown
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

    // Merge Smartphone Gyro Input + Keyboard Input
    const useRemote = this.remoteInput.connected && (Date.now() - this.remoteInput.lastPacketAt < 2500);
    let targetSteer = 0;
    if (useRemote) targetSteer = this.remoteInput.steer;
    if (this.keyInput.left) targetSteer = -1;
    if (this.keyInput.right) targetSteer = 1;

    const gasPressed = (useRemote && this.remoteInput.accel) || this.keyInput.accel;
    const brakePressed = (useRemote && this.remoteInput.brake) || this.keyInput.brake;
    const nitroWant = (useRemote && this.remoteInput.nitro) || this.keyInput.nitro;

    // Smooth steering (faster tracking for gyro wheel)
    const steerSmooth = useRemote ? 18 : 9.0;
    s.steerAngle += (targetSteer - s.steerAngle) * Math.min(1, dt * steerSmooth);

    // DRS / Nitro Boost logic
    if (s.started && !s.finished && nitroWant && gasPressed && s.nitroCharge > 0.04) {
      s.nitroActive = true;
      s.nitroCharge = Math.max(0, s.nitroCharge - dt * 0.34);
    } else {
      s.nitroActive = false;
      // Slowly regenerate boost via braking / slipstream / time
      const regen = brakePressed ? 0.12 : (s.slipstream ? 0.14 : 0.045);
      s.nitroCharge = Math.min(1, s.nitroCharge + dt * regen);
    }

    // Driving Physics
    const prevSpeed = s.speed;
    if (s.started && !s.finished) {
      const boostAdd = s.nitroActive ? 14 : (s.slipstream ? 4.5 : 0);
      const maxSpeed = (s.offTrack ? 38 : 83.5) + boostAdd; // ~300 km/h normal, ~350 km/h boost
      const accelRate = (s.offTrack ? 12.5 : 26.5) + (s.nitroActive ? 14 : 0);
      const brakeRate = 48;

      if (gasPressed) {
        const speedFactor = 1 - Math.max(0, s.speed / maxSpeed) * 0.52;
        s.speed += accelRate * speedFactor * dt;
      } else if (brakePressed) {
        if (s.speed > 1.5) s.speed -= brakeRate * dt;
        else s.speed = Math.max(-16, s.speed - 16 * dt);
      } else {
        // Aerodynamic drag + engine braking
        s.speed *= Math.pow(0.84, dt);
        if (Math.abs(s.speed) < 0.12) s.speed = 0;
      }

      // Off-track gravel slowdown
      if (s.offTrack && s.speed > 36) {
        s.speed -= 30 * dt;
      }
      s.speed = Math.max(-16, Math.min(maxSpeed, s.speed));

      // Speed-sensitive grip & slight realistic drift slip
      const absSpd = Math.abs(s.speed);
      const turnGrip = Math.min(1, absSpd / 9.5) * (1.68 - Math.min(0.74, absSpd / 118));
      const dirSign = s.speed >= 0 ? 1 : -1;
      s.heading -= s.steerAngle * turnGrip * dt * dirSign;

      // Subtle lateral cornering drift feel
      const targetSlip = s.steerAngle * Math.max(0, (absSpd - 32) / 55) * 0.18;
      s.lateralSlip += (targetSlip - s.lateralSlip) * Math.min(1, dt * 6);

      // Move car
      const moveHeading = s.heading + s.lateralSlip;
      s.pos.x += -Math.sin(moveHeading) * s.speed * dt;
      s.pos.z += -Math.cos(moveHeading) * s.speed * dt;
    }

    // Acceleration / braking cockpit pitch impulse
    const accelDelta = (s.speed - prevSpeed) / Math.max(0.001, dt);
    const targetAccelPitch = Math.max(-0.04, Math.min(0.035, accelDelta * 0.0011));
    s.accelPitch += (targetAccelPitch - s.accelPitch) * Math.min(1, dt * 8);

    // Track Surface Elevation, Curbs, Guardrails & Wrong-Way Detection
    const info = this._findNearestTrackInfo(s.pos, s.trackT);
    s.pos.y += (info.point.y - s.pos.y) * Math.min(1, dt * 16);

    // Track slope pitch along car's heading
    const carForward = new THREE.Vector3(-Math.sin(s.heading), 0, -Math.cos(s.heading));
    const slopeSign = carForward.dot(info.tangent);
    const targetSlopePitch = Math.asin(Math.max(-0.35, Math.min(0.35, info.tangent.y))) * Math.sign(slopeSign || 1);
    s.pitch += (targetSlopePitch - s.pitch) * Math.min(1, dt * 8);

    // Wrong-way check
    s.wrongWay = s.started && s.speed > 5 && slopeSign < -0.35;
    if (s.wrongWay) {
      this._wrongWayCooldown -= dt;
      if (this._wrongWayCooldown <= 0) {
        if (this.onToast) this.onToast('역주행 중입니다! 핸들을 돌려 방향을 맞추세요');
        this._wrongWayCooldown = 2.0;
      }
    }

    // Curb & Off-track detection
    const absLat = Math.abs(info.lateral);
    s.onCurb = absLat > TRACK_HALF_WIDTH - 0.35 && absLat <= TRACK_HALF_WIDTH + 1.5;
    s.offTrack = absLat > TRACK_HALF_WIDTH + 1.25;

    // Guardrail Collision Clamp + Sparks!
    const maxLat = TRACK_HALF_WIDTH + 3.6;
    if (absLat > maxLat) {
      const sign = Math.sign(info.lateral);
      s.pos.copy(info.point).addScaledVector(info.right, sign * maxLat);
      if (Math.abs(s.speed) > 12) {
        s.cameraShake = Math.max(s.cameraShake, 0.28);
        s.collisionEvent = true;
        this._triggerDamageFlash();
        this.sound.collisionThud(Math.min(1, Math.abs(s.speed) / 70));
        // Emit metallic sparks
        for (let k = 0; k < 5; k++) {
          this.particles.emit({
            pos: s.pos.clone().addScaledVector(info.right, sign * 0.9).add(new THREE.Vector3(0, 0.55, 0)),
            vel: new THREE.Vector3((Math.random() - 0.5) * 8, 2 + Math.random() * 5, (Math.random() - 0.5) * 8),
            color: 0xfacc15,
            size: 0.14,
            life: 0.32,
            growRate: -0.2,
            gravity: -14
          });
        }
      }
      s.speed *= 0.80;
    }

    // Lap Counting
    if (info.t > 0.42 && info.t < 0.62) s.passedHalfway = true;
    if (s.lastTrackT > 0.86 && info.t < 0.14 && s.passedHalfway) {
      const now = performance.now();
      const lapSec = (now - s.lapStartTime) / 1000;
      if (lapSec < s.bestLap) s.bestLap = lapSec;
      s.lapStartTime = now;
      s.passedHalfway = false;

      if (s.lap >= s.maxLaps) {
        s.finished = true;
        this.sound.beep(1020, 0.5);
        this._showFinishModal((now - s.raceStartTime) / 1000);
      } else {
        s.lap += 1;
        this.sound.beep(780, 0.22);
        if (this.onToast) this.onToast(`LAP ${s.lap} / ${s.maxLaps}  (${formatTime(lapSec)})`);
      }
    }
    s.lastTrackT = s.trackT;
    s.trackT = info.t;
    s.totalProgress = (s.lap - 1) + (s.trackT > 0.92 && !s.passedHalfway ? s.trackT - 1 : s.trackT);

    // Gear & RPM Calculation
    const kmh = Math.abs(s.speed) * 3.6;
    const gearThresholds = [0, 56, 104, 152, 202, 252, 360];
    let g = 1;
    for (let i = 1; i <= 6; i++) {
      if (kmh >= gearThresholds[i - 1]) g = i;
    }
    s.gear = s.speed < -0.5 ? 'R' : g;
    if (s.gear !== s.lastGear) {
      s.shiftAnim = 0.22;
      s.lastGear = s.gear;
    }
    s.shiftAnim = Math.max(0, s.shiftAnim - dt);

    const gLow = gearThresholds[g - 1];
    const gHigh = gearThresholds[g];
    const gFrac = Math.min(1, Math.max(0, (kmh - gLow) / Math.max(1, gHigh - gLow)));
    s.rpm = 1450 + gFrac * 7100 + (gasPressed ? 350 : 0) + (s.nitroActive ? 450 : 0);

    // Update AI Cars + Car-to-Car Collisions + Slipstream Check
    this._updateAICars(dt);

    // Tire Smoke & Gravel Dust Particles
    this._smokeAccum += dt;
    const slipAmount = Math.abs(s.steerAngle) * Math.max(0, (kmh - 85) / 135) + (brakePressed && kmh > 90 ? 0.45 : 0);
    if (this._smokeAccum > 0.045) {
      this._smokeAccum = 0;
      const rearWorld = new THREE.Vector3(0, 0.25, 1.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.heading).add(s.pos);
      if (s.offTrack && kmh > 25) {
        this.particles.emit({
          pos: rearWorld,
          vel: new THREE.Vector3((Math.random() - 0.5) * 3, 1.5 + Math.random() * 1.5, (Math.random() - 0.5) * 3),
          color: 0xa8a29e,
          size: 0.35,
          life: 0.55,
          growRate: 2.2,
          gravity: -1.5
        });
      } else if (slipAmount > 0.42) {
        this.particles.emit({
          pos: rearWorld,
          vel: new THREE.Vector3((Math.random() - 0.5) * 2, 0.9, (Math.random() - 0.5) * 2),
          color: 0xe2e8f0,
          size: 0.28,
          life: 0.48,
          growRate: 2.5
        });
      }
    }

    // Update Web Audio Engine
    this.sound.update({
      rpmRatio: Math.min(1, (s.rpm - 1200) / 7600),
      throttle: gasPressed,
      slip: slipAmount,
      kmh,
      onCurb: s.onCurb || s.offTrack,
      nitro: s.nitroActive,
      gear: s.gear
    });

    // Decay camera shake & damage flash
    s.cameraShake = Math.max(0, s.cameraShake - dt * 1.5);
    if (this._damageFlashTimer > 0) {
      this._damageFlashTimer = Math.max(0, this._damageFlashTimer - dt);
      const df = document.getElementById('damage-flash');
      if (df) df.style.opacity = String(this._damageFlashTimer * 2.5);
    }

    // Update Visuals & HUD
    this._updatePlayerMeshAndCamera(dt, gasPressed, brakePressed);
    this._updateHUD(gasPressed, brakePressed);
  }

  _updateAICars(dt) {
    const s = this.state;
    s.slipstream = false;
    const up = new THREE.Vector3(0, 1, 0);

    this.aiCars.forEach((ai, idxAi) => {
      if (s.started) {
        const idx = Math.floor(ai.t * TRACK_SAMPLES) % TRACK_SAMPLES;
        const lookAhead = (idx + 12) % TRACK_SAMPLES;
        const dot = this.track.tangents[idx].dot(this.track.tangents[lookAhead]);
        const cornerFactor = Math.max(0.56, dot);

        // Gentle rubber-banding so races stay competitive and exciting
        const gap = s.totalProgress - ai.totalProgress;
        const rubberBand = Math.max(-6, Math.min(8, gap * 22));
        const targetSpd = (ai.baseSpeed + rubberBand) * cornerFactor;

        ai.braking = targetSpd < ai.currentSpeed - 3.5;
        ai.currentSpeed += (targetSpd - ai.currentSpeed) * Math.min(1, dt * 2.6);

        ai.t += (ai.currentSpeed * dt) / this.track.length;
        if (ai.t >= 1) {
          ai.t -= 1;
          ai.lap += 1;
        }
        ai.totalProgress = (ai.lap - 1) + ai.t;

        // Subtle lane weaving
        ai.laneOffset += (ai.targetLane - ai.laneOffset) * Math.min(1, dt * 1.5);
        if (Math.random() < dt * 0.18) {
          ai.targetLane = Math.max(-5.5, Math.min(5.5, ai.baseLane + (Math.random() - 0.5) * 3.8));
        }
      }

      const p = this.track.curve.getPointAt(ai.t % 1);
      const tan = this.track.curve.getTangentAt(ai.t % 1).normalize();
      const right = new THREE.Vector3().crossVectors(tan, up).normalize();
      ai.mesh.position.copy(p).addScaledVector(right, ai.laneOffset);
      ai.mesh.lookAt(ai.mesh.position.clone().sub(tan));

      // Rotate wheels & illuminate brake lights when slowing for corners!
      if (ai.mesh.userData.wheels) {
        const wRot = (ai.currentSpeed / 0.37) * dt;
        ai.mesh.userData.wheels.forEach(w => { w.rotation.x -= wRot; });
      }
      if (ai.mesh.userData.tailMat) {
        ai.mesh.userData.tailMat.color.setHex(ai.braking ? 0xff3b3b : 0x881111);
      }

      // Check Slipstream Draft & Car-to-Car Collision with Player
      if (s.started && !s.finished) {
        const diff = new THREE.Vector3().subVectors(ai.mesh.position, s.pos);
        const dist = diff.length();

        // Slipstream behind rival within 22m
        if (dist > 4.5 && dist < 24 && s.speed > 45) {
          const forward = new THREE.Vector3(-Math.sin(s.heading), 0, -Math.cos(s.heading));
          if (diff.clone().normalize().dot(forward) > 0.94) {
            s.slipstream = true;
          }
        }

        // Physical bump collision (bounding radius ~2.6m)
        if (dist < 2.85 && dist > 0.01) {
          const push = diff.normalize().multiplyScalar(-(2.85 - dist) * 0.65);
          s.pos.x += push.x;
          s.pos.z += push.z;
          s.speed *= 0.88;
          s.cameraShake = Math.max(s.cameraShake, 0.34);
          s.collisionEvent = true;
          this._triggerDamageFlash();
          this.sound.collisionThud(0.8);

          // Sparks between cars
          const mid = s.pos.clone().lerp(ai.mesh.position, 0.5);
          mid.y += 0.6;
          for (let k = 0; k < 6; k++) {
            this.particles.emit({
              pos: mid,
              vel: new THREE.Vector3((Math.random() - 0.5) * 9, 2 + Math.random() * 5, (Math.random() - 0.5) * 9),
              color: 0xfde047,
              size: 0.16,
              life: 0.35,
              growRate: -0.2,
              gravity: -15
            });
          }
          // Nudge AI slightly aside
          ai.targetLane = Math.max(-6, Math.min(6, ai.laneOffset + (idxAi % 2 === 0 ? 2 : -2)));
        }
      }
    });
  }

  _triggerDamageFlash() {
    this._damageFlashTimer = 0.25;
  }

  _updatePlayerMeshAndCamera(dt, gasPressed = false, brakePressed = false) {
    const s = this.state;
    const c = this.cockpit;
    if (!c) return;

    c.group.position.copy(s.pos);
    c.group.rotation.order = 'YXZ';
    c.group.rotation.y = s.heading;
    c.group.rotation.x = s.pitch + s.accelPitch;
    c.group.rotation.z = -s.steerAngle * 0.025 * Math.min(1, Math.abs(s.speed) / 40);
    c.group.updateMatrixWorld(true);

    // Move shadow-casting directional sun light with player for crisp shadows everywhere!
    const themeCfg = LIGHTING_THEMES[this.themeKeys[this.themeIndex]];
    this.sunLight.position.copy(s.pos).add(themeCfg.sunOffset);
    this.sunTarget.position.copy(s.pos);
    this.sunTarget.updateMatrixWorld();

    // Rotate 3D Cockpit Steering Wheel in real-time sync with Smartphone Gyro!
    c.steeringWheel.rotation.z = -s.steerAngle * 2.15;

    // Animate paddle shifters on gear change
    const paddlePull = s.shiftAnim > 0 ? 0.18 : 0;
    c.paddleR.rotation.y = -paddlePull;

    // Player wheels spin & brake lights glow
    const wSpin = (s.speed / 0.37) * dt;
    c.playerWheels.forEach(w => { w.rotation.x -= wSpin; });
    c.brakeLightMat.color.setHex(brakePressed ? 0xff2a2a : 0x7f1d1d);

    // Nitro / shift backfire exhaust flames!
    const flameIntensity = s.nitroActive ? 0.92 : (s.shiftAnim > 0.1 ? 0.7 : 0);
    c.exhaustMat.opacity = flameIntensity;
    c.exhaustMat.color.setHex(s.nitroActive ? 0x38bdf8 : 0xf97316);
    c.exhaustFlames.forEach(f => {
      f.scale.set(1, 0.7 + Math.random() * 0.7, 1);
    });

    // 3D Steering Wheel integrated Shift LEDs
    const rpmRatio = Math.min(1, Math.max(0, (s.rpm - 3000) / 5400));
    c.shiftLeds.forEach((led, i) => {
      const th = (i + 1) / c.shiftLeds.length;
      if (rpmRatio >= th) {
        led.material.color.setHex(i < 3 ? 0x22c55e : (i < 6 ? 0xeab308 : 0xef4444));
      } else {
        led.material.color.setHex(0x1e293b);
      }
    });

    // Dynamic FOV & Speed immersion
    const kmh = Math.abs(s.speed) * 3.6;
    const targetFov = 68 + Math.min(17, (kmh / 280) * 17) + (s.nitroActive ? 7 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6.5);
    this.camera.updateProjectionMatrix();

    // Vibration (curb rumble, off-track gravel, impact camera shake)
    const roadRumble = (s.offTrack ? 0.04 : (s.onCurb ? 0.024 : 0.0035)) * Math.min(1, kmh / 70);
    const bobY = Math.sin(performance.now() * 0.055) * roadRumble;
    const shakeX = (Math.random() - 0.5) * s.cameraShake * 0.35;
    const shakeY = (Math.random() - 0.5) * s.cameraShake * 0.35;

    if (s.cameraMode === 0) {
      // 1ST-PERSON COCKPIT VIEW (Driver's Eye with G-Force Lean & Apex Look!)
      const leanX = -s.steerAngle * 0.045 * Math.min(1, kmh / 120);
      const localCam = new THREE.Vector3(leanX + shakeX, 1.245 + bobY + shakeY, 0.23);
      const localLook = new THREE.Vector3(s.steerAngle * 1.45, 1.11, -16);
      this.camera.position.copy(localCam.applyMatrix4(c.group.matrixWorld));
      this.camera.lookAt(localLook.applyMatrix4(c.group.matrixWorld));
      this.camera.rotation.z += -s.steerAngle * 0.042 * Math.min(1, kmh / 140);
    } else if (s.cameraMode === 1) {
      // HOOD VIEW
      const localCam = new THREE.Vector3(shakeX, 1.18 + bobY + shakeY, -0.78);
      const localLook = new THREE.Vector3(s.steerAngle * 0.6, 1.0, -22);
      this.camera.position.copy(localCam.applyMatrix4(c.group.matrixWorld));
      this.camera.lookAt(localLook.applyMatrix4(c.group.matrixWorld));
    } else {
      // 3RD-PERSON CHASE VIEW
      const localCam = new THREE.Vector3(shakeX, 2.75 + shakeY, 6.45);
      const localLook = new THREE.Vector3(0, 1.05, -9);
      this.camera.position.copy(localCam.applyMatrix4(c.group.matrixWorld));
      this.camera.lookAt(localLook.applyMatrix4(c.group.matrixWorld));
    }

    // Update live 3D cockpit instrument cluster canvas
    c.updateDash({
      kmh: Math.round(kmh),
      gear: s.gear,
      rpm: s.rpm,
      throttle: gasPressed,
      brake: brakePressed,
      nitroCharge: s.nitroCharge,
      nitroActive: s.nitroActive,
      steerAngle: s.steerAngle,
      lap: s.lap,
      maxLaps: s.maxLaps
    });

    // Screen Vignette & Nitro Edge Glow
    const vig = document.getElementById('speed-vignette');
    if (vig) vig.style.opacity = String(0.24 + Math.min(0.6, kmh / 330));
    const nf = document.getElementById('nitro-flash');
    if (nf) nf.style.opacity = s.nitroActive ? '1' : '0';
  }

  _updateHUD(gasPressed, brakePressed) {
    const s = this.state;
    const kmh = Math.round(Math.abs(s.speed) * 3.6);

    const setEl = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };

    setEl('hud-speed', String(kmh));
    setEl('hud-gear', String(s.gear));
    setEl('hud-lap', String(s.lap));

    // Rank among 5 cars (Player + 4 AI)
    let rank = 1;
    this.aiCars.forEach(ai => {
      if (ai.totalProgress > s.totalProgress) rank++;
    });
    setEl('hud-pos', String(rank));

    if (s.started && !s.finished) {
      const elapsed = (performance.now() - s.lapStartTime) / 1000;
      setEl('hud-time', formatTime(elapsed));
    }
    if (isFinite(s.bestLap)) {
      setEl('hud-best', 'BEST ' + formatTime(s.bestLap));
    }

    // RPM & Shift LEDs
    const rpmPct = Math.min(100, Math.max(8, ((s.rpm - 1200) / 7600) * 100));
    const rpmBar = document.getElementById('hud-rpm-bar');
    if (rpmBar) rpmBar.style.width = rpmPct + '%';

    const nitroBar = document.getElementById('hud-nitro-bar');
    if (nitroBar) nitroBar.style.width = Math.round(s.nitroCharge * 100) + '%';

    const leds = document.querySelectorAll('#shift-leds .shift-led');
    leds.forEach((el, i) => {
      const th = 32 + i * 8.5;
      el.className = 'shift-led';
      if (s.nitroActive) el.classList.add('on-b');
      else if (rpmPct >= th) el.classList.add(i < 3 ? 'on-g' : (i < 6 ? 'on-y' : 'on-r'));
    });

    // Live Steering & Pedal bars
    const gasEl = document.getElementById('hud-gas-bar');
    if (gasEl) gasEl.style.width = gasPressed ? '100%' : '0%';
    const brkEl = document.getElementById('hud-brake-bar');
    if (brkEl) brkEl.style.width = brakePressed ? '100%' : '0%';
    const steerDot = document.getElementById('hud-steer-dot');
    if (steerDot) steerDot.style.left = `calc(${50 + s.steerAngle * 44}% - 6px)`;
    const deg = Math.round(s.steerAngle * 45);
    setEl('hud-steer-deg', `${deg > 0 ? '+' : ''}${deg}°`);

    this._drawMinimap();

    // Send live telemetry back to smartphone controller (15 Hz)
    const now = performance.now();
    if (now - this._lastTelemetryAt > 66 || s.collisionEvent) {
      this._lastTelemetryAt = now;
      if (this.onTelemetry) {
        this.onTelemetry({
          speed: kmh,
          gear: s.gear,
          pos: rank,
          lap: s.lap,
          rpmPct: Math.round(rpmPct),
          nitroCharge: Number(s.nitroCharge.toFixed(2)),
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
    const pad = 14;
    const spanX = Math.max(1, b.maxX - b.minX);
    const spanZ = Math.max(1, b.maxZ - b.minZ);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const offX = (w - spanX * scale) * 0.5;
    const offY = (h - spanZ * scale) * 0.5;

    const mapX = x => (x - b.minX) * scale + offX;
    const mapY = z => (z - b.minZ) * scale + offY;

    // Circuit track path
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < TRACK_SAMPLES; i += 4) {
      const p = this.track.points[i];
      if (i === 0) ctx.moveTo(mapX(p.x), mapY(p.z));
      else ctx.lineTo(mapX(p.x), mapY(p.z));
    }
    ctx.closePath();
    ctx.stroke();

    // Start/Finish tick
    const sp = this.track.points[0];
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mapX(sp.x) - 4, mapY(sp.z) - 2, 8, 4);

    // AI rival dots
    this.aiCars.forEach(ai => {
      ctx.fillStyle = ai.colorHex;
      ctx.beginPath();
      ctx.arc(mapX(ai.mesh.position.x), mapY(ai.mesh.position.z), 3.2, 0, Math.PI * 2);
      ctx.fill();
    });

    // Player glowing marker + heading pointer
    const px = mapX(this.state.pos.x);
    const py = mapY(this.state.pos.z);
    ctx.fillStyle = '#22d3ee';
    ctx.beginPath();
    ctx.arc(px, py, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  _showFinishModal(totalSec) {
    let rank = 1;
    this.aiCars.forEach(ai => {
      if (ai.totalProgress > this.state.totalProgress) rank++;
    });
    const rankEl = document.getElementById('finish-rank-text');
    const totalEl = document.getElementById('finish-total-time');
    const bestEl = document.getElementById('finish-best-lap');
    if (rankEl) rankEl.textContent = `${rank}위로 완주했습니다!`;
    if (totalEl) totalEl.textContent = formatTime(totalSec);
    if (bestEl) bestEl.textContent = isFinite(this.state.bestLap) ? formatTime(this.state.bestLap) : formatTime(totalSec);

    const modal = document.getElementById('finish-modal');
    if (modal) {
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }
  }
}
