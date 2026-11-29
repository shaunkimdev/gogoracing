// Gimbal-lock-free Smartphone Gyroscope Steering Wheel Controller (Smooth Racing Tuning)

function wrapAngleDeg(deg) {
  let d = deg;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

function getScreenOrientationAngle() {
  if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === 'number') {
    return window.screen.orientation.angle;
  }
  if (typeof window.orientation === 'number') {
    return window.orientation;
  }
  return window.innerWidth > window.innerHeight ? 90 : 0;
}

/**
 * Computes gimbal-lock-free steering wheel angle in degrees from W3C DeviceOrientationEvent.
 * Projects Earth's UP vector (0, 0, 1) into device frame via R_y(-gamma) * R_x(-beta):
 *   ux = -cos(beta) * sin(gamma)
 *   uy =  sin(beta)
 *   uz =  cos(beta) * cos(gamma)
 */
export function computeSteeringWheelDegrees(betaDeg, gammaDeg, screenAngle) {
  const b = (betaDeg || 0) * (Math.PI / 180);
  const g = (gammaDeg || 0) * (Math.PI / 180);

  const ux = -Math.cos(b) * Math.sin(g);
  const uy = Math.sin(b);
  const uz = Math.cos(b) * Math.cos(g);

  let upComp = 0;
  let turnComp = 0;

  if (screenAngle === 90) {
    upComp = -ux;
    turnComp = uy;
  } else if (screenAngle === 270 || screenAngle === -90) {
    upComp = ux;
    turnComp = -uy;
  } else if (screenAngle === 180) {
    upComp = -uy;
    turnComp = ux;
  } else {
    upComp = uy;
    turnComp = -ux;
  }

  const uprightDeg = Math.atan2(turnComp, upComp) * (180 / Math.PI);
  const flatDeg = Math.asin(Math.max(-1, Math.min(1, turnComp))) * (180 / Math.PI);

  // Smoothly blend by screen uprightness:
  // - Upright / slanted >= 55° like a real steering wheel (|uz| <= 0.57): exact 1:1 wheel angle
  // - Flat like a tray (|uz| >= 0.82): exact tilt angle
  const blend = Math.max(0, Math.min(1, (0.82 - Math.abs(uz)) / 0.25));
  return uprightDeg * blend + flatDeg * (1 - blend);
}

export class GyroController {
  constructor(network) {
    this.network = network;
    this.active = false;
    this.gyroEnabled = false;
    this.hasFirstGyroSample = false;
    this.zeroOffset = 0;
    this.rawAngle = 0;
    this.smoothedSteer = 0;
    this.steer = 0;
    this.accel = false;
    this.brake = false;
    this.nitro = false;

    // Smooth, calm default steering tuning (not twitchy!)
    this.sensitivity = 0.85;
    this.deadzoneDeg = 3.8;
    this.fullLockDeg = 68;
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

  initUI() {
    this._bindPedal('btn-ctrl-brake', 'brake', 12);
    this._bindPedal('btn-ctrl-accel', 'accel', 10);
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
        this.sensitivity = parseFloat(e.target.value) || 0.85;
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

    // Smooth Interactive Drag on Center Steering Wheel (fallback / desktop preview)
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
        const raw = Math.max(-1, Math.min(1, dx / 145));
        this.steer = Math.sign(raw) * (0.45 * Math.abs(raw) + 0.55 * raw * raw);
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
      }
    });

    // 50Hz smooth transmission
    this._txTimer = setInterval(() => {
      if (!this.active) return;
      this.network.sendControlPacket({
        steer: this.smoothedSteer,
        accel: this.accel,
        brake: this.brake,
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
      accel: this.accel,
      brake: this.brake,
      nitro: this.nitro,
      action
    });
  }

  activate(roomCode) {
    this.active = true;
    this.connectToRoom(roomCode);
    this._requestWakeLock();
  }

  deactivate() {
    this.active = false;
    this.accel = false;
    this.brake = false;
    this.nitro = false;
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
    this.steer = 0;
    this.smoothedSteer = 0;
    this.updateWheelUI();
    const hint = document.getElementById('ctrl-hint');
    if (hint) hint.textContent = '영점이 맞춰졌습니다! 부드럽게 좌우로 핸들을 돌려보세요.';
  }

  async enableGyroscope() {
    const lbl = document.getElementById('gyro-btn-label');
    const btn = document.getElementById('btn-enable-gyro');
    const hint = document.getElementById('ctrl-hint');

    this._requestWakeLock();

    const activateSensor = () => {
      this.gyroEnabled = true;
      this.hasFirstGyroSample = false;
      window.removeEventListener('deviceorientation', this._onDeviceOrientation);
      window.addEventListener('deviceorientation', this._onDeviceOrientation, true);
      if (lbl) lbl.textContent = '자이로 핸들 작동 중 ✓';
      if (btn) {
        btn.classList.remove('bg-cyan-500', 'hover:bg-cyan-400', 'text-slate-950');
        btn.classList.add('bg-emerald-500', 'hover:bg-emerald-400', 'text-slate-950');
      }
      if (hint) hint.textContent = '부드러운 정밀 조향이 활성화되었습니다. 천천히 핸들을 꺾어보세요!';
      this.vibrate([18, 36, 18]);
    };

    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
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

  async requestImmersiveMode() {
    try {
      const root = document.documentElement;
      if (!document.fullscreenElement && root.requestFullscreen) {
        await root.requestFullscreen();
      } else if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {}
    try {
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape');
      }
    } catch {}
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
    const angle = computeSteeringWheelDegrees(ev.beta, ev.gamma, screenAngle);
    this.rawAngle = angle;

    if (!this.hasFirstGyroSample) {
      this.hasFirstGyroSample = true;
      this.zeroOffset = angle;
    }

    let delta = wrapAngleDeg(angle - this.zeroOffset);
    if (this.inverted) delta = -delta;

    // Comfortable center deadzone so straights are rock-solid
    if (Math.abs(delta) <= this.deadzoneDeg) {
      delta = 0;
    } else {
      delta = Math.sign(delta) * (Math.abs(delta) - this.deadzoneDeg);
    }

    // Wide full-lock range (68°) + gentle default sensitivity (0.85x)
    const linear = Math.max(-1, Math.min(1, (delta / this.fullLockDeg) * this.sensitivity));

    // Smooth precision S-curve: ultra-gentle micro-corrections near center, full authority on hairpins
    const absLin = Math.abs(linear);
    const progressive = Math.sign(linear) * (0.35 * absLin + 0.65 * Math.pow(absLin, 2.15));

    this.steer = progressive;
    // Silky low-pass filter suppresses hand vibration without sluggishness
    this.smoothedSteer += (this.steer - this.smoothedSteer) * 0.22;
    this.updateWheelUI();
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
      if (el) el.textContent = String(d.pos);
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
    if (typeof d.throttlePct === 'number') {
      const bar = document.getElementById('ctrl-accel-fill');
      if (bar) bar.style.height = `${d.throttlePct}%`;
    }
    if (typeof d.brakePct === 'number') {
      const bar = document.getElementById('ctrl-brake-fill');
      if (bar) bar.style.height = `${d.brakePct}%`;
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
