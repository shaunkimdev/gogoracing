// Orthogonal 2-Axis 3D Spherical Gyroscope Steering & Pitch Pedal Controller
// Simultaneously tracks:
//   1) Left / Right Steering Wheel Roll (invariant to forward/backward pitch!)
//   2) Forward / Backward Pitch Tilt for Analog Gas (0..1) & Brake/Reverse (0..1) (invariant to L/R steering!)

function wrapAngleDeg(deg) {
  let d = deg;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function getScreenOrientationAngle() {
  const cv = document.getElementById('controller-view');
  if (cv && cv.classList.contains('auto-landscape') && window.innerHeight > window.innerWidth) {
    // Forced CSS rotate(90deg) landscape matches landscape-primary (90°)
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
 * Computes orthogonal 2-axis steering wheel roll AND forward/backward pitch tilt
 * from W3C DeviceOrientationEvent (beta, gamma) with ZERO gimbal lock and ZERO cross-talk!
 *
 * Earth UP vector (0, 0, 1) transformed into device frame:
 *   ux = -cos(beta) * sin(gamma)
 *   uy =  sin(beta)
 *   uz =  cos(beta) * cos(gamma)
 *
 * In screen frame (screenUp, screenLeft, screenNormal=+z):
 *   - pitchDeg = asin(-uOut) * 180/PI
 *       Tilting top of phone FORWARD (away from driver) decreases uOut -> POSITIVE pitchDeg (ACCEL)
 *       Tilting top of phone BACKWARD (toward driver) increases uOut -> NEGATIVE pitchDeg (BRAKE / REVERSE)
 *       Rotating the wheel left/right around screenNormal leaves uOut 100% INVARIANT!
 *   - steerDeg = atan2(uLeft, uUp) * 180/PI
 *       Turning clockwise (RIGHT) -> POSITIVE steerDeg
 *       Turning counter-clockwise (LEFT) -> NEGATIVE steerDeg
 *       Tilting forward/backward scales uLeft & uUp equally -> atan2 is 100% INVARIANT!
 */
export function computeGyroAxes(betaDeg, gammaDeg, screenAngle) {
  const b = (betaDeg || 0) * (Math.PI / 180);
  const g = (gammaDeg || 0) * (Math.PI / 180);

  const ux = -Math.cos(b) * Math.sin(g);
  const uy = Math.sin(b);
  const uz = Math.cos(b) * Math.cos(g);

  let uUp = 0;
  let uLeft = 0;
  const uOut = uz;

  if (screenAngle === 90) {
    // Landscape-primary (top edge on LEFT)
    uUp = -ux;
    uLeft = uy;
  } else if (screenAngle === 270 || screenAngle === -90) {
    // Landscape-secondary (top edge on RIGHT)
    uUp = ux;
    uLeft = -uy;
  } else if (screenAngle === 180) {
    // Upside-down portrait
    uUp = -uy;
    uLeft = ux;
  } else {
    // Portrait (top edge UP)
    uUp = uy;
    uLeft = -ux;
  }

  // Axis 1: Steering roll — matches natural real-world smartphone steering wheel rotation across all orientations
  const uprightSteer = Math.atan2(-uLeft, uUp) * (180 / Math.PI);
  const flatSteer = Math.asin(Math.max(-1, Math.min(1, -uLeft))) * (180 / Math.PI);
  const uprightBlend = Math.max(0, Math.min(1, (0.97 - Math.abs(uOut)) / 0.08));
  const steerDeg = uprightSteer * uprightBlend + flatSteer * (1 - uprightBlend);

  // Axis 2: Orthogonal forward/backward pitch angle in degrees (inverted default per user calibration)
  const pitchDeg = Math.asin(Math.max(-1, Math.min(1, uOut))) * (180 / Math.PI);

  return { steerDeg, pitchDeg };
}

export function computeSteeringWheelDegrees(betaDeg, gammaDeg, screenAngle) {
  return computeGyroAxes(betaDeg, gammaDeg, screenAngle).steerDeg;
}

export class GyroController {
  constructor(network) {
    this.network = network;
    this.active = false;
    this.gyroEnabled = false;
    this.hasFirstGyroSample = false;

    // Calibration zeros (both steering & forward/back pitch!)
    this.zeroOffset = 0;
    this.pitchZero = -30;
    this.rawAngle = 0;
    this.rawPitch = -30;

    // Smoothed outputs
    this.steer = 0;
    this.smoothedSteer = 0;
    this.tiltAccel = 0;
    this.tiltBrake = 0;
    this.smoothedTiltAccel = 0;
    this.smoothedTiltBrake = 0;

    // Button states (can be used anytime alongside tilt!)
    this.accelBtn = false;
    this.brakeBtn = false;
    this.nitro = false;

    // Anti-wobble calm steering + smooth pitch tuning
    this.sensitivity = 0.80;      // Slider 0.4x ~ 1.5x (calm default!)
    this.deadzoneDeg = 6.0;       // Absorbs natural hand tremor on straights
    this.fullLockDeg = 58;        // Smooth progressive lock without over-sensitivity
    this.pitchControlEnabled = true;
    this.pitchDeadzoneDeg = 5.0;  // Comfortable neutral coasting band
    this.pitchFullRangeDeg = 26;  // ±26° full analog gas / brake-reverse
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
    const tiltVal = this.pitchControlEnabled ? this.smoothedTiltAccel : 0;
    return Math.max(this.accelBtn ? 1 : 0, tiltVal);
  }

  getEffectiveBrake() {
    const tiltVal = this.pitchControlEnabled ? this.smoothedTiltBrake : 0;
    return Math.max(this.brakeBtn ? 1 : 0, tiltVal);
  }

  initUI() {
    this._bindPedal('btn-ctrl-brake', 'brakeBtn', 12);
    this._bindPedal('btn-ctrl-accel', 'accelBtn', 10);
    this._bindPedal('btn-ctrl-nitro', 'nitro', 16);

    const btnGyro = document.getElementById('btn-enable-gyro');
    if (btnGyro) btnGyro.addEventListener('click', () => this.enableGyroscope());

    const btnCal = document.getElementById('btn-calibrate-gyro');
    if (btnCal) {
      btnCal.addEventListener('click', () => {
        this.calibrateZero();
        this.vibrate(22);
      });
    }

    const btnPitchToggle = document.getElementById('btn-toggle-pitch');
    if (btnPitchToggle) {
      btnPitchToggle.addEventListener('click', () => {
        this.pitchControlEnabled = !this.pitchControlEnabled;
        btnPitchToggle.classList.toggle('bg-teal-500/25', this.pitchControlEnabled);
        btnPitchToggle.classList.toggle('border-teal-400/60', this.pitchControlEnabled);
        btnPitchToggle.classList.toggle('text-teal-200', this.pitchControlEnabled);
        const lbl = document.getElementById('pitch-toggle-label');
        if (lbl) lbl.textContent = this.pitchControlEnabled ? '기울임 가감속 ON' : '기울임 가감속 OFF';
        if (!this.pitchControlEnabled) {
          this.tiltAccel = 0;
          this.tiltBrake = 0;
          this.smoothedTiltAccel = 0;
          this.smoothedTiltBrake = 0;
          this.updatePitchUI(0);
        }
        this.vibrate(14);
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
      sensSlider.value = String(this.sensitivity);
      const valEl = document.getElementById('gyro-sens-val');
      if (valEl) valEl.textContent = this.sensitivity.toFixed(2) + 'x';
      sensSlider.addEventListener('input', e => {
        this.sensitivity = parseFloat(e.target.value) || 1.0;
        if (valEl) valEl.textContent = this.sensitivity.toFixed(2) + 'x';
      });
    }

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

    // Touch-drag fallback on center wheel (horizontal = steer, vertical = pitch gas/brake preview!)
    const wheelZone = document.getElementById('ctrl-wheel-zone');
    if (wheelZone) {
      let dragStartY = 0;
      wheelZone.addEventListener('pointerdown', ev => {
        this.draggingWheel = true;
        this.dragStartX = ev.clientX;
        dragStartY = ev.clientY;
        try { wheelZone.setPointerCapture(ev.pointerId); } catch {}
      });
      wheelZone.addEventListener('pointermove', ev => {
        if (!this.draggingWheel) return;
        const dx = ev.clientX - this.dragStartX;
        const dy = dragStartY - ev.clientY; // drag up = tilt forward (gas), drag down = tilt back (brake/reverse)
        const rawX = Math.max(-1, Math.min(1, dx / 115));
        this.steer = Math.sign(rawX) * (0.55 * Math.abs(rawX) + 0.45 * rawX * rawX);
        this.smoothedSteer += (this.steer - this.smoothedSteer) * 0.45;
        this.updateWheelUI();

        if (!this.gyroEnabled && this.pitchControlEnabled) {
          const rawY = Math.max(-1, Math.min(1, dy / 90));
          this.smoothedTiltAccel = rawY > 0.12 ? (rawY - 0.12) / 0.88 : 0;
          this.smoothedTiltBrake = rawY < -0.12 ? (-rawY - 0.12) / 0.88 : 0;
          this.updatePitchUI(rawY * 25);
        }
      });
      const stopDrag = () => {
        if (!this.draggingWheel) return;
        this.draggingWheel = false;
        if (!this.gyroEnabled) {
          this.steer = 0;
          this.smoothedSteer = 0;
          this.smoothedTiltAccel = 0;
          this.smoothedTiltBrake = 0;
          this.updateWheelUI();
          this.updatePitchUI(0);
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

    // Automatically lock landscape & activate iOS gyro permission on first touch anywhere in controller view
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

    // 50Hz smooth simultaneous steering + analog gas/brake transmission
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

  _bindPedal(elId, field, vibeMs) {
    const el = document.getElementById(elId);
    if (!el) return;
    const activePointers = new Set();

    const down = ev => {
      ev.preventDefault();
      activePointers.add(ev.pointerId);
      try { el.setPointerCapture(ev.pointerId); } catch {}
      if (!this[field]) {
        this[field] = true;
        el.classList.add('pressed');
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
    // Auto-enable gyroscope immediately on supported devices (Android/Chrome); iOS activates on first tap anywhere
    this.enableGyroscope(true);
  }

  deactivate() {
    this.active = false;
    this.accelBtn = false;
    this.brakeBtn = false;
    this.nitro = false;
    this.smoothedTiltAccel = 0;
    this.smoothedTiltBrake = 0;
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
    this.zeroOffset = this.rawAngle;
    this.pitchZero = this.rawPitch;
    this.steer = 0;
    this.smoothedSteer = 0;
    this.tiltAccel = 0;
    this.tiltBrake = 0;
    this.smoothedTiltAccel = 0;
    this.smoothedTiltBrake = 0;
    this.updateWheelUI();
    this.updatePitchUI(0);
    const hint = document.getElementById('ctrl-hint');
    if (hint) hint.textContent = '핸들 좌우 & 앞뒤 기울기 영점 완료! 앞으로 기울여 가속, 뒤로 기울여 감속/후진하세요.';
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
      if (hint) hint.textContent = '자이로 자동 활성화됨 · 좌우: 부드러운 핸들 · 앞/뒤: 가속·감속·후진';
      this.vibrate([18, 36, 18]);
      this._requestWakeLock();
      if (!isAutoAttempt) {
        this.ensureLandscapeMode();
      }
    };

    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      if (isAutoAttempt) {
        // iOS Safari strictly requires a tap gesture before requestPermission(); arm instant 1-tap activation
        if (lbl) lbl.textContent = '화면 터치 시 자이로 시작';
        if (hint) hint.textContent = 'iOS 정책상 화면을 한 번만 터치하면 자이로 핸들이 자동으로 켜집니다!';
        return;
      }
      try {
        const res = await DeviceOrientationEvent.requestPermission();
        if (res === 'granted') {
          activateSensor();
        } else if (hint) {
          hint.textContent = '자이로 권한이 거부되었습니다. 사파리 설정을 확인하거나 중앙 핸들을 드래그하세요.';
        }
      } catch {
        if (hint) hint.textContent = 'HTTPS 접속 시 iOS 자이로 센서가 활성화됩니다. (드래그 조향 가능)';
      }
    } else if ('DeviceOrientationEvent' in window) {
      activateSensor();
    } else if (hint) {
      hint.textContent = '이 기기는 자이로 센서를 지원하지 않습니다. 중앙 휠을 드래그해 조작하세요.';
    }
  }

  async _tryLockLandscape() {
    try {
      if (screen.orientation && typeof screen.orientation.lock === 'function') {
        await screen.orientation.lock('landscape');
      }
    } catch {
      // Fallback handled automatically by .auto-landscape CSS on portrait mobile screens
    }
  }

  async ensureLandscapeMode() {
    try {
      const root = document.documentElement;
      if (!document.fullscreenElement && root.requestFullscreen) {
        await root.requestFullscreen({ navigationUI: 'hide' }).catch(() => root.requestFullscreen());
      }
    } catch {
      // iOS Safari may not expose requestFullscreen; CSS .auto-landscape handles it automatically
    }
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
    const { steerDeg, pitchDeg } = computeGyroAxes(ev.beta, ev.gamma, screenAngle);

    this.rawAngle = steerDeg;
    this.rawPitch = pitchDeg;

    // Auto-calibrate BOTH steering center and comfortable holding pitch on first sample!
    if (!this.hasFirstGyroSample) {
      this.hasFirstGyroSample = true;
      this.zeroOffset = steerDeg;
      this.pitchZero = pitchDeg;
    }

    // --- 1) STEERING (Left / Right) ---
    let sDelta = wrapAngleDeg(steerDeg - this.zeroOffset);
    if (this.inverted) sDelta = -sDelta;

    if (Math.abs(sDelta) <= this.deadzoneDeg) {
      sDelta = 0;
    } else {
      sDelta = Math.sign(sDelta) * (Math.abs(sDelta) - this.deadzoneDeg);
    }

    const sLinear = Math.max(-1, Math.min(1, (sDelta / this.fullLockDeg) * this.sensitivity));
    const sAbs = Math.abs(sLinear);
    // Ultra-calm cubic precision center curve: eliminates straight-line hand wobble while keeping full corner lock!
    const sCurve = Math.sign(sLinear) * (0.20 * sAbs + 0.80 * Math.pow(sAbs, 2.2));

    this.steer = sCurve;
    // Adaptive low-pass filter: heavy damping near center (anti-wobble), crisp tracking in deep corners
    const alpha = 0.10 + 0.14 * Math.min(1, Math.abs(sCurve) * 1.6);
    this.smoothedSteer += (this.steer - this.smoothedSteer) * alpha;
    this.updateWheelUI();

    // --- 2) ORTHOGONAL PITCH (Forward = Analog Gas, Backward = Analog Brake / Reverse) ---
    const pDelta = pitchDeg - this.pitchZero; // positive = tilted forward away from driver
    if (this.pitchControlEnabled) {
      if (pDelta > this.pitchDeadzoneDeg) {
        const norm = Math.min(1, (pDelta - this.pitchDeadzoneDeg) / this.pitchFullRangeDeg);
        // Gentle progressive throttle curve (soft start, smooth build)
        this.tiltAccel = 0.35 * norm + 0.65 * norm * norm;
        this.tiltBrake = 0;
      } else if (pDelta < -this.pitchDeadzoneDeg) {
        const norm = Math.min(1, (-pDelta - this.pitchDeadzoneDeg) / this.pitchFullRangeDeg);
        this.tiltBrake = 0.35 * norm + 0.65 * norm * norm;
        this.tiltAccel = 0;
      } else {
        this.tiltAccel = 0;
        this.tiltBrake = 0;
      }
      this.smoothedTiltAccel += (this.tiltAccel - this.smoothedTiltAccel) * 0.22;
      this.smoothedTiltBrake += (this.tiltBrake - this.smoothedTiltBrake) * 0.22;
    } else {
      this.smoothedTiltAccel = 0;
      this.smoothedTiltBrake = 0;
    }
    this.updatePitchUI(pDelta);
  }

  updateWheelUI() {
    const deg = Math.round(this.smoothedSteer * 115);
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

  updatePitchUI(pDeltaDeg) {
    const accelPct = Math.round(this.getEffectiveAccel() * 100);
    const brakePct = Math.round(this.getEffectiveBrake() * 100);

    const pitchTxt = document.getElementById('ctrl-pitch-text');
    if (pitchTxt) {
      if (!this.pitchControlEnabled) {
        pitchTxt.textContent = '버튼 전용';
        pitchTxt.className = 'font-mono-race text-[11px] font-bold text-slate-400';
      } else if (accelPct > 2) {
        pitchTxt.textContent = `▲ 가속 ${accelPct}%`;
        pitchTxt.className = 'font-mono-race text-[11px] font-bold text-emerald-400';
      } else if (brakePct > 2) {
        pitchTxt.textContent = `▼ 감속/후진 ${brakePct}%`;
        pitchTxt.className = 'font-mono-race text-[11px] font-bold text-rose-400';
      } else {
        pitchTxt.textContent = `중립 (${Math.round(pDeltaDeg)}°)`;
        pitchTxt.className = 'font-mono-race text-[11px] font-bold text-slate-300';
      }
    }

    const dot = document.getElementById('ctrl-pitch-dot');
    if (dot) {
      const clamped = Math.max(-1, Math.min(1, pDeltaDeg / (this.pitchDeadzoneDeg + this.pitchFullRangeDeg)));
      // Center = 50%, forward (+1) = right (92%), backward (-1) = left (8%)
      const pct = 50 + clamped * 44;
      dot.style.left = `calc(${pct}% - 6px)`;
      dot.className =
        accelPct > 2
          ? 'absolute top-0 bottom-0 w-3 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]'
          : brakePct > 2
            ? 'absolute top-0 bottom-0 w-3 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]'
            : 'absolute top-0 bottom-0 w-3 rounded-full bg-slate-200';
    }

    // Also mirror live analog tilt/button level directly into the left & right pedal fills!
    const aFill = document.getElementById('ctrl-accel-fill');
    if (aFill) aFill.style.height = `${accelPct}%`;
    const bFill = document.getElementById('ctrl-brake-fill');
    if (bFill) bFill.style.height = `${brakePct}%`;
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
 * Direct On-Device Mobile Gyroscope Driver
 * Allows friends joining a Multiplayer Room directly on a Smartphone/Tablet (without a separate PC)
 * to steer & accelerate/brake their 3D car by tilting their phone while watching the 3D race!
 */
export class DirectMobileGyro {
  constructor(onInput) {
    this.onInput = onInput; // ({ steer, accel, brake })
    this.enabled = false;
    this.hasZero = false;
    this.zeroSteer = 0;
    this.zeroPitch = -30;
    this.smoothedSteer = 0;
    this.smoothedAccel = 0;
    this.smoothedBrake = 0;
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

  calibrate() {
    this.hasZero = false;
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

    const { steerDeg, pitchDeg } = computeGyroAxes(ev.beta, ev.gamma, angle);
    if (!this.hasZero) {
      this.hasZero = true;
      this.zeroSteer = steerDeg;
      this.zeroPitch = pitchDeg;
    }

    let sDelta = wrapAngleDeg(steerDeg - this.zeroSteer);
    if (Math.abs(sDelta) <= 5.5) sDelta = 0;
    else sDelta = Math.sign(sDelta) * (Math.abs(sDelta) - 5.5);

    const sLin = Math.max(-1, Math.min(1, (sDelta / 52) * 0.85));
    const sAbs = Math.abs(sLin);
    const targetSteer = Math.sign(sLin) * (0.22 * sAbs + 0.78 * Math.pow(sAbs, 2.1));
    this.smoothedSteer += (targetSteer - this.smoothedSteer) * 0.18;

    const pDelta = pitchDeg - this.zeroPitch;
    let tAcc = 0;
    let tBrk = 0;
    if (pDelta > 5.0) {
      const n = Math.min(1, (pDelta - 5.0) / 24);
      tAcc = 0.35 * n + 0.65 * n * n;
    } else if (pDelta < -5.0) {
      const n = Math.min(1, (-pDelta - 5.0) / 24);
      tBrk = 0.35 * n + 0.65 * n * n;
    }
    this.smoothedAccel += (tAcc - this.smoothedAccel) * 0.22;
    this.smoothedBrake += (tBrk - this.smoothedBrake) * 0.22;

    if (this.onInput) {
      this.onInput({
        steer: this.smoothedSteer,
        accel: this.smoothedAccel,
        brake: this.smoothedBrake
      });
    }
  }
}
