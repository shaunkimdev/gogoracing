import * as THREE from 'three';
import { createSkyTexture } from './textures.js?v=2.5';
import { createTrackData, buildTrackScenery, TRACK_HALF_WIDTH, TRACK_SAMPLES } from './track.js?v=2.5';
import { buildPlayerCockpit } from './cockpit.js?v=2.5';
import { createAICars, ParticleSystem } from './cars.js?v=2.5';
import { CAR_CATALOG, getCarById } from './carCatalog.js?v=2.5';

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
    fogColor: 0x3b3536,
    fogDensity: 0.00095,
    hemiSky: 0x9eb4d6,
    hemiGround: 0x262422,
    hemiInt: 0.88,
    sunColor: 0xffd7ad,
    sunInt: 2.3,
    sunOffset: new THREE.Vector3(95, 72, -130),
    exposure: 1.08,
    isNight: false
  },
  day: {
    label: '주간 GP',
    fogColor: 0xc8d4df,
    fogDensity: 0.00072,
    hemiSky: 0xdbeafe,
    hemiGround: 0x3e423b,
    hemiInt: 1.05,
    sunColor: 0xfff9ee,
    sunInt: 2.45,
    sunOffset: new THREE.Vector3(75, 145, -65),
    exposure: 1.02,
    isNight: false
  },
  night: {
    label: '야간 GP',
    fogColor: 0x070a14,
    fogDensity: 0.0019,
    hemiSky: 0x2a3458,
    hemiGround: 0x080b12,
    hemiInt: 0.52,
    sunColor: 0x9cb8e8,
    sunInt: 0.45,
    sunOffset: new THREE.Vector3(-85, 110, 95),
    exposure: 1.18,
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

    this.selectedCar = CAR_CATALOG[0];
    this.themeKeys = ['sunset', 'day', 'night'];
    this.themeIndex = 0;
    this.qualityMode = 'high'; // 'high' | 'balanced'
    this.cornerAssist = true;  // Gentle racing cornering assist (toggleable!)
    this.showroomMode = true;  // Cinematic 3D orbit around selected car while in Start/Garage modal
    this._showroomAngle = 0.65;
    this._stoppedTimer = 0;

    this.remoteInput = {
      connected: false,
      steer: 0,
      accel: 0,      // Analog 0..1 (from forward phone tilt OR right pedal button)
      brake: 0,      // Analog 0..1 (from backward phone tilt OR left pedal button)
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
      speed: 0,
      // Smooth progressive analog axes [0..1] & smooth steering [-1..1]
      throttleAxis: 0,
      brakeAxis: 0,
      keySteerAxis: 0,
      steerAngle: 0,
      yawVel: 0,
      lateralSlip: 0,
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
      68,
      wrap.clientWidth / Math.max(1, wrap.clientHeight),
      0.08,
      1900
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

    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileEquirectangularShader();

    this.hemiLight = new THREE.HemisphereLight(0x9eb4d6, 0x262422, 0.88);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffd7ad, 2.3);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 360;
    const d = 70;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunTarget = new THREE.Object3D();
    this.scene.add(this.sunLight, this.sunTarget);
    this.sunLight.target = this.sunTarget;

    this.skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1400, 32, 24),
      new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false })
    );
    this.scene.add(this.skyMesh);

    this.track = createTrackData();
    this.trackAssets = buildTrackScenery(this.scene, this.track);
    this.particles = new ParticleSystem(this.scene, 120);

    this.selectCar(this.selectedCar.id, false);
    this.applyTheme(this.themeKeys[this.themeIndex]);
    this.resetRace(false);

    window.addEventListener('resize', () => this.onResize());
  }

  selectCar(carId, notify = true) {
    const spec = getCarById(carId);
    this.selectedCar = spec;
    this.sound.setCarProfile(spec.audio);

    if (this.cockpit) {
      this.cockpit.dispose();
    }
    this.cockpit = buildPlayerCockpit(this.scene, spec);

    const cfg = LIGHTING_THEMES[this.themeKeys[this.themeIndex]];
    this.cockpit.setNightMode(cfg.isNight);

    // Rebuild AI rivals using the OTHER 4 distinct cars from catalog!
    this.aiCars.forEach(ai => this.scene.remove(ai.mesh));
    this.aiCars = createAICars(this.scene, spec.id);

    const hudCarEl = document.getElementById('hud-car-name');
    if (hudCarEl) hudCarEl.textContent = spec.name;

    this._updateAICars(0.016);
    this._updatePlayerMeshAndCamera(0.016);

    if (notify && this.onToast) {
      this.onToast(`차량 선택: ${spec.name} (${spec.category})`);
    }
  }

  setShowroomMode(active) {
    this.showroomMode = active;
    if (this.cockpit) {
      this.cockpit.setCameraVisibility(this.state.cameraMode < 2, active);
    }
  }

  toggleQuality() {
    this.qualityMode = this.qualityMode === 'high' ? 'balanced' : 'high';
    const isHigh = this.qualityMode === 'high';
    this.renderer.setPixelRatio(isHigh ? Math.min(window.devicePixelRatio || 1, 1.75) : 1.0);
    this.renderer.shadowMap.enabled = isHigh;
    this.sunLight.castShadow = isHigh;
    if (this.particles) this.particles.setCap(isHigh ? 120 : 48);
    this.onResize();

    const lbl = document.getElementById('quality-label');
    if (lbl) lbl.textContent = isHigh ? '화질 높음' : '저사양 모드';
    if (this.onToast) {
      this.onToast(isHigh ? '그래픽: 고품질 모드 (그림자 ON)' : '그래픽: 저사양 최적화 모드 (60 FPS 우선)');
    }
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

    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmremGenerator.fromEquirectangular(skyTex);
    this.scene.environment = this.envRT.texture;

    if (this.cockpit) this.cockpit.setNightMode(cfg.isNight);
    if (this.trackAssets) {
      this.trackAssets.floodlightBulbs.forEach(mat => {
        mat.color.setHex(cfg.isNight ? 0xffffff : 0xb8c2d0);
      });
      this.trackAssets.neonStrips.forEach(mat => {
        mat.opacity = cfg.isNight ? 0.72 : 0.06;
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

  toggleCornerAssist() {
    this.cornerAssist = !this.cornerAssist;
    const lbl = document.getElementById('assist-label');
    if (lbl) lbl.textContent = this.cornerAssist ? '코너 어시스트 ON' : '코너 어시스트 OFF';
    if (this.onToast) {
      this.onToast(this.cornerAssist ? '코너 어시스트 ON (부드러운 코너 추적 지원)' : '코너 어시스트 OFF (수동 정밀 주행)');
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
    } else if (data.action === 'restart') {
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
    const startIdx = TRACK_SAMPLES - 3;
    const startP = this.track.points[startIdx];
    const startT = this.track.tangents[startIdx];

    const s = this.state;
    s.pos.copy(startP);
    s.heading = Math.atan2(-startT.x, -startT.z);
    s.pitch = 0;
    s.speed = 0;
    s.throttleAxis = 0;
    s.brakeAxis = 0;
    s.keySteerAxis = 0;
    s.steerAngle = 0;
    s.yawVel = 0;
    s.lateralSlip = 0;
    s.trackT = startIdx / TRACK_SAMPLES;
    s.lastTrackT = s.trackT;
    s.passedHalfway = false;
    s.lap = 1;
    s.totalProgress = 0;
    s.finished = false;
    s.rpm = 1450;
    s.gear = 1;
    s.lastGear = 1;
    s.nitroCharge = 1.0;
    s.nitroActive = false;
    s.cameraShake = 0;
    s.accelPitch = 0;
    s.wrongWay = false;
    this._stoppedTimer = 1.0;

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
      this.setShowroomMode(false);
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
    for (let d = -34; d <= 34; d++) {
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
    const p = this.selectedCar.physics;
    s.collisionEvent = false;

    // F1 5-Light Countdown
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

    // 1) Smooth Progressive Keyboard + Analog Smartphone Gyro Input Merging
    const useRemote = this.remoteInput.connected && (Date.now() - this.remoteInput.lastPacketAt < 2500);

    // Smooth keyboard steering ramp
    const keySteerTarget = (this.keyInput.right ? 1 : 0) - (this.keyInput.left ? 1 : 0);
    if (keySteerTarget !== 0) {
      s.keySteerAxis += Math.sign(keySteerTarget - s.keySteerAxis) * Math.min(Math.abs(keySteerTarget - s.keySteerAxis), dt * 3.8);
    } else {
      s.keySteerAxis += -Math.sign(s.keySteerAxis) * Math.min(Math.abs(s.keySteerAxis), dt * 5.8);
    }

    let targetSteer = useRemote ? this.remoteInput.steer : 0;
    if (this.keyInput.left || this.keyInput.right || Math.abs(s.keySteerAxis) > 0.01) {
      targetSteer = Math.abs(s.keySteerAxis) > Math.abs(targetSteer) ? s.keySteerAxis : targetSteer;
    }

    // Continuous analog target throttle [0..1] & brake [0..1] (forward/backward phone tilt OR pedal buttons OR keyboard)
    const targetThrottle = Math.max(this.keyInput.accel ? 1 : 0, useRemote ? this.remoteInput.accel : 0);
    const targetBrake = Math.max(this.keyInput.brake ? 1 : 0, useRemote ? this.remoteInput.brake : 0);
    const nitroWant = (useRemote && this.remoteInput.nitro) || this.keyInput.nitro;

    // 2) Velvety Smooth Analog Throttle & Brake Pedal Ramping (zero sudden lurch!)
    if (targetThrottle > s.throttleAxis) {
      s.throttleAxis = Math.min(targetThrottle, s.throttleAxis + dt * p.throttleRampUp);
    } else {
      s.throttleAxis = Math.max(targetThrottle, s.throttleAxis - dt * 2.6);
    }

    if (targetBrake > s.brakeAxis) {
      s.brakeAxis = Math.min(targetBrake, s.brakeAxis + dt * p.brakeRampUp);
    } else {
      s.brakeAxis = Math.max(targetBrake, s.brakeAxis - dt * 3.2);
    }

    // 3) Anti-wobble Damped Steering Follow (calm on straights, responsive in corners)
    const speedNorm = Math.min(1, Math.abs(s.speed) / p.maxSpeedMs);
    const steerFollowRate = (useRemote ? 5.6 : 5.2) * (1 - 0.25 * speedNorm);
    s.steerAngle += (targetSteer - s.steerAngle) * Math.min(1, dt * steerFollowRate);

    // DRS / Nitro Boost
    if (s.started && !s.finished && nitroWant && s.throttleAxis > 0.25 && s.nitroCharge > 0.04) {
      s.nitroActive = true;
      s.nitroCharge = Math.max(0, s.nitroCharge - dt * 0.28);
    } else {
      s.nitroActive = false;
      const regen = s.brakeAxis > 0.15 ? 0.10 : (s.slipstream ? 0.14 : 0.045);
      s.nitroCharge = Math.min(1, s.nitroCharge + dt * regen);
    }

    // Pre-fetch nearest track info so corner assist & surface grip can use it smoothly
    const preInfo = this._findNearestTrackInfo(s.pos, s.trackT);

    // 4) Smooth Realistic Acceleration, Progressive Braking, Reverse-on-Stop & Corner-Capable Steering
    const prevSpeed = s.speed;
    if (s.started && !s.finished) {
      const boostAdd = s.nitroActive ? p.nitroBonusMs : (s.slipstream ? 3.8 : 0);
      const topSpeed = (s.offTrack ? 36 : p.maxSpeedMs) + boostAdd;

      // Track how long car has been at rest so backward tilt cleanly enters Reverse (R)
      if (Math.abs(s.speed) < 0.45) {
        this._stoppedTimer = Math.min(1.0, this._stoppedTimer + dt);
      } else if (s.speed > 0.6) {
        this._stoppedTimer = 0;
      }

      // Forward Acceleration (or braking out of reverse)
      if (s.throttleAxis > 0.01) {
        if (s.speed < -0.15) {
          // Smoothly brake reverse to stop before accelerating forward
          s.speed = Math.min(0, s.speed + p.brakeDecel * s.throttleAxis * dt);
        } else {
          const spFrac = Math.max(0, Math.min(1, s.speed / topSpeed));
          const torqueCurve = 1.0 - 0.56 * Math.pow(spFrac, 1.1);
          const surfaceMult = s.offTrack ? 0.50 : 1.0;
          const nitroMult = s.nitroActive ? 1.32 : 1.0;
          s.speed += p.accelBase * surfaceMult * nitroMult * torqueCurve * s.throttleAxis * dt;
        }
      }

      // Progressive Smooth Braking while moving forward, OR Smooth Analog Reverse when stopped!
      if (s.brakeAxis > 0.01) {
        if (s.speed > 0.45) {
          s.speed = Math.max(0, s.speed - p.brakeDecel * s.brakeAxis * dt);
        } else if (this._stoppedTimer >= 0.18 || s.speed < -0.05) {
          // Stopped (or already reversing) + tilting phone back -> Smooth analog Reverse proportional to tilt!
          const maxRev = (p.maxReverseMs || 16) * s.brakeAxis;
          const revAccel = p.reverseAccel || 6.0;
          if (-s.speed < maxRev) {
            s.speed = Math.max(-maxRev, s.speed - revAccel * s.brakeAxis * dt);
          } else {
            // Gently coast down toward target proportional reverse speed
            s.speed += 3.5 * dt;
          }
        }
      }

      // Gentle realistic aerodynamic drag + smooth natural coasting
      const dragForce = p.aeroDrag * s.speed * Math.abs(s.speed);
      const rollingRes = (s.offTrack ? 4.2 : 0.55) * Math.sign(s.speed);
      const engineBrake = (s.throttleAxis < 0.04 && s.brakeAxis < 0.04 && Math.abs(s.speed) > 0.15)
        ? 0.95 * Math.sign(s.speed)
        : 0;

      // Subtle natural cornering tire scrub (prevents flying straight off tight bends when steering hard)
      const cornerScrub = s.speed > 26
        ? Math.abs(s.steerAngle) * Math.abs(s.steerAngle) * (s.speed - 22) * 0.085
        : 0;

      const decelTotal = (dragForce + rollingRes + engineBrake + cornerScrub) * dt;
      if (Math.abs(decelTotal) > Math.abs(s.speed) && s.throttleAxis < 0.04 && s.brakeAxis < 0.04) {
        s.speed = 0;
      } else {
        s.speed -= decelTotal;
      }

      if (s.offTrack && s.speed > 36) {
        s.speed -= 10 * dt;
      }
      s.speed = Math.max(-(p.maxReverseMs || 16), Math.min(topSpeed, s.speed));

      // Overdamped Rotational Chassis Inertia (eliminates left-right fishtail wobble!)
      const absSpd = Math.abs(s.speed);
      const lowSpeedRamp = Math.min(1, absSpd / 8.5);
      const spRatio = Math.min(1, absSpd / p.maxSpeedMs);
      const maxYaw = lowSpeedRamp * (p.lowSpeedYaw * (1 - spRatio * 0.72) + p.highSpeedYaw * (spRatio * 0.72));
      const dirSign = s.speed >= 0 ? 1 : -1;
      let targetYawVel = -s.steerAngle * maxYaw * dirSign;

      // Smooth Zero-Oscillation Corner Curvature Feedforward Assist (calm on straights, effortless in bends!)
      if (this.cornerAssist && s.speed > 9) {
        const curTan = this.track.tangents[preInfo.idx];
        const nextIdx = (preInfo.idx + 8) % TRACK_SAMPLES;
        const nextTan = this.track.tangents[nextIdx];
        const curH = Math.atan2(-curTan.x, -curTan.z);
        const nextH = Math.atan2(-nextTan.x, -nextTan.z);

        let curveDiff = nextH - curH;
        while (curveDiff > Math.PI) curveDiff -= Math.PI * 2;
        while (curveDiff < -Math.PI) curveDiff += Math.PI * 2;

        let angleErr = curH - s.heading;
        while (angleErr > Math.PI) angleErr -= Math.PI * 2;
        while (angleErr < -Math.PI) angleErr += Math.PI * 2;

        // Only assist when pointing forward along the circuit
        if (Math.abs(angleErr) < 1.15) {
          // Distance between idx and nextIdx along track
          const segDist = (8 / TRACK_SAMPLES) * this.track.length;
          // Road's actual angular turn rate at current speed (0 on straights -> zero wobble!)
          const roadYawRate = (curveDiff / Math.max(1, segDist)) * s.speed;
          const gentleAlign = Math.max(-0.45, Math.min(0.45, angleErr)) * 0.30;
          targetYawVel += roadYawRate * 0.48 + gentleAlign;
        }
      }

      // Smooth rotational inertia damping prevents rapid back-and-forth oscillation
      s.yawVel += (targetYawVel - s.yawVel) * Math.min(1, dt * 4.8);
      s.heading += s.yawVel * dt;

      // Subtle, planted drift slip
      const targetSlip = s.steerAngle * Math.max(0, (absSpd - 36) / 60) * p.driftFactor * 0.65;
      s.lateralSlip += (targetSlip - s.lateralSlip) * Math.min(1, dt * 4.5);

      const moveHeading = s.heading + s.lateralSlip;
      s.pos.x += -Math.sin(moveHeading) * s.speed * dt;
      s.pos.z += -Math.cos(moveHeading) * s.speed * dt;
    }

    // Subtle smooth acceleration/braking weight-transfer pitch
    const accelDelta = (s.speed - prevSpeed) / Math.max(0.001, dt);
    const targetAccelPitch = Math.max(-0.026, Math.min(0.024, accelDelta * 0.00095));
    s.accelPitch += (targetAccelPitch - s.accelPitch) * Math.min(1, dt * 6.5);

    // Track Surface Elevation, Curbs & Guardrail Collision
    const info = this._findNearestTrackInfo(s.pos, s.trackT);
    s.pos.y += (info.point.y - s.pos.y) * Math.min(1, dt * 14);

    const carForward = new THREE.Vector3(-Math.sin(s.heading), 0, -Math.cos(s.heading));
    const slopeSign = carForward.dot(info.tangent);
    const targetSlopePitch = Math.asin(Math.max(-0.35, Math.min(0.35, info.tangent.y))) * Math.sign(slopeSign || 1);
    s.pitch += (targetSlopePitch - s.pitch) * Math.min(1, dt * 7);

    s.wrongWay = s.started && s.speed > 5 && slopeSign < -0.35;
    if (s.wrongWay) {
      this._wrongWayCooldown -= dt;
      if (this._wrongWayCooldown <= 0) {
        if (this.onToast) this.onToast('역주행 중입니다! 핸들을 돌려 방향을 맞추세요');
        this._wrongWayCooldown = 2.0;
      }
    }

    const absLat = Math.abs(info.lateral);
    s.onCurb = absLat > TRACK_HALF_WIDTH - 0.35 && absLat <= TRACK_HALF_WIDTH + 1.5;
    s.offTrack = absLat > TRACK_HALF_WIDTH + 1.25;

    const maxLat = TRACK_HALF_WIDTH + 3.8;
    if (absLat > maxLat) {
      const sign = Math.sign(info.lateral);
      s.pos.copy(info.point).addScaledVector(info.right, sign * maxLat);
      if (Math.abs(s.speed) > 12) {
        s.cameraShake = Math.max(s.cameraShake, 0.24);
        s.collisionEvent = true;
        this._triggerDamageFlash();
        this.sound.collisionThud(Math.min(1, Math.abs(s.speed) / 70));
        for (let k = 0; k < 4; k++) {
          this.particles.emit({
            pos: s.pos.clone().addScaledVector(info.right, sign * 0.9).add(new THREE.Vector3(0, 0.55, 0)),
            vel: new THREE.Vector3((Math.random() - 0.5) * 7, 2 + Math.random() * 4, (Math.random() - 0.5) * 7),
            color: 0xfacc15,
            size: 0.13,
            life: 0.3,
            growRate: -0.2,
            gravity: -14
          });
        }
      }
      s.speed *= 0.84;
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

    // Gear & Smooth RPM Calculation
    const kmh = Math.abs(s.speed) * 3.6;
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
    const targetRpm = 1400 + gFrac * 7050 + s.throttleAxis * 380 + (s.nitroActive ? 450 : 0);
    s.rpm += (targetRpm - s.rpm) * Math.min(1, dt * 10);

    // Update AI Cars & Collisions
    this._updateAICars(dt);

    // Subtle Tire Smoke & Gravel Dust
    this._smokeAccum += dt;
    const slipAmount =
      Math.abs(s.steerAngle) * Math.max(0, (kmh - 90) / 135) * (1.2 - p.grip * 0.35) +
      (s.brakeAxis > 0.65 && kmh > 105 ? 0.38 : 0);

    if (this._smokeAccum > 0.055) {
      this._smokeAccum = 0;
      const rearWorld = new THREE.Vector3(0, 0.24, 1.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), s.heading).add(s.pos);
      if (s.offTrack && kmh > 25) {
        this.particles.emit({
          pos: rearWorld,
          vel: new THREE.Vector3((Math.random() - 0.5) * 2.5, 1.4 + Math.random() * 1.4, (Math.random() - 0.5) * 2.5),
          color: 0x9c968d,
          size: 0.32,
          life: 0.5,
          growRate: 2.0,
          gravity: -1.5
        });
      } else if (slipAmount > 0.44) {
        this.particles.emit({
          pos: rearWorld,
          vel: new THREE.Vector3((Math.random() - 0.5) * 1.8, 0.85, (Math.random() - 0.5) * 1.8),
          color: 0xdbe4ef,
          size: 0.26,
          life: 0.45,
          growRate: 2.3
        });
      }
    }

    // Update Audio
    this.sound.update({
      rpmRatio: Math.min(1, (s.rpm - 1200) / 7600),
      throttleAxis: s.throttleAxis,
      slip: slipAmount,
      kmh,
      onCurb: s.onCurb || s.offTrack,
      nitro: s.nitroActive,
      gear: s.gear
    });

    s.cameraShake = Math.max(0, s.cameraShake - dt * 1.6);
    if (this._damageFlashTimer > 0) {
      this._damageFlashTimer = Math.max(0, this._damageFlashTimer - dt);
      const df = document.getElementById('damage-flash');
      if (df) df.style.opacity = String(this._damageFlashTimer * 2.2);
    }

    this._updatePlayerMeshAndCamera(dt);
    this._updateHUD();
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
        const cornerFactor = Math.max(0.55, dot);

        const gap = s.totalProgress - ai.totalProgress;
        const rubberBand = Math.max(-5, Math.min(7, gap * 20));
        const targetSpd = (ai.baseSpeed + rubberBand) * cornerFactor;

        ai.braking = targetSpd < ai.currentSpeed - 3.0;
        ai.currentSpeed += (targetSpd - ai.currentSpeed) * Math.min(1, dt * 2.2);

        ai.t += (ai.currentSpeed * dt) / this.track.length;
        if (ai.t >= 1) {
          ai.t -= 1;
          ai.lap += 1;
        }
        ai.totalProgress = (ai.lap - 1) + ai.t;

        ai.laneOffset += (ai.targetLane - ai.laneOffset) * Math.min(1, dt * 1.4);
        if (Math.random() < dt * 0.16) {
          ai.targetLane = Math.max(-5.5, Math.min(5.5, ai.baseLane + (Math.random() - 0.5) * 3.6));
        }
      }

      const p = this.track.curve.getPointAt(ai.t % 1);
      const tan = this.track.curve.getTangentAt(ai.t % 1).normalize();
      const right = new THREE.Vector3().crossVectors(tan, up).normalize();
      ai.mesh.position.copy(p).addScaledVector(right, ai.laneOffset);
      ai.mesh.lookAt(ai.mesh.position.clone().sub(tan));

      if (ai.mesh.userData.wheels) {
        const wRot = (ai.currentSpeed / 0.37) * dt;
        ai.mesh.userData.wheels.forEach(w => { w.rotation.x -= wRot; });
      }
      if (ai.mesh.userData.tailMat) {
        ai.mesh.userData.tailMat.color.setHex(ai.braking ? 0xff3b3b : 0x7f1d1d);
      }

      if (s.started && !s.finished) {
        const diff = new THREE.Vector3().subVectors(ai.mesh.position, s.pos);
        const dist = diff.length();

        if (dist > 4.5 && dist < 24 && s.speed > 45) {
          const forward = new THREE.Vector3(-Math.sin(s.heading), 0, -Math.cos(s.heading));
          if (diff.clone().normalize().dot(forward) > 0.94) {
            s.slipstream = true;
          }
        }

        if (dist < 2.8 && dist > 0.01) {
          const push = diff.normalize().multiplyScalar(-(2.8 - dist) * 0.62);
          s.pos.x += push.x;
          s.pos.z += push.z;
          s.speed *= 0.89;
          s.cameraShake = Math.max(s.cameraShake, 0.30);
          s.collisionEvent = true;
          this._triggerDamageFlash();
          this.sound.collisionThud(0.75);

          const mid = s.pos.clone().lerp(ai.mesh.position, 0.5);
          mid.y += 0.6;
          for (let k = 0; k < 5; k++) {
            this.particles.emit({
              pos: mid,
              vel: new THREE.Vector3((Math.random() - 0.5) * 8, 2 + Math.random() * 4, (Math.random() - 0.5) * 8),
              color: 0xfde047,
              size: 0.14,
              life: 0.32,
              growRate: -0.2,
              gravity: -15
            });
          }
          ai.targetLane = Math.max(-6, Math.min(6, ai.laneOffset + (idxAi % 2 === 0 ? 2 : -2)));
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
    c.group.rotation.x = s.pitch + s.accelPitch;
    c.group.rotation.z = -s.steerAngle * 0.010 * Math.min(1, Math.abs(s.speed) / 55);
    c.group.updateMatrixWorld(true);

    // Move shadow-casting directional sun with player
    const themeCfg = LIGHTING_THEMES[this.themeKeys[this.themeIndex]];
    this.sunLight.position.copy(s.pos).add(themeCfg.sunOffset);
    this.sunTarget.position.copy(s.pos);
    this.sunTarget.updateMatrixWorld();

    // Rotate 3D Cockpit Steering Wheel in real-time sync with smooth steerAngle
    c.steeringWheel.rotation.z = -s.steerAngle * 2.05;
    c.paddleR.rotation.y = s.shiftAnim > 0 ? -0.18 : 0;

    // Spin wheels & brake light intensity
    const wSpin = (s.speed / 0.37) * dt;
    c.playerWheels.forEach(w => { w.rotation.x -= wSpin; });
    if (c.brakeLightMat) {
      c.brakeLightMat.color.setHex(s.brakeAxis > 0.15 ? 0xff2a2a : 0x7f1d1d);
    }

    // Exhaust flames
    const flameInt = s.nitroActive ? 0.9 : (s.shiftAnim > 0.1 ? 0.65 : 0);
    c.exhaustMat.opacity = flameInt;
    c.exhaustMat.color.setHex(s.nitroActive ? 0x38bdf8 : 0xf97316);
    c.exhaustFlames.forEach(f => {
      f.scale.set(1, 0.7 + Math.random() * 0.6, 1);
    });

    // Integrated wheel Shift LEDs
    const rpmRatio = Math.min(1, Math.max(0, (s.rpm - 3000) / 5400));
    c.shiftLeds.forEach((led, i) => {
      const th = (i + 1) / c.shiftLeds.length;
      if (rpmRatio >= th) {
        led.material.color.setHex(i < 3 ? 0x22c55e : (i < 6 ? 0xeab308 : 0xef4444));
      } else {
        led.material.color.setHex(0x1e293b);
      }
    });

    // Camera Visibility & Positioning
    const isFirstPerson = s.cameraMode === 0 || s.cameraMode === 1;
    c.setCameraVisibility(isFirstPerson, this.showroomMode);

    if (this.showroomMode) {
      // Cinematic Gran Turismo-style slow 3D Showroom orbit around selected car!
      this._showroomAngle += dt * 0.32;
      const rad = 5.4;
      const localCam = new THREE.Vector3(
        Math.sin(this._showroomAngle) * rad,
        1.55 + Math.sin(this._showroomAngle * 0.5) * 0.15,
        Math.cos(this._showroomAngle) * rad
      );
      const localLook = new THREE.Vector3(0, 0.65, 0.1);
      this.camera.fov += (46 - this.camera.fov) * Math.min(1, dt * 4);
      this.camera.updateProjectionMatrix();
      this.camera.position.copy(localCam.applyMatrix4(c.group.matrixWorld));
      this.camera.lookAt(localLook.applyMatrix4(c.group.matrixWorld));
      return;
    }

    const kmh = Math.abs(s.speed) * 3.6;
    const targetFov = 66 + Math.min(16, (kmh / 300) * 16) + (s.nitroActive ? 6.5 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 5.5);
    this.camera.updateProjectionMatrix();

    const roadRumble = (s.offTrack ? 0.036 : (s.onCurb ? 0.020 : 0.0028)) * Math.min(1, kmh / 75);
    const bobY = Math.sin(performance.now() * 0.055) * roadRumble;
    const shakeX = (Math.random() - 0.5) * s.cameraShake * 0.3;
    const shakeY = (Math.random() - 0.5) * s.cameraShake * 0.3;

    if (s.cameraMode === 0) {
      // 1st-Person Driver Seat View (rock-steady horizon, minimal sway!)
      const leanX = -s.steerAngle * 0.014 * Math.min(1, kmh / 140);
      const localCam = new THREE.Vector3(leanX + shakeX, 1.24 + bobY + shakeY, 0.24);
      const localLook = new THREE.Vector3(s.steerAngle * 0.45, 1.11, -16);
      this.camera.position.copy(localCam.applyMatrix4(c.group.matrixWorld));
      this.camera.lookAt(localLook.applyMatrix4(c.group.matrixWorld));
      this.camera.rotation.z += -s.steerAngle * 0.012 * Math.min(1, kmh / 160);
    } else if (s.cameraMode === 1) {
      // Hood View
      const localCam = new THREE.Vector3(shakeX, 1.16 + bobY + shakeY, -0.75);
      const localLook = new THREE.Vector3(s.steerAngle * 0.5, 1.0, -22);
      this.camera.position.copy(localCam.applyMatrix4(c.group.matrixWorld));
      this.camera.lookAt(localLook.applyMatrix4(c.group.matrixWorld));
    } else {
      // 3rd-Person Chase View
      const localCam = new THREE.Vector3(shakeX, 2.45 + shakeY, 6.2);
      const localLook = new THREE.Vector3(0, 0.95, -9);
      this.camera.position.copy(localCam.applyMatrix4(c.group.matrixWorld));
      this.camera.lookAt(localLook.applyMatrix4(c.group.matrixWorld));
    }

    c.updateDash({
      kmh: Math.round(kmh),
      gear: s.gear,
      rpm: s.rpm,
      throttleAxis: s.throttleAxis,
      brakeAxis: s.brakeAxis,
      nitroCharge: s.nitroCharge,
      nitroActive: s.nitroActive,
      steerAngle: s.steerAngle,
      lap: s.lap,
      maxLaps: s.maxLaps
    });

    const vig = document.getElementById('speed-vignette');
    if (vig) vig.style.opacity = String(0.20 + Math.min(0.52, kmh / 340));
    const nf = document.getElementById('nitro-flash');
    if (nf) nf.style.opacity = s.nitroActive ? '1' : '0';
  }

  _updateHUD() {
    const s = this.state;
    const kmh = Math.round(Math.abs(s.speed) * 3.6);

    const setEl = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };

    setEl('hud-speed', String(kmh));
    setEl('hud-gear', String(s.gear));
    setEl('hud-lap', String(s.lap));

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

    // Smooth Analog Pedal Pressure Bars (0-100%)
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
    const pad = 14;
    const spanX = Math.max(1, b.maxX - b.minX);
    const spanZ = Math.max(1, b.maxZ - b.minZ);
    const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    const offX = (w - spanX * scale) * 0.5;
    const offY = (h - spanZ * scale) * 0.5;

    const mapX = x => (x - b.minX) * scale + offX;
    const mapY = z => (z - b.minZ) * scale + offY;

    ctx.strokeStyle = 'rgba(203, 213, 225, 0.45)';
    ctx.lineWidth = 4.2;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < TRACK_SAMPLES; i += 4) {
      const p = this.track.points[i];
      if (i === 0) ctx.moveTo(mapX(p.x), mapY(p.z));
      else ctx.lineTo(mapX(p.x), mapY(p.z));
    }
    ctx.closePath();
    ctx.stroke();

    const sp = this.track.points[0];
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mapX(sp.x) - 4, mapY(sp.z) - 2, 8, 4);

    this.aiCars.forEach(ai => {
      ctx.fillStyle = ai.colorHex;
      ctx.beginPath();
      ctx.arc(mapX(ai.mesh.position.x), mapY(ai.mesh.position.z), 3.1, 0, Math.PI * 2);
      ctx.fill();
    });

    const px = mapX(this.state.pos.x);
    const py = mapY(this.state.pos.z);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(px, py, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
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
