// GOGO RACING v3.6 — Pure Gravity-Horizon Gyroscope Steering Controller (Button-Only Accel / Brake-Reverse)
// Eliminates atan2(uLeft, uUp) pitch-singularity snapping: left/right steering angle is 100% invariant
// to how flat or upright the smartphone is held while pressing the ACCEL and BRAKE buttons.

function getScreenOrientationAngle() {
  const cv = document.getElementById('controller-view');
  if (cv && cv.classList.contains('auto-landscape') && window.innerHeight > window.innerWidth) {
    return 90;
  }
  if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number') {
    return window.screen.orientation.angle;
  }
  if (typeof window.orientation === 'number') {
    return window.orientation;
  }
  return window.innerWidth > window.innerHeight ? 90 : 0;
}

/**
 * Computes pure horizon-referenced left/right steering roll angle (-90° .. +90°)
 * from W3C DeviceOrientationEvent (beta, gamma).
 *
 * Why asin(-uLeft) instead of atan2(-uLeft, uUp):
 *   When holding a phone flat or reclined in landscape while pressing touch pedals,
 *   uUp approaches 0 (or goes negative), which caused atan2(-uLeft, uUp) to amplify tiny
 *   tilts by 5x~10x and snap violently to ±90°/±180° full lock.
 *   asin(-uLeft) measures the exact angle of the phone's left-right axis relative to the horizon,
 *   staying 100% linear, monotonic, and singularity-free at ANY holding pitch angle!
 */
export function computeSteeringWheelDegrees(betaDeg, gammaDeg, screenAngle) {
  const b = (betaDeg || 0) * (Math.PI / 180);
  const g = (gammaDeg || 0) * (Math.PI / 180);

  const ux = -Math.cos(b) * Math.sin(g);
  const uy = Math.sin(b);

  let uLeft = 0;
  if (screenAngle === 90) {
    uLeft = uy;
  } else if (screenAngle === 270 || screenAngle === -90) {
    uLeft = -uy;
  } else if (screenAngle === 180) {
    uLeft = ux;
  } else {
    uLeft = -ux;
  }

  return Math.asin(Math.max(-1, Math.min(1, -uLeft))) * (180 / Math.PI);
}

export function computeGyroAxes(betaDeg, gammaDeg, screenAngle) {
  return {
    steerDeg: computeSteeringWheelDegrees(betaDeg, gammaDeg, screenAngle),
    pitchDeg: 0
  };
}

function loadSavedSensitivity(defaultVal = 0.75) {
  try {
    const v = parseFloat(localStorage.getItem('gogo_gyro_sensitivity'));
    if (isFinite(v) && v >= 0.25 && v <= 1.4) return v;
  } catch {}
  return defaultVal;
}

function saveSensitivity(val) {
  try {
    localStorage.setItem('gogo_gyro_sensitivity', String(val));
  } catch {}
}

export class GyroController {
  constructor(network) {
    this.network = network;
    this.active = false;
    this.gyroEnabled = false;
    this.hasFirstGyroSample = false;

    this.zeroOffset = 0;
    this.rawAngle = 0;
    this.filteredAngle = 0;

    // Smoothed steering output [-1 .. +1]
    this.steer = 0;
    this.smoothedSteer = 0;

    // Button-ONLY Throttle, Brake/Reverse & DRS Nitro (NO forward/back tilt gas/reverse!)
    this.accelBtn = false;
    this.brakeBtn = false;
    this.nitro = false;

    // Calm, progressive steering calibration
    this.sensitivity = loadSavedSensitivity(0.75); // Slider 0.25x ~ 1.30x
    this.deadzoneDeg = 3.2;                        // Steady straight-line center band
    this.fullLockDeg = 56;                         // Full comfortable 2-hand wrist lock range
    this.inverted = false;
    this.hapticsEnabled = true;

    this.draggingWheel = false;
    this.dragStartX = 0;
    this.wakeLock = null;
    this.lastVibeAt = 0;

    this._onDeviceOrientation = this._handleDeviceOrientation.bind(this);
    this._txTimer = null;
    this._pingTimer = null;
  }

  getEffectiveAccel() {
    return this.accelBtn ? 1 : 0;
  }

  getEffectiveBrake() {
    return this.brakeBtn ? 1 : 0;
  }

  setSensitivity(val) {
    const clamped = Math.max(0.25, Math.min(1.30, Number(val) || 0.75));
    this.sensitivity = Number(clamped.toFixed(2));
    saveSensitivity(this.sensitivity);

    const sensSlider = document.getElementById('gyro-sensitivity');
    if (sensSlider) sensSlider.value = String(this.sensitivity);
    const valEl = document.getElementById('gyro-sens-val');
    if (valEl) valEl.textContent = this.sensitivity.toFixed(2) + 'x';

    // Highlight matching preset chip if any
    document.querySelectorAll('[data-sens-preset]').forEach(btn => {
      const pVal = parseFloat(btn.getAttribute('data-sens-preset'));
      const active = Math.abs(pVal - this.sensitivity) < 0.03;
      btn.classList.toggle('bg-amber-500/30', active);
      btn.classList.toggle('border-amber-400', active);
      btn.classList.toggle('text-amber-200', active);
    });
  }

  initUI() {
    this._bindPedal('btn-ctrl-brake', 'brakeBtn', 'ctrl-brake-fill', 12);
    this._bindPedal('btn-ctrl-accel', 'accelBtn', 'ctrl-accel-fill', 10);
    this._bindPedal('btn-ctrl-nitro', 'nitro', null, 16);

    const btnGyro = document.getElementById('btn-enable-gyro');
    if (btnGyro) btnGyro.addEventListener('click', () => this.enableGyroscope());

    const btnCal = document.getElementById('btn-calibrate-gyro');
    if (btnCal) {
      btnCal.addEventListener('click', () => {
        this.calibrateZero();
        this.vibrate(22);
      });
    }

    const btnInv = document.getElementById('btn-invert-gyro');
    if (btnInv) {
      btnInv.addEventListener('click', () => {
        this.inverted = !this.inverted;
        btnInv.classList.toggle('bg-cyan-500/30', this.inverted);
        btnInv.classList.toggle('border-cyan-400', this.inverted);
        btnInv.classList.toggle('text-cyan-200', this.inverted);
        this.vibrate(14);
      });
    }

    const btnFs = document.getElementById('btn-ctrl-fullscreen');
    if (btnFs) btnFs.addEventListener('click', () => this.requestImmersiveMode());

    const sensSlider = document.getElementById('gyro-sensitivity');
    if (sensSlider) {
      sensSlider.addEventListener('input', e => {
        this.setSensitivity(parseFloat(e.target.value));
      });
    }

    document.querySelectorAll('[data-sens-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pVal = parseFloat(btn.getAttribute('data-sens-preset'));
        this.setSensitivity(pVal);
        this.vibrate(12);
      });
    });

    this.setSensitivity(this.sensitivity);

    const btnRemoteCam = document.getElementById('btn-ctrl-camera');
    if (btnRemoteCam) {
      btnRemoteCam.addEventListener('click', () => {
        this.vibrate(16);
        this.sendImmediate('camera');
      });
    }

    const btnRemoteReset = document.getElementById('btn-ctrl-restart');
    if (btnRemoteReset) {
      btnRemoteReset.addEventListener('click', () => {
        this.vibrate([18, 28, 18]);
        this.sendImmediate('restart');
      });
    }

    const btnConn = document.getElementById('btn-ctrl-connect');
    if (btnConn) {
      btnConn.addEventListener('click', () => {
        const inp = document.getElementById('ctrl-room-input');
        if (inp) this.connectToRoom(inp.value);
      });
    }

    // Touch-drag fallback on center wheel (horizontal steering ONLY)
    const wheelZone = document.getElementById('ctrl-wheel-zone');
    if (wheelZone) {
      wheelZone.addEventListener('pointerdown', ev => {
        this.draggingWheel = true;
        this.dragStartX = ev.clientX;
        try { wheelZone.setPointerCapture(ev.pointerId); } catch {}
      });
      wheelZone.addEventListener('pointermove', ev => {
        if (!this.draggingWheel) return;
        const dx = ev.clientX - this.dragStartX;
        const rawX = Math.max(-1, Math.min(1, (dx / 135) * this.sensitivity));
        this.steer = Math.sign(rawX) * (0.38 * Math.abs(rawX) + 0.62 * Math.pow(Math.abs(rawX), 1.65));
        this.smoothedSteer += (this.steer - this.smoothedSteer) * 0.35;
        this.updateWheelUI();
      });
      const stopDrag = () => {
        if (!this.draggingWheel) return;
        this.draggingWheel = false;
        if (!this.gyroEnabled) {
          this.steer = 0;
          this.smoothedSteer = 0;
          this.updateWheelUI();
        }
      };
      wheelZone.addEventListener('pointerup', stopDrag);
      wheelZone.addEventListener('pointercancel', stopDrag);
    }

    document.addEventListener('visibilitychange', () => {
      if (this.active && document.visibilityState === 'visible') {
        this._requestWakeLock();
        this._tryLockLandscape();
      }
    });

    document.addEventListener('fullscreenchange', () => {
      if (this.active && document.fullscreenElement) {
        this._tryLockLandscape();
      }
    });

    const cvEl = document.getElementById('controller-view');
    if (cvEl) {
      let triedAutoLock = false;
      cvEl.addEventListener(
        'pointerdown',
        () => {
          if (!this.active) return;
          if (!this.gyroEnabled) {
            this.enableGyroscope(false);
          }
          if (!triedAutoLock) {
            triedAutoLock = true;
            this.ensureLandscapeMode();
          }
        },
        { passive: true }
      );
    }

    // 50Hz smooth steering + button pedal transmission
    this._txTimer = setInterval(() => {
      if (!this.active) return;
      this.network.sendControlPacket({
        steer: this.smoothedSteer,
        accel: this.getEffectiveAccel(),
        brake: this.getEffectiveBrake(),
        nitro: this.nitro
      });
    }, 20);

    this._pingTimer = setInterval(() => {
      if (!this.active) return;
      this.network.sendPing();
    }, 2000);
  }

  _bindPedal(elId, field, fillId, vibeMs) {
    const el = document.getElementById(elId);
    const fillEl = fillId ? document.getElementById(fillId) : null;
    if (!el) return;
    const activePointers = new Set();

    const down = ev => {
      ev.preventDefault();
      activePointers.add(ev.pointerId);
      try { el.setPointerCapture(ev.pointerId); } catch {}
      if (!this[field]) {
        this[field] = true;
        el.classList.add('pressed');
        if (fillEl) fillEl.style.height = '100%';
        this.vibrate(vibeMs);
        this.sendImmediate();
      }
    };

    const up = ev => {
      ev.preventDefault();
      activePointers.delete(ev.pointerId);
      if (activePointers.size === 0 && this[field]) {
        this[field] = false;
        el.classList.remove('pressed');
        if (fillEl) fillEl.style.height = '0%';
        this.sendImmediate();
      }
    };

    el.addEventListener('pointerdown', down, { passive: false });
    el.addEventListener('pointerup', up, { passive: false });
    el.addEventListener('pointercancel', up, { passive: false });
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', ev => ev.preventDefault());
  }

  sendImmediate(action = null) {
    if (!this.active) return;
    this.network.sendControlPacket({
      steer: this.smoothedSteer,
      accel: this.getEffectiveAccel(),
      brake: this.getEffectiveBrake(),
      nitro: this.nitro,
      action
    });
  }

  activate(roomCode) {
    this.active = true;
    const cv = document.getElementById('controller-view');
    if (cv) cv.classList.add('auto-landscape');
    this.connectToRoom(roomCode);
    this._requestWakeLock();
    this._tryLockLandscape();
    this.enableGyroscope(true);
  }

  deactivate() {
    this.active = false;
    this.accelBtn = false;
    this.brakeBtn = false;
    this.nitro = false;
    const cv = document.getElementById('controller-view');
    if (cv) cv.classList.remove('auto-landscape');
    try {
      if (screen.orientation && screen.orientation.unlock) {
        screen.orientation.unlock();
      }
    } catch {}
    this.network.disconnectController();
    this._releaseWakeLock();
  }

  connectToRoom(roomCode) {
    const clean = (roomCode || '').trim().toUpperCase();
    if (!clean) return;
    const badge = document.getElementById('ctrl-room-badge');
    const inp = document.getElementById('ctrl-room-input');
    if (badge) badge.textContent = clean;
    if (inp) inp.value = clean;
    this.network.connectController(clean);
  }

  calibrateZero() {
    this.zeroOffset = Math.max(-35, Math.min(35, this.rawAngle));
    this.filteredAngle = this.zeroOffset;
    this.steer = 0;
    this.smoothedSteer = 0;
    this.updateWheelUI();
    const hint = document.getElementById('ctrl-hint');
    if (hint) hint.textContent = '핸들 중앙 영점 맞춤 완료! 오른쪽 ACCEL · 왼쪽 BRAKE 버튼으로 주행하세요.';
  }

  async enableGyroscope(isAutoAttempt = false) {
    if (this.gyroEnabled) return;
    const lbl = document.getElementById('gyro-btn-label');
    const btn = document.getElementById('btn-enable-gyro');
    const hint = document.getElementById('ctrl-hint');

    const activateSensor = () => {
      if (this.gyroEnabled) return;
      this.gyroEnabled = true;
      this.hasFirstGyroSample = false;
      window.removeEventListener('deviceorientation', this._onDeviceOrientation);
      window.addEventListener('deviceorientation', this._onDeviceOrientation, true);
      if (lbl) lbl.textContent = '자이로 핸들 작동 중 ✓';
      if (btn) {
        btn.classList.remove('bg-amber-500', 'hover:bg-amber-400', 'bg-cyan-500', 'hover:bg-cyan-400', 'text-slate-950');
        btn.classList.add('bg-teal-400', 'hover:bg-teal-300', 'text-slate-950');
      }
      if (hint) hint.textContent = '좌우 기울임: 부드러운 조향 · 오른쪽 버튼: 가속 · 왼쪽 버튼: 감속/후진';
      this.vibrate([18, 36, 18]);
      this._requestWakeLock();
      if (!isAutoAttempt) {
        this.ensureLandscapeMode();
      }
    };

    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      if (isAutoAttempt) {
        if (lbl) lbl.textContent = '터치하여 자이로 시작';
        if (hint) hint.textContent = '화면을 한 번 터치하면 자이로 핸들이 자동으로 켜집니다!';
        return;
      }
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res === 'granted') {
          activateSensor();
        } else if (hint) {
          hint.textContent = '자이로 권한이 거부되었습니다. 중앙 핸들을 좌우로 드래그해 조향할 수 있습니다.';
        }
      } catch {
        if (hint) hint.textContent = 'HTTPS 접속 시 iOS 자이로 센서가 활성화됩니다. (드래그 조향 가능)';
      }
    } else if ('DeviceOrientationEvent' in window) {
      activateSensor();
    } else if (hint) {
      hint.textContent = '자이로 미지원 기기입니다. 중앙 휠을 드래그해 조작하세요.';
    }
  }

  async _tryLockLandscape() {
    try {
      if (screen.orientation && typeof screen.orientation.lock === 'function') {
        await screen.orientation.lock('landscape');
      }
    } catch {}
  }

  async ensureLandscapeMode() {
    try {
      const root = document.documentElement;
      if (!document.fullscreenElement && root.requestFullscreen) {
        await root.requestFullscreen({ navigationUI: 'hide' }).catch(() => root.requestFullscreen());
      }
    } catch {}
    await this._tryLockLandscape();
  }

  async requestImmersiveMode() {
    try {
      const root = document.documentElement;
      if (!document.fullscreenElement && root.requestFullscreen) {
        await root.requestFullscreen({ navigationUI: 'hide' }).catch(() => root.requestFullscreen());
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {}
    await this._tryLockLandscape();
  }

  async _requestWakeLock() {
    try {
      if ('wakeLock' in navigator && !this.wakeLock) {
        this.wakeLock = await navigator.wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => {
          this.wakeLock = null;
        });
      }
    } catch {}
  }

  async _releaseWakeLock() {
    try {
      if (this.wakeLock) {
        await this.wakeLock.release();
        this.wakeLock = null;
      }
    } catch {}
  }

  _handleDeviceOrientation(ev) {
    if (!this.gyroEnabled || this.draggingWheel) return;
    if (ev.beta === null && ev.gamma === null) return;

    const screenAngle = getScreenOrientationAngle();
    const steerDeg = computeSteeringWheelDegrees(ev.beta, ev.gamma, screenAngle);
    this.rawAngle = steerDeg;

    if (!this.hasFirstGyroSample) {
      this.hasFirstGyroSample = true;
      // Clamp initial auto-zero within ±25° so holding phone slightly tilted at startup doesn't skew lock range
      this.zeroOffset = Math.max(-25, Math.min(25, steerDeg));
      this.filteredAngle = steerDeg;
    }

    // Stage 1: Pre-filter raw sensor noise
    this.filteredAngle += (steerDeg - this.filteredAngle) * 0.28;

    // Stage 2: Horizon-relative steering delta (cannot wrap/flip across ±180°!)
    let sDelta = this.filteredAngle - this.zeroOffset;
    if (this.inverted) sDelta = -sDelta;

    if (Math.abs(sDelta) <= this.deadzoneDeg) {
      sDelta = 0;
    } else {
      sDelta = Math.sign(sDelta) * (Math.abs(sDelta) - this.deadzoneDeg);
    }

    // Stage 3: Sensitivity scaling & progressive smooth cornering curve
    const effectiveRange = this.fullLockDeg / Math.max(0.25, this.sensitivity);
    const sLinear = Math.max(-1, Math.min(1, sDelta / effectiveRange));
    const sAbs = Math.abs(sLinear);
    const sCurve = Math.sign(sLinear) * (0.34 * sAbs + 0.66 * Math.pow(sAbs, 1.72));

    this.steer = sCurve;

    // Stage 4: Velvety exponential smoothing prevents sudden wrist snaps
    const alpha = 0.11 + 0.10 * sAbs;
    this.smoothedSteer += (this.steer - this.smoothedSteer) * alpha;
    this.updateWheelUI();
  }

  updateWheelUI() {
    const deg = Math.round(this.smoothedSteer * 95);
    const svg = document.getElementById('ctrl-wheel-svg');
    if (svg) svg.style.transform = `rotate(${deg}deg)`;

    const txt = document.getElementById('ctrl-angle-text');
    if (txt) {
      const displayDeg = Math.round(this.smoothedSteer * 45);
      txt.textContent = `${displayDeg > 0 ? '+' : ''}${displayDeg}°`;
    }

    const bar = document.getElementById('ctrl-steer-indicator');
    if (bar) {
      const pct = 50 + this.smoothedSteer * 45;
      bar.style.left = `calc(${pct}% - 7px)`;
    }
  }

  updateTelemetry(d) {
    if (typeof d.speed === 'number') {
      const el = document.getElementById('ctrl-speed');
      if (el) el.textContent = String(d.speed);
    }
    if (d.gear !== undefined) {
      const el = document.getElementById('ctrl-gear');
      if (el) el.textContent = String(d.gear);
    }
    if (d.pos !== undefined) {
      const el = document.getElementById('ctrl-pos');
      if (el) el.textContent = d.totalRacers ? `${d.pos}/${d.totalRacers}` : String(d.pos);
    }
    if (d.lap !== undefined) {
      const el = document.getElementById('ctrl-lap');
      if (el) el.textContent = String(d.lap);
    }
    if (typeof d.ping === 'number') {
      const el = document.getElementById('ctrl-ping');
      if (el) el.textContent = `${d.ping}ms`;
    }
    if (typeof d.nitroCharge === 'number') {
      const bar = document.getElementById('ctrl-nitro-fill');
      if (bar) bar.style.width = `${Math.round(d.nitroCharge * 100)}%`;
    }

    if (typeof d.rpmPct === 'number') {
      const leds = document.querySelectorAll('#ctrl-shift-leds .shift-led');
      leds.forEach((led, i) => {
        const th = 32 + i * 8.5;
        led.className = 'shift-led';
        if (d.rpmPct >= th) {
          led.classList.add(i < 3 ? 'on-g' : (i < 6 ? 'on-y' : 'on-r'));
        }
      });
    }

    if (d.collision) {
      this.vibrate([40, 25, 48]);
    } else if (d.rumble) {
      this.vibrate(12, 180);
    }
  }

  setConnectionStatus(ok, text) {
    const dot = document.getElementById('ctrl-conn-dot');
    const txt = document.getElementById('ctrl-conn-text');
    if (dot) {
      dot.className = ok
        ? 'w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]'
        : 'w-2.5 h-2.5 rounded-full bg-amber-400 pulse-dot';
    }
    if (txt) txt.textContent = text;
    if (ok && !this.gyroEnabled) {
      this.enableGyroscope(true);
    }
  }

  vibrate(pattern, minGapMs = 60) {
    if (!this.hapticsEnabled || typeof navigator.vibrate !== 'function') return;
    const now = performance.now();
    if (now - this.lastVibeAt < minGapMs) return;
    this.lastVibeAt = now;
    try {
      navigator.vibrate(pattern);
    } catch {}
  }
}

/**
 * Direct On-Device Mobile Gyroscope Driver (Steering ONLY — Gas & Brake/Reverse use on-screen buttons!)
 */
export class DirectMobileGyro {
  constructor(onSteerInput) {
    this.onSteerInput = onSteerInput; // (steerValue)
    this.enabled = false;
    this.hasZero = false;
    this.zeroSteer = 0;
    this.filteredSteerDeg = 0;
    this.smoothedSteer = 0;
    this._handler = this._onOrient.bind(this);
  }

  async toggle() {
    if (this.enabled) {
      this.disable();
      return false;
    }
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') return false;
      } catch {
        return false;
      }
    }
    if (!('DeviceOrientationEvent' in window)) return false;

    this.enabled = true;
    this.hasZero = false;
    window.addEventListener('deviceorientation', this._handler, true);
    return true;
  }

  disable() {
    this.enabled = false;
    window.removeEventListener('deviceorientation', this._handler, true);
  }

  _onOrient(ev) {
    if (!this.enabled || (ev.beta === null && ev.gamma === null)) return;
    const angle = (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number')
      ? window.screen.orientation.angle
      : (window.innerWidth > window.innerHeight ? 90 : 0);

    const steerDeg = computeSteeringWheelDegrees(ev.beta, ev.gamma, angle);
    if (!this.hasZero) {
      this.hasZero = true;
      this.zeroSteer = Math.max(-25, Math.min(25, steerDeg));
      this.filteredSteerDeg = steerDeg;
    }

    this.filteredSteerDeg += (steerDeg - this.filteredSteerDeg) * 0.28;
    let sDelta = this.filteredSteerDeg - this.zeroSteer;
    if (Math.abs(sDelta) <= 3.2) sDelta = 0;
    else sDelta = Math.sign(sDelta) * (Math.abs(sDelta) - 3.2);

    const sLin = Math.max(-1, Math.min(1, sDelta / 65));
    const sAbs = Math.abs(sLin);
    const targetSteer = Math.sign(sLin) * (0.34 * sAbs + 0.66 * Math.pow(sAbs, 1.72));
    this.smoothedSteer += (targetSteer - this.smoothedSteer) * 0.14;

    if (this.onSteerInput) {
      this.onSteerInput(this.smoothedSteer);
    }
  }
}
