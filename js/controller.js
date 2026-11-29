// Gimbal-lock-free Smartphone Gyroscope Steering Wheel Controller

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
  // Fallback heuristic based on viewport dimensions
  return window.innerWidth > window.innerHeight ? 90 : 0;
}

/**
 * Computes gimbal-lock-free steering wheel angle in degrees from W3C DeviceOrientationEvent.
 * Projects Earth's UP vector (0, 0, 1) into the device frame via R_y(-gamma) * R_x(-beta):
 *   ux = -cos(beta) * sin(gamma)
 *   uy =  sin(beta)
 *   uz =  cos(beta) * cos(gamma)
 * Works identically on iOS Safari & Android Chrome across portrait and both landscape orientations,
 * with ZERO gimbal-lock jumps when held upright like a real car steering wheel!
 */
export function computeSteeringWheelDegrees(betaDeg, gammaDeg, screenAngle) {
  const b = (betaDeg || 0) * (Math.PI / 180);
  const g = (gammaDeg || 0) * (Math.PI / 180);

  const ux = -Math.cos(b) * Math.sin(g);
  const uy = Math.sin(b);
  const uz = Math.cos(b) * Math.cos(g);

  // Express Earth UP along (screenUp, screenLeft) in current screen orientation
  // Positive turnComp = clockwise wheel rotation (RIGHT TURN)
  let upComp = 0;
  let turnComp = 0;

  if (screenAngle === 90) {
    // Landscape-primary (top edge on LEFT)
    upComp = -ux;
    turnComp = uy;
  } else if (screenAngle === 270 || screenAngle === -90) {
    // Landscape-secondary (top edge on RIGHT)
    upComp = ux;
    turnComp = -uy;
  } else if (screenAngle === 180) {
    // Upside-down portrait
    upComp = -uy;
    turnComp = ux;
  } else {
    // Portrait (top edge UP)
    upComp = uy;
    turnComp = -ux;
  }

  const uprightDeg = Math.atan2(turnComp, upComp) * (180 / Math.PI);
  const flatDeg = Math.asin(Math.max(-1, Math.min(1, turnComp))) * (180 / Math.PI);

  // Smoothly blend by screen uprightness (1 - |uz|):
  // - Held upright or slanted >= 55° like a steering wheel (|uz| <= 0.57): exact 1:1 wheel angle (atan2)
  // - Held flat like a tray (|uz| >= 0.82): exact tilt angle (asin)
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
    this.sensitivity = 1.25;
    this.deadzoneDeg = 2.0;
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
    // Pedals: Multi-touch safe pointer events (Left: BRAKE, Right: ACCEL, Top-Right: NITRO)
    this._bindPedal('btn-ctrl-brake', 'brake', 14);
    this._bindPedal('btn-ctrl-accel', 'accel', 12);
    this._bindPedal('btn-ctrl-nitro', 'nitro', 18);

    // Enable Gyro + Wake Lock + Fullscreen
    const btnGyro = document.getElementById('btn-enable-gyro');
    if (btnGyro) {
      btnGyro.addEventListener('click', () => this.enableGyroscope());
    }

    // Zero calibration
    const btnCal = document.getElementById('btn-calibrate-gyro');
    if (btnCal) {
      btnCal.addEventListener('click', () => {
        this.calibrateZero();
        this.vibrate(25);
      });
    }

    // Invert steering toggle
    const btnInv = document.getElementById('btn-invert-gyro');
    if (btnInv) {
      btnInv.addEventListener('click', () => {
        this.inverted = !this.inverted;
        btnInv.classList.toggle('bg-cyan-500/30', this.inverted);
        btnInv.classList.toggle('border-cyan-400', this.inverted);
        btnInv.classList.toggle('text-cyan-200', this.inverted);
        this.vibrate(15);
      });
    }

    // Fullscreen & Landscape Lock button
    const btnFs = document.getElementById('btn-ctrl-fullscreen');
    if (btnFs) {
      btnFs.addEventListener('click', () => this.requestImmersiveMode());
    }

    // Sensitivity slider
    const sensSlider = document.getElementById('gyro-sensitivity');
    if (sensSlider) {
      sensSlider.addEventListener('input', e => {
        this.sensitivity = parseFloat(e.target.value) || 1.25;
        const valEl = document.getElementById('gyro-sens-val');
        if (valEl) valEl.textContent = this.sensitivity.toFixed(1) + 'x';
      });
    }

    // Remote actions to PC (Camera toggle / Restart race)
    const btnRemoteCam = document.getElementById('btn-ctrl-camera');
    if (btnRemoteCam) {
      btnRemoteCam.addEventListener('click', () => {
        this.vibrate(18);
        this.sendImmediate('camera');
      });
    }
    const btnRemoteReset = document.getElementById('btn-ctrl-restart');
    if (btnRemoteReset) {
      btnRemoteReset.addEventListener('click', () => {
        this.vibrate([20, 30, 20]);
        this.sendImmediate('restart');
      });
    }

    // Manual Room Code Connect
    const btnConn = document.getElementById('btn-ctrl-connect');
    if (btnConn) {
      btnConn.addEventListener('click', () => {
        const inp = document.getElementById('ctrl-room-input');
        if (inp) this.connectToRoom(inp.value);
      });
    }

    // Interactive Drag on Center Steering Wheel (fallback / desktop preview)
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
        this.steer = Math.max(-1, Math.min(1, dx / 95));
        this.smoothedSteer = this.steer;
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

    // Re-acquire Wake Lock when returning to foreground
    document.addEventListener('visibilitychange', () => {
      if (this.active && document.visibilityState === 'visible') {
        this._requestWakeLock();
      }
    });

    // High-frequency 50Hz control transmission for ultra-responsive steering
    this._txTimer = setInterval(() => {
      if (!this.active) return;
      this.network.sendControlPacket({
        steer: this.smoothedSteer,
        accel: this.accel,
        brake: this.brake,
        nitro: this.nitro
      });
    }, 20);

    // RTT Ping every 2 seconds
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
    if (hint) hint.textContent = '영점이 현재 각도로 맞춰졌습니다! 좌우로 핸들을 꺾어보세요.';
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
      if (hint) hint.textContent = '스마트폰을 실제 핸들처럼 좌우로 꺾어 조향하세요!';
      this.vibrate([20, 40, 20]);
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
        if (hint) hint.textContent = 'HTTPS(GitHub Pages) 접속 시 iOS 자이로 센서가 활성화됩니다. (드래그 조향 가능)';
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
    } catch {
      // iOS Safari may ignore Fullscreen API
    }
    try {
      if (screen.orientation && screen.orientation.lock) {
        await screen.orientation.lock('landscape');
      }
    } catch {
      // Orientation lock not supported on all devices
    }
  }

  async _requestWakeLock() {
    try {
      if ('wakeLock' in navigator && !this.wakeLock) {
        this.wakeLock = await navigator.wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => {
          this.wakeLock = null;
        });
      }
    } catch {
      // Ignore if unsupported
    }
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

    // Auto-calibrate center on very first sensor sample
    if (!this.hasFirstGyroSample) {
      this.hasFirstGyroSample = true;
      this.zeroOffset = angle;
    }

    let delta = wrapAngleDeg(angle - this.zeroOffset);
    if (this.inverted) delta = -delta;

    // Smooth deadzone around center for rock-steady straights
    if (Math.abs(delta) <= this.deadzoneDeg) {
      delta = 0;
    } else {
      delta = Math.sign(delta) * (Math.abs(delta) - this.deadzoneDeg);
    }

    // Full steering lock at ~46° physical turn (adjusted by user sensitivity)
    const linear = Math.max(-1, Math.min(1, (delta / 46) * this.sensitivity));
    // Progressive racing steering curve: fine precision near center, sharp turn-in at high lock
    const progressive = Math.sign(linear) * (0.68 * Math.abs(linear) + 0.32 * linear * linear);

    this.steer = progressive;
    // Fast exponential smoothing to suppress hand micro-tremor without lag
    this.smoothedSteer += (this.steer - this.smoothedSteer) * 0.42;
    this.updateWheelUI();
  }

  updateWheelUI() {
    const deg = Math.round(this.smoothedSteer * 120);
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

    // Live RPM Shift LEDs on Smartphone Steering Wheel!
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

    // Haptic road/curb/collision feedback sent from PC engine
    if (d.collision) {
      this.vibrate([45, 25, 55]);
    } else if (d.rumble) {
      this.vibrate(14, 160);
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
